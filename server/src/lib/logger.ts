import { mkdirSync } from "node:fs";
import path from "node:path";
import pino, { type TransportTargetOptions } from "pino";
import { env } from "../config/env";
import { requestContext } from "./context";

export interface ErrorLogEntry {
  requestId?: string;
  userId?: string;
  level: "error" | "fatal";
  source: "http" | "socket" | "worker" | "webhook" | "db" | "process";
  errorCode?: string;
  message: string;
  stackTrace?: string;
  httpMethod?: string;
  httpPath?: string;
  httpStatus?: number;
  requestMeta?: Record<string, unknown>;
}

type DbErrorSink = (entry: ErrorLogEntry) => Promise<void>;
let dbErrorSink: DbErrorSink | null = null;

export function registerDbErrorSink(sink: DbErrorSink): void {
  dbErrorSink = sink;
}

export async function persistErrorLog(entry: ErrorLogEntry): Promise<void> {
  if (!env.LOG_TO_DB || !dbErrorSink) return;
  try {
    await dbErrorSink(entry);
  } catch (err) {
    logger.warn({ err }, "Failed to persist error to error_logs table");
  }
}

const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['x-paystack-signature']",
  "req.body.password",
  "req.body.currentPassword",
  "req.body.newPassword",
  "req.body.refreshToken",
  "req.body.token",
  "password",
  "passwordHash",
  "password_hash",
  "refreshToken",
  "accessToken",
  "secret",
  "*.password",
  "*.token",
  "*.secret",
];

function buildTransport() {
  if (env.NODE_ENV === "test") {
    return undefined;
  }

  mkdirSync(env.LOG_DIR, { recursive: true });
  const targets: TransportTargetOptions[] = [];

  if (env.NODE_ENV === "development") {
    targets.push({
      target: "pino-pretty",
      level: env.LOG_LEVEL,
      options: {
        colorize: true,
        translateTime: "SYS:HH:MM:ss.l",
        ignore: "pid,hostname",
      },
    });
  } else {
    targets.push({
      target: "pino/file",
      level: env.LOG_LEVEL,
      options: { destination: 1 },
    });
  }

  targets.push(
    {
      target: "pino-roll",
      level: env.LOG_LEVEL,
      options: {
        file: path.join(env.LOG_DIR, "combined.log"),
        frequency: "daily",
        mkdir: true,
        limit: { count: 14 },
      },
    },
    {
      target: "pino-roll",
      level: "error",
      options: {
        file: path.join(env.LOG_DIR, "error.log"),
        frequency: "daily",
        mkdir: true,
        limit: { count: 30 },
      },
    },
  );

  return pino.transport({ targets });
}

export const logger = pino(
  {
    level: env.NODE_ENV === "test" ? "silent" : env.LOG_LEVEL,
    redact: {
      paths: REDACT_PATHS,
      censor: "[REDACTED]",
    },
    mixin() {
      const ctx = requestContext.get();
      if (!ctx) return {};
      return {
        requestId: ctx.requestId,
        ...(ctx.userId ? { userId: ctx.userId } : {}),
      };
    },
    serializers: {
      err: pino.stdSerializers.err,
      req: pino.stdSerializers.req,
      res: pino.stdSerializers.res,
    },
    base: {
      service: "wink-api",
      env: env.NODE_ENV,
    },
  },
  buildTransport(),
);
