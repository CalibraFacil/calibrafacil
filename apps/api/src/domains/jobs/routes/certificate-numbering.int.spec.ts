import { beforeEach, describe, expect, it } from "vitest";
import { certificateNumberingRouter } from "./certificate-numbering";
import { db } from "@calibra-facil/db";
import {
  certificateNumberingProfile,
  certificateNumberingAuditLog,
} from "@calibra-facil/db/schema";
import { eq, and } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { grantUnitAdmin, seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedNumberingProfile(params: {
  organizationId: string;
  createdBy: string;
  labCode: string;
  name?: string;
}): Promise<number> {
  const config = {
    labCode: params.labCode,
    projectCode: null,
    numberTemplate: `{labCode}-{yyyy}-{seq}`,
    certificateNameTemplate: "Certificado {number}",
    sequence: {
      resetScope: "year" as const,
      startAt: 1,
      increment: 1,
      padding: 4,
    },
  };
  const [row] = await db
    .insert(certificateNumberingProfile)
    .values({
      organizationId: params.organizationId,
      name: params.name ?? "Padrao",
      config,
      createdBy: params.createdBy,
      updatedBy: params.createdBy,
    })
    .returning({ id: certificateNumberingProfile.id });
  if (!row) throw new Error("seedNumberingProfile: insert failed");
  return row.id;
}

async function seedAuditLogEntry(params: {
  organizationId: string;
  profileId: number;
  performedBy: string;
  action?: string;
}): Promise<void> {
  await db.insert(certificateNumberingAuditLog).values({
    organizationId: params.organizationId,
    profileId: params.profileId,
    action: params.action ?? "create",
    changes: { seeded: true },
    performedBy: params.performedBy,
  });
}

const VALID_PUT_PAYLOAD = {
  name: "Perfil Teste",
  config: {
    labCode: "TST",
    projectCode: null,
    numberTemplate: "{labCode}-{yyyy}-{seq}",
    certificateNameTemplate: "Certificado {number}",
    sequence: {
      resetScope: "year",
      startAt: 1,
      increment: 1,
      padding: 4,
    },
  },
};

describe("certificateNumberingRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-CNUM-001: GET / returns org A's config, NOT org B's (tenant isolation)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    await seedNumberingProfile({
      organizationId: orgA.orgId,
      createdBy: orgA.userId,
      labCode: "LABA",
    });
    await seedNumberingProfile({
      organizationId: orgB.orgId,
      createdBy: orgB.userId,
      labCode: "LABB",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await certificateNumberingRouter.request("/", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.profile.config.labCode).toBe("LABA");
    expect(body.profile.config.labCode).not.toBe("LABB");
  });

  it("REQ-CNUM-001: GET /audit-log returns org A's entries only (tenant isolation)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const profileAId = await seedNumberingProfile({
      organizationId: orgA.orgId,
      createdBy: orgA.userId,
      labCode: "LABA",
    });
    const profileBId = await seedNumberingProfile({
      organizationId: orgB.orgId,
      createdBy: orgB.userId,
      labCode: "LABB",
    });

    await seedAuditLogEntry({
      organizationId: orgA.orgId,
      profileId: profileAId,
      performedBy: orgA.userId,
      action: "create",
    });
    await seedAuditLogEntry({
      organizationId: orgB.orgId,
      profileId: profileBId,
      performedBy: orgB.userId,
      action: "create",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await certificateNumberingRouter.request("/audit-log", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    for (const entry of body.data) {
      expect(entry.profileId).toBe(profileAId);
      expect(entry.profileId).not.toBe(profileBId);
    }
    expect(body.data.length).toBe(1);
  });

  it("REQ-CNUM-002: PUT / with an unsupported token returns 400", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const payload = {
      name: "Perfil Inválido",
      config: {
        ...VALID_PUT_PAYLOAD.config,
        numberTemplate: "{labCode}-{bogus}-{seq}",
      },
    };

    const res = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/[Tt]okens? não suportados?/);
  });

  it("REQ-CNUM-002: PUT / with a numberTemplate missing {seq} returns 400", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const payload = {
      name: "Perfil Sem Seq",
      config: {
        ...VALID_PUT_PAYLOAD.config,
        numberTemplate: "{labCode}-{yyyy}",
      },
    };

    const res = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/\{seq\}/);
  });

  it("REQ-CNUM-002: PUT / with a valid config returns 200 and persists the config", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(VALID_PUT_PAYLOAD),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.profile).toBeDefined();
    expect(body.profile.config.labCode).toBe("TST");

    const [row] = await db
      .select()
      .from(certificateNumberingProfile)
      .where(eq(certificateNumberingProfile.organizationId, org.orgId));

    expect(row).toBeDefined();
    expect(row?.config.labCode).toBe("TST");
    expect(row?.config.numberTemplate).toBe("{labCode}-{yyyy}-{seq}");
    expect(row?.name).toBe("Perfil Teste");

    const auditRows = await db
      .select()
      .from(certificateNumberingAuditLog)
      .where(eq(certificateNumberingAuditLog.organizationId, org.orgId));

    expect(auditRows.length).toBeGreaterThanOrEqual(1);
  });

  it.each(["technician", "operator", "member"] as const)(
    "REQ-CNUM-003: GET / as %s → 200 (config read is open to any LAB member)",
    async (role) => {
      const org = await seedOrg({ orgId: "org-1", role });
      loginAs({ userId: org.userId, organizationId: org.orgId });

      const res = await certificateNumberingRouter.request("/", {
        headers: JSON_HEADERS,
      });

      expect(res.status).toBe(200);
    },
  );

  it("REQ-CNUM-003: GET / as admin → 200", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await certificateNumberingRouter.request("/", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
  });

  it("REQ-CNUM-003: PUT / as technician → 403", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "technician" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(VALID_PUT_PAYLOAD),
    });

    expect(res.status).toBe(403);
  });

  it("REQ-CNUM-003: PUT / as operator → 403", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(VALID_PUT_PAYLOAD),
    });

    expect(res.status).toBe(403);
  });

  it("REQ-CNUM-003: PUT / as member → 403", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "member" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(VALID_PUT_PAYLOAD),
    });

    expect(res.status).toBe(403);
  });

  it("REQ-CNUM-003: PUT / as admin → 200", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(VALID_PUT_PAYLOAD),
    });

    expect(res.status).toBe(200);
  });

  it("REQ-CNUM-006: PUT / as owner → 200", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "owner" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(VALID_PUT_PAYLOAD),
    });

    expect(res.status).toBe(200);
  });

  it("REQ-CNUM-006: PUT / as a single-unit unit_admin → 403 and nothing is persisted", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "technician" });
    await grantUnitAdmin(org);
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify(VALID_PUT_PAYLOAD),
    });

    expect(res.status).toBe(403);
    const profiles = await db
      .select()
      .from(certificateNumberingProfile)
      .where(eq(certificateNumberingProfile.organizationId, org.orgId));
    expect(profiles).toHaveLength(0);
    const audit = await db
      .select()
      .from(certificateNumberingAuditLog)
      .where(eq(certificateNumberingAuditLog.organizationId, org.orgId));
    expect(audit).toHaveLength(0);
  });

  it("REQ-CNUM-006: a unit_admin can still read GET /audit-log (read access unchanged)", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "technician" });
    await grantUnitAdmin(org);
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await certificateNumberingRouter.request("/audit-log", {
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
    });

    expect(res.status).toBe(200);
  });

  it("REQ-CNUM-004: after a valid PUT, GET /audit-log contains the change with performedBy and new config", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const putRes = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(VALID_PUT_PAYLOAD),
    });
    expect(putRes.status).toBe(200);

    const auditRes = await certificateNumberingRouter.request("/audit-log", {
      headers: JSON_HEADERS,
    });
    expect(auditRes.status).toBe(200);

    const auditBody = await auditRes.json();
    expect(auditBody.data.length).toBeGreaterThanOrEqual(1);

    const entry = auditBody.data[0];
    expect(entry.performedBy).toBe(org.userId);
    const newChanges = entry.changes?.new;
    expect(newChanges).toBeDefined();
    expect(newChanges.config.labCode).toBe("TST");
    expect(newChanges.name).toBe("Perfil Teste");

    const dbRows = await db
      .select()
      .from(certificateNumberingAuditLog)
      .where(
        and(
          eq(certificateNumberingAuditLog.organizationId, org.orgId),
          eq(certificateNumberingAuditLog.performedBy, org.userId),
        ),
      );

    expect(dbRows.length).toBeGreaterThanOrEqual(1);
    const dbEntry = dbRows[0];
    expect(dbEntry?.performedBy).toBe(org.userId);
  });

  it("REQ-CNUM-004: second PUT records action=update with old + new in changes", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const firstPayload = {
      name: "Primeiro Perfil",
      config: { ...VALID_PUT_PAYLOAD.config, labCode: "FIRST" },
    };
    const res1 = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(firstPayload),
    });
    expect(res1.status).toBe(200);

    const secondPayload = {
      name: "Segundo Perfil",
      config: { ...VALID_PUT_PAYLOAD.config, labCode: "SECND" },
    };
    const res2 = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(secondPayload),
    });
    expect(res2.status).toBe(200);

    const auditRes = await certificateNumberingRouter.request("/audit-log", {
      headers: JSON_HEADERS,
    });
    expect(auditRes.status).toBe(200);

    const auditBody = await auditRes.json();
    const updateEntry = auditBody.data[0];
    expect(updateEntry.action).toBe("update");
    expect(updateEntry.changes?.old?.config?.labCode).toBe("FIRST");
    expect(updateEntry.changes?.new?.config?.labCode).toBe("SECND");
  });

  it("REQ-CNUM-005: unauthenticated GET / → 401", async () => {
    logout();
    const res = await certificateNumberingRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });

  it("REQ-CNUM-005: unauthenticated PUT / → 401", async () => {
    logout();
    const res = await certificateNumberingRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(VALID_PUT_PAYLOAD),
    });
    expect(res.status).toBe(401);
  });

  it("REQ-CNUM-005: unauthenticated GET /audit-log → 401", async () => {
    logout();
    const res = await certificateNumberingRouter.request("/audit-log", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });
});
