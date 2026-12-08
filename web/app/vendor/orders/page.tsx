"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

interface SubOrder {
  id: string;
  orderId: string;
  status: string;
  total: number;
  trackingNumber?: string;
  shipment?: { trackingNumber: string; courier: string } | null;
  items: { title?: string; quantity: number }[];
}

const STATUSES = ["placed", "confirmed", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"];

/** Module 2.4: vendor's order queue — update status, create a shipment. */
export default function VendorOrdersPage() {
  const [vendorId, setVendorId] = useState("");
  const [subOrders, setSubOrders] = useState<SubOrder[]>([]);
  const [error, setError] = useState("");

  function load() {
    if (!vendorId) return;
    api<SubOrder[]>(`/orders/vendor/${vendorId}/suborders`).then(setSubOrders);
  }
  useEffect(load, [vendorId]);

  async function updateStatus(so: SubOrder, status: string) {
    try {
      await api(`/orders/${so.orderId}/suborders/${so.id}/status`, { method: "PATCH", body: { status } });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function ship(so: SubOrder) {
    try {
      await api(`/shipments/suborders/${so.id}`, { method: "POST" });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <main style={{ maxWidth: 800, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <h1>Order Queue</h1>
      <input
        placeholder="Vendor ID"
        value={vendorId}
        onChange={(e) => setVendorId(e.target.value)}
        style={{ display: "block", width: "100%", padding: 8, marginBottom: 16 }}
      />
      {error && <p style={{ color: "red" }}>{error}</p>}

      {subOrders.map((so) => (
        <div key={so.id} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16, marginBottom: 12 }}>
          <strong>Order {so.orderId.slice(0, 10)}</strong> — ₹{so.total} — <em>{so.status}</em>
          <ul>
            {so.items.map((i, idx) => (
              <li key={idx}>
                {i.title ?? "Item"} × {i.quantity}
              </li>
            ))}
          </ul>
          <select value={so.status} onChange={(e) => updateStatus(so, e.target.value)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {so.shipment ? (
            <span style={{ marginLeft: 12 }}>
              Tracking: {so.shipment.trackingNumber} ({so.shipment.courier})
            </span>
          ) : (
            <button style={{ marginLeft: 12 }} onClick={() => ship(so)}>
              Create shipment
            </button>
          )}
        </div>
      ))}
      {subOrders.length === 0 && vendorId && <p style={{ color: "#666" }}>No orders yet.</p>}
    </main>
  );
}
