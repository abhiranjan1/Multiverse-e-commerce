"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "../../lib/api";

interface CartResponse {
  cartId: string;
  byVendor: Record<string, { productId: string; variantId: string; quantity: number; priceAtAdd: number }[]>;
  grandTotal: number;
}

/** Module 5.1: Cart, auto-split by vendor but shown as one unified cart. */
export default function CartPage() {
  const [cart, setCart] = useState<CartResponse | null>(null);
  const router = useRouter();

  function load() {
    api<CartResponse>("/cart").then(setCart);
  }
  useEffect(load, []);

  if (!cart) return <p style={{ padding: 24 }}>Loading...</p>;

  const vendorIds = Object.keys(cart.byVendor);

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <h1>Your Cart</h1>
      {vendorIds.length === 0 && <p>Cart is empty.</p>}

      {vendorIds.map((vendorId) => (
        <section key={vendorId} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16, marginBottom: 16 }}>
          <h3>Sold by vendor {vendorId.slice(0, 10)}</h3>
          {cart.byVendor[vendorId].map((item) => (
            <div key={item.variantId} style={{ display: "flex", justifyContent: "space-between" }}>
              <span>
                {item.productId} × {item.quantity}
              </span>
              <span>₹{item.priceAtAdd * item.quantity}</span>
            </div>
          ))}
        </section>
      ))}

      <h2>Grand total: ₹{cart.grandTotal}</h2>
      <button disabled={vendorIds.length === 0} onClick={() => router.push("/checkout")}>
        Proceed to checkout
      </button>
    </main>
  );
}
