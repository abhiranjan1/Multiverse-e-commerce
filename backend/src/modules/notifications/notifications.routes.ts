import { createSafeRouter } from "../../lib/safeRouter";
import { prisma } from "../../lib/prisma";
import { requireAuth, AuthedRequest } from "../../middleware/auth";

const router = createSafeRouter();

/** Module 8.2: in-app notification center for the signed-in user. */
router.get("/", requireAuth, async (req: AuthedRequest, res) => {
  const { unreadOnly } = req.query;
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user!.id, ...(unreadOnly === "true" ? { read: false } : {}) },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  res.json(notifications);
});

router.post("/:id/read", requireAuth, async (req: AuthedRequest, res) => {
  const notification = await prisma.notification.findUnique({ where: { id: req.params.id } });
  if (!notification || notification.userId !== req.user!.id) {
    return res.status(404).json({ error: "not_found", message: "Notification not found" });
  }
  const updated = await prisma.notification.update({ where: { id: req.params.id }, data: { read: true } });
  res.json(updated);
});

router.post("/read-all", requireAuth, async (req: AuthedRequest, res) => {
  await prisma.notification.updateMany({ where: { userId: req.user!.id, read: false }, data: { read: true } });
  res.json({ ok: true });
});

export default router;
