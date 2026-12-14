import { beforeEach, describe, expect, it } from "vitest";
import { financeOverviewRouter } from "./overview";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  customer,
  organization,
} from "@calibra-facil/db/schema";
import { inArray } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedClientOrg(clientOrgId: string): Promise<void> {
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: clientOrgId,
      name: `Client ${clientOrgId}`,
      slug: clientOrgId,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      type: "CLIENT",
      status: "ACTIVE",
    }),
  );
}

async function seedCustomer(params: {
  labOrgId: string;
  clientOrgId: string;
  name?: string;
}): Promise<number> {
  await seedClientOrg(params.clientOrgId);

  const [row] = await db
    .insert(customer)
    .values({
      name: params.name ?? `Customer of ${params.labOrgId}`,
      labOrganizationId: params.labOrgId,
      authOrganizationId: params.clientOrgId,
    })
    .returning({ id: customer.id });

  if (!row) throw new Error("seedCustomer: insert failed");
  return row.id;
}

async function seedBillingDocument(params: {
  orgId: string;
  unitId: number;
  customerId: number;
  createdBy: string;
  status?: "DRAFT" | "ISSUED" | "PAID" | "OVERDUE";
  exportStatus?: "NOT_EXPORTED" | "EXPORTED" | "FAILED";
  totalCents?: number;
}): Promise<{ id: number; publicId: string }> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(billingDocument)
      .values({
        organizationId: params.orgId,
        unitId: params.unitId,
        customerId: params.customerId,
        status: params.status ?? "DRAFT",
        ...(params.exportStatus ? { exportStatus: params.exportStatus } : {}),
        dueDate: new Date("2026-12-31T00:00:00.000Z"),
        currency: "BRL",
        subtotalCents: params.totalCents ?? 100_00,
        discountCents: 0,
        totalCents: params.totalCents ?? 100_00,
        createdBy: params.createdBy,
        updatedBy: params.createdBy,
      })
      .returning({
        id: billingDocument.id,
        publicId: billingDocument.publicId,
      }),
  );

  if (!row) throw new Error("seedBillingDocument: insert failed");
  return { id: row.id, publicId: row.publicId };
}

describe("financeOverviewRouter — real DB + real RBAC + feature gate", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-FINOVW-001: GET / returns only the authed org's financial totals — org B's documents excluded", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const custA = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a1",
      name: "Acme SP",
    });
    const custB = await seedCustomer({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b1",
      name: "Beta Industries",
    });

    await seedBillingDocument({
      orgId: orgA.orgId,
      unitId: orgA.unitId,
      customerId: custA,
      createdBy: orgA.userId,
      status: "DRAFT",
      totalCents: 50_00,
    });
    await seedBillingDocument({
      orgId: orgA.orgId,
      unitId: orgA.unitId,
      customerId: custA,
      createdBy: orgA.userId,
      status: "DRAFT",
      totalCents: 75_00,
    });

    await Promise.all([
      seedBillingDocument({
        orgId: orgB.orgId,
        unitId: orgB.unitId,
        customerId: custB,
        createdBy: orgB.userId,
        status: "DRAFT",
        totalCents: 200_00,
      }),
      seedBillingDocument({
        orgId: orgB.orgId,
        unitId: orgB.unitId,
        customerId: custB,
        createdBy: orgB.userId,
        status: "DRAFT",
        totalCents: 200_00,
      }),
      seedBillingDocument({
        orgId: orgB.orgId,
        unitId: orgB.unitId,
        customerId: custB,
        createdBy: orgB.userId,
        status: "DRAFT",
        totalCents: 200_00,
      }),
    ]);

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await financeOverviewRouter.request("/", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.counts.draftDocuments).toBe(2);

    expect(body.recentDocuments).toHaveLength(2);

    const returnedIds: number[] = body.recentDocuments.map(
      (d: { id: number }) => d.id,
    );
    const dbRows = await db
      .select({
        id: billingDocument.id,
        organizationId: billingDocument.organizationId,
      })
      .from(billingDocument)
      .where(inArray(billingDocument.id, returnedIds));
    expect(dbRows).toHaveLength(2);
    for (const row of dbRows) {
      expect(row.organizationId).toBe(orgA.orgId);
    }

    expect(body.totals.openCents).toBe(0);
    expect(body.totals.receivedCents).toBe(0);
  });

  it("REQ-FINOVW-005: pendingExports counts issued documents awaiting export, not drafts", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const cust = await seedCustomer({
      labOrgId: org.orgId,
      clientOrgId: "client-a1",
    });
    const base = {
      orgId: org.orgId,
      unitId: org.unitId,
      customerId: cust,
      createdBy: org.userId,
    };

    await seedBillingDocument({ ...base, status: "DRAFT" });
    await seedBillingDocument({ ...base, status: "DRAFT" });
    await seedBillingDocument({ ...base, status: "ISSUED" });
    await seedBillingDocument({ ...base, status: "OVERDUE" });
    await seedBillingDocument({ ...base, status: "PAID" });
    await seedBillingDocument({
      ...base,
      status: "ISSUED",
      exportStatus: "EXPORTED",
    });
    await seedBillingDocument({
      ...base,
      status: "ISSUED",
      exportStatus: "FAILED",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await financeOverviewRouter.request("/", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.counts.draftDocuments).toBe(2);
    expect(body.pendingExports).toBe(3);
  });

  it("REQ-FINOVW-002: GET / as member → 403 (financial:read not granted to member role)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await financeOverviewRouter.request("/", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(403);
  });

  it("REQ-FINOVW-004: unauthenticated request → 401", async () => {
    logout();
    const res = await financeOverviewRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });
});
