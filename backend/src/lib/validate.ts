import { Request, Response, NextFunction } from "express";
import { ZodSchema } from "zod";

/**
 * Validates req.body against a zod schema before the handler runs, so bad
 * input is rejected with a clean 400 instead of reaching Prisma (where a
 * missing/malformed field usually surfaces as an opaque 500). Replaces
 * req.body with the parsed (and type-coerced/defaulted) value.
 */
export function validateBody(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        error: "validation_error",
        message: result.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "),
      });
    }
    req.body = result.data;
    next();
  };
}
