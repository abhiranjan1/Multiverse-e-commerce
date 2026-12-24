// Firebase-backed replacement for the old Express REST client.
//
// Every one of the 17 pages that used to call api<T>("/some/rest/path")
// keeps calling the exact same function with the exact same path strings —
// this file is the only thing that changed. Internally, each path now maps
// to either a direct Firestore read/write (for anything firestore.rules
// already allows the signed-in user to do) or a Cloud Functions callable
// (for anything that needs server-side trust: price lookups, stock locks,
// role grants, uniqueness checks). See functions/src/index.ts for the
// callable list and firestore/DATA_MODEL.md for the collection shapes.
//
// This keeps the 17 page files from needing individual rewrites, at the
// cost of this router needing to be kept in sync if a page's expected
// response shape changes. Not fully exercised end-to-end yet (no network
// access in the build environment to npm install/build/test) — verify
// each path against its page's local TS interface before shipping.

import {
  collection, collectionGroup, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
  setDoc, query, where, orderBy, writeBatch, limit as fsLimit,
  getCountFromServer,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import {
  signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile,
} from "firebase/auth";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { Timestamp } from "firebase/firestore";
import { db, functions, auth as fbAuth, storage } from "./firebase";
import { getUser, SessionUser } from "./auth";

/**
 * The old Express/Prisma API serialized Date fields to ISO strings over
 * JSON automatically. Firestore instead gives back Timestamp objects, which
 * none of the 17 pages' TS interfaces (typed as `createdAt: string`, etc.)
 * know how to render. This recursively converts every Timestamp in a
 * response to the same ISO-string shape the old API produced, applied once
 * at api()'s single exit point below rather than at each call site.
 */
function serializeTimestamps(value: any): any {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(serializeTimestamps);
  if (value && typeof value === "object") {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) out[k] = serializeTimestamps(v);
    return out;
  }
  return value;
}

function call<T>(name: string, data?: unknown): Promise<T> {
  return httpsCallable(functions, name)(data).then((r) => r.data as T);
}

async function claimsFor(uid: string) {
  const user = fbAuth.currentUser;
  const result = user ? await user.getIdTokenResult(true) : null;
  return { token: result?.token ?? "", role: (result?.claims.role as string) ?? "customer", vendorId: result?.claims.vendorId as string | undefined };
}

export function apiHost(): string {
  return ""; // no separate API host anymore — Firestore/Functions are reached via the SDK
}

type Options = { method?: string; body?: any };

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  return serializeTimestamps(await routeApi(path, options)) as T;
}

async function routeApi<T>(path: string, options: Options = {}): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const body = options.body ?? {};
  const [rawPath, qs] = path.split("?");
  const params = new URLSearchParams(qs ?? "");
  const segs = rawPath.split("/").filter(Boolean);
  const user = getUser();

  // ---------------- auth ----------------
  if (rawPath === "/auth/login" && method === "POST") {
    const cred = await signInWithEmailAndPassword(fbAuth, body.email, body.password);
    const { token, role, vendorId } = await claimsFor(cred.user.uid);
    const profile = await getDoc(doc(db, "users", cred.user.uid));
    const sessionUser: SessionUser = {
      id: cred.user.uid, name: profile.data()?.name ?? cred.user.displayName ?? "", email: cred.user.email ?? "", role, vendorId,
    };
    return { token, user: sessionUser } as T;
  }
  if (rawPath === "/auth/signup" && method === "POST") {
    const cred = await createUserWithEmailAndPassword(fbAuth, body.email, body.password);
    await updateProfile(cred.user, { displayName: body.name });
    // onUserCreate (a v1 auth.user().onCreate trigger, not a blocking
    // function — see its own comment for why) sets the 'customer' claim and
    // the users/{uid} doc asynchronously, shortly after this promise
    // resolves, not before. claimsFor()'s role fallback below already
    // defaults to "customer" — this trigger's own result — so reading
    // claims before the trigger lands still gets the right value.
    await setDoc(doc(db, "users", cred.user.uid), { name: body.name, phone: body.phone ?? null }, { merge: true });
    const { token, role } = await claimsFor(cred.user.uid);
    const sessionUser: SessionUser = { id: cred.user.uid, name: body.name, email: body.email, role };
    return { token, user: sessionUser } as T;
  }

  // ---------------- categories ----------------
  if (rawPath === "/admin/categories" && method === "GET") {
    const snap = await getDocs(collection(db, "categories"));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as T;
  }
  // createCategory/updateCategory/deleteCategory have existed since the
  // Firestore migration, but no page ever called them — there was no
  // /admin/categories UI at all (see web/app/admin/categories/page.tsx).
  if (rawPath === "/admin/categories" && method === "POST") {
    const res = await call<{ categoryId: string }>("createCategory", { name: body.name, parentId: body.parentId || undefined });
    return { id: res.categoryId } as T;
  }
  if (segs[0] === "admin" && segs[1] === "categories" && segs.length === 3 && method === "PATCH") {
    return call<T>("updateCategory", { categoryId: segs[2], name: body.name, parentId: body.parentId });
  }
  if (segs[0] === "admin" && segs[1] === "categories" && segs.length === 3 && method === "DELETE") {
    return call<T>("deleteCategory", { categoryId: segs[2] });
  }

  // ---------------- products ----------------
  if (rawPath === "/products" && method === "GET") {
    const clauses = [] as any[];
    if (params.get("vendorId")) clauses.push(where("vendorId", "==", params.get("vendorId")));
    if (params.get("category")) clauses.push(where("categoryId", "==", params.get("category")));
    if (!params.get("vendorId")) clauses.push(where("status", "==", "published")); // public listing default
    const snap = await getDocs(query(collection(db, "products"), ...clauses));
    let items = await Promise.all(snap.docs.map(async (d) => {
      const variantsSnap = await getDocs(collection(db, "products", d.id, "variants"));
      const data = d.data();
      const images = ((data.images ?? []) as any[]).map((img, idx) => ({ id: String(idx), url: img.url }));
      return { id: d.id, ...data, images, variants: variantsSnap.docs.map((v) => ({ id: v.id, ...v.data() })) };
    }));
    const q = params.get("q")?.toLowerCase();
    if (q) items = items.filter((p: any) => p.title?.toLowerCase().includes(q));
    return items as T;
  }
  if (segs[0] === "products" && segs.length === 2 && method === "GET") {
    const productId = segs[1];
    const snap = await getDoc(doc(db, "products", productId));
    if (!snap.exists()) throw new Error("Product not found");
    const variantsSnap = await getDocs(collection(db, "products", productId, "variants"));
    const images = ((snap.data().images ?? []) as any[]).map((img, idx) => ({ id: String(idx), url: img.url }));
    return {
      id: snap.id, ...snap.data(), images,
      variants: variantsSnap.docs.map((v) => ({ id: v.id, ...v.data() })),
    } as T;
  }
  if (rawPath === "/products" && method === "POST") {
    // The vendor "add product" form sends an initial variant alongside the
    // product fields in one call — createProduct only creates the product
    // doc, so chain createVariant for variants[0] right after, same
    // end-user effect as the old single-transaction Prisma route.
    const { variants, ...productFields } = body;
    const { productId } = await call<{ productId: string }>("createProduct", productFields);
    if (Array.isArray(variants) && variants[0]) {
      await call("createVariant", { productId, ...variants[0] });
    }
    return { productId } as T;
  }
  if (segs[0] === "products" && segs[2] === "publish" && method === "POST") {
    return call<T>("updateProduct", { productId: segs[1], status: "published" });
  }

  // ---------------- cart ----------------
  if (rawPath === "/cart" && method === "GET") {
    if (!user) throw new Error("Not signed in");
    const snap = await getDoc(doc(db, "carts", user.id));
    const items = (snap.data()?.items ?? []) as any[];
    const byVendor: Record<string, any[]> = {};
    let grandTotal = 0;
    for (const item of items) {
      byVendor[item.vendorId] = [...(byVendor[item.vendorId] ?? []), item];
      grandTotal += item.priceAtAdd * item.quantity;
    }
    return { cartId: user.id, byVendor, grandTotal } as T;
  }
  if (rawPath === "/cart/items" && method === "POST") {
    return call<T>("addCartItem", body);
  }
  if (segs[0] === "cart" && segs[1] === "items" && segs.length === 3 && method === "PUT") {
    return call<T>("updateCartItem", { variantId: segs[2], quantity: body.quantity });
  }
  if (segs[0] === "cart" && segs[1] === "items" && segs.length === 3 && method === "DELETE") {
    return call<T>("removeCartItem", { variantId: segs[2] });
  }

  // ---------------- orders ----------------
  if (rawPath === "/orders" && method === "GET") {
    if (!user) throw new Error("Not signed in");
    const snap = await getDocs(query(collection(db, "orders"), where("userId", "==", user.id), orderBy("createdAt", "desc")));
    const orders = await Promise.all(snap.docs.map(async (d) => {
      const subSnap = await getDocs(collection(db, "orders", d.id, "subOrders"));
      return { id: d.id, ...d.data(), subOrders: subSnap.docs.map((s) => ({ id: s.id, ...s.data() })) };
    }));
    return orders as T;
  }
  if (rawPath === "/orders/checkout" && method === "POST") {
    const result = await call<{
      orderId: string;
      paymentMethod: "cod" | "online";
      razorpayOrderId?: string;
      razorpayKeyId?: string;
      amount?: number;
      currency?: string;
    }>("checkout", { shippingAddress: body.shippingAddress, paymentMethod: body.paymentMethod });
    const orderSnap = await getDoc(doc(db, "orders", result.orderId));
    const subSnap = await getDocs(collection(db, "orders", result.orderId, "subOrders"));
    return {
      id: result.orderId,
      grandTotal: orderSnap.data()?.grandTotal ?? 0,
      subOrders: subSnap.docs.map((s) => ({ id: s.id })),
      // Only present when paymentMethod was "online" — the checkout page
      // uses these to open the Razorpay Checkout widget.
      paymentMethod: result.paymentMethod,
      razorpayOrderId: result.razorpayOrderId,
      razorpayKeyId: result.razorpayKeyId,
      razorpayAmount: result.amount,
      razorpayCurrency: result.currency,
    } as T;
  }
  if (segs[0] === "orders" && segs[1] === "vendor" && segs[3] === "suborders" && method === "GET") {
    const vendorId = segs[2];
    const snap = await getDocs(query(collection(db, "subOrders"), where("vendorId", "==", vendorId), orderBy("createdAt", "desc")));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as T;
  }
  if (segs[0] === "orders" && segs[2] === "suborders" && segs[4] === "status" && method === "PATCH") {
    return call<T>("updateSubOrderStatus", { orderId: segs[1], subOrderId: segs[3], status: body.status });
  }

  // ---------------- vendors ----------------
  if (rawPath === "/vendors" && method === "GET") {
    const clauses = [] as any[];
    // approveVendor's "approve" decision is the only thing that ever makes
    // a vendor live, and it writes status "approved" — "active" is a valid
    // value in its decision enum too, but nothing in the app ever sends it,
    // so a vendor doc's status never actually becomes "active". Callers
    // (e.g. the admin payouts page's vendor picker) that ask for
    // status=active would always get an empty list back with a literal
    // equality filter; treating "active" as shorthand for "currently live"
    // here matches how the admin dashboard query already reads both values.
    const statusParam = params.get("status");
    if (statusParam === "active") clauses.push(where("status", "in", ["approved", "active"]));
    else if (statusParam) clauses.push(where("status", "==", statusParam));
    if (params.get("ownerUserId")) clauses.push(where("ownerUid", "==", params.get("ownerUserId")));
    const snap = await getDocs(query(collection(db, "vendors"), ...clauses));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as T;
  }
  if (segs[0] === "vendors" && segs.length === 2 && method === "GET") {
    const snap = await getDoc(doc(db, "vendors", segs[1]));
    if (!snap.exists()) throw new Error("Vendor not found");
    return { id: snap.id, ...snap.data() } as T;
  }
  if (rawPath === "/vendors/register" && method === "POST") {
    if (!user) throw new Error("Not signed in");
    await addDoc(collection(db, "vendors"), {
      ownerUid: user.id, storeName: body.storeName, category: body.category,
      status: "pending", kycDocsUrl: null, staffUids: [user.id], createdAt: new Date(),
    });
    return { ok: true } as T;
  }
  if (segs[0] === "vendors" && segs.length === 3 && segs[2] === "staff" && method === "GET") {
    return call<T>("listVendorStaff", { vendorId: segs[1] });
  }
  if (segs[0] === "vendors" && segs.length === 3 && segs[2] === "staff" && method === "POST") {
    return call<T>("inviteVendorStaff", { vendorId: segs[1], email: body.email });
  }
  if (segs[0] === "vendors" && segs.length === 4 && segs[2] === "staff" && method === "DELETE") {
    return call<T>("removeVendorStaff", { vendorId: segs[1], uid: segs[3] });
  }
  if (segs[0] === "vendors" && segs.length === 3 && method === "POST") {
    const decisionMap: Record<string, string> = { approve: "approved", reject: "rejected", suspend: "suspended" };
    return call<T>("approveVendor", { vendorId: segs[1], decision: decisionMap[segs[2]] ?? segs[2] });
  }

  // ---------------- notifications ----------------
  if (rawPath === "/notifications" && method === "GET") {
    if (!user) throw new Error("Not signed in");
    const snap = await getDocs(query(collection(db, "notifications"), where("userId", "==", user.id), orderBy("createdAt", "desc")));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as T;
  }
  if (segs[0] === "notifications" && segs[2] === "read" && method === "POST") {
    await updateDoc(doc(db, "notifications", segs[1]), { read: true });
    return undefined as T;
  }
  if (rawPath === "/notifications/read-all" && method === "POST") {
    if (!user) throw new Error("Not signed in");
    const snap = await getDocs(query(collection(db, "notifications"), where("userId", "==", user.id), where("read", "==", false)));
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.update(d.ref, { read: true }));
    await batch.commit();
    return undefined as T;
  }

  // ---------------- reviews ----------------
  if (rawPath === "/reviews" && method === "GET") {
    const productId = params.get("productId");
    const snap = await getDocs(query(collection(db, "reviews"), where("productId", "==", productId), orderBy("createdAt", "desc")));
    // web/app/product/[id]/page.tsx renders r.user.name for every review.
    // The reviewer's display name is denormalized onto the review doc
    // itself at creation time (see createReview) rather than joined here —
    // firestore.rules locks users/{uid} reads to the owner/admin only (it
    // holds email/phone), so a client-side join against that collection
    // would fail with permission-denied for every review not written by
    // the signed-in viewer, even though reviews themselves are public.
    return snap.docs.map((d) => {
      const data = d.data();
      return { id: d.id, ...data, user: { name: data.userName ?? "Anonymous" } };
    }) as T;
  }
  if (rawPath === "/reviews" && method === "POST") {
    if (!user) throw new Error("Not signed in");
    // Routed through the createReview callable (not a direct addDoc)
    // so the verified-purchase and one-review-per-product checks can
    // actually be enforced server-side — see functions/src/modules/reviews/reviews.ts.
    await call("createReview", { productId: body.productId, rating: body.rating, text: body.text });
    return undefined as T;
  }

  // ---------------- admin dashboard ----------------
  if (rawPath === "/admin/dashboard" && method === "GET") {
    const [vendorsAll, vendorsActive, ordersSnap, subsActiveSnap, plansSnap] = await Promise.all([
      getCountFromServer(collection(db, "vendors")),
      getCountFromServer(query(collection(db, "vendors"), where("status", "in", ["approved", "active"]))),
      getDocs(collection(db, "orders")),
      getDocs(query(collectionGroup(db, "subscription"), where("status", "==", "active"))),
      getDocs(collection(db, "subscriptionPlans")),
    ]);
    const gmv = ordersSnap.docs.reduce((s, d) => s + (d.data().grandTotal ?? 0), 0);
    const planPrices = new Map(plansSnap.docs.map((d) => [d.id, d.data().price ?? 0]));
    const mrr = subsActiveSnap.docs.reduce((s, d) => s + (planPrices.get(d.data().planId) ?? 0), 0);
    return {
      gmv, totalOrders: ordersSnap.size,
      activeVendors: vendorsActive.data().count, totalVendors: vendorsAll.data().count,
      activeSubscriptions: subsActiveSnap.size,
      mrr,
    } as T;
  }

  // ---------------- payouts ----------------
  if (rawPath === "/payouts" && method === "GET") {
    const snap = await getDocs(query(collection(db, "payouts"), orderBy("createdAt", "desc")));
    return Promise.all(snap.docs.map(async (d) => {
      const vendorSnap = await getDoc(doc(db, "vendors", d.data().vendorId));
      return { id: d.id, ...d.data(), vendor: vendorSnap.exists() ? { storeName: vendorSnap.data().storeName } : undefined };
    })) as T;
  }
  if (segs[0] === "payouts" && segs[1] === "vendors" && segs.length === 3 && method === "GET") {
    const snap = await getDocs(query(collection(db, "payouts"), where("vendorId", "==", segs[2]), orderBy("createdAt", "desc")));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as T;
  }
  if (segs[0] === "payouts" && segs[1] === "vendors" && segs[3] === "generate" && method === "POST") {
    return call<T>("generatePayoutForVendor", { vendorId: segs[2] });
  }

  // ---------------- subscriptions ----------------
  if (rawPath === "/subscriptions/plans" && method === "GET") {
    const snap = await getDocs(collection(db, "subscriptionPlans"));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as T;
  }
  if (segs[0] === "subscriptions" && segs[1] === "admin" && segs[2] === "clients" && method === "GET") {
    const clauses = params.get("status") ? [where("status", "==", params.get("status"))] : [];
    const snap = await getDocs(query(collectionGroup(db, "subscription"), ...clauses));
    const rows = await Promise.all(snap.docs.map(async (d) => {
      const vendorId = d.ref.parent.parent!.id;
      const [vendorSnap, planSnap] = await Promise.all([
        getDoc(doc(db, "vendors", vendorId)),
        d.data().planId ? getDoc(doc(db, "subscriptionPlans", d.data().planId)) : Promise.resolve(null),
      ]);
      return {
        subscription: { id: d.id, vendorId, status: d.data().status, nextBillingDate: d.data().nextBillingDate },
        vendor: vendorSnap.exists() ? { id: vendorSnap.id, storeName: vendorSnap.data().storeName } : undefined,
        plan: planSnap?.exists() ? { name: planSnap.data()!.name, price: planSnap.data()!.price } : undefined,
      };
    }));
    return rows as T;
  }
  if (segs[0] === "subscriptions" && segs[1] === "vendors" && segs.length === 3 && method === "GET") {
    const vendorId = segs[2];
    const subSnap = await getDoc(doc(db, "vendors", vendorId, "subscription", "current"));
    if (!subSnap.exists()) return null as T;
    const planSnap = subSnap.data().planId ? await getDoc(doc(db, "subscriptionPlans", subSnap.data().planId)) : null;
    return { id: subSnap.id, ...subSnap.data(), plan: planSnap?.exists() ? { id: planSnap.id, ...planSnap.data() } : undefined } as T;
  }
  if (segs[0] === "subscriptions" && segs[1] === "vendors" && segs[3] === "subscribe" && method === "POST") {
    return call<T>("assignSubscriptionPlan", { vendorId: segs[2], planId: body.planId });
  }
  if (segs[0] === "subscriptions" && segs[1] === "vendors" && segs.length === 4 && method === "POST") {
    const active = segs[3] === "activate";
    return call<T>("setSubscriptionActive", { vendorId: segs[2], active, reason: body.reason });
  }

  // ---------------- shipments ----------------
  if (segs[0] === "shipments" && segs[1] === "suborders" && method === "POST") {
    // The old route only took a sub-order id; it looked up the parent order
    // server-side. The Cloud Function needs orderId directly, so find it
    // from the top-level subOrders mirror first.
    const subOrderId = segs[2];
    const mirrorSnap = await getDoc(doc(db, "subOrders", subOrderId));
    if (!mirrorSnap.exists()) throw new Error("Sub-order not found");
    return call<T>("createShipment", {
      orderId: mirrorSnap.data().orderId,
      subOrderId,
      courier: body.courier ?? "self",
      trackingNumber: body.trackingNumber ?? `TRK${Date.now()}`,
    });
  }

  throw new Error(`Unmapped API path: ${method} ${path}`);
}

/** Replaces the old multer-backed upload route. Uploads to Firebase
 * Storage, then appends the resulting URL to the product's images array
 * via the updateProduct callable (so the product doc stays the single
 * source of truth, same as before). */
export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  const segs = path.split("/").filter(Boolean);
  if (segs[0] === "products" && segs[2] === "images") {
    const productId = segs[1];
    const file = (form.get("image") ?? form.get("file")) as File | null;
    if (!file) throw new Error("No file provided");
    const productSnap = await getDoc(doc(db, "products", productId));
    const existing = (productSnap.data()?.images ?? []) as any[];
    const path = `products/${productSnap.data()?.vendorId}/${productId}/${Date.now()}_${file.name}`;
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, file);
    const url = await getDownloadURL(storageRef);
    const images = [...existing, { url, position: existing.length }];
    await call("updateProduct", { productId, images });
    return { url } as T;
  }
  throw new Error(`Unmapped upload path: ${path}`);
}
