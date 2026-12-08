import { createSafeRouter } from "../../lib/safeRouter";
import { prisma } from "../../lib/prisma";
import { requireAuth, AuthedRequest } from "../../middleware/auth";

const router = createSafeRouter();

async function getOrCreateCart(userId: string) {
  return prisma.cart.upsert({
    where: { userId },
    update: {},
    create: { userId },
    include: { items: true },
  });
}

/** Get current user's cart, auto-split by vendor for display (Module 5: Cart). */
router.get("/", requireAuth, async (req: AuthedRequest, res) => {
  const cart = await getOrCreateCart(req.user!.id);
  const byVendor: Record<string, typeof cart.items> = {};
  for (const item of cart.items) (byVendor[item.vendorId] ??= []).push(item);
  const grandTotal = cart.items.reduce((sum, i) => sum + i.priceAtAdd * i.quantity, 0);
  res.json({ cartId: cart.id, byVendor, grandTotal });
});

router.post("/items", requireAuth, async (req: AuthedRequest, res) => {
  const { productId, variantId, quantity } = req.body;
  const variant = await prisma.variant.findUnique({ where: { id: variantId }, include: { product: true } });
  if (!variant) return res.status(404).json({ error: "not_found", message: "Variant not found" });
  if (variant.stockQty < quantity) {
    return res.status(409).json({ error: "out_of_stock", message: "Not enough stock available" });
  }

  const cart = await getOrCreateCart(req.user!.id);
  await prisma.cartItem.upsert({
    where: { cartId_variantId: { cartId: cart.id, variantId } },
    update: { quantity: { increment: quantity } },
    create: {
      cartId: cart.id,
      productId,
      variantId,
      vendorId: variant.product.vendorId,
      quantity,
      priceAtAdd: variant.discountedPrice ?? variant.price,
    },
  });
  const updated = await prisma.cart.findUnique({ where: { id: cart.id }, include: { items: true } });
  res.status(201).json(updated);
});

router.put("/items/:variantId", requireAuth, async (req: AuthedRequest, res) => {
  const cart = await getOrCreateCart(req.user!.id);
  const { quantity } = req.body;
  if (quantity <= 0) {
    await prisma.cartItem
      .delete({ where: { cartId_variantId: { cartId: cart.id, variantId: req.params.variantId } } })
      .catch(() => {});
  } else {
    await prisma.cartItem
      .update({
        where: { cartId_variantId: { cartId: cart.id, variantId: req.params.variantId } },
        data: { quantity },
      })
      .catch(() => {});
  }
  const updated = await prisma.cart.findUnique({ where: { id: cart.id }, include: { items: true } });
  res.json(updated);
});

router.delete("/items/:variantId", requireAuth, async (req: AuthedRequest, res) => {
  const cart = await getOrCreateCart(req.user!.id);
  await prisma.cartItem
    .delete({ where: { cartId_variantId: { cartId: cart.id, variantId: req.params.variantId } } })
    .catch(() => {});
  const updated = await prisma.cart.findUnique({ where: { id: cart.id }, include: { items: true } });
  res.json(updated);
});

export default router;
