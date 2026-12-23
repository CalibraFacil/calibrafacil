import { describe, expect, it } from "vitest";
import { API_ERROR_BODY_KEYS, API_ERROR_CODES } from "@calibra-facil/contracts";
import {
  DomainError,
  conflict,
  domainErrorBody,
  forbidden,
  invalid,
  notFound,
  unauthenticated,
  unprocessable,
} from "./domain-errors";

describe("DomainError (REQ-DE-1)", () => {
  it.each([
    ["invalid", invalid("invalid_request", "m"), 400],
    ["unauthenticated", unauthenticated("unauthenticated", "m"), 401],
    ["forbidden", forbidden("forbidden", "m"), 403],
    ["notFound", notFound("not_found", "m"), 404],
    ["conflict", conflict("conflict", "m"), 409],
    ["unprocessable", unprocessable("unprocessable", "m"), 422],
  ] as const)(
    "REQ-DE-1: %s helper builds a DomainError with status %i",
    (_name, error, status) => {
      expect(error).toBeInstanceOf(DomainError);
      expect(error).toBeInstanceOf(Error);
      expect(error.status).toBe(status);
      expect(error.message).toBe("m");
    },
  );

  it("REQ-DE-1: body carries error text, stable code and optional details", () => {
    const error = conflict("job_status_conflict", "Status mudou", {
      details: { currentStatus: "REJECTED" },
    });

    expect(domainErrorBody(error)).toEqual({
      error: "Status mudou",
      code: "job_status_conflict",
      details: { currentStatus: "REJECTED" },
    });
    expect(domainErrorBody(conflict("conflict", "x"))).toEqual({
      error: "x",
      code: "conflict",
    });
  });

  it("REQ-DE-1: the body carries only the contract keys, whatever the details hold", () => {
    const body = domainErrorBody(
      unprocessable("scope_violation", "Fora do escopo", {
        details: { scopeVerdict: "outside", scopeCompliance: { ok: false } },
      }),
    );

    expect(Object.keys(body).toSorted()).toEqual(
      [...API_ERROR_BODY_KEYS].toSorted(),
    );
    expect(body.details).toEqual({
      scopeVerdict: "outside",
      scopeCompliance: { ok: false },
    });
  });

  it("REQ-DE-1: every registry code is unique snake_case, except the documented legacy ones", () => {
    const nonSnake = API_ERROR_CODES.filter(
      (code) => !/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/.test(code),
    );
    expect([...nonSnake].toSorted()).toEqual(
      [
        "ALREADY_ACKNOWLEDGED",
        "APPROVAL_ROLE_NOT_PERMITTED",
        "APPROVAL_ROSTER_EMPTY",
        "APPROVER_NOT_AUTHORIZED_SIGNATORY",
        "ASSESSMENT_SIGNED",
        "CONCLUSION_REQUIRED",
        "CROSS_SITE_REQUEST_BLOCKED",
        "DIMENSIONAL_ERROR",
        "JOB_NOT_APPROVED",
        "LAST_CALIBRATION_APPROVER",
        "OOT_ALREADY_FLAGGED",
        "RATE_LIMITED",
      ].toSorted(),
    );
    expect(new Set(API_ERROR_CODES).size).toBe(API_ERROR_CODES.length);
  });
});
