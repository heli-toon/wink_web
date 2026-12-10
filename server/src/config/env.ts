import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  API_PREFIX: z.string().default("/api/v1"),
  APP_URL: z.string().url().default("http://localhost:8080"),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:8080,http://localhost:5173")
    .transform((s) =>
      s
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean),
    ),

  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://wink:wink_dev_password@localhost:5432/wink_db"),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(20),
  DB_SLOW_QUERY_MS: z.coerce.number().int().min(10).default(200),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default("wink-dev-access-secret-change-in-production-32chars"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default("wink-dev-refresh-secret-change-in-production-32chars"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().min(1).max(365).default(30),

  PAYSTACK_SECRET_KEY: z.string().default(""),
  PAYSTACK_PUBLIC_KEY: z.string().default(""),
  PAYSTACK_CALLBACK_URL: z.string().url().default("http://localhost:8080/dashboard"),

  DEFAULT_CURRENCY: z.enum(["GHS", "USD"]).default("GHS"),
  PLATFORM_FEE_RATE: z.coerce.number().min(0).max(0.5).default(0.05),
  ESCROW_AUTO_RELEASE_HOURS: z.coerce.number().int().min(1).max(720).default(72),

  UPLOAD_DIR: z.string().default("./uploads"),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(50).default(10),

  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("debug"),
  LOG_DIR: z.string().default("./logs"),
  LOG_TO_DB: z
    .string()
    .default("true")
    .transform((v) => v === "true" || v === "1"),

  TELEGRAM_BOT_TOKEN: z.string().default(""),
  TELEGRAM_ALERT_CHAT_ID: z.string().default(""),
  TELEGRAM_ALERT_COOLDOWN_MS: z.coerce.number().int().min(1000).default(60000),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
