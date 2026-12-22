import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { db } from "../../lib/admin";
import { requireAuth } from "../../lib/authz";
import { notify } from "../../lib/notifications";
import Razorpay from "razorpay";

// shippingAddress is a real structured object now, not a free-text id — it
// used to be a client-synthesized `addr_${encodeURIComponent(JSON.stringify(...))}`
// string (see web/app/checkout/page.tsx) that was never decoded anywhere, so
// vendors fulfilling an order and customers reviewing their own order history
// had no way to see where it was actually going. Storing the fields directly
// on the order (and mirroring them onto each subOrder, since vendors query
// subOrders directly without joining back to the parent order) fixes that.
const ShippingAddress = z.object({
  name: z.string().min(1),
  line1: z.string().min(1),
  city: z.string().min(1),
  state: z.string().min(1),
  pincode: z.string().min(1),
  phone: z.string().min(1),
});

const Input = z.object({
  shippingAddress: ShippingAddress,
  paymentMethod: z.enum(["online", "cod"]).default("cod"),
});

// Ported from backend/src/lib/pricing.ts — checkout.ts had these hardcoded
// to 0 (dropped during the Firestore migration), which silently undercharged
// every order by the flat shipping fee and 5% tax, and understated vendor
// payouts (generatePayouts sums subOrder.total).
const TAX_RATE = 0.05;
const FLAT_SHIPPING = 49;

/**
 * Replaces backend/src/modules/orders (checkout route) + lib/pricing.ts.
 *
 * The old version used one Postgres transaction to: read the cart, lock
 * variant stock rows, decrement stock, group items by vendor into
 * SubOrders, create the Order + OrderItems, then call Razorpay.
 *
 * Firestore transactions can't span an external API call, so this does it
 * in two phases: (1) a Firestore transaction that reads+locks the cart and
 * variant stock docs, decrements stock, and writes the Order/SubOrders
 * (status 'pending_payment'); (2) the Razorpay order is created *after* the
 * transaction commits, and its id is patched onto the order. If step 2
 * fails, a scheduled cleanup (see modules/orders/expirePendingOrders.ts,
 * TODO) cancels stale pending_payment orders and restocks them — mirrors
 * how the webhook already has to handle "paid after we gave up" races.
 */
// secrets binds the Razorpay Secret Manager values (set via
// `firebase functions:secrets:set RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET`) to
// process.env at runtime — same reasoning as razorpayWebhook.ts.
//
// TEMPORARILY UNBOUND: `firebase deploy` validates every secret referenced
// here against Secret Manager *before* it will deploy anything at all
// (regardless of --only), and those two secrets don't exist yet (no real
// Razorpay keys yet — COD-only for now, by request). Binding removed so the
// rest of the app can deploy and be tested; online/"Card / UPI" checkout
// will throw at runtime until this is restored. Put `{ secrets: [...] }`
// back as soon as real keys are set via `firebase functions:secrets:set`.
export const checkout = onCall(async (req) => {
  const auth = requireAuth(req);
  const { shippingAddress, paymentMethod } = Input.parse(req.data);

  const cartRef = db.doc(`carts/${auth.uid}`);

  const { orderId, grandTotal } = await db.runTransaction(async (tx) => {
    const cartSnap = await tx.get(cartRef);
    const items = (cartSnap.data()?.items ?? []) as {
      productId: string; variantId: string; vendorId: string;
      quantity: number; priceAtAdd: number;
    }[];
    if (items.length === 0) throw new HttpsError("failed-precondition", "Cart is empty.");

    // Lock + validate stock for every variant first (Firestore requires all
    // reads before any writes in a transaction).
    const variantRefs = items.map((i) => db.doc(`products/${i.productId}/variants/${i.variantId}`));
    const variantSnaps = await Promise.all(variantRefs.map((r) => tx.get(r)));

    variantSnaps.forEach((snap, idx) => {
      const stock = snap.data()?.stockQty ?? 0;
      if (stock < items[idx].quantity) {
        throw new HttpsError("failed-precondition", `Out of stock: ${items[idx].variantId}`);
      }
    });

    // Group by vendor -> SubOrders (same grouping lib/pricing.ts did)
    const byVendor = new Map<string, typeof items>();
    for (const item of items) {
      byVendor.set(item.vendorId, [...(byVendor.get(item.vendorId) ?? []), item]);
    }

    const orderRef = db.collection("orders").doc();
    let grandTotal = 0;

    variantSnaps.forEach((snap, idx) => {
      tx.update(variantRefs[idx], { stockQty: (snap.data()?.stockQty ?? 0) - items[idx].quantity });
    });

    for (const [vendorId, vendorItems] of byVendor) {
      const subtotal = vendorItems.reduce((s, i) => s + i.priceAtAdd * i.quantity, 0);
      const shippingFee = FLAT_SHIPPING;
      const tax = Math.round(subtotal * TAX_RATE);
      const total = subtotal + shippingFee + tax;
      grandTotal += total;

      const subOrderRef = orderRef.collection("subOrders").doc();
      const subOrderData = {
        orderId: orderRef.id,
        vendorId,
        // Both added for createReview's verified-purchase check
        // (subOrders.where(buyerUid==).where(productIds array-contains=)) —
        // neither existed before, so there was no way to prove a user
        // bought a given product without a slow fan-out query.
        buyerUid: auth.uid,
        productIds: vendorItems.map((i) => i.productId),
        status: "placed",
        subtotal, shippingFee, tax, total,
        items: vendorItems.map((i) => ({
          // productId is kept alongside variantId so a later restock (see
          // expirePendingOrders.ts) can address products/{productId}/variants/{variantId}
          // directly, without needing a collection-group index just to find
          // which product a variant belongs to.
          productId: i.productId, variantId: i.variantId, quantity: i.quantity, unitPrice: i.priceAtAdd,
        })),
        payoutId: null as string | null,
        // Mirrored so the vendor order-queue page can show where to ship
        // without a second read back to the parent order doc.
        shippingAddress,
        createdAt: new Date(),
      };
      tx.set(subOrderRef, subOrderData);
      // Top-level mirror for vendor-scoped queries without a collection-group index.
      // orderId is kept on this copy too so the frontend can look up "all
      // sub-orders for order X" without a second index.
      tx.set(db.doc(`subOrders/${subOrderRef.id}`), subOrderData);
    }

    tx.set(orderRef, {
      userId: auth.uid,
      shippingAddress,
      paymentMethod,
      // Cash on delivery never goes through the gateway, so there is
      // nothing for the webhook to confirm — mark it paid-on-delivery
      // up front rather than leaving it "pending" forever (a state that,
      // before this fix, every order landed in regardless of the method
      // the customer actually picked).
      paymentStatus: paymentMethod === "cod" ? "cod_pending" : "pending",
      grandTotal,
      createdAt: new Date(),
    });

    tx.delete(cartRef);

    return { orderId: orderRef.id, grandTotal };
  });

  // Cash on delivery: nothing to collect online, so skip Razorpay entirely.
  // (Previously this function always created a gateway order here, even for
  // COD, which — once RAZORPAY_* secrets are required for deploy — would
  // have made every COD checkout fail outright.)
  if (paymentMethod === "cod") {
    // No webhook will ever fire for a COD order (there's no gateway
    // involved), so this is the only "order placed" notification a COD
    // customer gets — unlike online payments, where razorpayWebhook.ts
    // sends its own confirmation once payment actually clears.
    await notify(auth.uid, "order_placed", "Order confirmed", "Your cash-on-delivery order has been placed.", { orderId });
    return { orderId, paymentMethod: "cod" as const };
  }

  // Phase 2: create the Razorpay order (outside the Firestore transaction).
  const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
  });
  const gatewayOrder = await razorpay.orders.create({
    amount: Math.round(grandTotal * 100),
    currency: "INR",
    receipt: orderId,
  });

  await db.doc(`orders/${orderId}`).update({ gatewayOrderId: gatewayOrder.id });
  await db.doc(`gatewayOrderIndex/${gatewayOrder.id}`).set({ orderId });

  return {
    orderId,
    paymentMethod: "online" as const,
    razorpayOrderId: gatewayOrder.id,
    razorpayKeyId: process.env.RAZORPAY_KEY_ID!,
    amount: gatewayOrder.amount,
    currency: gatewayOrder.currency,
  };
});
