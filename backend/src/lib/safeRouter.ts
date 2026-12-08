import { Router, RequestHandler } from "express";

const METHODS = ["get", "post", "put", "patch", "delete"] as const;

/**
 * Express 4 does not forward a rejected promise from an async route handler
 * to the error middleware — it's silently swallowed as an unhandled
 * rejection and the client's request just hangs forever. Every route module
 * in this app uses `async (req, res) => { ... }` handlers without manual
 * try/catch, so without this wrapper a single unexpected Prisma error (a
 * bad id, a constraint violation, a dropped connection) would hang that
 * request indefinitely instead of returning a clean error response.
 *
 * `createSafeRouter()` is a drop-in replacement for `express.Router()` that
 * wraps every handler passed to .get/.post/.put/.patch/.delete so a
 * thrown/rejected error always reaches `next(err)` and the centralized
 * error handler in app.ts.
 */
export function createSafeRouter() {
  const router = Router();
  for (const method of METHODS) {
    const original = (router as any)[method].bind(router);
    (router as any)[method] = (path: string, ...handlers: RequestHandler[]) => {
      const wrapped = handlers.map(
        (handler) =>
          ((req, res, next) => {
            Promise.resolve(handler(req, res, next)).catch(next);
          }) as RequestHandler
      );
      return original(path, ...wrapped);
    };
  }
  return router;
}
