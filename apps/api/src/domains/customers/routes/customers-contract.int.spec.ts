import { beforeEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import { customerEndpoints } from "@calibra-facil/contracts";
import { db } from "@calibra-facil/db";
import { asset, assetType, customer, service } from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import { customersRouter } from "./customers";
import { insertJobs } from "../../../../test/integration/job-fixtures";
import { seedAssetOotEvent } from "../../../../test/integration/oot-fixtures";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import {
  seedPortalAccess,
  seedPortalInvitation,
  seedPortalUser,
} from "../../../../test/integration/identity-fixtures";

vi.mock("../../../lib/background-jobs", () => ({
  enqueueBackgroundJob: vi.fn().mockResolvedValue({ messageId: "test-noop" }),
}));

const JSON_HEADERS = { "content-type": "application/json" };

async function parsedBody<TSchema extends z.ZodType>(
  response: Response,
  schema: TSchema,
  expectedStatus = 200,
): Promise<z.output<TSchema>> {
  const body: unknown = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(expectedStatus);
  const result = schema.safeParse(body);
  expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
  return schema.parse(body);
}

async function seedLab() {
  const org = await seedOrg({ orgId: "org-customers-contract", role: "admin" });
  loginAs({ userId: org.userId, organizationId: org.orgId });
  const customerId = await seedCustomer({
    labOrganizationId: org.orgId,
    name: "Cliente Contrato",
    taxId: "12.345.678/0001-90",
  });

  await seedPortalUser("portal-user-customers-contract", "portal@cliente.test");
  await seedPortalAccess({
    labOrganizationId: org.orgId,
    portalUserId: "portal-user-customers-contract",
    customerId,
  });
  await seedPortalInvitation({
    id: "invitation-customers-contract",
    labOrganizationId: org.orgId,
    customerId,
    email: "convidado@cliente.test",
    invitedByUserId: org.userId,
  });
  return { org, customerId };
}

describe("customers endpoints: real responses honor the definitions' response schemas", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("list and get", async () => {
    const { customerId } = await seedLab();

    const list = await parsedBody(
      await customersRouter.request("/?page=1&limit=20"),
      customerEndpoints.list.response,
    );
    expect(list.data.map((row) => row.name)).toEqual(["Cliente Contrato"]);

    const detail = await parsedBody(
      await customersRouter.request(`/${customerId}`),
      customerEndpoints.get.response,
    );
    expect(detail.financialSummary.openBalanceCents).toBe(0);
  });

  it("update and updateCompliance answer the stored row", async () => {
    const { customerId } = await seedLab();

    const updated = await parsedBody(
      await customersRouter.request(`/${customerId}`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          tradeName: "Contrato",
          address: { city: "Campinas", subdivision: "BR-SP" },
        }),
      }),
      customerEndpoints.update.response,
    );
    expect(updated.tradeName).toBe("Contrato");

    const compliance = await parsedBody(
      await customersRouter.request(`/${customerId}/compliance`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          compliance: { qualificationStatus: "qualified", notes: "ok" },
          reason: "Auditoria interna",
        }),
      }),
      customerEndpoints.updateCompliance.response,
    );
    expect(compliance.compliance?.qualificationStatus).toBe("qualified");
  });

  it("auditLog lists the entries the writes above leave", async () => {
    const { customerId } = await seedLab();
    await customersRouter.request(`/${customerId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ tradeName: "Auditado" }),
    });

    const log = await parsedBody(
      await customersRouter.request(`/${customerId}/audit-log`),
      customerEndpoints.auditLog.response,
    );

    expect(log.data.map((entry) => entry.action)).toContain("update");
    expect(log.pagination.page).toBe(1);
  });

  it("listMembers and listInvitations answer the portal users and their invitations", async () => {
    const { customerId } = await seedLab();

    const members = await parsedBody(
      await customersRouter.request(`/${customerId}/members`),
      customerEndpoints.listMembers.response,
    );
    expect(members.map((row) => row.userEmail)).toEqual([
      "portal@cliente.test",
    ]);

    const invitations = await parsedBody(
      await customersRouter.request(`/${customerId}/invitations`),
      customerEndpoints.listInvitations.response,
    );
    expect(invitations.map((row) => row.email)).toEqual([
      "convidado@cliente.test",
    ]);
  });

  it("ootEvents lists the customer's out-of-tolerance events with their assessment status", async () => {
    const { org, customerId } = await seedLab();
    const [type] = await db
      .insert(assetType)
      .values({
        name: "Balança",
        slug: "balanca-customers-contract",
        definition: [],
      })
      .returning({ id: assetType.id });
    const [assetRow] = await withStatusRepair((tx) =>
      tx
        .insert(asset)
        .values({
          unitId: org.unitId,
          customerId,
          labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${customerId})`,
          assetTypeId: type?.id ?? 0,
          name: "Balança A",
          serialNumber: "SN-CC",
          tag: "EQ-CC",
          status: "ACTIVE",
        })
        .returning({ id: asset.id }),
    );
    const [serviceRow] = await db
      .insert(service)
      .values({
        organizationId: org.orgId,
        unitId: org.unitId,
        name: "Calibração",
        isActive: true,
      })
      .returning({ id: service.id });
    const [job] = await insertJobs({
      jobId: "CAL-CC-1",
      certificateName: "CAL-CC-1",
      organizationId: org.orgId,
      unitId: org.unitId,
      customerId,
      assetId: assetRow?.id ?? 0,
      serviceId: serviceRow?.id ?? 0,
      createdBy: org.userId,
      status: "APPROVED",
      approvedAt: new Date("2026-01-10T10:00:00.000Z"),
      performedAt: new Date("2026-01-10T10:00:00.000Z"),
      methodSnapshot: {
        methodId: 1,
        methodName: "Erro de indicação",
        methodVersion: 1,
        dataFields: [],
        variableBindings: [],
        formulas: [],
        measurementModels: [],
        validations: [],
        uncertaintyParams: [],
      },
      results: {},
    });
    await seedAssetOotEvent({
      jobId: job?.id ?? 0,
      assetId: assetRow?.id ?? 0,
      customerId,
      labOrganizationId: org.orgId,
      detectedAt: new Date("2026-01-10T10:00:00.000Z"),
      actorUserId: org.userId,
    });

    const events = await parsedBody(
      await customersRouter.request(`/${customerId}/oot-events`),
      customerEndpoints.ootEvents.response,
    );

    expect(events.data).toHaveLength(1);
    expect(events.data[0]).toMatchObject({
      status: "OPEN",
      assetTag: "EQ-CC",
      jobIdentifier: "CAL-CC-1",
      assessmentDecision: null,
    });
  });

  it("a customer of another laboratory is not served, whichever endpoint asks", async () => {
    await seedLab();
    const other = await seedOrg({
      orgId: "org-customers-other",
      role: "admin",
    });
    const foreignId = await seedCustomer({
      labOrganizationId: other.orgId,
      name: "Cliente Alheio",
    });
    const [foreign] = await db
      .select({ id: customer.id })
      .from(customer)
      .where(eq(customer.id, foreignId));
    expect(foreign?.id).toBe(foreignId);

    const paths = ["", "/members", "/invitations", "/audit-log", "/oot-events"];
    for (const path of paths) {
      const response = await customersRouter.request(`/${foreignId}${path}`);
      expect([400, 404], path).toContain(response.status);
    }
  });
});
