import { and, desc, eq, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db, withTransaction } from "../../db";
import { notifications, profiles, reviews, tasks } from "../../db/schema";
import { ForbiddenError, NotFoundError, UnprocessableEntityError } from "../../lib/errors";
import { authenticate } from "../../middleware/authenticate";
import { getParam, validate } from "../../middleware/validate";

export const reviewsRouter = Router();

const createReviewSchema = z.object({
  taskId: z.string().uuid(),
  revieweeId: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  communicationRating: z.coerce.number().int().min(1).max(5).optional(),
  qualityRating: z.coerce.number().int().min(1).max(5).optional(),
  punctualityRating: z.coerce.number().int().min(1).max(5).optional(),
  comment: z.string().trim().max(2000).optional(),
});

const respondSchema = z.object({
  responseComment: z.string().trim().min(2).max(1500),
});

reviewsRouter.post("/", authenticate, validate({ body: createReviewSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof createReviewSchema>;
  const reviewerId = req.user!.id;

  const [task] = await db.select().from(tasks).where(eq(tasks.id, input.taskId)).limit(1);
  if (!task) throw new NotFoundError("Task not found");
  if (task.status !== "completed") {
    throw new UnprocessableEntityError("Reviews can only be submitted after task completion");
  }

  const eligible =
    (task.postedBy === reviewerId && task.acceptedBy === input.revieweeId) ||
    (task.acceptedBy === reviewerId && task.postedBy === input.revieweeId);
  if (!eligible) {
    throw new ForbiddenError("You can only review the counterparty of a completed task");
  }

  const created = await withTransaction(async (tx) => {
    const [review] = await tx
      .insert(reviews)
      .values({
        taskId: input.taskId,
        reviewerId,
        revieweeId: input.revieweeId,
        rating: input.rating,
        communicationRating: input.communicationRating ?? null,
        qualityRating: input.qualityRating ?? null,
        punctualityRating: input.punctualityRating ?? null,
        comment: input.comment ?? null,
      })
      .returning();

    const stats = await tx
      .select({
        avg: sql<string>`ROUND(AVG(${reviews.rating})::numeric, 2)`,
        cnt: sql<number>`COUNT(*)::int`,
      })
      .from(reviews)
      .where(eq(reviews.revieweeId, input.revieweeId));

    await tx
      .update(profiles)
      .set({
        averageRating: stats[0]?.avg ?? "0",
        reviewCount: stats[0]?.cnt ?? 0,
      })
      .where(eq(profiles.userId, input.revieweeId));

    await tx.insert(notifications).values({
      userId: input.revieweeId,
      type: "review.received",
      title: `New ${input.rating}-star review`,
      body: input.comment?.slice(0, 100) ?? "You received a new review on a completed task.",
      link: `/u/${input.revieweeId}`,
    });

    return review!;
  });

  res.status(201).json({ success: true, data: created });
});

reviewsRouter.get("/user/:userId", async (req, res) => {
  const rows = await db
    .select({
      id: reviews.id,
      taskId: reviews.taskId,
      rating: reviews.rating,
      communicationRating: reviews.communicationRating,
      qualityRating: reviews.qualityRating,
      punctualityRating: reviews.punctualityRating,
      comment: reviews.comment,
      responseComment: reviews.responseComment,
      respondedAt: reviews.respondedAt,
      createdAt: reviews.createdAt,
      reviewerId: reviews.reviewerId,
      reviewerName: profiles.displayName,
      reviewerAvatar: profiles.avatarUrl,
    })
    .from(reviews)
    .leftJoin(profiles, eq(reviews.reviewerId, profiles.userId))
    .where(and(eq(reviews.revieweeId, getParam(req, "userId")), eq(reviews.isPublic, true)))
    .orderBy(desc(reviews.createdAt))
    .limit(50);

  res.json({
    success: true,
    data: rows.map((r) => ({
      ...r,
      reviewer_id: r.reviewerId,
      created_at: r.createdAt,
      reviewer: { display_name: r.reviewerName, avatar_url: r.reviewerAvatar },
    })),
  });
});

reviewsRouter.post(
  "/:id/respond",
  authenticate,
  validate({ params: z.object({ id: z.string().uuid() }), body: respondSchema }),
  async (req, res) => {
    const [review] = await db.select().from(reviews).where(eq(reviews.id, getParam(req))).limit(1);
    if (!review) throw new NotFoundError("Review not found");
    if (review.revieweeId !== req.user!.id) {
      throw new ForbiddenError("Only the reviewed user can respond");
    }

    const [updated] = await db
      .update(reviews)
      .set({ responseComment: req.body.responseComment, respondedAt: new Date() })
      .where(eq(reviews.id, review.id))
      .returning();

    res.json({ success: true, data: updated });
  },
);
