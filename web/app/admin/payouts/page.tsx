"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { money, dateOnly } from "../../../lib/format";
import { Alert, EmptyState, PageSpinner, Spinner, StatusBadge } from "../../../components/ui";

interface Payout {
  id: string;
  vendor?: { storeName: string };
  period: string;
  gross: number;
  commission: number;
  net: number;
  status: string;
  createdAt: string;
}
interface VendorOpt {
  id: string;
  storeName: string;
}

export default function AdminPayoutsPage() {
  const [payouts, setPayouts] = useState<Payout[] | null>(null);
  const [vendors, setVendors] = useState<VendorOpt[]>([]);
  const [vendorId, setVendorId] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [message, setMessage] = useState("");
  const [generating, setGenerating] = useState(false);

  function load() {
    api<Payout[]>("/payouts").then(setPayouts);
  }
  useEffect(load, []);
  useEffect(() => {
    api<VendorOpt[]>("/vendors?status=active").then((v) => {
      setVendors(v);
      if (v[0]) setVendorId(v[0].id);
    });
  }, []);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    try {
      const result = await api<{ message?: string }>(`/payouts/vendors/${vendorId}/generate`, {
        method: "POST",
        body: { periodStart, periodEnd },
      });
      setMessage(result.message ?? "Payout generated.");
      load();
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <main>
      <h1 className="text-2xl font-extrabold mb-6">Vendor Payouts</h1>

      <form className="card card-pad-lg mb-8" onSubmit={generate}>
        <h3 className="font-bold text-base mb-4">Generate a payout</h3>
        <div className="grid-form grid-form-2col">
          <div className="field">
            <label>Vendor</label>
            <select className="select" value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>{v.storeName}</option>
              ))}
            </select>
          </div>
          <div />
          <div className="field">
            <label>Period start</label>
            <input className="input" type="date" required value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
          </div>
          <div className="field">
            <label>Period end</label>
            <input className="input" type="date" required value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
          </div>
        </div>
        <button className="btn btn-primary mt-4" disabled={generating || !vendorId} type="submit">
          {generating ? <Spinner /> : "Generate payout"}
        </button>
        {message && <Alert kind="info">{message}</Alert>}
        <p className="text-xs text-faint mt-3">
          Aggregates every delivered, paid sub-order in range not already paid out, applies the vendor's plan commission %, and marks it processed.
        </p>
      </form>

      {payouts === null ? (
        <PageSpinner />
      ) : payouts.length === 0 ? (
        <EmptyState title="No payouts yet" body="Generate the first payout above." />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Vendor</th><th>Period</th><th>Gross</th><th>Commission</th><th>Net</th><th>Status</th><th>Date</th></tr>
            </thead>
            <tbody>
              {payouts.map((p) => (
                <tr key={p.id}>
                  <td className="font-medium">{p.vendor?.storeName}</td>
                  <td>{p.period}</td>
                  <td>{money(p.gross)}</td>
                  <td className="text-muted">−{money(p.commission)}</td>
                  <td className="font-semibold">{money(p.net)}</td>
                  <td><StatusBadge status={p.status} /></td>
                  <td className="text-muted">{dateOnly(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
