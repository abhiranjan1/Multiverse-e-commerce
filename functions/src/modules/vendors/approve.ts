import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { db, auth as adminAuth } from "../../lib/admin";
import { requireRole } from "../../lib/authz";

const Input = z.object({
  vendorId: z.string(),
  decision: z.enum(["approved", "rejected", "suspended", "active"]),
});

/**
 * Replaces backend/src/modules/vendors (admin approve/reject/suspend route).
 * Grants the 'vendor_owner' custom claim + vendorId on approval — this is
 * the Firestore-rules equivalent of the old Prisma role check — and logs to
 * auditLogs (was the AuditLog table).
 */
export const approveVendor = onCall(async (req) => {
  const auth = requireRole(req, "admin");
  const { vendorId, decision } = Input.parse(req.data);

  const vendorRef = db.doc(`vendors/${vendorId}`);
  const vendorSnap = await vendorRef.get();
  if (!vendorSnap.exists) throw new HttpsError("not-found", "Vendor not found.");
  const vendor = vendorSnap.data()!;

  await vendorRef.update({ status: decision });

  if (decision === "approved") {
    await adminAuth.setCustomUserClaims(vendor.ownerUid, {
      role: "vendor_owner",
      vendorId,
    });
  }

  await db.collection("auditLogs").add({
    actorUid: auth.uid,
    action: `vendor.${decision}`,
    targetType: "Vendor",
    targetId: vendorId,
    createdAt: new Date(),
  });

  return { ok: true };
});
