"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api, apiHost } from "../../../lib/api";
import { money, relativeTime } from "../../../lib/format";
import { getUser } from "../../../lib/auth";
import { Alert, EmptyState, PageSpinner, Spinner, StarRating } from "../../../components/ui";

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

export default function ProductPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState<string>("");
  const [message, setMessage] = useState("");
  const [adding, setAdding] = useState(false);
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [newRating, setNewRating] = useState(5);
  const [newText, setNewText] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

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
    if (!getUser()) {
      router.push("/login");
      return;
    }
    setAdding(true);
    setMessage("");
    try {
      await api(`/cart/items`, {
        method: "POST",
        body: { productId: id, variantId: selectedVariant, quantity: 1 },
      });
      setMessage("Added to cart.");
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setAdding(false);
    }
  }

  async function submitReview() {
    setSubmittingReview(true);
    try {
      await api("/reviews", { method: "POST", body: { productId: id, rating: newRating, text: newText } });
      setNewText("");
      setReviewError("");
      loadReviews();
      api<ProductDetail>(`/products/${id}`).then(setProduct);
    } catch (e: any) {
      setReviewError(e.message);
    } finally {
      setSubmittingReview(false);
    }
  }

  if (!product) return <PageSpinner label="Loading product..." />;

  const variant = product.variants.find((v) => v.id === selectedVariant);
  const hasDiscount = variant?.discountedPrice != null && variant.discountedPrice < variant.price;

  return (
    <main className="page" style={{ paddingTop: 28, paddingBottom: 64 }}>
      <div className="grid-2">
        <div>
          <div
            className="card"
            style={{
              height: 380,
              borderRadius: 20,
              overflow: "hidden",
              background: product.images[activeImage]
                ? `center/cover no-repeat url(${apiHost()}${product.images[activeImage].url})`
                : "linear-gradient(135deg, var(--brand-100), var(--ink-100))",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 56,
              color: "var(--brand-300)",
            }}
          >
            {product.images.length === 0 && "✦"}
          </div>
          {product.images.length > 1 && (
            <div className="row gap-2 mt-3">
              {product.images.map((img, i) => (
                <button
                  key={img.id}
                  onClick={() => setActiveImage(i)}
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 10,
                    overflow: "hidden",
                    border: i === activeImage ? "2px solid var(--brand-500)" : "1px solid var(--ink-200)",
                    background: `center/cover no-repeat url(${apiHost()}${img.url})`,
                    padding: 0,
                  }}
                />
              ))}
            </div>
          )}
        </div>

        <div className="stack gap-4">
          <div>
            <h1 className="text-2xl font-extrabold">{product.title}</h1>
            <div className="row gap-2 mt-2">
              {product.ratingAvg ? (
                <>
                  <StarRating value={product.ratingAvg} />
                  <span className="text-sm text-muted">
                    {product.ratingAvg.toFixed(1)} · {product.ratingCount} review{product.ratingCount === 1 ? "" : "s"}
                  </span>
                </>
              ) : (
                <span className="text-sm text-muted">No reviews yet</span>
              )}
            </div>
          </div>

          <p className="text-base" style={{ color: "var(--ink-600)" }}>{product.description}</p>

          <div className="row gap-3 items-end">
            <span className="text-3xl font-extrabold">{money(variant?.discountedPrice ?? variant?.price)}</span>
            {hasDiscount && (
              <span className="text-lg text-faint" style={{ textDecoration: "line-through" }}>{money(variant!.price)}</span>
            )}
          </div>

          {product.variants.length > 1 && (
            <div className="field">
              <label>Choose an option</label>
              <select className="select" value={selectedVariant} onChange={(e) => setSelectedVariant(e.target.value)}>
                {product.variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {Object.values(v.attributes).join(" / ") || v.id} — {money(v.discountedPrice ?? v.price)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <p className="text-sm">
            {variant && variant.stockQty > 0 ? (
              <span className="badge badge-success">{variant.stockQty} in stock</span>
            ) : (
              <span className="badge badge-danger">Out of stock</span>
            )}
          </p>

          <button className="btn btn-primary" disabled={!variant || variant.stockQty === 0 || adding} onClick={addToCart}>
            {adding ? <Spinner /> : "Add to cart"}
          </button>
          {message && <p className="text-sm text-muted">{message}</p>}
        </div>
      </div>

      <hr className="divider" style={{ margin: "48px 0 32px" }} />

      <h2 className="section-title mb-4">Reviews</h2>
      <div className="grid-2">
        <div className="stack gap-3">
          {reviews === null ? (
            <Spinner />
          ) : reviews.length === 0 ? (
            <EmptyState title="No reviews yet" body="Be the first to share your experience with this product." />
          ) : (
            reviews.map((r) => (
              <div key={r.id} className="card card-pad">
                <div className="row justify-between">
                  <div className="row gap-2">
                    <StarRating value={r.rating} />
                    <span className="font-semibold text-sm">{r.user.name}</span>
                  </div>
                  <span className="text-xs text-faint">{relativeTime(r.createdAt)}</span>
                </div>
                {r.text && <p className="text-sm mt-2" style={{ color: "var(--ink-700)" }}>{r.text}</p>}
              </div>
            ))
          )}
        </div>

        <div className="card card-pad-lg" style={{ height: "fit-content" }}>
          <h3 className="font-bold text-lg">Write a review</h3>
          <p className="text-xs text-muted mt-1 mb-4">Only customers who've ordered this product can review it.</p>
          <div className="field mb-3">
            <label>Your rating</label>
            <select className="select" value={newRating} onChange={(e) => setNewRating(Number(e.target.value))}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>{"★".repeat(n)}{"☆".repeat(5 - n)}</option>
              ))}
            </select>
          </div>
          <div className="field mb-3">
            <label>Your review</label>
            <textarea className="textarea" value={newText} onChange={(e) => setNewText(e.target.value)} placeholder="Share your experience..." />
          </div>
          {reviewError && <Alert kind="danger">{reviewError}</Alert>}
          <button className="btn btn-secondary btn-block mt-2" disabled={submittingReview} onClick={submitReview}>
            {submittingReview ? <Spinner /> : "Submit review"}
          </button>
        </div>
      </div>
    </main>
  );
}
