import { describe, it, expect, vi } from "vitest";
import { z } from "zod";
import { validateBody } from "../src/lib/validate";

function mockRes() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

describe("validateBody middleware", () => {
  const schema = z.object({ name: z.string().min(1) });

  it("calls next() and replaces req.body with the parsed value on success", () => {
    const req: any = { body: { name: "Priya", extra: "dropped" } };
    const res = mockRes();
    const next = vi.fn();

    validateBody(schema)(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
    expect(req.body).toEqual({ name: "Priya" }); // unknown keys stripped
  });

  it("responds 400 and does not call next() on invalid input", () => {
    const req: any = { body: { name: "" } };
    const res = mockRes();
    const next = vi.fn();

    validateBody(schema)(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    const payload = res.json.mock.calls[0][0];
    expect(payload.error).toBe("validation_error");
    expect(payload.message).toContain("name");
  });
});
