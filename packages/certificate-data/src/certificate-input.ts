import { createHash } from "node:crypto";
import {
  decideAccreditationSeal,
  type AccreditationSealWithheldReason,
  type ScopeVerdict,
} from "@calibra-facil/shared";
import {
  isCertificateLanguage,
  type CertificateLanguage,
} from "@calibra-facil/shared/certificate-language";
import { certificateVerificationUrl } from "@calibra-facil/shared/public-urls";
import { isPaperSize, type PaperSize } from "@calibra-facil/shared/paper-size";
import {
  isSigningProfile,
  type SigningProfile,
} from "@calibra-facil/shared/signing-profile";
import {
  evaluateTraceability,
  type FrozenAccreditation,
  type FrozenCalibratingBody,
  type FrozenPartyIdentity,
  type FrozenSignatory,
} from "./frozen-content.js";
import type {
  AssetSnapshot,
  CalibrationLocationSnapshot,
  CalibrationPhaseSnapshot,
  CertificateJobData,
  CustomerAddress,
  EnvironmentalSnapshot,
  MethodSnapshot,
  StandardSnapshot,
} from "./certificate-data.js";
import { isRecord } from "@calibra-facil/shared/record";
import {
  recordedExecutionEngine,
  type RecordedExecutionEngine,
} from "./recorded-execution.js";

export const CERTIFICATE_LAYOUT_KEY = "calibration-certificate-fixed";
export const CERTIFICATE_LAYOUT_VERSION = "1.7.0";

function layoutRevision(
  layoutVersion: string | null | undefined,
): [number, number] | null {
  const match = /^(\d+)\.(\d+)(?:\.\d+)?$/.exec(layoutVersion ?? "");
  return match ? [Number(match[1]), Number(match[2])] : null;
}

function revisionAtLeast(
  layoutVersion: string | null | undefined,
  major: number,
  minor: number,
): boolean {
  const revision = layoutRevision(layoutVersion);
  if (!revision) return false;
  return revision[0] > major || (revision[0] === major && revision[1] >= minor);
}

export type CertificateTypography = "legacy" | "si";

export function certificateTypographyFor(
  layoutVersion: string | null | undefined,
): CertificateTypography {
  return revisionAtLeast(layoutVersion, 1, 2) ? "si" : "legacy";
}

export type CertificateTextRevision = "before-1.7" | "current";

export function certificateTextRevisionFor(
  layoutVersion: string | null | undefined,
): CertificateTextRevision {
  return revisionAtLeast(layoutVersion, 1, 7) ? "current" : "before-1.7";
}

export function renderedLayoutVersionFor(params: {
  frozenLayoutVersion: string | null | undefined;
  firstIssuance: boolean;
}): string {
  if (revisionAtLeast(params.frozenLayoutVersion, 1, 7)) {
    return CERTIFICATE_LAYOUT_VERSION;
  }
  if (revisionAtLeast(params.frozenLayoutVersion, 1, 6)) return "1.6.0";
  if (revisionAtLeast(params.frozenLayoutVersion, 1, 5)) return "1.5.0";
  if (revisionAtLeast(params.frozenLayoutVersion, 1, 4)) return "1.4.0";
  if (revisionAtLeast(params.frozenLayoutVersion, 1, 3)) return "1.3.0";
  if (revisionAtLeast(params.frozenLayoutVersion, 1, 2)) return "1.2.0";
  if (certificateContentRulesFor(params.frozenLayoutVersion) === "current") {
    return "1.1.0";
  }
  return params.firstIssuance ? "1.1.0" : "1.0.0";
}

const LANGUAGES_FROM_LAYOUT_1_5: ReadonlySet<CertificateLanguage> = new Set([
  "de",
  "de+en",
  "fr-FR",
  "fr-FR+en",
]);

const LANGUAGES_FROM_LAYOUT_1_6: ReadonlySet<CertificateLanguage> = new Set([
  "it",
  "it+en",
  "nl",
  "nl+en",
  "pl",
  "pl+en",
  "pt-PT",
  "pt-PT+en",
]);

export function certificateLanguageAllowedIn(
  language: CertificateLanguage,
  layoutVersion: string | null | undefined,
): boolean {
  if (LANGUAGES_FROM_LAYOUT_1_6.has(language)) {
    return revisionAtLeast(layoutVersion, 1, 6);
  }
  return (
    !LANGUAGES_FROM_LAYOUT_1_5.has(language) ||
    revisionAtLeast(layoutVersion, 1, 5)
  );
}

export type CertificateAccreditationRules = "legacy" | "scope";

export function certificateAccreditationRulesFor(
  layoutVersion: string | null | undefined,
): CertificateAccreditationRules {
  return revisionAtLeast(layoutVersion, 1, 3) ? "scope" : "legacy";
}

export type CertificateMarkRules = "legacy" | "body_marks";

export function certificateMarkRulesFor(
  layoutVersion: string | null | undefined,
): CertificateMarkRules {
  return revisionAtLeast(layoutVersion, 1, 4) ? "body_marks" : "legacy";
}

export type CertificateContentRules = "legacy" | "current";

export function certificateContentRulesFor(
  layoutVersion: string | null | undefined,
): CertificateContentRules {
  const match = /^(\d+)\.(\d+)(?:\.\d+)?$/.exec(layoutVersion ?? "");
  if (!match) return "legacy";
  const major = Number(match[1]);
  const minor = Number(match[2]);
  return major > 1 || (major === 1 && minor >= 1) ? "current" : "legacy";
}

export const CERTIFICATE_INPUT_SCHEMA_VERSION = 1;

export type FrozenScopeEvaluation = {
  status: string;
  findings: ReadonlyArray<{
    kind: string;
    message?: string;
    tableKey?: string | null;
    rowIndex?: number | null;
  }> | null;
  pointsTotal?: number | null;
};

export const ESIGN_INTENT_STATEMENT = "approve_and_sign_v1";

export type FrozenElectronicSignature = {
  signerUserId: string;
  signerName: string;
  signedAt: string;
  intent: typeof ESIGN_INTENT_STATEMENT;
};

export type FrozenSigning = {
  profile: SigningProfile;
  electronicSignature?: FrozenElectronicSignature;
};

function isFrozenElectronicSignature(
  value: unknown,
): value is FrozenElectronicSignature {
  return (
    isRecord(value) &&
    typeof value.signerUserId === "string" &&
    typeof value.signerName === "string" &&
    typeof value.signedAt === "string" &&
    value.intent === ESIGN_INTENT_STATEMENT
  );
}

export function isFrozenSigning(value: unknown): value is FrozenSigning {
  return (
    isRecord(value) &&
    isSigningProfile(value.profile) &&
    (value.electronicSignature === undefined ||
      isFrozenElectronicSignature(value.electronicSignature))
  );
}

export function frozenSigningOf(input: unknown): FrozenSigning | null {
  if (!isRecord(input)) return null;
  return isFrozenSigning(input.signing) ? input.signing : null;
}

export function freezeSigning(params: {
  profile: SigningProfile;
  approvedBy: string | null;
  approverName: string | null;
  approvedAt: Date | string | null;
}): FrozenSigning {
  if (params.profile !== "esign_simple") return { profile: params.profile };
  const signedAt = toInstant(params.approvedAt);
  if (!params.approvedBy || !params.approverName || !signedAt) {
    throw new Error(
      "An ESIGN electronic signature needs the approving person and the approval instant",
    );
  }
  return {
    profile: params.profile,
    electronicSignature: {
      signerUserId: params.approvedBy,
      signerName: params.approverName,
      signedAt: signedAt.toISOString(),
      intent: ESIGN_INTENT_STATEMENT,
    },
  };
}

export type CertificateInput = {
  schemaVersion: typeof CERTIFICATE_INPUT_SCHEMA_VERSION;
  layout: { key: string; version: string };
  engine: RecordedExecutionEngine | null;
  verificationUrl: string;
  language?: CertificateLanguage;
  paper?: PaperSize;
  signing?: FrozenSigning;
  seal: {
    accredited: boolean;
    evaluatedAt: string;
    withheldReason?: AccreditationSealWithheldReason | null;
    scopeEvaluation?: FrozenScopeEvaluation | null;
    verdict?: ScopeVerdict;
    outsidePointsMarked?: boolean;
  };
  job: CertificateJobData;
};

export type CertificateJobSource = {
  jobId: string;
  verificationToken: string;
  certificateName: string | null;
  organizationId: string;
  organizationSlug: string | null;
  unitId: number | null;
  performedAt: Date | string | null;
  approvedAt: Date | string | null;
  methodSnapshot: MethodSnapshot;
  methodAccreditedScopeCurrent: boolean | null;
  assetSnapshot: AssetSnapshot | null;
  standardsSnapshot: StandardSnapshot[] | null;
  environmentalSnapshot: EnvironmentalSnapshot | null;
  calibrationLocationSnapshot: CalibrationLocationSnapshot | null;
  calibrationPhaseSnapshot: CalibrationPhaseSnapshot | null;
  data: Record<string, unknown> | null;
  results: Record<string, unknown> | null;
  scopeOverrideJustification: string | null;
  methodDeviations: string | null;
  supersedesId: number | null;
  supersededById: number | null;
  amendmentNumber: number | null;
  amendmentReason: string | null;
  lab: {
    name: string | null;
    cnpj: string | null;
    accreditationNumber: string | null;
    accreditationBodyCode?: string | null;
    accreditationBody: string | null;
    accreditationActive: boolean | null;
    accreditationValidFrom: Date | string | null;
    accreditationValidUntil: Date | string | null;
    street: string | null;
    number: string | null;
    complement: string | null;
    neighbourhood: string | null;
    city: string | null;
    state: string | null;
    cep: string | null;
    phone: string | null;
    email: string | null;
    website: string | null;
    logo: string | null;
    technicalManagerName: string | null;
    technicalManagerTitle: string | null;
    timeZone?: string | null;
    accreditations?: FrozenAccreditation[];
  } & FrozenPartyIdentity;
  customer: {
    name: string;
    taxId: string | null;
    phone: string | null;
    email: string | null;
    address: CustomerAddress | null;
  } & Omit<FrozenPartyIdentity, "address">;
  asset: {
    name: string;
    serialNumber: string;
    tag: string;
    model: string | null;
    manufacturer: string | null;
  };
  approver: {
    name: string | null;
  };
  signatory?: FrozenSignatory | null;
  calibratingBody?: FrozenCalibratingBody;
  original: { jobId: string; approvedAt: Date | string | null } | null;
  serviceOrder: {
    inmetroRepairMarkNumber: string | null;
    receivedAt: Date | string | null;
    intakeCondition: string | null;
    accessories: string | null;
  } | null;
};

function partyIdentityOf(source: FrozenPartyIdentity): FrozenPartyIdentity {
  return {
    ...(source.country !== undefined ? { country: source.country } : {}),
    ...(source.address !== undefined ? { address: source.address } : {}),
    ...(source.identifiers !== undefined
      ? { identifiers: source.identifiers }
      : {}),
  };
}

export function assembleCertificateJobData(
  source: CertificateJobSource,
): CertificateJobData {
  const { lab } = source;
  return {
    jobId: source.jobId,
    verificationToken: source.verificationToken,
    certificateName: source.certificateName,
    organizationId: source.organizationId,
    organizationSlug: source.organizationSlug,
    unitId: source.unitId,
    performedAt: source.performedAt,
    approvedAt: source.approvedAt,
    lab: {
      name: lab.name || "Laboratório de Calibração",
      cnpj: lab.cnpj,
      accreditationNumber: lab.accreditationNumber,
      ...(lab.accreditationBodyCode !== undefined
        ? { accreditationBodyCode: lab.accreditationBodyCode }
        : {}),
      accreditationBody: lab.accreditationBody,
      accreditationActive: lab.accreditationActive,
      accreditationValidFrom: lab.accreditationValidFrom,
      accreditationValidUntil: lab.accreditationValidUntil,
      street: lab.street,
      number: lab.number,
      complement: lab.complement,
      neighbourhood: lab.neighbourhood,
      city: lab.city,
      state: lab.state,
      cep: lab.cep,
      phone: lab.phone,
      email: lab.email,
      website: lab.website,
      logo: lab.logo,
      technicalManagerName: lab.technicalManagerName,
      technicalManagerTitle: lab.technicalManagerTitle,
      ...(lab.timeZone ? { timeZone: lab.timeZone } : {}),
      ...(lab.accreditations !== undefined
        ? { accreditations: lab.accreditations }
        : {}),
      ...partyIdentityOf(lab),
    },
    customer: {
      name: source.customer.name,
      taxId: source.customer.taxId,
      phone: source.customer.phone,
      email: source.customer.email,
      address: source.customer.address,
      ...partyIdentityOf({
        country: source.customer.country,
        identifiers: source.customer.identifiers,
      }),
    },
    asset: {
      name: source.asset.name,
      serialNumber: source.asset.serialNumber,
      tag: source.asset.tag,
      model: source.asset.model,
      manufacturer: source.asset.manufacturer,
    },
    methodSnapshot: {
      ...source.methodSnapshot,
      accreditedScope:
        source.methodSnapshot.accreditedScope ??
        source.methodAccreditedScopeCurrent ??
        false,
    },
    assetSnapshot: source.assetSnapshot,
    scopeOverrideJustification: source.scopeOverrideJustification,
    standardsSnapshot: source.standardsSnapshot,
    methodDeviations: source.methodDeviations,
    serviceOrder: {
      inmetroRepairMarkNumber:
        source.serviceOrder?.inmetroRepairMarkNumber ?? null,
      receivedAt: source.serviceOrder?.receivedAt ?? null,
      intakeCondition: source.serviceOrder?.intakeCondition ?? null,
      accessories: source.serviceOrder?.accessories ?? null,
    },
    environmentalSnapshot: source.environmentalSnapshot,
    calibrationLocationSnapshot: source.calibrationLocationSnapshot,
    calibrationPhaseSnapshot: source.calibrationPhaseSnapshot,
    data: source.data,
    results: source.results,
    approverName: source.approver.name,
    ...(source.signatory !== undefined ? { signatory: source.signatory } : {}),
    ...(source.calibratingBody
      ? { calibratingBody: source.calibratingBody }
      : {}),
    supersedesId: source.supersedesId,
    supersededById: source.supersededById,
    amendmentNumber: source.amendmentNumber,
    amendmentReason: source.amendmentReason,
    originalJobId: source.original?.jobId ?? null,
    originalApprovedAt: source.original?.approvedAt ?? null,
  };
}

function toInstant(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function buildCertificateInput(
  job: CertificateJobData,
  scopeEvaluation: FrozenScopeEvaluation | null,
  options: {
    language?: CertificateLanguage;
    paper?: PaperSize;
    signing?: FrozenSigning;
  } = {},
): CertificateInput {
  const approvedAt = toInstant(job.approvedAt);
  if (!approvedAt) {
    throw new Error("A certificate input needs the job's approval instant");
  }

  const seal = decideAccreditationSeal({
    lab: job.lab,
    scopeEvaluation,
    atDate: approvedAt,
  });

  const frozenJob: CertificateJobData = {
    ...job,
    traceability: evaluateTraceability({
      standards: job.standardsSnapshot,
      performedAt: job.performedAt,
      evaluatedAt: approvedAt,
      timeZone: job.lab.timeZone ?? undefined,
    }),
  };

  const input: CertificateInput = {
    schemaVersion: CERTIFICATE_INPUT_SCHEMA_VERSION,
    layout: {
      key: CERTIFICATE_LAYOUT_KEY,
      version: CERTIFICATE_LAYOUT_VERSION,
    },
    engine: recordedExecutionEngine(job.results),
    verificationUrl: certificateVerificationUrl(job.verificationToken),
    ...(options.language ? { language: options.language } : {}),
    ...(options.paper ? { paper: options.paper } : {}),
    ...(options.signing ? { signing: options.signing } : {}),
    seal: {
      accredited: seal.accredited,
      evaluatedAt: approvedAt.toISOString(),
      withheldReason: seal.withheldReason,
      scopeEvaluation,
      verdict: seal.verdict,
      outsidePointsMarked: seal.outsidePointsMarked,
    },
    job: frozenJob,
  };
  return normalizeCertificateInput(input);
}

function normalizeCertificateInput(input: CertificateInput): CertificateInput {
  const parsed: CertificateInput = JSON.parse(JSON.stringify(input));
  return parsed;
}

export function isCertificateInput(value: unknown): value is CertificateInput {
  if (!isRecord(value)) return false;
  if (value.schemaVersion !== CERTIFICATE_INPUT_SCHEMA_VERSION) return false;
  const { layout, seal, job } = value;
  return (
    isRecord(layout) &&
    typeof layout.key === "string" &&
    typeof layout.version === "string" &&
    (value.language === undefined ||
      (isCertificateLanguage(value.language) &&
        certificateLanguageAllowedIn(value.language, layout.version))) &&
    (value.paper === undefined || isPaperSize(value.paper)) &&
    (value.signing === undefined || isFrozenSigning(value.signing)) &&
    typeof value.verificationUrl === "string" &&
    isRecord(seal) &&
    typeof seal.accredited === "boolean" &&
    typeof seal.evaluatedAt === "string" &&
    isRecord(job) &&
    typeof job.jobId === "string" &&
    typeof job.verificationToken === "string" &&
    isRecord(job.lab) &&
    isRecord(job.customer) &&
    isRecord(job.asset) &&
    isRecord(job.methodSnapshot)
  );
}

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item === undefined ? null : item)).join(",")}]`;
  }
  if (value instanceof Date) return JSON.stringify(value);
  if (isRecord(value)) {
    const entries = Object.keys(value)
      .sort()
      .flatMap((key) => {
        const item = value[key];
        return item === undefined
          ? []
          : [`${JSON.stringify(key)}:${canonicalJson(item)}`];
      });
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function certificateInputSha256(input: CertificateInput): string {
  return createHash("sha256").update(canonicalJson(input)).digest("hex");
}

function inferImageContentType(bytes: Uint8Array): string {
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    return "image/jpeg";
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  const textStart = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.slice(0, 256))
    .trimStart();
  if (textStart.startsWith("<svg") || textStart.startsWith("<?xml")) {
    return "image/svg+xml";
  }

  return "application/octet-stream";
}

export function imageDataUrl(
  bytes: Uint8Array,
  contentType: string | null | undefined,
): string {
  let binary = "";
  for (let index = 0; index < bytes.byteLength; index += 1) {
    binary += String.fromCharCode(bytes[index] ?? 0);
  }
  return `data:${contentType || inferImageContentType(bytes)};base64,${btoa(binary)}`;
}
