import { describe, expect, it } from "vitest";
import { DrizzleQueryError } from "drizzle-orm";
import {
  extractPgConstraintName,
  extractPgErrorCode,
  isDatabaseError,
  isTransientDatabaseError,
  isUniqueViolation,
  isUniqueViolationOf,
} from "./db-errors";

// Supports REQ-SEC-TAG-005a: the tag-conflict catch relies on recognizing a
// Postgres unique_violation (23505) even when postgres-js wraps it in a Drizzle
// `DrizzleQueryError` whose own `code` is undefined and the real 23505 lives on
// `.cause`. A regression to a bare `error.code === "23505"` check would 500
// cross-org duplicates; these assertions pin the recursive unwrap.

describe("db-errors: isUniqueViolation / extractPgErrorCode", () => {
  it("detects a bare PostgresError (code on the top-level object)", () => {
    const bare = { code: "23505", constraint_name: "asset_tag_unique" };
    expect(isUniqueViolation(bare)).toBe(true);
    expect(extractPgErrorCode(bare)).toBe("23505");
  });

  it("detects a Drizzle-wrapped error (own code undefined, 23505 on .cause)", () => {
    // Shape mirrors DrizzleQueryError over postgres-js: outer `.code` is
    // undefined, the real SQLSTATE is on the wrapped cause.
    const wrapped = {
      name: "DrizzleQueryError",
      code: undefined,
      cause: { code: "23505", constraint_name: "asset_tag_uidx" },
    };
    expect(isUniqueViolation(wrapped)).toBe(true);
    expect(extractPgErrorCode(wrapped)).toBe("23505");
  });

  it("returns false for a non-unique Postgres error (e.g. 23503 FK violation)", () => {
    expect(isUniqueViolation({ code: "23503" })).toBe(false);
    expect(isUniqueViolation({ cause: { code: "23503" } })).toBe(false);
  });

  it("returns false for non-Postgres errors and empty inputs", () => {
    expect(isUniqueViolation(new Error("boom"))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
    expect(isUniqueViolation("23505")).toBe(false);
    expect(extractPgErrorCode({})).toBeUndefined();
  });
});

describe("db-errors: isUniqueViolationOf / extractPgConstraintName", () => {
  // Supports REQ-CREL-006 / REQ-AUTOSEND-001: the 409 mapping must fire only for
  // the org-default index, so a 23505 on any other index keeps surfacing as 500.
  const wrappedDefault = {
    name: "DrizzleQueryError",
    code: undefined,
    cause: {
      code: "23505",
      constraint_name: "certificate_release_policy_org_default_uidx",
    },
  };

  it("matches a wrapped 23505 on the named index", () => {
    expect(
      isUniqueViolationOf(
        wrappedDefault,
        "certificate_release_policy_org_default_uidx",
      ),
    ).toBe(true);
    expect(extractPgConstraintName(wrappedDefault)).toBe(
      "certificate_release_policy_org_default_uidx",
    );
  });

  it("does not match a 23505 on a different index", () => {
    expect(
      isUniqueViolationOf(
        wrappedDefault,
        "automatic_send_rule_org_default_uidx",
      ),
    ).toBe(false);
  });

  it("does not match a non-unique error that names the index", () => {
    const fk = {
      code: "23503",
      constraint_name: "certificate_release_policy_org_default_uidx",
    };
    expect(
      isUniqueViolationOf(fk, "certificate_release_policy_org_default_uidx"),
    ).toBe(false);
  });

  it("returns undefined for errors without a constraint name", () => {
    expect(extractPgConstraintName(new Error("boom"))).toBeUndefined();
    expect(extractPgConstraintName({ code: "23505" })).toBeUndefined();
  });
});

describe("db-errors: isDatabaseError", () => {
  it("recognizes a failed statement, bare or anywhere on a cause chain", () => {
    const failed = new DrizzleQueryError("select 1", [], new Error("boom"));
    expect(isDatabaseError(failed)).toBe(true);
    expect(isDatabaseError(new Error("wrapped", { cause: failed }))).toBe(true);
    expect(isDatabaseError({ name: "PostgresError", code: "42P01" })).toBe(
      true,
    );
  });

  it("does not take a domain refusal, a plain error or a vendor error for one", () => {
    expect(isDatabaseError(new Error("Failed query: look-alike text"))).toBe(
      false,
    );
    expect(isDatabaseError({ name: "ContaAzulApiError", code: "42P01" })).toBe(
      false,
    );
    expect(isDatabaseError(null)).toBe(false);
    expect(isDatabaseError("PostgresError")).toBe(false);
  });
});

describe("db-errors: isTransientDatabaseError", () => {
  it("recognises a deadlock, a serialization failure, a lock timeout and a lost connection, bare or wrapped", () => {
    for (const code of [
      "40P01",
      "40001",
      "55P03",
      "57014",
      "57P01",
      "08006",
      "08003",
      "CONNECTION_CLOSED",
      "ECONNRESET",
    ]) {
      expect(isTransientDatabaseError({ code }), code).toBe(true);
      expect(
        isTransientDatabaseError({
          name: "DrizzleQueryError",
          code: undefined,
          cause: { code },
        }),
        `wrapped ${code}`,
      ).toBe(true);
    }
  });

  it("leaves a real failure final: constraints, a refused status move, a plain error", () => {
    for (const error of [
      { code: "23505" },
      { cause: { code: "23503" } },
      { code: "CF001" },
      { code: "42501" },
      new Error("Ordem de serviço não encontrada"),
      null,
    ]) {
      expect(isTransientDatabaseError(error)).toBe(false);
    }
  });
});
