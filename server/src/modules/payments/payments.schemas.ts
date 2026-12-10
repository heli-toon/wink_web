import { z } from "zod";

export const initializePaystackSchema = z.object({
  taskId: z.string().uuid(),
  milestoneId: z.string().uuid().optional(),
  email: z.string().email().optional(),
  callbackUrl: z.string().url().optional(),
});

export const createPayoutAccountSchema = z.object({
  accountType: z.enum(["bank", "mobile_money"]),
  bankCode: z.string().trim().min(2).max(20),
  bankName: z.string().trim().min(2).max(80),
  accountNumber: z.string().trim().min(6).max(20),
  accountName: z.string().trim().min(2).max(100),
  currency: z.enum(["GHS", "USD"]).default("GHS"),
  isDefault: z.boolean().default(true),
});

export const requestPayoutSchema = z.object({
  payoutAccountId: z.string().uuid(),
  amount: z.coerce.number().positive().max(500_000),
  currency: z.enum(["GHS", "USD"]).default("GHS"),
});
