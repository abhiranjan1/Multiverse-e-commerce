"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

interface Payout {
  id: string;
  period: string;
  gross: number;
  commission: number;
  net: number;
  status: string;
  createdAt: string;
}

/** Module 6.2: vendor payout history. */
export default function VendorPayoutsPage() {
  const [vendorId, setVendorId] = useState("");
  const [payouts, setPayouts] = useState<Payout[]>([]);

  useEffect(() => {
    if (vendorId) api<Payout[]>(`/payouts/vendors/${vendorId}`).then(setPayouts);
  }, [vendorId]);

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <h1>Payouts</h1>
      <label>
        Vendor ID
        <input
          value={vendorId}
          onChange={(e) => setVendorId(e.target.value)}
          style={{ display: "block", width: "100%", padding: 8, marginBottom: 16 }}
        />
      </label>

      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ textAlign: "left", borderBottom: "1px solid #ddd" }}>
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
              <td>{p.period}</td>
              <td>₹{p.gross}</td>
              <td>₹{p.commission}</td>
              <td>₹{p.net}</td>
              <td>{p.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {payouts.length === 0 && <p style={{ color: "#666" }}>No payouts yet.</p>}
    </main>
  );
}
