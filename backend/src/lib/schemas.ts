import { z } from "zod";

/**
 * Request-body schemas, centralized so they're unit-testable without
 * importing a whole route module (which pulls in Express + Prisma). Each
 * route file imports the schema(s) it needs from here.
 */

export const signupSchema = z.object({
  name: z.string().trim().min(1, "name is required").max(200),
  email: z.string().trim().toLowerCase().email("must be a valid email"),
  password: z.string().min(8, "must be at least 8 characters").max(200),
  phone: z.string().trim().max(32).optional(),
  // NOTE: `role` is deliberately NOT accepted here — see auth.routes.ts.
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("must be a valid email"),
  password: z.string().min(1, "password is required"),
});

export const checkoutSchema = z.object({
  shippingAddressId: z.string().min(1, "shippingAddressId is required"),
  paymentMethod: z.enum(["cod", "online"]),
});

export const variantSchema = z.object({
  sku: z.string().trim().min(1),
  attributes: z.record(z.string()).optional(),
  price: z.number().positive(),
  discountedPrice: z.number().positive().optional(),
  stockQty: z.number().int().min(0).optional(),
  warehouseId: z.string().optional(),
});

export const createProductSchema = z.object({
  vendorId: z.string().min(1),
  categoryId: z.string().min(1),
  title: z.string().trim().min(1).max(300),
  description: z.string().max(5000).optional(),
  variants: z.array(variantSchema).min(1, "at least one variant is required"),
});

export const generatePayoutSchema = z.object({
  periodStart: z.string().datetime({ offset: true }).or(z.string().date()),
  periodEnd: z.string().datetime({ offset: true }).or(z.string().date()),
});

export const registerVendorSchema = z.object({
  storeName: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1),
  // ownerUserId is intentionally NOT accepted from the body — see vendors.routes.ts.
});

export const inviteStaffSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});
