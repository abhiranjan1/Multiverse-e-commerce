"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { money, dateOnly } from "../../../lib/format";
import { useVendor } from "../../../lib/useVendor";
import { EmptyState, PageSpinner, StatusBadge } from "../../../components/ui";

interface Payout {
  id: string;
  period: string;
  gross: number;
  commission: number;
  net: number;
  status: string;
  createdAt: string;
}

export default function VendorPayoutsPage() {
  const { vendor, loading: vendorLoading } = useVendor();
  const [payouts, setPayouts] = useState<Payout[] | null>(null);

  useEffect(() => {
    if (vendor) api<Payout[]>(`/payouts/vendors/${vendor.id}`).then(setPayouts);
  }, [vendor?.id]);

  if (vendorLoading) return <PageSpinner />;
  if (!vendor) return <EmptyState title="No store found" body="Register a store first from the vendor panel." />;

  const totalNet = (payouts ?? []).reduce((sum, p) => sum + p.net, 0);

  return (
    <main>
      <div className="row justify-between mb-6">
        <h1 className="text-2xl font-extrabold">Payouts</h1>
        <div className="card card-pad" style={{ textAlign: "right" }}>
          <p className="text-xs text-muted">Total earned</p>
          <p className="font-extrabold text-lg">{money(totalNet)}</p>
        </div>
      </div>

      {payouts === null ? (
        <PageSpinner />
      ) : payouts.length === 0 ? (
        <EmptyState title="No payouts yet" body="Payouts are generated periodically by the platform admin." />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Period</th><th>Gross</th><th>Commission</th><th>Net</th><th>Status</th><th>Date</th>
              </tr>
            </thead>
            <tbody>
              {payouts.map((p) => (
                <tr key={p.id}>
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
