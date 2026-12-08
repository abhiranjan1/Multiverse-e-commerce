import { createSafeRouter } from "../../lib/safeRouter";
import { prisma } from "../../lib/prisma";
import { requireAuth, requireRole, AuthedRequest } from "../../middleware/auth";
import { validateBody } from "../../lib/validate";
import { audit } from "../../lib/auditLog";
import { assertVendorOwner } from "../../lib/authz";
import { notify } from "../../lib/notifications";
import { registerVendorSchema, inviteStaffSchema } from "../../lib/schemas";

const router = createSafeRouter();

/**
 * Vendor self-registration (Module 2: Registration & KYC). Starts as
 * "pending" until an admin approves it. `ownerUserId` is always the
 * signed-in user — taking it from the request body (as an earlier version
 * did) would let anyone register a vendor "owned by" someone else's user id.
 */
router.post("/register", requireAuth, validateBody(registerVendorSchema), async (req: AuthedRequest, res) => {
  const { storeName, category } = req.body;
  const vendor = await prisma.vendor.create({
    data: { ownerUserId: req.user!.id, storeName, category, status: "pending" },
  });
  res.status(201).json(vendor);
});

router.get("/", async (req, res) => {
  const { status, ownerUserId } = req.query;
  const vendors = await prisma.vendor.findMany({
    where: {
      ...(status ? { status: String(status) } : {}),
      ...(ownerUserId ? { ownerUserId: String(ownerUserId) } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  res.json(vendors);
});

router.get("/:id", async (req, res) => {
  const vendor = await prisma.vendor.findUnique({
    where: { id: req.params.id },
    include: { subscription: { include: { plan: true } } },
  });
  if (!vendor) return res.status(404).json({ error: "not_found", message: "Vendor not found" });
  res.json(vendor);
});

/**
 * Admin approves a vendor (Module 1: Vendor onboarding & lifecycle).
 * Besides flipping the vendor's own status, this promotes the owning
 * user's role to "vendor_owner" if they're still a plain "customer" —
 * without this, every `requireRole("vendor_owner", ...)` gate on the
 * product/order/shipment/payout routes would reject the vendor forever,
 * since nothing else in the app ever grants that role. (A user who's
 * already an admin, say a platform operator testing the flow, is left
 * alone rather than downgraded.)
 */
router.post("/:id/approve", requireAuth, requireRole("admin"), async (req: AuthedRequest, res) => {
  const vendor = await updateStatus(req.params.id, "active", res);
  if (!vendor) return;

  await prisma.user.updateMany({
    where: { id: vendor.ownerUserId, role: "customer" },
    data: { role: "vendor_owner" },
  });

  await audit({ actorId: req.user!.id, action: "vendor.approve", targetType: "Vendor", targetId: vendor.id }).catch(
    () => {}
  );
  res.json(vendor);
});

router.post("/:id/reject", requireAuth, requireRole("admin"), async (req: AuthedRequest, res) => {
  const vendor = await updateStatus(req.params.id, "rejected", res);
  if (!vendor) return;
  await audit({
    actorId: req.user!.id,
    action: "vendor.reject",
    targetType: "Vendor",
    targetId: vendor.id,
    meta: { reason: req.body?.reason },
  }).catch(() => {});
  res.json(vendor);
});

router.post("/:id/suspend", requireAuth, requireRole("admin"), async (req: AuthedRequest, res) => {
  const vendor = await updateStatus(req.params.id, "suspended", res);
  if (!vendor) return;
  await audit({
    actorId: req.user!.id,
    action: "vendor.suspend",
    targetType: "Vendor",
    targetId: vendor.id,
    meta: { reason: req.body?.reason },
  }).catch(() => {});
  res.json(vendor);
});

async function updateStatus(id: string, status: string, res: any) {
  try {
    return await prisma.vendor.update({ where: { id }, data: { status } });
  } catch {
    res.status(404).json({ error: "not_found", message: "Vendor not found" });
    return null;
  }
}

/**
 * Vendor owner invites an existing user (by email) as staff on this vendor
 * — this is what actually makes the `vendor_staff` role usable; see
 * lib/authz.ts for the ownership check it unlocks. The invited user must
 * already have an account (self-signup, always as "customer" — see
 * auth.routes.ts); inviting promotes them to "vendor_staff" if they're
 * still a plain customer, same pattern as vendor approval promoting an
 * owner.
 */
router.post(
  "/:id/staff",
  requireAuth,
  validateBody(inviteStaffSchema),
  async (req: AuthedRequest, res) => {
    await assertVendorOwner(req.user!, req.params.id);

    const invitee = await prisma.user.findUnique({ where: { email: req.body.email } });
    if (!invitee) {
      return res.status(404).json({ error: "not_found", message: "No account with that email exists yet" });
    }

    const existing = await prisma.vendorStaff.findUnique({
      where: { vendorId_userId: { vendorId: req.params.id, userId: invitee.id } },
    });
    if (existing) {
      return res.status(409).json({ error: "already_staff", message: "That user is already staff on this vendor" });
    }

    const membership = await prisma.vendorStaff.create({
      data: { vendorId: req.params.id, userId: invitee.id },
    });

    if (invitee.role === "customer") {
      await prisma.user.update({ where: { id: invitee.id }, data: { role: "vendor_staff" } });
    }

    notify({
      userId: invitee.id,
      type: "staff_invited",
      title: "You've been added as staff",
      body: `You can now manage products and orders for this vendor.`,
      data: { vendorId: req.params.id },
    }).catch(() => {});

    res.status(201).json(membership);
  }
);

router.get("/:id/staff", requireAuth, async (req: AuthedRequest, res) => {
  await assertVendorOwner(req.user!, req.params.id);
  const staff = await prisma.vendorStaff.findMany({
    where: { vendorId: req.params.id },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  res.json(staff);
});

router.delete("/:id/staff/:userId", requireAuth, async (req: AuthedRequest, res) => {
  await assertVendorOwner(req.user!, req.params.id);
  await prisma.vendorStaff
    .delete({ where: { vendorId_userId: { vendorId: req.params.id, userId: req.params.userId } } })
    .catch(() => {});
  res.status(204).send();
});

export default router;
