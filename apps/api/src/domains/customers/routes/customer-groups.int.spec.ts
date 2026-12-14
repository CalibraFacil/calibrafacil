import { beforeEach, describe, expect, it, vi } from "vitest";
import { customerGroupsRouter } from "./customer-groups";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  customer,
  customerAuditLog,
  customerGroup,
  customerPortalAccess,
  organization,
  portalInvitation,
} from "@calibra-facil/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import {
  seedPortalAccess,
  seedPortalUser,
} from "../../../../test/integration/identity-fixtures";

const invitationMail = vi.hoisted(() => ({
  sendPortalInvitation: vi.fn(async () => undefined),
}));
vi.mock("../portal-invitation-mail", () => invitationMail);

const JSON_HEADERS = { "content-type": "application/json" };

async function seedGroup(params: {
  labOrgId: string;
  name: string;
}): Promise<number> {
  const [row] = await db
    .insert(customerGroup)
    .values({
      name: params.name,
      labOrganizationId: params.labOrgId,
    })
    .returning({ id: customerGroup.id });

  if (!row) throw new Error("seedGroup: insert failed");
  return row.id;
}

async function seedCustomer(params: {
  labOrgId: string;
  name: string;
}): Promise<number> {
  const [row] = await db
    .insert(customer)
    .values({
      name: params.name,
      labOrganizationId: params.labOrgId,
    })
    .returning({ id: customer.id });

  if (!row) throw new Error("seedCustomer: insert failed");
  return row.id;
}

async function seedInstrument(params: {
  unitId: number;
  customerId: number;
  tag: string;
  days: number;
}): Promise<void> {
  await db
    .insert(assetType)
    .values({ name: "Instrumento", slug: "cg-fixture-type", definition: [] })
    .onConflictDoNothing();
  const [type] = await db
    .select({ id: assetType.id })
    .from(assetType)
    .where(eq(assetType.slug, "cg-fixture-type"));
  await withStatusRepair((tx) =>
    tx.insert(asset).values({
      unitId: params.unitId,
      customerId: params.customerId,
      labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${params.customerId})`,
      assetTypeId: type?.id ?? 0,
      name: `Instrumento ${params.tag}`,
      serialNumber: `SN-${params.tag}`,
      tag: params.tag,
      status: "ACTIVE",
      nextCalibrationDate: new Date(
        Date.now() + params.days * 24 * 60 * 60 * 1000,
      ),
    }),
  );
}

describe("customerGroupsRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
    vi.clearAllMocks();
  });

  it("REQ-CG-001: GET / returns only the authed lab org's groups (tenant read isolation)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    await seedGroup({
      labOrgId: orgA.orgId,
      name: "Rede A",
    });
    await seedGroup({
      labOrgId: orgB.orgId,
      name: "Rede B",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await customerGroupsRouter.request("/", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const names = body.data.map((g: { name: string }) => g.name);
    expect(names).toContain("Rede A");
    expect(names).not.toContain("Rede B");
    expect(body.data).toHaveLength(1);
  });

  it("REQ-CG-002a: POST /:id/branches as role=member -> 403 (client:update denied by real guard)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    const groupId = await seedGroup({
      labOrgId: org.orgId,
      name: "Rede A",
    });
    const customerId = await seedCustomer({
      labOrgId: org.orgId,
      name: "Filial A",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await customerGroupsRouter.request(`/${groupId}/branches`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ customerId }),
    });

    expect(res.status).toBe(403);

    const [after] = await db
      .select({ groupId: customer.groupId })
      .from(customer)
      .where(eq(customer.id, customerId));
    expect(after?.groupId).toBeNull();
  });

  it("REQ-CG-002b: POST /:id/branches as admin -> 200, branch persisted + audit logged", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const groupId = await seedGroup({
      labOrgId: org.orgId,
      name: "Rede A",
    });
    const customerId = await seedCustomer({
      labOrgId: org.orgId,
      name: "Filial A",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await customerGroupsRouter.request(`/${groupId}/branches`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ customerId }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);

    const [after] = await db
      .select({ groupId: customer.groupId })
      .from(customer)
      .where(eq(customer.id, customerId));
    expect(after?.groupId).toBe(groupId);

    const audit = await db
      .select()
      .from(customerAuditLog)
      .where(eq(customerAuditLog.customerId, customerId));
    expect(audit).toHaveLength(1);
    expect(audit[0]?.action).toBe("group_assignment");
    expect(audit[0]?.performedBy).toBe(org.userId);
  });

  it("REQ-CG-003: POST /:id/branches against another org's group -> 404, no cross-tenant write", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const bGroupId = await seedGroup({
      labOrgId: orgB.orgId,
      name: "Rede B",
    });
    const aCustomerId = await seedCustomer({
      labOrgId: orgA.orgId,
      name: "Filial A",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await customerGroupsRouter.request(`/${bGroupId}/branches`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ customerId: aCustomerId }),
    });

    expect(res.status).toBe(404);

    const [after] = await db
      .select({ groupId: customer.groupId })
      .from(customer)
      .where(eq(customer.id, aCustomerId));
    expect(after?.groupId).toBeNull();
    const audit = await db
      .select()
      .from(customerAuditLog)
      .where(eq(customerAuditLog.customerId, aCustomerId));
    expect(audit).toHaveLength(0);
  });

  it("REQ-CG-004: GET / unauthenticated -> 401", async () => {
    logout();
    const res = await customerGroupsRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });

  it("REQ-CG-005: POST /:id/branches then GET /:id round-trips the assigned branch", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const groupId = await seedGroup({
      labOrgId: org.orgId,
      name: "Rede A",
    });
    const customerId = await seedCustomer({
      labOrgId: org.orgId,
      name: "Filial Matriz",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });

    const assignRes = await customerGroupsRouter.request(
      `/${groupId}/branches`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ customerId }),
      },
    );
    expect(assignRes.status).toBe(200);

    const detailRes = await customerGroupsRouter.request(`/${groupId}`, {
      headers: JSON_HEADERS,
    });
    expect(detailRes.status).toBe(200);
    const detail = await detailRes.json();
    expect(detail.name).toBe("Rede A");
    const branchNames = detail.branches.map((b: { name: string }) => b.name);
    expect(branchNames).toContain("Filial Matriz");

    const [persisted] = await db
      .select({ groupId: customer.groupId })
      .from(customer)
      .where(and(eq(customer.id, customerId), eq(customer.groupId, groupId)));
    expect(persisted?.groupId).toBe(groupId);
  });

  it("REQ-CG-006: POST / stores the group under the lab without a portal organization, and invites the manager onto the group when an e-mail is given", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await customerGroupsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ name: "Rede X", email: "QA@rede.com" }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    const [row] = await db
      .select()
      .from(customerGroup)
      .where(eq(customerGroup.id, body.id));
    expect(row).toMatchObject({
      name: "Rede X",
      labOrganizationId: org.orgId,
      authOrganizationId: null,
    });
    const clientOrgs = await db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.type, "CLIENT"));
    expect(clientOrgs).toEqual([]);
    const invitations = await db
      .select()
      .from(portalInvitation)
      .where(eq(portalInvitation.customerGroupId, body.id));
    expect(invitations).toEqual([
      expect.objectContaining({
        id: body.invitationId,
        labOrganizationId: org.orgId,
        customerId: null,
        email: "qa@rede.com",
        status: "pending",
        invitedByUserId: org.userId,
      }),
    ]);
    expect(invitationMail.sendPortalInvitation).toHaveBeenCalledWith({
      labOrganizationId: org.orgId,
      invitationId: body.invitationId,
      email: "qa@rede.com",
    });
  });

  it("REQ-CG-007: POST /:id/branches with another laboratory's customer -> 404, nothing assigned", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    const groupId = await seedGroup({
      labOrgId: orgA.orgId,
      name: "Rede A",
    });
    const foreign = await seedCustomer({
      labOrgId: orgB.orgId,
      name: "Filial B",
    });
    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });

    const res = await customerGroupsRouter.request(`/${groupId}/branches`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ customerId: foreign }),
    });

    expect(res.status).toBe(404);
    const [after] = await db
      .select({ groupId: customer.groupId })
      .from(customer)
      .where(eq(customer.id, foreign));
    expect(after?.groupId).toBeNull();
  });

  it("REQ-CG-008: GET /:id enriches each branch with its instrument counts (zeros when none), and another lab's group is 404", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    const groupId = await seedGroup({
      labOrgId: orgA.orgId,
      name: "Rede A",
    });
    const foreignGroup = await seedGroup({
      labOrgId: orgB.orgId,
      name: "Rede B",
    });
    const withAssets = await seedCustomer({
      labOrgId: orgA.orgId,
      name: "Unidade A",
    });
    const empty = await seedCustomer({
      labOrgId: orgA.orgId,
      name: "Unidade B",
    });
    await db
      .update(customer)
      .set({ groupId })
      .where(inArray(customer.id, [withAssets, empty]));
    for (const [tag, days] of [
      ["EQ-LATE", -5],
      ["EQ-SOON", 10],
      ["EQ-LATER", 300],
    ] as const) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await seedInstrument({
        unitId: orgA.unitId,
        customerId: withAssets,
        tag,
        days,
      });
    }
    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });

    const res = await customerGroupsRouter.request(`/${groupId}`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const byName = new Map<string, Record<string, number>>(
      body.branches.map((branch: { name: string }) => [branch.name, branch]),
    );
    expect(byName.get("Unidade A")).toMatchObject({
      total: 3,
      overdue: 1,
      dueSoon: 1,
    });
    expect(byName.get("Unidade B")).toMatchObject({
      total: 0,
      overdue: 0,
      dueSoon: 0,
    });
    const foreignRes = await customerGroupsRouter.request(`/${foreignGroup}`, {
      headers: JSON_HEADERS,
    });
    expect(foreignRes.status).toBe(404);
  });

  async function seedGroupAccess(
    labOrganizationId: string,
    customerGroupId: number,
    portalUserId: string,
  ): Promise<number> {
    await seedPortalUser(portalUserId, `${portalUserId}@rede.test`);
    return seedPortalAccess({
      labOrganizationId,
      portalUserId,
      customerGroupId,
    });
  }

  it("REQ-CG-009: GET /:id/members lists only the people with access to the lab's own group; another lab's group is 404", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    const groupId = await seedGroup({ labOrgId: orgA.orgId, name: "Rede A" });
    const foreignGroup = await seedGroup({
      labOrgId: orgB.orgId,
      name: "Rede B",
    });
    await seedGroupAccess(orgA.orgId, groupId, "qa-portal");
    await seedGroupAccess(orgB.orgId, foreignGroup, "other-portal");
    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });

    const res = await customerGroupsRouter.request(`/${groupId}/members`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.map((row: { userId: string }) => row.userId)).toEqual([
      "qa-portal",
    ]);
    expect(
      (
        await customerGroupsRouter.request(`/${foreignGroup}/members`, {
          headers: JSON_HEADERS,
        })
      ).status,
    ).toBe(404);
  });

  it("REQ-CG-009: POST /:id/invitations invites onto the group; another lab's group is 404 and nobody is invited", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    const groupId = await seedGroup({ labOrgId: orgA.orgId, name: "Rede A" });
    const foreignGroup = await seedGroup({
      labOrgId: orgB.orgId,
      name: "Rede B",
    });
    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const invite = (id: number) =>
      customerGroupsRouter.request(`/${id}/invitations`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ email: "qa@rede.com" }),
      });

    expect((await invite(foreignGroup)).status).toBe(404);
    expect(invitationMail.sendPortalInvitation).not.toHaveBeenCalled();
    expect(await db.select().from(portalInvitation)).toEqual([]);

    expect((await invite(groupId)).status).toBe(201);
    const invitations = await db.select().from(portalInvitation);
    expect(invitations).toEqual([
      expect.objectContaining({
        labOrganizationId: orgA.orgId,
        customerGroupId: groupId,
        email: "qa@rede.com",
        status: "pending",
      }),
    ]);
    expect(invitationMail.sendPortalInvitation).toHaveBeenCalledTimes(1);
  });

  it("REQ-CG-009: DELETE /:id/members/:memberId revokes the group's access and refuses another lab's access (404)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    const groupId = await seedGroup({ labOrgId: orgA.orgId, name: "Rede A" });
    const foreignGroup = await seedGroup({
      labOrgId: orgB.orgId,
      name: "Rede B",
    });
    const own = await seedGroupAccess(orgA.orgId, groupId, "qa-portal");
    const foreign = await seedGroupAccess(
      orgB.orgId,
      foreignGroup,
      "other-portal",
    );
    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const remove = (accessId: number) =>
      customerGroupsRouter.request(`/${groupId}/members/${accessId}`, {
        method: "DELETE",
      });
    const statusOf = async (accessId: number) =>
      (
        await db
          .select({ status: customerPortalAccess.status })
          .from(customerPortalAccess)
          .where(eq(customerPortalAccess.id, accessId))
      )[0]?.status;

    expect((await remove(foreign)).status).toBe(404);
    expect(await statusOf(foreign)).toBe("active");

    expect((await remove(own)).status).toBe(200);
    expect(await statusOf(own)).toBe("revoked");
  });
});
