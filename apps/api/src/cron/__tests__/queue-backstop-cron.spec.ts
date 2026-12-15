import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../dispatch";

const mocks = vi.hoisted(() => ({
  cleanupExpiredAuthRecords: vi.fn(),
  createWorkerRuntimeEnv: vi.fn(() => ({ DATABASE_URL: "postgres://test" })),
  enqueueBackgroundJob: vi.fn(),
  processScheduledContaAzulIntegrationSyncs: vi.fn(),
  processScheduledContaAzulPolls: vi.fn(),
  processScheduledIntegrationSyncs: vi.fn(),
  drainServiceOrderEmailOutbox: vi.fn(),
  runStaleJobBackstop: vi.fn(),
}));

vi.mock("../../domains/org/auth-maintenance", () => ({
  cleanupExpiredAuthRecords: mocks.cleanupExpiredAuthRecords,
}));

vi.mock("../../lib/background-jobs", () => ({
  enqueueBackgroundJob: mocks.enqueueBackgroundJob,
}));

vi.mock("../../lib/runtime-env", () => ({
  createWorkerRuntimeEnv: mocks.createWorkerRuntimeEnv,
}));

vi.mock("../../domains/finance/integrations", () => ({
  dispatchContaAzulSync: vi.fn(),
  processScheduledContaAzulIntegrationSyncs:
    mocks.processScheduledContaAzulIntegrationSyncs,
  processScheduledContaAzulPolls: mocks.processScheduledContaAzulPolls,
}));

vi.mock("@calibra-facil/jobs-core/integrations", () => ({
  processScheduledIntegrationSyncs: mocks.processScheduledIntegrationSyncs,
}));

vi.mock("../../domains/service-orders/email/service-order-email-drain", () => ({
  drainServiceOrderEmailOutbox: mocks.drainServiceOrderEmailOutbox,
}));

vi.mock("../../domains/jobs/stale-job-backstop", () => ({
  runStaleJobBackstop: mocks.runStaleJobBackstop,
}));

vi.mock("@calibra-facil/db", () => ({
  db: { execute: vi.fn(async () => ({ rows: [{ job: "test" }] })) },
}));

const originalEnv = { ...process.env };

function request(path: string, headers: HeadersInit = {}) {
  return new Request(`https://api.example.test${path}`, { headers });
}

beforeEach(() => {
  process.env = { ...originalEnv };
  delete process.env.CRON_SECRET;
  delete process.env.NODE_ENV;
  vi.clearAllMocks();
  mocks.runStaleJobBackstop.mockResolvedValue({
    released: 0,
    pending: 0,
  });
});

afterEach(() => {
  process.env = { ...originalEnv };
});

describe("queue-backstop cron (REQ-REL-PDF-001)", () => {
  it("REQ-REL-PDF-001 runs the periodic backstop and returns its summary", async () => {
    mocks.runStaleJobBackstop.mockResolvedValue({
      released: 2,
      pending: 3,
    });

    const response = await GET(request("/api/cron/queue-backstop"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      released: 2,
      pending: 3,
    });
    expect(mocks.runStaleJobBackstop).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid cron credentials", async () => {
    process.env.CRON_SECRET = "secret-1";

    const response = await GET(
      request("/api/cron/queue-backstop", { authorization: "Bearer wrong" }),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: "Unauthorized",
      code: "unauthenticated",
    });
    expect(mocks.runStaleJobBackstop).not.toHaveBeenCalled();
  });

  it("fails closed without a CRON_SECRET in production", async () => {
    process.env.NODE_ENV = "production";

    const response = await GET(request("/api/cron/queue-backstop"));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "CRON_SECRET não configurado",
      code: "internal_error",
    });
    expect(mocks.runStaleJobBackstop).not.toHaveBeenCalled();
  });
});
