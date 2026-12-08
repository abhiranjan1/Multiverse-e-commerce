import { z } from "zod";
import { createSafeRouter } from "../../lib/safeRouter";
import { prisma } from "../../lib/prisma";
import { requireAuth, requireRole, AuthedRequest } from "../../middleware/auth";
import { productImageUpload, resolveImageUrl } from "../../lib/upload";
import { validateBody } from "../../lib/validate";
import { assertVendorOwner } from "../../lib/authz";
import { createProductSchema, variantSchema } from "../../lib/schemas";

const router = createSafeRouter();

function serializeProduct(p: any) {
  return {
    ...p,
    variants: p.variants?.map((v: any) => ({ ...v, attributes: JSON.parse(v.attributesJson) })),
  };
}

/** Public catalog browse/search (Module 3: Discovery). */
router.get("/", async (req, res) => {
  const { category, vendorId, q } = req.query;
  const products = await prisma.product.findMany({
    where: {
      status: "published",
      ...(category ? { categoryId: String(category) } : {}),
      ...(vendorId ? { vendorId: String(vendorId) } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: String(q), mode: "insensitive" } },
              { description: { contains: String(q), mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: { variants: true, images: { orderBy: { position: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
  res.json(products.map(serializeProduct));
});

router.get("/:id", async (req, res) => {
  const product = await prisma.product.findUnique({
    where: { id: req.params.id },
    include: { variants: true, images: { orderBy: { position: "asc" } } },
  });
  if (!product) return res.status(404).json({ error: "not_found", message: "Product not found" });
  res.json(serializeProduct(product));
});

/**
 * Vendor adds a product (Module 2: Product/catalog management). Enforces
 * plan's maxProducts, and that the caller actually owns `vendorId` (or is
 * an admin) — otherwise any vendor_owner could create products under any
 * other vendor's storefront just by changing the id in the request body.
 */
router.post(
  "/",
  requireAuth,
  requireRole("vendor_owner", "vendor_staff", "admin"),
  validateBody(createProductSchema),
  async (req: AuthedRequest, res) => {
    const { vendorId, categoryId, title, description, variants } = req.body;

    const vendor = await assertVendorOwner(req.user!, vendorId);
    const subscription = await prisma.vendorSubscription.findUnique({
      where: { vendorId },
      include: { plan: true },
    });
    if (subscription && ["suspended", "cancelled"].includes(subscription.status)) {
      return res.status(403).json({ error: "subscription_inactive", message: "Vendor subscription is not active" });
    }
    const maxProducts = subscription?.plan.maxProducts;
    if (maxProducts != null) {
      const currentCount = await prisma.product.count({ where: { vendorId } });
      if (currentCount >= maxProducts) {
        return res.status(403).json({
          error: "plan_limit_reached",
          message: `Plan "${subscription!.plan.name}" allows a maximum of ${maxProducts} products. Upgrade to add more.`,
        });
      }
    }

    const product = await prisma.product.create({
      data: {
        vendorId: vendor.id,
        categoryId,
        title,
        description: description ?? "",
        status: "draft",
        variants: {
          create: variants.map((v: z.infer<typeof variantSchema>) => ({
            sku: v.sku,
            attributesJson: JSON.stringify(v.attributes ?? {}),
            price: v.price,
            discountedPrice: v.discountedPrice,
            stockQty: v.stockQty ?? 0,
            warehouseId: v.warehouseId,
          })),
        },
      },
      include: { variants: true },
    });

    res.status(201).json(serializeProduct(product));
  }
);

router.put("/:id", requireAuth, requireRole("vendor_owner", "vendor_staff", "admin"), async (req: AuthedRequest, res) => {
  const existing = await prisma.product.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: "not_found", message: "Product not found" });
  await assertVendorOwner(req.user!, existing.vendorId);

  const { title, description, status } = req.body;
  const product = await prisma.product.update({
    where: { id: req.params.id },
    data: { ...(title && { title }), ...(description && { description }), ...(status && { status }) },
    include: { variants: true },
  });
  res.json(serializeProduct(product));
});

router.post(
  "/:id/publish",
  requireAuth,
  requireRole("vendor_owner", "vendor_staff", "admin"),
  async (req: AuthedRequest, res) => {
    const existing = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: "not_found", message: "Product not found" });
    await assertVendorOwner(req.user!, existing.vendorId);

    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: { status: "published" },
      include: { variants: true },
    });
    res.json(serializeProduct(product));
  }
);

/** Module 2.3: vendor uploads a product photo (multipart/form-data, field name "image"). */
router.post(
  "/:id/images",
  requireAuth,
  requireRole("vendor_owner", "vendor_staff", "admin"),
  productImageUpload.single("image"),
  async (req: AuthedRequest, res) => {
    if (!req.file) return res.status(400).json({ error: "bad_request", message: "No image file provided" });

    const product = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!product) return res.status(404).json({ error: "not_found", message: "Product not found" });
    await assertVendorOwner(req.user!, product.vendorId);

    const count = await prisma.productImage.count({ where: { productId: product.id } });
    const image = await prisma.productImage.create({
      data: { productId: product.id, url: await resolveImageUrl(req.file), position: count },
    });
    res.status(201).json(image);
  }
);

export default router;
