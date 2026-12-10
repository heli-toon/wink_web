import type { NextFunction, Request, Response } from "express";
import { NotFoundError } from "../lib/errors";
import { logger } from "../lib/logger";

export function notFoundMiddleware(req: Request, _res: Response, next: NextFunction): void {
  logger.warn({ method: req.method, path: req.originalUrl, ip: req.ip }, "Route not found");
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`, "ROUTE_NOT_FOUND"));
}
