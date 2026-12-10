"use client";

import { useEffect, useState } from "react";
import { api, apiHost, apiUpload } from "../../../lib/api";
import { money } from "../../../lib/format";
import { useVendor } from "../../../lib/useVendor";
import { Alert, EmptyState, PageSpinner, Spinner, StatusBadge } from "../../../components/ui";

interface Category {
  id: string;
  name: string;
}
interface ProductRow {
  id: string;
  title: string;
  status: string;
  images: { id: string; url: string }[];
  variants: { id: string; price: number; discountedPrice?: number; stockQty: number }[];
}

export default function VendorProductsPage() {
  const { vendor, loading: vendorLoading } = useVendor();
  const [products, setProducts] = useState<ProductRow[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [price, setPrice] = useState(100);
  const [stockQty, setStockQty] = useState(50);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);

  function load(vendorId: string) {
    api<ProductRow[]>(`/products?vendorId=${vendorId}`).then(setProducts);
  }

  useEffect(() => {
    if (vendor) load(vendor.id);
    api<Category[]>("/admin/categories").then((cats) => {
      setCategories(cats);
      if (cats[0]) setCategoryId(cats[0].id);
    });
  }, [vendor?.id]);

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!vendor) return;
    setSaving(true);
    setError("");
    try {
      await api("/products", {
        method: "POST",
        body: {
          vendorId: vendor.id,
          categoryId,
          title,
          description,
          variants: [{ sku: `SKU-${Date.now()}`, attributes: {}, price, stockQty }],
        },
      });
      setTitle("");
      setDescription("");
      setShowForm(false);
      load(vendor.id);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function publish(productId: string) {
    await api(`/products/${productId}/publish`, { method: "POST" });
    if (vendor) load(vendor.id);
  }

  async function uploadImage(productId: string, file: File) {
    setUploadingFor(productId);
    const form = new FormData();
    form.append("image", file);
    try {
      await apiUpload(`/products/${productId}/images`, form);
      if (vendor) load(vendor.id);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setUploadingFor(null);
    }
  }

  if (vendorLoading) return <PageSpinner label="Loading..." />;
  if (!vendor) return <EmptyState title="No store found" body="Register a store first from the vendor panel." />;

  return (
    <main>
      <div className="row justify-between mb-6">
        <h1 className="text-2xl font-extrabold">Products</h1>
        <button className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
          {showForm ? "Cancel" : "+ Add product"}
        </button>
      </div>

      {showForm && (
        <form className="card card-pad-lg grid-form mb-6" onSubmit={addProduct}>
          <div className="field">
            <label>Title</label>
            <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="field">
            <label>Description</label>
            <textarea className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid-form grid-form-2col">
            <div className="field">
              <label>Category</label>
              <select className="select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Price (₹)</label>
              <input className="input" type="number" min={1} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
            </div>
          </div>
          <div className="field">
            <label>Stock quantity</label>
            <input className="input" type="number" min={0} value={stockQty} onChange={(e) => setStockQty(Number(e.target.value))} />
          </div>
          {error && <Alert kind="danger">{error}</Alert>}
          <button className="btn btn-primary btn-block mt-2" disabled={saving} type="submit">
            {saving ? <Spinner /> : "Create product (draft)"}
          </button>
        </form>
      )}

      {products === null ? (
        <PageSpinner />
      ) : products.length === 0 ? (
        <EmptyState title="No products yet" body="Add your first product to start selling." />
      ) : (
        <div className="stack gap-3">
          {products.map((p) => (
            <div key={p.id} className="card card-pad row gap-4 wrap">
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 10,
                  flexShrink: 0,
                  background: p.images[0] ? `center/cover no-repeat url(${apiHost()}${p.images[0].url})` : "var(--ink-100)",
                }}
              />
              <div className="flex-1">
                <p className="font-semibold text-sm">{p.title}</p>
                <p className="text-xs text-muted mt-1">
                  {money(p.variants[0]?.discountedPrice ?? p.variants[0]?.price)} · {p.variants[0]?.stockQty} in stock
                </p>
              </div>
              <StatusBadge status={p.status} />
              <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
                {uploadingFor === p.id ? <Spinner size={14} /> : "Upload photo"}
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={(e) => e.target.files?.[0] && uploadImage(p.id, e.target.files[0])}
                />
              </label>
              {p.status !== "published" && (
                <button className="btn btn-primary btn-sm" onClick={() => publish(p.id)}>Publish</button>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
