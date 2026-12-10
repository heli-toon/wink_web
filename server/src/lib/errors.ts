export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;
  public readonly details?: unknown;

  constructor(
    message: string,
    options: {
      statusCode?: number;
      code?: string;
      isOperational?: boolean;
      details?: unknown;
      cause?: unknown;
    } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = new.target.name;
    this.statusCode = options.statusCode ?? 500;
    this.code = options.code ?? "INTERNAL_ERROR";
    this.isOperational = options.isOperational ?? true;
    this.details = options.details;
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Bad request", code = "BAD_REQUEST", details?: unknown) {
    super(message, { statusCode: 400, code, details });
  }
}

export class ValidationError extends AppError {
  constructor(message = "Validation failed", details?: unknown) {
    super(message, { statusCode: 400, code: "VALIDATION_ERROR", details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required", code = "UNAUTHORIZED") {
    super(message, { statusCode: 401, code });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action", code = "FORBIDDEN") {
    super(message, { statusCode: 403, code });
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found", code = "NOT_FOUND") {
    super(message, { statusCode: 404, code });
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource conflict", code = "CONFLICT", details?: unknown) {
    super(message, { statusCode: 409, code, details });
  }
}

export class UnprocessableEntityError extends AppError {
  constructor(message = "Invalid state transition", code = "UNPROCESSABLE_ENTITY", details?: unknown) {
    super(message, { statusCode: 422, code, details });
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Too many requests, please slow down") {
    super(message, { statusCode: 429, code: "RATE_LIMITED" });
  }
}

export class ExternalGatewayError extends AppError {
  constructor(message = "Upstream payment gateway error", code = "EXTERNAL_GATEWAY_ERROR", details?: unknown) {
    super(message, { statusCode: 502, code, isOperational: true, details });
  }
}

export class InternalServerError extends AppError {
  constructor(message = "An unexpected internal error occurred", cause?: unknown) {
    super(message, { statusCode: 500, code: "INTERNAL_ERROR", isOperational: false, cause });
  }
}
