"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "../../lib/api";
import { money } from "../../lib/format";
import { Alert, Spinner } from "../../components/ui";
import { getUser } from "../../lib/auth";

interface OrderResult {
  id: string;
  grandTotal: number;
  subOrders: { id: string }[];
  paymentMethod?: "cod" | "online";
  razorpayOrderId?: string;
  razorpayKeyId?: string;
  razorpayAmount?: number;
  razorpayCurrency?: string;
}

// Razorpay's own checkout.js attaches `Razorpay` to window; it's loaded
// on demand (only when an online payment is actually started) rather than
// unconditionally in app layout, since most orders may still be COD.
let razorpayScriptPromise: Promise<void> | null = null;
function loadRazorpayScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if ((window as any).Razorpay) return Promise.resolve();
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Could not load the payment widget. Check your connection and try again."));
      document.body.appendChild(script);
    });
  }
  return razorpayScriptPromise;
}

export default function CheckoutPage() {
  const [name, setName] = useState("");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [pincode, setPincode] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [order, setOrder] = useState<OrderResult | null>(null);
  const [paymentPending, setPaymentPending] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function placeOrder(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const addressId = `addr_${encodeURIComponent(JSON.stringify({ name, line1, city, state, pincode, phone }))}`;
      const result = await api<OrderResult | { order: OrderResult }>("/orders/checkout", {
        method: "POST",
        body: { shippingAddressId: addressId, paymentMethod },
      });
      const placed = "order" in result ? result.order : result;

      if (placed.paymentMethod === "online" && placed.razorpayOrderId && placed.razorpayKeyId) {
        await loadRazorpayScript();
        const user = getUser();
        const rzp = new (window as any).Razorpay({
          key: placed.razorpayKeyId,
          order_id: placed.razorpayOrderId,
          amount: placed.razorpayAmount,
          currency: placed.razorpayCurrency ?? "INR",
          name: "Multiverse",
          description: `Order ${placed.id}`,
          prefill: { name: user?.name, email: user?.email, contact: phone },
          notes: { orderId: placed.id },
          handler: () => {
            // Razorpay confirms success to the browser here, but the order's
            // paymentStatus flips to "paid" only when razorpayWebhook (the
            // authoritative, server-to-server source of truth) receives and
            // verifies the signed webhook event — so this is "submitted",
            // not yet "confirmed paid".
            setPaymentPending(true);
            setOrder(placed);
          },
          modal: {
            ondismiss: () => {
              setError("Payment was cancelled. Your order is saved as unpaid — you can retry from My Orders, or it will be cancelled automatically if unpaid.");
              setLoading(false);
            },
          },
          theme: { color: "#7c3aed" },
        });
        rzp.on("payment.failed", () => {
          setError("Payment failed. Your order is saved as unpaid — you can retry from My Orders.");
          setLoading(false);
        });
        rzp.open();
        return;
      }

      setOrder(placed);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  if (order) {
    return (
      <main className="page-narrow" style={{ paddingTop: 72, paddingBottom: 64, textAlign: "center" }}>
        <div className="card card-pad-lg fade-in">
          <div style={{ fontSize: 48 }}>{paymentPending ? "⏳" : "🎉"}</div>
          <h1 className="text-2xl font-extrabold mt-3">
            {paymentPending ? "Payment submitted" : "Order placed!"}
          </h1>
          <p className="text-muted mt-2">
            {order.subOrders.length} vendor shipment{order.subOrders.length > 1 ? "s" : ""} · Total {money(order.grandTotal)}
          </p>
          {paymentPending && (
            <p className="text-xs text-faint mt-2">
              We're confirming your payment with the bank — this usually takes a few seconds and your order
              status will update automatically once it's done.
            </p>
          )}
          <p className="text-xs text-faint mt-2">Order ID: {order.id}</p>
          <div className="row gap-3 justify-center mt-6">
            <Link href="/account/orders" className="btn btn-primary">View my orders</Link>
            <Link href="/" className="btn btn-secondary">Continue shopping</Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page-narrow" style={{ paddingTop: 32, paddingBottom: 64 }}>
      <h1 className="text-2xl font-extrabold mb-6">Checkout</h1>
      <form className="card card-pad-lg grid-form" onSubmit={placeOrder}>
        <h3 className="font-bold text-base">Delivery address</h3>
        <div className="field">
          <label>Full name</label>
          <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label>Address</label>
          <input className="input" required placeholder="House no, street, area" value={line1} onChange={(e) => setLine1(e.target.value)} />
        </div>
        <div className="grid-form grid-form-2col">
          <div className="field">
            <label>City</label>
            <input className="input" required value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div className="field">
            <label>State</label>
            <input className="input" required value={state} onChange={(e) => setState(e.target.value)} />
          </div>
        </div>
        <div className="grid-form grid-form-2col">
          <div className="field">
            <label>Pincode</label>
            <input className="input" required value={pincode} onChange={(e) => setPincode(e.target.value)} />
          </div>
          <div className="field">
            <label>Phone</label>
            <input className="input" required value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>

        <h3 className="font-bold text-base mt-4">Payment method</h3>
        <div className="row gap-3">
          <label className={`chip ${paymentMethod === "online" ? "chip-active" : ""}`} style={{ cursor: "pointer" }}>
            <input type="radio" name="pm" value="online" checked={paymentMethod === "online"} onChange={() => setPaymentMethod("online")} style={{ marginRight: 6 }} />
            Card / UPI
          </label>
          <label className={`chip ${paymentMethod === "cod" ? "chip-active" : ""}`} style={{ cursor: "pointer" }}>
            <input type="radio" name="pm" value="cod" checked={paymentMethod === "cod"} onChange={() => setPaymentMethod("cod")} style={{ marginRight: 6 }} />
            Cash on delivery
          </label>
        </div>

        {error && <Alert kind="danger">{error}</Alert>}
        <button className="btn btn-primary btn-block mt-2" disabled={loading} type="submit">
          {loading ? <Spinner /> : "Place order"}
        </button>
      </form>
    </main>
  );
}
