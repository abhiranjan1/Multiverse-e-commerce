"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { dateOnly } from "../../../lib/format";
import { Alert, EmptyState, PageSpinner, Spinner, StatusBadge } from "../../../components/ui";

interface Vendor {
  id: string;
  storeName: string;
  category: string;
  status: string;
  createdAt: string;
}

// approveVendor's "approve" action (the only path that ever sets a vendor
// live) writes status "approved", not "active" — "active" is a valid value
// in approveVendor's own decision enum, but nothing in this UI (or anywhere
// else) ever sends it, so a vendor can never actually reach status
// "active" through the app. The filter chips and the status checks below
// used to say "active" here, which meant the "Active" filter always came
// back empty and the Suspend button could never appear after approving a
// vendor — both silently dead once a vendor made it past "pending".
const FILTERS = ["pending", "approved", "suspended", "rejected", ""];

export default function AdminVendorsPage() {
  const [vendors, setVendors] = useState<Vendor[] | null>(null);
  const [filter, setFilter] = useState("pending");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  function load() {
    api<Vendor[]>(`/vendors${filter ? `?status=${filter}` : ""}`).then(setVendors).catch((e) => setError(e.message));
  }
  useEffect(load, [filter]);

  async function act(id: string, action: "approve" | "reject" | "suspend") {
    setBusy(id);
    try {
      await api(`/vendors/${id}/${action}`, { method: "POST" });
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <main>
      <h1 className="text-2xl font-extrabold mb-6">Vendor Approvals</h1>

      <div className="row gap-2 wrap mb-6">
        {FILTERS.map((f) => (
          <button key={f || "all"} className={`chip ${filter === f ? "chip-active" : ""}`} onClick={() => setFilter(f)}>
            {f ? f[0].toUpperCase() + f.slice(1) : "All"}
          </button>
        ))}
      </div>

      {error && <Alert kind="danger">{error}</Alert>}

      {vendors === null ? (
        <PageSpinner />
      ) : vendors.length === 0 ? (
        <EmptyState title="Nothing here" body="No vendors match this filter." />
      ) : (
        <div className="stack gap-3">
          {vendors.map((v) => (
            <div key={v.id} className="card card-pad row justify-between wrap gap-3">
              <div>
                <p className="font-semibold text-sm">{v.storeName}</p>
                <p className="text-xs text-muted mt-1">{v.category} · Registered {dateOnly(v.createdAt)}</p>
              </div>
              <div className="row gap-2 items-center">
                <StatusBadge status={v.status} />
                {v.status === "pending" && (
                  <>
                    <button className="btn btn-primary btn-sm" disabled={busy === v.id} onClick={() => act(v.id, "approve")}>
                      {busy === v.id ? <Spinner size={14} /> : "Approve"}
                    </button>
                    <button className="btn btn-secondary btn-sm" disabled={busy === v.id} onClick={() => act(v.id, "reject")}>
                      Reject
                    </button>
                  </>
                )}
                {(v.status === "approved" || v.status === "active") && (
                  <button className="btn btn-secondary btn-sm" disabled={busy === v.id} onClick={() => act(v.id, "suspend")}>
                    Suspend
                  </button>
                )}
                {v.status === "suspended" && (
                  <button className="btn btn-primary btn-sm" disabled={busy === v.id} onClick={() => act(v.id, "approve")}>
                    Reactivate
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
