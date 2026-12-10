import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolClient } from "pg";
import { env } from "../config/env";
import { logger, registerDbErrorSink } from "../lib/logger";
import { sendTelegramAlert } from "../lib/telegram";
import * as schema from "./schema";

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on("error", (err) => {
  logger.error({ err }, "Unexpected idle PostgreSQL client error");
  void sendTelegramAlert({
    level: "error",
    source: "db",
    errorCode: "PG_POOL_ERROR",
    message: err.message,
    stack: err.stack,
  });
});

/**
 * Wraps pool.query to log slow SQL queries (> DB_SLOW_QUERY_MS) and SQL errors.
 */
const originalPoolQuery = pool.query.bind(pool);
(pool as unknown as { query: (...args: unknown[]) => Promise<unknown> }).query = async (
  ...args: unknown[]
) => {
  const startedAt = performance.now();
  try {
    const result = await (originalPoolQuery as (...a: unknown[]) => Promise<unknown>)(...args);
    const durationMs = Math.round(performance.now() - startedAt);
    if (durationMs >= env.DB_SLOW_QUERY_MS) {
      const sqlPreview =
        typeof args[0] === "string"
          ? args[0].slice(0, 200)
          : typeof (args[0] as { text?: string } | undefined)?.text === "string"
            ? (args[0] as { text: string }).text.slice(0, 200)
            : "prepared";
      logger.warn({ durationMs, sql: sqlPreview }, "Slow SQL query detected");
    }
    return result;
  } catch (err) {
    const durationMs = Math.round(performance.now() - startedAt);
    logger.error({ err, durationMs }, "PostgreSQL query failed");
    throw err;
  }
};

export const db: NodePgDatabase<typeof schema> = drizzle(pool, { schema });
export type DbOrTx = NodePgDatabase<typeof schema> | Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Runs a callback inside a PostgreSQL transaction with automatic rollback on error.
 */
export async function withTransaction<T>(fn: (tx: DbOrTx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => fn(tx));
}

export async function checkDbHealth(): Promise<{ ok: boolean; latencyMs: number; totalCount: number; idleCount: number; waitingCount: number }> {
  const startedAt = performance.now();
  let client: PoolClient | undefined;
  try {
    client = await pool.connect();
    await client.query("SELECT 1");
    return {
      ok: true,
      latencyMs: Math.round(performance.now() - startedAt),
      totalCount: pool.totalCount,
      idleCount: pool.idleCount,
      waitingCount: pool.waitingCount,
    };
  } finally {
    client?.release();
  }
}

// Register Postgres error_logs sink for 5xx & unhandled exceptions
registerDbErrorSink(async (entry) => {
  await db.insert(schema.errorLogs).values({
    requestId: entry.requestId ?? null,
    userId: entry.userId ?? null,
    level: entry.level,
    source: entry.source,
    errorCode: entry.errorCode ?? null,
    message: entry.message.slice(0, 4000),
    stackTrace: entry.stackTrace?.slice(0, 16000) ?? null,
    httpMethod: entry.httpMethod ?? null,
    httpPath: entry.httpPath ?? null,
    httpStatus: entry.httpStatus ?? null,
    requestMeta: entry.requestMeta ?? {},
  });
});
