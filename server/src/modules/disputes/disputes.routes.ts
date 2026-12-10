import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db, withTransaction } from "../../db";
import {
  disputeMessages,
  disputes,
  escrowHolds,
  notifications,
  reports,
  tasks,
  taskStatusHistory,
} from "../../db/schema";
import { recordAudit } from "../../lib/audit";
import { ConflictError, ForbiddenError, NotFoundError, UnprocessableEntityError } from "../../lib/errors";
import { authenticate } from "../../middleware/authenticate";
import { getParam, validate } from "../../middleware/validate";

export const disputesRouter = Router();
export const reportsRouter = Router();

const openDisputeSchema = z.object({
  taskId: z.string().uuid(),
  reason: z.enum([
    "work_incomplete",
    "poor_quality",
    "no_show",
    "payment_issue",
    "scope_creep",
    "harassment",
    "other",
  ]),
  description: z.string().trim().min(15).max(4000),
  evidenceUrls: z.array(z.string().min(1)).max(10).default([]),
});

const disputeMessageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  evidenceUrls: z.array(z.string().min(1)).max(10).default([]),
});

const createReportSchema = z.object({
  targetType: z.enum(["task", "user", "message", "review"]),
  targetId: z.string().uuid(),
  reason: z.string().trim().min(3).max(200),
  details: z.string().trim().max(2000).optional(),
});

disputesRouter.get("/", authenticate, async (req, res) => {
  const userId = req.user!.id;
  const rows = await db
    .select()
    .from(disputes)
    .where(or(eq(disputes.openedBy, userId), eq(disputes.againstUserId, userId)))
    .orderBy(desc(disputes.createdAt));

  res.json({ success: true, data: rows });
});

disputesRouter.post("/", authenticate, validate({ body: openDisputeSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof openDisputeSchema>;
  const userId = req.user!.id;

  const created = await withTransaction(async (tx) => {
    const [task] = await tx.select().from(tasks).where(eq(tasks.id, input.taskId)).limit(1);
    if (!task) throw new NotFoundError("Task not found");

    const isParty = task.postedBy === userId || task.acceptedBy === userId;
    if (!isParty) throw new ForbiddenError("Only task participants can open a dispute");
    if (!["in_progress", "submitted_for_review"].includes(task.status)) {
      throw new UnprocessableEntityError("Disputes can only be opened on funded active tasks");
    }

    const [escrow] = await tx
      .select()
      .from(escrowHolds)
      .where(
        and(
          eq(escrowHolds.taskId, task.id),
          or(eq(escrowHolds.status, "funded"), eq(escrowHolds.status, "release_requested")),
        ),
      )
      .limit(1);

    if (!escrow) throw new ConflictError("No active escrow found to freeze for dispute");

    const againstUserId = task.postedBy === userId ? task.acceptedBy! : task.postedBy;

    const [dispute] = await tx
      .insert(disputes)
      .values({
        taskId: task.id,
        escrowId: escrow.id,
        openedBy: userId,
        againstUserId,
        reason: input.reason,
        description: input.description,
      })
      .returning();

    if (input.evidenceUrls.length > 0) {
      await tx.insert(disputeMessages).values({
        disputeId: dispute!.id,
        senderId: userId,
        body: input.description,
        evidenceUrls: input.evidenceUrls,
      });
    }

    await tx
      .update(escrowHolds)
      .set({ status: "frozen_dispute" })
      .where(eq(escrowHolds.id, escrow.id));

    await tx.update(tasks).set({ status: "disputed" }).where(eq(tasks.id, task.id));

    await tx.insert(taskStatusHistory).values({
      taskId: task.id,
      fromStatus: task.status,
      toStatus: "disputed",
      changedBy: userId,
      reason: `Dispute opened: ${input.reason}`,
    });

    await tx.insert(notifications).values({
      userId: againstUserId,
      type: "dispute.opened",
      title: "A dispute was opened",
      body: `A dispute was opened on "${task.title}". Escrow is frozen pending moderator review.`,
      link: `/tasks/${task.id}`,
    });

    await recordAudit(
      {
        actorId: userId,
        action: "dispute.open",
        entityType: "dispute",
        entityId: dispute!.id,
        afterState: { taskId: task.id, escrowId: escrow.id, reason: input.reason },
      },
      tx,
    );

    return dispute!;
  });

  res.status(201).json({ success: true, data: created });
});

disputesRouter.get(
  "/:id",
  authenticate,
  validate({ params: z.object({ id: z.string().uuid() }) }),
  async (req, res) => {
    const [dispute] = await db
      .select()
      .from(disputes)
      .where(eq(disputes.id, getParam(req)))
      .limit(1);
    if (!dispute) throw new NotFoundError("Dispute not found");

    const isMod = req.user!.roles.includes("admin") || req.user!.roles.includes("moderator");
    if (!isMod && dispute.openedBy !== req.user!.id && dispute.againstUserId !== req.user!.id) {
      throw new ForbiddenError();
    }

    const thread = await db
      .select()
      .from(disputeMessages)
      .where(
        isMod
          ? eq(disputeMessages.disputeId, dispute.id)
          : and(eq(disputeMessages.disputeId, dispute.id), eq(disputeMessages.isInternalNote, false)),
      )
      .orderBy(asc(disputeMessages.createdAt));

    res.json({ success: true, data: { ...dispute, messages: thread } });
  },
);

disputesRouter.post(
  "/:id/messages",
  authenticate,
  validate({ params: z.object({ id: z.string().uuid() }), body: disputeMessageSchema }),
  async (req, res) => {
    const [dispute] = await db
      .select()
      .from(disputes)
      .where(eq(disputes.id, getParam(req)))
      .limit(1);
    if (!dispute) throw new NotFoundError("Dispute not found");

    const isMod = req.user!.roles.includes("admin") || req.user!.roles.includes("moderator");
    if (!isMod && dispute.openedBy !== req.user!.id && dispute.againstUserId !== req.user!.id) {
      throw new ForbiddenError();
    }

    const [msg] = await db
      .insert(disputeMessages)
      .values({
        disputeId: dispute.id,
        senderId: req.user!.id,
        body: req.body.body,
        evidenceUrls: req.body.evidenceUrls,
      })
      .returning();

    res.status(201).json({ success: true, data: msg });
  },
);

reportsRouter.post("/", authenticate, validate({ body: createReportSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof createReportSchema>;
  const [report] = await db
    .insert(reports)
    .values({
      reporterId: req.user!.id,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      details: input.details ?? null,
    })
    .returning();

  if (input.targetType === "task") {
    void db
      .update(tasks)
      .set({ reportCount: sql`${tasks.reportCount} + 1` })
      .where(eq(tasks.id, input.targetId));
  }

  res.status(201).json({ success: true, data: report });
});
