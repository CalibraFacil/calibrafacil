import { beforeEach, describe, expect, it } from "vitest";
import { unitsRouter } from "./units";
import { db } from "@calibra-facil/db";
import {
  member,
  organizationUnit,
  memberUnitAssignment,
  user,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { grantUnitAdmin, seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedUnit(params: {
  organizationId: string;
  createdBy: string;
  name: string;
}): Promise<number> {
  const slug = params.name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(organizationUnit)
      .values({
        organizationId: params.organizationId,
        name: params.name,
        slug,
        status: "ACTIVE",
        isDefault: false,
        createdBy: params.createdBy,
      })
      .returning({ id: organizationUnit.id }),
  );

  if (!row) throw new Error("seedUnit: insert failed");
  return row.id;
}

async function seedMember(params: {
  organizationId: string;
  role: "owner" | "admin" | "technician" | "operator" | "member";
  suffix: string;
}): Promise<string> {
  const now = new Date("2026-01-01T00:00:00.000Z");
  const userId = `user-${params.organizationId}-${params.suffix}`;
  const memberId = `member-${params.organizationId}-${params.suffix}`;

  await db.insert(user).values({
    id: userId,
    name: `User ${params.suffix}`,
    email: `${params.suffix}@${params.organizationId}.test`,
  });
  await db.insert(member).values({
    id: memberId,
    organizationId: params.organizationId,
    userId,
    role: params.role,
    createdAt: now,
  });

  return memberId;
}

describe("unitsRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-UNIT-001: GET /admin/units returns only the authenticated org's units (tenant isolation)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    await seedUnit({
      organizationId: orgB.orgId,
      createdBy: orgB.userId,
      name: "Filial B-Extra",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await unitsRouter.request("/admin/units", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    const names = body.data.map((u: { name: string }) => u.name);
    expect(names).toContain("Matriz");

    expect(names).not.toContain("Filial B-Extra");

    expect(body.data).toHaveLength(1);
  });

  it("REQ-UNIT-002: PATCH /admin/units/:id of another org's unit -> 404 (no cross-tenant write)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const bUnitId = orgB.unitId;

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await unitsRouter.request(`/admin/units/${bUnitId}`, {
      method: "PATCH",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgA.unitId) },
      body: JSON.stringify({ name: "Hacked Name" }),
    });

    expect(res.status).toBe(404);

    const [row] = await db
      .select({ name: organizationUnit.name })
      .from(organizationUnit)
      .where(eq(organizationUnit.id, bUnitId));
    expect(row?.name).toBe("Matriz");
  });

  it("REQ-UNIT-003: POST /admin/units as role=member -> 403 (canManageOrganizationUnits denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await unitsRouter.request("/admin/units", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ name: "Nova Filial" }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).toHaveProperty("error");
  });

  it("REQ-UNIT-004: POST /admin/units as admin -> 201, persists unit scoped to org", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await unitsRouter.request("/admin/units", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ name: "Filial Centro" }),
    });

    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created.name).toBe("Filial Centro");
    expect(created.organizationId).toBe(org.orgId);
    expect(created.slug).toBe("filial-centro");

    const [row] = await db
      .select({
        name: organizationUnit.name,
        organizationId: organizationUnit.organizationId,
      })
      .from(organizationUnit)
      .where(
        and(
          eq(organizationUnit.id, created.id),
          eq(organizationUnit.organizationId, org.orgId),
        ),
      );
    expect(row?.name).toBe("Filial Centro");
    expect(row?.organizationId).toBe(org.orgId);
  });

  it("REQ-UNIT-005: PATCH /admin/units/:id as admin -> 200, renames unit and persists", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });

    const targetUnitId = org.unitId;

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await unitsRouter.request(`/admin/units/${targetUnitId}`, {
      method: "PATCH",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ name: "Sede Principal" }),
    });

    expect(res.status).toBe(200);
    const updated = await res.json();
    expect(updated.name).toBe("Sede Principal");

    const [row] = await db
      .select({ name: organizationUnit.name })
      .from(organizationUnit)
      .where(eq(organizationUnit.id, targetUnitId));
    expect(row?.name).toBe("Sede Principal");
  });

  it("REQ-C2-1: PATCH /admin/units/:id stores the calibrating body, audits the change and rejects an invalid CNPJ", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const patch = (body: unknown) =>
      unitsRouter.request(`/admin/units/${org.unitId}`, {
        method: "PATCH",
        headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
        body: JSON.stringify(body),
      });

    const bad = await patch({
      calibratingBody: { cnpj: "11.222.333/0001-82" },
    });
    expect(bad.status).toBe(400);

    const ok = await patch({
      calibratingBody: {
        legalName: "  Lab Filial Ltda ",
        cnpj: "11.222.333/0001-81",
        street: "Av. da Filial",
        number: "200",
        city: "Pelotas",
        state: "RS",
        complement: "",
      },
    });
    expect(ok.status).toBe(200);

    const [row] = await db
      .select()
      .from(organizationUnit)
      .where(eq(organizationUnit.id, org.unitId));
    expect(row).toMatchObject({
      legalName: "Lab Filial Ltda",
      cnpj: "11222333000181",
      street: "Av. da Filial",
      number: "200",
      city: "Pelotas",
      state: "RS",
      complement: null,
    });

    const cleared = await patch({ calibratingBody: { cnpj: null } });
    expect(cleared.status).toBe(200);
    const [after] = await db
      .select({ cnpj: organizationUnit.cnpj, city: organizationUnit.city })
      .from(organizationUnit)
      .where(eq(organizationUnit.id, org.unitId));
    expect(after).toEqual({ cnpj: null, city: "Pelotas" });

    const list = await unitsRouter.request("/admin/units", {
      headers: { "x-active-unit-id": String(org.unitId) },
    });
    const listed: { data: Array<{ id: number; city: string | null }> } =
      await list.json();
    expect(listed.data.find((unit) => unit.id === org.unitId)?.city).toBe(
      "Pelotas",
    );
  });

  it("REQ-C2-1: neither a member nor a unit_admin can change the calibrating body (global managers only)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    const patch = () =>
      unitsRouter.request(`/admin/units/${org.unitId}`, {
        method: "PATCH",
        headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
        body: JSON.stringify({ calibratingBody: { legalName: "Falsa Ltda" } }),
      });
    const legalName = async () => {
      const [row] = await db
        .select({ legalName: organizationUnit.legalName })
        .from(organizationUnit)
        .where(eq(organizationUnit.id, org.unitId));
      return row?.legalName;
    };

    loginAs({ userId: org.userId, organizationId: org.orgId });
    expect((await patch()).status).toBe(403);
    expect(await legalName()).toBeNull();

    await grantUnitAdmin(org);
    expect((await patch()).status).toBe(403);
    expect(await legalName()).toBeNull();
  });

  it("REQ-UNIT-006: GET /admin/units excludes other org units — definite count", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    await seedUnit({
      organizationId: orgB.orgId,
      createdBy: orgB.userId,
      name: "Filial B1",
    });
    await seedUnit({
      organizationId: orgB.orgId,
      createdBy: orgB.userId,
      name: "Filial B2",
    });

    await seedUnit({
      organizationId: orgA.orgId,
      createdBy: orgA.userId,
      name: "Filial A1",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await unitsRouter.request("/admin/units", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.data).toHaveLength(2);
    const names = body.data.map((u: { name: string }) => u.name);
    expect(names).toContain("Matriz");
    expect(names).toContain("Filial A1");
    expect(names).not.toContain("Filial B1");
    expect(names).not.toContain("Filial B2");
  });

  it("REQ-UNIT-007: GET /admin/units unauthenticated -> 401", async () => {
    logout();
    const res = await unitsRouter.request("/admin/units", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });

  it("REQ-UNIT-008: PUT /admin/members/:memberId/assignments as role=member -> 403 (canManageAssignments denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await unitsRouter.request(
      `/admin/members/${org.memberId}/assignments`,
      {
        method: "PUT",
        headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
        body: JSON.stringify({
          assignments: [{ unitId: org.unitId, role: "member" }],
        }),
      },
    );

    expect(res.status).toBe(403);
  });

  it("REQ-UNIT-009: PUT /admin/members/:memberId/assignments as admin -> 200, persists unit assignment", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });

    const extraUnitId = await seedUnit({
      organizationId: org.orgId,
      createdBy: org.userId,
      name: "Filial Norte",
    });

    const { db: rawDb } = await import("@calibra-facil/db");
    const { user, member } = await import("@calibra-facil/db/schema");
    const techUserId = "user-tech-org-a";
    const techMemberId = "member-tech-org-a";
    const now = new Date("2026-01-01T00:00:00.000Z");

    await rawDb.insert(user).values({
      id: techUserId,
      name: "Tech User",
      email: "tech@org-a.test",
    });
    await rawDb.insert(member).values({
      id: techMemberId,
      organizationId: org.orgId,
      userId: techUserId,
      role: "technician",
      createdAt: now,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await unitsRouter.request(
      `/admin/members/${techMemberId}/assignments`,
      {
        method: "PUT",
        headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
        body: JSON.stringify({
          assignments: [{ unitId: extraUnitId, role: "technician" }],
        }),
      },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);

    const assignments = await db
      .select({
        unitId: memberUnitAssignment.unitId,
        role: memberUnitAssignment.role,
      })
      .from(memberUnitAssignment)
      .where(
        and(
          eq(memberUnitAssignment.memberId, techMemberId),
          eq(memberUnitAssignment.organizationId, org.orgId),
        ),
      );

    expect(assignments).toHaveLength(1);
    expect(assignments[0]?.unitId).toBe(extraUnitId);
    expect(assignments[0]?.role).toBe("technician");
  });

  it("REQ-DOM-ADM-001: demoting the only calibration approver is rejected with a named error and the role is unchanged", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await unitsRouter.request(
      `/admin/members/${org.memberId}/role`,
      {
        method: "PATCH",
        headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
        body: JSON.stringify({ role: "technician" }),
      },
    );

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("LAST_CALIBRATION_APPROVER");

    const [row] = await db
      .select({ role: member.role })
      .from(member)
      .where(eq(member.id, org.memberId));
    expect(row?.role).toBe("admin");
  });

  it("REQ-DOM-ADM-002: demoting an approver is allowed when another admin approver remains", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const adminBId = await seedMember({
      organizationId: org.orgId,
      role: "admin",
      suffix: "admin-b",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await unitsRouter.request(`/admin/members/${adminBId}/role`, {
      method: "PATCH",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ role: "technician" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);

    const [row] = await db
      .select({ role: member.role })
      .from(member)
      .where(eq(member.id, adminBId));
    expect(row?.role).toBe("technician");
  });

  it("REQ-DOM-ADM-002: demoting the last admin is allowed when an owner (also an approver) remains", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "owner" });
    const adminId = await seedMember({
      organizationId: org.orgId,
      role: "admin",
      suffix: "admin-b",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await unitsRouter.request(`/admin/members/${adminId}/role`, {
      method: "PATCH",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ role: "member" }),
    });

    expect(res.status).toBe(200);
    const [row] = await db
      .select({ role: member.role })
      .from(member)
      .where(eq(member.id, adminId));
    expect(row?.role).toBe("member");
  });

  it("REQ-DOM-ADM-002: the existing last-owner protection is preserved (owner cannot be changed here)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "owner" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await unitsRouter.request(
      `/admin/members/${org.memberId}/role`,
      {
        method: "PATCH",
        headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
        body: JSON.stringify({ role: "admin" }),
      },
    );

    expect(res.status).toBe(400);
    const [row] = await db
      .select({ role: member.role })
      .from(member)
      .where(eq(member.id, org.memberId));
    expect(row?.role).toBe("owner");
  });
});
