import type { NextFunction, Request, Response } from "express";
import { ForbiddenError, UnauthorizedError } from "../lib/errors";
import type { AppRole } from "./authenticate";

export function requireRole(...allowedRoles: AppRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const hasAccess = req.user.roles.some((r) => allowedRoles.includes(r));
    if (!hasAccess) {
      throw new ForbiddenError("Insufficient role permissions", "INSUFFICIENT_ROLE");
    }
    next();
  };
}
