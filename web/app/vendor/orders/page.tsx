"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { money } from "../../../lib/format";
import { useVendor } from "../../../lib/useVendor";
import { Alert, EmptyState, PageSpinner, Spinner, StatusBadge } from "../../../components/ui";

interface SubOrder {
  id: string;
  orderId: string;
  status: string;
  total: number;
  trackingNumber?: string;
  shipment?: { trackingNumber: string; courier: string } | null;
  items: { quantity: number }[];
  shippingAddress?: { name: string; line1: string; city: string; state: string; pincode: string; phone: string };
}

const STATUSES = ["placed", "confirmed", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"];

export default function VendorOrdersPage() {
  const { vendor, loading: vendorLoading } = useVendor();
  const [subOrders, setSubOrders] = useState<SubOrder[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  function load(vendorId: string) {
    api<SubOrder[]>(`/orders/vendor/${vendorId}/suborders`).then(setSubOrders);
  }
  useEffect(() => {
    if (vendor) load(vendor.id);
  }, [vendor?.id]);

  async function updateStatus(so: SubOrder, status: string) {
    setBusy(so.id);
    try {
      await api(`/orders/${so.orderId}/suborders/${so.id}/status`, { method: "PATCH", body: { status } });
      if (vendor) load(vendor.id);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  async function ship(so: SubOrder) {
    setBusy(so.id);
    try {
      await api(`/shipments/suborders/${so.id}`, { method: "POST" });
      if (vendor) load(vendor.id);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  if (vendorLoading) return <PageSpinner />;
  if (!vendor) return <EmptyState title="No store found" body="Register a store first from the vendor panel." />;

  return (
    <main>
      <h1 className="text-2xl font-extrabold mb-6">Order Queue</h1>
      {error && <Alert kind="danger">{error}</Alert>}

      {subOrders === null ? (
        <PageSpinner />
      ) : subOrders.length === 0 ? (
        <EmptyState title="No orders yet" body="Orders for your products will appear here." />
      ) : (
        <div className="stack gap-3 mt-3">
          {subOrders.map((so) => (
            <div key={so.id} className="card card-pad row gap-4 wrap justify-between">
              <div>
                <p className="font-semibold text-sm">Order #{so.orderId.slice(-8).toUpperCase()}</p>
                <p className="text-xs text-muted mt-1">
                  {so.items.reduce((n, i) => n + i.quantity, 0)} item(s) · {money(so.total)}
                </p>
                {so.shippingAddress && (
                  <p className="text-xs text-faint mt-1">
                    Ship to: {so.shippingAddress.name}, {so.shippingAddress.line1}, {so.shippingAddress.city},{" "}
                    {so.shippingAddress.state} {so.shippingAddress.pincode} · {so.shippingAddress.phone}
                  </p>
                )}
              </div>
              <div className="row gap-2 items-center">
                <StatusBadge status={so.status} />
                <select
                  className="select"
                  style={{ width: "auto" }}
                  value={so.status}
                  disabled={busy === so.id}
                  onChange={(e) => updateStatus(so, e.target.value)}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
                  ))}
                </select>
                {so.shipment ? (
                  <span className="text-xs text-muted">Tracking: {so.shipment.trackingNumber}</span>
                ) : (
                  <button className="btn btn-secondary btn-sm" disabled={busy === so.id} onClick={() => ship(so)}>
                    {busy === so.id ? <Spinner size={14} /> : "Create shipment"}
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
