import { Request, Response, NextFunction } from "express";
import { ParamsDictionary } from "express-serve-static-core";
import { ParsedQs } from "qs";
import { verifyToken } from "../lib/jwt";
import { UserRole } from "../../../shared/types";

export interface AuthedRequest
  extends Request<ParamsDictionary, any, any, ParsedQs, Record<string, any>> {
  user?: { id: string; role: UserRole };
}

/** Reads `Authorization: Bearer <jwt>` and attaches the decoded user, if valid. Never rejects by itself. */
export function attachUser(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.header("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  if (token) {
    const payload = verifyToken(token);
    if (payload) req.user = { id: payload.sub, role: payload.role };
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: "unauthorized", message: "Login required" });
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "forbidden", message: "Insufficient permissions" });
    }
    next();
  };
}
