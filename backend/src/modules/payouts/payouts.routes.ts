import { createSafeRouter } from "../../lib/safeRouter";
import { prisma } from "../../lib/prisma";
import { requireAuth, requireRole, AuthedRequest } from "../../middleware/auth";
import { notify } from "../../lib/notifications";
import { validateBody } from "../../lib/validate";
import { assertVendorOwner } from "../../lib/authz";
import { audit } from "../../lib/auditLog";
import { generatePayoutSchema } from "../../lib/schemas";

const router = createSafeRouter();

/**
 * Module 6.2: vendor payouts. Admin generates a payout for a vendor covering
 * a date range — it aggregates every delivered, paid sub-order in that
 * vendor/range that isn't already attached to a payout, applies the
 * vendor's plan commission %, and records gross/commission/net.
 */
router.post(
  "/vendors/:vendorId/generate",
  requireAuth,
  requireRole("admin"),
  validateBody(generatePayoutSchema),
  async (req: AuthedRequest, res) => {
    const { periodStart, periodEnd } = req.body;

    const vendor = await prisma.vendor.findUnique({
      where: { id: req.params.vendorId },
      include: { subscription: { include: { plan: true } } },
    });
    if (!vendor) return res.status(404).json({ error: "not_found", message: "Vendor not found" });

    const commissionPercent = vendor.subscription?.plan.commissionPercent ?? 12;

    const eligibleSubOrders = await prisma.subOrder.findMany({
      where: {
        vendorId: vendor.id,
        payoutId: null,
        status: "delivered",
        order: {
          paymentStatus: "paid",
          createdAt: { gte: new Date(periodStart), lte: new Date(periodEnd) },
        },
      },
    });

    if (eligibleSubOrders.length === 0) {
      return res.status(200).json({ message: "No eligible sub-orders in this period", payout: null });
    }

    const gross = eligibleSubOrders.reduce((sum, so) => sum + so.subtotal, 0);
    const commission = Math.round(gross * (commissionPercent / 100));
    const net = gross - commission;

    const payout = await prisma.$transaction(async (tx) => {
      const created = await tx.payout.create({
        data: {
          vendorId: vendor.id,
          period: `${periodStart}..${periodEnd}`,
          gross,
          commission,
          net,
          status: "processed",
        },
      });
      await tx.subOrder.updateMany({
        where: { id: { in: eligibleSubOrders.map((s) => s.id) } },
        data: { payoutId: created.id },
      });
      return created;
    });

    await notify({
      userId: vendor.ownerUserId,
      type: "payout_processed",
      title: "Payout processed",
      body: `A payout of ₹${net} has been processed for ${vendor.storeName} (period ${payout.period}).`,
      data: { payoutId: payout.id },
    }).catch(() => {});

    await audit({
      actorId: req.user!.id,
      action: "payout.generate",
      targetType: "Payout",
      targetId: payout.id,
      meta: { vendorId: vendor.id, gross, commission, net, subOrderCount: eligibleSubOrders.length },
    }).catch(() => {});

    res.status(201).json(payout);
  }
);

/**
 * Vendor (or admin) views a vendor's payout history. This exposes real
 * money figures, so it's gated to the vendor's own owner or an admin —
 * without that check, any signed-in customer could read any vendor's
 * payout ledger just by guessing/enumerating vendor ids.
 */
router.get("/vendors/:vendorId", requireAuth, async (req: AuthedRequest, res) => {
  await assertVendorOwner(req.user!, req.params.vendorId);
  const payouts = await prisma.payout.findMany({
    where: { vendorId: req.params.vendorId },
    orderBy: { createdAt: "desc" },
  });
  res.json(payouts);
});

/** Admin: all payouts platform-wide. */
router.get("/", requireAuth, requireRole("admin"), async (_req, res) => {
  const payouts = await prisma.payout.findMany({
    include: { vendor: { select: { id: true, storeName: true } } },
    orderBy: { createdAt: "desc" },
  });
  res.json(payouts);
});

export default router;
