# Multi-Vendor E-Commerce Platform

A production-oriented implementation of the requirements in **"Multi-Vendor E-Commerce SaaS
Platform — E2E Requirements"**, covering:

- `backend/` — Node.js + TypeScript + Express API on **PostgreSQL via Prisma**, with **real JWT
  auth** (bcrypt-hashed passwords), multi-vendor cart & checkout (DB-transactional), per-vendor
  sub-orders, subscription plans + admin activate/deactivate, and a **Razorpay** payment-gateway
  integration (order creation + signature verification).
- `web/` — Next.js + React customer storefront (with reviews, ratings, product photos), vendor
  panel (products, photo upload, order queue, shipments, payouts), admin panel (dashboard,
  subscriptions, payout generation), and a real login page.
- `mobile/` — React Native + Expo app (Android **and** iOS from one codebase) — login, browse,
  product photos & reviews, cart, checkout, order history with tracking, and an in-app
  notification center, against the same API.
- `shared/types.ts` — TypeScript types shared by all three apps so they always agree on the API shape.

## Quickstart

```bash
# 1) Backend
cd backend
cp .env.example .env        # fill in DATABASE_URL, JWT_SECRET, Razorpay keys
npm install                  # also runs `prisma generate` via postinstall
npx prisma migrate dev --name init
npm run seed                 # creates plans, categories, an admin user, a demo vendor + product
npm run dev                  # http://localhost:4000

# 2) Web app (new terminal)
cd web
cp .env.example .env
npm install
npm run dev                  # http://localhost:3000 — sign in at /login

# 3) Mobile app (new terminal, Expo Go app or a simulator)
cd mobile
npm install
npm start                    # press "a" for Android, "i" for iOS
```

Seeded logins after `npm run seed`:
- **Admin:** `admin@example.com` / `ChangeMe123!`
- **Vendor owner:** `priya@freshmart.example` / `ChangeMe123!`

**Change both passwords (and `JWT_SECRET`) before this goes anywhere near production.**

## What's real vs. what's still a stand-in

| Area | Status |
| --- | --- |
| Data storage | **PostgreSQL via Prisma** (`backend/prisma/schema.prisma`) — no more in-memory store. Run migrations + seed as above. |
| Auth | **Real**: bcrypt password hashing, JWT issued on login/signup, `Authorization: Bearer <token>` on every client. |
| Cart → checkout → orders | **Real**, and transactional: stock is re-checked and decremented inside one DB transaction per checkout, so a race between two checkouts can't oversell stock. |
| Subscriptions & admin activate/deactivate | **Real**, backed by Prisma; this is the exact control originally asked for. |
| Payment gateway | **Real integration surface** (`backend/src/lib/payments.ts`, Razorpay): checkout creates a gateway order for online payments, `/orders/:id/payment/verify` checks the signature. Needs real `RAZORPAY_KEY_ID`/`SECRET` in `.env` to actually process a payment — without them it throws a clear error rather than silently faking success. |
| Reviews & ratings | **Real**: verified-purchase-only (`backend/src/modules/reviews`), one review per customer per product, `Product.ratingAvg`/`ratingCount` recomputed on every create/delete. Live on the web product page and the mobile product screen. |
| Notifications | **Real** in-app feed (`Notification` model, `backend/src/modules/notifications`), fired on order placed, payment confirmed, status change, subscription activate/deactivate, payout processed. Email/push (`backend/src/lib/notifications.ts`) are stubbed — they log and skip unless `SENDGRID_API_KEY`/`FCM_SERVER_KEY` are set. Web: `/notifications`. Mobile: Notifications screen. |
| Vendor payouts ledger | **Real**: admin generates a payout per vendor/date-range (`backend/src/modules/payouts`), aggregating delivered+paid sub-orders not yet paid out and applying the vendor's plan commission %. Web: `/admin/payouts` (generate) and `/vendor/payouts` (history). |
| Shipping / courier | **Integration surface, not a live courier** (`backend/src/lib/courier.ts`): without `COURIER_API_KEY` it issues a placeholder `DEV-` tracking number so the rest of the flow (status, notifications, customer tracking) works end-to-end; set the key and swap in real courier calls before going live. Web: vendor **Order Queue** (`/vendor/orders`) creates shipments and updates status; customers see tracking numbers in their order history (web `/orders`, mobile Orders screen). |
| Product images | **Real**: `POST /products/:id/images` (multer, 5MB limit, jpeg/png/webp only) persists a `ProductImage` row. Storage is local disk by default (doesn't survive a redeploy or scale past one instance) or **Firebase Storage** when `FIREBASE_STORAGE_BUCKET` + `GOOGLE_APPLICATION_CREDENTIALS` are set in `.env` — same code either way, see `backend/src/lib/upload.ts`. |

## Is this ready to go live?

**No, not as-is.** All the modules in the requirements doc are now implemented, but "feature-complete" and "safe to put in front of real customers and real money" are different bars. A security/correctness pass on this round turned up and fixed several real bugs — worth knowing about even though they're now fixed, because they show the kind of thing still worth auditing for:

- **Signup let the client choose its own role.** `POST /auth/signup` used to accept `role` from the request body — anyone could `POST {"role":"admin"}` and get an admin account. Fixed: every signup is now forced to `"customer"`; the only way to become `vendor_owner` is admin approval of a vendor registration (and admin accounts are created out-of-band, e.g. the seed script).
- **Vendor-scoped endpoints didn't check that the caller owned that vendor** (IDOR): any `vendor_owner` could create products under another vendor's id, ship another vendor's orders, read another vendor's payout ledger, or change another vendor's subscription plan, just by changing the id in the request. Fixed with a shared `assertVendorOwner` check (`backend/src/lib/authz.ts`) on every vendor-scoped write/read that matters.
- **Approving a vendor never actually granted the `vendor_owner` role** — the owning user stayed `"customer"` forever, so every role-gated vendor route would have silently rejected them. Fixed as part of `POST /vendors/:id/approve`.
- **Async route handlers could hang a request forever.** Express 4 doesn't forward a rejected promise from an `async (req, res) => {...}` handler to the error middleware — most routes had no try/catch, so an unexpected Prisma error left the client waiting with no response, ever. Fixed with `createSafeRouter()` (`backend/src/lib/safeRouter.ts`), a drop-in `Router()` replacement used by every route module now.
- **No server-to-server payment confirmation.** Order payment status relied entirely on the client calling `/orders/:id/payment/verify` after checkout — a client that goes offline, closes the tab, or is simply dishonest could leave an order "pending" forever (or never gets confirmed) even though Razorpay captured the money. Added `POST /api/webhooks/razorpay` (`backend/src/modules/webhooks`) as the authoritative source of truth, matched back to the order via a new `Order.gatewayOrderId` column. The client-driven `/payment/verify` call is still there as a fast UX confirmation, not the ledger of record.
- **No rate limiting, no security headers, no CORS allowlist, wide-open input validation.** Added `helmet`, `express-rate-limit` (a tight limit specifically on `/api/auth/*` against brute force/credential stuffing), a `CORS_ORIGIN` env var for a real allowlist in production, and `zod` request validation on the highest-risk endpoints (signup, login, checkout, product creation, payout generation).
- **No audit trail.** Added an `AuditLog` model + `backend/src/lib/auditLog.ts`, written to on vendor approve/reject/suspend, subscription activate/deactivate, payout generation, and review moderation — `GET /api/admin/audit-log` (admin-only) reads it back.

### What's still genuinely missing — can't be fixed by writing more code in this sandbox

This environment has no network access to actually run `npm install`, no database to run migrations against, and no way to deploy anything — so none of this has been executed, only written and reasoned through carefully. Before this goes live, you (or whoever you bring in) still needs to:

1. **Actually run it.** `npm install`, `prisma migrate dev`, and a full manual run-through of every flow — nothing here has been compiled or executed.
2. **Add automated tests.** There are zero unit/integration tests. For a production launch, at minimum: checkout's stock-decrement transaction, the ownership checks just added, and the webhook idempotency logic.
3. **Vendor-staff is a dead end.** The `vendor_staff` role exists in the schema but there's no table linking a staff user to the vendor they work for, so `assertVendorOwner` can never pass for one — only the single `ownerUserId` or an admin can act on a vendor today. Add a `VendorStaff` join table if multi-user vendor accounts matter to you.
4. **Swap every remaining "integration surface" for the real thing**: a real courier API (`lib/courier.ts` currently issues placeholder tracking numbers) and real email/SMS (SendGrid/Twilio keys). Product-photo storage already supports Firebase Storage (see above) — just set the env vars.
5. **Operational basics that are infrastructure, not code**: a managed Postgres instance with automated backups and a tested restore process; a secrets manager instead of a `.env` file; structured logging + an error tracker (Sentry or similar) + uptime/metrics monitoring; a background job queue (BullMQ or similar) instead of fire-and-forget notification calls, so a failed email/push actually retries instead of silently vanishing; a CI pipeline that actually runs tests and blocks a bad deploy (`.github/workflows/ci.yml` exists but confirm it's doing real checks); load testing against expected traffic; and a basic incident/on-call process.
6. **Legal/compliance, not engineering**: GST-compliant invoices, a published refund/cancellation/returns policy, a privacy policy and ToS, and a decision on data retention — none of which code can decide for you.
7. **An external security review.** Everything above was found and fixed by one pass of reasoning through the code, not by a penetration test. Before real money and real customer data touch this, get someone whose job is specifically breaking things to try.

## Running with Docker (backend + web + Postgres + Redis)

```bash
cp backend/.env.example backend/.env   # fill in real secrets
cp web/.env.example web/.env
docker compose up --build
```

Then run migrations + seed once inside the backend container (or against the exposed `:5432`
from your host): `npx prisma migrate deploy && npm run seed`.

## CI

`.github/workflows/ci.yml` installs and builds all three packages (backend, web, mobile) on
every push/PR to `main`.

## Suggested next steps

1. Run migrations + seed, confirm all three apps boot locally, and run `npm test` in `backend/`; watch the first CI run.
2. Set real Razorpay keys and the webhook secret, and test the online-payment flow (including the webhook) end to end.
3. If you want product photos off local disk, set `FIREBASE_STORAGE_BUCKET` + `GOOGLE_APPLICATION_CREDENTIALS`.
4. Work through the "Is this ready to go live?" checklist above — real courier/email/SMS providers, managed DB + backups, monitoring, and the legal/compliance items.
5. Add branch protection + required CI checks on `main`.

See the full requirements document for the complete module-by-module specification this was built from.
