import {
  boolean,
  index,
  inet,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { errorLevelEnum, errorSourceEnum } from "./enums";

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    actorRole: text("actor_role"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    beforeState: jsonb("before_state").$type<Record<string, unknown> | null>(),
    afterState: jsonb("after_state").$type<Record<string, unknown> | null>(),
    ipAddress: inet("ip_address"),
    userAgent: text("user_agent"),
    requestId: text("request_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_logs_entity_idx").on(t.entityType, t.entityId),
    index("audit_logs_actor_idx").on(t.actorId, t.createdAt),
  ],
);

export const errorLogs = pgTable(
  "error_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestId: text("request_id"),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    level: errorLevelEnum("level").notNull().default("error"),
    source: errorSourceEnum("source").notNull().default("http"),
    errorCode: text("error_code"),
    message: text("message").notNull(),
    stackTrace: text("stack_trace"),
    httpMethod: text("http_method"),
    httpPath: text("http_path"),
    httpStatus: integer("http_status"),
    requestMeta: jsonb("request_meta").$type<Record<string, unknown>>().notNull().default({}),
    resolved: boolean("resolved").notNull().default(false),
    resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("error_logs_resolved_created_idx").on(t.resolved, t.createdAt),
    index("error_logs_source_idx").on(t.source, t.createdAt),
  ],
);
