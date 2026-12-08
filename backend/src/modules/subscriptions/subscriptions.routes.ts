import { createSafeRouter } from "../../lib/safeRouter";
import { prisma } from "../../lib/prisma";
import { requireAuth, requireRole, AuthedRequest } from "../../middleware/auth";
import { notify } from "../../lib/notifications";
import { assertVendorOwner } from "../../lib/authz";
import { audit } from "../../lib/auditLog";

const router = createSafeRouter();

router.get("/plans", async (_req, res) => {
  res.json(await prisma.subscriptionPlan.findMany());
});

/** Vendor selects/changes their plan (Module 2.6: Subscription management self-service). */
router.post("/vendors/:vendorId/subscribe", requireAuth, async (req: AuthedRequest, res) => {
  await assertVendorOwner(req.user!, req.params.vendorId);
  const { planId } = req.body;
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
  if (!plan) return res.status(404).json({ error: "not_found", message: "Plan not found" });

  const nextBillingDate = new Date(Date.now() + (plan.billingCycle === "annual" ? 365 : 30) * 86400000);

  const subscription = await prisma.vendorSubscription.upsert({
    where: { vendorId: req.params.vendorId },
    update: { planId: plan.id, status: "active", nextBillingDate, manuallyDeactivated: false },
    create: {
      vendorId: req.params.vendorId,
      planId: plan.id,
      status: "trial",
      nextBillingDate,
    },
  });
  res.json(subscription);
});

/** Billing details for a vendor — gated to that vendor's owner or an admin. */
router.get("/vendors/:vendorId", requireAuth, async (req: AuthedRequest, res) => {
  await assertVendorOwner(req.user!, req.params.vendorId);
  const subscription = await prisma.vendorSubscription.findUnique({
    where: { vendorId: req.params.vendorId },
    include: { plan: true },
  });
  if (!subscription) return res.status(404).json({ error: "not_found", message: "No subscription yet" });
  res.json({ subscription, plan: subscription.plan });
});

/**
 * ADMIN: manually activate/deactivate a vendor's subscription — the exact
 * control called out in the requirement ("admin panel ... manage
 * subscription or clients ... for active and deactivate subscriptions").
 * Overrides automated billing (Module 7.3).
 */
router.post("/vendors/:vendorId/deactivate", requireAuth, requireRole("admin"), async (req: AuthedRequest, res) => {
  try {
    const [subscription] = await prisma.$transaction([
      prisma.vendorSubscription.update({
        where: { vendorId: req.params.vendorId },
        data: {
          status: "suspended",
          manuallyDeactivated: true,
          deactivationReason: req.body.reason ?? "Deactivated by admin",
        },
      }),
      prisma.vendor.update({ where: { id: req.params.vendorId }, data: { status: "suspended" } }),
    ]);
    const vendor = await prisma.vendor.findUnique({ where: { id: req.params.vendorId } });
    if (vendor) {
      notify({
        userId: vendor.ownerUserId,
        type: "subscription_deactivated",
        title: "Your store has been deactivated",
        body: req.body.reason ?? "An admin has deactivated your subscription.",
        data: { vendorId: vendor.id },
      }).catch(() => {});
    }
    await audit({
      actorId: req.user!.id,
      action: "subscription.deactivate",
      targetType: "VendorSubscription",
      targetId: req.params.vendorId,
      meta: { reason: req.body.reason },
    }).catch(() => {});
    res.json({ subscription });
  } catch {
    res.status(404).json({ error: "not_found", message: "Vendor or subscription not found" });
  }
});

router.post("/vendors/:vendorId/activate", requireAuth, requireRole("admin"), async (req: AuthedRequest, res) => {
  try {
    const [subscription] = await prisma.$transaction([
      prisma.vendorSubscription.update({
        where: { vendorId: req.params.vendorId },
        data: { status: "active", manuallyDeactivated: false, deactivationReason: null },
      }),
      prisma.vendor.update({ where: { id: req.params.vendorId }, data: { status: "active" } }),
    ]);
    const vendor = await prisma.vendor.findUnique({ where: { id: req.params.vendorId } });
    if (vendor) {
      notify({
        userId: vendor.ownerUserId,
        type: "subscription_activated",
        title: "Your store is active again",
        body: "An admin has reactivated your subscription.",
        data: { vendorId: vendor.id },
      }).catch(() => {});
    }
    await audit({
      actorId: req.user!.id,
      action: "subscription.activate",
      targetType: "VendorSubscription",
      targetId: req.params.vendorId,
    }).catch(() => {});
    res.json({ subscription });
  } catch {
    res.status(404).json({ error: "not_found", message: "Vendor or subscription not found" });
  }
});

/** Admin dashboard list: every client with plan + billing status, filterable. */
router.get("/admin/clients", requireAuth, requireRole("admin"), async (req, res) => {
  const { status } = req.query;
  const rows = await prisma.vendorSubscription.findMany({
    where: status ? { status: String(status) } : {},
    include: { plan: true, vendor: true },
    orderBy: { nextBillingDate: "asc" },
  });
  res.json(rows.map((r) => ({ subscription: r, vendor: r.vendor, plan: r.plan })));
});

export default router;
