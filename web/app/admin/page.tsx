"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../lib/api";

interface Dashboard {
  gmv: number;
  totalOrders: number;
  activeVendors: number;
  totalVendors: number;
  activeSubscriptions: number;
  mrr: number;
}

/** Module 1.6: Super Admin dashboard. */
export default function AdminDashboard() {
  const [stats, setStats] = useState<Dashboard | null>(null);

  useEffect(() => {
    api<Dashboard>("/admin/dashboard").then(setStats).catch(() => {});
  }, []);

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <h1>Admin Dashboard</h1>
      <p>
        <Link href="/admin/subscriptions">Manage vendor subscriptions &amp; clients →</Link>
        {" · "}
        <Link href="/admin/payouts">Vendor payouts →</Link>
      </p>
      {stats && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginTop: 16 }}>
          <Stat label="GMV" value={`₹${stats.gmv}`} />
          <Stat label="Orders" value={stats.totalOrders} />
          <Stat label="Active vendors" value={`${stats.activeVendors} / ${stats.totalVendors}`} />
          <Stat label="Active subscriptions" value={stats.activeSubscriptions} />
          <Stat label="MRR" value={`₹${Math.round(stats.mrr)}`} />
        </div>
      )}
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16 }}>
      <div style={{ color: "#666", fontSize: 13 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700 }}>{value}</div>
    </div>
  );
}
