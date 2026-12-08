import { createSafeRouter } from "../../lib/safeRouter";
import { prisma } from "../../lib/prisma";
import { requireAuth, requireRole, AuthedRequest } from "../../middleware/auth";
import { audit } from "../../lib/auditLog";

const router = createSafeRouter();

async function recomputeProductRating(productId: string) {
  const agg = await prisma.review.aggregate({
    where: { productId },
    _avg: { rating: true },
    _count: { rating: true },
  });
  await prisma.product.update({
    where: { id: productId },
    data: {
      ratingAvg: agg._avg.rating ?? 0,
      ratingCount: agg._count.rating,
    },
  });
}

/** Module 8.1: Reviews & ratings — list for a product. */
router.get("/", async (req, res) => {
  const { productId } = req.query;
  if (!productId) {
    return res.status(400).json({ error: "bad_request", message: "productId query param required" });
  }
  const reviews = await prisma.review.findMany({
    where: { productId: String(productId) },
    include: { user: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });
  res.json(reviews);
});

/**
 * Create a review. Restricted to a verified purchase: the user must have an
 * order containing this product. (Keeps review spam/fake-review risk down
 * without needing a separate "eligible to review" flag.)
 */
router.post("/", requireAuth, async (req: AuthedRequest, res) => {
  const { productId, rating, text } = req.body;
  if (!productId || !rating || rating < 1 || rating > 5) {
    return res.status(400).json({ error: "bad_request", message: "productId and rating (1-5) are required" });
  }

  const purchased = await prisma.orderItem.findFirst({
    where: {
      subOrder: { order: { userId: req.user!.id } },
      variant: { productId },
    },
  });
  if (!purchased) {
    return res.status(403).json({
      error: "not_purchased",
      message: "You can only review products you've ordered",
    });
  }

  const existing = await prisma.review.findFirst({ where: { userId: req.user!.id, productId } });
  if (existing) {
    return res.status(409).json({ error: "already_reviewed", message: "You've already reviewed this product" });
  }

  const review = await prisma.review.create({
    data: { userId: req.user!.id, productId, rating, text },
  });
  await recomputeProductRating(productId);

  res.status(201).json(review);
});

/** Admin moderation: remove an abusive/fake review (Module 1.3 / 8.1). */
router.delete("/:id", requireAuth, requireRole("admin"), async (req: AuthedRequest, res) => {
  const review = await prisma.review.findUnique({ where: { id: req.params.id } });
  if (!review) return res.status(404).json({ error: "not_found", message: "Review not found" });

  await prisma.review.delete({ where: { id: req.params.id } });
  if (review.productId) await recomputeProductRating(review.productId);

  await audit({
    actorId: req.user!.id,
    action: "review.delete",
    targetType: "Review",
    targetId: req.params.id,
    meta: { productId: review.productId, rating: review.rating },
  }).catch(() => {});

  res.status(204).send();
});

export default router;
