"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import ProductCard, { ProductSummary } from "../components/ProductCard";
import { EmptyState, ProductCardSkeleton } from "../components/ui";

interface Category {
  id: string;
  name: string;
  parentId?: string | null;
}

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
    </svg>
  );
}

export default function HomePage() {
  const [products, setProducts] = useState<ProductSummary[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("");

  useEffect(() => {
    api<Category[]>("/admin/categories").then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (activeCategory) params.set("category", activeCategory);
    const qs = params.toString();
    setProducts(null);
    const timeout = setTimeout(() => {
      api<ProductSummary[]>(`/products${qs ? `?${qs}` : ""}`)
        .then(setProducts)
        .catch(() => setProducts([]));
    }, 250);
    return () => clearTimeout(timeout);
  }, [query, activeCategory]);

  const topCategories = useMemo(() => categories.filter((c) => !c.parentId), [categories]);

  return (
    <main className="page" style={{ paddingTop: 28, paddingBottom: 56 }}>
      <section className="hero mb-8">
        <div style={{ maxWidth: 560 }}>
          <span className="badge" style={{ background: "rgba(255,255,255,0.18)", color: "#fff" }}>
            Hundreds of independent vendors
          </span>
          <h1 className="text-3xl font-extrabold mt-3" style={{ letterSpacing: "-0.03em" }}>
            Everything you need, from sellers you'll love.
          </h1>
          <p className="mt-3" style={{ opacity: 0.92, fontSize: 16 }}>
            One cart, one checkout, every vendor on the platform — discover fresh groceries,
            handmade goods, electronics and more.
          </p>
          <div className="search-bar mt-6" style={{ maxWidth: 440 }}>
            <SearchIcon />
            <input
              className="input"
              placeholder="Search products across all vendors..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </section>

      {topCategories.length > 0 && (
        <div className="row gap-2 wrap mb-6">
          <button className={`chip ${activeCategory === "" ? "chip-active" : ""}`} onClick={() => setActiveCategory("")}>
            All categories
          </button>
          {topCategories.map((c) => (
            <button
              key={c.id}
              className={`chip ${activeCategory === c.id ? "chip-active" : ""}`}
              onClick={() => setActiveCategory(c.id === activeCategory ? "" : c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      <div className="row justify-between mb-4">
        <h2 className="section-title">{query ? `Results for "${query}"` : "Popular right now"}</h2>
        {products && <span className="text-sm text-muted">{products.length} product{products.length === 1 ? "" : "s"}</span>}
      </div>

      {products === null ? (
        <div className="grid-products">
          {Array.from({ length: 8 }).map((_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          title="No products found"
          body="Try a different search term or browse another category."
        />
      ) : (
        <div className="grid-products">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </main>
  );
}
