import type { NextFunction, Request, Response } from "express";
import { MulterError } from "multer";
import { ZodError } from "zod";
import { env } from "../config/env";
import { requestContext } from "../lib/context";
import { AppError } from "../lib/errors";
import { logger, persistErrorLog } from "../lib/logger";
import { sendTelegramAlert } from "../lib/telegram";

const SENSITIVE_KEYS = new Set([
  "password",
  "currentPassword",
  "newPassword",
  "refreshToken",
  "accessToken",
  "token",
  "secret",
  "authorization",
]);

function sanitizeObject(value: unknown, depth = 0): unknown {
  if (depth > 3 || value == null) return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitizeObject(item, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEYS.has(k) ? "[REDACTED]" : sanitizeObject(v, depth + 1);
    }
    return out;
  }
  return value;
}

interface PgLikeError {
  code?: string;
  detail?: string;
  constraint?: string;
  message?: string;
}

function normalizeError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  if (err instanceof ZodError) {
    return new AppError("Request validation failed", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      isOperational: true,
      details: err.flatten(),
      cause: err,
    });
  }

  if (err instanceof MulterError) {
    const statusCode = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    return new AppError(err.message, {
      statusCode,
      code: `UPLOAD_${err.code}`,
      isOperational: true,
      cause: err,
    });
  }

  if (err instanceof SyntaxError && "body" in err) {
    return new AppError("Malformed JSON request body", {
      statusCode: 400,
      code: "INVALID_JSON",
      isOperational: true,
      cause: err,
    });
  }

  if (err && typeof err === "object" && "name" in err) {
    const name = String((err as { name: unknown }).name);
    if (name === "TokenExpiredError") {
      return new AppError("Access token expired", {
        statusCode: 401,
        code: "TOKEN_EXPIRED",
        isOperational: true,
        cause: err,
      });
    }
    if (name === "JsonWebTokenError") {
      return new AppError("Invalid authentication token", {
        statusCode: 401,
        code: "INVALID_TOKEN",
        isOperational: true,
        cause: err,
      });
    }
  }

  // Postgres DatabaseError normalization
  const pgErr = err as PgLikeError | null;
  if (pgErr && typeof pgErr.code === "string" && /^[0-9A-Z]{5}$/.test(pgErr.code)) {
    switch (pgErr.code) {
      case "23505":
        return new AppError("A record with that unique value already exists", {
          statusCode: 409,
          code: "UNIQUE_VIOLATION",
          isOperational: true,
          details: { constraint: pgErr.constraint },
          cause: err,
        });
      case "23503":
        return new AppError("Referenced record does not exist", {
          statusCode: 400,
          code: "FOREIGN_KEY_VIOLATION",
          isOperational: true,
          details: { constraint: pgErr.constraint },
          cause: err,
        });
      case "22P02":
        return new AppError("Invalid identifier or parameter syntax", {
          statusCode: 400,
          code: "INVALID_INPUT_SYNTAX",
          isOperational: true,
          cause: err,
        });
      case "23514":
        return new AppError("Value violates database constraint", {
          statusCode: 400,
          code: "CHECK_VIOLATION",
          isOperational: true,
          details: { constraint: pgErr.constraint },
          cause: err,
        });
      case "40001":
      case "40P01":
        return new AppError("Concurrent transaction conflict, please retry", {
          statusCode: 503,
          code: "RETRYABLE_CONFLICT",
          isOperational: true,
          cause: err,
        });
    }
  }

  const message = err instanceof Error ? err.message : "An unexpected error occurred";
  return new AppError(message, {
    statusCode: 500,
    code: "INTERNAL_ERROR",
    isOperational: false,
    cause: err,
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const normalized = normalizeError(err);
  const ctx = requestContext.get();
  const requestId = ctx?.requestId ?? "unknown";
  const isServerError = normalized.statusCode >= 500 || !normalized.isOperational;

  const logMeta = {
    err: err instanceof Error ? err : normalized,
    code: normalized.code,
    statusCode: normalized.statusCode,
    isOperational: normalized.isOperational,
    method: req.method,
    path: req.originalUrl,
    query: sanitizeObject(req.query),
    params: sanitizeObject(req.params),
    body: sanitizeObject(req.body),
  };

  if (isServerError) {
    logger.error(logMeta, `Unhandled/5xx error: ${normalized.message}`);
    const stackTrace = err instanceof Error ? err.stack : normalized.stack;

    void persistErrorLog({
      requestId,
      userId: ctx?.userId,
      level: "error",
      source: "http",
      errorCode: normalized.code,
      message: normalized.message,
      stackTrace,
      httpMethod: req.method,
      httpPath: req.originalUrl,
      httpStatus: normalized.statusCode,
      requestMeta: {
        ip: req.ip,
        query: sanitizeObject(req.query),
        params: sanitizeObject(req.params),
      },
    });

    void sendTelegramAlert({
      level: "error",
      source: "http",
      errorCode: normalized.code,
      message: normalized.message,
      httpMethod: req.method,
      httpPath: req.originalUrl,
      httpStatus: normalized.statusCode,
      stack: stackTrace,
    });
  } else {
    logger.warn(logMeta, `Operational ${normalized.statusCode} error: ${normalized.message}`);
  }

  if (res.headersSent) return;

  const clientMessage =
    isServerError && env.NODE_ENV === "production"
      ? "An unexpected internal error occurred"
      : normalized.message;

  res.status(normalized.statusCode).json({
    success: false,
    error: {
      code: normalized.code,
      message: clientMessage,
      ...(normalized.details !== undefined ? { details: normalized.details } : {}),
      requestId,
      ...(env.NODE_ENV === "development" && err instanceof Error ? { stack: err.stack } : {}),
    },
  });
}
