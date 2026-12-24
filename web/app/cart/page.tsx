"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "../../lib/api";
import { money } from "../../lib/format";
import { EmptyState, PageSpinner, Spinner } from "../../components/ui";

interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
  priceAtAdd: number;
}
interface CartResponse {
  cartId: string;
  byVendor: Record<string, CartItem[]>;
  grandTotal: number;
}
interface ProductLite {
  id: string;
  title: string;
}
interface VendorLite {
  id: string;
  storeName: string;
}

export default function CartPage() {
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [productInfo, setProductInfo] = useState<Record<string, ProductLite>>({});
  // Keyed by vendorId directly (the byVendor map's own key), not looked up
  // through a product's own doc — /products/:id never returns a nested
  // `vendor` field, so the old `productInfo[...]?.vendor?.storeName` was
  // always undefined and every section here silently fell back to the
  // literal string "vendor" instead of the real store name.
  const [vendorInfo, setVendorInfo] = useState<Record<string, VendorLite>>({});
  const [busyVariant, setBusyVariant] = useState<string | null>(null);
  const router = useRouter();

  function load() {
    api<CartResponse>("/cart").then((c) => {
      setCart(c);
      const allIds = new Set<string>();
      Object.values(c.byVendor).forEach((items) => items.forEach((i) => allIds.add(i.productId)));
      allIds.forEach((pid) => {
        if (!productInfo[pid]) {
          api<ProductLite>(`/products/${pid}`).then((p) => setProductInfo((prev) => ({ ...prev, [pid]: p }))).catch(() => {});
        }
      });
      Object.keys(c.byVendor).forEach((vendorId) => {
        if (!vendorInfo[vendorId]) {
          api<VendorLite>(`/vendors/${vendorId}`).then((v) => setVendorInfo((prev) => ({ ...prev, [vendorId]: v }))).catch(() => {});
        }
      });
    });
  }
  useEffect(load, []);

  async function updateQty(variantId: string, quantity: number) {
    setBusyVariant(variantId);
    await api(`/cart/items/${variantId}`, { method: "PUT", body: { quantity } });
    load();
    setBusyVariant(null);
  }

  async function removeItem(variantId: string) {
    setBusyVariant(variantId);
    await api(`/cart/items/${variantId}`, { method: "DELETE" });
    load();
    setBusyVariant(null);
  }

  if (!cart) return <PageSpinner label="Loading your cart..." />;

  const vendorIds = Object.keys(cart.byVendor);

  return (
    <main className="page-medium" style={{ paddingTop: 28, paddingBottom: 64 }}>
      <h1 className="text-2xl font-extrabold mb-6">Your Cart</h1>

      {vendorIds.length === 0 ? (
        <EmptyState
          title="Your cart is empty"
          body="Browse the marketplace and add something you like."
          action={<Link href="/" className="btn btn-primary">Start shopping</Link>}
        />
      ) : (
        <div className="stack gap-4">
          {vendorIds.map((vendorId) => (
            <section key={vendorId} className="card card-pad">
              <p className="text-xs text-muted font-semibold mb-3" style={{ textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Sold by {vendorInfo[vendorId]?.storeName ?? "vendor"}
              </p>
              <div className="stack gap-3">
                {cart.byVendor[vendorId].map((item) => {
                  const product = productInfo[item.productId];
                  const busy = busyVariant === item.variantId;
                  return (
                    <div key={item.variantId} className="row justify-between gap-3" style={{ borderBottom: "1px solid var(--ink-100)", paddingBottom: 12 }}>
                      <div className="stack gap-1 flex-1">
                        <Link href={`/product/${item.productId}`} className="font-semibold text-sm">
                          {product?.title ?? "Loading..."}
                        </Link>
                        <span className="text-xs text-muted">{money(item.priceAtAdd)} each</span>
                      </div>
                      <div className="row gap-2">
                        <button className="icon-btn" disabled={busy} onClick={() => updateQty(item.variantId, item.quantity - 1)}>−</button>
                        <span className="font-semibold text-sm" style={{ minWidth: 20, textAlign: "center" }}>
                          {busy ? <Spinner size={14} /> : item.quantity}
                        </span>
                        <button className="icon-btn" disabled={busy} onClick={() => updateQty(item.variantId, item.quantity + 1)}>+</button>
                      </div>
                      <span className="font-bold text-sm" style={{ minWidth: 70, textAlign: "right" }}>
                        {money(item.priceAtAdd * item.quantity)}
                      </span>
                      <button className="icon-btn" disabled={busy} aria-label="Remove" onClick={() => removeItem(item.variantId)}>×</button>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

          <div className="card card-pad row justify-between items-center">
            <div>
              <p className="text-sm text-muted">Grand total</p>
              <p className="text-2xl font-extrabold">{money(cart.grandTotal)}</p>
            </div>
            <button className="btn btn-primary" onClick={() => router.push("/checkout")}>
              Proceed to checkout
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
