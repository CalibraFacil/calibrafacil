import { beforeEach, describe, expect, it, vi } from "vitest";
import { customerGroupsRouter } from "./customer-groups";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  customer,
  customerAuditLog,
  customerGroup,
  member,
  organization,
  user,
} from "@calibra-facil/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg, seedPortalAsset } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const portalService = vi.hoisted(() => ({
  createClientOrganizationAsServiceOwner: vi.fn(async () => ({
    id: "group-org-new",
  })),
  createPortalInvitationAsService: vi.fn(async () => ({ id: "inv-1" })),
  cancelPortalInvitationAsService: vi.fn(async () => ({ success: true })),
  removePortalMemberAsService: vi.fn(async () => ({ success: true })),
  enforceClientPortalMembershipBoundary: vi.fn(async () => undefined),
}));
vi.mock("../portal-service-account", () => portalService);

const JSON_HEADERS = { "content-type": "application/json" };

async function seedGroup(params: {
  labOrgId: string;
  clientOrgId: string;
  name: string;
}): Promise<number> {
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: params.clientOrgId,
      name: `Group Client Org ${params.clientOrgId}`,
      slug: params.clientOrgId,
      type: "CLIENT",
      status: "ACTIVE",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    }),
  );

  const [row] = await db
    .insert(customerGroup)
    .values({
      name: params.name,
      authOrganizationId: params.clientOrgId,
      labOrganizationId: params.labOrgId,
    })
    .returning({ id: customerGroup.id });

  if (!row) throw new Error("seedGroup: insert failed");
  return row.id;
}

async function seedCustomer(params: {
  labOrgId: string;
  clientOrgId: string;
  name: string;
}): Promise<number> {
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: params.clientOrgId,
      name: `Customer Client Org ${params.clientOrgId}`,
      slug: params.clientOrgId,
      type: "CLIENT",
      status: "ACTIVE",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    }),
  );

  const [row] = await db
    .insert(customer)
    .values({
      name: params.name,
      authOrganizationId: params.clientOrgId,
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
      clientOrgId: "client-a-grp",
      name: "Rede A",
    });
    await seedGroup({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b-grp",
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
      clientOrgId: "client-a-grp",
      name: "Rede A",
    });
    const customerId = await seedCustomer({
      labOrgId: org.orgId,
      clientOrgId: "client-a-branch",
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
      clientOrgId: "client-a-grp",
      name: "Rede A",
    });
    const customerId = await seedCustomer({
      labOrgId: org.orgId,
      clientOrgId: "client-a-branch",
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
      clientOrgId: "client-b-grp",
      name: "Rede B",
    });
    const aCustomerId = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a-branch",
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
      clientOrgId: "client-a-grp",
      name: "Rede A",
    });
    const customerId = await seedCustomer({
      labOrgId: org.orgId,
      clientOrgId: "client-a-branch",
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

  it("REQ-CG-006: POST / stores the group under the lab with the organization the identity service created, and invites the manager when an e-mail is given", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    await withStatusRepair((tx) =>
      tx.insert(organization).values({
        id: "group-org-new",
        name: "Rede X",
        slug: "group-org-new",
        type: "CLIENT",
        status: "ACTIVE",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      }),
    );
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const post = (body: unknown) =>
      customerGroupsRouter.request("/", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
      });

    const res = await post({ name: "Rede X", email: "qa@rede.com" });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({ name: "Rede X", invitationId: "inv-1" });
    const [row] = await db
      .select()
      .from(customerGroup)
      .where(eq(customerGroup.id, body.id));
    expect(row).toMatchObject({
      name: "Rede X",
      labOrganizationId: org.orgId,
      authOrganizationId: "group-org-new",
    });
    expect(portalService.createPortalInvitationAsService).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "qa@rede.com",
        organizationId: "group-org-new",
      }),
    );
  });

  it("REQ-CG-007: POST /:id/branches with another laboratory's customer -> 404, nothing assigned", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    const groupId = await seedGroup({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a-grp",
      name: "Rede A",
    });
    const foreign = await seedCustomer({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b-branch",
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
      clientOrgId: "client-a-grp",
      name: "Rede A",
    });
    const foreignGroup = await seedGroup({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b-grp",
      name: "Rede B",
    });
    const withAssets = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a-1",
      name: "Unidade A",
    });
    const empty = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a-2",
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

  async function seedGroupMember(
    clientOrgId: string,
    userId: string,
    role: string,
  ) {
    await db.insert(user).values({
      id: userId,
      name: `User ${userId}`,
      email: `${userId}@rede.test`,
    });
    await db.insert(member).values({
      id: `member-${userId}`,
      organizationId: clientOrgId,
      userId,
      role,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });
  }

  it("REQ-CG-009: GET /:id/members lists only portal members of the lab's own group; another lab's group is 404", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    const groupId = await seedGroup({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a-grp",
      name: "Rede A",
    });
    const foreignGroup = await seedGroup({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b-grp",
      name: "Rede B",
    });
    await seedGroupMember("client-a-grp", "qa-portal", "client_user");
    await seedGroupMember("client-a-grp", "lab-staff", "owner");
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

  it("REQ-CG-009: POST /:id/invitations invites on the group's portal organization; another lab's group is 404 and nobody is invited", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    const groupId = await seedGroup({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a-grp",
      name: "Rede A",
    });
    const foreignGroup = await seedGroup({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b-grp",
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
    expect(
      portalService.createPortalInvitationAsService,
    ).not.toHaveBeenCalled();

    expect((await invite(groupId)).status).toBe(201);
    expect(
      portalService.enforceClientPortalMembershipBoundary,
    ).toHaveBeenCalledWith("client-a-grp");
    expect(portalService.createPortalInvitationAsService).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "qa@rede.com",
        organizationId: "client-a-grp",
      }),
    );
  });

  it("REQ-CG-009: DELETE /:id/members/:memberId removes a portal member and refuses a laboratory member (403)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const groupId = await seedGroup({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a-grp",
      name: "Rede A",
    });
    await seedGroupMember("client-a-grp", "qa-portal", "client_user");
    await seedGroupMember("client-a-grp", "lab-staff", "owner");
    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const remove = (memberId: string) =>
      customerGroupsRouter.request(`/${groupId}/members/${memberId}`, {
        method: "DELETE",
      });

    expect((await remove("member-lab-staff")).status).toBe(403);
    expect(portalService.removePortalMemberAsService).not.toHaveBeenCalled();

    expect((await remove("member-qa-portal")).status).toBe(200);
    expect(portalService.removePortalMemberAsService).toHaveBeenCalledWith({
      memberId: "member-qa-portal",
      organizationId: "client-a-grp",
    });
  });
});
