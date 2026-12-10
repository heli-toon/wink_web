import { and, desc, eq, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db, withTransaction } from "../../db";
import {
  announcements,
  auditLogs,
  blogPosts,
  disputes,
  errorLogs,
  escrowHolds,
  kycVerifications,
  moderationActions,
  notifications,
  platformSettings,
  profiles,
  reports,
  tasks,
  taskStatusHistory,
  transactions,
  userRoles,
  users,
  waitlistEntries,
  wallets,
} from "../../db/schema";
import { recordAudit } from "../../lib/audit";
import { NotFoundError, UnprocessableEntityError } from "../../lib/errors";
import { authenticate } from "../../middleware/authenticate";
import { requireRole } from "../../middleware/authorize";
import { getParam, validate } from "../../middleware/validate";

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole("admin", "moderator"));

const uuidParam = z.object({ id: z.string().uuid() });

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

adminRouter.get("/overview", async (_req, res) => {
  const [userCount, taskCount, openDisputes, unresolvedErrors, pendingKyc] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(users),
    db.select({ count: sql<number>`count(*)::int` }).from(tasks),
    db.select({ count: sql<number>`count(*)::int` }).from(disputes).where(eq(disputes.status, "open")),
    db.select({ count: sql<number>`count(*)::int` }).from(errorLogs).where(eq(errorLogs.resolved, false)),
    db.select({ count: sql<number>`count(*)::int` }).from(kycVerifications).where(eq(kycVerifications.status, "pending")),
  ]);

  res.json({
    success: true,
    data: {
      users: userCount[0]?.count ?? 0,
      tasks: taskCount[0]?.count ?? 0,
      openDisputes: openDisputes[0]?.count ?? 0,
      unresolvedErrors: unresolvedErrors[0]?.count ?? 0,
      pendingKyc: pendingKyc[0]?.count ?? 0,
    },
  });
});

adminRouter.get("/users", async (_req, res) => {
  const rows = await db
    .select({
      id: profiles.userId,
      email: users.email,
      status: users.status,
      display_name: profiles.displayName,
      username: profiles.username,
      average_rating: profiles.averageRating,
      review_count: profiles.reviewCount,
      is_verified: profiles.isVerified,
      verification_tier: profiles.verificationTier,
      created_at: profiles.createdAt,
    })
    .from(profiles)
    .innerJoin(users, eq(profiles.userId, users.id))
    .orderBy(desc(profiles.createdAt))
    .limit(100);

  res.json({ success: true, data: rows });
});

adminRouter.patch(
  "/users/:id/roles",
  requireRole("admin"),
  validate({
    params: uuidParam,
    body: z.object({ role: z.enum(["admin", "moderator", "support", "user"]), grant: z.boolean() }),
  }),
  async (req, res) => {
    const { role, grant } = req.body as { role: "admin" | "moderator" | "support" | "user"; grant: boolean };
    const userId = getParam(req);
    if (grant) {
      await db
        .insert(userRoles)
        .values({ userId, role, grantedBy: req.user!.id })
        .onConflictDoNothing();
    } else {
      await db
        .delete(userRoles)
        .where(and(eq(userRoles.userId, userId), eq(userRoles.role, role)));
    }
    await recordAudit({
      actorId: req.user!.id,
      actorRole: "admin",
      action: grant ? "user.role.grant" : "user.role.revoke",
      entityType: "user",
      entityId: userId,
      afterState: { role, grant },
    });
    res.json({ success: true, data: { updated: true } });
  },
);

adminRouter.post(
  "/users/:id/moderate",
  validate({
    params: uuidParam,
    body: z.object({
      action: z.enum(["warning", "task_removed", "temp_suspend", "permanent_ban", "unban"]),
      reason: z.string().trim().min(3).max(500),
      expiresAt: z.string().datetime().optional(),
    }),
  }),
  async (req, res) => {
    const { action, reason, expiresAt } = req.body;
    const targetUserId = getParam(req);
    await withTransaction(async (tx) => {
      await tx.insert(moderationActions).values({
        targetUserId,
        moderatorId: req.user!.id,
        action,
        reason,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      });

      if (action === "temp_suspend") {
        await tx.update(users).set({ status: "suspended" }).where(eq(users.id, targetUserId));
      } else if (action === "permanent_ban") {
        await tx.update(users).set({ status: "banned" }).where(eq(users.id, targetUserId));
      } else if (action === "unban") {
        await tx.update(users).set({ status: "active" }).where(eq(users.id, targetUserId));
      }
    });

    res.json({ success: true, data: { applied: action } });
  },
);

adminRouter.get("/tasks", async (_req, res) => {
  const rows = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      price: tasks.price,
      currency: tasks.currency,
      created_at: tasks.createdAt,
      posted_by: tasks.postedBy,
      report_count: tasks.reportCount,
    })
    .from(tasks)
    .orderBy(desc(tasks.createdAt))
    .limit(100);
  res.json({ success: true, data: rows });
});

// KYC Review Queue
adminRouter.get("/kyc", async (_req, res) => {
  const rows = await db
    .select()
    .from(kycVerifications)
    .orderBy(desc(kycVerifications.submittedAt))
    .limit(100);
  res.json({ success: true, data: rows });
});

adminRouter.patch(
  "/kyc/:id",
  validate({
    params: uuidParam,
    body: z.object({ status: z.enum(["approved", "rejected"]), rejectionReason: z.string().optional() }),
  }),
  async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const [kyc] = await tx
        .update(kycVerifications)
        .set({
          status: req.body.status,
          rejectionReason: req.body.rejectionReason ?? null,
          reviewedBy: req.user!.id,
          reviewedAt: new Date(),
        })
        .where(eq(kycVerifications.id, getParam(req)))
        .returning();

      if (!kyc) throw new NotFoundError("KYC submission not found");

      if (req.body.status === "approved") {
        await tx
          .update(profiles)
          .set({ isVerified: true, verificationTier: "id_verified" })
          .where(eq(profiles.userId, kyc.userId));
      }

      return kyc;
    });

    res.json({ success: true, data: updated });
  },
);

// Disputes Queue & Resolution (Release, Refund, or Split %)
adminRouter.get("/disputes", async (_req, res) => {
  const rows = await db.select().from(disputes).orderBy(desc(disputes.createdAt)).limit(100);
  res.json({ success: true, data: rows });
});

adminRouter.post(
  "/disputes/:id/resolve",
  validate({
    params: uuidParam,
    body: z.object({
      resolution: z.enum(["release", "refund", "split"]),
      splitWorkerPercent: z.coerce.number().min(1).max(99).optional(),
      notes: z.string().trim().min(5).max(2000),
    }),
  }),
  async (req, res) => {
    const { resolution, splitWorkerPercent, notes } = req.body as {
      resolution: "release" | "refund" | "split";
      splitWorkerPercent?: number;
      notes: string;
    };

    if (resolution === "split" && splitWorkerPercent === undefined) {
      throw new UnprocessableEntityError("splitWorkerPercent is required for split resolution");
    }

    const result = await withTransaction(async (tx) => {
      const [dispute] = await tx
        .select()
        .from(disputes)
        .where(eq(disputes.id, getParam(req)))
        .limit(1);
      if (!dispute) throw new NotFoundError("Dispute not found");
      if (dispute.status.startsWith("resolved_") || dispute.status === "closed") {
        throw new UnprocessableEntityError("Dispute already resolved");
      }

      const [escrow] = await tx
        .select()
        .from(escrowHolds)
        .where(eq(escrowHolds.id, dispute.escrowId))
        .limit(1);
      if (!escrow) throw new NotFoundError("Escrow not found");

      const gross = Number(escrow.grossAmount);
      const feeRate = Number(escrow.platformFeeRate);
      const workerPct = resolution === "release" ? 100 : resolution === "refund" ? 0 : splitWorkerPercent!;

      const workerGrossShare = Math.round(gross * (workerPct / 100) * 100) / 100;
      const workerFee = Math.round(workerGrossShare * feeRate * 100) / 100;
      const workerNet = Math.round((workerGrossShare - workerFee) * 100) / 100;
      const posterRefund = Math.round((gross - workerGrossShare) * 100) / 100;

      if (workerNet > 0) {
        await tx
          .insert(wallets)
          .values({
            userId: escrow.payeeId,
            currency: escrow.currency,
            availableBalance: workerNet.toFixed(2),
            totalEarned: workerNet.toFixed(2),
          })
          .onConflictDoUpdate({
            target: [wallets.userId, wallets.currency],
            set: {
              availableBalance: sql`${wallets.availableBalance} + ${workerNet.toFixed(2)}`,
              totalEarned: sql`${wallets.totalEarned} + ${workerNet.toFixed(2)}`,
            },
          });

        await tx.insert(transactions).values({
          escrowId: escrow.id,
          taskId: escrow.taskId,
          payerId: escrow.payerId,
          payeeId: escrow.payeeId,
          kind: "escrow_release",
          direction: "credit",
          amount: workerNet.toFixed(2),
          feeAmount: workerFee.toFixed(2),
          currency: escrow.currency,
          idempotencyKey: `dispute-release:${dispute.id}`,
          status: "success",
        });
      }

      if (posterRefund > 0) {
        await tx
          .insert(wallets)
          .values({
            userId: escrow.payerId,
            currency: escrow.currency,
            availableBalance: posterRefund.toFixed(2),
          })
          .onConflictDoUpdate({
            target: [wallets.userId, wallets.currency],
            set: {
              availableBalance: sql`${wallets.availableBalance} + ${posterRefund.toFixed(2)}`,
            },
          });

        await tx.insert(transactions).values({
          escrowId: escrow.id,
          taskId: escrow.taskId,
          payerId: escrow.payerId,
          kind: "escrow_refund",
          direction: "credit",
          amount: posterRefund.toFixed(2),
          currency: escrow.currency,
          idempotencyKey: `dispute-refund:${dispute.id}`,
          status: "success",
        });
      }

      await tx
        .update(wallets)
        .set({
          escrowHeldBalance: sql`GREATEST(0, ${wallets.escrowHeldBalance} - ${escrow.grossAmount})`,
        })
        .where(and(eq(wallets.userId, escrow.payerId), eq(wallets.currency, escrow.currency)));

      const nextEscrowStatus =
        resolution === "release" ? "released" : resolution === "refund" ? "refunded" : "partially_refunded";
      const nextDisputeStatus =
        resolution === "release"
          ? "resolved_release"
          : resolution === "refund"
            ? "resolved_refund"
            : "resolved_split";
      const nextTaskStatus = resolution === "refund" ? "cancelled" : "completed";

      await tx
        .update(escrowHolds)
        .set({ status: nextEscrowStatus, releasedAt: new Date() })
        .where(eq(escrowHolds.id, escrow.id));

      const [updatedDispute] = await tx
        .update(disputes)
        .set({
          status: nextDisputeStatus,
          splitWorkerPercent: String(workerPct),
          resolutionNotes: notes,
          assignedModeratorId: req.user!.id,
          resolvedAt: new Date(),
        })
        .where(eq(disputes.id, dispute.id))
        .returning();

      await tx.update(tasks).set({ status: nextTaskStatus }).where(eq(tasks.id, escrow.taskId));
      await tx.insert(taskStatusHistory).values({
        taskId: escrow.taskId,
        fromStatus: "disputed",
        toStatus: nextTaskStatus,
        changedBy: req.user!.id,
        reason: `Dispute resolved (${resolution}): ${notes}`,
      });

      await tx.insert(notifications).values([
        {
          userId: escrow.payerId,
          type: "dispute.resolved",
          title: "Dispute resolved",
          body: notes,
          link: `/tasks/${escrow.taskId}`,
        },
        {
          userId: escrow.payeeId,
          type: "dispute.resolved",
          title: "Dispute resolved",
          body: notes,
          link: `/tasks/${escrow.taskId}`,
        },
      ]);

      return updatedDispute!;
    });

    res.json({ success: true, data: result });
  },
);

// Reports
adminRouter.get("/reports", async (_req, res) => {
  const rows = await db.select().from(reports).orderBy(desc(reports.createdAt)).limit(100);
  res.json({ success: true, data: rows });
});

adminRouter.patch(
  "/reports/:id",
  validate({
    params: uuidParam,
    body: z.object({ status: z.enum(["reviewing", "action_taken", "dismissed"]), actionTaken: z.string().optional() }),
  }),
  async (req, res) => {
    const [updated] = await db
      .update(reports)
      .set({
        status: req.body.status,
        actionTaken: req.body.actionTaken ?? null,
        reviewedBy: req.user!.id,
        resolvedAt: new Date(),
      })
      .where(eq(reports.id, getParam(req)))
      .returning();
    if (!updated) throw new NotFoundError("Report not found");
    res.json({ success: true, data: updated });
  },
);

// Blog CMS
const blogUpsertSchema = z.object({
  title: z.string().trim().min(2).max(200),
  slug: z.string().trim().optional(),
  excerpt: z.string().trim().max(500).nullable().optional(),
  content: z.string().trim().min(10),
  coverUrl: z.string().trim().nullable().optional(),
  published: z.boolean().default(false),
});

adminRouter.get("/blog", async (_req, res) => {
  const rows = await db.select().from(blogPosts).orderBy(desc(blogPosts.createdAt));
  res.json({
    success: true,
    data: rows.map((p) => ({
      ...p,
      cover_url: p.coverUrl,
      published: p.status === "published",
      published_at: p.publishedAt,
    })),
  });
});

adminRouter.post("/blog", validate({ body: blogUpsertSchema }), async (req, res) => {
  const body = req.body as z.infer<typeof blogUpsertSchema>;
  const slug = body.slug && body.slug.length > 0 ? slugify(body.slug) : slugify(body.title);
  const [created] = await db
    .insert(blogPosts)
    .values({
      title: body.title,
      slug,
      excerpt: body.excerpt ?? null,
      content: body.content,
      coverUrl: body.coverUrl ?? null,
      authorId: req.user!.id,
      status: body.published ? "published" : "draft",
      publishedAt: body.published ? new Date() : null,
    })
    .returning();
  res.status(201).json({ success: true, data: created });
});

adminRouter.patch(
  "/blog/:id",
  validate({ params: uuidParam, body: blogUpsertSchema.partial() }),
  async (req, res) => {
    const body = req.body as Partial<z.infer<typeof blogUpsertSchema>>;
    const updates: Record<string, unknown> = {};
    if (body.title !== undefined) updates.title = body.title;
    if (body.slug !== undefined) updates.slug = slugify(body.slug);
    if (body.excerpt !== undefined) updates.excerpt = body.excerpt;
    if (body.content !== undefined) updates.content = body.content;
    if (body.coverUrl !== undefined) updates.coverUrl = body.coverUrl;
    if (body.published !== undefined) {
      updates.status = body.published ? "published" : "draft";
      updates.publishedAt = body.published ? new Date() : null;
    }

    const [updated] = await db
      .update(blogPosts)
      .set(updates)
      .where(eq(blogPosts.id, getParam(req)))
      .returning();
    if (!updated) throw new NotFoundError("Post not found");
    res.json({ success: true, data: updated });
  },
);

adminRouter.delete("/blog/:id", validate({ params: uuidParam }), async (req, res) => {
  const deleted = await db
    .delete(blogPosts)
    .where(eq(blogPosts.id, getParam(req)))
    .returning({ id: blogPosts.id });
  if (deleted.length === 0) throw new NotFoundError("Post not found");
  res.json({ success: true, data: { deleted: true } });
});

// Announcements & Waitlist
adminRouter.post(
  "/announcements",
  validate({
    body: z.object({
      title: z.string().min(2).max(150),
      message: z.string().min(5).max(1000),
      priority: z.enum(["info", "warning", "urgent"]).default("info"),
      imageUrl: z.string().optional(),
      targetAudience: z.enum(["all", "workers", "posters"]).default("all"),
      endsAt: z.string().datetime().optional(),
    }),
  }),
  async (req, res) => {
    const [created] = await db
      .insert(announcements)
      .values({
        ...req.body,
        endsAt: req.body.endsAt ? new Date(req.body.endsAt) : null,
        createdBy: req.user!.id,
      })
      .returning();
    res.status(201).json({ success: true, data: created });
  },
);

adminRouter.get("/waitlist", async (_req, res) => {
  const rows = await db.select().from(waitlistEntries).orderBy(desc(waitlistEntries.createdAt)).limit(200);
  res.json({ success: true, data: rows });
});

// Settings, Audit Logs & Heavy Error Logs Viewer
adminRouter.get("/settings", async (_req, res) => {
  const rows = await db.select().from(platformSettings);
  res.json({ success: true, data: rows });
});

adminRouter.put(
  "/settings/:key",
  requireRole("admin"),
  validate({ body: z.object({ value: z.unknown() }) }),
  async (req, res) => {
    const [updated] = await db
      .insert(platformSettings)
      .values({ key: getParam(req, "key"), value: req.body.value, updatedBy: req.user!.id })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: req.body.value, updatedBy: req.user!.id, updatedAt: new Date() },
      })
      .returning();
    res.json({ success: true, data: updated });
  },
);

adminRouter.get("/audit-logs", async (_req, res) => {
  const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);
  res.json({ success: true, data: rows });
});

adminRouter.get("/error-logs", async (req, res) => {
  const onlyUnresolved = req.query.unresolved === "true";
  const rows = await db
    .select()
    .from(errorLogs)
    .where(onlyUnresolved ? eq(errorLogs.resolved, false) : undefined)
    .orderBy(desc(errorLogs.createdAt))
    .limit(100);
  res.json({ success: true, data: rows });
});

adminRouter.patch("/error-logs/:id/resolve", validate({ params: uuidParam }), async (req, res) => {
  const [updated] = await db
    .update(errorLogs)
    .set({ resolved: true, resolvedBy: req.user!.id, resolvedAt: new Date() })
    .where(eq(errorLogs.id, getParam(req)))
    .returning();
  if (!updated) throw new NotFoundError("Error log not found");
  res.json({ success: true, data: updated });
});
