import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { db } from "../../lib/admin";
import { requireVendorAccess, requireRole } from "../../lib/authz";
import { auditLog } from "../../lib/notifications";

/** Replaces backend/src/modules/products (full CRUD route set). */

const CreateProduct = z.object({
  vendorId: z.string(),
  categoryId: z.string(),
  title: z.string().min(1),
  description: z.string(),
  images: z.array(z.object({ url: z.string(), position: z.number() })).default([]),
});

export const createProduct = onCall(async (req) => {
  await requireVendorAccess(req, req.data?.vendorId);
  const input = CreateProduct.parse(req.data);
  const ref = await db.collection("products").add({
    ...input,
    status: "draft",
    ratingAvg: 0,
    ratingCount: 0,
    createdAt: new Date(),
  });
  return { productId: ref.id };
});

const UpdateProduct = z.object({
  productId: z.string(),
  title: z.string().optional(),
  description: z.string().optional(),
  categoryId: z.string().optional(),
  images: z.array(z.object({ url: z.string(), position: z.number() })).optional(),
  status: z.enum(["draft", "published", "archived"]).optional(),
});

export const updateProduct = onCall(async (req) => {
  const { productId, ...patch } = UpdateProduct.parse(req.data);
  const ref = db.doc(`products/${productId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Product not found.");
  await requireVendorAccess(req, snap.data()!.vendorId);
  await ref.update(patch);
  return { ok: true };
});

export const deleteProduct = onCall(async (req) => {
  const { productId } = z.object({ productId: z.string() }).parse(req.data);
  const ref = db.doc(`products/${productId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Product not found.");
  const auth = await requireVendorAccess(req, snap.data()!.vendorId);
  await ref.delete();
  await auditLog(auth.uid, "product.delete", "Product", productId);
  return { ok: true };
});

const CreateVariant = z.object({
  productId: z.string(),
  sku: z.string().min(1),
  attributes: z.record(z.string()).default({}),
  price: z.number().positive(),
  discountedPrice: z.number().positive().optional(),
  stockQty: z.number().int().nonnegative(),
  warehouseId: z.string().optional(),
});

/**
 * sku must be globally unique (was a Prisma @unique column). Firestore has
 * no native unique constraint across docs, so this uses the
 * skuIndex/{sku} lookup-doc pattern from firestore/DATA_MODEL.md, created
 * in the same transaction as the variant so the two can't drift.
 */
export const createVariant = onCall(async (req) => {
  const input = CreateVariant.parse(req.data);
  const productRef = db.doc(`products/${input.productId}`);
  const productSnap = await productRef.get();
  if (!productSnap.exists) throw new HttpsError("not-found", "Product not found.");
  await requireVendorAccess(req, productSnap.data()!.vendorId);

  const skuRef = db.doc(`skuIndex/${input.sku}`);
  const variantRef = productRef.collection("variants").doc();

  await db.runTransaction(async (tx) => {
    const skuSnap = await tx.get(skuRef);
    if (skuSnap.exists) throw new HttpsError("already-exists", `SKU ${input.sku} is already in use.`);
    tx.set(skuRef, { variantId: variantRef.id, productId: input.productId });
    tx.set(variantRef, {
      sku: input.sku,
      attributes: input.attributes,
      price: input.price,
      discountedPrice: input.discountedPrice ?? null,
      stockQty: input.stockQty,
      warehouseId: input.warehouseId ?? null,
    });
  });

  return { variantId: variantRef.id };
});

const UpdateVariant = z.object({
  productId: z.string(),
  variantId: z.string(),
  price: z.number().positive().optional(),
  discountedPrice: z.number().positive().optional(),
  stockQty: z.number().int().nonnegative().optional(),
  attributes: z.record(z.string()).optional(),
});

export const updateVariant = onCall(async (req) => {
  const { productId, variantId, ...patch } = UpdateVariant.parse(req.data);
  const productSnap = await db.doc(`products/${productId}`).get();
  if (!productSnap.exists) throw new HttpsError("not-found", "Product not found.");
  await requireVendorAccess(req, productSnap.data()!.vendorId);
  await db.doc(`products/${productId}/variants/${variantId}`).update(patch);
  return { ok: true };
});

/** Admin-only: category management (was backend/src/modules/admin categories routes). */
export const createCategory = onCall(async (req) => {
  requireRole(req, "admin");
  const input = z.object({ name: z.string(), parentId: z.string().optional() }).parse(req.data);
  const ref = await db.collection("categories").add({ name: input.name, parentId: input.parentId ?? null });
  return { categoryId: ref.id };
});
