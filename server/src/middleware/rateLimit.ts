import rateLimit from "express-rate-limit";
import { RateLimitError } from "../lib/errors";

function createLimiter(windowMs: number, limit: number) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new RateLimitError());
    },
  });
}

export const globalRateLimiter = createLimiter(60_000, 180);
export const authRateLimiter = createLimiter(15 * 60_000, 25);
export const paymentRateLimiter = createLimiter(60_000, 20);
export const uploadRateLimiter = createLimiter(60_000, 30);
