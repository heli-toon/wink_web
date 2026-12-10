import { and, desc, eq, gte, isNull, lte, or } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db } from "../../db";
import {
  announcements,
  deviceTokens,
  notificationPreferences,
  notifications,
} from "../../db/schema";
import { authenticate } from "../../middleware/authenticate";
import { getParam, validate } from "../../middleware/validate";

export const notificationsRouter = Router();
export const announcementsRouter = Router();

const preferencesSchema = z.object({
  emailTaskUpdates: z.boolean().optional(),
  emailMessages: z.boolean().optional(),
  emailPayments: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
});

const deviceTokenSchema = z.object({
  platform: z.enum(["ios", "android", "web"]),
  token: z.string().trim().min(10).max(512),
  deviceName: z.string().trim().max(120).optional(),
});

notificationsRouter.get("/", authenticate, async (req, res) => {
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, req.user!.id))
    .orderBy(desc(notifications.createdAt))
    .limit(50);

  res.json({ success: true, data: rows });
});

notificationsRouter.patch(
  "/:id/read",
  authenticate,
  validate({ params: z.object({ id: z.string().uuid() }) }),
  async (req, res) => {
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.id, getParam(req)), eq(notifications.userId, req.user!.id)));
    res.json({ success: true, data: { read: true } });
  },
);

notificationsRouter.post("/read-all", authenticate, async (req, res) => {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, req.user!.id), isNull(notifications.readAt)));
  res.json({ success: true, data: { readAll: true } });
});

notificationsRouter.get("/preferences", authenticate, async (req, res) => {
  const [prefs] = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, req.user!.id))
    .limit(1);
  res.json({ success: true, data: prefs ?? null });
});

notificationsRouter.patch(
  "/preferences",
  authenticate,
  validate({ body: preferencesSchema }),
  async (req, res) => {
    const [updated] = await db
      .insert(notificationPreferences)
      .values({ userId: req.user!.id, ...req.body })
      .onConflictDoUpdate({
        target: notificationPreferences.userId,
        set: { ...req.body, updatedAt: new Date() },
      })
      .returning();
    res.json({ success: true, data: updated });
  },
);

notificationsRouter.post(
  "/devices",
  authenticate,
  validate({ body: deviceTokenSchema }),
  async (req, res) => {
    const body = req.body as z.infer<typeof deviceTokenSchema>;
    const [tokenRow] = await db
      .insert(deviceTokens)
      .values({
        userId: req.user!.id,
        platform: body.platform,
        token: body.token,
        deviceName: body.deviceName ?? null,
        isActive: true,
        lastSeenAt: new Date(),
      })
      .onConflictDoUpdate({
        target: deviceTokens.token,
        set: {
          userId: req.user!.id,
          platform: body.platform,
          deviceName: body.deviceName ?? null,
          isActive: true,
          lastSeenAt: new Date(),
        },
      })
      .returning();

    res.status(201).json({ success: true, data: tokenRow });
  },
);

notificationsRouter.delete(
  "/devices",
  authenticate,
  validate({ body: z.object({ token: z.string().min(10) }) }),
  async (req, res) => {
    await db
      .update(deviceTokens)
      .set({ isActive: false })
      .where(and(eq(deviceTokens.userId, req.user!.id), eq(deviceTokens.token, req.body.token)));
    res.json({ success: true, data: { removed: true } });
  },
);

announcementsRouter.get("/active", async (_req, res) => {
  const now = new Date();
  const rows = await db
    .select()
    .from(announcements)
    .where(
      and(
        eq(announcements.isActive, true),
        lte(announcements.startsAt, now),
        or(isNull(announcements.endsAt), gte(announcements.endsAt, now)),
      ),
    )
    .orderBy(desc(announcements.createdAt))
    .limit(10);

  res.json({ success: true, data: rows });
});
