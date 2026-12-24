import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { z } from "zod";
import { db } from "../../lib/admin";
import { requireRole, requireVendorAccess } from "../../lib/authz";
import { notify, auditLog } from "../../lib/notifications";

/** Replaces backend/src/modules/subscriptions. */

const AssignPlan = z.object({ vendorId: z.string(), planId: z.string() });

export const assignSubscriptionPlan = onCall(async (req) => {
  const auth = await requireVendorAccess(req, req.data?.vendorId);
  const { vendorId, planId } = AssignPlan.parse(req.data);

  const nextBillingDate = new Date();
  nextBillingDate.setMonth(nextBillingDate.getMonth() + 1);

  await db.doc(`vendors/${vendorId}/subscription/current`).set({
    planId,
    status: "trial",
    startDate: new Date(),
    nextBillingDate,
    manuallyDeactivated: false,
    deactivationReason: null,
  });

  await auditLog(auth.uid, "subscription.assign", "VendorSubscription", vendorId, { planId });
  return { ok: true };
});

const SetActive = z.object({
  vendorId: z.string(),
  active: z.boolean(),
  reason: z.string().optional(),
});

export const setSubscriptionActive = onCall(async (req) => {
  const auth = requireRole(req, "admin");
  const { vendorId, active, reason } = SetActive.parse(req.data);
  await db.doc(`vendors/${vendorId}/subscription/current`).update({
    status: active ? "active" : "suspended",
    manuallyDeactivated: !active,
    deactivationReason: active ? null : (reason ?? null),
  });
  await auditLog(auth.uid, active ? "subscription.activate" : "subscription.deactivate", "VendorSubscription", vendorId, { reason });

  const vendorSnap = await db.doc(`vendors/${vendorId}`).get();
  if (vendorSnap.exists) {
    await notify(vendorSnap.data()!.ownerUid, active ? "subscription_activated" : "subscription_deactivated",
      active ? "Subscription activated" : "Subscription deactivated",
      active ? "Your subscription is active again." : `Your subscription was deactivated.${reason ? " Reason: " + reason : ""}`);
  }
  return { ok: true };
});

/**
 * Monthly billing run — was a manual/implicit part of the subscriptions
 * route. For every subscription past its nextBillingDate: create an
 * Invoice (status 'pending'), advance nextBillingDate a month, and flip
 * status to 'past_due' if the previous invoice was never marked paid.
 * Payment collection itself still needs a Razorpay flow wired up the same
 * way checkout.ts does it — left as a TODO, same as GaonSetu left its own
 * payment-collection gaps noted in SECURITY.md.
 */
export const runMonthlyBilling = onSchedule(
  { schedule: "1 of month 04:00", timeZone: "Asia/Kolkata" },
  async () => {
    const snap = await db.collectionGroup("subscription")
      .where("status", "in", ["trial", "active", "past_due"])
      .where("nextBillingDate", "<=", new Date())
      .get();

    for (const doc of snap.docs) {
      const data = doc.data();
      const invoicesRef = doc.ref.collection("invoices");
      const lastInvoiceSnap = await invoicesRef.orderBy("issuedAt", "desc").limit(1).get();
      const lastUnpaid = !lastInvoiceSnap.empty && lastInvoiceSnap.docs[0].data().status !== "paid";

      const planSnap = await db.doc(`subscriptionPlans/${data.planId}`).get();
      const amount = planSnap.data()?.price ?? 0;

      await invoicesRef.add({ amount, status: "pending", issuedAt: new Date() });

      const next = new Date(data.nextBillingDate.toDate());
      next.setMonth(next.getMonth() + 1);
      await doc.ref.update({
        nextBillingDate: next,
        status: lastUnpaid ? "past_due" : data.status,
      });
    }
  }
);
