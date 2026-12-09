import jwt from "jsonwebtoken";

// Declared locally (not imported from ../../../shared/types) so this file
// never pulls a source file outside the backend's tsconfig rootDir into the
// TypeScript build (see TS6059).
export type UserRole = "customer" | "vendor_owner" | "vendor_staff" | "admin";

const JWT_SECRET = process.env.JWT_SECRET ?? "dev-only-insecure-secret-change-me";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN ?? "7d";

export interface JwtPayload {
  sub: string; // user id
  role: UserRole;
}

export function signToken(payload: JwtPayload): string {
  if (process.env.NODE_ENV === "production" && JWT_SECRET === "dev-only-insecure-secret-change-me") {
    throw new Error("JWT_SECRET must be set to a real secret in production");
  }
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN } as jwt.SignOptions);
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as JwtPayload;
  } catch {
    return null;
  }
}
