"use client";

import { statusTone, titleCase } from "../lib/format";

export function Spinner({ size = 18 }: { size?: number }) {
  return <span className="spinner spinner-brand" style={{ width: size, height: size }} />;
}

export function PageSpinner({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="stack items-center justify-center gap-3" style={{ padding: "80px 0" }}>
      <Spinner size={28} />
      <p className="text-muted text-sm">{label}</p>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone = statusTone(status);
  return <span className={`badge badge-${tone}`}>{titleCase(status)}</span>;
}

export function StarRating({ value, size = 14 }: { value: number; size?: number }) {
  const full = Math.round(value);
  return (
    <span className="star-row" style={{ fontSize: size }} aria-label={`${value} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <span key={i}>{i < full ? "★" : "☆"}</span>
      ))}
    </span>
  );
}

export function EmptyState({
  title,
  body,
  action,
  icon,
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon}
      <h3 className="font-bold text-lg mt-2" style={{ color: "var(--ink-800)" }}>
        {title}
      </h3>
      {body && <p className="text-sm mt-2" style={{ maxWidth: 360 }}>{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Alert({ kind = "info", children }: { kind?: "info" | "success" | "danger"; children: React.ReactNode }) {
  return <div className={`alert alert-${kind}`}>{children}</div>;
}

export function Skeleton({ height = 16, width = "100%", style }: { height?: number; width?: number | string; style?: React.CSSProperties }) {
  return <div className="skeleton" style={{ height, width, ...style }} />;
}

export function ProductCardSkeleton() {
  return (
    <div className="card card-pad stack gap-3">
      <Skeleton height={150} style={{ borderRadius: 12 }} />
      <Skeleton height={14} width="70%" />
      <Skeleton height={12} width="40%" />
    </div>
  );
}
