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
import { loadErpIssuingNotes, type ErpIssuingNotes } from "./erp-issuing";
import { invalid } from "../../../lib/domain-errors";
import type { MemberData } from "../../../middleware/permission";
import {
  brazilianCnpjFor,
  listPartyIdentifiers,
  readUnitCnpj,
} from "../../../lib/party-identifiers";

type UnitScopedMember = Pick<
  MemberData,
  "activeUnitId" | "activeUnitName" | "selectedUnitScope"
>;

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

  const unitCnpj = await readUnitCnpj(o, unitId, row.unitCnpj);
  if (unitCnpj?.trim()) {
    return {
      source: "unit",
      cnpj: unitCnpj,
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
    cnpj: brazilianCnpjFor(
      await listPartyIdentifiers(o, { kind: "organization" }),
      row.orgCnpj,
    ),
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
  chosenCertificate: NfseCertificateCheck | null;
  blockers: NfseProfileBlocker[];
  erpIssuingNotes: ErpIssuingNotes | null;
};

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
    erpIssuingNotes: await loadErpIssuingNotes(o, organizationId, unitId),
    blockers: evaluateNfseProfile({
      hasProfile: profile !== null,
      emitterCnpj: emitter?.cnpj ?? null,
      certificate: chosenCertificate,
    }),
  };
}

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
          ibsCbsSimplesRegime: profile.ibsCbsSimplesRegime,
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
    erpIssuingNotes: view.erpIssuingNotes,
  };
}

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
      simplesActivityCode: serviceFiscalCode.simplesActivityCode,
      ibsCbsOperationAtLab: serviceFiscalCode.ibsCbsOperationAtLab,
      ibsCbsOperationOnSite: serviceFiscalCode.ibsCbsOperationOnSite,
      ibsCbsCst: serviceFiscalCode.ibsCbsCst,
      ibsCbsClassCode: serviceFiscalCode.ibsCbsClassCode,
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
            simplesActivityCode: row.simplesActivityCode,
            ibsCbsOperationAtLab: row.ibsCbsOperationAtLab,
            ibsCbsOperationOnSite: row.ibsCbsOperationOnSite,
            ibsCbsCst: row.ibsCbsCst,
            ibsCbsClassCode: row.ibsCbsClassCode,
            updatedAt: row.updatedAt,
          },
  }));
}
