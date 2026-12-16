import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  issuedCertificateSnapshot,
  legalMetrologyAuthorization,
  organization,
  organizationComplianceAuditLog,
  organizationEventLog,
  partyIdentifier,
} from "@calibra-facil/db/schema";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import {
  seedApprovedJob,
  seedBillingLab,
} from "../../../../test/integration/billing-fixtures";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { organizationProfileRouter } from "./organization-profile";
import { unitsRouter } from "./units";

const JSON_HEADERS = { "content-type": "application/json" } as const;

function patch(body: unknown) {
  return organizationProfileRouter.request("/profile", {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
}

function getProfile() {
  return organizationProfileRouter.request("/profile");
}

function patchUnit(unitId: number, body: unknown) {
  return unitsRouter.request(`/admin/units/${unitId}`, {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
}

async function labRow(orgId: string) {
  const [row] = await db
    .select()
    .from(organization)
    .where(eq(organization.id, orgId));
  if (!row) throw new Error(`organization ${orgId} vanished`);
  return row;
}

async function identifiersOf(orgId: string) {
  return db
    .select()
    .from(partyIdentifier)
    .where(eq(partyIdentifier.organizationId, orgId));
}

const FRENCH_LAB = {
  country: "FR",
  identifiers: [
    { scheme: "FR_SIREN", value: "443061841", isPrimary: true },
    { scheme: "EU_VAT", value: "FR64443061841" },
  ],
  street: "Rue de la Métrologie",
  number: "12",
  postalCode: "69003",
  city: "LYON",
};

describe("organization profile: international laboratories", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("a French laboratory saves its country, SIREN, VAT number and address, and GET returns them", async () => {
    const org = await seedOrg({ orgId: "lab-fr", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patch(FRENCH_LAB);
    expect(res.status).toBe(200);
    const saved = await res.json();
    expect(saved).toMatchObject({
      country: "FR",
      countryConfirmed: true,
      postalCode: "69003",
      city: "LYON",
    });
    expect(saved).not.toHaveProperty("cnpj");
    expect(saved).not.toHaveProperty("cep");

    const read = await getProfile();
    expect(read.status).toBe(200);
    const body = await read.json();
    expect(body).toMatchObject({
      country: "FR",
      countryConfirmed: true,
      countryLocked: false,
      currency: "BRL",
      enabledModules: [],
      postalCode: "69003",
      city: "LYON",
      street: "Rue de la Métrologie",
    });
    expect(body.identifiers).toEqual([
      expect.objectContaining({
        scheme: "FR_SIREN",
        value: "443061841",
        display: "443 061 841",
        isPrimary: true,
        validationState: "valid",
        issuingCountry: "FR",
      }),
      expect.objectContaining({
        scheme: "EU_VAT",
        value: "FR64443061841",
        isPrimary: false,
        validationState: "valid",
      }),
    ]);

    const row = await labRow(org.orgId);
    expect(row).toMatchObject({
      country: "FR",
      countryConfirmed: true,
      postalCode: "69003",
      subdivision: null,
    });

    const [event] = await db
      .select()
      .from(organizationEventLog)
      .where(eq(organizationEventLog.organizationId, org.orgId));
    expect(event?.details).toMatchObject({
      fields: expect.arrayContaining(["country", "identifiers"]),
      claims: expect.arrayContaining([
        { field: "country", from: null, to: "FR" },
        expect.objectContaining({ field: "identifiers", from: [] }),
      ]),
    });
    const [claim] = await db
      .select()
      .from(organizationComplianceAuditLog)
      .where(eq(organizationComplianceAuditLog.organizationId, org.orgId));
    expect(claim?.changes).toMatchObject({
      fields: expect.arrayContaining(["country", "identifiers"]),
    });
  });

  it("a unit of the French laboratory carries its own SIRET and no CNPJ", async () => {
    const org = await seedOrg({ orgId: "lab-fr", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    expect((await patch(FRENCH_LAB)).status).toBe(200);

    const res = await patchUnit(org.unitId, {
      calibratingBody: {
        legalName: "Métrologie Lyon SAS",
        identifiers: [{ scheme: "FR_SIRET", value: "44306184100047" }],
        postalCode: "69003",
        city: "LYON",
      },
    });
    expect(res.status).toBe(200);
    const unit = await res.json();
    expect(unit).not.toHaveProperty("cnpj");
    expect(unit).toMatchObject({
      postalCode: "69003",
      identifiers: [
        expect.objectContaining({
          scheme: "FR_SIRET",
          value: "44306184100047",
          isPrimary: true,
          validationState: "valid",
        }),
      ],
    });

    const list = await unitsRouter.request("/admin/units");
    expect(list.status).toBe(200);
    const { data } = await list.json();
    expect(data).toEqual([
      expect.objectContaining({
        id: org.unitId,
        postalCode: "69003",
        identifiers: [expect.objectContaining({ scheme: "FR_SIRET" })],
      }),
    ]);
  });

  it("a Brazilian unit writes its CNPJ as an identifier and its state as a subdivision", async () => {
    const org = await seedOrg({ orgId: "lab-br", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patchUnit(org.unitId, {
      calibratingBody: {
        identifiers: [{ scheme: "BR_CNPJ", value: "11.222.333/0001-81" }],
        subdivision: "br-sp",
        postalCode: "01310-100",
      },
    });
    expect(res.status).toBe(200);
    const unit = await res.json();
    expect(unit).toMatchObject({
      subdivision: "BR-SP",
      postalCode: "01310-100",
      identifiers: [
        expect.objectContaining({ scheme: "BR_CNPJ", value: "11222333000181" }),
      ],
    });
    expect(unit).not.toHaveProperty("cnpj");
    expect(unit).not.toHaveProperty("state");
  });

  it("a German VAT number with a wrong check digit is refused and nothing is written", async () => {
    const org = await seedOrg({ orgId: "lab-de", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patch({
      country: "DE",
      identifiers: [{ scheme: "EU_VAT", value: "DE136695978" }],
    });
    expect(res.status).toBe(400);
    expect(await identifiersOf(org.orgId)).toHaveLength(0);
    expect((await labRow(org.orgId)).country).toBeNull();
  });

  it("a UK VAT number with a wrong check digit is saved with a checksum warning", async () => {
    const org = await seedOrg({ orgId: "lab-gb", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patch({
      country: "GB",
      identifiers: [{ scheme: "GB_VAT", value: "GB 980 7806 85" }],
    });
    expect(res.status).toBe(200);
    expect((await res.json()).identifiers).toEqual([
      expect.objectContaining({
        scheme: "GB_VAT",
        value: "980780685",
        display: "GB 980 7806 85",
        validationState: "checksum_warning",
      }),
    ]);
  });

  it("enabled modules and the country confirmation are stored", async () => {
    const org = await seedOrg({ orgId: "lab-ca", role: "admin" });
    await withStatusRepair((tx) =>
      tx
        .update(organization)
        .set({ country: "CA", countryConfirmed: false })
        .where(eq(organization.id, org.orgId)),
    );
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patch({
      confirmCountry: true,
      enabledModules: ["inmetro"],
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      country: "CA",
      countryConfirmed: true,
      enabledModules: ["inmetro"],
    });
  });

  it("a Brazilian laboratory saves its CNPJ as an identifier and its address on the postal columns", async () => {
    const org = await seedOrg({ orgId: "lab-br", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patch({
      identifiers: [{ scheme: "BR_CNPJ", value: "11.222.333/0001-81" }],
      street: "Rua das Flores",
      number: "100",
      locality: "Centro",
      city: "São Paulo",
      subdivision: "BR-SP",
      postalCode: "01310-100",
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      street: "Rua das Flores",
      locality: "Centro",
      subdivision: "BR-SP",
      postalCode: "01310-100",
      accreditationActive: false,
      timeZone: "America/Sao_Paulo",
    });
    for (const key of ["cnpj", "cep", "state", "neighbourhood"]) {
      expect(body).not.toHaveProperty(key);
    }

    const row = await labRow(org.orgId);
    expect(row).toMatchObject({
      postalCode: "01310-100",
      locality: "Centro",
      subdivision: "BR-SP",
      country: null,
    });
    expect(await identifiersOf(org.orgId)).toEqual([
      expect.objectContaining({
        ownerKind: "organization",
        scheme: "BR_CNPJ",
        value: "11222333000181",
        display: "11.222.333/0001-81",
        isPrimary: true,
      }),
    ]);

    const cleared = await patch({ identifiers: [] });
    expect(cleared.status).toBe(200);
    expect((await cleared.json()).identifiers).toEqual([]);
    expect(await identifiersOf(org.orgId)).toHaveLength(0);
  });

  it("the old CNPJ and permissionária fields are not written by the profile", async () => {
    const org = await seedOrg({ orgId: "lab-br", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patch({
      cnpj: "11.222.333/0001-81",
      permissionariaAuthorizationNumber: "RBMLQ-77",
      permissionariaAuthorizationState: "SP",
    });
    expect(res.status).toBe(200);
    expect(await identifiersOf(org.orgId)).toHaveLength(0);
    expect(
      await db
        .select()
        .from(legalMetrologyAuthorization)
        .where(eq(legalMetrologyAuthorization.organizationId, org.orgId)),
    ).toHaveLength(0);
  });

  it("the country changes freely before anything is issued", async () => {
    const org = await seedOrg({ orgId: "lab-x", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    expect((await patch({ country: "MX" })).status).toBe(200);
    expect((await patch({ country: "ES" })).status).toBe(200);
    expect((await labRow(org.orgId)).country).toBe("ES");
  });

  it("after a certificate is issued the country is locked and other fields still save", async () => {
    const lab = await seedBillingLab("lab-locked");
    const jobId = await seedApprovedJob(lab, "JOB-1");
    await db.insert(issuedCertificateSnapshot).values({
      organizationId: lab.orgId,
      jobId,
      certificateNumber: "CERT-1",
      pdfR2Key: `org/${lab.orgId}/certificates/${jobId}.pdf`,
      pdfSha256: "a".repeat(64),
      inputDataSnapshot: {},
      issuedBy: lab.userId,
      renderPipeline: "FIXED_LAYOUT",
    });
    loginAs({ userId: lab.userId, organizationId: lab.orgId });

    const refused = await patch({ country: "FR", city: "Lyon" });
    expect(refused.status).toBe(409);
    const error = await refused.json();
    expect(error.code).toBe("country_locked");
    expect(error.error ?? error.message).toMatch(/suporte/);
    const row = await labRow(lab.orgId);
    expect(row.country).toBeNull();
    expect(row.city).toBeNull();

    const read = await getProfile();
    expect((await read.json()).countryLocked).toBe(true);

    const confirmed = await patch({ country: "BR" });
    expect(confirmed.status).toBe(200);
    expect((await confirmed.json()).countryLocked).toBe(true);
    expect((await patch({ city: "Curitiba" })).status).toBe(200);
    expect((await labRow(lab.orgId)).city).toBe("Curitiba");
  });

  it("an issued billing document locks the country too", async () => {
    const lab = await seedBillingLab("lab-billed");
    await withStatusRepair((tx) =>
      tx
        .update(organization)
        .set({ country: "CA" })
        .where(eq(organization.id, lab.orgId)),
    );
    await withStatusRepair((tx) =>
      tx.insert(billingDocument).values({
        organizationId: lab.orgId,
        customerId: lab.customerId,
        unitId: lab.unitId,
        documentNumber: "FAT-1",
        status: "ISSUED",
        issueDate: new Date("2026-02-01T00:00:00.000Z"),
        dueDate: new Date("2026-03-01T00:00:00.000Z"),
        subtotalCents: 100,
        totalCents: 100,
        createdBy: lab.userId,
        updatedBy: lab.userId,
      }),
    );
    loginAs({ userId: lab.userId, organizationId: lab.orgId });

    expect((await patch({ country: "US" })).status).toBe(409);
    expect((await patch({ country: "CA" })).status).toBe(200);
    const [row] = await db
      .select({ country: organization.country })
      .from(organization)
      .where(and(eq(organization.id, lab.orgId)));
    expect(row?.country).toBe("CA");
  });
});
