import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import {
  attachmentKindEnum,
  budgetTypeEnum,
  citext,
  currencyEnum,
  milestoneStatusEnum,
  requestStatusEnum,
  taskPriorityEnum,
  taskStatusEnum,
  taskTypeEnum,
} from "./enums";
import { categories } from "./profiles";

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    postedBy: uuid("posted_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    acceptedBy: uuid("accepted_by").references(() => users.id, { onDelete: "set null" }),
    acceptedRequestId: uuid("accepted_request_id"),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    type: taskTypeEnum("type").notNull(),
    budgetType: budgetTypeEnum("budget_type").notNull().default("fixed"),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    currency: currencyEnum("currency").notNull().default("GHS"),
    priority: taskPriorityEnum("priority").notNull().default("normal"),
    status: taskStatusEnum("status").notNull().default("open"),
    locationLat: doublePrecision("location_lat"),
    locationLng: doublePrecision("location_lng"),
    locationLabel: text("location_label"),
    city: text("city"),
    countryCode: char("country_code", { length: 2 }),
    radiusKm: numeric("radius_km", { precision: 6, scale: 2 }).default("10"),
    deadline: timestamp("deadline", { withTimezone: true }),
    scheduledStartAt: timestamp("scheduled_start_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    autoReleaseAt: timestamp("auto_release_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancellationReason: text("cancellation_reason"),
    viewCount: integer("view_count").notNull().default(0),
    requestCount: integer("request_count").notNull().default(0),
    reportCount: integer("report_count").notNull().default(0),
    isFeatured: boolean("is_featured").notNull().default(false),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("tasks_price_non_negative", sql`${t.price} >= 0`),
    index("tasks_status_created_idx").on(t.status, t.createdAt),
    index("tasks_category_idx").on(t.categoryId),
    index("tasks_type_idx").on(t.type),
    index("tasks_posted_by_idx").on(t.postedBy),
    index("tasks_accepted_by_idx").on(t.acceptedBy),
  ],
);

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: citext("name").notNull(),
    slug: text("slug").notNull(),
    usageCount: integer("usage_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("tags_name_unique_idx").on(t.name),
    uniqueIndex("tags_slug_unique_idx").on(t.slug),
  ],
);

export const taskTags = pgTable(
  "task_tags",
  {
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.tagId] })],
);

export const taskAttachments = pgTable(
  "task_attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: attachmentKindEnum("kind").notNull().default("brief"),
    fileUrl: text("file_url").notNull(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    caption: text("caption"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("task_attachments_task_idx").on(t.taskId)],
);

export const taskMilestones = pgTable(
  "task_milestones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    status: milestoneStatusEnum("status").notNull().default("pending"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    autoReleaseAt: timestamp("auto_release_at", { withTimezone: true }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("milestones_amount_positive", sql`${t.amount} > 0`),
    index("task_milestones_task_idx").on(t.taskId, t.sortOrder),
  ],
);

export const taskRequests = pgTable(
  "task_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    requesterId: uuid("requester_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    message: text("message"),
    proposedPrice: numeric("proposed_price", { precision: 12, scale: 2 }),
    estimatedDurationHours: integer("estimated_duration_hours"),
    availabilityNote: text("availability_note"),
    status: requestStatusEnum("status").notNull().default("pending"),
    shortlistedAt: timestamp("shortlisted_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    rejectedAt: timestamp("rejected_at", { withTimezone: true }),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("task_requests_task_requester_idx").on(t.taskId, t.requesterId),
    index("task_requests_task_idx").on(t.taskId),
    index("task_requests_requester_idx").on(t.requesterId),
  ],
);

export const taskBookmarks = pgTable(
  "task_bookmarks",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.taskId] })],
);

export const taskStatusHistory = pgTable(
  "task_status_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    changedBy: uuid("changed_by").references(() => users.id, { onDelete: "set null" }),
    reason: text("reason"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("task_status_history_task_idx").on(t.taskId, t.createdAt)],
);
