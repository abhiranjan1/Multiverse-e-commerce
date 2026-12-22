"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut as fbSignOut } from "firebase/auth";
import { auth as fbAuth } from "../lib/firebase";
import { clearSession, getUser, initials, isAdmin, isVendor, SessionUser } from "../lib/auth";

function CartIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
    </svg>
  );
}
function BellIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

export default function Header() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const sync = () => setUser(getUser());
    sync();
    window.addEventListener("session-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("session-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  async function signOut() {
    // clearSession() alone used to be the entire body of this function —
    // it only wipes the localStorage mirror, but never actually signed the
    // user out of Firebase Auth. Since lib/auth.ts's initSessionSync()
    // listens for onIdTokenChanged and re-populates localStorage from
    // whatever Firebase Auth session is still live on every token refresh
    // (including the one that fires right after a navigation/reload), the
    // old code let "Sign out" clear the screen for a moment and then
    // silently log the user back in — there was no real way to sign out.
    await fbSignOut(fbAuth);
    clearSession();
    setMenuOpen(false);
    router.push("/");
  }

  const vendorNav = isVendor(user);
  const adminNav = isAdmin(user);

  return (
    <header className="sticky-header">
      <div className="page row justify-between" style={{ height: 68 }}>
        <Link href="/" className="row gap-2" style={{ fontWeight: 800, fontSize: 20, color: "var(--ink-900)" }}>
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: "linear-gradient(135deg, var(--brand-500), var(--accent-500))",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
              fontSize: 16,
            }}
          >
            ✦
          </span>
          <span className="hide-mobile">Multiverse</span>
        </Link>

        <nav className="row gap-1">
          {adminNav && (
            <Link href="/admin" className={`nav-link hide-mobile ${pathname?.startsWith("/admin") ? "nav-link-active" : ""}`}>
              Admin
            </Link>
          )}
          {vendorNav && (
            <Link href="/vendor" className={`nav-link hide-mobile ${pathname?.startsWith("/vendor") ? "nav-link-active" : ""}`}>
              Vendor panel
            </Link>
          )}
          {user && !vendorNav && !adminNav && (
            <Link href="/account/orders" className={`nav-link hide-mobile ${pathname?.startsWith("/account") ? "nav-link-active" : ""}`}>
              My orders
            </Link>
          )}

          {user && (
            <Link href="/notifications" className="icon-btn" aria-label="Notifications">
              <BellIcon />
            </Link>
          )}
          {user && !vendorNav && !adminNav && (
            <Link href="/cart" className="icon-btn" aria-label="Cart">
              <CartIcon />
            </Link>
          )}

          {user ? (
            <div style={{ position: "relative" }}>
              <button
                className="avatar"
                style={{ marginLeft: 6, border: "none" }}
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Account menu"
              >
                {initials(user.name)}
              </button>
              {menuOpen && (
                <div
                  className="card card-pad fade-in"
                  style={{ position: "absolute", right: 0, top: 46, width: 200, zIndex: 50 }}
                  onMouseLeave={() => setMenuOpen(false)}
                >
                  <p className="font-semibold text-sm truncate">{user.name}</p>
                  <p className="text-xs text-muted truncate mb-2">{user.email}</p>
                  <hr className="divider mb-2" />
                  <button className="btn btn-ghost btn-sm btn-block" onClick={signOut}>
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link href="/login" className="btn btn-primary btn-sm" style={{ marginLeft: 6 }}>
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
