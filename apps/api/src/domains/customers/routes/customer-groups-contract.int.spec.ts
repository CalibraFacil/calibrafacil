import { beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { customerGroupEndpoints } from "@calibra-facil/contracts";
import { db } from "@calibra-facil/db";
import {
  customer,
  customerGroup,
  customerPortalAccess,
  organization,
} from "@calibra-facil/db/schema";
import { eq, inArray } from "drizzle-orm";
import { customerGroupsRouter } from "./customer-groups";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import {
  seedPortalAccess,
  seedPortalInvitation,
  seedPortalUser,
} from "../../../../test/integration/identity-fixtures";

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

async function seedClientOrg(id: string) {
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id,
      name: `Client ${id}`,
      slug: id,
      type: "CLIENT",
      status: "ACTIVE",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    }),
  );
}

async function seedLab() {
  const org = await seedOrg({ orgId: "org-groups-contract", role: "admin" });
  loginAs({ userId: org.userId, organizationId: org.orgId });
  const groupOrgId = "client-group-contract";
  await seedClientOrg(groupOrgId);
  const customerId = await seedCustomer({
    labOrganizationId: org.orgId,
    authOrganizationId: "client-groups-contract-branch",
    name: "Filial Um",
    taxId: "12.345.678/0001-90",
  });
  const [group] = await db
    .insert(customerGroup)
    .values({
      name: "Rede Contrato",
      authOrganizationId: groupOrgId,
      labOrganizationId: org.orgId,
    })
    .returning({ id: customerGroup.id });
  if (!group) throw new Error("seedLab: group insert failed");

  const manager = await seedPortalUser(
    "portal-user-groups-contract",
    "gestora@rede.test",
  );
  await seedPortalAccess({
    labOrganizationId: org.orgId,
    portalUserId: manager.id,
    customerGroupId: group.id,
  });
  const former = await seedPortalUser(
    "portal-user-groups-former",
    "antiga@rede.test",
  );
  const formerAccess = await seedPortalAccess({
    labOrganizationId: org.orgId,
    portalUserId: former.id,
    customerGroupId: group.id,
  });
  await db
    .update(customerPortalAccess)
    .set({ status: "revoked", revokedAt: new Date("2026-01-03T00:00:00.000Z") })
    .where(eq(customerPortalAccess.id, formerAccess));
  const branchUser = await seedPortalUser(
    "portal-user-groups-branch",
    "filial@rede.test",
  );
  await seedPortalAccess({
    labOrganizationId: org.orgId,
    portalUserId: branchUser.id,
    customerId,
  });
  await seedPortalInvitation({
    id: "invitation-groups-contract",
    labOrganizationId: org.orgId,
    email: "convidado@rede.test",
    invitedByUserId: org.userId,
    customerGroupId: group.id,
  });
  await seedPortalInvitation({
    id: "invitation-groups-branch",
    labOrganizationId: org.orgId,
    email: "convidado-filial@rede.test",
    invitedByUserId: org.userId,
    customerId,
  });
  return { org, groupId: group.id, customerId };
}

describe("customer-groups endpoints: real responses honor the definitions' response schemas", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("list and get", async () => {
    const { groupId } = await seedLab();

    const list = await parsedBody(
      await customerGroupsRouter.request("/"),
      customerGroupEndpoints.list.response,
    );
    expect(list.data).toMatchObject([
      { name: "Rede Contrato", branchCount: 0 },
    ]);

    const detail = await parsedBody(
      await customerGroupsRouter.request(`/${groupId}`),
      customerGroupEndpoints.get.response,
    );
    expect(detail.branches).toEqual([]);
  });

  it("list counts the units linked to each group", async () => {
    const { org, groupId, customerId } = await seedLab();
    const secondId = await seedCustomer({
      labOrganizationId: org.orgId,
      authOrganizationId: "client-groups-contract-branch-2",
      name: "Filial Dois",
    });
    await seedClientOrg("client-group-empty");
    const [emptyGroup] = await db
      .insert(customerGroup)
      .values({
        name: "Rede Vazia",
        authOrganizationId: "client-group-empty",
        labOrganizationId: org.orgId,
      })
      .returning({ id: customerGroup.id });
    if (!emptyGroup) throw new Error("empty group insert failed");
    await db
      .update(customer)
      .set({ groupId })
      .where(inArray(customer.id, [customerId, secondId]));

    const list = await parsedBody(
      await customerGroupsRouter.request("/"),
      customerGroupEndpoints.list.response,
    );
    const counts = Object.fromEntries(
      list.data.map((row) => [row.name, row.branchCount]),
    );
    expect(counts).toEqual({ "Rede Contrato": 2, "Rede Vazia": 0 });
  });

  it("addBranch and removeBranch answer success and move the customer in and out of the group", async () => {
    const { groupId, customerId } = await seedLab();

    await parsedBody(
      await customerGroupsRouter.request(`/${groupId}/branches`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ customerId }),
      }),
      customerGroupEndpoints.addBranch.response,
    );

    const detail = await parsedBody(
      await customerGroupsRouter.request(`/${groupId}`),
      customerGroupEndpoints.get.response,
    );
    expect(detail.branches).toMatchObject([
      { id: customerId, name: "Filial Um", total: 0, overdue: 0, dueSoon: 0 },
    ]);

    await parsedBody(
      await customerGroupsRouter.request(`/${groupId}/branches/${customerId}`, {
        method: "DELETE",
      }),
      customerGroupEndpoints.removeBranch.response,
    );
    const [row] = await db
      .select({ groupId: customer.groupId })
      .from(customer)
      .where(eq(customer.id, customerId));
    expect(row?.groupId).toBeNull();
  });

  it("listMembers and listInvitations answer the group's portal users and invitations, never a revoked access or a branch's own", async () => {
    const { groupId } = await seedLab();

    const members = await parsedBody(
      await customerGroupsRouter.request(`/${groupId}/members`),
      customerGroupEndpoints.listMembers.response,
    );
    expect(members.map((row) => row.userEmail)).toEqual(["gestora@rede.test"]);

    const invitations = await parsedBody(
      await customerGroupsRouter.request(`/${groupId}/invitations`),
      customerGroupEndpoints.listInvitations.response,
    );
    expect(invitations.map((row) => row.email)).toEqual([
      "convidado@rede.test",
    ]);
  });

  it("a group of another laboratory is not served, whichever endpoint asks", async () => {
    await seedLab();
    const other = await seedOrg({ orgId: "org-groups-other", role: "admin" });
    await seedClientOrg("client-group-other");
    const [foreign] = await db
      .insert(customerGroup)
      .values({
        name: "Rede Alheia",
        authOrganizationId: "client-group-other",
        labOrganizationId: other.orgId,
      })
      .returning({ id: customerGroup.id });
    if (!foreign) throw new Error("foreign group insert failed");

    for (const path of ["", "/members", "/invitations"]) {
      const response = await customerGroupsRouter.request(
        `/${foreign.id}${path}`,
      );
      expect([400, 404], path).toContain(response.status);
    }
  });
});
