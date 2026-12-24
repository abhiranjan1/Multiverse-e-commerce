import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { db } from "../../lib/admin";
import { requireVendorAccess } from "../../lib/authz";
import { notify } from "../../lib/notifications";

/**
 * Replaces backend/src/modules/orders (vendor/admin status-update route).
 * Listing orders needs no callable: the frontend queries
 * orders where userId == uid (buyer) or the top-level subOrders mirror
 * where vendorId == vendorId (vendor), both allowed directly by
 * firestore.rules with the indexes in firestore.indexes.json.
 */
const UpdateStatus = z.object({
  orderId: z.string(),
  subOrderId: z.string(),
  status: z.enum(["placed", "confirmed", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"]),
  trackingNumber: z.string().optional(),
});

export const updateSubOrderStatus = onCall(async (req) => {
  const { orderId, subOrderId, status, trackingNumber } = UpdateStatus.parse(req.data);

  const subOrderRef = db.doc(`orders/${orderId}/subOrders/${subOrderId}`);
  const subOrderSnap = await subOrderRef.get();
  if (!subOrderSnap.exists) throw new HttpsError("not-found", "Sub-order not found.");
  const subOrder = subOrderSnap.data()!;
  await requireVendorAccess(req, subOrder.vendorId);

  const patch: Record<string, unknown> = { status };
  if (trackingNumber) patch.trackingNumber = trackingNumber;

  // Keep the top-level mirror (used for vendor-scoped queries) in sync.
  const batch = db.batch();
  batch.update(subOrderRef, patch);
  batch.update(db.doc(`subOrders/${subOrderId}`), patch);
  await batch.commit();

  const orderSnap = await db.doc(`orders/${orderId}`).get();
  const buyerUid = orderSnap.data()?.userId;
  if (buyerUid) {
    await notify(buyerUid, "order_status", "Order update", `Your order is now ${status.replace(/_/g, " ")}.`, { orderId, subOrderId });
  }

  return { ok: true };
});

/** Replaces backend/src/modules/shipments (create-shipment route). */
const CreateShipment = z.object({
  orderId: z.string(),
  subOrderId: z.string(),
  courier: z.string().default("self"),
  trackingNumber: z.string(),
});

export const createShipment = onCall(async (req) => {
  const { orderId, subOrderId, courier, trackingNumber } = CreateShipment.parse(req.data);
  const subOrderRef = db.doc(`orders/${orderId}/subOrders/${subOrderId}`);
  const subOrderSnap = await subOrderRef.get();
  if (!subOrderSnap.exists) throw new HttpsError("not-found", "Sub-order not found.");
  await requireVendorAccess(req, subOrderSnap.data()!.vendorId);

  const shipment = { courier, trackingNumber, labelUrl: null, status: "created", createdAt: new Date() };
  const batch = db.batch();
  batch.update(subOrderRef, { shipment, status: "shipped", trackingNumber });
  batch.update(db.doc(`subOrders/${subOrderId}`), { shipment, status: "shipped", trackingNumber });
  await batch.commit();

  const orderSnap = await db.doc(`orders/${orderId}`).get();
  const buyerUid = orderSnap.data()?.userId;
  if (buyerUid) {
    await notify(buyerUid, "order_status", "Order shipped", `Tracking number: ${trackingNumber}`, { orderId, subOrderId });
  }
  return { ok: true };
});
