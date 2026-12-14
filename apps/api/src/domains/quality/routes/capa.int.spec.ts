import { beforeEach, describe, expect, it } from "vitest";
import { capaRouter } from "./capa";
import { db } from "@calibra-facil/db";
import {
  correctiveAction,
  correctiveActionAuditLog,
  member,
  user,
} from "@calibra-facil/db/schema";
import { addCalendarDays, labToday } from "@calibra-facil/shared";
import { eq } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { seedExtraMember } from "../../../../test/integration/tenant-refs";
import { inSequence } from "../../../../test/integration/in-sequence";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" } as const;

function makeCreatePayload(params: {
  responsibleId: string;
  title?: string;
}): Record<string, unknown> {
  return {
    title: params.title ?? "Falha no procedimento de calibração",
    description:
      "Desvio identificado no processo de verificação intermediária da balança padrão.",
    source: "nc_detection",
    sourceReference: null,
    detectionDate: "2026-06-01",
    type: "corrective",
    severity: "minor",
    category: "procedure",
    actionPlan:
      "Revisar procedimento POP-CAL-007 e retreinar equipe responsável.",
    responsibleId: params.responsibleId,
    dueDate: "2026-09-01",
    rootCauseAnalysis: null,
    rootCauseAnalysisMethod: null,
    preventiveMeasures: null,
  };
}

async function seedCapa(params: {
  capaNumber: string;
  organizationId: string;
  createdBy: string;
  dueDate?: Date;
  status?:
    | "OPEN"
    | "INVESTIGATION"
    | "IMPLEMENTATION"
    | "VERIFICATION"
    | "CLOSED";
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(correctiveAction)
      .values({
        capaNumber: params.capaNumber,
        organizationId: params.organizationId,
        source: "nc_detection",
        title: "Test CAPA for integration",
        description: "Inserted directly to set any lifecycle status.",
        type: "corrective",
        severity: "minor",
        category: "procedure",
        status: params.status ?? "OPEN",
        dueDate: params.dueDate ?? null,
        ...(params.status === "IMPLEMENTATION" ||
        params.status === "VERIFICATION" ||
        params.status === "CLOSED"
          ? {
              implementedAt: new Date(),
              implementationEvidence: "Ações implementadas (fixture).",
            }
          : {}),
        createdBy: params.createdBy,
      })
      .returning({ id: correctiveAction.id }),
  );
  if (!row) throw new Error("seedCapa: insert failed");
  return row.id;
}

describe("capaRouter — ISO 17025 §8.2 CAPA workflow (real DB + real RBAC)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-CAPA-001: org A cannot GET, verify, or close org B's CAPA; GET / returns only org A's CAPAs with definite count", async () => {
    const orgA = await seedOrg({
      orgId: "org-a",
      userId: "user-a",
      role: "admin",
    });
    const orgB = await seedOrg({
      orgId: "org-b",
      userId: "user-b",
      role: "admin",
    });

    await seedCapa({
      capaNumber: "CAPA-A-0001",
      organizationId: orgA.orgId,
      createdBy: orgA.userId,
      status: "OPEN",
    });
    await seedCapa({
      capaNumber: "CAPA-A-0002",
      organizationId: orgA.orgId,
      createdBy: orgA.userId,
      status: "IMPLEMENTATION",
    });
    const bCapaId = await seedCapa({
      capaNumber: "CAPA-B-0001",
      organizationId: orgB.orgId,
      createdBy: orgB.userId,
      status: "IMPLEMENTATION",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });

    const listRes = await capaRouter.request("/", { headers: JSON_HEADERS });
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.pagination.total).toBe(2);
    const capaNumbers = listBody.data.map(
      (c: { capaNumber: string }) => c.capaNumber,
    );
    expect(capaNumbers).toContain("CAPA-A-0001");
    expect(capaNumbers).toContain("CAPA-A-0002");
    expect(capaNumbers).not.toContain("CAPA-B-0001");

    const getRes = await capaRouter.request(`/${bCapaId}`, {
      headers: JSON_HEADERS,
    });
    expect(getRes.status).toBe(404);

    const verifyRes = await capaRouter.request(`/${bCapaId}/verify`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        effectivenessConfirmed: true,
        verificationNotes: "Cross-tenant verify attempt — must not succeed.",
      }),
    });
    expect(verifyRes.status).toBe(404);

    const closeRes = await capaRouter.request(`/${bCapaId}/close`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Cross-tenant close attempt." }),
    });
    expect(closeRes.status).toBe(404);

    const [bRow] = await db
      .select({ status: correctiveAction.status })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, bCapaId));
    expect(bRow?.status).toBe("IMPLEMENTATION");
  });

  it("REQ-CAPA-002: strict state machine — out-of-order transitions → 400; full happy lifecycle DB-verified", async () => {
    const org = await seedOrg({
      orgId: "org-sm",
      userId: "user-sm",
      role: "admin",
    });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const openId = await seedCapa({
      capaNumber: "CAPA-SM-OPEN",
      organizationId: org.orgId,
      createdBy: org.userId,
      status: "OPEN",
    });

    const verifyOpenRes = await capaRouter.request(`/${openId}/verify`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        effectivenessConfirmed: true,
        verificationNotes: "Out-of-order verify on OPEN — must be blocked.",
      }),
    });
    expect(verifyOpenRes.status).toBe(400);
    const verifyOpenBody = await verifyOpenRes.json();
    expect(verifyOpenBody.error).toMatch(/IMPLEMENTATION/i);

    const [openRow] = await db
      .select({ status: correctiveAction.status })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, openId));
    expect(openRow?.status).toBe("OPEN");

    const implId = await seedCapa({
      capaNumber: "CAPA-SM-IMPL",
      organizationId: org.orgId,
      createdBy: org.userId,
      status: "IMPLEMENTATION",
    });

    const closeImplRes = await capaRouter.request(`/${implId}/close`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Out-of-order close on IMPLEMENTATION." }),
    });
    expect(closeImplRes.status).toBe(400);
    const closeImplBody = await closeImplRes.json();
    expect(closeImplBody.error).toMatch(/VERIFICATION/i);

    const [implRow] = await db
      .select({ status: correctiveAction.status })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, implId));
    expect(implRow?.status).toBe("IMPLEMENTATION");

    const open2Id = await seedCapa({
      capaNumber: "CAPA-SM-JUMP",
      organizationId: org.orgId,
      createdBy: org.userId,
      status: "OPEN",
    });

    const jumpCloseRes = await capaRouter.request(`/${open2Id}/close`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Jump from OPEN to CLOSED." }),
    });
    expect(jumpCloseRes.status).toBe(400);

    const [jumpRow] = await db
      .select({ status: correctiveAction.status })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, open2Id));
    expect(jumpRow?.status).toBe("OPEN");

    const lifecycleId = await seedCapa({
      capaNumber: "CAPA-SM-HAPPY",
      organizationId: org.orgId,
      createdBy: org.userId,
      status: "OPEN",
    });

    const implRes = await capaRouter.request(`/${lifecycleId}/implement`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        implementationEvidence:
          "Revisão do POP-CAL-007 concluída e equipe retreinada com lista de presença.",
      }),
    });
    expect(implRes.status).toBe(200);
    const implBody = await implRes.json();
    expect(implBody.data.status).toBe("IMPLEMENTATION");

    const [afterImpl] = await db
      .select({ status: correctiveAction.status })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, lifecycleId));
    expect(afterImpl?.status).toBe("IMPLEMENTATION");

    const verifier = await seedExtraMember({
      orgId: org.orgId,
      userId: "user-capa-verifier",
      role: "admin",
    });
    loginAs({ userId: verifier.userId, organizationId: org.orgId });
    const verifyRes2 = await capaRouter.request(`/${lifecycleId}/verify`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        effectivenessConfirmed: true,
        verificationNotes:
          "Auditoria interna confirmou conformidade após 30 dias de monitoramento.",
      }),
    });
    expect(verifyRes2.status).toBe(200);
    const verifyBody2 = await verifyRes2.json();
    expect(verifyBody2.data.status).toBe("VERIFICATION");
    expect(verifyBody2.data.verifiedBy).toBe(verifier.userId);

    const [afterVerify] = await db
      .select({
        status: correctiveAction.status,
        verifiedBy: correctiveAction.verifiedBy,
      })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, lifecycleId));
    expect(afterVerify?.status).toBe("VERIFICATION");
    expect(afterVerify?.verifiedBy).toBe(verifier.userId);

    const closeRes2 = await capaRouter.request(`/${lifecycleId}/close`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        reason: "Ação corretiva concluída com eficácia confirmada.",
      }),
    });
    expect(closeRes2.status).toBe(200);
    const closeBody2 = await closeRes2.json();
    expect(closeBody2.data.status).toBe("CLOSED");
    expect(closeBody2.data.closedBy).toBe(verifier.userId);

    const [afterClose] = await db
      .select({
        status: correctiveAction.status,
        closedBy: correctiveAction.closedBy,
      })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, lifecycleId));
    expect(afterClose?.status).toBe("CLOSED");
    expect(afterClose?.closedBy).toBe(verifier.userId);
  });

  it("REQ-CAPA-003: technician → 403 on verify/close, 200 on implement; member → 403 create/update; operator → 403 create/update", async () => {
    const adminOrg = await seedOrg({
      orgId: "org-rbac",
      userId: "user-rbac-admin",
      role: "admin",
    });

    const techId = "user-rbac-tech";
    const membId = "user-rbac-memb";
    const opId = "user-rbac-op";

    for (const { uid, role } of [
      { uid: techId, role: "technician" as const },
      { uid: membId, role: "member" as const },
      { uid: opId, role: "operator" as const },
    ]) {
      await db.insert(user).values({
        id: uid,
        name: `User ${uid}`,
        email: `${uid}@lab.test`,
      });
      await db.insert(member).values({
        id: `member-${uid}`,
        organizationId: adminOrg.orgId,
        userId: uid,
        role,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      });
    }

    const implCapaId = await seedCapa({
      capaNumber: "CAPA-RBAC-IMPL",
      organizationId: adminOrg.orgId,
      createdBy: adminOrg.userId,
      status: "IMPLEMENTATION",
    });

    const openCapaId = await seedCapa({
      capaNumber: "CAPA-RBAC-OPEN",
      organizationId: adminOrg.orgId,
      createdBy: adminOrg.userId,
      status: "OPEN",
    });

    loginAs({ userId: techId, organizationId: adminOrg.orgId });
    const techVerifyRes = await capaRouter.request(`/${implCapaId}/verify`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        effectivenessConfirmed: true,
        verificationNotes:
          "Technician trying to verify — must be blocked by RBAC.",
      }),
    });
    expect(techVerifyRes.status, "technician verify must be 403").toBe(403);

    const verifCapaId = await seedCapa({
      capaNumber: "CAPA-RBAC-VERIF",
      organizationId: adminOrg.orgId,
      createdBy: adminOrg.userId,
      status: "VERIFICATION",
    });

    const techCloseRes = await capaRouter.request(`/${verifCapaId}/close`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        reason: "Technician trying to close — must be blocked.",
      }),
    });
    expect(techCloseRes.status, "technician close must be 403").toBe(403);

    const techImplRes = await capaRouter.request(`/${openCapaId}/implement`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        implementationEvidence:
          "Evidência de implementação registrada pelo técnico conforme procedimento.",
      }),
    });
    expect(techImplRes.status, "technician implement must be 200").toBe(200);
    const techImplBody = await techImplRes.json();
    expect(techImplBody.data.status).toBe("IMPLEMENTATION");

    const [techImplRow] = await db
      .select({ status: correctiveAction.status })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, openCapaId));
    expect(techImplRow?.status).toBe("IMPLEMENTATION");

    loginAs({ userId: membId, organizationId: adminOrg.orgId });
    const membCreateRes = await capaRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(makeCreatePayload({ responsibleId: membId })),
    });
    expect(membCreateRes.status, "member create must be 403").toBe(403);

    const membUpdateRes = await capaRouter.request(`/${implCapaId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ title: "Updated by member — must be blocked" }),
    });
    expect(membUpdateRes.status, "member update must be 403").toBe(403);

    loginAs({ userId: opId, organizationId: adminOrg.orgId });
    const opCreateRes = await capaRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(makeCreatePayload({ responsibleId: opId })),
    });
    expect(opCreateRes.status, "operator create must be 403").toBe(403);

    const opUpdateRes = await capaRouter.request(`/${implCapaId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ title: "Updated by operator — must be blocked" }),
    });
    expect(opUpdateRes.status, "operator update must be 403").toBe(403);
  });

  it("REQ-CAPA-004: PUT a CLOSED CAPA → 400 + DB still CLOSED; verify/close on CLOSED → 400 (state guard)", async () => {
    const org = await seedOrg({
      orgId: "org-imm",
      userId: "user-imm",
      role: "admin",
    });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const closedId = await seedCapa({
      capaNumber: "CAPA-IMM-CLOSED",
      organizationId: org.orgId,
      createdBy: org.userId,
      status: "CLOSED",
    });

    const putRes = await capaRouter.request(`/${closedId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        title: "Updated title — should be rejected because CLOSED",
      }),
    });
    expect(putRes.status).toBe(400);
    const putBody = await putRes.json();
    expect(putBody.error).toMatch(/fechada|CLOSED/i);

    const [afterPut] = await db
      .select({ status: correctiveAction.status })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, closedId));
    expect(afterPut?.status).toBe("CLOSED");

    const verifyClosedRes = await capaRouter.request(`/${closedId}/verify`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        effectivenessConfirmed: true,
        verificationNotes:
          "Attempting verify on already-CLOSED CAPA — must be blocked.",
      }),
    });
    expect(verifyClosedRes.status).toBe(400);

    const [afterVerify] = await db
      .select({ status: correctiveAction.status })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, closedId));
    expect(afterVerify?.status).toBe("CLOSED");

    const closeClosedRes = await capaRouter.request(`/${closedId}/close`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        reason: "Attempting close on already-CLOSED CAPA.",
      }),
    });
    expect(closeClosedRes.status).toBe(400);

    const [afterClose] = await db
      .select({ status: correctiveAction.status })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, closedId));
    expect(afterClose?.status).toBe("CLOSED");
  });

  it("REQ-CAPA-005: PUT with rootCauseAnalysis on an OPEN CAPA (technician) → 200 + status INVESTIGATION (DB-verified)", async () => {
    const adminOrg = await seedOrg({
      orgId: "org-inv",
      userId: "user-inv-admin",
      role: "admin",
    });

    const techId = "user-inv-tech";
    await db.insert(user).values({
      id: techId,
      name: "Technician Inv",
      email: `${techId}@lab.test`,
    });
    await db.insert(member).values({
      id: `member-${techId}`,
      organizationId: adminOrg.orgId,
      userId: techId,
      role: "technician",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const openId = await seedCapa({
      capaNumber: "CAPA-INV-OPEN",
      organizationId: adminOrg.orgId,
      createdBy: adminOrg.userId,
      status: "OPEN",
    });

    loginAs({ userId: techId, organizationId: adminOrg.orgId });

    const putRes = await capaRouter.request(`/${openId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        rootCauseAnalysis:
          "Causa raiz identificada: falta de calibração intermediária do equipamento padrão S/N 1234.",
      }),
    });
    expect(putRes.status).toBe(200);
    const putBody = await putRes.json();
    expect(putBody.status).toBe("INVESTIGATION");

    const [row] = await db
      .select({ status: correctiveAction.status })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, openId));
    expect(row?.status).toBe("INVESTIGATION");
  });

  it("REQ-CAPA-006: unauthenticated verify and close requests → 401", async () => {
    logout();

    const verifyRes = await capaRouter.request("/999/verify", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        effectivenessConfirmed: true,
        verificationNotes: "Unauthenticated attempt — must return 401.",
      }),
    });
    expect(verifyRes.status).toBe(401);

    const closeRes = await capaRouter.request("/999/close", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Unauthenticated close attempt." }),
    });
    expect(closeRes.status).toBe(401);
  });
});

describe("capaRouter — responsibleId is tenant-scoped", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-TENANT-CAPA-001 [HIGH RISK]: POST / with another org's responsibleId → 400, no CAPA created", async () => {
    const orgA = await seedOrg({ orgId: "org-a", userId: "user-a" });
    const orgB = await seedOrg({ orgId: "org-b", userId: "user-b" });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await capaRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(makeCreatePayload({ responsibleId: orgB.userId })),
    });

    expect(res.status).toBe(400);
    const rows = await db
      .select({ id: correctiveAction.id })
      .from(correctiveAction);
    expect(rows).toHaveLength(0);
  });

  it("REQ-TENANT-CAPA-002: POST / with a same-org responsibleId → 201 and the responsible persists", async () => {
    const orgA = await seedOrg({ orgId: "org-a", userId: "user-a" });
    const colleague = await seedExtraMember({
      orgId: orgA.orgId,
      userId: "colleague-a",
      role: "technician",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await capaRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(
        makeCreatePayload({ responsibleId: colleague.userId }),
      ),
    });

    expect(res.status).toBe(201);
    const [row] = await db
      .select({ responsibleId: correctiveAction.responsibleId })
      .from(correctiveAction);
    expect(row?.responsibleId).toBe(colleague.userId);
  });

  it("REQ-TENANT-CAPA-003 [HIGH RISK]: PUT /:id with another org's responsibleId → 400, responsible unchanged", async () => {
    const orgA = await seedOrg({ orgId: "org-a", userId: "user-a" });
    const orgB = await seedOrg({ orgId: "org-b", userId: "user-b" });
    const capaId = await seedCapa({
      capaNumber: "CAPA-A-0001",
      organizationId: orgA.orgId,
      createdBy: orgA.userId,
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await capaRouter.request(`/${capaId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ responsibleId: orgB.userId }),
    });

    expect(res.status).toBe(400);
    const [row] = await db
      .select({ responsibleId: correctiveAction.responsibleId })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, capaId));
    expect(row?.responsibleId).toBeNull();
  });

  it("REQ-CAPA-007: the owner and the implementer cannot verify; an independent admin can", async () => {
    const org = await seedOrg({
      orgId: "org-sod",
      userId: "user-sod-implementer",
      role: "admin",
    });
    const owner = await seedExtraMember({
      orgId: org.orgId,
      userId: "user-sod-owner",
      role: "admin",
    });
    const independent = await seedExtraMember({
      orgId: org.orgId,
      userId: "user-sod-independent",
      role: "admin",
    });

    const [row] = await withStatusRepair((tx) =>
      tx
        .insert(correctiveAction)
        .values({
          capaNumber: "CAPA-SOD-1",
          organizationId: org.orgId,
          source: "nc_detection",
          title: "CAPA com responsável",
          description: "Responsável definido para o teste de segregação.",
          type: "corrective",
          severity: "minor",
          category: "procedure",
          status: "OPEN",
          responsibleId: owner.userId,
          createdBy: org.userId,
        })
        .returning({ id: correctiveAction.id }),
    );
    if (!row) throw new Error("seed failed");
    const id = row.id;

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const implementRes = await capaRouter.request(`/${id}/implement`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        implementationEvidence:
          "Procedimento revisado e equipe retreinada, com lista de presença.",
      }),
    });
    expect(implementRes.status).toBe(200);

    const verifyBody = JSON.stringify({
      effectivenessConfirmed: true,
      verificationNotes: "Eficácia confirmada em auditoria interna posterior.",
    });
    const stillImplemented = async () => {
      const [after] = await db
        .select({
          status: correctiveAction.status,
          verifiedBy: correctiveAction.verifiedBy,
        })
        .from(correctiveAction)
        .where(eq(correctiveAction.id, id));
      expect(after).toEqual({ status: "IMPLEMENTATION", verifiedBy: null });
    };

    const implementerVerify = await capaRouter.request(`/${id}/verify`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: verifyBody,
    });
    expect(implementerVerify.status).toBe(403);
    expect((await implementerVerify.json()).code).toBe("self_approval_blocked");
    await stillImplemented();

    loginAs({ userId: owner.userId, organizationId: org.orgId });
    const ownerVerify = await capaRouter.request(`/${id}/verify`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: verifyBody,
    });
    expect(ownerVerify.status).toBe(403);
    expect((await ownerVerify.json()).code).toBe("self_approval_blocked");
    await stillImplemented();

    loginAs({ userId: independent.userId, organizationId: org.orgId });
    const independentVerify = await capaRouter.request(`/${id}/verify`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: verifyBody,
    });
    expect(independentVerify.status).toBe(200);
    const [verified] = await db
      .select({
        status: correctiveAction.status,
        verifiedBy: correctiveAction.verifiedBy,
      })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, id));
    expect(verified).toEqual({
      status: "VERIFICATION",
      verifiedBy: independent.userId,
    });
  });

  it("REQ-CAPA-008: reassigning the CAPA does not make the former owner independent; an admin who never touched it can verify", async () => {
    const creator = await seedOrg({
      orgId: "org-hist",
      userId: "user-hist-creator",
      role: "admin",
    });
    const first = await seedExtraMember({
      orgId: creator.orgId,
      userId: "user-hist-first-owner",
      role: "admin",
    });
    const second = await seedExtraMember({
      orgId: creator.orgId,
      userId: "user-hist-second-owner",
      role: "admin",
    });

    loginAs({ userId: creator.userId, organizationId: creator.orgId });
    const created = await capaRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(makeCreatePayload({ responsibleId: first.userId })),
    });
    expect(created.status).toBe(201);
    const id: number = (await created.json()).id;

    const reassigned = await capaRouter.request(`/${id}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ responsibleId: second.userId }),
    });
    expect(reassigned.status).toBe(200);
    loginAs({ userId: second.userId, organizationId: creator.orgId });
    expect(
      (
        await capaRouter.request(`/${id}/implement`, {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({
            implementationEvidence:
              "Procedimento revisado e equipe retreinada.",
          }),
        })
      ).status,
    ).toBe(200);

    const body = JSON.stringify({
      effectivenessConfirmed: true,
      verificationNotes: "Eficácia confirmada em auditoria interna posterior.",
    });
    const refusals = await inSequence(
      [first.userId, second.userId],
      async (blocked) => {
        loginAs({ userId: blocked, organizationId: creator.orgId });
        const res = await capaRouter.request(`/${id}/verify`, {
          method: "POST",
          headers: JSON_HEADERS,
          body,
        });
        return { status: res.status, body: await res.json() };
      },
    );
    for (const refusal of refusals) {
      expect(refusal.status).toBe(403);
      expect(refusal.body.code).toBe("self_approval_blocked");
      expect(refusal.body.details).toEqual({
        independence_waiver_available: false,
      });
    }

    loginAs({ userId: creator.userId, organizationId: creator.orgId });
    const verified = await capaRouter.request(`/${id}/verify`, {
      method: "POST",
      headers: JSON_HEADERS,
      body,
    });
    expect(verified.status).toBe(200);
    const [row] = await db
      .select({
        verifiedBy: correctiveAction.verifiedBy,
        independence: correctiveAction.verificationIndependence,
        justification: correctiveAction.verificationIndependenceJustification,
      })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, id));
    expect(row).toEqual({
      verifiedBy: creator.userId,
      independence: "independent",
      justification: null,
    });
  });

  it("REQ-CAPA-009: a lab with one eligible verifier needs a written justification; a normal lab never waives", async () => {
    const sole = await seedOrg({
      orgId: "org-sole",
      userId: "user-sole-admin",
      role: "admin",
    });
    await seedExtraMember({
      orgId: sole.orgId,
      userId: "user-sole-technician",
      role: "technician",
    });
    const banned = await seedExtraMember({
      orgId: sole.orgId,
      userId: "user-sole-banned-admin",
      role: "admin",
    });
    await db
      .update(user)
      .set({ banned: true })
      .where(eq(user.id, banned.userId));

    const capaId = await seedCapa({
      capaNumber: "CAPA-SOLE-1",
      organizationId: sole.orgId,
      createdBy: sole.userId,
      status: "OPEN",
    });
    await db
      .update(correctiveAction)
      .set({ responsibleId: sole.userId })
      .where(eq(correctiveAction.id, capaId));

    loginAs({ userId: sole.userId, organizationId: sole.orgId });
    expect(
      (
        await capaRouter.request(`/${capaId}/implement`, {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({
            implementationEvidence:
              "Procedimento revisado e equipe retreinada.",
          }),
        })
      ).status,
    ).toBe(200);

    const verify = (extra: Record<string, unknown>) =>
      capaRouter.request(`/${capaId}/verify`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          effectivenessConfirmed: true,
          verificationNotes:
            "Eficácia confirmada em auditoria interna posterior.",
          ...extra,
        }),
      });

    const noJustification = await verify({});
    expect(noJustification.status).toBe(403);
    const refusal = await noJustification.json();
    expect(refusal.code).toBe("self_approval_blocked");
    expect(refusal.details).toEqual({ independence_waiver_available: true });

    expect((await verify({ independenceJustification: "só eu" })).status).toBe(
      400,
    );

    const [still] = await db
      .select({ status: correctiveAction.status })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, capaId));
    expect(still?.status).toBe("IMPLEMENTATION");

    const justification =
      "Laboratório com um único administrador; não há outro verificador habilitado.";
    const waived = await verify({ independenceJustification: justification });
    expect(waived.status).toBe(200);
    const waivedBody = await waived.json();
    expect(waivedBody.data).toMatchObject({
      status: "VERIFICATION",
      verifiedBy: sole.userId,
      verificationIndependence: "waived_single_verifier",
      verificationIndependenceJustification: justification,
    });

    const detail = await capaRouter.request(`/${capaId}`, {
      headers: JSON_HEADERS,
    });
    expect(await detail.json()).toMatchObject({
      verificationIndependence: "waived_single_verifier",
      verificationIndependenceJustification: justification,
    });

    const audit = await db
      .select({ changes: correctiveActionAuditLog.changes })
      .from(correctiveActionAuditLog)
      .where(eq(correctiveActionAuditLog.capaId, capaId));
    expect(audit.map((row) => row.changes)).toContainEqual(
      expect.objectContaining({
        verification_independence: "waived_single_verifier",
        independenceJustification: justification,
      }),
    );

    const normal = await seedOrg({
      orgId: "org-normal",
      userId: "user-normal-owner",
      role: "admin",
    });
    const peer = await seedExtraMember({
      orgId: normal.orgId,
      userId: "user-normal-peer",
      role: "admin",
    });
    const normalCapa = await seedCapa({
      capaNumber: "CAPA-NORMAL-1",
      organizationId: normal.orgId,
      createdBy: normal.userId,
      status: "IMPLEMENTATION",
    });
    await db
      .update(correctiveAction)
      .set({ responsibleId: normal.userId })
      .where(eq(correctiveAction.id, normalCapa));
    const verifyNormal = (extra: Record<string, unknown>) =>
      capaRouter.request(`/${normalCapa}/verify`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          effectivenessConfirmed: true,
          verificationNotes:
            "Eficácia confirmada em auditoria interna posterior.",
          ...extra,
        }),
      });

    loginAs({ userId: normal.userId, organizationId: normal.orgId });
    const ownerWithJustification = await verifyNormal({
      independenceJustification: justification,
    });
    expect(ownerWithJustification.status).toBe(403);
    expect((await ownerWithJustification.json()).details).toEqual({
      independence_waiver_available: false,
    });

    loginAs({ userId: peer.userId, organizationId: normal.orgId });
    expect(
      (await verifyNormal({ independenceJustification: justification })).status,
    ).toBe(200);
    const [independentRow] = await db
      .select({
        independence: correctiveAction.verificationIndependence,
        justification: correctiveAction.verificationIndependenceJustification,
      })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, normalCapa));
    expect(independentRow).toEqual({
      independence: "independent",
      justification: null,
    });
  });
});

describe("capaRouter — an ineffective verification (decision Q61)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("returns the CAPA to implementation, clears the implementation, and it cannot close", async () => {
    const lab = await seedOrg({ orgId: "org-q61", role: "owner" });
    const verifier = await seedExtraMember({
      orgId: lab.orgId,
      userId: "user-q61-verifier",
      role: "admin",
    });
    const capaId = await seedCapa({
      capaNumber: "CAPA-Q61",
      organizationId: lab.orgId,
      createdBy: lab.userId,
      status: "IMPLEMENTATION",
    });

    loginAs({ userId: verifier.userId, organizationId: lab.orgId });
    const res = await capaRouter.request(`/${capaId}/verify`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        effectivenessConfirmed: false,
        verificationNotes: "A falha voltou a ocorrer na verificação seguinte.",
      }),
    });
    expect(res.status).toBe(200);

    const [row] = await db
      .select({
        status: correctiveAction.status,
        implementedAt: correctiveAction.implementedAt,
        effectivenessConfirmed: correctiveAction.effectivenessConfirmed,
      })
      .from(correctiveAction)
      .where(eq(correctiveAction.id, capaId));
    expect(row).toEqual({
      status: "IMPLEMENTATION",
      implementedAt: null,
      effectivenessConfirmed: false,
    });

    const close = await capaRouter.request(`/${capaId}/close`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "tentativa" }),
    });
    expect(close.status).toBe(400);

    const reverify = await capaRouter.request(`/${capaId}/verify`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ effectivenessConfirmed: true }),
    });
    expect(reverify.status).toBe(400);
  });
});

describe("capaRouter — one create schema (strict payload)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it.each([
    ["an unparseable detectionDate", { detectionDate: "abc" }],
    ["an unparseable dueDate", { dueDate: "not-a-date" }],
  ])("POST / with %s → 400, no CAPA row", async (_label, patch) => {
    const org = await seedOrg({ orgId: "org-a", userId: "user-a" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await capaRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ...makeCreatePayload({ responsibleId: org.userId }),
        ...patch,
      }),
    });

    expect(res.status).toBe(400);
    const rows = await db
      .select({ id: correctiveAction.id })
      .from(correctiveAction);
    expect(rows).toHaveLength(0);
  });
});

function localMidnight(day: Date): Date {
  return new Date(day.getTime() + 3 * 60 * 60 * 1000);
}

describe("capaRouter — one definition of overdue", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-CAPA-010: the ?overdue filter, the summary and the row flag count the same CAPAs", async () => {
    const lab = await seedOrg({ orgId: "org-overdue", role: "admin" });
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const seed = (
      capaNumber: string,
      status: "OPEN" | "IMPLEMENTATION" | "VERIFICATION" | "CLOSED",
      dueDate: Date,
    ) =>
      seedCapa({
        capaNumber,
        organizationId: lab.orgId,
        createdBy: lab.userId,
        status,
        dueDate,
      });
    await seed("CAPA-LATE-OPEN", "OPEN", yesterday);
    await seed("CAPA-LATE-IMPL", "IMPLEMENTATION", yesterday);
    await seed("CAPA-LATE-VERIF", "VERIFICATION", yesterday);
    await seed("CAPA-LATE-CLOSED", "CLOSED", yesterday);
    await seed("CAPA-ON-TIME", "OPEN", nextWeek);

    loginAs({ userId: lab.userId, organizationId: lab.orgId });

    const overdueList = await capaRouter.request("/?overdue=true", {
      headers: JSON_HEADERS,
    });
    expect(overdueList.status).toBe(200);
    const overdueBody: {
      data: Array<{ capaNumber: string; isOverdue: boolean }>;
    } = await overdueList.json();
    expect(overdueBody.data.map((row) => row.capaNumber).toSorted()).toEqual([
      "CAPA-LATE-IMPL",
      "CAPA-LATE-OPEN",
    ]);

    const all = await capaRouter.request("/", { headers: JSON_HEADERS });
    const allBody: {
      data: Array<{ capaNumber: string; isOverdue: boolean }>;
    } = await all.json();
    expect(
      allBody.data
        .filter((row) => row.isOverdue)
        .map((row) => row.capaNumber)
        .toSorted(),
    ).toEqual(["CAPA-LATE-IMPL", "CAPA-LATE-OPEN"]);

    const summary = await capaRouter.request("/summary", {
      headers: JSON_HEADERS,
    });
    expect(summary.status).toBe(200);
    const summaryBody: { overdue: number } = await summary.json();
    expect(summaryBody.overdue).toBe(2);
  });

  it("REQ-CAPA-010: overdue is a calendar-day rule in the laboratory's zone: due today is not overdue, due yesterday is", async () => {
    const lab = await seedOrg({ orgId: "org-overdue-day", role: "admin" });
    const today = labToday();
    const yesterday = addCalendarDays(today, -1);
    const seed = (capaNumber: string, dueDate: Date) =>
      seedCapa({
        capaNumber,
        organizationId: lab.orgId,
        createdBy: lab.userId,
        status: "OPEN",
        dueDate,
      });
    await seed("CAPA-TODAY-LOCAL", localMidnight(today));
    await seed("CAPA-TODAY-UTC", today);
    await seed("CAPA-YESTERDAY-LOCAL", localMidnight(yesterday));
    await seed("CAPA-YESTERDAY-UTC", yesterday);

    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const expected = ["CAPA-YESTERDAY-LOCAL", "CAPA-YESTERDAY-UTC"];

    const overdueList = await capaRouter.request("/?overdue=true", {
      headers: JSON_HEADERS,
    });
    const overdueBody: { data: Array<{ capaNumber: string }> } =
      await overdueList.json();
    expect(overdueBody.data.map((row) => row.capaNumber).toSorted()).toEqual(
      expected,
    );

    const all = await capaRouter.request("/", { headers: JSON_HEADERS });
    const allBody: {
      data: Array<{ capaNumber: string; isOverdue: boolean }>;
    } = await all.json();
    expect(
      allBody.data
        .filter((row) => row.isOverdue)
        .map((row) => row.capaNumber)
        .toSorted(),
    ).toEqual(expected);

    const summary = await capaRouter.request("/summary", {
      headers: JSON_HEADERS,
    });
    const summaryBody: { overdue: number } = await summary.json();
    expect(summaryBody.overdue).toBe(2);
  });
});
