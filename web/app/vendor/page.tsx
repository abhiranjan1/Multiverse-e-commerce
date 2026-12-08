"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../lib/api";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:4000/api";

/**
 * Module 2: Vendor panel (simplified demo) — list own products, add a new
 * one, upload a photo. Sign in at /login as a vendor_owner first.
 */
export default function VendorPanel() {
  const [vendorId, setVendorId] = useState("");
  const [products, setProducts] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState(100);
  const [error, setError] = useState("");

  function load() {
    if (!vendorId) return;
    api<any[]>(`/products?vendorId=${vendorId}`).then(setProducts);
  }
  useEffect(load, [vendorId]);

  async function addProduct() {
    try {
      await api("/products", {
        method: "POST",
        body: {
          vendorId,
          categoryId: "cat_grocery",
          title,
          description: "",
          variants: [{ sku: `SKU-${Date.now()}`, attributes: {}, price, stockQty: 100 }],
        },
      });
      setTitle("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function uploadImage(productId: string, file: File) {
    const form = new FormData();
    form.append("image", file);
    const token = localStorage.getItem("token");
    const res = await fetch(`${API_BASE}/products/${productId}/images`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: res.statusText }));
      setError(err.message);
      return;
    }
    load();
  }

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <h1>Vendor Panel</h1>
        <nav style={{ display: "flex", gap: 12 }}>
          <Link href="/vendor/orders">Orders →</Link>
          <Link href="/vendor/payouts">Payouts →</Link>
        </nav>
      </div>
      <label>
        Vendor ID
        <input value={vendorId} onChange={(e) => setVendorId(e.target.value)} style={{ display: "block", width: "100%", padding: 8, marginBottom: 12 }} />
      </label>

      <h3>Add product</h3>
      <input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input type="number" value={price} onChange={(e) => setPrice(Number(e.target.value))} />
      <button onClick={addProduct}>Add</button>
      {error && <p style={{ color: "red" }}>{error}</p>}

      <h3>My products</h3>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {products.map((p) => (
          <li key={p.id} style={{ borderBottom: "1px solid #eee", padding: "8px 0" }}>
            {p.title} — {p.status}
            <input
              type="file"
              accept="image/*"
              style={{ marginLeft: 12 }}
              onChange={(e) => e.target.files?.[0] && uploadImage(p.id, e.target.files[0])}
            />
          </li>
        ))}
      </ul>
    </main>
  );
}
