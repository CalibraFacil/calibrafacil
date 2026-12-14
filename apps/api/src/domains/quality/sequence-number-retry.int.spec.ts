import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { correctiveAction, nonConformance } from "@calibra-facil/db/schema";
import { truncateAll } from "../../../test/integration/db";
import { seedOrg } from "../../../test/integration/seed";
import { createCorrectiveActionRecord } from "./corrective-actions";
import { createNonConformanceRecord } from "./non-conformances";
import { orgDb } from "../../lib/org-db";
import { withOrg } from "../../lib/org-context";

vi.mock("@calibra-facil/notifications", () => ({
  notify: vi.fn().mockResolvedValue(undefined),
}));

const CONCURRENT = 3;

function capaParams(orgId: string, userId: string, index: number) {
  return {
    organizationId: orgId,
    actorUserId: userId,
    source: "internal_audit" as const,
    title: `CAPA concorrente ${index}`,
    description: "Criação concorrente",
  };
}

function ncParams(index: number) {
  return {
    type: "work" as const,
    description: `NC concorrente ${index}`,
    detectedAt: new Date(),
  };
}

describe("sequential numbers under concurrent creators (P2-18d)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-18D-SEQ-1: concurrent CAPA creators through the org-scoped path all get distinct numbers", async () => {
    const org = await seedOrg({ orgId: "org-a" });
    const created = await Promise.all(
      Array.from({ length: CONCURRENT }, (_, index) =>
        orgDb(org.orgId).transaction((tx) =>
          createCorrectiveActionRecord(
            capaParams(org.orgId, org.userId, index),
            tx,
          ),
        ),
      ),
    );

    const numbers = created.map((row) => row.capaNumber);
    expect(new Set(numbers).size).toBe(CONCURRENT);
    const stored = await db
      .select({ id: correctiveAction.id })
      .from(correctiveAction)
      .where(eq(correctiveAction.organizationId, org.orgId));
    expect(stored).toHaveLength(CONCURRENT);
  });

  it("REQ-18D-SEQ-2: concurrent NC creators through the org-scoped path all get distinct numbers", async () => {
    const org = await seedOrg({ orgId: "org-a" });
    const created = await Promise.all(
      Array.from({ length: CONCURRENT }, (_, index) =>
        withOrg(org.orgId, { userId: org.userId, ipAddress: null }, (ctx) =>
          createNonConformanceRecord(ncParams(index), ctx),
        ),
      ),
    );

    const numbers = created.map((row) => row.ncNumber);
    expect(new Set(numbers).size).toBe(CONCURRENT);
    const stored = await db
      .select({ id: nonConformance.id })
      .from(nonConformance)
      .where(eq(nonConformance.organizationId, org.orgId));
    expect(stored).toHaveLength(CONCURRENT);
  });

  it("REQ-18D-SEQ-3: both libs retry the same way through the write door", async () => {
    const org = await seedOrg({ orgId: "org-a" });
    const actor = { userId: org.userId, ipAddress: null };
    const capas = await Promise.all(
      Array.from({ length: CONCURRENT }, (_, index) =>
        withOrg(org.orgId, actor, (ctx) =>
          createCorrectiveActionRecord(
            capaParams(org.orgId, org.userId, index),
            ctx.o,
          ),
        ),
      ),
    );
    const ncs = await Promise.all(
      Array.from({ length: CONCURRENT }, (_, index) =>
        withOrg(org.orgId, actor, (ctx) =>
          createNonConformanceRecord(ncParams(index), ctx),
        ),
      ),
    );

    expect(new Set(capas.map((row) => row.capaNumber)).size).toBe(CONCURRENT);
    expect(new Set(ncs.map((row) => row.ncNumber)).size).toBe(CONCURRENT);
  });
});
