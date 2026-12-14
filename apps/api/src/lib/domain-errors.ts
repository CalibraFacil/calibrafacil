import type {
  ApiErrorBody,
  ApiErrorCode,
  ApiErrorDetails,
  ApiErrorJsonValue,
  ApiErrorStatus,
} from "@calibra-facil/contracts";
import type { Context } from "hono";

export type DomainErrorStatus =
  | ApiErrorStatus
  | 410
  | 413
  | 429
  | 500
  | 502
  | 503;

export type DomainErrorInit = {
  code: ApiErrorCode;
  status: DomainErrorStatus;
  message: string;
  details?: ApiErrorDetails;
  legacyBody?: { [key: string]: ApiErrorJsonValue };
};

export type DomainErrorOptions = Pick<
  DomainErrorInit,
  "details" | "legacyBody"
>;

export class DomainError extends Error {
  readonly code: ApiErrorCode;
  readonly status: DomainErrorStatus;
  readonly details: ApiErrorDetails | undefined;
  readonly legacyBody: { [key: string]: ApiErrorJsonValue } | undefined;

  constructor(init: DomainErrorInit) {
    super(init.message);
    this.name = "DomainError";
    this.code = init.code;
    this.status = init.status;
    this.details = init.details;
    this.legacyBody = init.legacyBody;
  }
}

class InvalidError extends DomainError {
  constructor(
    code: ApiErrorCode,
    message: string,
    options?: DomainErrorOptions,
  ) {
    super({ code, status: 400, message, ...options });
    this.name = "InvalidError";
  }
}

class UnauthenticatedError extends DomainError {
  constructor(
    code: ApiErrorCode,
    message: string,
    options?: DomainErrorOptions,
  ) {
    super({ code, status: 401, message, ...options });
    this.name = "UnauthenticatedError";
  }
}

class ForbiddenError extends DomainError {
  constructor(
    code: ApiErrorCode,
    message: string,
    options?: DomainErrorOptions,
  ) {
    super({ code, status: 403, message, ...options });
    this.name = "ForbiddenError";
  }
}

class NotFoundError extends DomainError {
  constructor(
    code: ApiErrorCode,
    message: string,
    options?: DomainErrorOptions,
  ) {
    super({ code, status: 404, message, ...options });
    this.name = "NotFoundError";
  }
}

class ConflictError extends DomainError {
  constructor(
    code: ApiErrorCode,
    message: string,
    options?: DomainErrorOptions,
  ) {
    super({ code, status: 409, message, ...options });
    this.name = "ConflictError";
  }
}

class UnprocessableError extends DomainError {
  constructor(
    code: ApiErrorCode,
    message: string,
    options?: DomainErrorOptions,
  ) {
    super({ code, status: 422, message, ...options });
    this.name = "UnprocessableError";
  }
}

export function invalid(
  code: ApiErrorCode,
  message: string,
  options?: DomainErrorOptions,
) {
  return new InvalidError(code, message, options);
}

export function unauthenticated(
  code: ApiErrorCode,
  message: string,
  options?: DomainErrorOptions,
) {
  return new UnauthenticatedError(code, message, options);
}

export function forbidden(
  code: ApiErrorCode,
  message: string,
  options?: DomainErrorOptions,
) {
  return new ForbiddenError(code, message, options);
}

export function notFound(
  code: ApiErrorCode,
  message: string,
  options?: DomainErrorOptions,
) {
  return new NotFoundError(code, message, options);
}

export function conflict(
  code: ApiErrorCode,
  message: string,
  options?: DomainErrorOptions,
) {
  return new ConflictError(code, message, options);
}

export function unprocessable(
  code: ApiErrorCode,
  message: string,
  options?: DomainErrorOptions,
) {
  return new UnprocessableError(code, message, options);
}

export function gone(
  code: ApiErrorCode,
  message: string,
  options?: DomainErrorOptions,
) {
  return new DomainError({ code, status: 410, message, ...options });
}

export function tooManyRequests(
  code: ApiErrorCode,
  message: string,
  options?: DomainErrorOptions,
) {
  return new DomainError({ code, status: 429, message, ...options });
}

export function domainErrorBody(
  error: DomainError,
): ApiErrorBody & { [key: string]: ApiErrorJsonValue | undefined } {
  return {
    ...error.legacyBody,
    error: error.message,
    code: error.code,
    ...(error.details ? { details: error.details } : {}),
  };
}

export function domainErrorResponse(c: Context, error: DomainError) {
  return c.newResponse(JSON.stringify(domainErrorBody(error)), error.status, {
    "Content-Type": "application/json",
  });
}
