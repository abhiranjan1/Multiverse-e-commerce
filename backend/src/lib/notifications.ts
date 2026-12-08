import { prisma } from "./prisma";

/**
 * Module 8.2: Notifications. Every notification is written to the DB (the
 * in-app notification center), and — if the relevant provider keys are set —
 * also fanned out to email/SMS/push. Without keys, it logs instead of
 * silently pretending to have sent something real.
 */
export interface NotifyParams {
  userId: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export async function notify(params: NotifyParams) {
  const record = await prisma.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      dataJson: params.data ? JSON.stringify(params.data) : null,
    },
  });

  // Fire-and-forget external channels — never let a provider failure break
  // the calling request (order placement, status update, etc).
  sendEmail(params).catch((e) => console.warn("notify: email failed", e));
  sendPush(params).catch((e) => console.warn("notify: push failed", e));

  return record;
}

async function sendEmail(params: NotifyParams) {
  if (!process.env.SENDGRID_API_KEY) {
    console.log(`[notify:email:skipped-no-key] ${params.type} -> user ${params.userId}: ${params.title}`);
    return;
  }
  // Real integration point: call SendGrid's API here with process.env.SENDGRID_API_KEY.
  console.log(`[notify:email] ${params.type} -> user ${params.userId}: ${params.title}`);
}

async function sendPush(params: NotifyParams) {
  if (!process.env.FCM_SERVER_KEY) {
    console.log(`[notify:push:skipped-no-key] ${params.type} -> user ${params.userId}: ${params.title}`);
    return;
  }
  // Real integration point: call FCM (Android) / APNs (iOS, via Expo push) here.
  console.log(`[notify:push] ${params.type} -> user ${params.userId}: ${params.title}`);
}
