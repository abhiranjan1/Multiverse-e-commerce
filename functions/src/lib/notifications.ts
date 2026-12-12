import { db } from "./admin";

/** Replaces backend/src/lib/notifications.ts (was a Prisma Notification.create wrapper). */
export async function notify(userId: string, type: string, title: string, body: string, data?: Record<string, unknown>) {
  await db.collection("notifications").add({
    userId, type, title, body,
    data: data ?? null,
    read: false,
    createdAt: new Date(),
  });
}

export async function auditLog(actorUid: string, action: string, targetType: string, targetId: string, meta?: Record<string, unknown>) {
  await db.collection("auditLogs").add({
    actorUid, action, targetType, targetId,
    meta: meta ?? null,
    createdAt: new Date(),
  });
}
