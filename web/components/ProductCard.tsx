"use client";

import Link from "next/link";
import { apiHost } from "../lib/api";
import { money } from "../lib/format";
import { StarRating } from "./ui";

export interface ProductSummary {
  id: string;
  title: string;
  description: string;
  variants: { id: string; price: number; discountedPrice?: number; stockQty?: number }[];
  images?: { url: string }[];
  ratingAvg?: number;
  ratingCount?: number;
}

export default function ProductCard({ product }: { product: ProductSummary }) {
  const variant = product.variants[0];
  const price = variant?.discountedPrice ?? variant?.price;
  const hasDiscount = variant?.discountedPrice != null && variant.discountedPrice < variant.price;
  const image = product.images?.[0]?.url;
  const outOfStock = product.variants.every((v) => (v.stockQty ?? 1) <= 0);

  return (
    <Link href={`/product/${product.id}`} className="card card-hover card-pad stack gap-3 fade-in" style={{ position: "relative" }}>
      <div
        style={{
          height: 160,
          borderRadius: 12,
          background: image ? `center/cover no-repeat url(${apiHost()}${image})` : "linear-gradient(135deg, var(--brand-100), var(--ink-100))",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--brand-300)",
          fontSize: 32,
        }}
      >
        {!image && "✦"}
      </div>
      {outOfStock && (
        <span className="badge badge-neutral" style={{ position: "absolute", top: 14, left: 14 }}>
          Out of stock
        </span>
      )}
      <div className="stack gap-1">
        <h3 className="font-semibold text-base truncate">{product.title}</h3>
        <p className="text-sm text-muted clamp-2">{product.description || "No description provided."}</p>
      </div>
      <div className="row justify-between" style={{ marginTop: "auto" }}>
        <div className="row gap-2 items-end">
          <span className="font-extrabold text-lg">{money(price)}</span>
          {hasDiscount && (
            <span className="text-sm text-faint" style={{ textDecoration: "line-through" }}>
              {money(variant.price)}
            </span>
          )}
        </div>
        {!!product.ratingAvg && (
          <div className="row gap-1">
            <StarRating value={product.ratingAvg} />
            <span className="text-xs text-muted">({product.ratingCount})</span>
          </div>
        )}
      </div>
    </Link>
  );
}
