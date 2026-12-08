"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../lib/api";

interface ProductSummary {
  id: string;
  title: string;
  description: string;
  variants: { id: string; price: number; discountedPrice?: number }[];
  ratingAvg?: number;
}

/** Module 3.2: Discovery — catalog aggregated across all vendors/verticals. */
export default function HomePage() {
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    api<ProductSummary[]>(`/products${query ? `?q=${encodeURIComponent(query)}` : ""}`)
      .then(setProducts)
      .catch(() => setProducts([]));
  }, [query]);

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <header style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
        <h1>Marketplace</h1>
        <nav style={{ display: "flex", gap: 16 }}>
          <Link href="/cart">Cart</Link>
          <Link href="/notifications">Notifications</Link>
          <Link href="/vendor">Vendor panel</Link>
          <Link href="/admin">Admin panel</Link>
          <Link href="/login">Sign in</Link>
        </nav>
      </header>

      <input
        placeholder="Search products across all vendors..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ width: "100%", padding: 10, marginBottom: 24, fontSize: 16 }}
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16 }}>
        {products.map((p) => (
          <Link
            key={p.id}
            href={`/product/${p.id}`}
            style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16, textDecoration: "none", color: "inherit" }}
          >
            <h3>{p.title}</h3>
            <p style={{ color: "#666", fontSize: 14 }}>{p.description}</p>
            <strong>₹{p.variants[0]?.discountedPrice ?? p.variants[0]?.price}</strong>
            {p.ratingAvg && <span style={{ marginLeft: 8 }}>★ {p.ratingAvg}</span>}
          </Link>
        ))}
        {products.length === 0 && <p>No products found.</p>}
      </div>
    </main>
  );
}
