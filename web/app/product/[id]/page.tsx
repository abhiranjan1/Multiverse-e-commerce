"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "../../../lib/api";

interface Variant {
  id: string;
  attributes: Record<string, string>;
  price: number;
  discountedPrice?: number;
  stockQty: number;
}
interface ProductImage {
  id: string;
  url: string;
}
interface ProductDetail {
  id: string;
  title: string;
  description: string;
  variants: Variant[];
  images: ProductImage[];
  ratingAvg?: number;
  ratingCount?: number;
}
interface Review {
  id: string;
  rating: number;
  text?: string;
  user: { name: string };
  createdAt: string;
}

const API_HOST = (process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:4000/api").replace(/\/api$/, "");

/** Module 3.3: Product detail page, with Module 8.1 reviews & ratings. */
export default function ProductPage() {
  const { id } = useParams<{ id: string }>();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<string>("");
  const [message, setMessage] = useState("");
  const [reviews, setReviews] = useState<Review[]>([]);
  const [newRating, setNewRating] = useState(5);
  const [newText, setNewText] = useState("");
  const [reviewError, setReviewError] = useState("");

  function loadReviews() {
    api<Review[]>(`/reviews?productId=${id}`).then(setReviews);
  }

  useEffect(() => {
    api<ProductDetail>(`/products/${id}`).then((p) => {
      setProduct(p);
      setSelectedVariant(p.variants[0]?.id ?? "");
    });
    loadReviews();
  }, [id]);

  async function addToCart() {
    try {
      await api(`/cart/items`, {
        method: "POST",
        body: { productId: id, variantId: selectedVariant, quantity: 1 },
      });
      setMessage("Added to cart.");
    } catch (e: any) {
      setMessage(e.message);
    }
  }

  async function submitReview() {
    try {
      await api("/reviews", { method: "POST", body: { productId: id, rating: newRating, text: newText } });
      setNewText("");
      setReviewError("");
      loadReviews();
      api<ProductDetail>(`/products/${id}`).then(setProduct); // refresh aggregate rating
    } catch (e: any) {
      setReviewError(e.message);
    }
  }

  if (!product) return <p style={{ padding: 24 }}>Loading...</p>;

  const variant = product.variants.find((v) => v.id === selectedVariant);

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      {product.images?.length > 0 && (
        <div style={{ display: "flex", gap: 8, marginBottom: 16, overflowX: "auto" }}>
          {product.images.map((img) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={img.id}
              src={`${API_HOST}${img.url}`}
              alt={product.title}
              style={{ height: 160, borderRadius: 8, objectFit: "cover" }}
            />
          ))}
        </div>
      )}

      <h1>{product.title}</h1>
      <p>{product.description}</p>
      {product.ratingAvg ? (
        <p>
          ★ {product.ratingAvg.toFixed(1)} ({product.ratingCount} review{product.ratingCount === 1 ? "" : "s"})
        </p>
      ) : (
        <p style={{ color: "#666" }}>No reviews yet</p>
      )}

      <label>
        Variant:{" "}
        <select value={selectedVariant} onChange={(e) => setSelectedVariant(e.target.value)}>
          {product.variants.map((v) => (
            <option key={v.id} value={v.id}>
              {Object.values(v.attributes).join(" / ") || v.id} — ₹{v.discountedPrice ?? v.price}
            </option>
          ))}
        </select>
      </label>

      <p>{variant && variant.stockQty > 0 ? `${variant.stockQty} in stock` : "Out of stock"}</p>

      <button onClick={addToCart} disabled={!variant || variant.stockQty === 0}>
        Add to cart
      </button>
      {message && <p>{message}</p>}

      <hr style={{ margin: "32px 0" }} />

      <h2>Reviews</h2>
      {reviews.map((r) => (
        <div key={r.id} style={{ borderBottom: "1px solid #eee", padding: "12px 0" }}>
          <strong>{"★".repeat(r.rating)}</strong> <span style={{ color: "#666" }}>{r.user.name}</span>
          {r.text && <p>{r.text}</p>}
        </div>
      ))}
      {reviews.length === 0 && <p style={{ color: "#666" }}>Be the first to review this product.</p>}

      <h3 style={{ marginTop: 24 }}>Write a review</h3>
      <p style={{ fontSize: 13, color: "#666" }}>Only customers who've ordered this product can review it.</p>
      <select value={newRating} onChange={(e) => setNewRating(Number(e.target.value))}>
        {[5, 4, 3, 2, 1].map((n) => (
          <option key={n} value={n}>
            {"★".repeat(n)}
          </option>
        ))}
      </select>
      <textarea
        value={newText}
        onChange={(e) => setNewText(e.target.value)}
        placeholder="Share your experience..."
        style={{ display: "block", width: "100%", padding: 8, marginTop: 8, marginBottom: 8 }}
      />
      {reviewError && <p style={{ color: "red" }}>{reviewError}</p>}
      <button onClick={submitReview}>Submit review</button>
    </main>
  );
}
