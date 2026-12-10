"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../lib/api";
import { money } from "../../lib/format";
import { PageSpinner } from "../../components/ui";

interface Dashboard {
  gmv: number;
  totalOrders: number;
  activeVendors: number;
  totalVendors: number;
  activeSubscriptions: number;
  mrr: number;
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Dashboard | null>(null);

  useEffect(() => {
    api<Dashboard>("/admin/dashboard").then(setStats).catch(() => {});
  }, []);

  const links = [
    { href: "/admin/vendors", label: "Vendor approvals", icon: "🏪" },
    { href: "/admin/subscriptions", label: "Clients & subscriptions", icon: "📋" },
    { href: "/admin/payouts", label: "Payouts", icon: "💰" },
  ];

  return (
    <main>
      <h1 className="text-2xl font-extrabold mb-6">Admin Dashboard</h1>

      {!stats ? (
        <PageSpinner />
      ) : (
        <div className="grid-products mb-8">
          <Stat label="GMV" value={money(stats.gmv)} icon={ICONS.gmv} tone="brand" />
          <Stat label="Total orders" value={stats.totalOrders} icon={ICONS.orders} tone="info" />
          <Stat label="Active vendors" value={`${stats.activeVendors} / ${stats.totalVendors}`} icon={ICONS.vendors} tone="success" />
          <Stat label="Active subscriptions" value={stats.activeSubscriptions} icon={ICONS.subs} tone="warning" />
          <Stat label="MRR" value={money(Math.round(stats.mrr))} icon={ICONS.mrr} tone="brand" />
        </div>
      )}

      <h2 className="section-title mb-4">Manage</h2>
      <div className="grid-products">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="card card-hover card-pad stack gap-2">
            <span style={{ fontSize: 28 }}>{l.icon}</span>
            <h3 className="font-bold text-lg">{l.label}</h3>
          </Link>
        ))}
      </div>
    </main>
  );
}

const TONE_CLASS: Record<string, string> = {
  brand: "stat-icon",
  success: "stat-icon stat-icon-success",
  warning: "stat-icon stat-icon-warning",
  info: "stat-icon stat-icon-info",
};

const ICONS: Record<string, React.ReactNode> = {
  gmv: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  ),
  orders: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 8l-9-5-9 5 9 5 9-5Z" /><path d="M3 8v8l9 5 9-5V8" />
    </svg>
  ),
  vendors: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l1.5-5h15L21 9" /><path d="M3 9h18v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9Z" />
    </svg>
  ),
  subs: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 2v4M16 2v4M3 10h18" />
    </svg>
  ),
  mrr: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 17l6-6 4 4 7-8" /><path d="M14 7h6v6" />
    </svg>
  ),
};

function Stat({ label, value, icon, tone }: { label: string; value: string | number; icon?: React.ReactNode; tone?: keyof typeof TONE_CLASS }) {
  return (
    <div className="card card-pad stat-card">
      {icon && <div className={TONE_CLASS[tone ?? "brand"]}>{icon}</div>}
      <div>
        <div className="text-2xl font-extrabold">{value}</div>
        <div className="text-sm text-muted mt-1">{label}</div>
      </div>
    </div>
  );
}
