import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { db } from "../../lib/admin";
import { requireAuth } from "../../lib/authz";

/**
 * Replaces backend/src/modules/cart. Reading the cart no longer needs a
 * function — the frontend reads carts/{uid} directly (firestore.rules
 * already scope it to the signed-in owner) with onSnapshot for live
 * updates. Writes still go through callables so the server — not the
 * client — is the one deciding priceAtAdd and vendorId from the real
 * variant doc, same as the old route did from the Prisma Variant row.
 */

const AddItem = z.object({
  productId: z.string(),
  variantId: z.string(),
  quantity: z.number().int().positive().default(1),
});

export const addCartItem = onCall(async (req) => {
  const auth = requireAuth(req);
  const input = AddItem.parse(req.data);

  // vendorId and price must both come from the real product/variant docs,
  // never from the client. checkout() groups subOrders — and therefore
  // payouts — by this vendorId, so trusting a client-supplied value here
  // would let an attacker reroute another vendor's order items (and the
  // money for them) to a vendorId of their own choosing.
  const productSnap = await db.doc(`products/${input.productId}`).get();
  if (!productSnap.exists) throw new HttpsError("not-found", "Product not found.");
  const vendorId = productSnap.data()!.vendorId as string;

  const variantSnap = await db.doc(`products/${input.productId}/variants/${input.variantId}`).get();
  if (!variantSnap.exists) throw new HttpsError("not-found", "Variant not found.");
  const variant = variantSnap.data()!;
  const priceAtAdd = variant.discountedPrice ?? variant.price;

  const cartRef = db.doc(`carts/${auth.uid}`);
  await db.runTransaction(async (tx) => {
    const cartSnap = await tx.get(cartRef);
    const items = (cartSnap.data()?.items ?? []) as any[];
    const existing = items.find((i) => i.variantId === input.variantId);
    const nextItems = existing
      ? items.map((i) => i.variantId === input.variantId ? { ...i, quantity: i.quantity + input.quantity } : i)
      : [...items, { productId: input.productId, variantId: input.variantId, vendorId, quantity: input.quantity, priceAtAdd }];
    tx.set(cartRef, { items: nextItems }, { merge: true });
  });

  return { ok: true };
});

const UpdateItem = z.object({ variantId: z.string(), quantity: z.number().int().nonnegative() });

export const updateCartItem = onCall(async (req) => {
  const auth = requireAuth(req);
  const { variantId, quantity } = UpdateItem.parse(req.data);
  const cartRef = db.doc(`carts/${auth.uid}`);
  await db.runTransaction(async (tx) => {
    const cartSnap = await tx.get(cartRef);
    const items = (cartSnap.data()?.items ?? []) as any[];
    const nextItems = quantity === 0
      ? items.filter((i) => i.variantId !== variantId)
      : items.map((i) => i.variantId === variantId ? { ...i, quantity } : i);
    tx.set(cartRef, { items: nextItems }, { merge: true });
  });
  return { ok: true };
});

export const removeCartItem = onCall(async (req) => {
  const auth = requireAuth(req);
  const { variantId } = z.object({ variantId: z.string() }).parse(req.data);
  const cartRef = db.doc(`carts/${auth.uid}`);
  await db.runTransaction(async (tx) => {
    const cartSnap = await tx.get(cartRef);
    const items = ((cartSnap.data()?.items ?? []) as any[]).filter((i) => i.variantId !== variantId);
    tx.set(cartRef, { items }, { merge: true });
  });
  return { ok: true };
});
