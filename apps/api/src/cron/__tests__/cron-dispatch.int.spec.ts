import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendMock = vi.hoisted(() => vi.fn());
vi.mock("@calibra-facil/email-sender", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@calibra-facil/email-sender")>()),
  sendPlatformEmail: sendMock,
}));

import { eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  asset,
  cronRun,
  member,
  notificationPreference,
  organization,
  scheduledEmailRun,
  session,
  user,
  verification,
} from "@calibra-facil/db/schema";
import { DEFAULT_NOTIFICATION_PREFERENCES } from "@calibra-facil/schemas";
import {
  addCalendarDays,
  getLabClock,
  labToday,
} from "@calibra-facil/shared/calendar-date";
import { truncateAll } from "../../../test/integration/db";
import { seedBillingLab } from "../../../test/integration/billing-fixtures";
import { GET } from "../dispatch";

const originalEnv = { ...process.env };
const HOUR = 60 * 60 * 1000;

function request(path: string, headers: HeadersInit = {}) {
  return new Request(`https://api.example.test${path}`, { headers });
}

async function seedAuthRows() {
  await db.insert(user).values({
    id: "user-cron",
    name: "Cron",
    email: "cron@lab.test",
  });
  await db.insert(session).values([
    {
      id: "session-expired",
      token: "token-expired",
      userId: "user-cron",
      expiresAt: new Date(Date.now() - HOUR),
    },
    {
      id: "session-live",
      token: "token-live",
      userId: "user-cron",
      expiresAt: new Date(Date.now() + HOUR),
    },
  ]);
  await db.insert(verification).values([
    {
      id: "verification-expired",
      identifier: "a@lab.test",
      value: "x",
      expiresAt: new Date(Date.now() - HOUR),
    },
    {
      id: "verification-expired-2",
      identifier: "b@lab.test",
      value: "y",
      expiresAt: new Date(Date.now() - 2 * HOUR),
    },
    {
      id: "verification-live",
      identifier: "c@lab.test",
      value: "z",
      expiresAt: new Date(Date.now() + HOUR),
    },
  ]);
}

async function surviving() {
  return {
    sessions: (await db.select({ id: session.id }).from(session))
      .map((row) => row.id)
      .toSorted(),
    verifications: (await db.select({ id: verification.id }).from(verification))
      .map((row) => row.id)
      .toSorted(),
  };
}

beforeEach(async () => {
  await truncateAll();
  process.env = { ...originalEnv };
  delete process.env.CRON_SECRET;
  delete process.env.NODE_ENV;
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  process.env = { ...originalEnv };
  vi.restoreAllMocks();
});

describe("cron dispatch: the gate", () => {
  it("REQ-CRON-D-1: an unknown job is a 404", async () => {
    const response = await GET(request("/api/cron/bogus"));

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "Unknown cron job: bogus",
    });
  });

  it("REQ-CRON-D-1: production without a CRON_SECRET answers 503 and runs nothing", async () => {
    process.env.NODE_ENV = "production";
    await seedAuthRows();
    const before = await surviving();

    const response = await GET(request("/api/cron/auth-maintenance"));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "CRON_SECRET não configurado",
    });
    expect(await surviving()).toEqual(before);
    expect(await db.select().from(cronRun)).toEqual([]);
  });

  it("REQ-CRON-D-1: a wrong credential answers 401 and runs nothing", async () => {
    process.env.CRON_SECRET = "secret-1";
    await seedAuthRows();
    const before = await surviving();

    for (const headers of [
      { authorization: "Bearer wrong" },
      { "x-cron-secret": "wrong" },
      {},
    ]) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const response = await GET(
        request("/api/cron/auth-maintenance", headers),
      );
      expect(response.status).toBe(401);
      // oxlint-disable-next-line eslint/no-await-in-loop
      await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    }

    expect(await surviving()).toEqual(before);
    expect(await db.select().from(cronRun)).toEqual([]);
  });
});

describe("cron dispatch: a run", () => {
  it.each([
    ["a bearer token", { authorization: "Bearer secret-1" }],
    ["the x-cron-secret header", { "x-cron-secret": "secret-1" }],
  ])(
    "REQ-CRON-D-2: with %s auth-maintenance deletes the expired rows only, answers the counts and records the heartbeat",
    async (_name, headers) => {
      process.env.CRON_SECRET = "secret-1";
      await seedAuthRows();

      const response = await GET(
        request("/api/cron/auth-maintenance", headers),
      );

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        deletedSessions: 1,
        deletedVerifications: 2,
      });
      expect(await surviving()).toEqual({
        sessions: ["session-live"],
        verifications: ["verification-live"],
      });
      const [run] = await db.select().from(cronRun);
      expect(run).toMatchObject({
        job: "auth-maintenance",
        lastStatus: "ok",
        consecutiveFailures: 0,
      });
    },
  );
});

describe("cron dispatch: certificate-drift and storage", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "secret-1";
    delete process.env.R2_ACCOUNT_ID;
    delete process.env.R2_ENDPOINT;
    Object.assign(process.env, {
      R2_ACCESS_KEY_ID: "key",
      R2_SECRET_ACCESS_KEY: "secret",
      R2_BUCKET_NAME: "documents",
      R2_MEDIA_BUCKET_NAME: "media",
    });
  });

  function drift() {
    return GET(
      request("/api/cron/certificate-drift", {
        authorization: "Bearer secret-1",
      }),
    );
  }

  it("REQ-CRON-D-4: production without storage fails the run (and records it) instead of reporting a clean empty run", async () => {
    process.env.NODE_ENV = "production";

    const response = await drift();

    expect(response.status).toBe(500);
    const [run] = await db.select().from(cronRun);
    expect(run).toMatchObject({
      job: "certificate-drift",
      lastStatus: "error",
    });
  });

  it("REQ-CRON-D-4: production with only R2_ENDPOINT (the self-hosted stack) runs the check", async () => {
    process.env.NODE_ENV = "production";
    process.env.R2_ENDPOINT = "http://s3:7070";

    const response = await drift();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ checked: 0 });
    const [run] = await db.select().from(cronRun);
    expect(run?.lastStatus).toBe("ok");
  });

  it("REQ-CRON-D-4: development without storage skips with an empty result", async () => {
    process.env.NODE_ENV = "development";

    const response = await drift();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ checked: 0 });
  });
});

const ZONES_AROUND_THE_WORLD = [
  "Pacific/Pago_Pago",
  "Pacific/Honolulu",
  "America/Los_Angeles",
  "America/Montreal",
  "America/Sao_Paulo",
  "UTC",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Pacific/Auckland",
  "Pacific/Kiritimati",
];

function zonePastSixOClock(now: Date): string {
  const zone = ZONES_AROUND_THE_WORLD.find((candidate) => {
    const { hour } = getLabClock(now, candidate);
    return hour >= 7 && hour <= 22;
  });
  if (!zone) throw new Error("no zone between 07:00 and 22:00");
  return zone;
}

async function seedDigestLab() {
  const timeZone = zonePastSixOClock(new Date());
  const lab = await seedBillingLab("lab-alias");
  await db
    .update(organization)
    .set({ timeZone })
    .where(eq(organization.id, lab.orgId));
  await db
    .update(asset)
    .set({
      nextCalibrationDate: addCalendarDays(
        labToday(new Date(), timeZone),
        5,
        timeZone,
      ),
    })
    .where(eq(asset.id, lab.assetId));
  await db.insert(user).values({
    id: "portal-alias",
    name: "Portal",
    email: "portal-alias@cliente.test",
  });
  await db.insert(member).values({
    id: "member-portal-alias",
    organizationId: lab.clientOrgId,
    userId: "portal-alias",
    role: "client_user",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  });
  await db.insert(notificationPreference).values({
    userId: "portal-alias",
    preferences: DEFAULT_NOTIFICATION_PREFERENCES,
    emailEnabled: true,
    digestFrequency: "DAILY",
  });
  return lab;
}

function deprecationLines() {
  return vi
    .mocked(console.error)
    .mock.calls.map((call) => String(call[0]))
    .filter((line) => line.includes("cron_alias_deprecated"));
}

describe("cron dispatch: the deprecated scheduled-e-mail paths", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "secret-1";
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.RESEND_FROM_EMAIL = "noreply@calibrafacil.com";
    sendMock.mockReset();
    sendMock.mockResolvedValue({ ok: true });
  });

  it("REQ-CRON-D-5: an alias call runs scheduled-emails and sends, and a second alias call the same local day does not", async () => {
    const lab = await seedDigestLab();

    const unauthorized = await GET(request("/api/cron/notifications"));
    expect(unauthorized.status).toBe(401);
    expect(deprecationLines()).toEqual([]);

    const first = await GET(
      request("/api/cron/notifications", { authorization: "Bearer secret-1" }),
    );
    expect(first.status).toBe(200);
    const firstBody: unknown = await first.json();
    expect(firstBody).toMatchObject({
      failures: 0,
      runs: [
        {
          organizationId: lab.orgId,
          recipe: "compliance-reminders",
          outcome: "completed",
        },
        {
          organizationId: lab.orgId,
          recipe: "portal-digest",
          outcome: "completed",
        },
      ],
    });
    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(Object(sendMock.mock.calls[0]?.[0]).to).toBe(
      "portal-alias@cliente.test",
    );

    const second = await GET(
      request("/api/cron/portal-digest", { authorization: "Bearer secret-1" }),
    );
    expect(second.status).toBe(200);
    await expect(second.json()).resolves.toMatchObject({
      runs: [],
      failures: 0,
    });
    expect(sendMock).toHaveBeenCalledTimes(1);

    expect(
      (await db.select().from(scheduledEmailRun)).map((run) => [
        run.recipe,
        run.attempts,
        run.completedAt !== null,
      ]),
    ).toEqual([
      ["compliance-reminders", 1, true],
      ["portal-digest", 1, true],
    ]);
    expect(
      (await db.select().from(cronRun)).map((run) => [run.job, run.lastStatus]),
    ).toEqual([["scheduled-emails", "ok"]]);
    const lines = deprecationLines().map((line) => JSON.parse(line));
    expect(lines).toEqual([
      expect.objectContaining({
        level: "warn",
        path: "/api/cron/notifications",
        use: "/api/cron/scheduled-emails",
      }),
      expect.objectContaining({
        level: "warn",
        path: "/api/cron/portal-digest",
        use: "/api/cron/scheduled-emails",
      }),
    ]);
  });
});
