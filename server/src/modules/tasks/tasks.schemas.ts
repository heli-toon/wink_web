import { z } from "zod";

export const listTasksQuerySchema = z.object({
  q: z.string().trim().optional(),
  category: z.string().trim().optional(),
  type: z.enum(["physical", "digital"]).optional(),
  status: z
    .enum([
      "draft",
      "open",
      "awaiting_payment",
      "in_progress",
      "submitted_for_review",
      "completed",
      "disputed",
      "cancelled",
      "expired",
    ])
    .default("open"),
  priority: z.enum(["low", "normal", "urgent", "emergency"]).optional(),
  currency: z.enum(["GHS", "USD"]).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0.5).max(200).default(25),
  tag: z.string().trim().optional(),
  sort: z.enum(["newest", "price_high", "price_low", "urgent"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(5).max(140),
  description: z.string().trim().min(20).max(5000),
  category: z.string().trim().min(1),
  type: z.enum(["physical", "digital"]),
  budgetType: z.enum(["fixed", "hourly", "negotiable"]).default("fixed"),
  price: z.coerce.number().min(1).max(1_000_000),
  currency: z.enum(["GHS", "USD"]).default("GHS"),
  priority: z.enum(["low", "normal", "urgent", "emergency"]).default("normal"),
  locationLat: z.coerce.number().min(-90).max(90).nullable().optional(),
  locationLng: z.coerce.number().min(-180).max(180).nullable().optional(),
  locationLabel: z.string().trim().max(160).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
  countryCode: z.string().trim().length(2).toUpperCase().nullable().optional(),
  radiusKm: z.coerce.number().min(0.5).max(100).nullable().optional(),
  deadline: z.string().datetime().nullable().optional(),
  scheduledStartAt: z.string().datetime().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).default([]),
  attachments: z
    .array(
      z.object({
        fileUrl: z.string().min(1),
        fileName: z.string().min(1),
        mimeType: z.string().min(1),
        sizeBytes: z.coerce.number().int().positive(),
        kind: z.enum(["brief", "site_photo", "progress_photo", "deliverable"]).default("brief"),
        caption: z.string().max(200).optional(),
      }),
    )
    .max(10)
    .default([]),
  milestones: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(120),
        description: z.string().trim().max(1000).optional(),
        amount: z.coerce.number().positive(),
        dueAt: z.string().datetime().optional(),
      }),
    )
    .max(10)
    .default([]),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(5).max(140).optional(),
  description: z.string().trim().min(20).max(5000).optional(),
  price: z.coerce.number().min(1).max(1_000_000).optional(),
  priority: z.enum(["low", "normal", "urgent", "emergency"]).optional(),
  locationLabel: z.string().trim().max(160).nullable().optional(),
  radiusKm: z.coerce.number().min(0.5).max(100).nullable().optional(),
  deadline: z.string().datetime().nullable().optional(),
});

export const createProposalSchema = z.object({
  message: z.string().trim().max(2000).nullable().optional(),
  proposedPrice: z.coerce.number().positive().max(1_000_000).nullable().optional(),
  estimatedDurationHours: z.coerce.number().int().min(1).max(2000).nullable().optional(),
  availabilityNote: z.string().trim().max(300).nullable().optional(),
});

export const decideProposalSchema = z.object({
  decision: z.enum(["accept", "reject", "shortlist", "withdraw"]),
});

export const cancelTaskSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});
