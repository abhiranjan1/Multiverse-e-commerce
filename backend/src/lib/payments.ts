import crypto from "crypto";
import Razorpay from "razorpay";

/**
 * Module 6.1: payment gateway integration. Razorpay is used here as the
 * concrete provider (swap for Stripe/PayU following the same two functions
 * if you pick a different gateway — nothing else in the codebase needs to
 * change).
 */
const razorpay =
  process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    ? new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      })
    : null;

export interface GatewayOrder {
  gatewayOrderId: string;
  amount: number;
  currency: string;
}

/** Creates a gateway order for the customer to pay against (client completes payment via Razorpay Checkout). */
export async function createPaymentOrder(amountInRupees: number): Promise<GatewayOrder> {
  if (!razorpay) {
    throw new Error(
      "Payment gateway not configured — set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env"
    );
  }
  const order = await razorpay.orders.create({
    amount: Math.round(amountInRupees * 100), // paise
    currency: "INR",
    payment_capture: true,
  });
  return { gatewayOrderId: order.id, amount: amountInRupees, currency: "INR" };
}

/** Verifies the signature Razorpay sends back after a successful checkout, before marking an order paid. */
export function verifyPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");
  return expected === params.signature;
}

/** Verifies an incoming Razorpay webhook body against its signature header. */
export function verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return expected === signatureHeader;
}
