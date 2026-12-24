"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../lib/api";
import { getUser, SessionUser } from "../../lib/auth";
import { useVendor } from "../../lib/useVendor";
import { Alert, EmptyState, PageSpinner, Spinner, StatusBadge } from "../../components/ui";

function RegisterVendorForm({ onDone }: { onDone: () => void }) {
  const [storeName, setStoreName] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api("/vendors/register", { method: "POST", body: { storeName, category } });
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-narrow" style={{ paddingTop: 48, paddingBottom: 64 }}>
      <div className="card card-pad-lg">
        <h1 className="text-2xl font-extrabold">Start selling on Multiverse</h1>
        <p className="text-muted text-sm mt-1 mb-6">Register your store — an admin will review and approve it shortly.</p>
        <form className="grid-form" onSubmit={submit}>
          <div className="field">
            <label>Store name</label>
            <input className="input" required placeholder="e.g. FreshMart Grocers" value={storeName} onChange={(e) => setStoreName(e.target.value)} />
          </div>
          <div className="field">
            <label>Category</label>
            <input className="input" required placeholder="e.g. Grocery, Electronics, Apparel" value={category} onChange={(e) => setCategory(e.target.value)} />
          </div>
          {error && <Alert kind="danger">{error}</Alert>}
          <button className="btn btn-primary btn-block mt-2" disabled={loading} type="submit">
            {loading ? <Spinner /> : "Register store"}
          </button>
        </form>
      </div>
    </main>
  );
}

export default function VendorPanel() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [userChecked, setUserChecked] = useState(false);
  const { vendor, loading, reload } = useVendor();

  useEffect(() => {
    setUser(getUser());
    setUserChecked(true);
  }, []);

  if (!userChecked) return <PageSpinner label="Loading..." />;

  if (!user) {
    return (
      <main className="page-narrow" style={{ paddingTop: 64 }}>
        <EmptyState
          title="Sign in to access the vendor panel"
          body="You need an account to register or manage a store."
          action={<Link href="/login" className="btn btn-primary">Sign in</Link>}
        />
      </main>
    );
  }

  if (loading) return <PageSpinner label="Loading your store..." />;

  if (!vendor) return <RegisterVendorForm onDone={reload} />;

  if (vendor.status === "pending") {
    return (
      <main className="page-narrow" style={{ paddingTop: 64 }}>
        <EmptyState title="Application under review" body={`${vendor.storeName} is pending admin approval. We'll notify you once it's live.`} />
      </main>
    );
  }
  if (vendor.status === "rejected") {
    return (
      <main className="page-narrow" style={{ paddingTop: 64 }}>
        <EmptyState title="Application not approved" body="Your store registration was not approved. Contact support for details." />
      </main>
    );
  }

  const links = [
    { href: "/vendor/products", label: "Products", desc: "Add, edit and publish your catalog", icon: "🛍️" },
    { href: "/vendor/orders", label: "Orders", desc: "Track and fulfill incoming orders", icon: "📦" },
    { href: "/vendor/payouts", label: "Payouts", desc: "View your earnings history", icon: "💰" },
    { href: "/vendor/subscription", label: "Subscription", desc: "Manage your plan and billing", icon: "⭐" },
    { href: "/vendor/team", label: "Team", desc: "Invite staff to help run your store", icon: "👥" },
  ];

  return (
    <main>
      <div className="row justify-between wrap gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">{vendor.storeName}</h1>
          <p className="text-muted text-sm mt-1">{vendor.category}</p>
        </div>
        <div className="row gap-2">
          <StatusBadge status={vendor.status} />
          {vendor.subscription && <StatusBadge status={vendor.subscription.status} />}
        </div>
      </div>

      {vendor.subscription?.plan && (
        <div className="card card-pad mb-6 row justify-between wrap gap-2">
          <p className="text-sm">
            Current plan: <strong>{vendor.subscription.plan.name}</strong> (₹{vendor.subscription.plan.price}/mo)
          </p>
          <Link href="/vendor/subscription" className="text-sm text-brand font-semibold">Manage plan →</Link>
        </div>
      )}

      <div className="grid-products">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="card card-hover card-pad stack gap-2">
            <span style={{ fontSize: 28 }}>{l.icon}</span>
            <h3 className="font-bold text-lg">{l.label}</h3>
            <p className="text-sm text-muted">{l.desc}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
