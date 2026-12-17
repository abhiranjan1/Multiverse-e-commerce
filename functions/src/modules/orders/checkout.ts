import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { db } from "../../lib/admin";
import { requireAuth } from "../../lib/authz";
import Razorpay from "razorpay";

const Input = z.object({
  shippingAddressId: z.string(),
});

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
export const checkout = onCall({ secrets: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"] }, async (req) => {
  const auth = requireAuth(req);
  const { shippingAddressId } = Input.parse(req.data);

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
      const shippingFee = 0; // TODO: port lib/pricing.ts shipping-fee rules
      const tax = 0; // TODO: port lib/pricing.ts tax rules
      const total = subtotal + shippingFee + tax;
      grandTotal += total;

      const subOrderRef = orderRef.collection("subOrders").doc();
      const subOrderData = {
        orderId: orderRef.id,
        vendorId,
        status: "placed",
        subtotal, shippingFee, tax, total,
        items: vendorItems.map((i) => ({
          variantId: i.variantId, quantity: i.quantity, unitPrice: i.priceAtAdd,
        })),
        payoutId: null as string | null,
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
      shippingAddressId,
      paymentStatus: "pending",
      grandTotal,
      createdAt: new Date(),
    });

    tx.delete(cartRef);

    return { orderId: orderRef.id, grandTotal };
  });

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

  return { orderId, razorpayOrderId: gatewayOrder.id, amount: gatewayOrder.amount };
});
