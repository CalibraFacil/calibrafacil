import type {
  PrivacyDocumentLanguage,
  PrivacySettings,
  RetentionClassSetting,
  RetentionSweepRun,
} from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  organization,
  partyIdentifier,
  retentionPolicy,
  retentionSweepRun,
} from "@calibra-facil/db/schema";
import {
  getCountryProfile,
  IDENTIFIER_SCHEMES,
  IDENTIFIER_SCHEME_KEYS,
} from "@calibra-facil/shared/country";
import {
  effectiveRetentionYears,
  getPrivacyProfile,
  privacyOfficerRequired,
  RECORD_CLASS_INFO,
  RETENTION_RECORD_CLASSES,
  retentionMinimum,
  type RetentionRecordClass,
} from "@calibra-facil/shared/country/privacy";
import { and, desc, eq, isNull } from "drizzle-orm";

import { notFound } from "../../lib/domain-errors";

type PolicyRow = {
  recordClass: string;
  years: number | null;
  sweepEnabled: boolean;
};

export type LabPrivacyRow = {
  name: string;
  country: string | null;
  subdivision: string | null;
  privacyOfficerName: string | null;
  privacyOfficerTitle: string | null;
  privacyOfficerEmail: string | null;
  privacyOfficerPhone: string | null;
  privacyNotice: string | null;
  privacyNoticeUpdatedAt: Date | null;
  cnpj: string | null;
  street: string | null;
  number: string | null;
  city: string | null;
  postalCode: string | null;
  cep: string | null;
  email: string | null;
  phone: string | null;
};

export async function loadLabPrivacy(
  o: Pick<OrgDb, "select">,
  organizationId: string,
): Promise<LabPrivacyRow> {
  const [row] = await o
    .select({
      name: organization.name,
      country: organization.country,
      subdivision: organization.subdivision,
      privacyOfficerName: organization.privacyOfficerName,
      privacyOfficerTitle: organization.privacyOfficerTitle,
      privacyOfficerEmail: organization.privacyOfficerEmail,
      privacyOfficerPhone: organization.privacyOfficerPhone,
      privacyNotice: organization.privacyNotice,
      privacyNoticeUpdatedAt: organization.privacyNoticeUpdatedAt,
      cnpj: organization.cnpj,
      street: organization.street,
      number: organization.number,
      city: organization.city,
      postalCode: organization.postalCode,
      cep: organization.cep,
      email: organization.email,
      phone: organization.phone,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!row) throw notFound("not_found", "Laboratório não encontrado");
  return row;
}

export function labAddress(lab: LabPrivacyRow): string | null {
  const street = [lab.street, lab.number].filter(Boolean).join(", ");
  const parts = [street, lab.postalCode ?? lab.cep, lab.city].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function retentionSetting(
  country: string | null,
  recordClass: RetentionRecordClass,
  policy: PolicyRow | undefined,
): RetentionClassSetting {
  const defaults = getPrivacyProfile(country).retention[recordClass];
  const info = RECORD_CLASS_INFO[recordClass];
  const overrideYears = policy?.years ?? null;
  return {
    recordClass,
    regulated: info.regulated,
    sweepAction: info.sweepAction,
    clock: info.clock,
    defaultYears: defaults.years,
    basis: defaults.basis,
    confidence: defaults.confidence,
    minimum: retentionMinimum(recordClass, defaults),
    overrideYears,
    effectiveYears: effectiveRetentionYears(
      country,
      recordClass,
      overrideYears,
    ),
    sweepEnabled: policy?.sweepEnabled ?? false,
  };
}

export function documentLanguagesFor(
  country: string | null,
): PrivacyDocumentLanguage[] {
  const languages: PrivacyDocumentLanguage[] = ["pt-BR", "en"];
  const local = getCountryProfile(country).defaults.uiLocale;
  if (local && !languages.includes(local)) languages.push(local);
  if ((country ?? "").toUpperCase() === "CA" && !languages.includes("fr-CA")) {
    languages.push("fr-CA");
  }
  return languages;
}

export async function loadRetentionPolicies(
  o: Pick<OrgDb, "select">,
): Promise<PolicyRow[]> {
  return o
    .select({
      recordClass: retentionPolicy.recordClass,
      years: retentionPolicy.years,
      sweepEnabled: retentionPolicy.sweepEnabled,
    })
    .from(retentionPolicy);
}

export function sweepRunDto(row: {
  mode: "report" | "apply";
  startedAt: Date;
  finishedAt: Date;
  summary: { classes: RetentionSweepRun["classes"] };
}): RetentionSweepRun {
  return {
    mode: row.mode,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt.toISOString(),
    classes: row.summary.classes,
  };
}

export async function loadPrivacySettings(
  o: Pick<OrgDb, "select">,
  organizationId: string,
): Promise<PrivacySettings> {
  const lab = await loadLabPrivacy(o, organizationId);
  const profile = getPrivacyProfile(lab.country);
  const officerRule = privacyOfficerRequired(lab.country, lab.subdivision);
  const policies = await loadRetentionPolicies(o);
  const [lastRun] = await o
    .select({
      mode: retentionSweepRun.mode,
      startedAt: retentionSweepRun.startedAt,
      finishedAt: retentionSweepRun.finishedAt,
      summary: retentionSweepRun.summary,
    })
    .from(retentionSweepRun)
    .orderBy(desc(retentionSweepRun.startedAt), desc(retentionSweepRun.id))
    .limit(1);
  return {
    country: lab.country,
    subdivision: lab.subdivision,
    regime: profile.regime,
    authority: profile.authority,
    marketingBasis: profile.marketingBasis,
    impliedConsentMonths: profile.impliedConsentMonths,
    privacyOfficerRequired: officerRule.required,
    privacyOfficerPublished: officerRule.published,
    privacyNoticeRequired: profile.privacyNoticeRequired,
    requestResponseDays: profile.requestResponseDays,
    officer: {
      name: lab.privacyOfficerName,
      title: lab.privacyOfficerTitle,
      email: lab.privacyOfficerEmail,
      phone: lab.privacyOfficerPhone,
    },
    notice: {
      text: lab.privacyNotice,
      updatedAt: lab.privacyNoticeUpdatedAt?.toISOString() ?? null,
    },
    retention: RETENTION_RECORD_CLASSES.map((recordClass) =>
      retentionSetting(
        lab.country,
        recordClass,
        policies.find((policy) => policy.recordClass === recordClass),
      ),
    ),
    lastSweep: lastRun ? sweepRunDto(lastRun) : null,
    documentLanguages: documentLanguagesFor(lab.country),
  };
}

export async function labIdentifierLines(
  o: Pick<OrgDb, "select">,
  lab: Pick<LabPrivacyRow, "cnpj">,
): Promise<string[]> {
  const rows = await o
    .select({
      scheme: partyIdentifier.scheme,
      display: partyIdentifier.display,
    })
    .from(partyIdentifier)
    .where(
      and(
        eq(partyIdentifier.ownerKind, "organization"),
        isNull(partyIdentifier.unitId),
      ),
    )
    .orderBy(desc(partyIdentifier.isPrimary), partyIdentifier.id);
  const lines = rows.map((row) => {
    const key = IDENTIFIER_SCHEME_KEYS.find(
      (candidate) => candidate === row.scheme,
    );
    const label = key ? IDENTIFIER_SCHEMES[key].localName : row.scheme;
    return `${label} ${row.display}`;
  });
  if (lines.length === 0 && lab.cnpj) return [`CNPJ ${lab.cnpj}`];
  return lines;
}
