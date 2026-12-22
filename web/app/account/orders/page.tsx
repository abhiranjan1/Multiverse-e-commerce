"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../../lib/api";
import { money, dateOnly } from "../../../lib/format";
import { getUser } from "../../../lib/auth";
import { EmptyState, PageSpinner, StatusBadge } from "../../../components/ui";

interface OrderItem {
  id: string;
  quantity: number;
  unitPrice: number;
}
interface SubOrder {
  id: string;
  status: string;
  total: number;
  trackingNumber?: string;
  items: OrderItem[];
}
interface Order {
  id: string;
  grandTotal: number;
  paymentStatus: string;
  createdAt: string;
  subOrders: SubOrder[];
  shippingAddress?: { name: string; line1: string; city: string; state: string; pincode: string; phone: string };
}

export default function OrderHistoryPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    const user = getUser();
    setSignedIn(!!user);
    if (user) {
      api<Order[]>("/orders").then(setOrders).catch(() => setOrders([]));
    }
  }, []);

  if (signedIn === null) return <PageSpinner label="Loading..." />;

  if (!signedIn) {
    return (
      <main className="page-medium" style={{ paddingTop: 28, paddingBottom: 64 }}>
        <EmptyState
          title="Sign in to view your orders"
          body="Your order history is tied to your account."
          action={<Link href="/login" className="btn btn-primary">Sign in</Link>}
        />
      </main>
    );
  }

  if (!orders) return <PageSpinner label="Loading your orders..." />;

  return (
    <main className="page-medium" style={{ paddingTop: 28, paddingBottom: 64 }}>
      <h1 className="text-2xl font-extrabold mb-6">My Orders</h1>

      {orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          body="Once you place an order, it'll show up here with live status."
          action={<Link href="/" className="btn btn-primary">Browse products</Link>}
        />
      ) : (
        <div className="stack gap-4">
          {orders.map((order) => (
            <div key={order.id} className="card card-pad">
              <div className="row justify-between mb-3 wrap gap-2">
                <div>
                  <p className="font-semibold text-sm">Order #{order.id.slice(-8).toUpperCase()}</p>
                  <p className="text-xs text-faint">{dateOnly(order.createdAt)}</p>
                  {order.shippingAddress && (
                    <p className="text-xs text-faint mt-1">
                      Shipping to {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.pincode}
                    </p>
                  )}
                </div>
                <div className="row gap-2">
                  <StatusBadge status={order.paymentStatus} />
                  <span className="font-bold text-sm">{money(order.grandTotal)}</span>
                </div>
              </div>
              <div className="stack gap-2">
                {order.subOrders.map((so) => (
                  <div key={so.id} className="row justify-between" style={{ background: "var(--ink-50)", borderRadius: 10, padding: "10px 14px" }}>
                    <div>
                      <p className="text-sm font-medium">
                        {so.items.reduce((n, i) => n + i.quantity, 0)} item{so.items.length === 1 ? "" : "s"} · {money(so.total)}
                      </p>
                      {so.trackingNumber && <p className="text-xs text-muted mt-1">Tracking: {so.trackingNumber}</p>}
                    </div>
                    <StatusBadge status={so.status} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
