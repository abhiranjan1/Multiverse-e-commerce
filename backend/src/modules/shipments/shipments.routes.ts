import { createSafeRouter } from "../../lib/safeRouter";
import { prisma } from "../../lib/prisma";
import { requireAuth, requireRole, AuthedRequest } from "../../middleware/auth";
import { createShipment, trackShipment } from "../../lib/courier";
import { notify } from "../../lib/notifications";
import { assertVendorOwner } from "../../lib/authz";

const router = createSafeRouter();

/** Module 9: vendor creates a shipment for a sub-order — generates a tracking number via the courier integration. */
router.post(
  "/suborders/:subOrderId",
  requireAuth,
  requireRole("vendor_owner", "vendor_staff", "admin"),
  async (req: AuthedRequest, res) => {
    const subOrder = await prisma.subOrder.findUnique({
      where: { id: req.params.subOrderId },
      include: { order: true },
    });
    if (!subOrder) return res.status(404).json({ error: "not_found", message: "Sub-order not found" });
    await assertVendorOwner(req.user!, subOrder.vendorId);

    const existing = await prisma.shipment.findUnique({ where: { subOrderId: subOrder.id } });
    if (existing) return res.status(409).json({ error: "already_shipped", message: "Shipment already created" });

    const created = await createShipment({
      subOrderId: subOrder.id,
      shippingAddressId: subOrder.order.shippingAddressId,
    });

    const [shipment] = await prisma.$transaction([
      prisma.shipment.create({
        data: {
          subOrderId: subOrder.id,
          courier: created.courier,
          trackingNumber: created.trackingNumber,
          labelUrl: created.labelUrl,
          status: "created",
        },
      }),
      prisma.subOrder.update({
        where: { id: subOrder.id },
        data: { status: "shipped", trackingNumber: created.trackingNumber },
      }),
    ]);

    await notify({
      userId: subOrder.order.userId,
      type: "order_status",
      title: "Your order has shipped",
      body: `Tracking number ${created.trackingNumber} via ${created.courier}.`,
      data: { subOrderId: subOrder.id, trackingNumber: created.trackingNumber },
    }).catch(() => {});

    res.status(201).json(shipment);
  }
);

/** Public tracking lookup (Module 9: real-time tracking). */
router.get("/:trackingNumber/track", async (req, res) => {
  const events = await trackShipment(req.params.trackingNumber);
  res.json({ trackingNumber: req.params.trackingNumber, events });
});

export default router;
