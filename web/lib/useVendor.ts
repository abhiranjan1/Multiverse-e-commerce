"use client";

import { useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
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
    // A vendor_staff user's uid is never in ownerUid — it's only ever
    // added to staffUids (see inviteVendorStaff) — so this used to find
    // nothing at all for anyone but the owner and send a freshly invited
    // staff member straight to the "register a store" screen despite
    // already having a vendorId claim and a real vendor to manage. The
    // session's own vendorId claim (set on approval for owners, on
    // invite for staff) is the reliable way to resolve it either way;
    // the ownerUid query stays only as a fallback for a token that
    // hasn't picked up the claim yet.
    if (user.vendorId) {
      getDoc(doc(db, "vendors", user.vendorId))
        .then((snap) => {
          setVendor(snap.exists() ? ({ id: snap.id, ownerUserId: user.id, ...snap.data() } as Vendor) : null);
        })
        .catch((e) => setError(e.message))
        .finally(() => setLoading(false));
      return;
    }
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
