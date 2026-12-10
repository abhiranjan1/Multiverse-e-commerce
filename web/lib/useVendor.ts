"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import { getUser } from "./auth";

export interface Vendor {
  id: string;
  storeName: string;
  category: string;
  status: string;
  ownerUserId: string;
  subscription?: { status: string; plan?: { name: string; price: number } } | null;
}

/** Resolves the vendor record owned by the signed-in user, if any. */
export function useVendor() {
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  function reload() {
    const user = getUser();
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api<Vendor[]>(`/vendors?ownerUserId=${user.id}`)
      .then((vendors) => setVendor(vendors[0] ?? null))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }

  useEffect(reload, []);

  return { vendor, loading, error, reload };
}
