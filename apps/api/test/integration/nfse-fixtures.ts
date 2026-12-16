import { readFileSync } from "node:fs";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  billingDocumentItem,
  nfseFiscalProfile,
  organization,
  organizationSigningCertificate,
} from "@calibra-facil/db/schema";
import {
  parsePkcs12,
  sealSigningCredential,
  signingKeyringFromEnv,
} from "@calibra-facil/signing";
import {
  makeIcpFixtureCertificate,
  type IcpFixtureOptions,
} from "@calibra-facil/nfse/testing";
import { makeFixtureCa } from "@calibra-facil/signing/testing";
import { eq } from "drizzle-orm";
import { withStatusRepair } from "./state-fixtures";

export const NFSE_MASTER_KEY = Buffer.alloc(32, 9).toString("base64");
export const NFSE_ENV = {
  SIGNING_MASTER_KEY: NFSE_MASTER_KEY,
  NFSE_DPS_SIMPLES_FIELDS: "off",
  NFSE_DPS_EMPTY_IBSCBS_GROUP: "off",
};

export const NFSE_RELEASE_ENV = {
  ...NFSE_ENV,
  NFSE_DPS_SIMPLES_FIELDS: "auto",
  NFSE_DPS_EMPTY_IBSCBS_GROUP: "off",
};

export const LAB_CNPJ = "11222333000181";
export const OTHER_CNPJ = "45997418000153";
export const PERSON_CPF = "52998224725";

const fixtureCa = makeFixtureCa();

export async function setOrganizationCnpj(orgId: string, cnpj: string | null) {
  await db.update(organization).set({ cnpj }).where(eq(organization.id, orgId));
}

export async function seedWalletCertificate(params: {
  orgId: string;
  unitId: number;
  userId: string;
  holderId: string;
  keyUsage?: IcpFixtureOptions["keyUsage"];
  extendedKeyUsage?: IcpFixtureOptions["extendedKeyUsage"];
  withoutHolderExtension?: boolean;
  notAfter?: Date;
  notBefore?: Date;
}) {
  const password = "nfse-fixture-password";
  const signer = makeIcpFixtureCertificate(fixtureCa, {
    password,
    ...(params.holderId.length === 11
      ? { cpf: params.holderId }
      : { cnpj: params.holderId }),
    ...(params.keyUsage === undefined ? {} : { keyUsage: params.keyUsage }),
    ...(params.extendedKeyUsage === undefined
      ? {}
      : { extendedKeyUsage: params.extendedKeyUsage }),
    ...(params.withoutHolderExtension ? { withoutHolderExtension: true } : {}),
    ...(params.notAfter ? { notAfter: params.notAfter } : {}),
    ...(params.notBefore ? { notBefore: params.notBefore } : {}),
  });
  const info = parsePkcs12(signer.p12, password);
  const keyring = signingKeyringFromEnv(NFSE_ENV);
  if (!keyring) throw new Error("nfse fixtures: no keyring");
  const sealed = sealSigningCredential(
    { p12: signer.p12, password },
    {
      organizationId: params.orgId,
      unitId: params.unitId,
      serialNumber: info.serialNumber,
    },
    keyring,
  );
  const [row] = await db
    .insert(organizationSigningCertificate)
    .values({
      organizationId: params.orgId,
      unitId: params.unitId,
      name: `Certificado ${params.holderId}`,
      serialNumber: info.serialNumber,
      issuerCn: info.issuerCn,
      subjectCn: info.subjectCn,
      subjectIdentifier: info.subjectIdentifier,
      validFrom: info.validFrom,
      validUntil: info.validUntil,
      encryptedP12: sealed.encryptedP12,
      encryptedPassword: sealed.encryptedPassword,
      passwordIv: sealed.passwordIv,
      kekId: sealed.kekId,
      custodyFormatVersion: sealed.formatVersion,
      isActive: true,
      isDefault: false,
      createdBy: params.userId,
    })
    .returning({ id: organizationSigningCertificate.id });
  if (!row) throw new Error("seedWalletCertificate: insert failed");
  return {
    id: row.id,
    p12: signer.p12,
    password,
    certificatePem: signer.certificatePem,
    privateKeyPem: signer.privateKeyPem,
  };
}

export function fiscalProfileBody(overrides: Record<string, unknown> = {}) {
  return {
    municipalRegistration: "123456",
    municipalityCode: "3550308",
    simplesOption: "me_epp",
    simplesTaxRegime: "all_inside_simples",
    specialTaxRegime: "none",
    signingCertificateId: null,
    environment: "restricted_production",
    dpsSeries: 1,
    approximateTaxBps: null,
    fallbackServiceId: null,
    ...overrides,
  };
}

export async function seedNfseFiscalProfile(
  lab: { orgId: string; unitId: number; userId: string },
  overrides: Partial<typeof nfseFiscalProfile.$inferInsert> = {},
) {
  const certificate =
    overrides.signingCertificateId === undefined
      ? await seedWalletCertificate({ ...lab, holderId: LAB_CNPJ })
      : null;
  const [profile] = await db
    .insert(nfseFiscalProfile)
    .values({
      organizationId: lab.orgId,
      unitId: lab.unitId,
      municipalRegistration: "123456",
      municipalityCode: "3550308",
      simplesOption: "me_epp",
      simplesTaxRegime: "all_inside_simples",
      specialTaxRegime: "none",
      signingCertificateId: certificate?.id ?? null,
      environment: "restricted_production",
      dpsSeries: 1,
      nextDpsNumber: 1,
      createdBy: lab.userId,
      updatedBy: lab.userId,
      ...overrides,
    })
    .returning();
  if (!profile) throw new Error("seedNfseFiscalProfile: insert failed");
  return { profile, certificate };
}

export async function seedIssuedBillingDocument(
  lab: { orgId: string; unitId: number; customerId: number; userId: string },
  lines: Array<{ description: string; totalCents: number }> = [
    { description: "Calibração de balança", totalCents: 45_000 },
  ],
  status: "DRAFT" | "ISSUED" | "VOID" = "ISSUED",
) {
  const total = lines.reduce((sum, line) => sum + line.totalCents, 0);
  const [document] = await withStatusRepair((tx) =>
    tx
      .insert(billingDocument)
      .values({
        organizationId: lab.orgId,
        unitId: lab.unitId,
        customerId: lab.customerId,
        status,
        documentNumber:
          status === "DRAFT" ? null : `FAT-${Date.now()}-${Math.random()}`,
        issueDate:
          status === "DRAFT" ? null : new Date("2026-12-09T00:00:00.000Z"),
        dueDate: new Date("2026-12-31T00:00:00.000Z"),
        currency: "BRL",
        subtotalCents: total,
        discountCents: 0,
        totalCents: total,
        createdBy: lab.userId,
        updatedBy: lab.userId,
      })
      .returning({ id: billingDocument.id }),
  );
  if (!document) throw new Error("seedIssuedBillingDocument: insert failed");
  const items = await db
    .insert(billingDocumentItem)
    .values(
      lines.map((line, index) => ({
        organizationId: lab.orgId,
        documentId: document.id,
        description: line.description,
        quantity: 1,
        unitPriceCents: line.totalCents,
        totalCents: line.totalCents,
        sortOrder: index,
      })),
    )
    .returning({ id: billingDocumentItem.id });
  return { id: document.id, itemIds: items.map((item) => item.id), total };
}

export const NFSE_FIXTURE_ACCESS_KEY =
  "3550308221122233300018100000000000122612000015A7K3";

export function nfseFixtureXml(): string {
  return readFileSync(
    new URL(
      "../../../../packages/nfse/fixtures/nfse-authorized.xml",
      import.meta.url,
    ),
    "utf8",
  );
}

export function nfseXmlFor(dpsXml: string): string {
  const declaration = dpsXml.replace(/^<\?xml[^>]*\?>\s*/, "");
  return nfseFixtureXml().replace(/<DPS[\s>][\s\S]*<\/DPS>/, () => declaration);
}

export function memoryNfseStore() {
  const objects = new Map<string, Uint8Array>();
  return {
    objects,
    store: {
      put: async (key: string, body: Uint8Array) => {
        objects.set(key, body);
      },
      get: async (key: string) => {
        const body = objects.get(key);
        if (!body) throw new Error(`no object ${key}`);
        return body;
      },
      remove: async (key: string) => {
        objects.delete(key);
      },
      signedUrl: async (key: string, fileName: string) =>
        `https://storage.test/${key}?download=${fileName}`,
    },
  };
}
