import { db } from "@calibra-facil/db";
import {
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

/** Fixtures of the NFS-e specs: an emitter CNPJ and wallet certificates. */

export const NFSE_MASTER_KEY = Buffer.alloc(32, 9).toString("base64");
export const NFSE_ENV = { SIGNING_MASTER_KEY: NFSE_MASTER_KEY };

/** Valid CNPJs (check digits included) of two unrelated companies. */
export const LAB_CNPJ = "11222333000181";
export const OTHER_CNPJ = "45997418000153";
/** A CPF, as an e-CPF carries it after the holder's name. */
export const PERSON_CPF = "52998224725";

const fixtureCa = makeFixtureCa();

export async function setOrganizationCnpj(orgId: string, cnpj: string | null) {
  await db.update(organization).set({ cnpj }).where(eq(organization.id, orgId));
}

/**
 * A wallet certificate of the unit, sealed as the upload route seals it:
 * ICP-Brasil-shaped, an e-CNPJ when `holderId` has 14 characters and an e-CPF
 * when it has 11. The row's `subject_cpf_cnpj` is left as the wallet's own
 * parser reads it (empty for a real certificate, whose holder is in the
 * subjectAltName).
 */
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
      subjectCpfCnpj: info.subjectCpfCnpj,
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

/** A complete, valid body of `PUT /api/finance/nfse/settings`. */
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
