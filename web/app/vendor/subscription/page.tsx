"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { money } from "../../../lib/format";
import { useVendor } from "../../../lib/useVendor";
import { Alert, EmptyState, PageSpinner, Spinner, StatusBadge } from "../../../components/ui";

interface Plan {
  id: string;
  name: string;
  price: number;
  billingCycle: string;
  maxProducts?: number;
  maxOrdersPerMonth?: number;
  commissionPercent: number;
}
interface SubscriptionInfo {
  subscription: { id: string; status: string; planId: string; nextBillingDate: string };
  plan: Plan;
}

export default function VendorSubscriptionPage() {
  const { vendor, loading: vendorLoading } = useVendor();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [current, setCurrent] = useState<SubscriptionInfo | null>(null);
  const [error, setError] = useState("");
  const [subscribing, setSubscribing] = useState<string | null>(null);

  useEffect(() => {
    api<Plan[]>("/subscriptions/plans").then(setPlans);
  }, []);

  useEffect(() => {
    if (!vendor) return;
    api<SubscriptionInfo>(`/subscriptions/vendors/${vendor.id}`)
      .then(setCurrent)
      .catch(() => setCurrent(null));
  }, [vendor?.id]);

  async function subscribe(planId: string) {
    if (!vendor) return;
    setSubscribing(planId);
    setError("");
    try {
      await api(`/subscriptions/vendors/${vendor.id}/subscribe`, { method: "POST", body: { planId } });
      const updated = await api<SubscriptionInfo>(`/subscriptions/vendors/${vendor.id}`);
      setCurrent(updated);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubscribing(null);
    }
  }

  if (vendorLoading) return <PageSpinner />;
  if (!vendor) return <EmptyState title="No store found" body="Register a store first from the vendor panel." />;

  return (
    <main>
      <h1 className="text-2xl font-extrabold mb-2">Subscription</h1>
      <p className="text-muted text-sm mb-6">Choose the plan that fits your store's growth.</p>

      {current && (
        <div className="card card-pad mb-6 row justify-between wrap gap-2">
          <p className="text-sm">
            Current plan: <strong>{current.plan.name}</strong> — next billing {new Date(current.subscription.nextBillingDate).toLocaleDateString()}
          </p>
          <StatusBadge status={current.subscription.status} />
        </div>
      )}

      {error && <Alert kind="danger">{error}</Alert>}

      <div className="grid-products mt-4">
        {plans.map((plan) => {
          // Checking for subscription.status === "active" here meant this
          // never lit up after a normal subscribe flow: assignSubscriptionPlan
          // always writes status "trial" (nothing in the app ever promotes
          // a subscription to "active" except an admin's explicit
          // setSubscriptionActive call) — so every plan kept showing
          // "Choose plan" even for the one the vendor just subscribed to.
          // Plan identity (which plan this is) and billing status (trial/
          // active/past_due, already shown via the StatusBadge above) are
          // two different things; only the former should decide this.
          const isCurrent = !!current && current.plan.id === plan.id;
          return (
            <div key={plan.id} className={`card card-pad-lg stack gap-3 ${isCurrent ? "" : "card-hover"}`} style={isCurrent ? { borderColor: "var(--brand-400)", boxShadow: "var(--shadow-glow)" } : undefined}>
              <div className="row justify-between items-start">
                <h3 className="font-bold text-lg">{plan.name}</h3>
                {isCurrent && <span className="badge badge-brand">Current</span>}
              </div>
              <div>
                <span className="text-2xl font-extrabold">{money(plan.price)}</span>
                <span className="text-sm text-muted">/{plan.billingCycle === "annual" ? "year" : "month"}</span>
              </div>
              <ul className="stack gap-2 text-sm text-muted" style={{ listStyle: "none", padding: 0 }}>
                <li>✓ {plan.maxProducts ? `Up to ${plan.maxProducts} products` : "Unlimited products"}</li>
                <li>✓ {plan.maxOrdersPerMonth ? `${plan.maxOrdersPerMonth} orders/month` : "Unlimited orders"}</li>
                <li>✓ {plan.commissionPercent}% commission</li>
              </ul>
              <button
                className={`btn btn-block ${isCurrent ? "btn-secondary" : "btn-primary"}`}
                disabled={isCurrent || subscribing === plan.id}
                onClick={() => subscribe(plan.id)}
              >
                {subscribing === plan.id ? <Spinner /> : isCurrent ? "Current plan" : "Choose plan"}
              </button>
            </div>
          );
        })}
      </div>
    </main>
  );
}
