import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { Role } from "./admin";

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

/** vendor_owner/vendor_staff scoped to their own vendor, or admin for any vendor. */
export function requireVendorAccess(req: CallableRequest, vendorId: string) {
  const auth = requireAuth(req);
  const role = auth.token.role as Role | undefined;
  if (role === "admin") return auth;
  if ((role === "vendor_owner" || role === "vendor_staff") && auth.token.vendorId === vendorId) {
    return auth;
  }
  throw new HttpsError("permission-denied", "Not authorized for this vendor.");
}
