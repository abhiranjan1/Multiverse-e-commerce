import { onSchedule } from "firebase-functions/v2/scheduler";
import { db } from "../../lib/admin";

/**
 * Replaces backend/src/modules/payouts (was a manually-triggered admin
 * route that grouped delivered SubOrders into Payouts). Runs weekly, same
 * idea as GaonSetu's autoPauseStaleListings scheduled function: query the
 * top-level subOrders mirror for delivered-but-unpaid items, group by
 * vendor, and create one Payout doc per vendor per run.
 */
export const generatePayouts = onSchedule("every monday 03:00", async () => {
  const snap = await db.collection("subOrders")
    .where("status", "==", "delivered")
    .where("payoutId", "==", null)
    .get();

  if (snap.empty) return;

  const byVendor = new Map<string, { id: string; total: number; commissionPercent: number }[]>();

  for (const doc of snap.docs) {
    const data = doc.data();
    const vendorId = data.vendorId as string;
    const subSnap = await db.doc(`vendors/${vendorId}/subscription/current`).get();
    const planId = subSnap.data()?.planId;
    const planSnap = planId ? await db.doc(`subscriptionPlans/${planId}`).get() : null;
    const commissionPercent = planSnap?.data()?.commissionPercent ?? 10; // default fallback commission
    const list = byVendor.get(vendorId) ?? [];
    list.push({ id: doc.id, total: data.total as number, commissionPercent });
    byVendor.set(vendorId, list);
  }

  for (const [vendorId, subOrders] of byVendor) {
    const gross = subOrders.reduce((s, o) => s + o.total, 0);
    const commission = subOrders.reduce((s, o) => s + o.total * (o.commissionPercent / 100), 0);
    const net = gross - commission;

    const payoutRef = db.collection("payouts").doc();
    const batch = db.batch();
    batch.set(payoutRef, {
      vendorId,
      period: new Date().toISOString().slice(0, 10),
      gross, commission, net,
      status: "pending",
      createdAt: new Date(),
      subOrderIds: subOrders.map((o) => o.id),
    });
    for (const o of subOrders) {
      batch.update(db.doc(`subOrders/${o.id}`), { payoutId: payoutRef.id });
      // The order-level copy under orders/{orderId}/subOrders/{id} is not
      // patched here since this mirror doesn't store orderId — TODO: add
      // orderId to the top-level subOrders mirror so both copies can be
      // kept in sync in one batch, same as manage.ts already does for status.
    }
    await batch.commit();
  }
});
