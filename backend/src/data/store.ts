/**
 * In-memory data store used for local development / demo purposes.
 *
 * This lets the whole backend run with zero external dependencies so you can
 * boot it immediately. For production, swap this module for a real
 * PostgreSQL-backed repository layer using the Prisma schema in
 * /backend/prisma/schema.prisma — the function signatures below are the
 * contract every module programs against, so only this file needs to change.
 */
import type {
  User,
  Vendor,
  SubscriptionPlan,
  VendorSubscription,
  Category,
  Product,
  Cart,
  Order,
  Review,
} from "../../../shared/types";

function id(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export const db = {
  users: [] as User[],
  vendors: [] as Vendor[],
  plans: [] as SubscriptionPlan[],
  subscriptions: [] as VendorSubscription[],
  categories: [] as Category[],
  products: [] as Product[],
  carts: [] as Cart[],
  orders: [] as Order[],
  reviews: [] as Review[],
};

export function seed() {
  // Subscription plans
  db.plans.push(
    {
      id: "plan_basic",
      name: "Basic",
      price: 999,
      billingCycle: "monthly",
      maxProducts: 50,
      maxOrdersPerMonth: 200,
      commissionPercent: 12,
      features: ["Email support", "1 staff login"],
    },
    {
      id: "plan_standard",
      name: "Standard",
      price: 2999,
      billingCycle: "monthly",
      maxProducts: 500,
      maxOrdersPerMonth: 2000,
      commissionPercent: 8,
      features: ["Email + chat support", "3 staff logins", "Advanced analytics"],
    },
    {
      id: "plan_premium",
      name: "Premium",
      price: 7999,
      billingCycle: "monthly",
      maxProducts: null,
      maxOrdersPerMonth: null,
      commissionPercent: 5,
      features: ["Priority support", "Unlimited staff logins", "Exportable analytics"],
    }
  );

  // Categories (vertical-agnostic)
  db.categories.push(
    { id: "cat_fashion", name: "Fashion", attributeSchema: ["size", "color"] },
    { id: "cat_grocery", name: "Grocery", attributeSchema: ["weight", "expiry"] },
    { id: "cat_electronics", name: "Electronics", attributeSchema: ["model", "warranty"] }
  );

  // Admin user
  db.users.push({
    id: "user_admin",
    name: "Platform Admin",
    email: "admin@example.com",
    role: "admin",
    createdAt: new Date().toISOString(),
  });

  // Demo vendor + subscription
  const vendorOwner: User = {
    id: id("user"),
    name: "Priya Sharma",
    email: "priya@freshmart.example",
    role: "vendor_owner",
    createdAt: new Date().toISOString(),
  };
  db.users.push(vendorOwner);

  const subscription: VendorSubscription = {
    id: id("sub"),
    vendorId: "",
    planId: "plan_standard",
    status: "active",
    startDate: new Date().toISOString(),
    nextBillingDate: new Date(Date.now() + 30 * 86400000).toISOString(),
  };

  const vendor: Vendor = {
    id: id("vendor"),
    ownerUserId: vendorOwner.id,
    storeName: "FreshMart Grocery",
    category: "grocery",
    status: "active",
    subscriptionId: subscription.id,
    createdAt: new Date().toISOString(),
  };
  subscription.vendorId = vendor.id;
  db.vendors.push(vendor);
  db.subscriptions.push(subscription);

  // Demo products
  db.products.push({
    id: id("prod"),
    vendorId: vendor.id,
    categoryId: "cat_grocery",
    title: "Basmati Rice",
    description: "Premium long-grain basmati rice.",
    images: [],
    status: "published",
    variants: [
      {
        id: id("var"),
        sku: "RICE-1KG",
        attributes: { weight: "1kg" },
        price: 180,
        stockQty: 120,
      },
      {
        id: id("var"),
        sku: "RICE-5KG",
        attributes: { weight: "5kg" },
        price: 850,
        stockQty: 40,
      },
    ],
    ratingAvg: 4.5,
    ratingCount: 23,
    createdAt: new Date().toISOString(),
  });
}

export const genId = id;
