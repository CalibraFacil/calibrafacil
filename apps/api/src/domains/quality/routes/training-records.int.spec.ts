import { beforeEach, describe, expect, it } from "vitest";
import { trainingRecordsRouter } from "./training-records";
import { db } from "@calibra-facil/db";
import {
  trainingRecord,
  trainingRecordAuditLog,
} from "@calibra-facil/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" } as const;

async function seedTrainingRecord(params: {
  organizationId: string;
  userId: string;
  createdBy: string;
  title?: string;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(trainingRecord)
      .values({
        organizationId: params.organizationId,
        userId: params.userId,
        createdBy: params.createdBy,
        title: params.title ?? "Treinamento GUM",
        type: "internal",
        status: "planned",
        startDate: new Date("2026-01-01T00:00:00.000Z"),
      })
      .returning({ id: trainingRecord.id }),
  );
  if (!row) throw new Error("seedTrainingRecord: insert failed");
  return row.id;
}

function validCreateBody(userId: string, title: string) {
  return {
    userId,
    title,
    type: "internal",
    startDate: "2026-02-01T00:00:00.000Z",
  };
}

describe("trainingRecordsRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-TR-001: GET / returns only the authenticated org's training records (tenant isolation)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    await seedTrainingRecord({
      organizationId: orgA.orgId,
      userId: orgA.userId,
      createdBy: orgA.userId,
      title: "Training A",
    });
    await seedTrainingRecord({
      organizationId: orgB.orgId,
      userId: orgB.userId,
      createdBy: orgB.userId,
      title: "Training B",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await trainingRecordsRouter.request("/", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const titles = body.data.map((r: { title: string }) => r.title);
    expect(titles).toContain("Training A");
    expect(titles).not.toContain("Training B");
    expect(body.pagination.total).toBe(1);
  });

  it("REQ-TR-001: GET /:id of another org's training record returns 404 (no cross-tenant read)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const bRecordId = await seedTrainingRecord({
      organizationId: orgB.orgId,
      userId: orgB.userId,
      createdBy: orgB.userId,
      title: "Org B confidential training",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await trainingRecordsRouter.request(`/${bRecordId}`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).not.toHaveProperty("title");
    expect(JSON.stringify(body)).not.toContain("Org B confidential training");
  });

  it("REQ-TR-002: POST / as role=member -> 403 (RBAC: competence:create denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await trainingRecordsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(validCreateBody(org.userId, "Blocked training")),
    });

    expect(res.status).toBe(403);

    const rows = await db
      .select({ id: trainingRecord.id })
      .from(trainingRecord)
      .where(eq(trainingRecord.organizationId, org.orgId));
    expect(rows).toHaveLength(0);
  });

  it("REQ-TR-002: POST / as role=operator -> 403 (RBAC: competence:create denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await trainingRecordsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(validCreateBody(org.userId, "Blocked training")),
    });

    expect(res.status).toBe(403);
  });

  it("REQ-TR-002: POST / as role=technician -> 201, persists training record + audit log", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "technician" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await trainingRecordsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(validCreateBody(org.userId, "Treinamento técnico")),
    });

    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created.organizationId).toBe(org.orgId);
    expect(created.userId).toBe(org.userId);
    expect(created.title).toBe("Treinamento técnico");
    expect(created.status).toBe("planned");

    const [persisted] = await db
      .select()
      .from(trainingRecord)
      .where(eq(trainingRecord.id, created.id));
    expect(persisted?.organizationId).toBe(org.orgId);
    expect(persisted?.title).toBe("Treinamento técnico");

    const audit = await db
      .select()
      .from(trainingRecordAuditLog)
      .where(
        and(
          eq(trainingRecordAuditLog.trainingRecordId, created.id),
          eq(trainingRecordAuditLog.action, "create"),
        ),
      );
    expect(audit).toHaveLength(1);
    expect(audit[0]?.performedBy).toBe(org.userId);
  });

  it("REQ-TR-002: PUT /:id as role=technician -> 403 (RBAC: competence:update denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "technician" });
    const recordId = await seedTrainingRecord({
      organizationId: org.orgId,
      userId: org.userId,
      createdBy: org.userId,
      title: "Original title",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await trainingRecordsRouter.request(`/${recordId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ title: "Should be blocked" }),
    });

    expect(res.status).toBe(403);

    const [row] = await db
      .select({ title: trainingRecord.title })
      .from(trainingRecord)
      .where(eq(trainingRecord.id, recordId));
    expect(row?.title).toBe("Original title");
  });

  it("REQ-TR-002: PUT /:id as admin -> 200, updates record + audit log", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const recordId = await seedTrainingRecord({
      organizationId: org.orgId,
      userId: org.userId,
      createdBy: org.userId,
      title: "Before update",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await trainingRecordsRouter.request(`/${recordId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ title: "After update by admin" }),
    });

    expect(res.status).toBe(200);
    const updated = await res.json();
    expect(updated.title).toBe("After update by admin");

    const [row] = await db
      .select({ title: trainingRecord.title })
      .from(trainingRecord)
      .where(eq(trainingRecord.id, recordId));
    expect(row?.title).toBe("After update by admin");

    const audit = await db
      .select()
      .from(trainingRecordAuditLog)
      .where(
        and(
          eq(trainingRecordAuditLog.trainingRecordId, recordId),
          eq(trainingRecordAuditLog.action, "update"),
        ),
      );
    expect(audit.length).toBeGreaterThanOrEqual(1);
    expect(audit[0]?.performedBy).toBe(org.userId);
  });

  it("REQ-TR-002: DELETE /:id as role=member -> 403 (RBAC: competence:delete denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    const recordId = await seedTrainingRecord({
      organizationId: org.orgId,
      userId: org.userId,
      createdBy: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await trainingRecordsRouter.request(`/${recordId}`, {
      method: "DELETE",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(403);

    const [row] = await db
      .select({ deletedAt: trainingRecord.deletedAt })
      .from(trainingRecord)
      .where(eq(trainingRecord.id, recordId));
    expect(row?.deletedAt).toBeNull();
  });

  it("REQ-TR-002: DELETE /:id as admin -> 200, soft-deletes the training record", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const recordId = await seedTrainingRecord({
      organizationId: org.orgId,
      userId: org.userId,
      createdBy: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await trainingRecordsRouter.request(`/${recordId}`, {
      method: "DELETE",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.message).toBeDefined();

    const [row] = await db
      .select({ deletedAt: trainingRecord.deletedAt })
      .from(trainingRecord)
      .where(eq(trainingRecord.id, recordId));
    expect(row?.deletedAt).not.toBeNull();

    const audit = await db
      .select()
      .from(trainingRecordAuditLog)
      .where(
        and(
          eq(trainingRecordAuditLog.trainingRecordId, recordId),
          eq(trainingRecordAuditLog.action, "delete"),
        ),
      );
    expect(audit).toHaveLength(1);
  });

  it("REQ-TR-003: GET / unauthenticated -> 401", async () => {
    logout();
    const res = await trainingRecordsRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });

  it("REQ-TR-003: POST / unauthenticated -> 401 (no write without a session)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    logout();
    const res = await trainingRecordsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(validCreateBody(org.userId, "Anon training")),
    });
    expect(res.status).toBe(401);
  });

  it("create -> read round-trip persists (POST then GET /:id and GET /)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const createRes = await trainingRecordsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(
        validCreateBody(org.userId, "Calibração de balanças classe III"),
      ),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();

    const getOneRes = await trainingRecordsRouter.request(`/${created.id}`, {
      headers: JSON_HEADERS,
    });
    expect(getOneRes.status).toBe(200);
    const fetched = await getOneRes.json();
    expect(fetched.id).toBe(created.id);
    expect(fetched.title).toBe("Calibração de balanças classe III");
    expect(fetched.organizationId).toBe(org.orgId);

    const listRes = await trainingRecordsRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(listRes.status).toBe(200);
    const list = await listRes.json();
    const ids = list.data.map((r: { id: number }) => r.id);
    expect(ids).toContain(created.id);
    expect(list.pagination.total).toBe(1);

    const [row] = await db
      .select({ id: trainingRecord.id })
      .from(trainingRecord)
      .where(
        and(
          eq(trainingRecord.id, created.id),
          isNull(trainingRecord.deletedAt),
        ),
      );
    expect(row?.id).toBe(created.id);
  });
});
