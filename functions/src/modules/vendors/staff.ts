import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { db, auth as adminAuth } from "../../lib/admin";
import { requireVendorAccess } from "../../lib/authz";
import { notify, auditLog } from "../../lib/notifications";

/**
 * Vendor team management — was entirely unimplemented despite being
 * designed into the data model from the start: `vendors/{vendorId}` has
 * always had a `staffUids: string[]` field (see firestore/DATA_MODEL.md),
 * firestore.rules and authz.ts's requireVendorAccess/isVendorStaffOf have
 * always checked for a `vendor_staff` custom claim, and the notifications
 * page has carried a `staff_invited` icon since the Firestore migration —
 * but nothing anywhere ever granted that claim or added a uid to
 * staffUids, so a vendor's store could only ever be worked by its single
 * owner. This adds the two callables that were missing: invite (owner/
 * admin only) and remove.
 */

const Invite = z.object({ vendorId: z.string(), email: z.string().email() });

export const inviteVendorStaff = onCall(async (req) => {
  const auth = await requireVendorAccess(req, req.data?.vendorId);
  const role = auth.token.role as string | undefined;
  if (role !== "vendor_owner" && role !== "admin") {
    throw new HttpsError("permission-denied", "Only the store owner can invite staff.");
  }
  const { vendorId, email } = Invite.parse(req.data);

  const vendorRef = db.doc(`vendors/${vendorId}`);
  const vendorSnap = await vendorRef.get();
  if (!vendorSnap.exists) throw new HttpsError("not-found", "Vendor not found.");

  let invitedUser;
  try {
    invitedUser = await adminAuth.getUserByEmail(email);
  } catch {
    throw new HttpsError(
      "not-found",
      "No Multiverse account exists for that email yet — ask them to sign up first, then invite them."
    );
  }

  const staffUids = (vendorSnap.data()!.staffUids ?? []) as string[];
  if (staffUids.includes(invitedUser.uid)) {
    throw new HttpsError("already-exists", "That person is already on this store's team.");
  }

  // Someone already running their own store, or already staff somewhere
  // else, isn't allowed to also join this one — a single vendorId claim
  // can't represent being staff at two stores at once, and silently
  // overwriting it would quietly lock them out of whichever store they
  // were in before.
  const existingRole = invitedUser.customClaims?.role;
  if (existingRole === "vendor_owner" || existingRole === "vendor_staff" || existingRole === "admin") {
    throw new HttpsError(
      "failed-precondition",
      "That person already has another role on Multiverse and can't be added as staff here."
    );
  }

  await adminAuth.setCustomUserClaims(invitedUser.uid, { role: "vendor_staff", vendorId });
  await vendorRef.update({ staffUids: [...staffUids, invitedUser.uid] });

  await notify(
    invitedUser.uid,
    "staff_invited",
    "You've joined a store team",
    `You now have staff access to ${vendorSnap.data()!.storeName} on Multiverse.`,
    { vendorId }
  );
  await auditLog(auth.uid, "vendor.staff_invite", "Vendor", vendorId, { invitedUid: invitedUser.uid, email });

  return { ok: true, uid: invitedUser.uid };
});

const Remove = z.object({ vendorId: z.string(), uid: z.string() });

export const removeVendorStaff = onCall(async (req) => {
  const auth = await requireVendorAccess(req, req.data?.vendorId);
  const role = auth.token.role as string | undefined;
  if (role !== "vendor_owner" && role !== "admin") {
    throw new HttpsError("permission-denied", "Only the store owner can remove staff.");
  }
  const { vendorId, uid } = Remove.parse(req.data);

  const vendorRef = db.doc(`vendors/${vendorId}`);
  const vendorSnap = await vendorRef.get();
  if (!vendorSnap.exists) throw new HttpsError("not-found", "Vendor not found.");

  const vendor = vendorSnap.data()!;
  if (uid === vendor.ownerUid) {
    throw new HttpsError("failed-precondition", "The store owner can't be removed as staff.");
  }

  const staffUids = ((vendor.staffUids ?? []) as string[]).filter((u) => u !== uid);
  await vendorRef.update({ staffUids });

  // Reset back to a plain customer rather than leaving a stale vendorId
  // claim pointing at a store this person no longer has any access to.
  const removedUser = await adminAuth.getUser(uid);
  if (removedUser.customClaims?.vendorId === vendorId) {
    await adminAuth.setCustomUserClaims(uid, { role: "customer" });
  }

  await auditLog(auth.uid, "vendor.staff_remove", "Vendor", vendorId, { removedUid: uid });
  return { ok: true };
});

const List = z.object({ vendorId: z.string() });

/**
 * firestore.rules locks `users/{uid}` reads to the owner/admin only (it
 * holds email/phone) — the same reason reviews.ts denormalizes a
 * reviewer name rather than letting the client join against it. A vendor
 * owner looking at their own team list has the same problem in reverse,
 * so this reads the staff members' names/emails via the Admin SDK
 * instead of leaving the web app to query `users` directly.
 */
export const listVendorStaff = onCall(async (req) => {
  await requireVendorAccess(req, req.data?.vendorId);
  const { vendorId } = List.parse(req.data);

  const vendorSnap = await db.doc(`vendors/${vendorId}`).get();
  if (!vendorSnap.exists) throw new HttpsError("not-found", "Vendor not found.");
  const vendor = vendorSnap.data()!;
  const staffUids = (vendor.staffUids ?? []) as string[];

  const members = await Promise.all(
    staffUids.map(async (uid) => {
      try {
        const u = await adminAuth.getUser(uid);
        return { uid, name: u.displayName ?? u.email ?? uid, email: u.email ?? "", isOwner: uid === vendor.ownerUid };
      } catch {
        return { uid, name: "(deleted account)", email: "", isOwner: uid === vendor.ownerUid };
      }
    })
  );

  return members;
});
