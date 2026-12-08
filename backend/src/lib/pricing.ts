export const TAX_RATE = 0.05;
export const FLAT_SHIPPING = 49;

export interface PricedCartItem {
  priceAtAdd: number;
  quantity: number;
}

export interface SubOrderTotals {
  subtotal: number;
  tax: number;
  shippingFee: number;
  total: number;
}

/**
 * Pure pricing math for one vendor's slice of a checkout, pulled out of
 * orders.routes.ts so it can be unit-tested without a database — this is
 * the part of checkout most worth getting exactly right (it's what the
 * customer is charged and what the vendor's payout is later computed
 * from), so it shouldn't only ever be exercised end-to-end.
 */
export function computeSubOrderTotals(items: PricedCartItem[]): SubOrderTotals {
  const subtotal = items.reduce((sum, item) => sum + item.priceAtAdd * item.quantity, 0);
  const tax = Math.round(subtotal * TAX_RATE);
  const shippingFee = FLAT_SHIPPING;
  const total = subtotal + shippingFee + tax;
  return { subtotal, tax, shippingFee, total };
}

/** Splits a flat cart-items list into per-vendor groups, in insertion order. */
export function groupByVendor<T extends { vendorId: string }>(items: T[]): Record<string, T[]> {
  const byVendor: Record<string, T[]> = {};
  for (const item of items) {
    (byVendor[item.vendorId] ??= []).push(item);
  }
  return byVendor;
}
