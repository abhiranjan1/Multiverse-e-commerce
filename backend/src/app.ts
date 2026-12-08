import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "path";
import { attachUser } from "./middleware/auth";
import { HttpError } from "./lib/authz";

import authRoutes from "./modules/auth/auth.routes";
import vendorRoutes from "./modules/vendors/vendors.routes";
import productRoutes from "./modules/products/products.routes";
import cartRoutes from "./modules/cart/cart.routes";
import orderRoutes from "./modules/orders/orders.routes";
import subscriptionRoutes from "./modules/subscriptions/subscriptions.routes";
import adminRoutes from "./modules/admin/admin.routes";
import reviewRoutes from "./modules/reviews/reviews.routes";
import notificationRoutes from "./modules/notifications/notifications.routes";
import payoutRoutes from "./modules/payouts/payouts.routes";
import shipmentRoutes from "./modules/shipments/shipments.routes";
import webhookRoutes from "./modules/webhooks/webhooks.routes";

// Blank/unset in dev reflects every origin (convenient for localhost); set
// a real comma-separated allowlist in production (see .env.example).
const corsOrigins = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",").map((o) => o.trim()) : true;

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

// Auth endpoints get a much tighter limit — this is the brute-force/
// credential-stuffing surface, not general API traffic.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "too_many_requests", message: "Too many attempts, please try again later" },
});

export function createApp() {
  const app = express();
  app.set("trust proxy", 1); // needed for rate-limit/IP checks to work correctly behind a reverse proxy (nginx/ALB/etc.)
  app.use(helmet());
  app.use(cors({ origin: corsOrigins }));
  app.use(globalLimiter);

  // Mounted BEFORE express.json(): this route needs the raw request body to
  // verify Razorpay's webhook signature — JSON-parsing it first would mean
  // verifying a re-serialized (and therefore different) body.
  app.use("/api/webhooks", express.raw({ type: "application/json" }), webhookRoutes);

  app.use(express.json());
  app.use(attachUser);

  // Serves vendor-uploaded product photos (Module 2.3).
  app.use("/uploads", express.static(path.join(__dirname, "..", "uploads")));

  app.get("/health", (_req, res) => res.json({ ok: true }));

  app.use("/api/auth", authLimiter, authRoutes);
  app.use("/api/vendors", vendorRoutes);
  app.use("/api/products", productRoutes);
  app.use("/api/cart", cartRoutes);
  app.use("/api/orders", orderRoutes);
  app.use("/api/subscriptions", subscriptionRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/reviews", reviewRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/payouts", payoutRoutes);
  app.use("/api/shipments", shipmentRoutes);

  app.use((req, res) => {
    res.status(404).json({ error: "not_found", message: `No route for ${req.method} ${req.path}` });
  });

  // Centralized error handler so an unexpected throw (incl. multer upload
  // errors and the HttpError thrown by assertVendorOwner) returns clean
  // JSON, not an HTML stack trace or a hung connection.
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (!(err instanceof HttpError)) console.error(err);
    const status = err?.status ?? 500;
    const message = status >= 500 && process.env.NODE_ENV === "production" ? "Something went wrong" : err?.message ?? "Something went wrong";
    const errorCode = status === 403 ? "forbidden" : status === 404 ? "not_found" : "internal_error";
    res.status(status).json({ error: errorCode, message });
  });

  return app;
}
