import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { calibrationJob } from "@calibra-facil/db/schema";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import {
  seedExtraMember,
  seedJobForOrg,
} from "../../../../test/integration/tenant-refs";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { navCountsRouter } from "./nav-counts";

const JSON_HEADERS = { "content-type": "application/json" };

function navCounts(lists: readonly Record<string, unknown>[]) {
  return navCountsRouter.request("/nav-counts", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ lists }),
  });
}

describe("POST /api/dashboard/nav-counts", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("QA-047: answers every sidebar count in one request, with the list filters and the lab's own rows only", async () => {
    const a = await seedOrg({ orgId: "org-a", userId: "user-a" });
    const b = await seedOrg({ orgId: "org-b", userId: "user-b" });
    const own = await seedJobForOrg({
      orgId: "org-a",
      unitId: a.unitId,
      createdBy: "user-a",
    });
    await seedJobForOrg({
      orgId: "org-b",
      unitId: b.unitId,
      createdBy: "user-b",
    });
    await withStatusRepair((tx) =>
      tx
        .update(calibrationJob)
        .set({ status: "IN_PROGRESS", technicianId: "user-a" })
        .where(eq(calibrationJob.id, own.jobId)),
    );
    loginAs({ userId: "user-a", organizationId: "org-a" });

    const response = await navCounts([
      { list: "jobs", status: "IN_PROGRESS", mine: true },
      { list: "jobs", status: "IN_PROGRESS" },
      { list: "jobs", status: "REVIEW" },
      { list: "serviceOrders", status: "opened" },
      { list: "requests", status: "PENDING" },
      { list: "nonConformances", status: "open" },
      { list: "capas", status: "VERIFICATION" },
      { list: "methods", status: "PENDING_APPROVAL" },
    ]);

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.lists).toEqual([1, 1, 0, 0, 0, 0, 0, 0]);
    expect(body.stats).toMatchObject({
      overdueJobs: 0,
      expiringStandards: 0,
      capasOverdue: 0,
      ptPlanOverdue: 0,
      competencesPendingEvaluation: 0,
    });
    expect(body.stats.statusBreakdown).toEqual([
      { status: "IN_PROGRESS", count: 1 },
    ]);
  });

  it("counts mine against the signed-in member, not a technician id the client sends", async () => {
    const a = await seedOrg({ orgId: "org-a", userId: "user-a" });
    const own = await seedJobForOrg({
      orgId: "org-a",
      unitId: a.unitId,
      createdBy: "user-a",
    });
    await withStatusRepair((tx) =>
      tx
        .update(calibrationJob)
        .set({ status: "IN_PROGRESS", technicianId: "user-a" })
        .where(eq(calibrationJob.id, own.jobId)),
    );
    await seedExtraMember({ orgId: "org-a", userId: "user-c", role: "admin" });
    loginAs({ userId: "user-c", organizationId: "org-a" });

    const response = await navCounts([
      {
        list: "jobs",
        status: "IN_PROGRESS",
        mine: true,
        technicianId: "user-a",
      },
      { list: "jobs", status: "IN_PROGRESS" },
    ]);

    expect(response.status).toBe(200);
    expect((await response.json()).lists).toEqual([0, 1]);
  });

  it("refuses an anonymous caller and a malformed request", async () => {
    await seedOrg({ orgId: "org-a", userId: "user-a" });
    logout();
    expect((await navCounts([{ list: "jobs" }])).status).toBe(401);

    loginAs({ userId: "user-a", organizationId: "org-a" });
    expect((await navCounts([{ list: "invoices" }])).status).toBe(400);
  });
});
