import { DrizzleQueryError } from "drizzle-orm";

export function extractPgErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  if ("code" in error && typeof error.code === "string") {
    return error.code;
  }
  if ("cause" in error) {
    return extractPgErrorCode(error.cause);
  }
  return undefined;
}

export function isUniqueViolation(error: unknown): boolean {
  return extractPgErrorCode(error) === "23505";
}

export function isReferencedRowViolation(error: unknown): boolean {
  const code = extractPgErrorCode(error);
  return code === "23001" || code === "23503";
}

export function extractPgConstraintName(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  if ("constraint_name" in error && typeof error.constraint_name === "string") {
    return error.constraint_name;
  }
  if ("cause" in error) {
    return extractPgConstraintName(error.cause);
  }
  return undefined;
}

export function isUniqueViolationOf(
  error: unknown,
  constraintName: string,
): boolean {
  return (
    isUniqueViolation(error) &&
    extractPgConstraintName(error) === constraintName
  );
}

export function isDatabaseError(error: unknown): boolean {
  if (error instanceof DrizzleQueryError) return true;
  if (!error || typeof error !== "object") return false;
  if (
    "name" in error &&
    (error.name === "PostgresError" || error.name === "DrizzleQueryError")
  ) {
    return true;
  }
  if ("cause" in error) return isDatabaseError(error.cause);
  return false;
}

const TRANSIENT_SQLSTATES: ReadonlySet<string> = new Set([
  "40001",
  "40P01",
  "55P03",
  "57014",
  "53300",
  "57P01",
  "57P02",
  "57P03",
]);

const TRANSIENT_CONNECTION_CODES: ReadonlySet<string> = new Set([
  "CONNECTION_CLOSED",
  "CONNECTION_ENDED",
  "CONNECTION_DESTROYED",
  "CONNECT_TIMEOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
]);

export function isTransientDatabaseError(error: unknown): boolean {
  const code = extractPgErrorCode(error);
  if (code === undefined) return false;
  return (
    TRANSIENT_SQLSTATES.has(code) ||
    TRANSIENT_CONNECTION_CODES.has(code) ||
    /^08[0-9A-Z]{3}$/.test(code)
  );
}
