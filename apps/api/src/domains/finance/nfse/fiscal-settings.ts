import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  nfseFiscalProfile,
  organization,
  organizationSigningCertificate,
  organizationUnit,
  service,
  serviceFiscalCode,
} from "@calibra-facil/db/schema";
import {
  checkNfseCertificate,
  evaluateNfseProfile,
  lc116ItemOf,
  storedCertificateHolderId,
  type NfseCertificateCheck,
  type NfseProfileBlocker,
} from "@calibra-facil/schemas";
import { and, asc, desc, eq } from "drizzle-orm";
import { invalid } from "../../../lib/domain-errors";
import type { MemberData } from "../../../middleware/permission";

/**
 * The laboratory's fiscal settings for its own NFS-e: who issues (the emitter),
 * what the unit declares on every DPS (`nfse_fiscal_profile`) and the fiscal
 * codes of each service (`service_fiscal_code`).
 *
 * Every function reads through the caller's org-bound handle. Nothing here
 * fills a fiscal field the laboratory left empty.
 */

type UnitScopedMember = Pick<
  MemberData,
  "activeUnitId" | "activeUnitName" | "selectedUnitScope"
>;

/**
 * The unit the settings belong to: the one selected in the session. The fiscal
 * identity is per unit (a unit may be its own establishment), so the
 * consolidated view cannot name one.
 */
export function requireNfseUnit(member: UnitScopedMember) {
  if (member.selectedUnitScope !== "unit" || member.activeUnitId == null) {
    throw invalid(
      "nfse_unit_required",
      "Selecione uma unidade para configurar ou emitir a NFS-e",
    );
  }
  return { unitId: member.activeUnitId, unitName: member.activeUnitName };
}

export type NfseEmitter = {
  source: "unit" | "organization";
  cnpj: string | null;
  legalName: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  neighbourhood: string | null;
  city: string | null;
  state: string | null;
  cep: string | null;
  phone: string | null;
  email: string | null;
};

/**
 * Who issues the unit's notes: the unit when it declares its own CNPJ (a
 * distinct establishment, as on the calibration certificate), else the
 * organization.
 */
export async function loadNfseEmitter(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  unitId: number,
): Promise<NfseEmitter | null> {
  const [row] = await o
    .select({
      unitCnpj: organizationUnit.cnpj,
      unitLegalName: organizationUnit.legalName,
      unitStreet: organizationUnit.street,
      unitNumber: organizationUnit.number,
      unitComplement: organizationUnit.complement,
      unitNeighbourhood: organizationUnit.neighbourhood,
      unitCity: organizationUnit.city,
      unitState: organizationUnit.state,
      unitCep: organizationUnit.cep,
      orgCnpj: organization.cnpj,
      orgName: organization.name,
      orgStreet: organization.street,
      orgNumber: organization.number,
      orgComplement: organization.complement,
      orgNeighbourhood: organization.neighbourhood,
      orgCity: organization.city,
      orgState: organization.state,
      orgCep: organization.cep,
      orgPhone: organization.phone,
      orgEmail: organization.email,
    })
    .from(organizationUnit)
    .innerJoin(
      organization,
      eq(organization.id, organizationUnit.organizationId),
    )
    .where(
      and(
        eq(organizationUnit.id, unitId),
        eq(organizationUnit.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!row) return null;

  if (row.unitCnpj?.trim()) {
    return {
      source: "unit",
      cnpj: row.unitCnpj,
      legalName: row.unitLegalName ?? row.orgName,
      street: row.unitStreet,
      number: row.unitNumber,
      complement: row.unitComplement,
      neighbourhood: row.unitNeighbourhood,
      city: row.unitCity,
      state: row.unitState,
      cep: row.unitCep,
      phone: row.orgPhone,
      email: row.orgEmail,
    };
  }
  return {
    source: "organization",
    cnpj: row.orgCnpj,
    legalName: row.orgName,
    street: row.orgStreet,
    number: row.orgNumber,
    complement: row.orgComplement,
    neighbourhood: row.orgNeighbourhood,
    city: row.orgCity,
    state: row.orgState,
    cep: row.orgCep,
    phone: row.orgPhone,
    email: row.orgEmail,
  };
}

export async function loadNfseFiscalProfile(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  unitId: number,
) {
  const [profile] = await o
    .select()
    .from(nfseFiscalProfile)
    .where(
      and(
        eq(nfseFiscalProfile.organizationId, organizationId),
        eq(nfseFiscalProfile.unitId, unitId),
      ),
    )
    .limit(1);
  return profile ?? null;
}

export type NfseFiscalProfileRow = NonNullable<
  Awaited<ReturnType<typeof loadNfseFiscalProfile>>
>;

/** The wallet certificates of the unit, each with its NFS-e eligibility. */
export async function listNfseCertificateOptions(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  unitId: number,
  emitterCnpj: string | null,
  now = new Date(),
) {
  const rows = await o
    .select({
      id: organizationSigningCertificate.id,
      name: organizationSigningCertificate.name,
      serialNumber: organizationSigningCertificate.serialNumber,
      subjectCn: organizationSigningCertificate.subjectCn,
      subjectCpfCnpj: organizationSigningCertificate.subjectCpfCnpj,
      validFrom: organizationSigningCertificate.validFrom,
      validUntil: organizationSigningCertificate.validUntil,
      isActive: organizationSigningCertificate.isActive,
      revokedAt: organizationSigningCertificate.revokedAt,
    })
    .from(organizationSigningCertificate)
    .where(
      and(
        eq(organizationSigningCertificate.organizationId, organizationId),
        eq(organizationSigningCertificate.unitId, unitId),
      ),
    )
    .orderBy(desc(organizationSigningCertificate.validUntil));

  return rows.map((row) => ({
    ...row,
    // From the stored row; the certificate itself is inspected when chosen.
    check: checkNfseCertificate({
      holderId: storedCertificateHolderId(row),
      emitterCnpj,
      validFrom: row.validFrom,
      validUntil: row.validUntil,
      revoked: !row.isActive || row.revokedAt !== null,
      now,
    }),
  }));
}

export type NfseCertificateOptionRow = Awaited<
  ReturnType<typeof listNfseCertificateOptions>
>[number];

export type NfseSettingsView = {
  emitter: NfseEmitter | null;
  profile: NfseFiscalProfileRow | null;
  certificates: NfseCertificateOptionRow[];
  /** The check of the chosen certificate; null when none is chosen. */
  chosenCertificate: NfseCertificateCheck | null;
  blockers: NfseProfileBlocker[];
};

/** Everything the settings screen and the issue gate read, in one place. */
export async function loadNfseSettings(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  unitId: number,
): Promise<NfseSettingsView> {
  const emitter = await loadNfseEmitter(o, organizationId, unitId);
  const profile = await loadNfseFiscalProfile(o, organizationId, unitId);
  const certificates = await listNfseCertificateOptions(
    o,
    organizationId,
    unitId,
    emitter?.cnpj ?? null,
  );
  const chosen =
    profile?.signingCertificateId == null
      ? null
      : certificates.find(
          (certificate) => certificate.id === profile.signingCertificateId,
        );
  const chosenCertificate = chosen?.check ?? null;
  return {
    emitter,
    profile,
    certificates,
    chosenCertificate,
    blockers: evaluateNfseProfile({
      hasProfile: profile !== null,
      emitterCnpj: emitter?.cnpj ?? null,
      certificate: chosenCertificate,
    }),
  };
}

/** The wire shape of `GET /api/finance/nfse/settings`. */
export function toNfseSettingsResponse(
  unit: { unitId: number; unitName: string | null },
  view: NfseSettingsView,
) {
  const { emitter, profile } = view;
  return {
    unit,
    emitter: {
      source: emitter?.source ?? ("organization" as const),
      cnpj: emitter?.cnpj ?? null,
      legalName: emitter?.legalName ?? null,
      city: emitter?.city ?? null,
      state: emitter?.state ?? null,
    },
    profile: profile
      ? {
          municipalRegistration: profile.municipalRegistration,
          municipalityCode: profile.municipalityCode,
          simplesOption: profile.simplesOption,
          simplesTaxRegime: profile.simplesTaxRegime,
          specialTaxRegime: profile.specialTaxRegime,
          signingCertificateId: profile.signingCertificateId,
          environment: profile.environment,
          productionEnabledAt: profile.productionEnabledAt,
          dpsSeries: profile.dpsSeries,
          nextDpsNumber: profile.nextDpsNumber,
          approximateTaxBps: profile.approximateTaxBps,
          fallbackServiceId: profile.fallbackServiceId,
          updatedAt: profile.updatedAt,
        }
      : null,
    certificates: view.certificates.map((certificate) => ({
      id: certificate.id,
      name: certificate.name,
      subjectCn: certificate.subjectCn,
      subjectCpfCnpj: certificate.subjectCpfCnpj,
      validUntil: certificate.validUntil,
      eligible: certificate.check.ok,
      refusalCode: certificate.check.ok ? null : certificate.check.code,
      refusalMessage: certificate.check.ok ? null : certificate.check.message,
    })),
    blockers: view.blockers,
  };
}

/** The unit's services with the fiscal codes of each (null: none). */
export async function listServiceFiscalCodes(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  unitId: number,
) {
  const rows = await o
    .select({
      serviceId: service.id,
      serviceName: service.name,
      isActive: service.isActive,
      codeId: serviceFiscalCode.id,
      nationalTaxCode: serviceFiscalCode.nationalTaxCode,
      municipalTaxCode: serviceFiscalCode.municipalTaxCode,
      nbsCode: serviceFiscalCode.nbsCode,
      issRateBps: serviceFiscalCode.issRateBps,
      issRetention: serviceFiscalCode.issRetention,
      updatedAt: serviceFiscalCode.updatedAt,
    })
    .from(service)
    .leftJoin(serviceFiscalCode, eq(serviceFiscalCode.serviceId, service.id))
    .where(
      and(
        eq(service.organizationId, organizationId),
        eq(service.unitId, unitId),
      ),
    )
    .orderBy(desc(service.isActive), asc(service.name), asc(service.id));

  return rows.map((row) => ({
    serviceId: row.serviceId,
    serviceName: row.serviceName,
    isActive: row.isActive,
    code:
      row.codeId === null ||
      row.nationalTaxCode === null ||
      row.issRetention === null ||
      row.updatedAt === null
        ? null
        : {
            nationalTaxCode: row.nationalTaxCode,
            lc116Item: lc116ItemOf(row.nationalTaxCode),
            municipalTaxCode: row.municipalTaxCode,
            nbsCode: row.nbsCode,
            issRateBps: row.issRateBps,
            issRetention: row.issRetention,
            updatedAt: row.updatedAt,
          },
  }));
}
