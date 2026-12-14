import { beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { organization, scheduledEmailRun } from "@calibra-facil/db/schema";
import { processScheduledEmails } from "@calibra-facil/jobs-core/scheduled";
import { db, truncateAll } from "../test/integration/db";
import { envAsApplicationRole } from "../test/integration/application-role";
import { seedScheduledOrg } from "../test/integration/seed-scheduled";

type Call = { recipe: string; organizationId: string; localDay: string };

function recorder(calls: Call[], failing: Set<string> = new Set()) {
  const run =
    (recipe: string) =>
    async (lab: { organizationId: string }, context: { localDay: string }) => {
      calls.push({
        recipe,
        organizationId: lab.organizationId,
        localDay: context.localDay,
      });
      if (failing.has(`${recipe}|${lab.organizationId}`)) {
        throw new Error(`${recipe} refused`);
      }
    };
  return {
    "compliance-reminders": run("compliance-reminders"),
    "portal-digest": run("portal-digest"),
  };
}

async function labIn(orgId: string, timeZone: string) {
  await seedScheduledOrg({ orgId });
  await db
    .update(organization)
    .set({ timeZone })
    .where(eq(organization.id, orgId));
}

async function storedRuns() {
  const rows = await db
    .select({
      organizationId: scheduledEmailRun.organizationId,
      recipe: scheduledEmailRun.recipe,
      localDay: scheduledEmailRun.localDay,
      timeZone: scheduledEmailRun.timeZone,
      completedAt: scheduledEmailRun.completedAt,
      claimedUntil: scheduledEmailRun.claimedUntil,
      attempts: scheduledEmailRun.attempts,
      lastError: scheduledEmailRun.lastError,
    })
    .from(scheduledEmailRun)
    .orderBy(
      scheduledEmailRun.organizationId,
      scheduledEmailRun.recipe,
      scheduledEmailRun.localDay,
    );
  return rows.map((row) => ({
    ...row,
    localDay: row.localDay.toISOString().slice(0, 10),
    completed: row.completedAt !== null,
    claimed: row.claimedUntil !== null,
  }));
}

describe("scheduled e-mails: one hourly tick, each laboratory at its local hour (REQ-SCHED-INT)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-SCHED-INT-1: at one instant each laboratory runs the recipes its own clock has reached", async () => {
    await labIn("lab-sp", "America/Sao_Paulo");
    await labIn("lab-mtl", "America/Montreal");
    await labIn("lab-kol", "Asia/Kolkata");
    await labIn("lab-akl", "Pacific/Auckland");
    const calls: Call[] = [];

    const result = await processScheduledEmails(envAsApplicationRole(), {
      now: new Date("2026-06-01T08:00:00Z"),
      runners: recorder(calls),
    });

    expect(calls).toEqual([
      {
        recipe: "compliance-reminders",
        organizationId: "lab-akl",
        localDay: "2026-06-01",
      },
      {
        recipe: "portal-digest",
        organizationId: "lab-akl",
        localDay: "2026-06-01",
      },
      {
        recipe: "compliance-reminders",
        organizationId: "lab-kol",
        localDay: "2026-06-01",
      },
      {
        recipe: "portal-digest",
        organizationId: "lab-kol",
        localDay: "2026-06-01",
      },
      {
        recipe: "compliance-reminders",
        organizationId: "lab-sp",
        localDay: "2026-06-01",
      },
    ]);
    expect(result).toMatchObject({ laboratories: 4, due: 5, failures: 0 });
    expect(
      (await storedRuns()).map((run) => [
        run.organizationId,
        run.recipe,
        run.localDay,
        run.timeZone,
        run.completed,
      ]),
    ).toEqual([
      [
        "lab-akl",
        "compliance-reminders",
        "2026-06-01",
        "Pacific/Auckland",
        true,
      ],
      ["lab-akl", "portal-digest", "2026-06-01", "Pacific/Auckland", true],
      ["lab-kol", "compliance-reminders", "2026-06-01", "Asia/Kolkata", true],
      ["lab-kol", "portal-digest", "2026-06-01", "Asia/Kolkata", true],
      [
        "lab-sp",
        "compliance-reminders",
        "2026-06-01",
        "America/Sao_Paulo",
        true,
      ],
    ]);

    const later = await processScheduledEmails(envAsApplicationRole(), {
      now: new Date("2026-06-01T10:00:00Z"),
      runners: recorder(calls),
    });
    expect(
      later.runs.map((run) => `${run.organizationId}|${run.recipe}`),
    ).toEqual([
      "lab-mtl|compliance-reminders",
      "lab-mtl|portal-digest",
      "lab-sp|portal-digest",
    ]);
  });

  it("REQ-SCHED-INT-2: a doubled or retried tick never sends twice, and the next local day sends again", async () => {
    await labIn("lab-sp", "America/Sao_Paulo");
    const calls: Call[] = [];
    const env = envAsApplicationRole();
    const now = new Date("2026-06-01T09:00:00Z");

    await Promise.all([
      processScheduledEmails(env, { now, runners: recorder(calls) }),
      processScheduledEmails(env, { now, runners: recorder(calls) }),
    ]);
    await processScheduledEmails(env, {
      now: new Date("2026-06-01T10:00:00Z"),
      runners: recorder(calls),
    });
    expect(calls.map((call) => call.recipe).sort()).toEqual([
      "compliance-reminders",
      "portal-digest",
    ]);

    await processScheduledEmails(env, {
      now: new Date("2026-06-02T09:00:00Z"),
      runners: recorder(calls),
    });
    expect(
      calls.map((call) => `${call.recipe}|${call.localDay}`).sort(),
    ).toEqual([
      "compliance-reminders|2026-06-01",
      "compliance-reminders|2026-06-02",
      "portal-digest|2026-06-01",
      "portal-digest|2026-06-02",
    ]);
  });

  it("REQ-SCHED-INT-3: a failed run is released, recorded and retried by the next tick of the same day", async () => {
    await labIn("lab-sp", "America/Sao_Paulo");
    const env = envAsApplicationRole();
    const calls: Call[] = [];

    const failed = await processScheduledEmails(env, {
      now: new Date("2026-06-01T09:00:00Z"),
      runners: recorder(calls, new Set(["portal-digest|lab-sp"])),
    });
    expect(failed.failures).toBe(1);
    const afterFailure = await storedRuns();
    expect(
      afterFailure.map((run) => [
        run.recipe,
        run.completed,
        run.claimed,
        run.lastError,
      ]),
    ).toEqual([
      ["compliance-reminders", true, false, null],
      ["portal-digest", false, false, "portal-digest refused"],
    ]);

    const retried = await processScheduledEmails(env, {
      now: new Date("2026-06-01T10:00:00Z"),
      runners: recorder(calls),
    });
    expect(retried.failures).toBe(0);
    expect(calls.map((call) => call.recipe)).toEqual([
      "compliance-reminders",
      "portal-digest",
      "portal-digest",
    ]);
    expect(
      (await storedRuns()).map((run) => [
        run.recipe,
        run.completed,
        run.attempts,
        run.lastError,
      ]),
    ).toEqual([
      ["compliance-reminders", true, 1, null],
      ["portal-digest", true, 2, null],
    ]);
  });

  it("REQ-SCHED-INT-4: a run still holding its claim is not started again, and an expired claim is taken over", async () => {
    await labIn("lab-sp", "America/Sao_Paulo");
    const env = envAsApplicationRole();
    await db.insert(scheduledEmailRun).values([
      {
        organizationId: "lab-sp",
        recipe: "compliance-reminders",
        localDay: new Date("2026-06-01T00:00:00Z"),
        timeZone: "America/Sao_Paulo",
        claimedUntil: sql`now() + interval '10 minutes'`,
      },
      {
        organizationId: "lab-sp",
        recipe: "portal-digest",
        localDay: new Date("2026-06-01T00:00:00Z"),
        timeZone: "America/Sao_Paulo",
        claimedUntil: sql`now() - interval '1 minute'`,
      },
    ]);
    const calls: Call[] = [];

    await processScheduledEmails(env, {
      now: new Date("2026-06-01T09:00:00Z"),
      runners: recorder(calls),
    });

    expect(calls.map((call) => call.recipe)).toEqual(["portal-digest"]);
  });

  it("REQ-SCHED-INT-5: a laboratory whose local hour has not come is not claimed", async () => {
    await labIn("lab-sp", "America/Sao_Paulo");
    await labIn("lab-mtl", "America/Montreal");
    const calls: Call[] = [];

    await processScheduledEmails(envAsApplicationRole(), {
      now: new Date("2026-06-01T08:00:00Z"),
      runners: recorder(calls),
    });

    expect(
      (await storedRuns()).map((run) => `${run.organizationId}|${run.recipe}`),
    ).toEqual(["lab-sp|compliance-reminders"]);
    expect(calls.map((call) => call.organizationId)).toEqual(["lab-sp"]);
  });
});
