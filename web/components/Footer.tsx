import Link from "next/link";

export default function Footer() {
  return (
    <footer style={{ marginTop: 64, borderTop: "1px solid var(--ink-100)", padding: "32px 0" }}>
      <div className="page row justify-between wrap gap-4">
        <p className="text-sm text-muted">© {new Date().getFullYear()} Multiverse Marketplace. All rights reserved.</p>
        <div className="row gap-4">
          <Link href="/vendor" className="text-sm text-muted">Sell on Multiverse</Link>
          <Link href="/login" className="text-sm text-muted">Sign in</Link>
        </div>
      </div>
    </footer>
  );
}
