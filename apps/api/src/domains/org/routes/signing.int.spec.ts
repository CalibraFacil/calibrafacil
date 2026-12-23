import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { signingRouter } from "./signing";
import { db } from "@calibra-facil/db";
import {
  organizationEventLog,
  organizationSigningCertificate,
  organizationUnit,
} from "@calibra-facil/db/schema";
import { eq, and } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { grantUnitAdmin, seedOrg } from "../../../../test/integration/seed";
import {
  openSigningCredential,
  signingKeyringFromEnv,
} from "@calibra-facil/signing";
import {
  makeFixtureCa,
  makeFixtureSigner,
} from "@calibra-facil/signing/testing";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const JSON_HEADERS = { "content-type": "application/json" };

const TEST_MASTER_KEY = Buffer.alloc(32).toString("base64");

let TEST_ENV: { SIGNING_MASTER_KEY: string; SIGNING_TRUST_STORE_FILE: string } =
  { SIGNING_MASTER_KEY: TEST_MASTER_KEY, SIGNING_TRUST_STORE_FILE: "" };
let fixtureCa: ReturnType<typeof makeFixtureCa>;

beforeAll(() => {
  fixtureCa = makeFixtureCa();
  const file = join(mkdtempSync(join(tmpdir(), "signing-int-")), "roots.pem");
  writeFileSync(file, fixtureCa.pem);
  TEST_ENV = {
    SIGNING_MASTER_KEY: TEST_MASTER_KEY,
    SIGNING_TRUST_STORE_FILE: file,
  };
}, 60_000);

const SENTINEL_P12 = "SENTINEL_P12";
const SENTINEL_PW = "SENTINEL_PW";
const SENTINEL_IV = "SENTINEL_IV";

async function seedSigningCert(params: {
  organizationId: string;
  unitId: number;
  createdBy: string;
  serialNumber?: string;
  isActive?: boolean;
  isDefault?: boolean;
  name?: string;
}): Promise<number> {
  const validFrom = new Date("2026-01-01T00:00:00.000Z");
  const validUntil = new Date("2027-01-01T00:00:00.000Z");

  const [row] = await db
    .insert(organizationSigningCertificate)
    .values({
      organizationId: params.organizationId,
      unitId: params.unitId,
      name: params.name ?? "Certificado de Teste",
      serialNumber: params.serialNumber ?? "SN-A-1",
      issuerCn: "AC Test",
      subjectCn: "LAB A",
      subjectIdentifier: {
        scheme: "BR_CPF",
        value: "00000000000",
        country: "BR",
      },
      validFrom,
      validUntil,
      encryptedP12: SENTINEL_P12,
      kekId: "k1",
      encryptedPassword: SENTINEL_PW,
      passwordIv: SENTINEL_IV,
      isActive: params.isActive ?? true,
      isDefault: params.isDefault ?? false,
      createdBy: params.createdBy,
    })
    .returning({ id: organizationSigningCertificate.id });

  if (!row) throw new Error("seedSigningCert: insert failed");
  return row.id;
}

describe("signingRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-SCERT-001: GET /certificates MUST NOT include encryptedP12 / encryptedPassword / passwordIv keys or sentinel values", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    const certId = await seedSigningCert({
      organizationId: org.orgId,
      unitId: org.unitId,
      createdBy: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await signingRouter.request("/certificates", {
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(org.unitId),
      },
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.certificates).toBeDefined();
    expect(body.certificates.length).toBeGreaterThanOrEqual(1);

    const cert = body.certificates.find((c: { id: number }) => c.id === certId);
    expect(cert).toBeDefined();

    for (const c of body.certificates) {
      expect(c).not.toHaveProperty("encryptedP12");
      expect(c).not.toHaveProperty("encryptedPassword");
      expect(c).not.toHaveProperty("passwordIv");
    }

    const rawJson = JSON.stringify(body);
    expect(rawJson).not.toContain(SENTINEL_P12);
    expect(rawJson).not.toContain(SENTINEL_PW);
    expect(rawJson).not.toContain(SENTINEL_IV);
  });

  it("REQ-SCERT-001: GET /certificates/:id MUST NOT include encryptedP12 / encryptedPassword / passwordIv keys or sentinel values", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    const certId = await seedSigningCert({
      organizationId: org.orgId,
      unitId: org.unitId,
      createdBy: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await signingRouter.request(`/certificates/${certId}`, {
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(org.unitId),
      },
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body).not.toHaveProperty("encryptedP12");
    expect(body).not.toHaveProperty("encryptedPassword");
    expect(body).not.toHaveProperty("passwordIv");

    const rawJson = JSON.stringify(body);
    expect(rawJson).not.toContain(SENTINEL_P12);
    expect(rawJson).not.toContain(SENTINEL_PW);
    expect(rawJson).not.toContain(SENTINEL_IV);

    expect(body.id).toBe(certId);
    expect(body.serialNumber).toBe("SN-A-1");
    expect(body.status).toBeDefined();
  });

  it("REQ-SCERT-002: POST /certificates seals the P12 and password as an envelope (kek id + format version), DB-verified, and they open again", async () => {
    const plainPassword = "s3cret-pw-test";
    const signer = makeFixtureSigner(fixtureCa, { password: plainPassword });

    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await signingRouter.request(
      "/certificates",
      {
        method: "POST",
        headers: {
          ...JSON_HEADERS,
          "x-active-unit-id": String(org.unitId),
        },
        body: JSON.stringify({
          name: "Certificado Upload Teste",
          p12Base64: signer.p12.toString("base64"),
          password: plainPassword,
        }),
      },
      TEST_ENV,
    );

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.certificate).toBeDefined();
    expect(body.certificate).not.toHaveProperty("encryptedP12");
    expect(body.certificate).not.toHaveProperty("encryptedPassword");
    expect(body.certificate).not.toHaveProperty("passwordIv");
    expect(JSON.stringify(body)).not.toContain(plainPassword);

    const certId = body.certificate.id;
    expect(typeof certId).toBe("number");

    const [row] = await db
      .select()
      .from(organizationSigningCertificate)
      .where(eq(organizationSigningCertificate.id, certId));

    if (!row) throw new Error("REQ-SCERT-002: no row found in DB after insert");

    expect(row.encryptedPassword).not.toContain(plainPassword);
    expect(row.encryptedP12).not.toBe(signer.p12.toString("base64"));
    expect(row.kekId).toBe("k1");
    expect(row.custodyFormatVersion).toBe(2);
    expect(row.encryptedP12.startsWith("enc:v2:k1:")).toBe(true);
    expect(row.encryptedPassword.startsWith("enc:v2:k1:")).toBe(true);
    expect(row.passwordIv.length).toBeGreaterThan(0);

    const keyring = signingKeyringFromEnv(TEST_ENV);
    if (!keyring) throw new Error("no keyring");
    const binding = {
      organizationId: row.organizationId,
      unitId: row.unitId,
      serialNumber: row.serialNumber,
    };
    const opened = openSigningCredential(
      {
        encryptedP12: row.encryptedP12,
        encryptedPassword: row.encryptedPassword,
        passwordIv: row.passwordIv,
        kekId: row.kekId,
        formatVersion: row.custodyFormatVersion,
      },
      binding,
      keyring,
    );
    expect(opened.password).toBe(plainPassword);
    expect(opened.p12.toString("hex")).toBe(signer.p12.toString("hex"));

    for (const other of [
      { ...binding, organizationId: "org-other" },
      { ...binding, unitId: binding.unitId + 1 },
    ]) {
      expect(() =>
        openSigningCredential(
          {
            encryptedP12: row.encryptedP12,
            encryptedPassword: row.encryptedPassword,
            passwordIv: row.passwordIv,
            kekId: row.kekId,
            formatVersion: row.custodyFormatVersion,
          },
          other,
          keyring,
        ),
      ).toThrow();
    }
  });

  it("REQ-SCERT-003: GET /certificates/:id for another org's cert → 404, org B row unchanged", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const certBId = await seedSigningCert({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
      createdBy: orgB.userId,
      serialNumber: "SN-B-1",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });

    const res = await signingRouter.request(`/certificates/${certBId}`, {
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(orgA.unitId),
      },
    });

    expect(res.status).toBe(404);

    const [row] = await db
      .select({ id: organizationSigningCertificate.id })
      .from(organizationSigningCertificate)
      .where(eq(organizationSigningCertificate.id, certBId));
    expect(row?.id).toBe(certBId);
  });

  it("REQ-SCERT-003: POST /certificates/:id/set-default for another org's cert → 404", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const certBId = await seedSigningCert({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
      createdBy: orgB.userId,
      serialNumber: "SN-B-2",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });

    const res = await signingRouter.request(
      `/certificates/${certBId}/set-default`,
      {
        method: "POST",
        headers: {
          ...JSON_HEADERS,
          "x-active-unit-id": String(orgA.unitId),
        },
      },
    );

    expect(res.status).toBe(404);
  });

  it("REQ-SCERT-003: DELETE /certificates/:id for another org's cert → 404, org B row isActive unchanged (DB-verified)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const certBId = await seedSigningCert({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
      createdBy: orgB.userId,
      serialNumber: "SN-B-3",
      isActive: true,
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });

    const res = await signingRouter.request(`/certificates/${certBId}`, {
      method: "DELETE",
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(orgA.unitId),
      },
      body: JSON.stringify({ reason: "cross-tenant attack" }),
    });

    expect(res.status).toBe(404);

    const [row] = await db
      .select({
        isActive: organizationSigningCertificate.isActive,
        revokedReason: organizationSigningCertificate.revokedReason,
      })
      .from(organizationSigningCertificate)
      .where(eq(organizationSigningCertificate.id, certBId));

    expect(row?.isActive).toBe(true);
    expect(row?.revokedReason).toBeNull();
  });

  it("REQ-SCERT-003: GET /certificates for org A returns ONLY org A's certs — definite count", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    await seedSigningCert({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      createdBy: orgA.userId,
      serialNumber: "SN-A-100",
      name: "Cert Alpha",
    });
    await seedSigningCert({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
      createdBy: orgB.userId,
      serialNumber: "SN-B-100",
      name: "Cert Beta",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });

    const res = await signingRouter.request("/certificates", {
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(orgA.unitId),
      },
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.certificates).toHaveLength(1);
    expect(body.certificates[0].name).toBe("Cert Alpha");

    const rawJson = JSON.stringify(body);
    expect(rawJson).not.toContain("Cert Beta");
  });

  it("REQ-SCERT-004: GET /certificates as technician → 403 (RBAC custody gate)", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "technician" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await signingRouter.request("/certificates", {
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(org.unitId),
      },
    });

    if (res.status === 200) {
      throw new Error(
        "ESCALATION: REQ-SCERT-004 — technician received 200 from GET /certificates; RBAC custody gate appears broken",
      );
    }

    expect(res.status).toBe(403);
  });

  it("REQ-SCERT-004: GET /certificates as admin → 200 (RBAC custody gate passes for admin)", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await signingRouter.request("/certificates", {
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(org.unitId),
      },
    });

    expect(res.status).toBe(200);
  });

  it("REQ-SCERT-004: GET /certificates as operator → 403", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await signingRouter.request("/certificates", {
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(org.unitId),
      },
    });

    if (res.status === 200) {
      throw new Error(
        "ESCALATION: REQ-SCERT-004 — operator received 200 from GET /certificates; RBAC custody gate appears broken",
      );
    }

    expect(res.status).toBe(403);
  });

  it("REQ-SCERT-004: GET /certificates as member → 403", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "member" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await signingRouter.request("/certificates", {
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(org.unitId),
      },
    });

    if (res.status === 200) {
      throw new Error(
        "ESCALATION: REQ-SCERT-004 — member received 200 from GET /certificates; RBAC custody gate appears broken",
      );
    }

    expect(res.status).toBe(403);
  });

  it("REQ-SCERT-005: POST /certificates/:id/set-default on a REVOKED cert → 400", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    const certId = await seedSigningCert({
      organizationId: org.orgId,
      unitId: org.unitId,
      createdBy: org.userId,
      isActive: false,
      isDefault: false,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await signingRouter.request(
      `/certificates/${certId}/set-default`,
      {
        method: "POST",
        headers: {
          ...JSON_HEADERS,
          "x-active-unit-id": String(org.unitId),
        },
      },
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(JSON.stringify(body)).toMatch(/revog/i);
  });

  it("REQ-SCERT-005: DELETE /certificates/:id on already-revoked cert → 400", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    const certId = await seedSigningCert({
      organizationId: org.orgId,
      unitId: org.unitId,
      createdBy: org.userId,
      isActive: false,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await signingRouter.request(`/certificates/${certId}`, {
      method: "DELETE",
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(org.unitId),
      },
      body: JSON.stringify({ reason: "tentativa de dupla revogação" }),
    });

    expect(res.status).toBe(400);
  });

  it("REQ-SCERT-005: DELETE /certificates/:id on active cert → 200, row isActive false + revokedReason set (DB-verified)", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    const certId = await seedSigningCert({
      organizationId: org.orgId,
      unitId: org.unitId,
      createdBy: org.userId,
      isActive: true,
      isDefault: false,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await signingRouter.request(`/certificates/${certId}`, {
      method: "DELETE",
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(org.unitId),
      },
      body: JSON.stringify({ reason: "certificado comprometido" }),
    });

    expect(res.status).toBe(200);

    const [row] = await db
      .select({
        isActive: organizationSigningCertificate.isActive,
        isDefault: organizationSigningCertificate.isDefault,
        revokedAt: organizationSigningCertificate.revokedAt,
        revokedReason: organizationSigningCertificate.revokedReason,
        revokedBy: organizationSigningCertificate.revokedBy,
      })
      .from(organizationSigningCertificate)
      .where(
        and(
          eq(organizationSigningCertificate.id, certId),
          eq(organizationSigningCertificate.organizationId, org.orgId),
        ),
      );

    expect(row?.isActive).toBe(false);
    expect(row?.isDefault).toBe(false);
    expect(row?.revokedAt).not.toBeNull();
    expect(row?.revokedReason).toBe("certificado comprometido");
    expect(row?.revokedBy).toBe(org.userId);
  });

  it("REQ-SCERT-006: unauthenticated GET /certificates → 401", async () => {
    logout();
    const res = await signingRouter.request("/certificates", {
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": "1",
      },
    });
    expect(res.status).toBe(401);
  });

  it("REQ-CMP-SIGN-POL-001: PATCH /policy toggles organization_unit.require_signature (DB + GET round-trip)", async () => {
    const org = await seedOrg({ orgId: "org-pol", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const patch = await signingRouter.request("/policy", {
      method: "PATCH",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ requireSignature: true }),
    });
    expect(patch.status).toBe(200);
    expect(await patch.json()).toEqual({ requireSignature: true });

    const [row] = await db
      .select({ requireSignature: organizationUnit.requireSignature })
      .from(organizationUnit)
      .where(eq(organizationUnit.id, org.unitId));
    expect(row?.requireSignature).toBe(true);

    const list = await signingRouter.request("/certificates", {
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
    });
    expect(list.status).toBe(200);
    const listBody = await list.json();
    expect(listBody.requireSignature).toBe(true);

    const revert = await signingRouter.request("/policy", {
      method: "PATCH",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ requireSignature: false }),
    });
    expect(revert.status).toBe(200);
    expect(await revert.json()).toEqual({ requireSignature: false });
  });

  it("REQ-CMP-SIGN-POL-002 [HIGH RISK]: technician cannot change the signing policy (403), flag unchanged (DB-verified)", async () => {
    const org = await seedOrg({ orgId: "org-pol-rbac", role: "technician" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await signingRouter.request("/policy", {
      method: "PATCH",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ requireSignature: true }),
    });
    expect(res.status).toBe(403);

    const [row] = await db
      .select({ requireSignature: organizationUnit.requireSignature })
      .from(organizationUnit)
      .where(eq(organizationUnit.id, org.unitId));
    expect(row?.requireSignature).toBe(false);
  });

  const REASON = "O laboratório decidiu deixar de assinar digitalmente.";

  async function patchUnsigned(
    org: { unitId: number },
    body: Record<string, unknown>,
  ) {
    return signingRouter.request("/unsigned-issuance", {
      method: "PATCH",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify(body),
    });
  }

  async function unitRow(unitId: number) {
    const [row] = await db
      .select({
        reason: organizationUnit.unsignedIssuanceReason,
        setBy: organizationUnit.unsignedIssuanceSetBy,
        setAt: organizationUnit.unsignedIssuanceSetAt,
      })
      .from(organizationUnit)
      .where(eq(organizationUnit.id, unitId));
    return row;
  }

  async function auditRows(orgId: string) {
    return db
      .select()
      .from(organizationEventLog)
      .where(eq(organizationEventLog.organizationId, orgId));
  }

  it("REQ-Q51-001 [HIGH RISK]: an admin enables it with a reason: stored with who/when, audited in the organization trail, and GET reflects it", async () => {
    const org = await seedOrg({ orgId: "org-q51", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patchUnsigned(org, { enabled: true, reason: REASON });

    expect(res.status).toBe(200);
    const row = await unitRow(org.unitId);
    expect(row?.reason).toBe(REASON);
    expect(row?.setBy).toBe(org.userId);
    expect(row?.setAt).toBeInstanceOf(Date);

    const audit = await auditRows(org.orgId);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      action: "signing.unsigned_issuance_enabled",
      entityType: "organization_unit",
      entityId: String(org.unitId),
      unitId: org.unitId,
      actorUserId: org.userId,
    });
    expect(audit[0]?.details).toMatchObject({
      enabled: true,
      wasEnabled: false,
      reason: REASON,
    });

    const list = await signingRouter.request("/certificates", {
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
    });
    expect((await list.json()).unsignedIssuance).toMatchObject({
      enabled: true,
      reason: REASON,
    });
  });

  it("REQ-Q51-002: disabling clears the setting and is audited too, keeping the previous reason in the trail", async () => {
    const org = await seedOrg({ orgId: "org-q51-off", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    await patchUnsigned(org, { enabled: true, reason: REASON });

    const res = await patchUnsigned(org, { enabled: false });

    expect(res.status).toBe(200);
    expect(await unitRow(org.unitId)).toMatchObject({
      reason: null,
      setBy: null,
      setAt: null,
    });
    const audit = await auditRows(org.orgId);
    expect(audit.map((row) => row.action).toSorted()).toEqual([
      "signing.unsigned_issuance_disabled",
      "signing.unsigned_issuance_enabled",
    ]);
    expect(
      audit.find((row) => row.action === "signing.unsigned_issuance_disabled")
        ?.details,
    ).toMatchObject({ wasEnabled: true, previousReason: REASON });
  });

  it.each([
    ["no reason", { enabled: true }],
    ["an empty reason", { enabled: true, reason: "   " }],
    ["a too short reason", { enabled: true, reason: "curto" }],
  ])(
    "REQ-Q51-003 [HIGH RISK]: %s is refused (400) and nothing is stored or audited",
    async (_name, body) => {
      const org = await seedOrg({ orgId: "org-q51-bad", role: "admin" });
      loginAs({ userId: org.userId, organizationId: org.orgId });

      const res = await patchUnsigned(org, body);

      expect(res.status).toBe(400);
      expect((await unitRow(org.unitId))?.reason).toBeNull();
      expect(await auditRows(org.orgId)).toHaveLength(0);
    },
  );

  it("REQ-Q51-004 [HIGH RISK]: a technician and a single-unit unit_admin are refused (403): only admin/owner may stop a lab from signing", async () => {
    const tech = await seedOrg({ orgId: "org-q51-tech", role: "technician" });
    loginAs({ userId: tech.userId, organizationId: tech.orgId });
    expect(
      (await patchUnsigned(tech, { enabled: true, reason: REASON })).status,
    ).toBe(403);

    const unitAdmin = await seedOrg({
      orgId: "org-q51-ua",
      role: "technician",
    });
    await grantUnitAdmin(unitAdmin);
    loginAs({ userId: unitAdmin.userId, organizationId: unitAdmin.orgId });
    expect(
      (await patchUnsigned(unitAdmin, { enabled: true, reason: REASON }))
        .status,
    ).toBe(403);

    expect((await unitRow(tech.unitId))?.reason).toBeNull();
    expect((await unitRow(unitAdmin.unitId))?.reason).toBeNull();
    expect(await auditRows(tech.orgId)).toHaveLength(0);
    expect(await auditRows(unitAdmin.orgId)).toHaveLength(0);
  });

  it("REQ-Q51-005: an unauthenticated request is refused (401)", async () => {
    logout();
    const res = await signingRouter.request("/unsigned-issuance", {
      method: "PATCH",
      headers: { ...JSON_HEADERS, "x-active-unit-id": "1" },
      body: JSON.stringify({ enabled: true, reason: REASON }),
    });
    expect(res.status).toBe(401);
  });

  it("REQ-Q51-006: it is never implicit: a fresh unit has it off, and an owner can set it too", async () => {
    const org = await seedOrg({ orgId: "org-q51-owner", role: "owner" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    expect((await unitRow(org.unitId))?.reason).toBeNull();

    const res = await patchUnsigned(org, { enabled: true, reason: REASON });

    expect(res.status).toBe(200);
    expect((await unitRow(org.unitId))?.reason).toBe(REASON);
  });

  it("REQ-Q51-007: 'assinatura obrigatória' and 'emitir sem assinatura' exclude each other (409 both ways)", async () => {
    const org = await seedOrg({ orgId: "org-q51-excl", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    await signingRouter.request("/policy", {
      method: "PATCH",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ requireSignature: true }),
    });
    expect(
      (await patchUnsigned(org, { enabled: true, reason: REASON })).status,
    ).toBe(409);
    expect((await unitRow(org.unitId))?.reason).toBeNull();

    await signingRouter.request("/policy", {
      method: "PATCH",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ requireSignature: false }),
    });
    await patchUnsigned(org, { enabled: true, reason: REASON });
    const res = await signingRouter.request("/policy", {
      method: "PATCH",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ requireSignature: true }),
    });
    expect(res.status).toBe(409);
  });

  it.each([
    [
      "PATCH /unsigned-issuance",
      () => ({
        path: "/unsigned-issuance",
        body: { enabled: true, reason: REASON },
      }),
    ],
    [
      "PATCH /policy",
      () => ({ path: "/policy", body: { requireSignature: true } }),
    ],
  ])(
    "REQ-Q51-008 [HIGH RISK]: %s waits for the unit's row lock",
    async (_name, build) => {
      const org = await seedOrg({ orgId: "org-q51-lock", role: "admin" });
      loginAs({ userId: org.userId, organizationId: org.orgId });
      const { path, body } = build();
      let release: () => void = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      let locked: () => void = () => {};
      const lockTaken = new Promise<void>((resolve) => {
        locked = resolve;
      });
      const holder = db.transaction(async (tx) => {
        await tx
          .select({ id: organizationUnit.id })
          .from(organizationUnit)
          .where(eq(organizationUnit.id, org.unitId))
          .for("update");
        locked();
        await held;
      });
      await lockTaken;

      let settled = false;
      const request = Promise.resolve(
        signingRouter.request(path, {
          method: "PATCH",
          headers: {
            ...JSON_HEADERS,
            "x-active-unit-id": String(org.unitId),
          },
          body: JSON.stringify(body),
        }),
      ).then((res: Response) => {
        settled = true;
        return res;
      });
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(settled, "the write must wait for the row lock").toBe(false);

      release();
      await holder;
      expect((await request).status).toBe(200);
    },
  );

  it("REQ-Q51-009: two concurrent opposite writes never leave both switched on", async () => {
    const org = await seedOrg({ orgId: "org-q51-race", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const headers = {
      ...JSON_HEADERS,
      "x-active-unit-id": String(org.unitId),
    };

    const results = await Promise.all([
      signingRouter.request("/policy", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ requireSignature: true }),
      }),
      patchUnsigned(org, { enabled: true, reason: REASON }),
    ]);

    expect(results.map((res) => res.status).toSorted()).toEqual([200, 409]);
    const [row] = await db
      .select({
        requireSignature: organizationUnit.requireSignature,
        reason: organizationUnit.unsignedIssuanceReason,
      })
      .from(organizationUnit)
      .where(eq(organizationUnit.id, org.unitId));
    expect(Boolean(row?.requireSignature) && Boolean(row?.reason)).toBe(false);
  });
});
