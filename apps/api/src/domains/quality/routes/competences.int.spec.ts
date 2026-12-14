import { beforeEach, describe, expect, it } from "vitest";
import { competencesRouter } from "./competences";
import { db } from "@calibra-facil/db";
import {
  personnelCompetence,
  personnelCompetenceAuditLog,
} from "@calibra-facil/db/schema";
import { eq, and } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { seedExtraMember } from "../../../../test/integration/tenant-refs";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" } as const;

async function seedCompetence(params: {
  organizationId: string;
  userId: string;
  requestedBy: string;
  createdBy: string;
  scopeDescription?: string;
  status?: string;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(personnelCompetence)
      .values({
        organizationId: params.organizationId,
        userId: params.userId,
        requestedBy: params.requestedBy,
        createdBy: params.createdBy,
        scopeDescription: params.scopeDescription ?? "Calibração de manômetros",
        status: "REQUESTED",
      })
      .returning({ id: personnelCompetence.id }),
  );
  if (!row) throw new Error("seedCompetence: insert failed");
  return row.id;
}

describe("competencesRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("GET / returns only the authenticated org's competences (tenant isolation)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    await seedCompetence({
      organizationId: orgA.orgId,
      userId: orgA.userId,
      requestedBy: orgA.userId,
      createdBy: orgA.userId,
      scopeDescription: "Competence A",
    });
    await seedCompetence({
      organizationId: orgB.orgId,
      userId: orgB.userId,
      requestedBy: orgB.userId,
      createdBy: orgB.userId,
      scopeDescription: "Competence B",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await competencesRouter.request("/", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const descriptions = body.data.map(
      (c: { scopeDescription: string }) => c.scopeDescription,
    );
    expect(descriptions).toContain("Competence A");
    expect(descriptions).not.toContain("Competence B");
    expect(body.pagination.total).toBe(1);
  });

  it("GET /:id of another org's competence returns 404 (no cross-tenant read)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const bCompId = await seedCompetence({
      organizationId: orgB.orgId,
      userId: orgB.userId,
      requestedBy: orgB.userId,
      createdBy: orgB.userId,
      scopeDescription: "Org B secret scope",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await competencesRouter.request(`/${bCompId}`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).not.toHaveProperty("scopeDescription");
    expect(JSON.stringify(body)).not.toContain("Org B secret scope");
  });

  it("POST / as role=member -> 403 (RBAC: competence:create denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await competencesRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        userId: org.userId,
        scopeDescription: "Should be blocked",
      }),
    });

    expect(res.status).toBe(403);
  });

  it("POST / as role=operator -> 403 (RBAC: competence:create denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await competencesRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        userId: org.userId,
        scopeDescription: "Should be blocked",
      }),
    });

    expect(res.status).toBe(403);
  });

  it("POST / as admin -> 201, persists competence scoped to the correct org + audit log", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await competencesRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        userId: org.userId,
        scopeDescription: "Calibração de balanças classe III",
      }),
    });

    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created.organizationId).toBe(org.orgId);
    expect(created.userId).toBe(org.userId);
    expect(created.scopeDescription).toBe("Calibração de balanças classe III");
    expect(created.status).toBe("REQUESTED");

    const audit = await db
      .select()
      .from(personnelCompetenceAuditLog)
      .where(
        and(
          eq(personnelCompetenceAuditLog.competenceId, created.id),
          eq(personnelCompetenceAuditLog.action, "create"),
        ),
      );
    expect(audit).toHaveLength(1);
    expect(audit[0]?.performedBy).toBe(org.userId);
  });

  it("POST / as role=technician -> 201 (technician has competence:create)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "technician" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await competencesRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        userId: org.userId,
        scopeDescription: "Calibração de termômetros",
      }),
    });

    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created.organizationId).toBe(org.orgId);
  });

  it("PUT /:id as role=technician -> 403 (RBAC: competence:update denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "technician" });

    const compId = await seedCompetence({
      organizationId: org.orgId,
      userId: org.userId,
      requestedBy: org.userId,
      createdBy: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await competencesRouter.request(`/${compId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ notes: "Should be blocked" }),
    });

    expect(res.status).toBe(403);
  });

  it("PUT /:id as admin -> 200, updates competence + audit log", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });

    const compId = await seedCompetence({
      organizationId: org.orgId,
      userId: org.userId,
      requestedBy: org.userId,
      createdBy: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await competencesRouter.request(`/${compId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        notes: "Updated notes by admin",
        scopeDescription: "Updated scope",
      }),
    });

    expect(res.status).toBe(200);
    const updated = await res.json();
    expect(updated.notes).toBe("Updated notes by admin");

    const audit = await db
      .select()
      .from(personnelCompetenceAuditLog)
      .where(
        and(
          eq(personnelCompetenceAuditLog.competenceId, compId),
          eq(personnelCompetenceAuditLog.action, "update"),
        ),
      );
    expect(audit.length).toBeGreaterThanOrEqual(1);
    expect(audit[0]?.performedBy).toBe(org.userId);
  });

  it("DELETE /:id as role=member -> 403 (RBAC: competence:delete denied)", async () => {
    const orgAdmin = await seedOrg({ orgId: "org-admin", role: "admin" });
    const orgMember = await seedOrg({ orgId: "org-member", role: "member" });

    const compId = await seedCompetence({
      organizationId: orgMember.orgId,
      userId: orgMember.userId,
      requestedBy: orgMember.userId,
      createdBy: orgMember.userId,
    });

    loginAs({ userId: orgMember.userId, organizationId: orgMember.orgId });
    const res = await competencesRouter.request(`/${compId}`, {
      method: "DELETE",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(403);

    const rows = await db
      .select({ id: personnelCompetence.id })
      .from(personnelCompetence)
      .where(eq(personnelCompetence.id, compId));
    expect(rows).toHaveLength(1);

    expect(orgAdmin.orgId).toBeDefined();
  });

  it("DELETE /:id as admin -> 200, soft-deletes the competence", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });

    const compId = await seedCompetence({
      organizationId: org.orgId,
      userId: org.userId,
      requestedBy: org.userId,
      createdBy: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await competencesRouter.request(`/${compId}`, {
      method: "DELETE",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.message).toBeDefined();

    const [row] = await db
      .select({ deletedAt: personnelCompetence.deletedAt })
      .from(personnelCompetence)
      .where(eq(personnelCompetence.id, compId));
    expect(row?.deletedAt).not.toBeNull();
  });

  it("POST /:id/evaluate as role=technician -> 403 (RBAC: competence:evaluate denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "technician" });

    const [row] = await withStatusRepair((tx) =>
      tx
        .insert(personnelCompetence)
        .values({
          organizationId: org.orgId,
          userId: org.userId,
          requestedBy: org.userId,
          createdBy: org.userId,
          scopeDescription: "Test evaluate scope",
          status: "PENDING_EVALUATION",
        })
        .returning({ id: personnelCompetence.id }),
    );
    if (!row) throw new Error("Failed to seed PENDING_EVALUATION competence");
    const compId = row.id;

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await competencesRouter.request(`/${compId}/evaluate`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ passed: true }),
    });

    expect(res.status).toBe(403);
  });

  it("POST /:id/evaluate as admin with passed=true -> 200, competence status=ACTIVE", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const subject = await seedExtraMember({
      orgId: org.orgId,
      userId: "user-subject",
      role: "technician",
    });

    const [row] = await withStatusRepair((tx) =>
      tx
        .insert(personnelCompetence)
        .values({
          organizationId: org.orgId,
          userId: subject.userId,
          requestedBy: subject.userId,
          createdBy: org.userId,
          scopeDescription: "Evaluation scope",
          status: "PENDING_EVALUATION",
        })
        .returning({ id: personnelCompetence.id }),
    );
    if (!row) throw new Error("Failed to seed PENDING_EVALUATION competence");
    const compId = row.id;

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await competencesRouter.request(`/${compId}/evaluate`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        passed: true,
        qualifiedAt: "2026-01-01T00:00:00.000Z",
      }),
    });

    expect(res.status).toBe(200);
    const updated = await res.json();
    expect(updated.status).toBe("ACTIVE");
    expect(updated.evaluatedBy).toBe(org.userId);

    const audit = await db
      .select()
      .from(personnelCompetenceAuditLog)
      .where(
        and(
          eq(personnelCompetenceAuditLog.competenceId, compId),
          eq(personnelCompetenceAuditLog.action, "approve"),
        ),
      );
    expect(audit).toHaveLength(1);
  });

  it("POST /:id/evaluate by the competence's own user -> 403 self_approval_blocked, status unchanged, for approve and reject", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const other = await seedExtraMember({
      orgId: org.orgId,
      userId: "user-other-admin",
      role: "admin",
    });
    const compId = await withStatusRepair((tx) =>
      tx
        .insert(personnelCompetence)
        .values({
          organizationId: org.orgId,
          userId: org.userId,
          requestedBy: org.userId,
          createdBy: org.userId,
          scopeDescription: "Self evaluation scope",
          status: "PENDING_EVALUATION",
        })
        .returning({ id: personnelCompetence.id })
        .then((rows) => rows[0]?.id),
    );
    if (!compId) throw new Error("seed failed");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    for (const passed of [true, false]) {
      const res = await competencesRouter.request(`/${compId}/evaluate`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ passed }),
      });
      expect(res.status, `passed=${passed}`).toBe(403);
      expect((await res.json()).code).toBe("self_approval_blocked");
    }
    const [unchanged] = await db
      .select({
        status: personnelCompetence.status,
        evaluatedBy: personnelCompetence.evaluatedBy,
        approvedBy: personnelCompetence.approvedBy,
      })
      .from(personnelCompetence)
      .where(eq(personnelCompetence.id, compId));
    expect(unchanged).toEqual({
      status: "PENDING_EVALUATION",
      evaluatedBy: null,
      approvedBy: null,
    });
    const audit = await db
      .select()
      .from(personnelCompetenceAuditLog)
      .where(eq(personnelCompetenceAuditLog.competenceId, compId));
    expect(audit).toHaveLength(0);

    loginAs({ userId: other.userId, organizationId: org.orgId });
    const approved = await competencesRouter.request(`/${compId}/evaluate`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ passed: true }),
    });
    expect(approved.status).toBe(200);
    expect((await approved.json()).evaluatedBy).toBe(other.userId);
  });

  it("GET / unauthenticated -> 401", async () => {
    logout();
    const res = await competencesRouter.request("/", { headers: JSON_HEADERS });
    expect(res.status).toBe(401);
  });

  it("GET /matrix returns only the authenticated org's technicians and competences", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    await seedCompetence({
      organizationId: orgA.orgId,
      userId: orgA.userId,
      requestedBy: orgA.userId,
      createdBy: orgA.userId,
      scopeDescription: "Matrix scope A",
    });
    await seedCompetence({
      organizationId: orgB.orgId,
      userId: orgB.userId,
      requestedBy: orgB.userId,
      createdBy: orgB.userId,
      scopeDescription: "Matrix scope B",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await competencesRouter.request("/matrix", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    const techUserIds = body.technicians.map(
      (t: { userId: string }) => t.userId,
    );
    expect(techUserIds).toContain(orgA.userId);
    expect(techUserIds).not.toContain(orgB.userId);

    const compOrgIds = body.competences.map(
      (c: { userId: string }) => c.userId,
    );
    expect(compOrgIds).toContain(orgA.userId);
    expect(compOrgIds).not.toContain(orgB.userId);
  });

  it("GET /:id/audit-log of another org's competence returns 404", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const bCompId = await seedCompetence({
      organizationId: orgB.orgId,
      userId: orgB.userId,
      requestedBy: orgB.userId,
      createdBy: orgB.userId,
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await competencesRouter.request(`/${bCompId}/audit-log`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(404);
  });
});
