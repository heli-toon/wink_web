import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db, withTransaction } from "../../db";
import {
  conversations,
  messageAttachments,
  messageReads,
  messages,
  notifications,
  profiles,
  tasks,
} from "../../db/schema";
import { ForbiddenError, NotFoundError } from "../../lib/errors";
import { authenticate } from "../../middleware/authenticate";
import { getParam, validate } from "../../middleware/validate";
import { realtimeEmitter } from "../../realtime/emitter";

export const conversationsRouter = Router();

const uuidParam = z.object({ id: z.string().uuid() });

const createConversationSchema = z.object({
  taskId: z.string().uuid(),
  workerId: z.string().uuid(),
});

const sendMessageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  messageType: z.enum(["text", "image", "file", "price_offer"]).default("text"),
  replyToId: z.string().uuid().optional(),
  metadata: z.record(z.unknown()).default({}),
  attachments: z
    .array(
      z.object({
        fileUrl: z.string().min(1),
        fileName: z.string().min(1),
        mimeType: z.string().min(1),
        sizeBytes: z.coerce.number().int().positive(),
      }),
    )
    .max(5)
    .default([]),
});

async function assertParticipant(conversationId: string, userId: string) {
  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);
  if (!conv) throw new NotFoundError("Conversation not found");
  if (conv.posterId !== userId && conv.workerId !== userId) {
    throw new ForbiddenError("You are not a participant in this conversation");
  }
  return conv;
}

conversationsRouter.get("/", authenticate, async (req, res) => {
  const userId = req.user!.id;
  const rows = await db
    .select({
      id: conversations.id,
      taskId: conversations.taskId,
      posterId: conversations.posterId,
      workerId: conversations.workerId,
      status: conversations.status,
      lastMessageAt: conversations.lastMessageAt,
      lastMessagePreview: conversations.lastMessagePreview,
      posterUnreadCount: conversations.posterUnreadCount,
      workerUnreadCount: conversations.workerUnreadCount,
      taskTitle: tasks.title,
    })
    .from(conversations)
    .leftJoin(tasks, eq(conversations.taskId, tasks.id))
    .where(or(eq(conversations.posterId, userId), eq(conversations.workerId, userId)))
    .orderBy(desc(conversations.lastMessageAt));

  const otherIds = Array.from(
    new Set(rows.map((c) => (c.posterId === userId ? c.workerId : c.posterId))),
  );
  const profRows =
    otherIds.length > 0
      ? await db
          .select({
            id: profiles.userId,
            display_name: profiles.displayName,
            username: profiles.username,
            avatar_url: profiles.avatarUrl,
          })
          .from(profiles)
          .where(inArray(profiles.userId, otherIds))
      : [];

  const profMap = new Map(profRows.map((p) => [p.id, p]));

  const data = rows.map((c) => {
    const otherId = c.posterId === userId ? c.workerId : c.posterId;
    return {
      id: c.id,
      task_id: c.taskId,
      poster_id: c.posterId,
      worker_id: c.workerId,
      status: c.status,
      last_message_at: c.lastMessageAt,
      last_message_preview: c.lastMessagePreview,
      unread_count: c.posterId === userId ? c.posterUnreadCount : c.workerUnreadCount,
      task: c.taskTitle ? { title: c.taskTitle } : null,
      other: profMap.get(otherId) ?? null,
    };
  });

  res.json({ success: true, data });
});

conversationsRouter.post(
  "/",
  authenticate,
  validate({ body: createConversationSchema }),
  async (req, res) => {
    const { taskId, workerId } = req.body as z.infer<typeof createConversationSchema>;
    const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
    if (!task) throw new NotFoundError("Task not found");
    if (task.postedBy !== req.user!.id && workerId !== req.user!.id) {
      throw new ForbiddenError();
    }

    const [existing] = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.taskId, taskId),
          eq(conversations.posterId, task.postedBy),
          eq(conversations.workerId, workerId),
        ),
      )
      .limit(1);

    if (existing) {
      res.json({ success: true, data: existing });
      return;
    }

    const [created] = await db
      .insert(conversations)
      .values({
        taskId,
        posterId: task.postedBy,
        workerId,
      })
      .returning();

    res.status(201).json({ success: true, data: created });
  },
);

conversationsRouter.get(
  "/:id/messages",
  authenticate,
  validate({ params: uuidParam }),
  async (req, res) => {
    await assertParticipant(getParam(req), req.user!.id);
    const rows = await db
      .select()
      .from(messages)
      .where(and(eq(messages.conversationId, getParam(req)), isNull(messages.deletedAt)))
      .orderBy(asc(messages.createdAt));

    const msgIds = rows.map((m) => m.id);
    const atts =
      msgIds.length > 0
        ? await db.select().from(messageAttachments).where(inArray(messageAttachments.messageId, msgIds))
        : [];
    const attByMsg = new Map<string, typeof atts>();
    for (const a of atts) {
      const list = attByMsg.get(a.messageId) ?? [];
      list.push(a);
      attByMsg.set(a.messageId, list);
    }

    res.json({
      success: true,
      data: rows.map((m) => ({
        ...m,
        conversation_id: m.conversationId,
        sender_id: m.senderId,
        created_at: m.createdAt,
        attachments: attByMsg.get(m.id) ?? [],
      })),
    });
  },
);

conversationsRouter.post(
  "/:id/messages",
  authenticate,
  validate({ params: uuidParam, body: sendMessageSchema }),
  async (req, res) => {
    const conv = await assertParticipant(getParam(req), req.user!.id);
    const body = req.body as z.infer<typeof sendMessageSchema>;
    const recipientId = conv.posterId === req.user!.id ? conv.workerId : conv.posterId;
    const isPosterSender = conv.posterId === req.user!.id;

    const created = await withTransaction(async (tx) => {
      const [msg] = await tx
        .insert(messages)
        .values({
          conversationId: conv.id,
          senderId: req.user!.id,
          messageType: body.messageType,
          body: body.body,
          replyToId: body.replyToId ?? null,
          metadata: body.metadata,
        })
        .returning();

      if (body.attachments.length > 0) {
        await tx.insert(messageAttachments).values(
          body.attachments.map((a) => ({
            messageId: msg!.id,
            fileUrl: a.fileUrl,
            fileName: a.fileName,
            mimeType: a.mimeType,
            sizeBytes: a.sizeBytes,
          })),
        );
      }

      await tx
        .update(conversations)
        .set({
          lastMessageAt: msg!.createdAt,
          lastMessagePreview: body.body.slice(0, 120),
          ...(isPosterSender
            ? { workerUnreadCount: sql`${conversations.workerUnreadCount} + 1` }
            : { posterUnreadCount: sql`${conversations.posterUnreadCount} + 1` }),
        })
        .where(eq(conversations.id, conv.id));

      await tx.insert(notifications).values({
        userId: recipientId,
        type: "message.new",
        title: "New message",
        body: body.body.slice(0, 100),
        link: `/messages/${conv.id}`,
        data: { conversationId: conv.id, messageId: msg!.id },
      });

      return msg!;
    });

    const payload = {
      ...created,
      conversation_id: created.conversationId,
      sender_id: created.senderId,
      created_at: created.createdAt,
    };

    realtimeEmitter.toConversation(conv.id, "message:new", payload);
    realtimeEmitter.toUser(recipientId, "notification:new", { type: "message.new", conversationId: conv.id });

    res.status(201).json({ success: true, data: payload });
  },
);

conversationsRouter.post(
  "/:id/read",
  authenticate,
  validate({ params: uuidParam }),
  async (req, res) => {
    const conv = await assertParticipant(getParam(req), req.user!.id);
    const isPoster = conv.posterId === req.user!.id;

    await withTransaction(async (tx) => {
      await tx
        .update(conversations)
        .set(isPoster ? { posterUnreadCount: 0 } : { workerUnreadCount: 0 })
        .where(eq(conversations.id, conv.id));

      await tx
        .insert(messageReads)
        .values({ conversationId: conv.id, userId: req.user!.id, lastReadAt: new Date() })
        .onConflictDoUpdate({
          target: [messageReads.conversationId, messageReads.userId],
          set: { lastReadAt: new Date() },
        });
    });

    realtimeEmitter.toConversation(conv.id, "message:read", {
      conversationId: conv.id,
      userId: req.user!.id,
    });

    res.json({ success: true, data: { read: true } });
  },
);
