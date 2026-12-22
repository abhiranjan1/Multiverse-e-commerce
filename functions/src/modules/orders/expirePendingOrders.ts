import { onSchedule } from "firebase-functions/v2/scheduler";
import { db } from "../../lib/admin";

/**
 * checkout.ts decrements variant stock and creates the Order/SubOrders
 * *before* the Razorpay order exists (Firestore transactions can't span the
 * external API call — see the comment on checkout()). If the customer never
 * completes payment — closes the tab, lets the Razorpay modal time out,
 * or the payment fails and they abandon the retry — the order is left
 * sitting at paymentStatus "pending" forever, and the stock it locked is
 * never returned to sale. This was tracked as a TODO on checkout.ts and had
 * no implementation at all.
 *
 * This runs every 15 minutes, finds "pending" (online-payment, unpaid)
 * orders older than 60 minutes, and:
 *   - restocks every variant the order locked,
 *   - marks the order and its subOrders "cancelled".
 *
 * Cash-on-delivery orders are unaffected — they're created with
 * paymentStatus "cod_pending", never "pending", so this query never
 * touches them.
 */
const STALE_AFTER_MS = 60 * 60 * 1000;

export const expirePendingOrders = onSchedule(
  { schedule: "every 15 minutes", timeZone: "Asia/Kolkata" },
  async () => {
    const cutoff = new Date(Date.now() - STALE_AFTER_MS);
    const snap = await db
      .collection("orders")
      .where("paymentStatus", "==", "pending")
      .where("createdAt", "<=", cutoff)
      .get();

    for (const orderDoc of snap.docs) {
      const subSnap = await orderDoc.ref.collection("subOrders").get();

      const batch = db.batch();
      for (const subDoc of subSnap.docs) {
        if (subDoc.data().status === "cancelled") continue;
        batch.update(subDoc.ref, { status: "cancelled" });
        batch.update(db.doc(`subOrders/${subDoc.id}`), { status: "cancelled" });
      }
      batch.update(orderDoc.ref, { paymentStatus: "cancelled" });
      await batch.commit();

      // Restock every variant this order locked. One transaction per
      // variant (not per order) since variants can repeat across subOrders
      // only in theory, and a per-document transaction is simplest to keep
      // correct under concurrent stock changes elsewhere.
      for (const subDoc of subSnap.docs) {
        const items = (subDoc.data().items ?? []) as {
          productId: string; variantId: string; quantity: number;
        }[];
        for (const item of items) {
          const variantRef = db.doc(`products/${item.productId}/variants/${item.variantId}`);
          await db.runTransaction(async (tx) => {
            const vSnap = await tx.get(variantRef);
            if (!vSnap.exists) return;
            tx.update(variantRef, { stockQty: (vSnap.data()?.stockQty ?? 0) + item.quantity });
          });
        }
      }
    }
  }
);
