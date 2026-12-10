import cors from "cors";
import express from "express";
import helmet from "helmet";
import hpp from "hpp";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env";
import { checkDbHealth } from "./db";
import { generateOpenApiDocument } from "./lib/openapi";
import { storageService } from "./lib/storage";
import { errorHandler } from "./middleware/errorHandler";
import { httpLogger } from "./middleware/httpLogger";
import { notFoundMiddleware } from "./middleware/notFound";
import { globalRateLimiter } from "./middleware/rateLimit";
import { requestContextMiddleware } from "./middleware/requestContext";
import { adminRouter } from "./modules/admin/admin.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { blogRouter, waitlistRouter } from "./modules/blog/blog.routes";
import { disputesRouter, reportsRouter } from "./modules/disputes/disputes.routes";
import { conversationsRouter } from "./modules/messaging/messaging.routes";
import { announcementsRouter, notificationsRouter } from "./modules/notifications/notifications.routes";
import { paymentsRouter, webhooksRouter } from "./modules/payments/payments.routes";
import { profilesRouter } from "./modules/profiles/profiles.routes";
import { reviewsRouter } from "./modules/reviews/reviews.routes";
import { requestsRouter, tasksRouter, taxonomyRouter } from "./modules/tasks/tasks.routes";
import { uploadsRouter } from "./modules/uploads/uploads.routes";

export function createApp() {
  const app = express();
  const api = env.API_PREFIX;

  app.set("trust proxy", 1);

  // 1. Request correlation & structured HTTP logging
  app.use(requestContextMiddleware);
  app.use(httpLogger);

  // 2. Security & CORS
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
    }),
  );

  // 3. Raw body route for Paystack HMAC-SHA512 webhook verification (MUST precede express.json)
  app.use(
    `${api}/webhooks`,
    express.raw({ type: "application/json", limit: "2mb" }),
    webhooksRouter,
  );

  // 4. Standard body parsers & HTTP parameter pollution guard
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(hpp());

  // 5. Local disk uploads static serving
  app.use("/uploads", express.static(storageService.getRootDir(), { maxAge: "7d", index: false }));

  // 6. OpenAPI 3.1 docs (for Web & Mobile client generation)
  const openApiDoc = generateOpenApiDocument();
  app.get("/api/docs.json", (_req, res) => res.json(openApiDoc));
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiDoc));

  // 7. Health checks
  app.get(`${api}/health`, (_req, res) => {
    res.json({
      success: true,
      data: {
        status: "ok",
        uptimeSeconds: Math.round(process.uptime()),
        env: env.NODE_ENV,
      },
    });
  });

  app.get(`${api}/health/ready`, async (_req, res) => {
    const dbStatus = await checkDbHealth();
    res.status(dbStatus.ok ? 200 : 503).json({
      success: dbStatus.ok,
      data: {
        database: dbStatus,
        paystackConfigured: Boolean(
          env.PAYSTACK_SECRET_KEY && !env.PAYSTACK_SECRET_KEY.includes("replace_me"),
        ),
        telegramConfigured: Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_ALERT_CHAT_ID),
      },
    });
  });

  // 8. API rate limiter & domain routers
  app.use(api, globalRateLimiter);
  app.use(`${api}/auth`, authRouter);
  app.use(`${api}/profiles`, profilesRouter);
  app.use(`${api}`, taxonomyRouter);
  app.use(`${api}/tasks`, tasksRouter);
  app.use(`${api}/requests`, requestsRouter);
  app.use(`${api}/payments`, paymentsRouter);
  app.use(`${api}/conversations`, conversationsRouter);
  app.use(`${api}/reviews`, reviewsRouter);
  app.use(`${api}/disputes`, disputesRouter);
  app.use(`${api}/reports`, reportsRouter);
  app.use(`${api}/notifications`, notificationsRouter);
  app.use(`${api}/announcements`, announcementsRouter);
  app.use(`${api}/blog`, blogRouter);
  app.use(`${api}/waitlist`, waitlistRouter);
  app.use(`${api}/uploads`, uploadsRouter);
  app.use(`${api}/admin`, adminRouter);

  // 9. 404 & Global Error Catching Pipeline
  app.use(notFoundMiddleware);
  app.use(errorHandler);

  return app;
}
