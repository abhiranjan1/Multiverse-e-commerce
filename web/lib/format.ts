export function money(value: number | null | undefined): string {
  const n = value ?? 0;
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function dateTime(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function dateOnly(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function relativeTime(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  const diffMs = Date.now() - d.getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return dateOnly(d);
}

export function statusTone(status: string): "success" | "warning" | "danger" | "info" | "neutral" | "brand" {
  const s = status.toLowerCase();
  if (["active", "paid", "delivered", "processed", "published", "approved"].includes(s)) return "success";
  if (["pending", "trial", "placed", "created", "draft", "confirmed", "packed"].includes(s)) return "warning";
  if (["suspended", "cancelled", "rejected", "failed", "out_of_stock"].includes(s)) return "danger";
  if (["shipped", "out_for_delivery", "in_transit"].includes(s)) return "info";
  return "neutral";
}

export function titleCase(s: string): string {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
