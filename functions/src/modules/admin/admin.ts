import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { db } from "../../lib/admin";
import { requireRole } from "../../lib/authz";
import { auditLog } from "../../lib/notifications";

/** Replaces the remaining backend/src/modules/admin routes. */

export const updateCategory = onCall(async (req) => {
  requireRole(req, "admin");
  const { categoryId, name, parentId } = z.object({
    categoryId: z.string(), name: z.string().optional(), parentId: z.string().optional(),
  }).parse(req.data);
  const patch: Record<string, unknown> = {};
  if (name !== undefined) patch.name = name;
  if (parentId !== undefined) patch.parentId = parentId;
  await db.doc(`categories/${categoryId}`).update(patch);
  return { ok: true };
});

export const deleteCategory = onCall(async (req) => {
  requireRole(req, "admin");
  const { categoryId } = z.object({ categoryId: z.string() }).parse(req.data);
  await db.doc(`categories/${categoryId}`).delete();
  return { ok: true };
});

export const moderateReview = onCall(async (req) => {
  const auth = requireRole(req, "admin");
  const { reviewId, action } = z.object({
    reviewId: z.string(), action: z.enum(["remove"]),
  }).parse(req.data);
  const ref = db.doc(`reviews/${reviewId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Review not found.");
  await ref.delete(); // onReviewWrite trigger recomputes the product's rating
  await auditLog(auth.uid, "review.remove", "Review", reviewId);
  return { ok: true };
});
