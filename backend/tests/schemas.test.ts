import { describe, it, expect } from "vitest";
import {
  signupSchema,
  loginSchema,
  checkoutSchema,
  createProductSchema,
  generatePayoutSchema,
} from "../src/lib/schemas";

describe("signupSchema", () => {
  it("accepts a valid signup payload and lowercases/trims the email", () => {
    const result = signupSchema.safeParse({
      name: "Priya",
      email: "  Priya@Example.COM  ",
      password: "longenough123",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("priya@example.com");
  });

  it("rejects a password shorter than 8 characters", () => {
    const result = signupSchema.safeParse({ name: "Priya", email: "priya@example.com", password: "short" });
    expect(result.success).toBe(false);
  });

  it("silently drops a client-supplied `role` field rather than trusting it", () => {
    // This is the exact shape of the privilege-escalation payload the old
    // endpoint was vulnerable to — confirming the schema strips it (zod
    // drops unknown keys by default) is what actually protects signup now.
    const result = signupSchema.safeParse({
      name: "Attacker",
      email: "attacker@example.com",
      password: "longenough123",
      role: "admin",
    });
    expect(result.success).toBe(true);
    if (result.success) expect((result.data as any).role).toBeUndefined();
  });

  it("rejects a malformed email", () => {
    const result = signupSchema.safeParse({ name: "Priya", email: "not-an-email", password: "longenough123" });
    expect(result.success).toBe(false);
  });
});

describe("loginSchema", () => {
  it("rejects a missing password", () => {
    expect(loginSchema.safeParse({ email: "a@b.com" }).success).toBe(false);
  });
});

describe("checkoutSchema", () => {
  it("accepts cod and online as the only valid payment methods", () => {
    expect(checkoutSchema.safeParse({ shippingAddressId: "addr_1", paymentMethod: "cod" }).success).toBe(true);
    expect(checkoutSchema.safeParse({ shippingAddressId: "addr_1", paymentMethod: "online" }).success).toBe(true);
  });

  it("rejects an arbitrary payment method string", () => {
    // Regression guard: the web checkout page used to send "card", which
    // this schema would have rejected outright — see the fix in
    // web/app/checkout/page.tsx.
    expect(checkoutSchema.safeParse({ shippingAddressId: "addr_1", paymentMethod: "card" }).success).toBe(false);
  });
});

describe("createProductSchema", () => {
  it("requires at least one variant", () => {
    const result = createProductSchema.safeParse({
      vendorId: "v1",
      categoryId: "c1",
      title: "Rice",
      variants: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a non-positive price", () => {
    const result = createProductSchema.safeParse({
      vendorId: "v1",
      categoryId: "c1",
      title: "Rice",
      variants: [{ sku: "SKU1", price: 0, stockQty: 10 }],
    });
    expect(result.success).toBe(false);
  });

  it("accepts a well-formed product payload", () => {
    const result = createProductSchema.safeParse({
      vendorId: "v1",
      categoryId: "c1",
      title: "Rice",
      variants: [{ sku: "SKU1", price: 199, stockQty: 50 }],
    });
    expect(result.success).toBe(true);
  });
});

describe("generatePayoutSchema", () => {
  it("accepts ISO date-only strings", () => {
    expect(generatePayoutSchema.safeParse({ periodStart: "2026-01-01", periodEnd: "2026-01-31" }).success).toBe(
      true
    );
  });

  it("rejects a non-date string", () => {
    expect(generatePayoutSchema.safeParse({ periodStart: "not-a-date", periodEnd: "2026-01-31" }).success).toBe(
      false
    );
  });
});
