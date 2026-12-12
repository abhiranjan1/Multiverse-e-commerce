"use client";

import { useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "./firebase";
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
    getDocs(query(collection(db, "vendors"), where("ownerUid", "==", user.id)))
      .then((snap) => {
        const first = snap.docs[0];
        setVendor(first ? ({ id: first.id, ownerUserId: user.id, ...first.data() } as Vendor) : null);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }

  useEffect(reload, []);

  return { vendor, loading, error, reload };
}
