import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { db } from "../../lib/admin";

/**
 * Replaces the manual ratingAvg/ratingCount update that used to live
 * inline in backend/src/modules/reviews (recomputed on every review
 * create/update/delete via a raw SQL aggregate). Firestore has no
 * aggregate-on-write, so a trigger recomputes it from scratch — fine at
 * this scale; switch to Firestore's count()/sum() aggregation queries or a
 * running counter if a product ever gets thousands of reviews.
 */
export const onReviewWrite = onDocumentWritten("reviews/{reviewId}", async (event) => {
  const productId = event.data?.after.data()?.productId ?? event.data?.before.data()?.productId;
  if (!productId) return;

  const reviewsSnap = await db.collection("reviews").where("productId", "==", productId).get();
  const ratings = reviewsSnap.docs.map((d) => d.data().rating as number);
  const ratingCount = ratings.length;
  const ratingAvg = ratingCount === 0 ? 0 : ratings.reduce((a, b) => a + b, 0) / ratingCount;

  await db.doc(`products/${productId}`).update({ ratingAvg, ratingCount });
});
