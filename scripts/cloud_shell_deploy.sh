#!/usr/bin/env bash
# One-shot deploy script, meant to be run inside Google Cloud Shell
# (already authenticated as the project owner) against the
# multiverse-ecommerce Firebase project. Run from inside the cloned
# repo root:
#
#   bash scripts/cloud_shell_deploy.sh
#
set -euo pipefail

echo "== Checking firebase-tools =="
if ! command -v firebase >/dev/null 2>&1; then
  npm install -g firebase-tools
fi
firebase --version

echo "== Writing web/.env.local (public client config, safe to embed) =="
cat > web/.env.local <<'EOF'
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSyAU8ewi67HBWvZUV8h4AeTwI9bDPjdckBw
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=multiverse-ecommerce.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=multiverse-ecommerce
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=multiverse-ecommerce.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=458086806724
NEXT_PUBLIC_FIREBASE_APP_ID=1:458086806724:web:6781d862895799e87c0591
EOF

echo "== Installing + building functions =="
(cd functions && npm install && npm run build)

echo "== Installing + building web =="
(cd web && npm install && npm run build)

echo "== Selecting Firebase project =="
firebase use multiverse-ecommerce

echo "== Deploying (hosting, firestore rules/indexes, storage rules, and all functions except checkout/razorpayWebhook, which need Razorpay secrets that aren't set yet) =="
firebase deploy --non-interactive --only "hosting,firestore,storage,functions:onUserCreate,functions:approveVendor,functions:createProduct,functions:updateProduct,functions:deleteProduct,functions:createVariant,functions:updateVariant,functions:createCategory,functions:addCartItem,functions:updateCartItem,functions:removeCartItem,functions:updateSubOrderStatus,functions:createShipment,functions:generatePayouts,functions:generatePayoutForVendor,functions:assignSubscriptionPlan,functions:setSubscriptionActive,functions:runMonthlyBilling,functions:onReviewWrite,functions:updateCategory,functions:deleteCategory,functions:moderateReview,functions:expirePendingOrders,functions:createReview"

echo "== DONE =="
