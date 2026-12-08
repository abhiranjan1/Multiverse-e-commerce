import { describe, it, expect, vi, beforeEach } from "vitest";

const vendorFindUnique = vi.fn();
const vendorStaffFindUnique = vi.fn();

// Mocked so this test never touches a real database — assertVendorOwner is
// pure authorization logic over whatever Prisma returns, which is exactly
// what we want to pin down without needing Postgres running.
vi.mock("../src/lib/prisma", () => ({
  prisma: {
    vendor: { findUnique: vendorFindUnique },
    vendorStaff: { findUnique: vendorStaffFindUnique },
  },
}));

import { assertVendorOwner, HttpError } from "../src/lib/authz";

const VENDOR_ID = "vendor_1";
const OWNER_ID = "user_owner";

beforeEach(() => {
  vendorFindUnique.mockReset();
  vendorStaffFindUnique.mockReset();
});

describe("assertVendorOwner", () => {
  it("throws 404 when the vendor doesn't exist", async () => {
    vendorFindUnique.mockResolvedValue(null);
    await expect(assertVendorOwner({ id: "anyone", role: "customer" }, VENDOR_ID)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("allows an admin regardless of who owns the vendor", async () => {
    vendorFindUnique.mockResolvedValue({ id: VENDOR_ID, ownerUserId: OWNER_ID });
    const vendor = await assertVendorOwner({ id: "some_admin", role: "admin" }, VENDOR_ID);
    expect(vendor.id).toBe(VENDOR_ID);
    // Admin bypass should short-circuit before ever checking staff membership.
    expect(vendorStaffFindUnique).not.toHaveBeenCalled();
  });

  it("allows the vendor's own owner", async () => {
    vendorFindUnique.mockResolvedValue({ id: VENDOR_ID, ownerUserId: OWNER_ID });
    const vendor = await assertVendorOwner({ id: OWNER_ID, role: "vendor_owner" }, VENDOR_ID);
    expect(vendor.id).toBe(VENDOR_ID);
  });

  it("allows an invited staff member of this vendor", async () => {
    vendorFindUnique.mockResolvedValue({ id: VENDOR_ID, ownerUserId: OWNER_ID });
    vendorStaffFindUnique.mockResolvedValue({ vendorId: VENDOR_ID, userId: "staff_1" });
    const vendor = await assertVendorOwner({ id: "staff_1", role: "vendor_staff" }, VENDOR_ID);
    expect(vendor.id).toBe(VENDOR_ID);
  });

  it("rejects a vendor_owner from a DIFFERENT vendor — the core IDOR this guards against", async () => {
    vendorFindUnique.mockResolvedValue({ id: VENDOR_ID, ownerUserId: OWNER_ID });
    vendorStaffFindUnique.mockResolvedValue(null);
    await expect(
      assertVendorOwner({ id: "some_other_vendor_owner", role: "vendor_owner" }, VENDOR_ID)
    ).rejects.toMatchObject({ status: 403 });
  });

  it("rejects a plain customer with no staff membership", async () => {
    vendorFindUnique.mockResolvedValue({ id: VENDOR_ID, ownerUserId: OWNER_ID });
    vendorStaffFindUnique.mockResolvedValue(null);
    await expect(assertVendorOwner({ id: "customer_1", role: "customer" }, VENDOR_ID)).rejects.toThrow(HttpError);
  });
});
