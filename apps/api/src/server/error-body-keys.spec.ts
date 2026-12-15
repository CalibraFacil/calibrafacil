import { describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { API_ERROR_BODY_KEYS, isApiErrorCode } from "@calibra-facil/contracts";
import { IllegalTransitionError } from "@calibra-facil/schemas/state-machine";
import {
  DomainError,
  conflict,
  forbidden,
  gone,
  invalid,
  notFound,
  tooManyRequests,
  unauthenticated,
  unprocessable,
} from "../lib/domain-errors";
import { applyErrorHandling } from "./error-handling";
import { applyValidationErrorShape } from "./validation-error-shape";
import type { Env } from "./env";

const CONTRACT_KEYS: ReadonlySet<string> = new Set(API_ERROR_BODY_KEYS);

const FAILURES: ReadonlyArray<readonly [string, () => never]> = [
  [
    "a DomainError with nested details",
    () => {
      throw unprocessable("scope_violation", "Fora do escopo", {
        details: {
          scopeCompliance: { status: "U_BELOW_CMC", points: [{ ok: false }] },
          scopeVerdict: "outside",
        },
      });
    },
  ],
  [
    "a DomainError without details",
    () => {
      throw conflict("job_status_conflict", "Status mudou");
    },
  ],
  ["invalid", () => throwError(invalid("invalid_request", "m"))],
  [
    "unauthenticated",
    () => throwError(unauthenticated("unauthenticated", "m")),
  ],
  ["forbidden", () => throwError(forbidden("forbidden", "m"))],
  ["notFound", () => throwError(notFound("not_found", "m"))],
  ["gone", () => throwError(gone("lab_setup_token_invalid", "m"))],
  ["tooManyRequests", () => throwError(tooManyRequests("RATE_LIMITED", "m"))],
  [
    "a 5xx DomainError",
    () => {
      throw new DomainError({
        code: "integration_request_failed",
        status: 502,
        message: "ERP fora do ar",
      });
    },
  ],
  ...[400, 401, 403, 404, 409, 413, 422, 429, 500, 502, 503].map(
    (status) =>
      [
        `an HTTPException ${status}`,
        () => {
          throw new HTTPException(httpStatus(status), { message: "falhou" });
        },
      ] as const,
  ),
  [
    "an HTTPException without a message",
    () => {
      throw new HTTPException(418);
    },
  ],
  [
    "an illegal state-machine move",
    () => {
      throw new IllegalTransitionError(
        "calibration_job",
        "APPROVED",
        "submit",
        null,
      );
    },
  ],
  [
    "an immutability-trigger refusal",
    () => {
      throw new Error("Failed query", {
        cause: Object.assign(new Error("frozen"), { code: "P0001" }),
      });
    },
  ],
  [
    "a status-guard refusal",
    () => {
      throw new Error("Failed query", {
        cause: Object.assign(new Error("guard"), { code: "CF001" }),
      });
    },
  ],
  [
    "an unexpected error",
    () => {
      throw new Error("db exploded");
    },
  ],
];

function throwError(error: Error): never {
  throw error;
}

function httpStatus(
  status: number,
): ConstructorParameters<typeof HTTPException>[0] {
  return status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 404 ||
    status === 409 ||
    status === 413 ||
    status === 422 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503
    ? status
    : 500;
}

function makeApp(thrown: () => never) {
  const app = new Hono<{ Bindings: Env }>();
  applyErrorHandling(app, { report: vi.fn(), flush: vi.fn(async () => {}) });
  applyValidationErrorShape(app);
  app.get("/boom", () => thrown());
  app.post(
    "/validated",
    zValidator("json", z.object({ name: z.string().min(1) })),
    (c) => c.json({ ok: true }),
  );
  return app;
}

async function expectContractBody(response: Response) {
  expect(response.status).toBeGreaterThanOrEqual(400);
  const body: unknown = await response.json();
  expect(body).toBeTypeOf("object");
  if (typeof body !== "object" || body === null) return;
  const keys = Object.keys(body);
  expect(keys.filter((key) => !CONTRACT_KEYS.has(key))).toEqual([]);
  expect(typeof Reflect.get(body, "error")).toBe("string");
  expect(isApiErrorCode(Reflect.get(body, "code"))).toBe(true);
  const details: unknown = Reflect.get(body, "details");
  if (details !== undefined) {
    expect(details).toBeTypeOf("object");
    expect(Array.isArray(details)).toBe(false);
  }
}

describe("one error shape (REQ-DE-6)", () => {
  it.each(FAILURES)(
    "REQ-DE-6: %s answers { error, code, details? } and no other key",
    async (_name, thrown) => {
      await expectContractBody(await makeApp(thrown).request("/boom"));
    },
  );

  it("REQ-DE-6: a request that fails its schema answers the same shape, issues in details", async () => {
    const response = await makeApp(() => {
      throw new Error("unused");
    }).request("/validated", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "" }),
    });

    expect(response.status).toBe(400);
    await expectContractBody(response.clone());
    expect(await response.json()).toMatchObject({
      code: "invalid_request",
      details: { issues: [{ path: "name" }] },
    });
  });
});
