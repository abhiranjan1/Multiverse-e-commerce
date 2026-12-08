"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

interface Payout {
  id: string;
  vendor?: { storeName: string };
  period: string;
  gross: number;
  commission: number;
  net: number;
  status: string;
}

/** Module 1.4 / 6.2: admin generates and reviews vendor payouts. */
export default function AdminPayoutsPage() {
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [vendorId, setVendorId] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [message, setMessage] = useState("");

  function load() {
    api<Payout[]>("/payouts").then(setPayouts);
  }
  useEffect(load, []);

  async function generate() {
    try {
      const result = await api<{ message?: string }>(`/payouts/vendors/${vendorId}/generate`, {
        method: "POST",
        body: { periodStart, periodEnd },
      });
      setMessage(result.message ?? "Payout generated.");
      load();
    } catch (e: any) {
      setMessage(e.message);
    }
  }

  return (
    <main style={{ maxWidth: 800, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <h1>Vendor Payouts</h1>

      <section style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16, marginBottom: 24 }}>
        <h3>Generate a payout</h3>
        <input placeholder="Vendor ID" value={vendorId} onChange={(e) => setVendorId(e.target.value)} />
        <input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
        <input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
        <button onClick={generate}>Generate</button>
        {message && <p>{message}</p>}
        <p style={{ fontSize: 13, color: "#666" }}>
          Aggregates every delivered, paid sub-order in range not already paid out, applies the
          vendor's plan commission %, and marks it processed.
        </p>
      </section>

      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ textAlign: "left", borderBottom: "1px solid #ddd" }}>
            <th>Vendor</th>
            <th>Period</th>
            <th>Gross</th>
            <th>Commission</th>
            <th>Net</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {payouts.map((p) => (
            <tr key={p.id} style={{ borderBottom: "1px solid #eee" }}>
              <td>{p.vendor?.storeName}</td>
              <td>{p.period}</td>
              <td>₹{p.gross}</td>
              <td>₹{p.commission}</td>
              <td>₹{p.net}</td>
              <td>{p.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
