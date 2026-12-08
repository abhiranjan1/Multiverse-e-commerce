import { createSafeRouter } from "../../lib/safeRouter";
import { prisma } from "../../lib/prisma";
import { requireAuth, requireRole, AuthedRequest } from "../../middleware/auth";
import { createPaymentOrder, verifyPaymentSignature } from "../../lib/payments";
import { notify } from "../../lib/notifications";
import { validateBody } from "../../lib/validate";
import { assertVendorOwner, HttpError } from "../../lib/authz";
import { computeSubOrderTotals, groupByVendor } from "../../lib/pricing";
import { checkoutSchema } from "../../lib/schemas";

const router = createSafeRouter();

/**
 * Checkout (Module 5): one cart -> one parent Order split into one SubOrder
 * per vendor (Module 5.3 lifecycle), with stock decrement and commission
 * calc done inside a single DB transaction so a half-finished checkout can
 * never leave stock or orders inconsistent.
 *
 * paymentMethod "cod" -> order is placed with paymentStatus "pending".
 * paymentMethod "online" -> a Razorpay order is created and returned to the
 * client to complete payment. The client-driven POST /:id/payment/verify
 * below is a fast UX confirmation only — POST /webhooks/razorpay (mounted
 * in app.ts) is the authoritative, server-to-server source of truth for
 * whether an online payment actually succeeded.
 */
router.post("/checkout", requireAuth, validateBody(checkoutSchema), async (req: AuthedRequest, res) => {
  const { shippingAddressId, paymentMethod } = req.body;
  const cart = await prisma.cart.findUnique({
    where: { userId: req.user!.id },
    include: { items: true },
  });
  if (!cart || cart.items.length === 0) {
    return res.status(400).json({ error: "empty_cart", message: "Cart is empty" });
  }

  const byVendor = groupByVendor(cart.items);

  try {
    const order = await prisma.$transaction(async (tx) => {
      // Re-check stock inside the transaction to avoid a race with another checkout.
      for (const item of cart.items) {
        const variant = await tx.variant.findUniqueOrThrow({ where: { id: item.variantId } });
        if (variant.stockQty < item.quantity) {
          throw new Error(`OUT_OF_STOCK:${variant.sku}`);
        }
      }

      const createdOrder = await tx.order.create({
        data: {
          userId: req.user!.id,
          shippingAddressId,
          paymentStatus: "pending",
          grandTotal: 0, // filled below once sub-order totals are known
        },
      });

      let grandTotal = 0;
      for (const [vendorId, items] of Object.entries(byVendor)) {
        const { subtotal, tax, shippingFee, total } = computeSubOrderTotals(items);
        grandTotal += total;

        await tx.subOrder.create({
          data: {
            orderId: createdOrder.id,
            vendorId,
            status: "placed",
            subtotal,
            shippingFee,
            tax,
            total,
            items: {
              create: items.map((i) => ({
                variantId: i.variantId,
                quantity: i.quantity,
                unitPrice: i.priceAtAdd,
              })),
            },
          },
        });

        for (const i of items) {
          await tx.variant.update({
            where: { id: i.variantId },
            data: { stockQty: { decrement: i.quantity } },
          });
        }
      }

      await tx.order.update({ where: { id: createdOrder.id }, data: { grandTotal } });
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      return tx.order.findUniqueOrThrow({
        where: { id: createdOrder.id },
        include: { subOrders: { include: { items: true } } },
      });
    });

    // Notify the customer and each vendor whose store got an order — best
    // effort, never blocks the checkout response.
    notify({
      userId: req.user!.id,
      type: "order_placed",
      title: "Order placed",
      body: `Your order (${order.subOrders.length} shipment${order.subOrders.length > 1 ? "s" : ""}) has been placed.`,
      data: { orderId: order.id },
    }).catch(() => {});
    for (const subOrder of order.subOrders) {
      prisma.vendor
        .findUnique({ where: { id: subOrder.vendorId } })
        .then((vendor) =>
          vendor
            ? notify({
                userId: vendor.ownerUserId,
                type: "order_placed",
                title: "New order received",
                body: `New order for ${vendor.storeName} — ₹${subOrder.total}.`,
                data: { orderId: order.id, subOrderId: subOrder.id },
              })
            : null
        )
        .catch(() => {});
    }

    if (paymentMethod === "cod") {
      return res.status(201).json(order);
    }

    // Online payment: create a gateway order the client completes via
    // Razorpay Checkout, and store its id on our Order so the webhook
    // (webhooks.routes.ts) can resolve a payment event back to this order.
    const gatewayOrder = await createPaymentOrder(order.grandTotal);
    await prisma.order.update({ where: { id: order.id }, data: { gatewayOrderId: gatewayOrder.gatewayOrderId } });
    res.status(201).json({ order, gatewayOrder });
  } catch (err: any) {
    if (typeof err.message === "string" && err.message.startsWith("OUT_OF_STOCK:")) {
      return res.status(409).json({
        error: "out_of_stock",
        message: `Not enough stock for SKU ${err.message.split(":")[1]}`,
      });
    }
    console.error(err);
    res.status(500).json({ error: "checkout_failed", message: "Could not complete checkout" });
  }
});

/**
 * Client-side fast path: confirms an online payment against Razorpay's
 * signature right after checkout completes, so the UI can show "paid"
 * immediately without waiting on the webhook. POST /webhooks/razorpay
 * (app.ts) re-confirms the same thing server-to-server and is what actually
 * governs downstream logic (payouts only pick up orders already paid) —
 * treat this endpoint as a UX nicety, not the ledger of record.
 */
router.post("/:id/payment/verify", requireAuth, async (req, res) => {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return res.status(400).json({ error: "bad_request", message: "razorpayOrderId, razorpayPaymentId, razorpaySignature required" });
  }
  const valid = verifyPaymentSignature({
    orderId: razorpayOrderId,
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
  });
  if (!valid) {
    return res.status(400).json({ error: "invalid_signature", message: "Payment verification failed" });
  }
  const order = await prisma.order.update({
    where: { id: req.params.id },
    data: { paymentStatus: "paid" },
  });
  notify({
    userId: order.userId,
    type: "payment_confirmed",
    title: "Payment confirmed",
    body: `Payment received for order ${order.id}.`,
    data: { orderId: order.id },
  }).catch(() => {});
  res.json(order);
});

router.get("/", requireAuth, async (req: AuthedRequest, res) => {
  const orders = await prisma.order.findMany({
    where: { userId: req.user!.id },
    include: { subOrders: { include: { items: true } } },
    orderBy: { createdAt: "desc" },
  });
  res.json(orders);
});

router.get("/:id", requireAuth, async (req: AuthedRequest, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { subOrders: { include: { items: true } } },
  });
  if (!order) return res.status(404).json({ error: "not_found", message: "Order not found" });
  // A customer may only see their own order; vendors/admins reach the same
  // data (scoped to their own vendor) via the sub-orders queue below.
  if (order.userId !== req.user!.id && req.user!.role !== "admin") {
    throw new HttpError(403, "You do not have access to this order");
  }
  res.json(order);
});

/** Vendor's incoming sub-orders queue (Module 2.4: Order management). */
router.get(
  "/vendor/:vendorId/suborders",
  requireAuth,
  requireRole("vendor_owner", "vendor_staff", "admin"),
  async (req: AuthedRequest, res) => {
    await assertVendorOwner(req.user!, req.params.vendorId);
    const { status } = req.query;
    const subOrders = await prisma.subOrder.findMany({
      where: { vendorId: req.params.vendorId, ...(status ? { status: String(status) } : {}) },
      include: { items: true, order: true, shipment: true },
      orderBy: { id: "desc" },
    });
    res.json(subOrders);
  }
);

/** Vendor updates their sub-order status (Module 2.4 Order management). */
router.patch(
  "/:orderId/suborders/:subOrderId/status",
  requireAuth,
  requireRole("vendor_owner", "vendor_staff", "admin"),
  async (req: AuthedRequest, res) => {
    const existing = await prisma.subOrder.findUnique({ where: { id: req.params.subOrderId } });
    if (!existing) return res.status(404).json({ error: "not_found", message: "Sub-order not found" });
    await assertVendorOwner(req.user!, existing.vendorId);

    const subOrder = await prisma.subOrder.update({
      where: { id: req.params.subOrderId },
      data: {
        status: req.body.status,
        ...(req.body.trackingNumber ? { trackingNumber: req.body.trackingNumber } : {}),
      },
      include: { order: true },
    });
    notify({
      userId: subOrder.order.userId,
      type: "order_status",
      title: "Order status updated",
      body: `Your shipment is now "${subOrder.status}".`,
      data: { orderId: subOrder.orderId, subOrderId: subOrder.id, status: subOrder.status },
    }).catch(() => {});
    res.json(subOrder);
  }
);

export default router;
