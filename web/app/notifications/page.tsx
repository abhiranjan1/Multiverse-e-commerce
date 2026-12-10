"use client";

import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { relativeTime } from "../../lib/format";
import { EmptyState, PageSpinner } from "../../components/ui";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

const ICONS: Record<string, string> = {
  order_placed: "📦",
  order_status: "🚚",
  payment_confirmed: "💳",
  subscription_activated: "✅",
  subscription_deactivated: "⛔",
  payout_processed: "💰",
  staff_invited: "👥",
};

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[] | null>(null);

  function load() {
    api<NotificationItem[]>("/notifications").then(setNotifications);
  }
  useEffect(load, []);

  async function markRead(id: string) {
    await api(`/notifications/${id}/read`, { method: "POST" });
    load();
  }

  async function markAllRead() {
    await api("/notifications/read-all", { method: "POST" });
    load();
  }

  if (!notifications) return <PageSpinner label="Loading notifications..." />;

  return (
    <main className="page-medium" style={{ paddingTop: 28, paddingBottom: 64 }}>
      <div className="row justify-between mb-6">
        <h1 className="text-2xl font-extrabold">Notifications</h1>
        {notifications.some((n) => !n.read) && (
          <button className="btn btn-ghost btn-sm" onClick={markAllRead}>Mark all read</button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState title="You're all caught up" body="New updates about your orders and account will show up here." />
      ) : (
        <div className="stack gap-2">
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => !n.read && markRead(n.id)}
              className="card card-pad row gap-3"
              style={{
                cursor: n.read ? "default" : "pointer",
                background: n.read ? "var(--surface)" : "var(--brand-50)",
                borderColor: n.read ? "var(--ink-100)" : "var(--brand-200)",
              }}
            >
              <span style={{ fontSize: 22 }}>{ICONS[n.type] ?? "🔔"}</span>
              <div className="flex-1">
                <p className="font-semibold text-sm">{n.title}</p>
                <p className="text-sm text-muted mt-1">{n.body}</p>
                <p className="text-xs text-faint mt-1">{relativeTime(n.createdAt)}</p>
              </div>
              {!n.read && <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--brand-500)", flexShrink: 0, marginTop: 6 }} />}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
