import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  financialAuditLog,
  nfseDocument,
  nfseFiscalProfile,
  organization,
  organizationUnit,
  serviceFiscalCode,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import {
  seedBillingLab,
  type BillingLab,
} from "../../../../test/integration/billing-fixtures";
import {
  LAB_CNPJ,
  NFSE_ENV,
  OTHER_CNPJ,
  PERSON_CPF,
  fiscalProfileBody,
  seedWalletCertificate,
  setOrganizationCnpj,
} from "../../../../test/integration/nfse-fixtures";
import { financeRouter } from "./index";

async function call(
  target: BillingLab,
  path: string,
  init: { method?: string; body?: unknown } = {},
) {
  const res = await financeRouter.request(
    `/nfse${path}`,
    {
      method: init.method ?? "GET",
      headers: {
        "content-type": "application/json",
        "x-active-unit-id": String(target.unitId),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    },
    NFSE_ENV,
  );
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function lab(orgId = "org-a", role: "admin" | "technician" = "admin") {
  const seeded = await seedBillingLab(orgId, role);
  await setOrganizationCnpj(seeded.orgId, LAB_CNPJ);
  loginAs({ userId: seeded.userId, organizationId: seeded.orgId });
  return seeded;
}

beforeEach(async () => {
  await truncateAll();
});

describe("NFS-e fiscal settings", () => {
  it("REQ-NFSE-SET-1: with nothing saved, the settings answer no profile and say what is missing", async () => {
    const a = await lab();
    const { status, body } = await call(a, "/settings");
    expect(status).toBe(200);
    expect(body.profile).toBeNull();
    expect(body.emitter).toMatchObject({
      source: "organization",
      cnpj: LAB_CNPJ,
    });
    expect(body.blockers.map((b: { code: string }) => b.code)).toEqual([
      "profile_missing",
    ]);
  });

  it("REQ-NFSE-SET-1: the emitter's city and state name its IBGE municipality code", async () => {
    const a = await lab();
    await withStatusRepair((tx) =>
      tx
        .update(organization)
        .set({ city: "Curitiba", subdivision: "BR-PR" })
        .where(eq(organization.id, a.orgId)),
    );
    const { body } = await call(a, "/settings");
    expect(body.emitter).toMatchObject({
      city: "Curitiba",
      municipalityCode: "4106902",
    });
  });

  it("REQ-NFSE-SET-1: a laboratory without a CNPJ is told so before anything else", async () => {
    const a = await lab();
    await setOrganizationCnpj(a.orgId, null);
    const { body } = await call(a, "/settings");
    expect(body.blockers.map((b: { code: string }) => b.code)).toEqual([
      "emitter_cnpj_missing",
      "profile_missing",
    ]);
  });

  it("REQ-NFSE-SET-2: saving creates the profile in produção restrita, with an audit row, and a second save updates it", async () => {
    const a = await lab();
    const created = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody(),
    });
    expect(created.status).toBe(200);
    expect(created.body.profile).toMatchObject({
      municipalityCode: "3550308",
      simplesOption: "me_epp",
      simplesTaxRegime: "all_inside_simples",
      environment: "restricted_production",
      productionEnabledAt: null,
      dpsSeries: 1,
      nextDpsNumber: 1,
    });
    expect(created.body.blockers.map((b: { code: string }) => b.code)).toEqual([
      "certificate_missing",
    ]);

    const updated = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ municipalRegistration: "999" }),
    });
    expect(updated.body.profile.municipalRegistration).toBe("999");

    const rows = await db.select().from(nfseFiscalProfile);
    expect(rows).toHaveLength(1);
    const audit = await db
      .select({ action: financialAuditLog.action })
      .from(financialAuditLog)
      .where(eq(financialAuditLog.entityType, "nfse_fiscal_profile"));
    expect(audit.map((row) => row.action)).toEqual([
      "nfse_profile.created",
      "nfse_profile.updated",
    ]);
  });

  it("REQ-NFSE-SET-2: the Simples regime is asked of an ME/EPP and refused for anyone else", async () => {
    const a = await lab();
    const missing = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ simplesTaxRegime: null }),
    });
    expect(missing.status).toBe(400);
    const extra = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ simplesOption: "not_optant" }),
    });
    expect(extra.status).toBe(400);
    const ok = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({
        simplesOption: "not_optant",
        simplesTaxRegime: null,
      }),
    });
    expect(ok.status).toBe(200);
  });

  it("REQ-NFSE-SET-2: a technician neither reads nor changes the fiscal settings", async () => {
    const a = await lab("org-a", "technician");
    expect((await call(a, "/settings")).status).toBe(403);
    const put = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody(),
    });
    expect(put.status).toBe(403);
    expect(await db.select().from(nfseFiscalProfile)).toHaveLength(0);
  });

  it("REQ-NFSE-SET-3: production is refused without the explicit confirmation, and recorded with who and when", async () => {
    const a = await lab();
    const refused = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ environment: "production" }),
    });
    expect(refused.status).toBe(400);
    expect(refused.body.code).toBe("nfse_production_not_confirmed");
    expect(await db.select().from(nfseFiscalProfile)).toHaveLength(0);

    const confirmed = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({
        environment: "production",
        confirmProduction: true,
      }),
    });
    expect(confirmed.status).toBe(200);
    const [row] = await db.select().from(nfseFiscalProfile);
    expect(row?.environment).toBe("production");
    expect(row?.productionEnabledBy).toBe(a.userId);
    expect(row?.productionEnabledAt).toBeInstanceOf(Date);
    const audit = await db
      .select({ action: financialAuditLog.action })
      .from(financialAuditLog)
      .where(eq(financialAuditLog.entityType, "nfse_fiscal_profile"));
    expect(audit.map((r) => r.action)).toEqual([
      "nfse_profile.production_enabled",
    ]);

    await call(a, "/settings", { method: "PUT", body: fiscalProfileBody() });
    const again = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ environment: "production" }),
    });
    expect(again.body.code).toBe("nfse_production_not_confirmed");
  });

  it("REQ-NFSE-SET-4: the laboratory's e-CNPJ is accepted, and the unit can then issue", async () => {
    const a = await lab();
    const certificate = await seedWalletCertificate({
      ...a,
      holderId: LAB_CNPJ,
    });
    const listed = await call(a, "/settings");
    expect(listed.body.certificates).toEqual([
      expect.objectContaining({ id: certificate.id, eligible: true }),
    ]);
    const saved = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ signingCertificateId: certificate.id }),
    });
    expect(saved.status).toBe(200);
    expect(saved.body.profile.signingCertificateId).toBe(certificate.id);
    expect(saved.body.blockers).toEqual([]);
  });

  it("REQ-NFSE-SET-4: a branch certificate (same CNPJ root) signs for the head office", async () => {
    const a = await lab();
    const branch = await seedWalletCertificate({
      ...a,
      holderId: "11222333000262",
    });
    const saved = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ signingCertificateId: branch.id }),
    });
    expect(saved.status).toBe(200);
  });

  it("REQ-NFSE-SET-4: an e-CPF is refused with a message that says why, and nothing is saved", async () => {
    const a = await lab();
    const ecpf = await seedWalletCertificate({ ...a, holderId: PERSON_CPF });
    const listed = await call(a, "/settings");
    expect(listed.body.certificates[0]).toMatchObject({
      eligible: false,
      refusalCode: "certificate_is_ecpf",
    });
    const saved = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ signingCertificateId: ecpf.id }),
    });
    expect(saved.status).toBe(422);
    expect(saved.body.code).toBe("nfse_certificate_refused");
    expect(saved.body.error).toContain("e-CPF");
    expect(saved.body.error).toContain("e-CNPJ do laboratório");
    expect(await db.select().from(nfseFiscalProfile)).toHaveLength(0);
  });

  it("REQ-NFSE-SET-4: another company's e-CNPJ and an expired one are refused", async () => {
    const a = await lab();
    const other = await seedWalletCertificate({ ...a, holderId: OTHER_CNPJ });
    const expired = await seedWalletCertificate({
      ...a,
      holderId: LAB_CNPJ,
      notBefore: new Date("2020-01-01T00:00:00Z"),
      notAfter: new Date("2021-01-01T00:00:00Z"),
    });
    for (const [id, fragment] of [
      [other.id, "outra empresa"],
      [expired.id, "vencido"],
    ] as const) {
      const saved = await call(a, "/settings", {
        method: "PUT",
        body: fiscalProfileBody({ signingCertificateId: id }),
      });
      expect(saved.status, fragment).toBe(422);
      expect(saved.body.code).toBe("nfse_certificate_refused");
      expect(saved.body.error).toContain(fragment);
    }
  });

  it("REQ-NFSE-SET-4: key usages are checked when the certificate is chosen, and a holder named only in the common name is refused in the list too", async () => {
    const a = await lab();
    const signOnly = await seedWalletCertificate({
      ...a,
      holderId: LAB_CNPJ,
      keyUsage: { digitalSignature: true },
    });
    const noClientAuth = await seedWalletCertificate({
      ...a,
      holderId: LAB_CNPJ,
      extendedKeyUsage: { emailProtection: true },
    });
    const nameOnly = await seedWalletCertificate({
      ...a,
      holderId: LAB_CNPJ,
      withoutHolderExtension: true,
    });
    const listed = await call(a, "/settings");
    const listedById = new Map(
      listed.body.certificates.map(
        (certificate: {
          id: number;
          eligible: boolean;
          refusalCode: unknown;
        }) => [certificate.id, certificate],
      ),
    );
    expect(listedById.get(signOnly.id)).toMatchObject({ eligible: true });
    expect(listedById.get(noClientAuth.id)).toMatchObject({ eligible: true });
    expect(listedById.get(nameOnly.id)).toMatchObject({
      eligible: false,
      refusalCode: "certificate_without_holder_id",
    });

    for (const [id, fragment] of [
      [signOnly.id, "não repúdio"],
      [noClientAuth.id, "autenticação de cliente"],
      [nameOnly.id, "extensão ICP-Brasil"],
    ] as const) {
      const saved = await call(a, "/settings", {
        method: "PUT",
        body: fiscalProfileBody({ signingCertificateId: id }),
      });
      expect(saved.status, fragment).toBe(422);
      expect(saved.body.code).toBe("nfse_certificate_refused");
      expect(saved.body.error).toContain(fragment);
    }
    expect(await db.select().from(nfseFiscalProfile)).toHaveLength(0);
  });

  it("REQ-NFSE-SET-5: the next DPS number cannot be lowered within a series, and a new series starts at 1", async () => {
    const a = await lab();
    await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ nextDpsNumber: 40 }),
    });
    const lowered = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ nextDpsNumber: 39 }),
    });
    expect(lowered.status).toBe(409);
    expect(lowered.body.code).toBe("nfse_dps_number_lowered");

    const kept = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody(),
    });
    expect(kept.body.profile.nextDpsNumber).toBe(40);

    const newSeries = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ dpsSeries: 2 }),
    });
    expect(newSeries.body.profile).toMatchObject({
      dpsSeries: 2,
      nextDpsNumber: 1,
    });
    const outOfRange = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ dpsSeries: 70000 }),
    });
    expect(outOfRange.status).toBe(400);
  });

  it("REQ-NFSE-SET-6: a series already used in this laboratory continues after its last number, whatever was typed", async () => {
    const a = await lab();
    await call(a, "/settings", { method: "PUT", body: fiscalProfileBody() });
    const [document] = await withStatusRepair((tx) =>
      tx
        .insert(billingDocument)
        .values({
          organizationId: a.orgId,
          unitId: a.unitId,
          customerId: a.customerId,
          status: "ISSUED",
          dueDate: new Date("2026-12-31T00:00:00.000Z"),
          currency: "BRL",
          subtotalCents: 1,
          discountCents: 0,
          totalCents: 1,
          createdBy: a.userId,
          updatedBy: a.userId,
        })
        .returning({ id: billingDocument.id }),
    );
    if (!document) throw new Error("fixture");
    await withStatusRepair((tx) =>
      tx.insert(nfseDocument).values({
        organizationId: a.orgId,
        unitId: a.unitId,
        billingDocumentId: document.id,
        source: "issued",
        status: "REJECTED",
        environment: "restricted_production",
        dpsSeries: 7,
        dpsNumber: 12,
        dpsId: `DPS35503082${LAB_CNPJ}00007000000000000012`,
        createdBy: a.userId,
      }),
    );

    const back = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ dpsSeries: 7 }),
    });
    expect(back.status).toBe(200);
    expect(back.body.profile).toMatchObject({
      dpsSeries: 7,
      nextDpsNumber: 13,
    });

    await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ dpsSeries: 1 }),
    });
    const lowered = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ dpsSeries: 7, nextDpsNumber: 12 }),
    });
    expect(lowered.status).toBe(409);
    expect(lowered.body.code).toBe("nfse_dps_number_lowered");
    expect(lowered.body.error).toContain("13");
  });

  it("REQ-NFSE-SET-6: two units that issue with the same CNPJ in the same municipality cannot share a series", async () => {
    const a = await lab();
    await call(a, "/settings", { method: "PUT", body: fiscalProfileBody() });
    const [second] = await withStatusRepair((tx) =>
      tx
        .insert(organizationUnit)
        .values({
          organizationId: a.orgId,
          name: "Filial Campinas",
          slug: "filial-campinas",
          status: "ACTIVE",
          isDefault: false,
        })
        .returning({ id: organizationUnit.id }),
    );
    if (!second) throw new Error("fixture");
    const branch = { ...a, unitId: second.id };

    const taken = await call(branch, "/settings", {
      method: "PUT",
      body: fiscalProfileBody(),
    });
    expect(taken.status).toBe(409);
    expect(taken.body.code).toBe("nfse_series_taken");
    expect(taken.body.error).toContain("série 1");
    expect(await db.select().from(nfseFiscalProfile)).toHaveLength(1);

    const own = await call(branch, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ dpsSeries: 2 }),
    });
    expect(own.status).toBe(200);

    const elsewhere = await call(branch, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ dpsSeries: 1, municipalityCode: "3509502" }),
    });
    expect(elsewhere.status).toBe(200);
  });
});

describe("service fiscal codes", () => {
  it("REQ-NFSE-COD-1: a service starts with no codes, and nothing fills them", async () => {
    const a = await lab();
    const { status, body } = await call(a, "/service-codes");
    expect(status).toBe(200);
    expect(body.data).toEqual([
      expect.objectContaining({ serviceId: a.serviceId, code: null }),
    ]);
    expect(await db.select().from(serviceFiscalCode)).toHaveLength(0);
  });

  it("REQ-NFSE-COD-1: saving stores exactly what was typed, normalised, and the LC 116 item is read off the code", async () => {
    const a = await lab();
    const saved = await call(a, `/service-codes/${a.serviceId}`, {
      method: "PUT",
      body: {
        nationalTaxCode: "17.09.01",
        municipalTaxCode: null,
        nbsCode: "1.1404.42.00",
        issRateBps: 200,
        issRetention: "not_retained",
      },
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data.code).toMatchObject({
      nationalTaxCode: "170901",
      lc116Item: "17.09",
      municipalTaxCode: null,
      nbsCode: "114044200",
      issRateBps: 200,
      issRetention: "not_retained",
    });

    const updated = await call(a, `/service-codes/${a.serviceId}`, {
      method: "PUT",
      body: {
        nationalTaxCode: "140101",
        nbsCode: "120018200",
        issRateBps: null,
        issRetention: "retained_by_customer",
      },
    });
    expect(updated.body.data.code).toMatchObject({
      nationalTaxCode: "140101",
      lc116Item: "14.01",
      nbsCode: "120018200",
      issRateBps: null,
      issRetention: "retained_by_customer",
    });
    expect(await db.select().from(serviceFiscalCode)).toHaveLength(1);
    const audit = await db
      .select({ action: financialAuditLog.action })
      .from(financialAuditLog)
      .where(eq(financialAuditLog.entityType, "service_fiscal_code"));
    expect(audit.map((row) => row.action)).toEqual([
      "service_fiscal_code.created",
      "service_fiscal_code.updated",
    ]);
  });

  it("REQ-NFSE-COD-1: a malformed code, a rate above 5% and a missing retention rule are refused", async () => {
    const a = await lab();
    const valid = {
      nationalTaxCode: "170901",
      nbsCode: "114044200",
      issRateBps: 500,
      issRetention: "not_retained",
    };
    for (const body of [
      { ...valid, nbsCode: undefined },
      { ...valid, nationalTaxCode: "1709" },
      { ...valid, nbsCode: "123" },
      { ...valid, municipalTaxCode: "12345" },
      { ...valid, issRateBps: 501 },
      { nationalTaxCode: "170901", nbsCode: "114044200", issRateBps: 200 },
    ]) {
      const res = await call(a, `/service-codes/${a.serviceId}`, {
        method: "PUT",
        body,
      });
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(await db.select().from(serviceFiscalCode)).toHaveLength(0);
  });

  it("REQ-NFSE-COD-1: removing the codes leaves the service without any", async () => {
    const a = await lab();
    await call(a, `/service-codes/${a.serviceId}`, {
      method: "PUT",
      body: {
        nationalTaxCode: "170901",
        nbsCode: "114044200",
        issRateBps: null,
        issRetention: "not_retained",
      },
    });
    const removed = await call(a, `/service-codes/${a.serviceId}`, {
      method: "DELETE",
    });
    expect(removed.status).toBe(204);
    const { body } = await call(a, "/service-codes");
    expect(body.data[0].code).toBeNull();
  });

  it("REQ-NFSE-IBSCBS-SET: an ME/EPP records how it pays IBS and CBS; anyone else is refused; leaving it out keeps it", async () => {
    const a = await lab();
    const saved = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ ibsCbsSimplesRegime: "outside_simples" }),
    });
    expect(saved.status).toBe(200);
    expect(saved.body.profile.ibsCbsSimplesRegime).toBe("outside_simples");

    const kept = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ municipalRegistration: "999" }),
    });
    expect(kept.body.profile.ibsCbsSimplesRegime).toBe("outside_simples");

    const cleared = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ ibsCbsSimplesRegime: null }),
    });
    expect(cleared.body.profile.ibsCbsSimplesRegime).toBeNull();

    const mei = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({
        simplesOption: "mei",
        simplesTaxRegime: null,
        ibsCbsSimplesRegime: "inside_simples",
      }),
    });
    expect(mei.status).toBe(400);
  });

  it("REQ-NFSE-IBSCBS-SET: a service records its Simples activity, its operation codes and its IBS/CBS classification, checked as they are typed", async () => {
    const a = await lab();
    const codes = {
      nationalTaxCode: "170901",
      nbsCode: "1.1404.42.00",
      issRateBps: null,
      issRetention: "not_retained",
      simplesActivityCode: "09",
      ibsCbsOperationAtLab: "050101",
      ibsCbsOperationOnSite: "050102",
      ibsCbsCst: "000",
      ibsCbsClassCode: "000001",
    };
    const saved = await call(a, `/service-codes/${a.serviceId}`, {
      method: "PUT",
      body: codes,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data.code).toMatchObject({
      simplesActivityCode: "09",
      ibsCbsOperationAtLab: "050101",
      ibsCbsOperationOnSite: "050102",
      ibsCbsCst: "000",
      ibsCbsClassCode: "000001",
    });

    const older = await call(a, `/service-codes/${a.serviceId}`, {
      method: "PUT",
      body: {
        nationalTaxCode: "170901",
        nbsCode: "114044300",
        issRateBps: null,
        issRetention: "not_retained",
      },
    });
    expect(older.body.data.code).toMatchObject({
      nbsCode: "114044300",
      simplesActivityCode: "09",
      ibsCbsClassCode: "000001",
    });
    const listed = await call(a, "/service-codes");
    expect(listed.body.data[0].code.ibsCbsOperationOnSite).toBe("050102");

    for (const body of [
      { ...codes, ibsCbsClassCode: "200001" },
      { ...codes, ibsCbsClassCode: null },
      { ...codes, simplesActivityCode: "10" },
      { ...codes, ibsCbsOperationAtLab: "5010" },
    ]) {
      const res = await call(a, `/service-codes/${a.serviceId}`, {
        method: "PUT",
        body,
      });
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    const halfStored = await call(a, `/service-codes/${a.serviceId}`, {
      method: "PUT",
      body: { ...codes, ibsCbsCst: undefined, ibsCbsClassCode: "200001" },
    });
    expect(halfStored.status).toBe(400);
    expect(halfStored.body.code).toBe("nfse_ibscbs_classification_invalid");
  });

  it("REQ-NFSE-LAB: laboratory B's service, certificate and settings are out of reach of laboratory A", async () => {
    const b = await seedBillingLab("org-b");
    await setOrganizationCnpj(b.orgId, LAB_CNPJ);
    const bCertificate = await seedWalletCertificate({
      ...b,
      holderId: LAB_CNPJ,
    });
    loginAs({ userId: b.userId, organizationId: b.orgId });
    await call(b, "/settings", { method: "PUT", body: fiscalProfileBody() });

    const a = await lab();
    const code = await call(a, `/service-codes/${b.serviceId}`, {
      method: "PUT",
      body: {
        nationalTaxCode: "170901",
        nbsCode: "114044200",
        issRateBps: null,
        issRetention: "not_retained",
      },
    });
    expect(code.status).toBe(404);
    const certificate = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ signingCertificateId: bCertificate.id }),
    });
    expect(certificate.status).toBe(404);
    const fallback = await call(a, "/settings", {
      method: "PUT",
      body: fiscalProfileBody({ fallbackServiceId: b.serviceId }),
    });
    expect(fallback.status).toBe(404);

    const settings = await call(a, "/settings");
    expect(settings.body.profile).toBeNull();
    expect(settings.body.certificates).toEqual([]);
    const rows = await db.select().from(nfseFiscalProfile);
    expect(rows.map((row) => row.organizationId)).toEqual([b.orgId]);
    expect(await db.select().from(serviceFiscalCode)).toHaveLength(0);
  });
});
