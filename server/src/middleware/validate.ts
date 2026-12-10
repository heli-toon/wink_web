import type { NextFunction, Request, Response } from "express";
import type { ZodSchema } from "zod";
import { ValidationError } from "../lib/errors";

export interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        throw new ValidationError("Invalid path parameters", result.error.flatten());
      }
      req.params = result.data as Request["params"];
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        throw new ValidationError("Invalid query parameters", result.error.flatten());
      }
      (req as unknown as { validatedQuery: unknown }).validatedQuery = result.data;
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        throw new ValidationError("Invalid request body", result.error.flatten());
      }
      req.body = result.data;
    }

    next();
  };
}

export function getValidatedQuery<T>(req: Request): T {
  return ((req as unknown as { validatedQuery?: T }).validatedQuery ?? req.query) as T;
}

export function getParam(req: Request, key = "id"): string {
  const val = req.params[key];
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}
