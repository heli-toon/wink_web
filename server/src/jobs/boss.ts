import { lt } from "drizzle-orm";
import PgBoss from "pg-boss";
import { env } from "../config/env";
import { db } from "../db";
import { errorLogs, refreshTokens } from "../db/schema";
import { logger, persistErrorLog } from "../lib/logger";
import { sendTelegramAlert } from "../lib/telegram";
import { releaseEscrowByTaskOrId } from "../modules/payments/payments.service";
import { registerAutoReleaseEnqueuer } from "./scheduler";

let boss: PgBoss | null = null;

export async function startJobs(): Promise<void> {
  boss = new PgBoss({
    connectionString: env.DATABASE_URL,
    schema: "pgboss",
  });

  boss.on("error", (err) => {
    logger.error({ err }, "pg-boss error");
    void persistErrorLog({
      level: "error",
      source: "worker",
      errorCode: "PGBOSS_ERROR",
      message: err.message,
      stackTrace: err.stack,
    });
  });

  await boss.start();

  await boss.createQueue("escrow:auto-release");
  await boss.createQueue("logs:cleanup");

  registerAutoReleaseEnqueuer(async (escrowId, runAt) => {
    if (!boss) return;
    await boss.send(
      "escrow:auto-release",
      { escrowId },
      { startAfter: runAt, singletonKey: `auto-release:${escrowId}` },
    );
    logger.info({ escrowId, runAt }, "Scheduled 72h escrow auto-release job");
  });

  await boss.work<{ escrowId: string }>("escrow:auto-release", async (jobs) => {
    for (const job of jobs) {
      const { escrowId } = job.data;
      try {
        await releaseEscrowByTaskOrId({ escrowId }, null, { isAutoRelease: true });
        logger.info({ escrowId, jobId: job.id }, "Auto-released escrow after 72h");
      } catch (err) {
        logger.warn({ err, escrowId, jobId: job.id }, "Skipped/failed escrow auto-release");
      }
    }
  });

  await boss.schedule("logs:cleanup", "0 3 * * *");
  await boss.work("logs:cleanup", async () => {
    const cutoff30d = new Date(Date.now() - 30 * 86_400_000);
    await db.delete(refreshTokens).where(lt(refreshTokens.expiresAt, new Date()));
    await db.delete(errorLogs).where(lt(errorLogs.createdAt, cutoff30d));
    logger.info("Nightly token and log retention cleanup completed");
  });

  logger.info("pg-boss background job workers started");
}

export async function stopJobs(): Promise<void> {
  if (boss) {
    await boss.stop({ graceful: true, timeout: 5000 });
    boss = null;
  }
}

export function notifyFatalJobError(err: unknown): void {
  logger.fatal({ err }, "Background job fatal error");
  void sendTelegramAlert({
    level: "fatal",
    source: "worker",
    errorCode: "JOB_FATAL",
    message: err instanceof Error ? err.message : String(err),
  });
}
