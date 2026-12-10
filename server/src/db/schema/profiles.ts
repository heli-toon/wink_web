import {
  type AnyPgColumn,
  boolean,
  char,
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
  accountModeEnum,
  categoryDefaultTypeEnum,
  citext,
  currencyEnum,
  kycDocTypeEnum,
  kycStatusEnum,
  verificationTierEnum,
} from "./enums";

export const profiles = pgTable(
  "profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    username: citext("username").notNull(),
    displayName: text("display_name").notNull(),
    headline: text("headline"),
    avatarUrl: text("avatar_url"),
    coverUrl: text("cover_url"),
    bio: text("bio"),
    accountMode: accountModeEnum("account_mode").notNull().default("both"),
    preferredCurrency: currencyEnum("preferred_currency").notNull().default("GHS"),
    locationLat: doublePrecision("location_lat"),
    locationLng: doublePrecision("location_lng"),
    locationLabel: text("location_label"),
    city: text("city"),
    countryCode: char("country_code", { length: 2 }),
    serviceRadiusKm: numeric("service_radius_km", { precision: 6, scale: 2 }).default("10"),
    hourlyRate: numeric("hourly_rate", { precision: 12, scale: 2 }),
    isVerified: boolean("is_verified").notNull().default(false),
    verificationTier: verificationTierEnum("verification_tier").notNull().default("none"),
    averageRating: numeric("average_rating", { precision: 3, scale: 2 }).notNull().default("0"),
    reviewCount: integer("review_count").notNull().default(0),
    tasksCompletedCount: integer("tasks_completed_count").notNull().default(0),
    tasksPostedCount: integer("tasks_posted_count").notNull().default(0),
    completionRate: numeric("completion_rate", { precision: 5, scale: 2 }).notNull().default("100"),
    responseTimeMinutes: integer("response_time_minutes"),
    isAvailable: boolean("is_available").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("profiles_username_unique_idx").on(t.username),
    index("profiles_city_idx").on(t.city),
    index("profiles_available_rating_idx").on(t.isAvailable, t.averageRating),
  ],
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    icon: text("icon"),
    defaultType: categoryDefaultTypeEnum("default_type").notNull().default("both"),
    parentId: uuid("parent_id").references((): AnyPgColumn => categories.id, { onDelete: "set null" }),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("categories_slug_unique_idx").on(t.slug)],
);

export const skills = pgTable(
  "skills",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("skills_slug_unique_idx").on(t.slug),
    index("skills_category_idx").on(t.categoryId),
  ],
);

export const userSkills = pgTable(
  "user_skills",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    skillId: uuid("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
    yearsExperience: integer("years_experience").notNull().default(0),
    isPrimary: boolean("is_primary").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.skillId] })],
);

export const portfolioItems = pgTable(
  "portfolio_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description"),
    mediaUrls: jsonb("media_urls").$type<string[]>().notNull().default([]),
    externalUrl: text("external_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("portfolio_user_idx").on(t.userId)],
);

export const kycVerifications = pgTable(
  "kyc_verifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    documentType: kycDocTypeEnum("document_type").notNull(),
    documentNumberHash: text("document_number_hash").notNull(),
    documentLast4: text("document_last4").notNull(),
    frontImageUrl: text("front_image_url").notNull(),
    backImageUrl: text("back_image_url"),
    selfieUrl: text("selfie_url").notNull(),
    status: kycStatusEnum("status").notNull().default("pending"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    rejectionReason: text("rejection_reason"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [
    index("kyc_user_idx").on(t.userId),
    index("kyc_status_idx").on(t.status),
  ],
);

export const savedWorkers = pgTable(
  "saved_workers",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workerId: uuid("worker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.workerId] })],
);
