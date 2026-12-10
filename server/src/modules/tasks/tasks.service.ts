import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { env } from "../../config/env";
import { db, withTransaction } from "../../db";
import {
  categories,
  conversations,
  escrowHolds,
  notifications,
  platformSettings,
  profiles,
  tags,
  taskAttachments,
  taskBookmarks,
  taskMilestones,
  taskRequests,
  tasks,
  taskStatusHistory,
  taskTags,
} from "../../db/schema";
import { scheduleEscrowAutoRelease } from "../../jobs/scheduler";
import { recordAudit } from "../../lib/audit";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnprocessableEntityError,
} from "../../lib/errors";
import { logger } from "../../lib/logger";
import { realtimeEmitter } from "../../realtime/emitter";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function slugifyTag(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function listCategories() {
  return db
    .select()
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.sortOrder));
}

export async function listTags() {
  return db.select().from(tags).orderBy(desc(tags.usageCount)).limit(100);
}

export async function listTasks(query: {
  q?: string;
  category?: string;
  type?: "physical" | "digital";
  status: string;
  priority?: "low" | "normal" | "urgent" | "emergency";
  currency?: "GHS" | "USD";
  minPrice?: number;
  maxPrice?: number;
  lat?: number;
  lng?: number;
  radiusKm: number;
  tag?: string;
  sort: "newest" | "price_high" | "price_low" | "urgent";
  page: number;
  limit: number;
}) {
  const filters = [isNull(tasks.deletedAt), eq(tasks.status, query.status as typeof tasks.status.enumValues[number])];

  if (query.type) filters.push(eq(tasks.type, query.type));
  if (query.priority) filters.push(eq(tasks.priority, query.priority));
  if (query.currency) filters.push(eq(tasks.currency, query.currency));
  if (query.minPrice !== undefined) filters.push(gte(tasks.price, String(query.minPrice)));
  if (query.maxPrice !== undefined) filters.push(lte(tasks.price, String(query.maxPrice)));

  if (query.category && query.category !== "all") {
    if (UUID_REGEX.test(query.category)) {
      filters.push(eq(tasks.categoryId, query.category));
    } else {
      const [cat] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.slug, query.category))
        .limit(1);
      if (!cat) return { items: [], total: 0, page: query.page, limit: query.limit };
      filters.push(eq(tasks.categoryId, cat.id));
    }
  }

  if (query.tag) {
    const [tagRow] = await db
      .select({ id: tags.id })
      .from(tags)
      .where(eq(tags.slug, slugifyTag(query.tag)))
      .limit(1);
    if (!tagRow) return { items: [], total: 0, page: query.page, limit: query.limit };
    const matchedTaskIds = await db
      .select({ taskId: taskTags.taskId })
      .from(taskTags)
      .where(eq(taskTags.tagId, tagRow.id));
    const ids = matchedTaskIds.map((r) => r.taskId);
    if (ids.length === 0) return { items: [], total: 0, page: query.page, limit: query.limit };
    filters.push(inArray(tasks.id, ids));
  }

  if (query.q) {
    const pattern = `%${query.q}%`;
    filters.push(or(ilike(tasks.title, pattern), ilike(tasks.description, pattern), ilike(tasks.locationLabel, pattern))!);
  }

  if (query.lat !== undefined && query.lng !== undefined) {
    const radiusMeters = query.radiusKm * 1000;
    filters.push(
      sql`${tasks.locationLat} IS NOT NULL AND ${tasks.locationLng} IS NOT NULL AND earth_distance(ll_to_earth(${tasks.locationLat}, ${tasks.locationLng}), ll_to_earth(${query.lat}, ${query.lng})) <= ${radiusMeters}`,
    );
  }

  const orderExpr =
    query.sort === "price_high"
      ? [desc(tasks.price), desc(tasks.createdAt)]
      : query.sort === "price_low"
        ? [asc(tasks.price), desc(tasks.createdAt)]
        : query.sort === "urgent"
          ? [desc(tasks.priority), desc(tasks.createdAt)]
          : [desc(tasks.createdAt)];

  const offset = (query.page - 1) * query.limit;

  const [countResult, rows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(tasks)
      .where(and(...filters)),
    db
      .select({
        id: tasks.id,
        title: tasks.title,
        description: tasks.description,
        price: tasks.price,
        currency: tasks.currency,
        type: tasks.type,
        budgetType: tasks.budgetType,
        priority: tasks.priority,
        status: tasks.status,
        locationLabel: tasks.locationLabel,
        city: tasks.city,
        radiusKm: tasks.radiusKm,
        deadline: tasks.deadline,
        requestCount: tasks.requestCount,
        createdAt: tasks.createdAt,
        postedBy: tasks.postedBy,
        categoryId: tasks.categoryId,
        categorySlug: categories.slug,
        categoryName: categories.name,
        posterName: profiles.displayName,
        posterUsername: profiles.username,
        posterAvatar: profiles.avatarUrl,
        posterRating: profiles.averageRating,
        posterVerified: profiles.isVerified,
      })
      .from(tasks)
      .innerJoin(categories, eq(tasks.categoryId, categories.id))
      .leftJoin(profiles, eq(tasks.postedBy, profiles.userId))
      .where(and(...filters))
      .orderBy(...orderExpr)
      .limit(query.limit)
      .offset(offset),
  ]);

  const items = rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    price: Number(r.price),
    currency: r.currency,
    type: r.type,
    budgetType: r.budgetType,
    priority: r.priority,
    status: r.status,
    category: r.categorySlug,
    categoryName: r.categoryName,
    location_label: r.locationLabel,
    city: r.city,
    radius_km: r.radiusKm ? Number(r.radiusKm) : null,
    deadline: r.deadline,
    requestCount: r.requestCount,
    created_at: r.createdAt,
    posted_by: r.postedBy,
    poster: {
      id: r.postedBy,
      display_name: r.posterName,
      username: r.posterUsername,
      avatar_url: r.posterAvatar,
      average_rating: r.posterRating ? Number(r.posterRating) : 0,
      is_verified: r.posterVerified ?? false,
    },
  }));

  return {
    items,
    total: countResult[0]?.count ?? 0,
    page: query.page,
    limit: query.limit,
  };
}

export async function getMyTasks(userId: string) {
  const selectFields = {
    id: tasks.id,
    title: tasks.title,
    description: tasks.description,
    price: tasks.price,
    currency: tasks.currency,
    type: tasks.type,
    priority: tasks.priority,
    status: tasks.status,
    locationLabel: tasks.locationLabel,
    createdAt: tasks.createdAt,
    postedBy: tasks.postedBy,
    acceptedBy: tasks.acceptedBy,
    categorySlug: categories.slug,
    posterName: profiles.displayName,
    posterAvatar: profiles.avatarUrl,
    posterRating: profiles.averageRating,
  };

  const [postedRows, workingRows, bookmarkedRows] = await Promise.all([
    db
      .select(selectFields)
      .from(tasks)
      .innerJoin(categories, eq(tasks.categoryId, categories.id))
      .leftJoin(profiles, eq(tasks.postedBy, profiles.userId))
      .where(and(eq(tasks.postedBy, userId), isNull(tasks.deletedAt)))
      .orderBy(desc(tasks.createdAt)),
    db
      .select(selectFields)
      .from(tasks)
      .innerJoin(categories, eq(tasks.categoryId, categories.id))
      .leftJoin(profiles, eq(tasks.postedBy, profiles.userId))
      .where(and(eq(tasks.acceptedBy, userId), isNull(tasks.deletedAt)))
      .orderBy(desc(tasks.createdAt)),
    db
      .select(selectFields)
      .from(taskBookmarks)
      .innerJoin(tasks, eq(taskBookmarks.taskId, tasks.id))
      .innerJoin(categories, eq(tasks.categoryId, categories.id))
      .leftJoin(profiles, eq(tasks.postedBy, profiles.userId))
      .where(and(eq(taskBookmarks.userId, userId), isNull(tasks.deletedAt)))
      .orderBy(desc(taskBookmarks.createdAt)),
  ]);

  const mapRow = (r: (typeof postedRows)[number]) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    price: Number(r.price),
    currency: r.currency,
    type: r.type,
    priority: r.priority,
    status: r.status,
    category: r.categorySlug,
    location_label: r.locationLabel,
    created_at: r.createdAt,
    posted_by: r.postedBy,
    accepted_by: r.acceptedBy,
    poster: {
      display_name: r.posterName,
      avatar_url: r.posterAvatar,
      average_rating: r.posterRating ? Number(r.posterRating) : 0,
    },
  });

  return {
    posted: postedRows.map(mapRow),
    working: workingRows.map(mapRow),
    bookmarked: bookmarkedRows.map(mapRow),
  };
}

export async function getTaskById(taskId: string, viewerId?: string, viewerRoles: string[] = []) {
  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, taskId), isNull(tasks.deletedAt)))
    .limit(1);

  if (!task) throw new NotFoundError("Task not found", "TASK_NOT_FOUND");

  const isPoster = viewerId === task.postedBy;
  const isWorker = viewerId === task.acceptedBy;
  const isMod = viewerRoles.includes("admin") || viewerRoles.includes("moderator");

  if (task.status !== "open" && !isPoster && !isWorker && !isMod) {
    // Allow viewing if viewer has submitted a request on this task
    if (viewerId) {
      const [hasReq] = await db
        .select({ id: taskRequests.id })
        .from(taskRequests)
        .where(and(eq(taskRequests.taskId, taskId), eq(taskRequests.requesterId, viewerId)))
        .limit(1);
      if (!hasReq) throw new ForbiddenError("You do not have access to this task");
    } else {
      throw new ForbiddenError("This task is no longer public");
    }
  }

  // Increment view count asynchronously
  void db
    .update(tasks)
    .set({ viewCount: sql`${tasks.viewCount} + 1` })
    .where(eq(tasks.id, taskId));

  const [categoryRow, posterRow, workerRow, attachments, milestones, tagRows, escrowRows] =
    await Promise.all([
      db.select().from(categories).where(eq(categories.id, task.categoryId)).limit(1),
      db.select().from(profiles).where(eq(profiles.userId, task.postedBy)).limit(1),
      task.acceptedBy
        ? db.select().from(profiles).where(eq(profiles.userId, task.acceptedBy)).limit(1)
        : Promise.resolve([]),
      db.select().from(taskAttachments).where(eq(taskAttachments.taskId, taskId)),
      db
        .select()
        .from(taskMilestones)
        .where(eq(taskMilestones.taskId, taskId))
        .orderBy(asc(taskMilestones.sortOrder)),
      db
        .select({ id: tags.id, name: tags.name, slug: tags.slug })
        .from(taskTags)
        .innerJoin(tags, eq(taskTags.tagId, tags.id))
        .where(eq(taskTags.taskId, taskId)),
      isPoster || isWorker || isMod
        ? db.select().from(escrowHolds).where(eq(escrowHolds.taskId, taskId)).orderBy(desc(escrowHolds.createdAt))
        : Promise.resolve([]),
    ]);

  let requests: Array<Record<string, unknown>> = [];
  if (isPoster || isMod) {
    const reqRows = await db
      .select({
        id: taskRequests.id,
        taskId: taskRequests.taskId,
        requesterId: taskRequests.requesterId,
        message: taskRequests.message,
        proposedPrice: taskRequests.proposedPrice,
        estimatedDurationHours: taskRequests.estimatedDurationHours,
        availabilityNote: taskRequests.availabilityNote,
        status: taskRequests.status,
        createdAt: taskRequests.createdAt,
        displayName: profiles.displayName,
        username: profiles.username,
        avatarUrl: profiles.avatarUrl,
        averageRating: profiles.averageRating,
        reviewCount: profiles.reviewCount,
        isVerified: profiles.isVerified,
      })
      .from(taskRequests)
      .leftJoin(profiles, eq(taskRequests.requesterId, profiles.userId))
      .where(eq(taskRequests.taskId, taskId))
      .orderBy(desc(taskRequests.createdAt));

    requests = reqRows.map((r) => ({
      id: r.id,
      task_id: r.taskId,
      requester_id: r.requesterId,
      message: r.message,
      proposed_price: r.proposedPrice ? Number(r.proposedPrice) : null,
      estimated_duration_hours: r.estimatedDurationHours,
      availability_note: r.availabilityNote,
      status: r.status,
      created_at: r.createdAt,
      profiles: {
        id: r.requesterId,
        display_name: r.displayName,
        username: r.username,
        avatar_url: r.avatarUrl,
        average_rating: r.averageRating ? Number(r.averageRating) : 0,
        review_count: r.reviewCount ?? 0,
        is_verified: r.isVerified ?? false,
      },
    }));
  } else if (viewerId) {
    const ownRows = await db
      .select()
      .from(taskRequests)
      .where(and(eq(taskRequests.taskId, taskId), eq(taskRequests.requesterId, viewerId)));
    requests = ownRows.map((r) => ({
      ...r,
      requester_id: r.requesterId,
      proposed_price: r.proposedPrice ? Number(r.proposedPrice) : null,
      created_at: r.createdAt,
    }));
  }

  return {
    ...task,
    price: Number(task.price),
    radius_km: task.radiusKm ? Number(task.radiusKm) : null,
    location_label: task.locationLabel,
    posted_by: task.postedBy,
    accepted_by: task.acceptedBy,
    created_at: task.createdAt,
    category: categoryRow[0]?.slug ?? task.categoryId,
    categoryDetails: categoryRow[0] ?? null,
    poster: posterRow[0]
      ? {
          id: posterRow[0].userId,
          display_name: posterRow[0].displayName,
          username: posterRow[0].username,
          avatar_url: posterRow[0].avatarUrl,
          average_rating: Number(posterRow[0].averageRating),
          review_count: posterRow[0].reviewCount,
          is_verified: posterRow[0].isVerified,
        }
      : null,
    worker: workerRow[0]
      ? {
          id: workerRow[0].userId,
          display_name: workerRow[0].displayName,
          username: workerRow[0].username,
          avatar_url: workerRow[0].avatarUrl,
          average_rating: Number(workerRow[0].averageRating),
          review_count: workerRow[0].reviewCount,
          is_verified: workerRow[0].isVerified,
        }
      : null,
    tags: tagRows,
    attachments,
    milestones,
    escrow: escrowRows[0] ?? null,
    requests,
  };
}

export async function createTask(
  userId: string,
  input: {
    title: string;
    description: string;
    category: string;
    type: "physical" | "digital";
    budgetType: "fixed" | "hourly" | "negotiable";
    price: number;
    currency: "GHS" | "USD";
    priority: "low" | "normal" | "urgent" | "emergency";
    locationLat?: number | null;
    locationLng?: number | null;
    locationLabel?: string | null;
    city?: string | null;
    countryCode?: string | null;
    radiusKm?: number | null;
    deadline?: string | null;
    scheduledStartAt?: string | null;
    tags: string[];
    attachments: Array<{
      fileUrl: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      kind: "brief" | "site_photo" | "progress_photo" | "deliverable";
      caption?: string;
    }>;
    milestones: Array<{
      title: string;
      description?: string;
      amount: number;
      dueAt?: string;
    }>;
  },
) {
  const catCondition = UUID_REGEX.test(input.category)
    ? eq(categories.id, input.category)
    : eq(categories.slug, input.category);

  const [category] = await db.select().from(categories).where(catCondition).limit(1);
  if (!category) throw new BadRequestError(`Unknown category: ${input.category}`, "INVALID_CATEGORY");

  const created = await withTransaction(async (tx) => {
    const [task] = await tx
      .insert(tasks)
      .values({
        postedBy: userId,
        categoryId: category.id,
        title: input.title,
        description: input.description,
        type: input.type,
        budgetType: input.budgetType,
        price: input.price.toFixed(2),
        currency: input.currency,
        priority: input.priority,
        locationLat: input.type === "physical" ? (input.locationLat ?? null) : null,
        locationLng: input.type === "physical" ? (input.locationLng ?? null) : null,
        locationLabel: input.type === "physical" ? (input.locationLabel ?? null) : null,
        city: input.type === "physical" ? (input.city ?? null) : null,
        countryCode: input.type === "physical" ? (input.countryCode ?? null) : null,
        radiusKm: input.type === "physical" && input.radiusKm ? String(input.radiusKm) : null,
        deadline: input.deadline ? new Date(input.deadline) : null,
        scheduledStartAt: input.scheduledStartAt ? new Date(input.scheduledStartAt) : null,
      })
      .returning();

    const taskId = task!.id;

    // Upsert tags
    for (const rawTag of input.tags) {
      const slug = slugifyTag(rawTag);
      if (!slug) continue;
      await tx
        .insert(tags)
        .values({ name: rawTag, slug, usageCount: 1 })
        .onConflictDoUpdate({
          target: tags.slug,
          set: { usageCount: sql`${tags.usageCount} + 1` },
        });
      const [tagRow] = await tx.select({ id: tags.id }).from(tags).where(eq(tags.slug, slug)).limit(1);
      if (tagRow) {
        await tx.insert(taskTags).values({ taskId, tagId: tagRow.id }).onConflictDoNothing();
      }
    }

    if (input.attachments.length > 0) {
      await tx.insert(taskAttachments).values(
        input.attachments.map((a) => ({
          taskId,
          uploadedBy: userId,
          kind: a.kind,
          fileUrl: a.fileUrl,
          fileName: a.fileName,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
          caption: a.caption ?? null,
        })),
      );
    }

    if (input.milestones.length > 0) {
      await tx.insert(taskMilestones).values(
        input.milestones.map((m, idx) => ({
          taskId,
          title: m.title,
          description: m.description ?? null,
          amount: m.amount.toFixed(2),
          sortOrder: idx + 1,
          dueAt: m.dueAt ? new Date(m.dueAt) : null,
        })),
      );
    }

    await tx.insert(taskStatusHistory).values({
      taskId,
      fromStatus: null,
      toStatus: "open",
      changedBy: userId,
    });

    await tx
      .update(profiles)
      .set({ tasksPostedCount: sql`${profiles.tasksPostedCount} + 1` })
      .where(eq(profiles.userId, userId));

    await recordAudit(
      {
        actorId: userId,
        action: "task.create",
        entityType: "task",
        entityId: taskId,
        afterState: { title: task!.title, price: task!.price, currency: task!.currency },
      },
      tx,
    );

    return task!;
  });

  logger.info({ taskId: created.id, userId }, "Task created");
  return created;
}

export async function updateTask(
  taskId: string,
  userId: string,
  isAdmin: boolean,
  data: Record<string, unknown>,
) {
  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, taskId), isNull(tasks.deletedAt)))
    .limit(1);

  if (!task) throw new NotFoundError("Task not found");
  if (task.postedBy !== userId && !isAdmin) throw new ForbiddenError();
  if (task.status !== "open" && task.status !== "draft") {
    throw new UnprocessableEntityError("Only open or draft tasks can be edited");
  }

  if (data.price !== undefined) data.price = Number(data.price).toFixed(2);
  if (data.radiusKm !== undefined && data.radiusKm !== null) data.radiusKm = String(data.radiusKm);
  if (data.deadline !== undefined && data.deadline !== null) data.deadline = new Date(String(data.deadline));

  const [updated] = await db.update(tasks).set(data).where(eq(tasks.id, taskId)).returning();
  return updated!;
}

export async function deleteTask(taskId: string, userId: string, isAdmin: boolean) {
  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, taskId), isNull(tasks.deletedAt)))
    .limit(1);

  if (!task) throw new NotFoundError("Task not found");
  if (task.postedBy !== userId && !isAdmin) throw new ForbiddenError();
  if (["in_progress", "submitted_for_review", "disputed"].includes(task.status)) {
    throw new UnprocessableEntityError("Cannot delete a task with active funded escrow");
  }

  await db.update(tasks).set({ deletedAt: new Date(), status: "cancelled" }).where(eq(tasks.id, taskId));
}

export async function toggleBookmark(userId: string, taskId: string, save: boolean) {
  if (save) {
    await db.insert(taskBookmarks).values({ userId, taskId }).onConflictDoNothing();
  } else {
    await db
      .delete(taskBookmarks)
      .where(and(eq(taskBookmarks.userId, userId), eq(taskBookmarks.taskId, taskId)));
  }
  return { bookmarked: save };
}

export async function createProposal(
  taskId: string,
  requesterId: string,
  input: {
    message?: string | null;
    proposedPrice?: number | null;
    estimatedDurationHours?: number | null;
    availabilityNote?: string | null;
  },
) {
  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, taskId), isNull(tasks.deletedAt)))
    .limit(1);

  if (!task) throw new NotFoundError("Task not found");
  if (task.postedBy === requesterId) {
    throw new BadRequestError("You cannot submit a proposal on your own task", "SELF_PROPOSAL_FORBIDDEN");
  }
  if (task.status !== "open") {
    throw new UnprocessableEntityError("Proposals are only accepted for open tasks");
  }

  const [created] = await withTransaction(async (tx) => {
    const [reqRow] = await tx
      .insert(taskRequests)
      .values({
        taskId,
        requesterId,
        message: input.message ?? null,
        proposedPrice: input.proposedPrice != null ? input.proposedPrice.toFixed(2) : null,
        estimatedDurationHours: input.estimatedDurationHours ?? null,
        availabilityNote: input.availabilityNote ?? null,
      })
      .returning();

    await tx
      .update(tasks)
      .set({ requestCount: sql`${tasks.requestCount} + 1` })
      .where(eq(tasks.id, taskId));

    await tx.insert(notifications).values({
      userId: task.postedBy,
      type: "proposal.received",
      title: "New proposal received",
      body: `Someone submitted a proposal for "${task.title}"`,
      link: `/tasks/${taskId}`,
      data: { taskId, requestId: reqRow!.id },
    });

    return [reqRow!];
  });

  realtimeEmitter.toUser(task.postedBy, "notification:new", { type: "proposal.received", taskId });
  realtimeEmitter.toTask(taskId, "request:new", created);

  return created;
}

export async function decideProposal(
  requestId: string,
  actorId: string,
  decision: "accept" | "reject" | "shortlist" | "withdraw",
) {
  const result = await withTransaction(async (tx) => {
    const [reqRow] = await tx
      .select()
      .from(taskRequests)
      .where(eq(taskRequests.id, requestId))
      .limit(1);

    if (!reqRow) throw new NotFoundError("Proposal not found");

    // Lock the task row to prevent concurrent bid acceptance race conditions
    const lockedTaskRows = await tx.execute(
      sql`SELECT * FROM tasks WHERE id = ${reqRow.taskId} FOR UPDATE`,
    );
    const task = lockedTaskRows.rows[0] as
      | {
          id: string;
          posted_by: string;
          status: string;
          price: string;
          currency: "GHS" | "USD";
          title: string;
        }
      | undefined;

    if (!task) throw new NotFoundError("Task not found");

    if (decision === "withdraw") {
      if (reqRow.requesterId !== actorId) throw new ForbiddenError();
      if (!["pending", "shortlisted"].includes(reqRow.status)) {
        throw new UnprocessableEntityError("Cannot withdraw a proposal that has already been decided");
      }
      const [updated] = await tx
        .update(taskRequests)
        .set({ status: "withdrawn", withdrawnAt: new Date() })
        .where(eq(taskRequests.id, requestId))
        .returning();
      return { request: updated!, conversationId: null, escrowId: null, taskTitle: task.title };
    }

    if (task.posted_by !== actorId) {
      throw new ForbiddenError("Only the task poster can decide on proposals");
    }

    if (decision === "shortlist" || decision === "reject") {
      if (!["pending", "shortlisted"].includes(reqRow.status)) {
        throw new UnprocessableEntityError("Proposal has already been resolved");
      }
      const [updated] = await tx
        .update(taskRequests)
        .set(
          decision === "shortlist"
            ? { status: "shortlisted", shortlistedAt: new Date() }
            : { status: "rejected", rejectedAt: new Date() },
        )
        .where(eq(taskRequests.id, requestId))
        .returning();

      await tx.insert(notifications).values({
        userId: reqRow.requesterId,
        type: `proposal.${decision}ed`,
        title: decision === "shortlist" ? "Proposal shortlisted" : "Proposal declined",
        body: `Your proposal for "${task.title}" was ${decision === "shortlist" ? "shortlisted" : "declined"}.`,
        link: `/tasks/${task.id}`,
      });

      return { request: updated!, conversationId: null, escrowId: null, taskTitle: task.title };
    }

    // decision === "accept"
    if (task.status !== "open") {
      throw new ConflictError("Task is no longer open for acceptance", "TASK_NOT_OPEN");
    }
    if (!["pending", "shortlisted"].includes(reqRow.status)) {
      throw new UnprocessableEntityError("Only pending or shortlisted proposals can be accepted");
    }

    const [acceptedReq] = await tx
      .update(taskRequests)
      .set({ status: "accepted", acceptedAt: new Date() })
      .where(eq(taskRequests.id, requestId))
      .returning();

    // Reject other open proposals for this task
    await tx
      .update(taskRequests)
      .set({ status: "rejected", rejectedAt: new Date() })
      .where(
        and(
          eq(taskRequests.taskId, task.id),
          ne(taskRequests.id, requestId),
          inArray(taskRequests.status, ["pending", "shortlisted"]),
        ),
      );

    await tx
      .update(tasks)
      .set({
        status: "awaiting_payment",
        acceptedBy: reqRow.requesterId,
        acceptedRequestId: requestId,
      })
      .where(eq(tasks.id, task.id));

    await tx.insert(taskStatusHistory).values({
      taskId: task.id,
      fromStatus: task.status,
      toStatus: "awaiting_payment",
      changedBy: actorId,
      reason: "Proposal accepted; awaiting Paystack escrow funding",
    });

    // Create or reuse conversation between poster & worker
    const [existingConv] = await tx
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(
          eq(conversations.taskId, task.id),
          eq(conversations.posterId, task.posted_by),
          eq(conversations.workerId, reqRow.requesterId),
        ),
      )
      .limit(1);

    let conversationId = existingConv?.id;
    if (!conversationId) {
      const [conv] = await tx
        .insert(conversations)
        .values({
          taskId: task.id,
          posterId: task.posted_by,
          workerId: reqRow.requesterId,
          lastMessagePreview: "Proposal accepted — awaiting escrow funding",
        })
        .returning({ id: conversations.id });
      conversationId = conv!.id;
    }

    // Read fee rate from platform_settings or env
    const [feeSetting] = await tx
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, "platform_fee_rate"))
      .limit(1);
    const feeRate =
      typeof feeSetting?.value === "number" ? feeSetting.value : env.PLATFORM_FEE_RATE;

    const gross = reqRow.proposedPrice ? Number(reqRow.proposedPrice) : Number(task.price);
    const platformFee = Math.round(gross * feeRate * 100) / 100;
    const netWorker = Math.round((gross - platformFee) * 100) / 100;

    const [escrow] = await tx
      .insert(escrowHolds)
      .values({
        taskId: task.id,
        payerId: task.posted_by,
        payeeId: reqRow.requesterId,
        grossAmount: gross.toFixed(2),
        platformFeeRate: feeRate.toFixed(4),
        platformFeeAmount: platformFee.toFixed(2),
        netWorkerAmount: netWorker.toFixed(2),
        currency: task.currency,
        status: "awaiting_payment",
      })
      .returning();

    await tx.insert(notifications).values({
      userId: reqRow.requesterId,
      type: "proposal.accepted",
      title: "Proposal accepted!",
      body: `Your proposal for "${task.title}" was accepted. Awaiting poster's Paystack escrow deposit.`,
      link: `/tasks/${task.id}`,
      data: { taskId: task.id, escrowId: escrow!.id, conversationId },
    });

    await recordAudit(
      {
        actorId,
        action: "proposal.accept",
        entityType: "task",
        entityId: task.id,
        afterState: { acceptedBy: reqRow.requesterId, escrowId: escrow!.id, grossAmount: gross },
      },
      tx,
    );

    return { request: acceptedReq!, conversationId, escrowId: escrow!.id, taskTitle: task.title };
  });

  realtimeEmitter.toUser(result.request.requesterId, "request:decided", result);
  realtimeEmitter.toTask(result.request.taskId, "task:updated", {
    taskId: result.request.taskId,
    status: decision === "accept" ? "awaiting_payment" : undefined,
  });

  return result;
}

export async function submitWorkForReview(taskId: string, workerId: string) {
  const result = await withTransaction(async (tx) => {
    const [task] = await tx
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, taskId), isNull(tasks.deletedAt)))
      .limit(1);

    if (!task) throw new NotFoundError("Task not found");
    if (task.acceptedBy !== workerId) throw new ForbiddenError("Only the assigned worker can submit work");
    if (task.status !== "in_progress") {
      throw new UnprocessableEntityError("Task must be in_progress before submitting for review");
    }

    const [hoursSetting] = await tx
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, "escrow_auto_release_hours"))
      .limit(1);
    const autoReleaseHours =
      typeof hoursSetting?.value === "number" ? hoursSetting.value : env.ESCROW_AUTO_RELEASE_HOURS;
    const autoReleaseAt = new Date(Date.now() + autoReleaseHours * 3_600_000);

    const [updated] = await tx
      .update(tasks)
      .set({
        status: "submitted_for_review",
        submittedAt: new Date(),
        autoReleaseAt,
      })
      .where(eq(tasks.id, taskId))
      .returning();

    const [escrow] = await tx
      .update(escrowHolds)
      .set({ status: "release_requested", autoReleaseAt })
      .where(and(eq(escrowHolds.taskId, taskId), eq(escrowHolds.status, "funded")))
      .returning();

    await tx.insert(taskStatusHistory).values({
      taskId,
      fromStatus: "in_progress",
      toStatus: "submitted_for_review",
      changedBy: workerId,
      reason: `Worker submitted deliverables; auto-release in ${autoReleaseHours}h`,
    });

    await tx.insert(notifications).values({
      userId: task.postedBy,
      type: "task.submitted",
      title: "Work submitted for review",
      body: `"${task.title}" has been marked ready for your inspection. Escrow auto-releases in ${autoReleaseHours} hours unless disputed.`,
      link: `/tasks/${taskId}`,
    });

    return { task: updated!, escrow: escrow ?? null, autoReleaseAt };
  });

  if (result.escrow) {
    await scheduleEscrowAutoRelease(result.escrow.id, result.autoReleaseAt);
  }
  realtimeEmitter.toUser(result.task.postedBy, "notification:new", { type: "task.submitted", taskId });
  realtimeEmitter.toTask(taskId, "task:updated", { taskId, status: "submitted_for_review" });

  return result.task;
}

export async function cancelTask(taskId: string, userId: string, isAdmin: boolean, reason?: string) {
  return withTransaction(async (tx) => {
    const [task] = await tx
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, taskId), isNull(tasks.deletedAt)))
      .limit(1);

    if (!task) throw new NotFoundError("Task not found");
    if (task.postedBy !== userId && !isAdmin) throw new ForbiddenError();

    if (!["draft", "open", "awaiting_payment"].includes(task.status) && !isAdmin) {
      throw new UnprocessableEntityError(
        "Funded tasks cannot be cancelled directly; please open a dispute instead",
      );
    }

    const [updated] = await tx
      .update(tasks)
      .set({
        status: "cancelled",
        cancelledAt: new Date(),
        cancellationReason: reason ?? null,
      })
      .where(eq(tasks.id, taskId))
      .returning();

    await tx.insert(taskStatusHistory).values({
      taskId,
      fromStatus: task.status,
      toStatus: "cancelled",
      changedBy: userId,
      reason: reason ?? "Cancelled by poster",
    });

    return updated!;
  });
}
