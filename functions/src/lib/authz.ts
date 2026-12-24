import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { Role, db } from "./admin";

/** Replaces backend/src/middleware/auth.ts + lib/authz.ts (JWT checks). */
export function requireAuth(req: CallableRequest) {
  if (!req.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  return req.auth;
}

export function requireRole(req: CallableRequest, ...roles: Role[]) {
  const auth = requireAuth(req);
  const role = auth.token.role as Role | undefined;
  if (!role || !roles.includes(role)) {
    throw new HttpsError("permission-denied", `Requires role: ${roles.join(" or ")}`);
  }
  return auth;
}

/**
 * vendor_owner/vendor_staff scoped to their own vendor, or admin for any
 * vendor. Also checks the vendor doc's own `status` is still live
 * (approved/active) — approveVendor's "suspend"/"reject" decisions only
 * ever updated that Firestore field, never the custom claims they were
 * granted on approval, so a suspended vendor's owner/staff kept full
 * createProduct/updateProduct/updateSubOrderStatus/etc. access purely
 * because the claim check here never looked at it. Async now (one extra
 * read) so every call site awaits it; admin bypasses this check entirely,
 * same as it always has for the claims check above it.
 */
export async function requireVendorAccess(req: CallableRequest, vendorId: string) {
  const auth = requireAuth(req);
  const role = auth.token.role as Role | undefined;
  if (role === "admin") return auth;
  if ((role === "vendor_owner" || role === "vendor_staff") && auth.token.vendorId === vendorId) {
    const vendorSnap = await db.doc(`vendors/${vendorId}`).get();
    const status = vendorSnap.data()?.status;
    if (status !== "approved" && status !== "active") {
      throw new HttpsError("permission-denied", "This vendor account is not currently active.");
    }
    return auth;
  }
  throw new HttpsError("permission-denied", "Not authorized for this vendor.");
}
