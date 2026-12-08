"use client";

import { useState } from "react";
import { api } from "../../lib/api";

/** Module 5.2: Checkout — address, payment method, order summary, placing the order. */
export default function CheckoutPage() {
  const [address, setAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("online");
  const [order, setOrder] = useState<any>(null);
  const [error, setError] = useState("");

  async function placeOrder() {
    try {
      const result = await api("/orders/checkout", {
        method: "POST",
        body: { shippingAddressId: address || "addr_default", paymentMethod },
      });
      setOrder(result);
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (order) {
    return (
      <main style={{ maxWidth: 720, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
        <h1>Order placed!</h1>
        <p>Order ID: {order.id}</p>
        <p>{order.subOrders.length} vendor shipment(s), grand total ₹{order.grandTotal}</p>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 480, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <h1>Checkout</h1>
      <label>
        Delivery address
        <input value={address} onChange={(e) => setAddress(e.target.value)} style={{ display: "block", width: "100%", padding: 8, marginBottom: 12 }} />
      </label>
      <label>
        Payment method
        <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} style={{ display: "block", width: "100%", padding: 8, marginBottom: 12 }}>
          <option value="online">Card / UPI (gateway)</option>
          <option value="cod">Cash on Delivery</option>
        </select>
      </label>
      {error && <p style={{ color: "red" }}>{error}</p>}
      <button onClick={placeOrder}>Place order</button>
    </main>
  );
}
