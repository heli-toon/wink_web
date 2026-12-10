import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { requestContext } from "../lib/context";

export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header("x-request-id");
  const requestId = incomingId && incomingId.length <= 128 ? incomingId : randomUUID();

  res.setHeader("x-request-id", requestId);

  requestContext.run(
    {
      requestId,
      ip: req.ip,
      method: req.method,
      path: req.originalUrl,
      userAgent: req.header("user-agent"),
    },
    () => next(),
  );
}
