"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { money, dateOnly } from "../../../lib/format";
import { Alert, EmptyState, PageSpinner, Spinner, StatusBadge } from "../../../components/ui";

interface ClientRow {
  subscription: {
    id: string;
    vendorId: string;
    status: string;
    nextBillingDate: string;
  };
  vendor: { id: string; storeName: string } | undefined;
  plan: { name: string; price: number } | undefined;
}

const STATUS_OPTIONS = ["", "trial", "active", "past_due", "suspended", "cancelled"];

export default function AdminSubscriptionsPage() {
  const [clients, setClients] = useState<ClientRow[] | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  function load() {
    api<ClientRow[]>(`/subscriptions/admin/clients${statusFilter ? `?status=${statusFilter}` : ""}`)
      .then(setClients)
      .catch((e) => setError(e.message));
  }
  useEffect(load, [statusFilter]);

  async function toggle(vendorId: string, action: "activate" | "deactivate") {
    const reason = action === "deactivate" ? window.prompt("Reason for deactivation?") ?? "" : undefined;
    setBusy(vendorId);
    try {
      await api(`/subscriptions/vendors/${vendorId}/${action}`, { method: "POST", body: { reason } });
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <main>
      <h1 className="text-2xl font-extrabold mb-2">Clients &amp; Subscriptions</h1>
      <p className="text-muted text-sm mb-6">Activate or deactivate any vendor's subscription — overrides automated billing.</p>

      <div className="row gap-2 wrap mb-6">
        {STATUS_OPTIONS.map((s) => (
          <button key={s || "all"} className={`chip ${statusFilter === s ? "chip-active" : ""}`} onClick={() => setStatusFilter(s)}>
            {s ? s.replace(/_/g, " ") : "All"}
          </button>
        ))}
      </div>

      {error && <Alert kind="danger">{error}</Alert>}

      {clients === null ? (
        <PageSpinner />
      ) : clients.length === 0 ? (
        <EmptyState title="No clients found" body="No vendor subscriptions match this filter." />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Vendor</th><th>Plan</th><th>Status</th><th>Next billing</th><th>Action</th></tr>
            </thead>
            <tbody>
              {clients.map((row) => (
                <tr key={row.subscription.id}>
                  <td className="font-medium">{row.vendor?.storeName ?? row.subscription.vendorId}</td>
                  <td>{row.plan?.name} ({money(row.plan?.price)})</td>
                  <td><StatusBadge status={row.subscription.status} /></td>
                  <td className="text-muted">{dateOnly(row.subscription.nextBillingDate)}</td>
                  <td>
                    {row.subscription.status === "suspended" ? (
                      <button className="btn btn-primary btn-sm" disabled={busy === row.subscription.vendorId} onClick={() => toggle(row.subscription.vendorId, "activate")}>
                        {busy === row.subscription.vendorId ? <Spinner size={14} /> : "Activate"}
                      </button>
                    ) : (
                      <button className="btn btn-secondary btn-sm" disabled={busy === row.subscription.vendorId} onClick={() => toggle(row.subscription.vendorId, "deactivate")}>
                        {busy === row.subscription.vendorId ? <Spinner size={14} /> : "Deactivate"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
