import { onSchedule } from "firebase-functions/v2/scheduler";
import { onCall } from "firebase-functions/v2/https";
import { z } from "zod";
import { db } from "../../lib/admin";
import { requireRole } from "../../lib/authz";
import { notify } from "../../lib/notifications";
import type { Query, DocumentData } from "firebase-admin/firestore";

/**
 * Replaces backend/src/modules/payouts. Groups delivered-but-unpaid
 * SubOrders (from the top-level mirror, which now carries orderId — see
 * checkout.ts) by vendor and writes one Payout doc per vendor, patching
 * payoutId onto both the mirror and the per-order subcollection copy in
 * the same batch so they can't drift.
 */
async function runPayoutGeneration(query: Query<DocumentData>) {
  const snap = await query.get();
  if (snap.empty) return { vendorsPaid: 0 };

  const byVendor = new Map<string, { id: string; orderId: string; subtotal: number; commissionPercent: number }[]>();

  for (const doc of snap.docs) {
    const data = doc.data();
    const vendorId = data.vendorId as string;
    const subSnap = await db.doc(`vendors/${vendorId}/subscription/current`).get();
    const planId = subSnap.data()?.planId;
    const planSnap = planId ? await db.doc(`subscriptionPlans/${planId}`).get() : null;
    const commissionPercent = planSnap?.data()?.commissionPercent ?? 10; // default fallback commission
    const list = byVendor.get(vendorId) ?? [];
    // Pay out on `subtotal` (the vendor's actual product revenue), never
    // `total` (subtotal + the platform's flat shipping fee + government
    // tax) — `total` includes money that was never the vendor's to begin
    // with, so taking a commission off it and remitting the rest would
    // both underpay the vendor and leak the tax/shipping portions into
    // their payout.
    list.push({ id: doc.id, orderId: data.orderId, subtotal: data.subtotal as number, commissionPercent });
    byVendor.set(vendorId, list);
  }

  for (const [vendorId, subOrders] of byVendor) {
    const gross = subOrders.reduce((s, o) => s + o.subtotal, 0);
    const commission = subOrders.reduce((s, o) => s + o.subtotal * (o.commissionPercent / 100), 0);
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
      if (o.orderId) {
        batch.update(db.doc(`orders/${o.orderId}/subOrders/${o.id}`), { payoutId: payoutRef.id });
      }
    }
    await batch.commit();

    // The notifications page has carried a "payout_processed" icon since
    // the Firestore migration, but nothing ever sent one — a vendor had no
    // way to learn a payout had landed short of checking the payouts page
    // themselves. generatePayouts runs weekly on a schedule they aren't
    // watching, so this is the only prompt they'd get.
    const vendorSnap = await db.doc(`vendors/${vendorId}`).get();
    if (vendorSnap.exists) {
      await notify(
        vendorSnap.data()!.ownerUid,
        "payout_processed",
        "Payout processed",
        `A payout of ${net.toFixed(2)} has been generated for ${subOrders.length} delivered order(s).`,
        { payoutId: payoutRef.id, net }
      );
    }
  }

  return { vendorsPaid: byVendor.size };
}

/** Weekly scheduled run across every vendor. */
export const generatePayouts = onSchedule(
  { schedule: "every monday 03:00", timeZone: "Asia/Kolkata" },
  async () => {
    await runPayoutGeneration(
      db.collection("subOrders").where("status", "==", "delivered").where("payoutId", "==", null)
    );
  }
);

/** Replaces the old admin "generate payout for vendor X now" button. */
export const generatePayoutForVendor = onCall(async (req) => {
  requireRole(req, "admin");
  const { vendorId } = z.object({ vendorId: z.string() }).parse(req.data);
  const result = await runPayoutGeneration(
    db.collection("subOrders")
      .where("vendorId", "==", vendorId)
      .where("status", "==", "delivered")
      .where("payoutId", "==", null)
  );
  return result.vendorsPaid > 0 ? { message: "Payout generated." } : { message: "Nothing to pay out." };
});
