import { z } from "zod";

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  username: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9_]+$/)
    .optional(),
  headline: z.string().trim().max(120).nullable().optional(),
  bio: z.string().trim().max(2000).nullable().optional(),
  avatarUrl: z.string().trim().max(500).nullable().optional(),
  coverUrl: z.string().trim().max(500).nullable().optional(),
  accountMode: z.enum(["client", "worker", "both"]).optional(),
  preferredCurrency: z.enum(["GHS", "USD"]).optional(),
  locationLat: z.coerce.number().min(-90).max(90).nullable().optional(),
  locationLng: z.coerce.number().min(-180).max(180).nullable().optional(),
  locationLabel: z.string().trim().max(120).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
  countryCode: z.string().trim().length(2).toUpperCase().nullable().optional(),
  serviceRadiusKm: z.coerce.number().min(0.5).max(200).optional(),
  hourlyRate: z.coerce.number().min(1).max(100000).nullable().optional(),
  isAvailable: z.boolean().optional(),
});

export const setSkillsSchema = z.object({
  skills: z
    .array(
      z.object({
        skillId: z.string().uuid(),
        yearsExperience: z.coerce.number().int().min(0).max(60).default(0),
        isPrimary: z.boolean().default(false),
      }),
    )
    .max(25),
});

export const createPortfolioSchema = z.object({
  categoryId: z.string().uuid().optional(),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000).optional(),
  mediaUrls: z.array(z.string().trim().min(1)).max(8).default([]),
  externalUrl: z.string().trim().url().optional(),
});

export const submitKycSchema = z.object({
  documentType: z.enum(["ghana_card", "passport", "drivers_license", "trade_cert"]),
  documentNumber: z.string().trim().min(4).max(50),
  frontImageUrl: z.string().trim().min(1),
  backImageUrl: z.string().trim().optional(),
  selfieUrl: z.string().trim().min(1),
});

export const workerSearchQuerySchema = z.object({
  q: z.string().trim().optional(),
  skillId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(1).max(200).default(25),
  verifiedOnly: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
