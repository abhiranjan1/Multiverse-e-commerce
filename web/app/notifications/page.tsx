"use client";

import { useEffect, useState } from "react";
import { api } from "../../lib/api";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

/** Module 8.2: in-app notification center. */
export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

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

  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>Notifications</h1>
        <button onClick={markAllRead}>Mark all read</button>
      </div>
      {notifications.length === 0 && <p style={{ color: "#666" }}>No notifications yet.</p>}
      {notifications.map((n) => (
        <div
          key={n.id}
          onClick={() => !n.read && markRead(n.id)}
          style={{
            border: "1px solid #eee",
            borderRadius: 8,
            padding: 12,
            marginBottom: 8,
            background: n.read ? "white" : "#f0f7ff",
            cursor: n.read ? "default" : "pointer",
          }}
        >
          <strong>{n.title}</strong>
          <p style={{ margin: "4px 0", color: "#444" }}>{n.body}</p>
          <span style={{ fontSize: 12, color: "#999" }}>{new Date(n.createdAt).toLocaleString()}</span>
        </div>
      ))}
    </main>
  );
}
