/**
 * One-off demo-data seeder for Firestore + Firebase Auth, run manually
 * (not deployed as a Cloud Function) so the live app has something to
 * click through for E2E testing instead of a completely empty database.
 *
 * Run from the functions/ directory (after `npm install`), with Google
 * Application Default Credentials already available (true inside Cloud
 * Shell with the project selected — `firebase use` / `gcloud config set
 * project` is enough, no service-account key needed):
 *
 *   node scripts/seed.js
 *
 * Idempotent-ish: re-running it reuses existing demo auth users (matched
 * by email) and existing demo docs (matched by a `seed: true` marker /
 * deterministic doc ids), so it's safe to run more than once rather than
 * piling up duplicate products on every run.
 */
const { initializeApp, applicationDefault, getApps } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");

if (!getApps().length) {
  initializeApp({ credential: applicationDefault() });
}
const db = getFirestore();
const auth = getAuth();

const DEMO_PASSWORD = "Demo@12345";

async function upsertUser(email, displayName) {
  try {
    return await auth.getUserByEmail(email);
  } catch {
    return auth.createUser({ email, password: DEMO_PASSWORD, displayName, emailVerified: true });
  }
}

async function main() {
  console.log("Seeding demo Auth users...");
  const admin = await upsertUser("admin@demo.test", "Demo Admin");
  const vendorOwner = await upsertUser("vendor@demo.test", "Demo Vendor");
  const customer = await upsertUser("customer@demo.test", "Demo Customer");

  // Vendor doc id is fixed/deterministic so re-running this script doesn't
  // create a second vendor for the same owner.
  const vendorId = "demo-vendor-1";

  await auth.setCustomUserClaims(admin.uid, { role: "admin" });
  await auth.setCustomUserClaims(vendorOwner.uid, { role: "vendor_owner", vendorId });
  await auth.setCustomUserClaims(customer.uid, { role: "customer" });

  console.log("Seeding users/{uid} mirror docs...");
  await db.doc(`users/${admin.uid}`).set(
    { name: "Demo Admin", email: "admin@demo.test", phone: null, roleMirror: "admin", createdAt: FieldValue.serverTimestamp() },
    { merge: true }
  );
  await db.doc(`users/${vendorOwner.uid}`).set(
    { name: "Demo Vendor", email: "vendor@demo.test", phone: null, roleMirror: "vendor_owner", createdAt: FieldValue.serverTimestamp() },
    { merge: true }
  );
  await db.doc(`users/${customer.uid}`).set(
    { name: "Demo Customer", email: "customer@demo.test", phone: null, roleMirror: "customer", createdAt: FieldValue.serverTimestamp() },
    { merge: true }
  );

  console.log("Seeding vendor doc...");
  await db.doc(`vendors/${vendorId}`).set(
    {
      ownerUid: vendorOwner.uid,
      storeName: "Demo General Store",
      category: "Groceries",
      status: "active",
      kycDocsUrl: null,
      staffUids: [vendorOwner.uid],
      createdAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  console.log("Seeding subscription plans...");
  const plans = [
    { id: "plan-basic", name: "Basic", price: 0, billingCycle: "monthly", commissionPercent: 10 },
    { id: "plan-pro", name: "Pro", price: 999, billingCycle: "monthly", maxProducts: 500, commissionPercent: 6 },
  ];
  for (const p of plans) {
    const { id, ...data } = p;
    await db.doc(`subscriptionPlans/${id}`).set(data, { merge: true });
  }
  // Give the demo vendor an active Pro subscription so the admin dashboard's
  // MRR figure (web/lib/api.ts /admin/dashboard) has something non-zero to show.
  await db.doc(`vendors/${vendorId}/subscription/current`).set(
    {
      planId: "plan-pro",
      status: "active",
      startDate: FieldValue.serverTimestamp(),
      nextBillingDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      manuallyDeactivated: false,
    },
    { merge: true }
  );

  console.log("Seeding categories...");
  const categories = [
    { id: "cat-groceries", name: "Groceries" },
    { id: "cat-electronics", name: "Electronics" },
    { id: "cat-handmade", name: "Handmade" },
  ];
  for (const c of categories) {
    await db.doc(`categories/${c.id}`).set({ name: c.name, parentId: null }, { merge: true });
  }

  console.log("Seeding products + variants...");
  const products = [
    {
      id: "demo-prod-rice",
      categoryId: "cat-groceries",
      title: "Organic Basmati Rice (5kg)",
      description: "Aged, long-grain basmati rice sourced from Himalayan foothill farms.",
      images: [{ url: "https://picsum.photos/seed/rice/600/600", position: 0 }],
      variants: [{ id: "var-rice-5kg", sku: "RICE-BAS-5KG", attributes: { size: "5kg" }, price: 699, stockQty: 120 }],
    },
    {
      id: "demo-prod-earbuds",
      categoryId: "cat-electronics",
      title: "Wireless Earbuds Pro",
      description: "Bluetooth 5.3 earbuds with active noise cancellation and 30hr battery.",
      images: [{ url: "https://picsum.photos/seed/earbuds/600/600", position: 0 }],
      variants: [
        { id: "var-earbuds-black", sku: "EARBUD-PRO-BLK", attributes: { color: "Black" }, price: 2499, discountedPrice: 1999, stockQty: 40 },
        { id: "var-earbuds-white", sku: "EARBUD-PRO-WHT", attributes: { color: "White" }, price: 2499, stockQty: 25 },
      ],
    },
    {
      id: "demo-prod-mug",
      categoryId: "cat-handmade",
      title: "Hand-thrown Ceramic Mug",
      description: "Wheel-thrown stoneware mug, food-safe glaze, dishwasher safe.",
      images: [{ url: "https://picsum.photos/seed/mug/600/600", position: 0 }],
      variants: [{ id: "var-mug-blue", sku: "MUG-CER-BLUE", attributes: { color: "Blue" }, price: 449, stockQty: 60 }],
    },
    {
      id: "demo-prod-honey",
      categoryId: "cat-groceries",
      title: "Raw Forest Honey (500g)",
      description: "Unprocessed, single-origin forest honey.",
      images: [{ url: "https://picsum.photos/seed/honey/600/600", position: 0 }],
      variants: [{ id: "var-honey-500g", sku: "HONEY-FOR-500G", attributes: { size: "500g" }, price: 349, stockQty: 80 }],
    },
  ];

  for (const p of products) {
    const { id, variants, ...rest } = p;
    await db.doc(`products/${id}`).set(
      { vendorId, ...rest, status: "published", ratingAvg: 0, ratingCount: 0, createdAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
    for (const v of variants) {
      const { id: variantId, sku, ...vrest } = v;
      await db.runTransaction(async (tx) => {
        const skuRef = db.doc(`skuIndex/${sku}`);
        const skuSnap = await tx.get(skuRef);
        if (!skuSnap.exists) tx.set(skuRef, { variantId, productId: id });
        tx.set(
          db.doc(`products/${id}/variants/${variantId}`),
          { sku, discountedPrice: null, warehouseId: null, ...vrest },
          { merge: true }
        );
      });
    }
  }

  console.log("\nDone. Demo accounts (password for all: " + DEMO_PASSWORD + "):");
  console.log("  admin@demo.test     -> admin");
  console.log("  vendor@demo.test    -> vendor_owner (vendorId=" + vendorId + ")");
  console.log("  customer@demo.test  -> customer");
  console.log("Seeded 3 categories, 4 products, 5 variants.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
