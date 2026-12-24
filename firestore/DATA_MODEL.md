# Firestore data model (migrated from Prisma/Postgres)

Mirrors GaonSetu's pattern: top-level collections, denormalized read paths,
custom claims on the Firebase Auth user for roles (`admin`, `vendor_owner`,
`vendor_staff`) instead of a `role` column.

## Collections

### `users/{uid}`  (uid === Firebase Auth uid)
```
name: string
email: string
phone?: string
createdAt: Timestamp
// role is NOT stored here as the source of truth — it's a custom claim
// (admin | vendor_owner | vendor_staff | customer) set via a Cloud Function,
// same as GaonSetu's `admin` claim. This field is a read-only mirror for
// display/admin-list convenience only.
roleMirror: string
```

### `vendors/{vendorId}`
```
ownerUid: string          // was ownerUserId
storeName: string
category: string
status: 'pending'|'approved'|'rejected'|'active'|'suspended'
kycDocsUrl?: string
createdAt: Timestamp
staffUids: string[]       // was VendorStaff join table — array instead (small, bounded)
```

### `subscriptionPlans/{planId}`
```
name, price, billingCycle, maxProducts?, maxOrdersPerMonth?, commissionPercent
```

### `vendors/{vendorId}/subscription/current`  (single doc, subcollection)
```
planId, status, startDate, nextBillingDate, manuallyDeactivated, deactivationReason?
```

### `vendors/{vendorId}/subscription/current/invoices/{invoiceId}`
```
amount, status, issuedAt
```

### `categories/{categoryId}`
```
name, parentId?: string
```

### `products/{productId}`
```
vendorId: string
categoryId: string
title, description: string
status: 'draft'|'published'|'archived'
ratingAvg: number
ratingCount: number
createdAt: Timestamp
images: { url: string, position: number }[]   // was ProductImage table — embedded array
```

### `products/{productId}/variants/{variantId}`
```
sku: string          // still needs a uniqueness check — enforced in a Cloud Function
                      // (Firestore has no cross-doc unique constraint), via a
                      // `skuIndex/{sku}` lookup doc created in the same transaction.
attributes: map       // was attributesJson string — native map now
price, discountedPrice?, stockQty: number
warehouseId?: string
```

### `skuIndex/{sku}`  (uniqueness guard for Variant.sku)
```
variantId, productId
```

### `orders/{orderId}`
```
userId: string
shippingAddress: { name, line1, city, state, pincode, phone: string }
                          // was shippingAddressId: string — a bare id with no
                          // backing record anywhere (the frontend synthesized
                          // an encoded-JSON string and nothing ever decoded
                          // it), so vendors fulfilling an order had no way to
                          // see where it was going. Now a real embedded
                          // object, same as GaonSetu's embedded-address
                          // pattern — mirrored onto each subOrder too (below)
                          // so the vendor order-queue page can read it
                          // without a join back to the parent order.
paymentStatus: 'pending'|'paid'|'failed'|'refunded'
grandTotal: number
gatewayOrderId?: string   // Razorpay order id, unique — enforced via
                          // `gatewayOrderIndex/{gatewayOrderId}` lookup doc
createdAt: Timestamp
```

### `orders/{orderId}/subOrders/{subOrderId}`
```
vendorId: string
status: string            // placed..delivered/cancelled
subtotal, shippingFee, tax, total: number
trackingNumber?: string
payoutId?: string
items: {                  // was OrderItem table — embedded array (bounded per sub-order)
  variantId: string, quantity: number, unitPrice: number
}[]
shippingAddress: { ... }  // copy of orders/{orderId}.shippingAddress, see above
shipment?: {               // was Shipment 1:1 — embedded
  courier: string, trackingNumber: string, labelUrl?: string,
  status: string, createdAt: Timestamp
}
```
Also mirrored to a top-level `subOrders/{subOrderId}` collection (doc id
shared) for vendor-scoped queries (`where('vendorId','==',...)`) without a
collection-group index surprise — written in the same batch as the order.

### `payouts/{payoutId}`
```
vendorId, period, gross, commission, net: number
status: 'pending'|'processed'
createdAt: Timestamp
subOrderIds: string[]
```

### `notifications/{notificationId}`
```
userId, type, title, body: string
data?: map
read: boolean
createdAt: Timestamp
```

### `auditLogs/{logId}`
```
actorUid, action, targetType, targetId: string
meta?: map
createdAt: Timestamp
```

### `reviews/{reviewId}`
```
userId: string
userName: string          // denormalized at write time (createReview) so the
                          // product page can show who wrote each review
                          // without a client-side join against users/{uid},
                          // which firestore.rules locks to owner/admin only
productId?: string
rating: number
text?: string
createdAt: Timestamp
```

### `carts/{uid}`  (uid === Firebase Auth uid, one cart per user)
```
items: {                  // was Cart/CartItem tables — single embedded array
  productId, variantId, vendorId: string,
  quantity: number, priceAtAdd: number
}[]
```

## Why embed vs. subcollection vs. top-level

- **Embedded array** (bounded, small, always read with the parent): ProductImage,
  OrderItem→items, Shipment, Cart items, VendorStaff→staffUids.
- **Subcollection** (grows unbounded, or needs its own queries/security rules):
  Variant, Invoice, SubOrder (mirrored to top-level too — see above).
- **Top-level collection with a foreign-key-style field + composite index**
  (needs cross-entity queries): Product, Order, Payout, Notification, Review,
  AuditLog — same as GaonSetu's `listings`, `reports`, `search_events`.

## Uniqueness constraints (no native support in Firestore)

Two lookup-doc patterns, both written inside the same transaction as the
real write so they can't drift:
- `skuIndex/{sku}` → guards `Variant.sku` uniqueness
- `gatewayOrderIndex/{gatewayOrderId}` → guards `Order.gatewayOrderId` uniqueness
- `users/{uid}` keyed by Firebase Auth uid already guarantees unique accounts
  per sign-in identity; `email` uniqueness is Firebase Auth's own job (it
  already rejects duplicate emails on sign-up).
