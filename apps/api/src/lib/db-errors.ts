import { DrizzleQueryError } from "drizzle-orm";

// Postgres error-code detection for route handlers.
//
// postgres-js (the API's driver, and the integration Docker harness's) surfaces a duplicate
// insert/update as a Drizzle `DrizzleQueryError` wrapper whose OWN `code` is
// undefined — the real SQLSTATE (`23505` for unique_violation) lives on
// `error.cause`. Unwrap recursively so both the bare `PostgresError` and the
// wrapped `DrizzleQueryError` are recognized.

/** Walk `error` (and its `.cause` chain) for a string `code` property. */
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

/** True when `error` is a Postgres unique_violation (SQLSTATE 23505). */
export function isUniqueViolation(error: unknown): boolean {
  return extractPgErrorCode(error) === "23505";
}

/**
 * True when Postgres refused a DELETE because a row still references the one
 * being removed (SQLSTATE 23001 restrict_violation or 23503
 * foreign_key_violation). A customer that still has regulated records fails
 * this way (retention).
 */
export function isReferencedRowViolation(error: unknown): boolean {
  const code = extractPgErrorCode(error);
  return code === "23001" || code === "23503";
}

/**
 * Walk `error` (and its `.cause` chain) for the `constraint_name` postgres-js
 * sets on a constraint violation. A unique violation on an index reports the
 * index name here.
 */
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

/**
 * True when `error` is a unique_violation raised by the named index or
 * constraint. Use this (not `isUniqueViolation`) when a 23505 on a different
 * index must still surface as a 500.
 */
export function isUniqueViolationOf(
  error: unknown,
  constraintName: string,
): boolean {
  return (
    isUniqueViolation(error) &&
    extractPgConstraintName(error) === constraintName
  );
}

/**
 * True when `error` (or anything on its `.cause` chain) is a failed statement:
 * a Drizzle `DrizzleQueryError` or a driver `PostgresError`. Its message is the
 * SQL text (bound values scrubbed or not), so a route must never put it in a
 * response body: let it bubble to the error handler (reported, opaque 500).
 */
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

/**
 * SQLSTATEs of a failure that a retry can clear: a serialization failure
 * (40001), a deadlock (40P01), a lock or statement timeout (55P03, 57014),
 * too many connections (53300), the server shutting down or starting
 * (57P01–57P03) and the whole connection-exception class (08xxx).
 */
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

/** postgres-js and Node codes of a connection lost or never made. */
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

/**
 * True when `error` (or anything on its `.cause` chain) is a database failure
 * that says nothing about the data: retrying the same work later may succeed.
 * Anything else (a constraint, a refused status move, a bug) is not.
 */
export function isTransientDatabaseError(error: unknown): boolean {
  const code = extractPgErrorCode(error);
  if (code === undefined) return false;
  return (
    TRANSIENT_SQLSTATES.has(code) ||
    TRANSIENT_CONNECTION_CODES.has(code) ||
    /^08[0-9A-Z]{3}$/.test(code)
  );
}
