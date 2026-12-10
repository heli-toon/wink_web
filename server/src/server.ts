import { createServer } from "node:http";
import { createApp } from "./app";
import { env } from "./config/env";
import { pool } from "./db";
import { ensurePostgresExtensionsAndTriggers } from "./db/bootstrap";
import { notifyFatalJobError, startJobs, stopJobs } from "./jobs/boss";
import { logger, persistErrorLog } from "./lib/logger";
import { sendTelegramAlert } from "./lib/telegram";
import { attachSocketIO } from "./realtime/socket";

async function main() {
  const app = createApp();
  const httpServer = createServer(app);
  const io = attachSocketIO(httpServer);

  try {
    await ensurePostgresExtensionsAndTriggers();
    await startJobs();
  } catch (err) {
    logger.fatal({ err }, "Failed during database bootstrap or pg-boss startup");
    await sendTelegramAlert({
      level: "fatal",
      source: "process",
      errorCode: "STARTUP_DB_FAILED",
      message: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    });
    process.exit(1);
  }

  httpServer.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, apiPrefix: env.API_PREFIX, docs: `/api/docs` },
      `Wink API server listening on http://localhost:${env.PORT}`,
    );
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Graceful shutdown initiated");
    httpServer.close(() => {
      logger.info("HTTP server closed");
    });
    io.close();
    await stopJobs().catch(notifyFatalJobError);
    await pool.end().catch(() => {});
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

process.on("unhandledRejection", (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  logger.fatal({ err }, "Unhandled promise rejection");
  void persistErrorLog({
    level: "fatal",
    source: "process",
    errorCode: "UNHANDLED_REJECTION",
    message: err.message,
    stackTrace: err.stack,
  });
  void sendTelegramAlert({
    level: "fatal",
    source: "process",
    errorCode: "UNHANDLED_REJECTION",
    message: err.message,
    stack: err.stack,
  });
});

process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "Uncaught exception — exiting");
  void persistErrorLog({
    level: "fatal",
    source: "process",
    errorCode: "UNCAUGHT_EXCEPTION",
    message: err.message,
    stackTrace: err.stack,
  });
  void sendTelegramAlert({
    level: "fatal",
    source: "process",
    errorCode: "UNCAUGHT_EXCEPTION",
    message: err.message,
    stack: err.stack,
  }).finally(() => {
    process.exit(1);
  });
});

void main();
