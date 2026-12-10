export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: "customer" | "vendor_owner" | "vendor_staff" | "admin" | string;
}

const TOKEN_KEY = "token";
const USER_KEY = "user";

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
