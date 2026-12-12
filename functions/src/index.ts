// Cloud Functions entry point — replaces backend/src/index.ts + app.ts
// (the Express app/router wiring). Each export below is one deployable
// function; firebase deploy --only functions ships all of them.

export { onUserCreate } from "./auth/onUserCreate";

export { approveVendor } from "./modules/vendors/approve";

export {
  createProduct,
  updateProduct,
  deleteProduct,
  createVariant,
  updateVariant,
  createCategory,
} from "./modules/products/products";

export { addCartItem, updateCartItem, removeCartItem } from "./modules/cart/cart";

export { checkout } from "./modules/orders/checkout";
export { updateSubOrderStatus, createShipment } from "./modules/orders/manage";

export { generatePayouts, generatePayoutForVendor } from "./modules/payouts/generatePayouts";

export {
  assignSubscriptionPlan,
  setSubscriptionActive,
  runMonthlyBilling,
} from "./modules/subscriptions/subscriptions";

export { onReviewWrite } from "./modules/reviews/onReviewWrite";

export { updateCategory, deleteCategory, moderateReview } from "./modules/admin/admin";

export { razorpayWebhook } from "./modules/webhooks/razorpayWebhook";

// Reading data (product lists, order history, notifications, vendor
// dashboards) needs no callable at all — the frontend queries Firestore
// directly with the Firebase client SDK, scoped by firestore.rules and
// backed by firestore.indexes.json. Only the writes that need server-side
// trust (price lookups, stock locking, role grants, uniqueness checks,
// signed webhooks) go through a callable/HTTPS function above.
