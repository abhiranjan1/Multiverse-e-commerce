"use client";

import { useEffect } from "react";
import { initSessionSync } from "../lib/auth";

/**
 * Mounted once from the root layout. Replaces what used to be a no-op for
 * the JWT version (a JWT was long-lived, so saveSession only ran once at
 * login) — a Firebase ID token expires hourly, so this keeps the
 * localStorage session mirror (and the role/vendorId claims it carries)
 * fresh for as long as the tab stays open.
 */
export default function SessionSync() {
  useEffect(() => {
    const unsubscribe = initSessionSync();
    return unsubscribe;
  }, []);
  return null;
}
