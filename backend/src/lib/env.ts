/**
 * Fail fast at boot rather than fail confusingly on the first request.
 * Called once from index.ts before the server starts listening.
 */
export function assertRequiredEnv() {
  const problems: string[] = [];

  if (!process.env.DATABASE_URL) {
    problems.push("DATABASE_URL is not set (Prisma cannot connect to Postgres without it).");
  }

  if (process.env.NODE_ENV === "production") {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET === "dev-only-insecure-secret-change-me") {
      problems.push("JWT_SECRET must be set to a real secret in production.");
    }
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      problems.push("RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET are not set — payments will fail.");
    }
    if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
      problems.push(
        "RAZORPAY_WEBHOOK_SECRET is not set — the payment webhook can't verify Razorpay's signature, " +
          "so orders may never be confirmed as paid server-side."
      );
    }
    if (!process.env.CORS_ORIGIN) {
      problems.push("CORS_ORIGIN is not set — defaulting to reflecting every origin, which is unsafe in production.");
    }
  }

  if (problems.length > 0) {
    const message = `Startup check failed:\n  - ${problems.join("\n  - ")}`;
    if (process.env.NODE_ENV === "production") {
      throw new Error(message);
    }
    console.warn(`[env] ${message}`);
  }
}
