import { prisma } from "./prisma";

/** Thrown to produce a specific HTTP status via the centralized error handler. */
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Authorization gate for every vendor-scoped write (products, orders,
 * shipments, subscriptions, payouts): confirms the signed-in user is an
 * admin, the vendor's own owner, or an invited staff member (VendorStaff)
 * before the caller touches that vendor's data. Without this,
 * `requireRole("vendor_owner")` alone only proves *a* vendor owner is
 * calling — not that it's *this* vendor's owner, which is exactly the IDOR
 * gap this closes.
 */
export async function assertVendorOwner(user: { id: string; role: string }, vendorId: string) {
  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId } });
  if (!vendor) throw new HttpError(404, "Vendor not found");
  if (user.role === "admin" || vendor.ownerUserId === user.id) return vendor;

  const staffMembership = await prisma.vendorStaff.findUnique({
    where: { vendorId_userId: { vendorId, userId: user.id } },
  });
  if (!staffMembership) throw new HttpError(403, "You do not have access to this vendor");
  return vendor;
}
