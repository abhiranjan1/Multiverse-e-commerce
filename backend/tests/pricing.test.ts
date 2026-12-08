import { describe, it, expect } from "vitest";
import { computeSubOrderTotals, groupByVendor, TAX_RATE, FLAT_SHIPPING } from "../src/lib/pricing";

describe("computeSubOrderTotals", () => {
  it("sums subtotal across items, applies tax rate, and adds flat shipping", () => {
    const totals = computeSubOrderTotals([
      { priceAtAdd: 100, quantity: 2 }, // 200
      { priceAtAdd: 50, quantity: 1 }, // 50
    ]);
    expect(totals.subtotal).toBe(250);
    expect(totals.tax).toBe(Math.round(250 * TAX_RATE));
    expect(totals.shippingFee).toBe(FLAT_SHIPPING);
    expect(totals.total).toBe(totals.subtotal + totals.tax + totals.shippingFee);
  });

  it("returns zero subtotal/tax for an empty item list, but still charges flat shipping", () => {
    const totals = computeSubOrderTotals([]);
    expect(totals.subtotal).toBe(0);
    expect(totals.tax).toBe(0);
    expect(totals.total).toBe(FLAT_SHIPPING);
  });

  it("rounds tax to the nearest rupee rather than leaving fractional paise", () => {
    const totals = computeSubOrderTotals([{ priceAtAdd: 33, quantity: 1 }]); // 33 * 0.05 = 1.65
    expect(Number.isInteger(totals.tax)).toBe(true);
    expect(totals.tax).toBe(2); // Math.round(1.65)
  });
});

describe("groupByVendor", () => {
  it("splits a flat list into per-vendor arrays, preserving item order within each group", () => {
    const items = [
      { vendorId: "v1", sku: "a" },
      { vendorId: "v2", sku: "b" },
      { vendorId: "v1", sku: "c" },
    ];
    const grouped = groupByVendor(items);
    expect(Object.keys(grouped).sort()).toEqual(["v1", "v2"]);
    expect(grouped.v1.map((i) => i.sku)).toEqual(["a", "c"]);
    expect(grouped.v2.map((i) => i.sku)).toEqual(["b"]);
  });

  it("returns an empty object for an empty cart", () => {
    expect(groupByVendor([])).toEqual({});
  });
});
