/**
 * Shared TypeScript types used by backend, web, and mobile clients.
 * Keeping these in one place ensures all three apps agree on the API shape.
 */

export type UserRole = "customer" | "vendor_owner" | "vendor_staff" | "admin";

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  createdAt: string;
}

export type VendorStatus = "pending" | "approved" | "rejected" | "active" | "suspended";

export interface Vendor {
  id: string;
  ownerUserId: string;
  storeName: string;
  category: string; // e.g. "fashion" | "grocery" | "electronics" | custom
  status: VendorStatus;
  kycDocsUrl?: string;
  bankDetails?: {
    accountHolder: string;
    accountNumber: string;
    ifsc: string;
  };
  subscriptionId?: string;
  createdAt: string;
}

export type BillingCycle = "monthly" | "annual";

export interface SubscriptionPlan {
  id: string;
  name: "Basic" | "Standard" | "Premium" | string;
  price: number;
  billingCycle: BillingCycle;
  maxProducts: number | null; // null = unlimited
  maxOrdersPerMonth: number | null;
  commissionPercent: number;
  features: string[];
}

export type SubscriptionStatus =
  | "trial"
  | "active"
  | "past_due"
  | "suspended"
  | "cancelled";

export interface VendorSubscription {
  id: string;
  vendorId: string;
  planId: string;
  status: SubscriptionStatus;
  startDate: string;
  nextBillingDate: string;
  manuallyDeactivated?: boolean;
  deactivationReason?: string;
}

export interface ProductVariant {
  id: string;
  sku: string;
  attributes: Record<string, string>; // e.g. { size: "M", color: "Red" } or { weight: "1kg" }
  price: number;
  discountedPrice?: number;
  stockQty: number;
  warehouseId?: string;
}

export interface Product {
  id: string;
  vendorId: string;
  categoryId: string;
  title: string;
  description: string;
  images: ProductImage[];
  status: "draft" | "published" | "archived";
  variants: ProductVariant[];
  ratingAvg?: number;
  ratingCount?: number;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  parentId?: string | null;
  attributeSchema?: string[]; // which attribute keys apply, e.g. ["size","color"]
}

export interface ProductImage {
  id: string;
  productId: string;
  url: string;
  position: number;
}

export type NotificationType =
  | "order_placed"
  | "order_status"
  | "payment_confirmed"
  | "subscription_activated"
  | "subscription_deactivated"
  | "payout_processed"
  | "staff_invited";

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface Payout {
  id: string;
  vendorId: string;
  period: string;
  gross: number;
  commission: number;
  net: number;
  status: "pending" | "processed";
  createdAt: string;
}

export type ShipmentStatus = "created" | "picked_up" | "in_transit" | "delivered" | "failed";

export interface Shipment {
  id: string;
  subOrderId: string;
  courier: string;
  trackingNumber: string;
  labelUrl?: string | null;
  status: ShipmentStatus;
}

export interface CartItem {
  productId: string;
  variantId: string;
  vendorId: string;
  quantity: number;
  priceAtAdd: number;
}

export interface Cart {
  id: string;
  userId: string;
  items: CartItem[];
}

export type OrderStatus =
  | "placed"
  | "confirmed"
  | "packed"
  | "shipped"
  | "out_for_delivery"
  | "delivered"
  | "return_requested"
  | "return_approved"
  | "refunded"
  | "cancelled";

export interface OrderItem {
  productId: string;
  variantId: string;
  title: string;
  quantity: number;
  unitPrice: number;
}

export interface SubOrder {
  id: string;
  parentOrderId: string;
  vendorId: string;
  items: OrderItem[];
  status: OrderStatus;
  subtotal: number;
  shippingFee: number;
  tax: number;
  total: number;
  trackingNumber?: string;
}

export interface Order {
  id: string;
  userId: string;
  shippingAddressId: string;
  paymentStatus: "pending" | "paid" | "failed" | "refunded";
  subOrders: SubOrder[];
  grandTotal: number;
  createdAt: string;
}

export interface Review {
  id: string;
  userId: string;
  productId?: string;
  vendorId?: string;
  rating: number; // 1-5
  text?: string;
  media?: string[];
  createdAt: string;
}

export interface ApiError {
  error: string;
  message: string;
}
