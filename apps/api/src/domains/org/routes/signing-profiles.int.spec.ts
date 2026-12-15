import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  organization,
  organizationComplianceAuditLog,
  organizationSigningCertificate,
  organizationUnit,
} from "@calibra-facil/db/schema";
import { signingCertificateEndpoints } from "@calibra-facil/contracts";
import {
  makeFixtureCa,
  makeFixtureSigner,
  type FixtureCa,
} from "@calibra-facil/signing/testing";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg, type SeededOrg } from "../../../../test/integration/seed";
import { signingRouter } from "./signing";

let ca: FixtureCa;
let workDir: string;
let trustStoreFile: string;

beforeAll(() => {
  ca = makeFixtureCa("Fixture Commercial CA");
  workDir = mkdtempSync(join(tmpdir(), "signing-profiles-"));
  trustStoreFile = join(workDir, "anchors.pem");
  writeFileSync(trustStoreFile, ca.pem);
}, 120_000);

afterAll(() => rmSync(workDir, { recursive: true, force: true }));

const MASTER_KEY = randomBytes(32).toString("base64");

function env() {
  return {
    SIGNING_MASTER_KEY: MASTER_KEY,
    SIGNING_TRUST_STORE_FILE: trustStoreFile,
  };
}

function request(method: string, path: string, unitId: number, body?: unknown) {
  return signingRouter.request(
    path,
    {
      method,
      headers: {
        "content-type": "application/json",
        "x-active-unit-id": String(unitId),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env(),
  );
}

async function seedLab(orgId: string, country: string): Promise<SeededOrg> {
  const org = await seedOrg({ orgId, role: "owner" });
  await db
    .update(organization)
    .set({ country })
    .where(eq(organization.id, org.orgId));
  loginAs({ userId: org.userId, organizationId: org.orgId });
  return org;
}

async function profileOf(org: SeededOrg) {
  const response = await request("GET", "/profile", org.unitId);
  expect(response.status).toBe(200);
  return signingCertificateEndpoints.getProfile.response.parse(
    await response.json(),
  ).profile;
}

function upload(org: SeededOrg, p12: Buffer) {
  return request("POST", "/certificates", org.unitId, {
    name: "Seal 2026",
    p12Base64: p12.toString("base64"),
    password: "senha",
    setAsDefault: true,
  });
}

describe("signing profiles", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("gives each country its default, and a Brazilian lab keeps ICP-Brasil", async () => {
    const br = await seedLab("lab-br", "BR");
    expect(await profileOf(br)).toMatchObject({
      current: "icp_brasil",
      stored: null,
      countryDefault: "icp_brasil",
      allowed: ["icp_brasil", "pades_advanced"],
    });
    const de = await seedLab("lab-de", "DE");
    expect(await profileOf(de)).toMatchObject({
      current: "named_release",
      allowed: [
        "eu_seal_qualified_certificate",
        "pades_advanced",
        "named_release",
      ],
    });
  });

  it("stores a chosen profile and TSA, audits the change, and refuses a profile the country does not offer", async () => {
    const fr = await seedLab("lab-fr", "FR");
    const refused = await request("PATCH", "/profile", fr.unitId, {
      profile: "named_release",
      tsaUrl: null,
    });
    expect(refused.status).toBe(400);

    const chosen = await request("PATCH", "/profile", fr.unitId, {
      profile: "pades_advanced",
      tsaUrl: "https://tsa.example.eu/tsp",
    });
    expect(chosen.status).toBe(200);
    const state = signingCertificateEndpoints.setProfile.response.parse(
      await chosen.json(),
    ).profile;
    expect(state).toMatchObject({
      current: "pades_advanced",
      stored: "pades_advanced",
      tsaUrl: "https://tsa.example.eu/tsp",
    });

    const audit = await db
      .select()
      .from(organizationComplianceAuditLog)
      .where(
        and(
          eq(organizationComplianceAuditLog.organizationId, fr.orgId),
          eq(
            organizationComplianceAuditLog.action,
            "signing_policy.profile_changed",
          ),
        ),
      );
    expect(audit).toHaveLength(1);
    expect(audit[0]?.changes).toMatchObject({
      before: { profile: null, effective: "eu_seal_qualified_certificate" },
      after: {
        profile: "pades_advanced",
        tsaUrl: "https://tsa.example.eu/tsp",
      },
    });
  });

  it("refuses a profile without signature while a unit requires one, and the reverse", async () => {
    const de = await seedLab("lab-de-required", "DE");
    await db
      .update(organization)
      .set({ signingProfile: "eu_seal_qualified_certificate" })
      .where(eq(organization.id, de.orgId));
    await db
      .update(organizationUnit)
      .set({ requireSignature: true })
      .where(eq(organizationUnit.id, de.unitId));

    const refused = await request("PATCH", "/profile", de.unitId, {
      profile: "named_release",
      tsaUrl: null,
    });
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({
      code: "signature_required_in_unit",
    });

    await db
      .update(organizationUnit)
      .set({ requireSignature: false })
      .where(eq(organizationUnit.id, de.unitId));
    const named = await request("PATCH", "/profile", de.unitId, {
      profile: "named_release",
      tsaUrl: null,
    });
    expect(named.status).toBe(200);
    const policy = await request("PATCH", "/policy", de.unitId, {
      requireSignature: true,
    });
    expect(policy.status).toBe(409);
    expect(await policy.json()).toMatchObject({
      code: "signing_profile_without_signature",
    });
  });

  it("validates an upload for the lab's profile and stores the identifier and the profile", async () => {
    const gb = await seedLab("lab-gb", "GB");
    const p12 = makeFixtureSigner(ca, {
      password: "senha",
      commonName: "Example Calibration Ltd",
      organizationIdentifier: "VATGB-123456789",
    }).p12;

    const accepted = await upload(gb, p12);
    expect(accepted.status, await accepted.clone().text()).toBe(200);
    const [stored] = await db
      .select()
      .from(organizationSigningCertificate)
      .where(eq(organizationSigningCertificate.organizationId, gb.orgId));
    expect(stored).toMatchObject({
      signingProfile: "pades_advanced",
      subjectIdentifier: {
        scheme: "GB_VAT",
        value: "GB123456789",
        country: "GB",
      },
      qualifiedService: null,
    });

    const list = signingCertificateEndpoints.list.response.parse(
      await (await request("GET", "/certificates", gb.unitId)).json(),
    );
    expect(list.certificates[0]).toMatchObject({
      signingProfile: "pades_advanced",
      subjectIdentifier: { scheme: "GB_VAT", value: "GB123456789" },
    });
  });

  it("refuses, for an EU seal, a certificate whose issuer is not on the EU trusted list, and stores nothing", async () => {
    const fr = await seedLab("lab-fr-seal", "FR");
    const p12 = makeFixtureSigner(ca, {
      password: "senha",
      commonName: "Laboratoire Exemple",
      organizationIdentifier: "VATFR-12345678901",
      qcTypes: ["eseal"],
    }).p12;

    const refused = await upload(fr, p12);
    expect(refused.status).toBe(422);
    expect(await refused.json()).toMatchObject({
      details: {
        reason: "NOT_ON_EU_TRUSTED_LIST",
        profile: "eu_seal_qualified_certificate",
      },
    });
    expect(
      await db
        .select()
        .from(organizationSigningCertificate)
        .where(eq(organizationSigningCertificate.organizationId, fr.orgId)),
    ).toEqual([]);
  });

  it("checks a UK lab's seal against the UK and the EU trusted lists, and names both when it refuses", async () => {
    const gb = await seedLab("lab-gb-seal", "GB");
    const chosen = await request("PATCH", "/profile", gb.unitId, {
      profile: "eu_seal_qualified_certificate",
      tsaUrl: "https://tsa.example.uk/tsp",
    });
    expect(chosen.status).toBe(200);
    const state = signingCertificateEndpoints.setProfile.response.parse(
      await chosen.json(),
    ).profile;
    expect(state.trustLists.map((entry) => entry.list)).toEqual(["uk", "eu"]);

    const p12 = makeFixtureSigner(ca, {
      password: "senha",
      commonName: "Example Calibration Ltd",
      organizationIdentifier: "VATGB-123456789",
      qcTypes: ["eseal"],
    }).p12;
    const refused = await upload(gb, p12);
    expect(refused.status).toBe(422);
    expect(await refused.json()).toMatchObject({
      details: {
        reason: "NOT_ON_TRUSTED_LIST",
        profile: "eu_seal_qualified_certificate",
      },
    });

    const fr = await seedLab("lab-fr-lists", "FR");
    expect((await profileOf(fr)).trustLists).toMatchObject([{ list: "eu" }]);
  });

  it("refuses an upload under a profile that uses no certificate", async () => {
    const us = await seedLab("lab-us", "US");
    const p12 = makeFixtureSigner(ca, { password: "senha" }).p12;
    const refused = await upload(us, p12);
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({
      code: "signing_profile_without_certificate",
    });
  });
});
