import { createSafeRouter } from "../../lib/safeRouter";
import { prisma } from "../../lib/prisma";
import { requireAuth, requireRole } from "../../middleware/auth";

const router = createSafeRouter();

/** Module 1.6: platform-wide analytics dashboard. */
router.get("/dashboard", requireAuth, requireRole("admin"), async (_req, res) => {
  const [gmvAgg, totalOrders, activeVendors, totalVendors, activeSubscriptions] = await Promise.all([
    prisma.order.aggregate({ _sum: { grandTotal: true } }),
    prisma.order.count(),
    prisma.vendor.count({ where: { status: "active" } }),
    prisma.vendor.count(),
    prisma.vendorSubscription.count({ where: { status: "active" } }),
  ]);

  const activeSubs = await prisma.vendorSubscription.findMany({
    where: { status: "active" },
    include: { plan: true },
  });
  const mrr = activeSubs.reduce(
    (sum, s) => sum + (s.plan.billingCycle === "annual" ? s.plan.price / 12 : s.plan.price),
    0
  );

  res.json({
    gmv: gmvAgg._sum.grandTotal ?? 0,
    totalOrders,
    activeVendors,
    totalVendors,
    activeSubscriptions,
    mrr,
  });
});

/** Module 1.3: category governance. */
router.get("/categories", async (_req, res) => {
  res.json(await prisma.category.findMany());
});

router.post("/categories", requireAuth, requireRole("admin"), async (req, res) => {
  const { name, parentId } = req.body;
  const category = await prisma.category.create({ data: { name, parentId } });
  res.status(201).json(category);
});

/** Who-did-what trail for support/compliance questions (vendor approvals, payouts, moderation, ...). */
router.get("/audit-log", requireAuth, requireRole("admin"), async (req, res) => {
  const { targetType, targetId } = req.query;
  const logs = await prisma.auditLog.findMany({
    where: {
      ...(targetType ? { targetType: String(targetType) } : {}),
      ...(targetId ? { targetId: String(targetId) } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  res.json(logs);
});

export default router;
