import { createSafeRouter } from "../../lib/safeRouter";
import { prisma } from "../../lib/prisma";
import { verifyWebhookSignature } from "../../lib/payments";
import { notify } from "../../lib/notifications";

const router = createSafeRouter();

/**
 * Server-to-server Razorpay webhook — the authoritative source of truth for
 * payment status. POST /orders/:id/payment/verify (orders.routes.ts) is a
 * client-driven fast path for UX only; a client can go offline, close the
 * tab, or simply never call it, and a dishonest client could try to call it
 * with a forged signature. The webhook fires from Razorpay's own servers
 * regardless of what the browser does afterwards, so it's what should
 * actually gate anything downstream that matters (payouts only consider
 * sub-orders on orders already marked "paid").
 *
 * Needs the *raw* request body to check the signature, so this route is
 * mounted in app.ts with `express.raw()` ahead of the global
 * `express.json()` — don't move this router's mount point without keeping
 * that ordering.
 */
router.post("/razorpay", async (req, res) => {
  const signature = req.header("x-razorpay-signature");
  const rawBody = (req.body as Buffer).toString("utf8");

  if (!signature || !verifyWebhookSignature(rawBody, signature)) {
    return res.status(400).json({ error: "invalid_signature", message: "Webhook signature check failed" });
  }

  const event = JSON.parse(rawBody);
  const gatewayOrderId: string | undefined = event?.payload?.payment?.entity?.order_id;

  if (gatewayOrderId && (event.event === "payment.captured" || event.event === "payment.failed")) {
    const order = await prisma.order.findUnique({ where: { gatewayOrderId } });
    if (!order) {
      console.warn(`[webhook:razorpay] no order found for gateway order ${gatewayOrderId}`);
    } else if (event.event === "payment.captured") {
      if (order.paymentStatus !== "paid") {
        await prisma.order.update({ where: { id: order.id }, data: { paymentStatus: "paid" } });
        notify({
          userId: order.userId,
          type: "payment_confirmed",
          title: "Payment confirmed",
          body: `Payment received for order ${order.id}.`,
          data: { orderId: order.id },
        }).catch(() => {});
      }
    } else if (event.event === "payment.failed") {
      if (order.paymentStatus === "pending") {
        await prisma.order.update({ where: { id: order.id }, data: { paymentStatus: "failed" } });
      }
    }
  }

  // Always 200 once the signature checks out — Razorpay retries on
  // non-2xx, and retrying a webhook we've already processed just duplicates
  // work (the `paymentStatus !== "paid"` check above keeps that idempotent).
  res.json({ received: true });
});

export default router;
