import { onRequest } from "firebase-functions/v2/https";
import * as crypto from "crypto";
import { db } from "../../lib/admin";
import { notify } from "../../lib/notifications";

/**
 * Replaces backend/src/modules/webhooks (Razorpay webhook route).
 * HTTPS function (not callable) since Razorpay calls this directly with no
 * Firebase Auth context — signature verification is the only trust check,
 * same as the Express version.
 */
export const razorpayWebhook = onRequest(async (req, res) => {
  const signature = req.headers["x-razorpay-signature"] as string | undefined;
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!)
    .update(JSON.stringify(req.body))
    .digest("hex");

  if (!signature || signature !== expected) {
    res.status(400).send("Invalid signature");
    return;
  }

  const event = req.body.event;
  const orderEntity = req.body.payload?.order?.entity;
  if (event !== "order.paid" || !orderEntity?.id) {
    res.status(200).send("Ignored");
    return;
  }

  const indexSnap = await db.doc(`gatewayOrderIndex/${orderEntity.id}`).get();
  if (!indexSnap.exists) {
    res.status(200).send("Unknown order");
    return;
  }

  const { orderId } = indexSnap.data()!;
  await db.doc(`orders/${orderId}`).update({ paymentStatus: "paid" });

  const orderSnap = await db.doc(`orders/${orderId}`).get();
  const buyerUid = orderSnap.data()?.userId;
  if (buyerUid) {
    await notify(buyerUid, "order_placed", "Order confirmed", "Your payment was received and your order is confirmed.", { orderId });
  }

  res.status(200).send("OK");
});
