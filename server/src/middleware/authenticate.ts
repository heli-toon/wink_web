import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";
import { env } from "../config/env";
import { db } from "../db";
import { userRoles, users } from "../db/schema";
import { requestContext } from "../lib/context";
import { ForbiddenError, UnauthorizedError } from "../lib/errors";

export type AppRole = "admin" | "moderator" | "support" | "user";

export interface AuthenticatedUser {
  id: string;
  email: string;
  roles: AppRole[];
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  roles: AppRole[];
  type: "access";
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function signAccessToken(payload: Omit<AccessTokenPayload, "type">): string {
  return jwt.sign({ ...payload, type: "access" }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  if (decoded.type !== "access" || !decoded.sub) {
    throw new UnauthorizedError("Invalid access token", "INVALID_TOKEN");
  }
  return decoded;
}

function extractBearer(req: Request): string | null {
  const header = req.header("authorization");
  if (!header) return null;
  const [scheme, token] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) return null;
  return token;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = extractBearer(req);
  if (!token) {
    throw new UnauthorizedError("Missing Bearer authorization token", "MISSING_TOKEN");
  }

  const decoded = verifyAccessToken(token);

  const [userRow] = await db
    .select({ id: users.id, email: users.email, status: users.status })
    .from(users)
    .where(eq(users.id, decoded.sub))
    .limit(1);

  if (!userRow || userRow.status === "deleted") {
    throw new UnauthorizedError("Account no longer exists", "ACCOUNT_NOT_FOUND");
  }
  if (userRow.status === "banned" || userRow.status === "suspended") {
    throw new ForbiddenError(`Account is currently ${userRow.status}`, "ACCOUNT_RESTRICTED");
  }

  const rolesRows = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, userRow.id));

  const roles = rolesRows.map((r) => r.role as AppRole);
  req.user = {
    id: userRow.id,
    email: userRow.email,
    roles: roles.length > 0 ? roles : ["user"],
  };
  requestContext.setUserId(userRow.id);
  next();
}

export async function optionalAuthenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearer(req);
  if (!token) return next();
  return authenticate(req, res, next);
}
