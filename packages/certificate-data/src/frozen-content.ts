import { normalizeCnpj } from "@calibra-facil/shared/cnpj";
import type { PostalAddress } from "@calibra-facil/shared/country";
import type { FrozenIdentifier } from "./party-identity.js";
import {
  calendarDateFromInput,
  calendarDateFromKey,
  calendarDateKey,
  labCalendarDayKey,
  resolveLabTimeZone,
} from "@calibra-facil/shared/calendar-date";

export type FrozenSignatory = {
  recordId: number;
  name: string;
  title: string | null;
  assetTypeId: number | null;
  scopeDescription: string | null;
  authorizedAt: string;
};

export type SignatoryRecordCandidate = {
  id: number;
  assetTypeId: number | null;
  title: string | null;
  scopeDescription: string | null;
  authorizedAt: Date | string;
  expiresAt: Date | string | null;
};

export function pickSignatoryRecord(
  records: readonly SignatoryRecordCandidate[],
  assetTypeId: number | null,
  at: Date,
  timeZone: string,
): SignatoryRecordCandidate | null {
  const day = labCalendarDayKey(at, timeZone);
  const live = records.filter((record) => {
    if (record.expiresAt === null) return true;
    const expires = calendarDateFromInput(record.expiresAt, timeZone);
    return expires !== null && calendarDateKey(expires, timeZone) >= day;
  });
  const exact =
    assetTypeId === null
      ? undefined
      : live.find((record) => record.assetTypeId === assetTypeId);
  if (exact) return exact;
  return live.find((record) => record.assetTypeId === null) ?? null;
}

export function freezeSignatory(
  record: SignatoryRecordCandidate,
  name: string,
): FrozenSignatory {
  const authorizedAt = new Date(record.authorizedAt);
  return {
    recordId: record.id,
    name,
    title: record.title?.trim() || null,
    assetTypeId: record.assetTypeId,
    scopeDescription: record.scopeDescription?.trim() || null,
    authorizedAt: Number.isNaN(authorizedAt.getTime())
      ? String(record.authorizedAt)
      : authorizedAt.toISOString(),
  };
}

export type CalibratingBodyAddress = {
  street: string | null;
  number: string | null;
  complement: string | null;
  neighbourhood: string | null;
  city: string | null;
  state: string | null;
  cep: string | null;
};

export type FrozenAccreditation = {
  id: number;
  bodyCode: string | null;
  bodyName: string | null;
  number: string;
  scopeLabel: string | null;
  grantedAt: string | null;
  validFrom: string | null;
  validUntil: string | null;
  markImage: string | null;
  combinedMarkImage: string | null;
  markOnLabels: boolean;
};

export type FrozenPartyIdentity = {
  country?: string | null;
  address?: PostalAddress;
  identifiers?: FrozenIdentifier[];
};

export type FrozenCalibratingBody = CalibratingBodyAddress &
  FrozenPartyIdentity & {
    source: "unit" | "organization";
    unitId: number | null;
    unitName: string | null;
    legalName: string;
    cnpj: string | null;
  };

export type CalibratingBodySource = CalibratingBodyAddress &
  FrozenPartyIdentity & {
    legalName: string | null;
    cnpj: string | null;
  };

function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function addressOf(source: CalibratingBodyAddress): CalibratingBodyAddress {
  return {
    street: blankToNull(source.street),
    number: blankToNull(source.number),
    complement: blankToNull(source.complement),
    neighbourhood: blankToNull(source.neighbourhood),
    city: blankToNull(source.city),
    state: blankToNull(source.state),
    cep: blankToNull(source.cep),
  };
}

function identityOf(
  source: FrozenPartyIdentity,
  inheritedCountry: string | null | undefined,
): FrozenPartyIdentity {
  return {
    ...(source.country !== undefined || inheritedCountry !== undefined
      ? { country: source.country ?? inheritedCountry ?? null }
      : {}),
    ...(source.address !== undefined ? { address: source.address } : {}),
    ...(source.identifiers !== undefined
      ? { identifiers: source.identifiers }
      : {}),
  };
}

function hasOwnIdentity(source: CalibratingBodySource): boolean {
  return (
    Boolean(blankToNull(normalizeCnpj(source.cnpj))) ||
    (source.identifiers?.length ?? 0) > 0
  );
}

export function resolveCalibratingBody(params: {
  organization: CalibratingBodySource & { name: string | null };
  unit: (CalibratingBodySource & { id: number; name: string }) | null;
}): FrozenCalibratingBody {
  const { organization, unit } = params;
  if (unit && hasOwnIdentity(unit)) {
    return {
      source: "unit",
      unitId: unit.id,
      unitName: unit.name,
      legalName:
        blankToNull(unit.legalName) ??
        blankToNull(organization.legalName) ??
        blankToNull(organization.name) ??
        unit.name,
      cnpj: blankToNull(normalizeCnpj(unit.cnpj)),
      ...addressOf(unit),
      ...identityOf(unit, organization.country),
    };
  }
  return {
    source: "organization",
    unitId: unit?.id ?? null,
    unitName: unit?.name ?? null,
    legalName:
      blankToNull(organization.legalName) ??
      blankToNull(organization.name) ??
      "Laboratório de Calibração",
    cnpj: blankToNull(normalizeCnpj(organization.cnpj)),
    ...addressOf(organization),
    ...identityOf(organization, undefined),
  };
}

export function calibratingBodyAddressText(
  body: CalibratingBodyAddress,
): string | null {
  const line = [
    [body.street, body.number].filter(Boolean).join(", "),
    body.complement,
    body.neighbourhood,
  ]
    .filter(Boolean)
    .join(" — ");
  const place = [[body.city, body.state].filter(Boolean).join("/"), body.cep]
    .filter(Boolean)
    .join(" — ");
  const full = [line, place].filter(Boolean).join(" — ");
  return full || null;
}

export type CalibrationProviderFacts = {
  accreditationNumber?: string | null;
  mraRecognized?: boolean | null;
};

export type TraceabilityStandard = {
  id: number;
  name: string;
  certificateNumber: string;
  calibratedBy?: string | null;
  calibrationDate: Date | string;
  nextCalibrationDate?: Date | string | null;
  calibrationProvider?: CalibrationProviderFacts | null;
};

const TRACEABILITY_FAILURE_REASONS = [
  "no_standards",
  "no_certificate_number",
  "no_calibration_provider",
  "provider_not_accredited",
  "certificate_not_valid_on_calibration_day",
] as const;
type TraceabilityFailureReason = (typeof TRACEABILITY_FAILURE_REASONS)[number];

export type FrozenTraceability = {
  verified: boolean;
  evaluatedAt: string;
  providers: Array<{ name: string; accreditationNumber: string }>;
  failures: Array<{
    standardId: number | null;
    reason: TraceabilityFailureReason;
  }>;
};

function dayKeyOf(
  value: Date | string | null | undefined,
  timeZone: string,
): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const day = calendarDateFromKey(value);
    return day ? calendarDateKey(day, timeZone) : null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : calendarDateKey(date, timeZone);
}

export function evaluateTraceability(params: {
  standards: readonly TraceabilityStandard[] | null | undefined;
  performedAt: Date | string | null | undefined;
  evaluatedAt: Date;
  timeZone?: string;
}): FrozenTraceability {
  const timeZone = resolveLabTimeZone(params.timeZone);
  const standards = params.standards ?? [];
  const failures: FrozenTraceability["failures"] = [];
  const providers = new Map<string, string>();
  const performed =
    params.performedAt instanceof Date
      ? params.performedAt
      : params.performedAt
        ? new Date(params.performedAt)
        : null;
  const performedDay =
    performed && !Number.isNaN(performed.getTime())
      ? labCalendarDayKey(performed, timeZone)
      : null;

  if (standards.length === 0) {
    failures.push({ standardId: null, reason: "no_standards" });
  }

  for (const standard of standards) {
    const fail = (reason: TraceabilityFailureReason) =>
      failures.push({ standardId: standard.id, reason });

    if (!blankToNull(standard.certificateNumber)) {
      fail("no_certificate_number");
    }
    const providerName = blankToNull(standard.calibratedBy);
    if (!providerName) {
      fail("no_calibration_provider");
    } else {
      const accreditation = blankToNull(
        standard.calibrationProvider?.accreditationNumber,
      );
      if (
        standard.calibrationProvider?.mraRecognized !== true ||
        !accreditation
      ) {
        fail("provider_not_accredited");
      } else {
        providers.set(providerName, accreditation);
      }
    }

    const from = dayKeyOf(standard.calibrationDate, timeZone);
    const through = dayKeyOf(standard.nextCalibrationDate, timeZone);
    if (
      performedDay === null ||
      from === null ||
      through === null ||
      performedDay < from ||
      performedDay > through
    ) {
      fail("certificate_not_valid_on_calibration_day");
    }
  }

  const verified = failures.length === 0;
  return {
    verified,
    evaluatedAt: params.evaluatedAt.toISOString(),
    providers: verified
      ? [...providers.entries()]
          .map(([name, accreditationNumber]) => ({ name, accreditationNumber }))
          .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      : [],
    failures,
  };
}
