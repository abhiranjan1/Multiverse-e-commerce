import { onRequest } from "firebase-functions/v2/https";
import * as crypto from "crypto";
import { db } from "../../lib/admin";
import { notify } from "../../lib/notifications";

/**
 * Replaces backend/src/modules/webhooks (Razorpay webhook route).
 * HTTPS function (not callable) since Razorpay calls this directly with no
 * Firebase Auth context — signature verification is the only trust check,
 * same as the Express version.
 *
 * `secrets` binds the Secret Manager value set via
 * `firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET` to
 * process.env.RAZORPAY_WEBHOOK_SECRET at runtime — without this option the
 * env var is never populated, regardless of the secret being set, and the
 * HMAC check below would throw on every webhook call.
 *
 * TEMPORARILY UNBOUND — see the matching note on checkout.ts: `firebase
 * deploy` validates this secret against Secret Manager before deploying
 * anything, and it doesn't exist yet. Razorpay has no webhook URL to call
 * yet anyway (no live keys), so this function is effectively dormant until
 * the binding is restored alongside real keys.
 */
export const razorpayWebhook = onRequest(
  async (req, res) => {
  const signature = req.headers["x-razorpay-signature"] as string | undefined;
  // Razorpay signs the exact raw bytes it sent, not a round-tripped
  // JSON.stringify(req.body) — key order, number formatting, and unicode
  // escaping in re-serialized JSON aren't guaranteed to match the original
  // wire bytes, so the old code could reject genuinely valid webhook
  // deliveries (leaving a paid order stuck at "pending" forever) depending
  // on how Express/V8 happened to re-stringify that payload. Firebase
  // Functions v2's onRequest (Express under the hood) exposes the raw body
  // as a Buffer specifically for this kind of signature check.
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!)
    .update(req.rawBody)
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
