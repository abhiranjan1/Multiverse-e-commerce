import { createSafeRouter } from "../../lib/safeRouter";
import { prisma } from "../../lib/prisma";
import { hashPassword, verifyPassword } from "../../lib/password";
import { signToken } from "../../lib/jwt";
import { validateBody } from "../../lib/validate";
import { signupSchema, loginSchema } from "../../lib/schemas";

const router = createSafeRouter();

// NOTE: signupSchema deliberately does NOT accept `role`. Letting a signup
// request choose its own role (as an earlier version of this endpoint did)
// is a privilege-escalation bug — anyone could POST {"role":"admin"} and
// get full admin access. Every account starts as "customer"; becoming a
// vendor_owner happens only when an admin approves a vendor registration
// (see vendors.routes.ts), and admin accounts are created out-of-band
// (seed script / direct DB access), never through this endpoint.

router.post("/signup", validateBody(signupSchema), async (req, res) => {
  const { name, email, password, phone } = req.body;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json({ error: "email_taken", message: "An account with that email already exists" });
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: { name, email, phone, passwordHash, role: "customer" },
  });

  const token = signToken({ sub: user.id, role: user.role as any });
  const { passwordHash: _omit, ...safeUser } = user;
  res.status(201).json({ user: safeUser, token });
});

router.post("/login", validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    // Same error for "no such user" and "wrong password" so logins can't be used to enumerate accounts.
    return res.status(401).json({ error: "invalid_credentials", message: "Invalid email or password" });
  }

  const token = signToken({ sub: user.id, role: user.role as any });
  const { passwordHash: _omit, ...safeUser } = user;
  res.json({ user: safeUser, token });
});

export default router;
