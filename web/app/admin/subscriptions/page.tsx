"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";

interface ClientRow {
  subscription: {
    id: string;
    vendorId: string;
    status: string;
    nextBillingDate: string;
    manuallyDeactivated?: boolean;
  };
  vendor: { id: string; storeName: string; status: string } | undefined;
  plan: { name: string; price: number } | undefined;
}

/**
 * Module 7.3 / the specifically-requested feature: admin screen to manage
 * subscriptions/clients and activate or deactivate them.
 * Sign in at /login with the seeded admin account (admin@example.com /
 * ChangeMe123!) first — this page calls admin-only endpoints.
 */
export default function AdminSubscriptionsPage() {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [error, setError] = useState("");

  function load() {
    api<ClientRow[]>(`/subscriptions/admin/clients${statusFilter ? `?status=${statusFilter}` : ""}`)
      .then(setClients)
      .catch((e) => setError(e.message));
  }
  useEffect(load, [statusFilter]);

  async function toggle(vendorId: string, action: "activate" | "deactivate") {
    const reason = action === "deactivate" ? prompt("Reason for deactivation?") ?? "" : undefined;
    try {
      await api(`/subscriptions/vendors/${vendorId}/${action}`, { method: "POST", body: { reason } });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <h1>Clients & Subscriptions</h1>
      <p>Activate or deactivate any vendor's subscription — overrides automated billing.</p>

      <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ marginBottom: 16 }}>
        <option value="">All statuses</option>
        <option value="trial">Trial</option>
        <option value="active">Active</option>
        <option value="past_due">Past due</option>
        <option value="suspended">Suspended</option>
        <option value="cancelled">Cancelled</option>
      </select>

      {error && <p style={{ color: "red" }}>{error}</p>}

      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ textAlign: "left", borderBottom: "1px solid #ddd" }}>
            <th>Vendor</th>
            <th>Plan</th>
            <th>Status</th>
            <th>Next billing</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {clients.map((row) => (
            <tr key={row.subscription.id} style={{ borderBottom: "1px solid #eee" }}>
              <td>{row.vendor?.storeName ?? row.subscription.vendorId}</td>
              <td>{row.plan?.name} (₹{row.plan?.price})</td>
              <td>{row.subscription.status}</td>
              <td>{new Date(row.subscription.nextBillingDate).toLocaleDateString()}</td>
              <td>
                {row.subscription.status === "suspended" ? (
                  <button onClick={() => toggle(row.subscription.vendorId, "activate")}>Activate</button>
                ) : (
                  <button onClick={() => toggle(row.subscription.vendorId, "deactivate")}>Deactivate</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
