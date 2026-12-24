// Cloud Functions entry point — replaces backend/src/index.ts + app.ts
// (the Express app/router wiring). Each export below is one deployable
// function; firebase deploy --only functions ships all of them.

import { setGlobalOptions } from "firebase-functions/v2";

// Co-locate every function with the Firestore database (asia-south1,
// Mumbai — chosen to match the app's Indian user base) and Hosting's
// frameworksBackend region in firebase.json. Without this, v2 functions
// default to us-central1, which would add real cross-region latency (and,
// for Firestore triggers specifically, is a hard requirement — a trigger
// in a different region silently never fires).
setGlobalOptions({ region: "asia-south1" });

export { onUserCreate } from "./auth/onUserCreate";

export { approveVendor } from "./modules/vendors/approve";
export { inviteVendorStaff, removeVendorStaff, listVendorStaff } from "./modules/vendors/staff";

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
export { expirePendingOrders } from "./modules/orders/expirePendingOrders";

export { generatePayouts, generatePayoutForVendor } from "./modules/payouts/generatePayouts";

export {
  assignSubscriptionPlan,
  setSubscriptionActive,
  runMonthlyBilling,
} from "./modules/subscriptions/subscriptions";

export { onReviewWrite } from "./modules/reviews/onReviewWrite";
export { createReview } from "./modules/reviews/reviews";

export { updateCategory, deleteCategory, moderateReview } from "./modules/admin/admin";

export { razorpayWebhook } from "./modules/webhooks/razorpayWebhook";

// Reading data (product lists, order history, notifications, vendor
// dashboards) needs no callable at all — the frontend queries Firestore
// directly with the Firebase client SDK, scoped by firestore.rules and
// backed by firestore.indexes.json. Only the writes that need server-side
// trust (price lookups, stock locking, role grants, uniqueness checks,
// signed webhooks) go through a callable/HTTPS function above.
