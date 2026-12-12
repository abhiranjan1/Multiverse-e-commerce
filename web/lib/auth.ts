import { onIdTokenChanged } from "firebase/auth";
import { auth as fbAuth } from "./firebase";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: "customer" | "vendor_owner" | "vendor_staff" | "admin" | string;
  vendorId?: string;
}

const TOKEN_KEY = "token";
const USER_KEY = "user";

/**
 * Same localStorage-backed session shape the old JWT version used, so
 * every page that calls saveSession/getUser/getToken keeps working
 * unchanged. The token is now a Firebase ID token (not a long-lived JWT —
 * it expires hourly), kept fresh by the onIdTokenChanged listener below
 * rather than by the page code that originally called saveSession once at
 * login. A later pass should move pages to reading auth state via
 * onAuthStateChanged directly instead of this localStorage mirror.
 */
export function saveSession(token: string, user: SessionUser) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  window.dispatchEvent(new Event("session-change"));
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser(): SessionUser | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event("session-change"));
}

export function isVendor(user: SessionUser | null) {
  return user?.role === "vendor_owner" || user?.role === "vendor_staff";
}

export function isAdmin(user: SessionUser | null) {
  return user?.role === "admin";
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/**
 * Keeps the localStorage token fresh and the user doc's role/vendorId in
 * sync with the Firebase Auth custom claims (set server-side by
 * onUserCreate / approveVendor / etc.) on every token refresh. Call this
 * once from the root layout (replaces nothing from the old version — the
 * JWT never needed refreshing client-side since it wasn't short-lived).
 */
export function initSessionSync() {
  return onIdTokenChanged(fbAuth, async (fbUser) => {
    if (!fbUser) {
      clearSession();
      return;
    }
    const tokenResult = await fbUser.getIdTokenResult();
    const role = (tokenResult.claims.role as string) ?? "customer";
    const vendorId = tokenResult.claims.vendorId as string | undefined;
    saveSession(tokenResult.token, {
      id: fbUser.uid,
      name: fbUser.displayName ?? "",
      email: fbUser.email ?? "",
      role,
      vendorId,
    });
  });
}
