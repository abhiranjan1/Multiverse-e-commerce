import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { db } from "../../lib/admin";
import { requireAuth } from "../../lib/authz";

/**
 * The old Express backend only let a customer review a product after a
 * *verified purchase*, and only once per product (README: "verified-
 * purchase-only ... one review per customer per product"). The Firestore
 * migration dropped both checks entirely — web/lib/api.ts's POST /reviews
 * handler did a bare, unchecked `addDoc(collection(db, "reviews"), ...)`
 * straight from the client, and firestore.rules only checked that
 * `userId == auth.uid`, so any signed-in user could post unlimited reviews
 * on any product they'd never bought. This callable restores both checks
 * server-side (the trust boundary these checks need — a client can't be
 * trusted to self-report whether it bought something); firestore.rules'
 * `create` rule is locked to admin/server-only alongside it so the old
 * direct-write path can't be used to route around this.
 */
const Input = z.object({
  productId: z.string(),
  rating: z.number().int().min(1).max(5),
  text: z.string().max(2000).optional(),
});

export const createReview = onCall(async (req) => {
  const auth = requireAuth(req);
  const { productId, rating, text } = Input.parse(req.data);

  // Not filtering out cancelled subOrders here too: combining array-contains
  // with a second inequality filter needs a pricier/fussier index and buys
  // back only one narrow edge case (reviewing after an abandoned-payment
  // order auto-cancels — see expirePendingOrders.ts). Any subOrder record
  // at all is good enough proof of "this is a product they actually
  // ordered," which is the bar the old backend used too.
  const purchaseSnap = await db
    .collection("subOrders")
    .where("buyerUid", "==", auth.uid)
    .where("productIds", "array-contains", productId)
    .limit(1)
    .get();
  if (purchaseSnap.empty) {
    throw new HttpsError("permission-denied", "You can only review products you've purchased.");
  }

  const existingSnap = await db
    .collection("reviews")
    .where("userId", "==", auth.uid)
    .where("productId", "==", productId)
    .limit(1)
    .get();
  if (!existingSnap.empty) {
    throw new HttpsError("already-exists", "You've already reviewed this product.");
  }

  // Denormalized at write time (Admin SDK, so it can read users/{uid}
  // regardless of firestore.rules) rather than joined when reviews are
  // listed — reviews are public (anyone can read them, even signed out),
  // but users/{uid} is locked to the owner/admin only (it holds email/
  // phone), so a client-side join against it would fail with
  // permission-denied for every review not written by the current viewer.
  const userSnap = await db.doc(`users/${auth.uid}`).get();
  const userName = userSnap.data()?.name ?? auth.token.name ?? "Anonymous";

  const ref = await db.collection("reviews").add({
    userId: auth.uid,
    userName,
    productId,
    rating,
    text: text ?? null,
    createdAt: new Date(),
  });
  return { reviewId: ref.id };
});
