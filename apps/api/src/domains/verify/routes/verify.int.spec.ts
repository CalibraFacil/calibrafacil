import { minimalMethodSnapshot } from "../../../../test/integration/executable-method";
import { beforeEach, describe, expect, it } from "vitest";
import { insertJobs } from "../../../../test/integration/job-fixtures";
import { verifyRouter } from "./verify";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  calibrationJob,
  certificateInput,
  customer,
  organization,
  organizationUnit,
  service,
  user,
  type JobStatus,
} from "@calibra-facil/db/schema";
import { sql } from "drizzle-orm";
import { truncateAll } from "../../../../test/integration/db";
import { setLabAccreditation } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { isRecord } from "@calibra-facil/shared/record";

const VALID_UUID_A = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_B = "22222222-2222-4222-8222-222222222222";
const UNKNOWN_UUID = "99999999-9999-4999-8999-999999999999";

type SeededCert = {
  jobRowId: number;
  jobId: string;
  token: string;
  customerName: string;
  assetName: string;
  assetTag: string;
  serviceName: string;
  labName: string;
  lab: SeededLab;
};

const NOW = new Date("2026-01-01T00:00:00.000Z");

type SeededLab = {
  orgId: string;
  userId: string;
  unitId: number;
  customerId: number;
  assetId: number;
  serviceId: number;
  labName: string;
  customerName: string;
  assetName: string;
  assetTag: string;
  serviceName: string;
};

async function seedVerifiableLab(params: {
  orgId: string;
  accreditationActive: boolean;
  accreditationNumber: string | null;
  accreditationValidUntil?: Date;
}): Promise<SeededLab> {
  const { orgId, accreditationActive, accreditationNumber } = params;
  const userId = `user-${orgId}`;
  const labName = `Lab ${orgId}`;
  const customerName = `Cliente ${orgId}`;
  const assetName = `Instrumento ${orgId}`;
  const assetTag = `TAG-${orgId}`;
  const serviceName = `Serviço ${orgId}`;

  await db.insert(user).values({
    id: userId,
    name: `User ${userId}`,
    email: `${userId}@lab.test`,
  });

  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: orgId,
      name: labName,
      slug: orgId,
      status: "ACTIVE",
      createdAt: NOW,
    }),
  );
  await setLabAccreditation(orgId, {
    active: accreditationActive,
    number: accreditationNumber ?? "",
    validUntil: params.accreditationValidUntil ?? null,
  });

  const [unit] = await withStatusRepair((tx) =>
    tx
      .insert(organizationUnit)
      .values({
        organizationId: orgId,
        name: "Matriz",
        slug: `matriz-${orgId}`,
        status: "ACTIVE",
        isDefault: true,
        createdBy: userId,
      })
      .returning({ id: organizationUnit.id }),
  );
  if (!unit) throw new Error("seedVerifiableCert: unit insert failed");

  const [customerRow] = await db
    .insert(customer)
    .values({
      name: customerName,
      labOrganizationId: orgId,
    })
    .returning({ id: customer.id });
  if (!customerRow)
    throw new Error("seedVerifiableCert: customer insert failed");

  const [assetTypeRow] = await db
    .insert(assetType)
    .values({
      name: `Tipo ${orgId}`,
      slug: `tipo-${orgId}`,
      definition: [],
    })
    .returning({ id: assetType.id });
  if (!assetTypeRow)
    throw new Error("seedVerifiableCert: assetType insert failed");

  const [assetRow] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: unit.id,
        customerId: customerRow.id,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${customerRow.id})`,
        assetTypeId: assetTypeRow.id,
        name: assetName,
        serialNumber: `SN-${orgId}`,
        tag: assetTag,
      })
      .returning({ id: asset.id }),
  );
  if (!assetRow) throw new Error("seedVerifiableCert: asset insert failed");

  const [serviceRow] = await db
    .insert(service)
    .values({
      organizationId: orgId,
      unitId: unit.id,
      name: serviceName,
    })
    .returning({ id: service.id });
  if (!serviceRow) throw new Error("seedVerifiableCert: service insert failed");

  return {
    orgId,
    userId,
    unitId: unit.id,
    customerId: customerRow.id,
    assetId: assetRow.id,
    serviceId: serviceRow.id,
    labName,
    customerName,
    assetName,
    assetTag,
    serviceName,
  };
}

async function seedVerifiableCert(params: {
  orgId: string;
  token: string;
  jobId: string;
  status?: JobStatus;
  accreditationActive?: boolean;
  accreditationNumber?: string | null;
  methodAccreditedScope?: boolean;
  accreditationValidUntil?: Date;
  approvedAt?: Date;
  signatureMetadata?: typeof calibrationJob.$inferInsert.signatureMetadata;
  signatureVerdict?: typeof calibrationJob.$inferInsert.signatureVerdict;
  supersedesId?: number;
  supersededById?: number;
  sameLabAs?: SeededLab;
}): Promise<SeededCert> {
  const {
    orgId,
    token,
    jobId,
    status = "APPROVED",
    accreditationActive = false,
    accreditationNumber = null,
    methodAccreditedScope = false,
  } = params;

  const lab =
    params.sameLabAs ??
    (await seedVerifiableLab({
      orgId,
      accreditationActive,
      accreditationNumber,
      accreditationValidUntil: params.accreditationValidUntil,
    }));
  const { userId, labName, customerName, assetName, assetTag, serviceName } =
    lab;

  const [jobRow] = await insertJobs({
    jobId,
    organizationId: lab.orgId,
    unitId: lab.unitId,
    customerId: lab.customerId,
    assetId: lab.assetId,
    serviceId: lab.serviceId,
    methodSnapshot: {
      ...minimalMethodSnapshot(),
      accreditedScope: methodAccreditedScope,
    },
    status,
    verificationToken: token,
    createdBy: userId,
    performedAt: NOW,
    approvedAt: status === "APPROVED" ? (params.approvedAt ?? NOW) : null,
    signatureMetadata: params.signatureMetadata,
    signatureVerdict: params.signatureVerdict,
    supersedesId: params.supersedesId,
    supersededById: params.supersededById,
  });
  if (!jobRow) throw new Error("seedVerifiableCert: job insert failed");

  return {
    jobRowId: jobRow.id,
    jobId,
    token,
    customerName,
    assetName,
    assetTag,
    serviceName,
    labName,
    lab,
  };
}

describe("verifyRouter — real DB, public certificate verification", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-VERIFY-001: token A → A's own data only; B's data never leaks", async () => {
    const certA = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-0001",
    });
    const certB = await seedVerifiableCert({
      orgId: "org-b",
      token: VALID_UUID_B,
      jobId: "CAL-B-0001",
    });

    const resA = await verifyRouter.request(`/${certA.token}`);
    expect(resA.status).toBe(200);
    const bodyA: unknown = await resA.json();
    expect(isRecord(bodyA)).toBe(true);
    if (!isRecord(bodyA)) throw new Error("unreachable");

    expect(bodyA.valid).toBe(true);
    expect(bodyA.jobId).toBe(certA.jobId);
    expect(bodyA.lab).toBe(certA.labName);
    expect(bodyA.customer).toBe(certA.customerName);
    expect(isRecord(bodyA.asset) && bodyA.asset.name).toBe(certA.assetName);
    expect(isRecord(bodyA.asset) && bodyA.asset.tag).toBe(certA.assetTag);
    expect(bodyA.service).toBe(certA.serviceName);

    const serializedA = JSON.stringify(bodyA);
    expect(serializedA).not.toContain(certB.jobId);
    expect(serializedA).not.toContain(certB.labName);
    expect(serializedA).not.toContain(certB.customerName);
    expect(serializedA).not.toContain(certB.assetTag);
    expect(serializedA).not.toContain(certB.serviceName);

    const resB = await verifyRouter.request(`/${certB.token}`);
    expect(resB.status).toBe(200);
    const bodyB: unknown = await resB.json();
    expect(isRecord(bodyB)).toBe(true);
    if (!isRecord(bodyB)) throw new Error("unreachable");

    expect(bodyB.jobId).toBe(certB.jobId);
    expect(bodyB.lab).toBe(certB.labName);
    expect(bodyB.customer).toBe(certB.customerName);
    expect(isRecord(bodyB.asset) && bodyB.asset.tag).toBe(certB.assetTag);

    const serializedB = JSON.stringify(bodyB);
    expect(serializedB).not.toContain(certA.jobId);
    expect(serializedB).not.toContain(certA.labName);
    expect(serializedB).not.toContain(certA.customerName);
    expect(serializedB).not.toContain(certA.assetTag);
    expect(serializedB).not.toContain(certA.serviceName);
  });

  it("REQ-VERIFY-002: unknown valid-UUID token → 404 certificate_not_found, no leak", async () => {
    const seeded = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-0001",
    });

    const res = await verifyRouter.request(`/${UNKNOWN_UUID}`);
    expect(res.status).toBe(404);
    const body: unknown = await res.json();
    expect(isRecord(body)).toBe(true);
    if (!isRecord(body)) throw new Error("unreachable");

    expect(body).toEqual({
      error: "Certificado não encontrado",
      code: "certificate_not_found",
    });
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain(seeded.jobId);
    expect(serialized).not.toContain(seeded.customerName);
    expect(serialized).not.toContain(seeded.assetTag);
  });

  it("REQ-VERIFY-002b: DRAFT cert (real token) is not publicly verifiable → 404", async () => {
    const draft = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-DRAFT",
      status: "DRAFT",
    });

    const res = await verifyRouter.request(`/${draft.token}`);
    expect(res.status).toBe(404);
    const body: unknown = await res.json();
    expect(isRecord(body) && body.code).toBe("certificate_not_found");
  });

  it("REQ-VERIFY-002c: malformed (non-UUID) token → 400 before lookup", async () => {
    const res = await verifyRouter.request("/not-a-uuid");
    expect(res.status).toBe(400);
    const body: unknown = await res.json();
    expect(isRecord(body) && body.error).toBe("Token inválido");
  });

  it("REQ-VERIFY-003: stored signature_verdict is surfaced verbatim (source=issue)", async () => {
    const computedAt = "2026-01-02T03:04:05.000Z";
    const storedVerdict = {
      hashMatch: true,
      signatureCryptographicallyValid: true,
      chainValid: true,
      signerChainsToIcpRoot: true,
      certNotExpiredAtCheckDate: true,
      signaturePresent: true,
      signer: {
        commonName: "FULANO DE TAL:12345678900",
        identifier: { scheme: "BR_CPF", value: "12345678900", country: "BR" },
        certificateSerial: "0A1B2C3D",
      },
      overall: "VALID",
      details: ["Assinatura íntegra e cadeia ICP-Brasil válida."],
      computedAt,
    } satisfies NonNullable<
      typeof calibrationJob.$inferInsert.signatureVerdict
    >;

    const cert = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-SIGNED",
      signatureMetadata: {
        signedAt: "2026-01-02T03:00:00.000Z",
        signerCertificateSerial: "0A1B2C3D",
        signerName: "FULANO DE TAL",
        subjectIdentifier: {
          scheme: "BR_CPF",
          value: "12345678900",
          country: "BR",
        },
        pdfHash:
          "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789",
        ltvEnabled: true,
      },
      signatureVerdict: storedVerdict,
    });

    const res = await verifyRouter.request(`/${cert.token}/signature`);
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(isRecord(body)).toBe(true);
    if (!isRecord(body)) throw new Error("unreachable");

    expect(body.signed).toBe(true);
    expect(body.source).toBe("issue");
    expect(body.computedAt).toBe(computedAt);
    expect(isRecord(body.verdict)).toBe(true);
    if (!isRecord(body.verdict)) throw new Error("unreachable");
    expect(body.verdict.overall).toBe("VALID");
    expect(body.verdict.hashMatch).toBe(true);
    expect(body.verdict.signerChainsToIcpRoot).toBe(true);
    expect(
      isRecord(body.verdict.signer) && body.verdict.signer.identifier,
    ).toEqual({ scheme: "BR_CPF", value: "***.456.789-**", country: "BR" });
    expect(body.verdict.computedAt).toBeUndefined();
  });

  it("REQ-VERIFY-003b: unsigned cert → signature endpoint reports signed:false", async () => {
    const cert = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-UNSIGNED",
    });

    const res = await verifyRouter.request(`/${cert.token}/signature`);
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(isRecord(body)).toBe(true);
    if (!isRecord(body)) throw new Error("unreachable");
    expect(body.signed).toBe(false);
    expect(body.verdict).toBeNull();
    expect(body.source).toBeNull();
  });

  it("REQ-SEC-VER-001: supersedesInfo omits a non-terminal-status original", async () => {
    const original = await seedVerifiableCert({
      orgId: "org-orig",
      token: VALID_UUID_B,
      jobId: "CAL-A-ORIG-NONTERMINAL",
      status: "REJECTED",
    });

    const amendment = await seedVerifiableCert({
      orgId: "org-amend",
      sameLabAs: original.lab,
      token: VALID_UUID_A,
      jobId: "CAL-A-AMENDMENT",
      status: "APPROVED",
      supersedesId: original.jobRowId,
    });

    const res = await verifyRouter.request(`/${amendment.token}`);
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(isRecord(body)).toBe(true);
    if (!isRecord(body)) throw new Error("unreachable");

    expect(body.isAmendment).toBe(true);
    expect(body.supersedes).toBeNull();

    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain(original.jobId);
    expect(serialized).not.toContain(original.token);
  });

  it("REQ-SEC-VER-001: supersedesInfo still includes a terminal-status original", async () => {
    const original = await seedVerifiableCert({
      orgId: "org-orig",
      token: VALID_UUID_B,
      jobId: "CAL-A-ORIG-TERMINAL",
      status: "SUPERSEDED",
    });

    const amendment = await seedVerifiableCert({
      orgId: "org-amend",
      sameLabAs: original.lab,
      token: VALID_UUID_A,
      jobId: "CAL-A-AMENDMENT-2",
      status: "APPROVED",
      supersedesId: original.jobRowId,
    });

    const res = await verifyRouter.request(`/${amendment.token}`);
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(isRecord(body)).toBe(true);
    if (!isRecord(body)) throw new Error("unreachable");

    expect(body.isAmendment).toBe(true);
    expect(isRecord(body.supersedes)).toBe(true);
    if (!isRecord(body.supersedes)) throw new Error("unreachable");
    expect(body.supersedes.jobId).toBe(original.jobId);
    expect(body.supersedes.verificationToken).toBe(original.token);
  });

  it("P2-18a: supersedes never links into another laboratory's certificate", async () => {
    const foreign = await seedVerifiableCert({
      orgId: "org-foreign",
      token: VALID_UUID_B,
      jobId: "CAL-FOREIGN-TERMINAL",
      status: "SUPERSEDED",
    });
    const amendment = await seedVerifiableCert({
      orgId: "org-amend",
      token: VALID_UUID_A,
      jobId: "CAL-A-AMENDMENT-CROSS",
      status: "APPROVED",
      supersedesId: foreign.jobRowId,
    });

    const res = await verifyRouter.request(`/${amendment.token}`);
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(isRecord(body)).toBe(true);
    if (!isRecord(body)) throw new Error("unreachable");
    expect(body.isAmendment).toBe(true);
    expect(body.supersedes).toBeNull();
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain(foreign.jobId);
    expect(serialized).not.toContain(foreign.token);
  });

  it("happy-path: GET /:token returns the documented public shape (accredited + signed)", async () => {
    const cert = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-FULL",
      accreditationActive: true,
      accreditationNumber: "9999",
      methodAccreditedScope: true,
      signatureMetadata: {
        signedAt: "2026-01-02T03:00:00.000Z",
        signerCertificateSerial: "DEADBEEF",
        signerName: "SIGNER NAME",
        subjectIdentifier: {
          scheme: "BR_CPF",
          value: "98765432100",
          country: "BR",
        },
        pdfHash:
          "1111111111111111111111111111111111111111111111111111111111111111",
        ltvEnabled: true,
      },
    });

    const res = await verifyRouter.request(`/${cert.token}`);
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(isRecord(body)).toBe(true);
    if (!isRecord(body)) throw new Error("unreachable");

    expect(body.valid).toBe(true);
    expect(body.jobId).toBe(cert.jobId);
    expect(body.status).toBe("APPROVED");
    expect(body.lab).toBe(cert.labName);
    expect(body.customer).toBe(cert.customerName);
    expect(body.service).toBe(cert.serviceName);

    expect(isRecord(body.accreditation)).toBe(true);
    if (!isRecord(body.accreditation)) throw new Error("unreachable");
    expect(body.accreditation.accredited).toBe(true);
    expect(body.accreditation.number).toBe("9999");

    expect(isRecord(body.digitalSignature)).toBe(true);
    if (!isRecord(body.digitalSignature)) throw new Error("unreachable");
    expect(body.digitalSignature.signed).toBe(true);
    expect(body.digitalSignature.signerName).toBe("SIGNER NAME");
    expect(body.digitalSignature.signerIdentifier).toEqual({
      scheme: "BR_CPF",
      value: "***.654.321-**",
      country: "BR",
    });

    expect(body.isSuperseded).toBe(false);
    expect(body.isAmendment).toBe(false);
    expect(body.supersededBy).toBeNull();
    expect(body.supersedes).toBeNull();
  });

  it("happy-path: unaccredited lab → accreditation seal suppressed, number null", async () => {
    const cert = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-NOACC",
      accreditationActive: false,
      accreditationNumber: "9999",
      methodAccreditedScope: true,
    });

    const res = await verifyRouter.request(`/${cert.token}`);
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    if (!isRecord(body) || !isRecord(body.accreditation)) {
      throw new Error("unexpected body shape");
    }
    expect(body.accreditation.accredited).toBe(false);
    expect(body.accreditation.number).toBeNull();
  });
  async function freezeSeal(
    cert: SeededCert,
    seal: { accredited: boolean; withheldReason?: string | null },
    accreditationNumber?: string,
    body?: { accreditationBodyCode: string; accreditationBody?: string },
  ) {
    await db.insert(certificateInput).values({
      organizationId: cert.lab.orgId,
      jobId: cert.jobRowId,
      schemaVersion: 1,
      input: {
        seal: { evaluatedAt: NOW.toISOString(), ...seal },
        ...(accreditationNumber === undefined
          ? {}
          : { job: { lab: { accreditationNumber, ...body } } }),
      },
      sha256: "a".repeat(64),
      layoutKey: "calibration-certificate-fixed",
      layoutVersion: "1.0.0",
    });
  }

  async function accreditationOf(token: string) {
    const res = await verifyRouter.request(`/${token}`);
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    if (!isRecord(body) || !isRecord(body.accreditation)) {
      throw new Error("unexpected body shape");
    }
    return body.accreditation;
  }

  it("Q42 [HIGH RISK]: a frozen 'no seal' decision holds although the lab's live fields would seal it", async () => {
    const cert = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-FROZEN-NO",
      accreditationActive: true,
      accreditationNumber: "9999",
      methodAccreditedScope: true,
    });
    await freezeSeal(cert, {
      accredited: false,
      withheldReason: "scope_out_of_scope",
    });

    const accreditation = await accreditationOf(cert.token);

    expect(accreditation.accredited).toBe(false);
    expect(accreditation.number).toBeNull();
  });

  it("Q42: a frozen 'sealed' decision holds after the lab's accreditation was switched off", async () => {
    const cert = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-FROZEN-YES",
      accreditationActive: false,
      accreditationNumber: "9999",
      methodAccreditedScope: false,
    });
    await freezeSeal(cert, { accredited: true });

    const accreditation = await accreditationOf(cert.token);

    expect(accreditation.accredited).toBe(true);
    expect(accreditation.number).toBe("9999");
  });

  it("Q42 [HIGH RISK]: the number shown is the one frozen with the certificate, not the lab's current one", async () => {
    const cert = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-FROZEN-NUM",
      accreditationActive: true,
      accreditationNumber: "9999",
      methodAccreditedScope: true,
    });
    await freezeSeal(cert, { accredited: true }, "0123");

    const accreditation = await accreditationOf(cert.token);

    expect(accreditation).toEqual({
      accredited: true,
      number: "0123",
      bodyCode: "cgcre",
      bodyName: "Cgcre",
      verdict: "inside",
    });
  });

  it("#416 [HIGH RISK]: another body's certificate shows that body and the number exactly as frozen", async () => {
    const cert = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-A2LA",
      accreditationActive: true,
      accreditationNumber: "9999",
      methodAccreditedScope: true,
    });
    await freezeSeal(cert, { accredited: true }, "7486.01", {
      accreditationBodyCode: "a2la",
    });

    expect(await accreditationOf(cert.token)).toEqual({
      accredited: true,
      number: "7486.01",
      bodyCode: "a2la",
      bodyName: "A2LA",
      verdict: "inside",
    });
  });

  it("#416: an unlisted body is shown by the name frozen with the certificate", async () => {
    const cert = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-OTHER",
      accreditationActive: true,
      accreditationNumber: "9999",
      methodAccreditedScope: true,
    });
    await freezeSeal(cert, { accredited: true }, "OEA-17025/12", {
      accreditationBodyCode: "other",
      accreditationBody: "Organismo Exemplo",
    });

    expect(await accreditationOf(cert.token)).toEqual({
      accredited: true,
      number: "OEA-17025/12",
      bodyCode: "other",
      bodyName: "Organismo Exemplo",
      verdict: "inside",
    });
  });

  it("Q42: a certificate approved before the decision was frozen keeps the rule it was issued under", async () => {
    const cert = await seedVerifiableCert({
      orgId: "org-a",
      token: VALID_UUID_A,
      jobId: "CAL-A-LEGACY",
      accreditationActive: true,
      accreditationNumber: "9999",
      methodAccreditedScope: true,
    });

    expect((await accreditationOf(cert.token)).accredited).toBe(true);
  });

  describe.each([
    {
      shape: "lab-day anchored end (23:59:59.999 -03:00)",
      validUntil: new Date("2026-03-06T02:59:59.999Z"),
    },
    {
      shape: "legacy UTC end (23:59:59.999Z)",
      validUntil: new Date("2026-03-05T23:59:59.999Z"),
    },
  ])("accreditation window ending 2026-03-05, $shape", ({ validUntil }) => {
    it("REQ-CMP-VIG-002: approved at 23:30 -03:00 on the last day keeps the seal", async () => {
      const cert = await seedVerifiableCert({
        orgId: "org-a",
        token: VALID_UUID_A,
        jobId: "CAL-A-VIG-IN",
        accreditationActive: true,
        accreditationNumber: "9999",
        methodAccreditedScope: true,
        accreditationValidUntil: validUntil,
        approvedAt: new Date("2026-03-05T23:30:00-03:00"),
      });

      const res = await verifyRouter.request(`/${cert.token}`);
      expect(res.status).toBe(200);
      const body: unknown = await res.json();
      if (!isRecord(body) || !isRecord(body.accreditation)) {
        throw new Error("unexpected body shape");
      }
      expect(body.accreditation.accredited).toBe(true);
      expect(body.accreditation.number).toBe("9999");
    });

    it("REQ-CMP-VIG-002: approved at 00:30 -03:00 the next day loses the seal", async () => {
      const cert = await seedVerifiableCert({
        orgId: "org-a",
        token: VALID_UUID_A,
        jobId: "CAL-A-VIG-OUT",
        accreditationActive: true,
        accreditationNumber: "9999",
        methodAccreditedScope: true,
        accreditationValidUntil: validUntil,
        approvedAt: new Date("2026-03-06T00:30:00-03:00"),
      });

      const res = await verifyRouter.request(`/${cert.token}`);
      expect(res.status).toBe(200);
      const body: unknown = await res.json();
      if (!isRecord(body) || !isRecord(body.accreditation)) {
        throw new Error("unexpected body shape");
      }
      expect(body.accreditation.accredited).toBe(false);
      expect(body.accreditation.number).toBeNull();
    });
  });
});
