// Cloud Functions entry point — replaces backend/src/index.ts + app.ts
// (the Express app/router wiring). Each export below is one deployable
// function; firebase deploy --only functions ships all of them.

export { onUserCreate } from "./auth/onUserCreate";
export { approveVendor } from "./modules/vendors/approve";
export { checkout } from "./modules/orders/checkout";
export { razorpayWebhook } from "./modules/webhooks/razorpayWebhook";

// --- Not yet ported from the Express backend (see firestore/DATA_MODEL.md
// and the migration task list) ---
//
//   modules/products   -> list/create/update/publish products+variants
//   modules/cart        -> addItem/updateItem/removeItem (carts/{uid}.items)
//   modules/orders      -> updateSubOrderStatus, listMyOrders, listVendorOrders
//   modules/payouts     -> generatePayouts (scheduled, onSchedule) — was a
//                           periodic job grouping delivered SubOrders by
//                           vendor + billing period
//   modules/admin       -> category CRUD, review moderation
//   modules/subscriptions -> plan assignment, invoice generation, the
//                           trial/past_due/suspended state machine
//   modules/reviews     -> create/moderate, roll up into products.ratingAvg
//   modules/notifications -> markRead (rules already allow this directly
//                           from the client, so this may not need a function)
//
// Each should follow the same shape as approveVendor.ts / checkout.ts:
// zod-validated onCall, requireRole/requireVendorAccess from lib/authz.ts,
// and an auditLogs write for anything privileged.
