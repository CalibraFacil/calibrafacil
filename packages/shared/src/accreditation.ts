import { uiText, uiTextRecord } from "./ui-text.js";
import { getLabClock, labTimeZone, startOfLabDay } from "./calendar-date.js";
import { accreditationBodyRules } from "./accreditation-rules.js";
import {
  SCOPE_VERDICTS,
  isScopeVerdict,
  type ScopeVerdict,
} from "./scope-verdict.js";

export const ACCREDITATION_NUMBER_PREFIX = "CAL";

export const ACCREDITATION_BODIES = [
  {
    code: "cgcre",
    name: "Cgcre",
    fullName: "Coordenação Geral de Acreditação do Inmetro (RBC)",
    country: "BR",
  },
  {
    code: "a2la",
    name: "A2LA",
    fullName: "American Association for Laboratory Accreditation",
    country: "US",
  },
  {
    code: "anab",
    name: "ANAB",
    fullName: "ANSI National Accreditation Board",
    country: "US",
  },
  {
    code: "ias",
    name: "IAS",
    fullName: "International Accreditation Service",
    country: "US",
  },
  {
    code: "nvlap",
    name: "NVLAP",
    fullName: "National Voluntary Laboratory Accreditation Program (NIST)",
    country: "US",
  },
  {
    code: "scc",
    name: "SCC",
    fullName: "Standards Council of Canada",
    country: "CA",
  },
  {
    code: "cala",
    name: "CALA",
    fullName: "Canadian Association for Laboratory Accreditation",
    country: "CA",
  },
  {
    code: "ema",
    name: "EMA",
    fullName: "Entidad Mexicana de Acreditación",
    country: "MX",
  },
  {
    code: "oaa",
    name: "OAA",
    fullName: "Organismo Argentino de Acreditación",
    country: "AR",
  },
  {
    code: "ukas",
    name: "UKAS",
    fullName: "United Kingdom Accreditation Service",
    country: "GB",
  },
  {
    code: "dakks",
    name: "DAkkS",
    fullName: "Deutsche Akkreditierungsstelle",
    country: "DE",
  },
  {
    code: "cofrac",
    name: "COFRAC",
    fullName: "Comité français d'accréditation",
    country: "FR",
  },
  {
    code: "enac",
    name: "ENAC",
    fullName: "Entidad Nacional de Acreditación",
    country: "ES",
  },
  {
    code: "accredia",
    name: "ACCREDIA",
    fullName: "Ente Italiano di Accreditamento",
    country: "IT",
  },
  {
    code: "belac",
    name: "BELAC",
    fullName: "Belgian Accreditation Body",
    country: "BE",
  },
  {
    code: "inab",
    name: "INAB",
    fullName: "Irish National Accreditation Board",
    country: "IE",
  },
  {
    code: "ipac",
    name: "IPAC",
    fullName: "Instituto Português de Acreditação",
    country: "PT",
  },
  {
    code: "rva",
    name: "RvA",
    fullName: "Raad voor Accreditatie",
    country: "NL",
  },
  {
    code: "pca",
    name: "PCA",
    fullName: "Polskie Centrum Akredytacji",
    country: "PL",
  },
  {
    code: "aa",
    name: "Akkreditierung Austria",
    fullName: "Akkreditierung Austria",
    country: "AT",
  },
] as const;

type NamedAccreditationBodyCode = (typeof ACCREDITATION_BODIES)[number]["code"];

export type AccreditationBodyCode = NamedAccreditationBodyCode | "other";

export const ACCREDITATION_BODY_CODES: readonly AccreditationBodyCode[] = [
  ...ACCREDITATION_BODIES.map((body) => body.code),
  "other",
];

export function isAccreditationBodyCode(
  value: unknown,
): value is AccreditationBodyCode {
  return ACCREDITATION_BODY_CODES.some((code) => code === value);
}

export const ACCREDITATION_BODY_NAME_MAX_LENGTH = 120;

export const ACCREDITATION_NUMBER_MAX_LENGTH = 64;

const ACCREDITATION_NUMBER_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .,\-/()#:]*$/u;

export type AccreditationNumberProblem = "too_long" | "invalid_characters";

export function accreditationNumberProblem(
  value: string,
): AccreditationNumberProblem | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > ACCREDITATION_NUMBER_MAX_LENGTH) return "too_long";
  return ACCREDITATION_NUMBER_PATTERN.test(trimmed)
    ? null
    : "invalid_characters";
}

export type AccreditationBodyFields = {
  accreditationBodyCode?: string | null;
  accreditationBody?: string | null;
};

export type AccreditationScheme =
  | { kind: "cgcre"; bodyCode: "cgcre" | null }
  | {
      kind: "text";
      bodyCode: Exclude<AccreditationBodyCode, "cgcre">;
      bodyName: string | null;
    };

export function accreditationBodyName(
  fields: AccreditationBodyFields,
): string | null {
  const code = fields.accreditationBodyCode;
  if (code === undefined) return "Cgcre";
  const listed = ACCREDITATION_BODIES.find((body) => body.code === code);
  return listed ? listed.name : fields.accreditationBody?.trim() || null;
}

export function resolveAccreditationScheme(
  fields: AccreditationBodyFields,
): AccreditationScheme {
  const code = fields.accreditationBodyCode;
  if (code === undefined) return { kind: "cgcre", bodyCode: "cgcre" };
  if (!isAccreditationBodyCode(code)) return { kind: "cgcre", bodyCode: null };
  if (code === "cgcre") return { kind: "cgcre", bodyCode: "cgcre" };
  return {
    kind: "text",
    bodyCode: code,
    bodyName: accreditationBodyName(fields),
  };
}

export function accreditationUsesSeal(
  bodyCode: string | null | undefined,
): boolean {
  return (
    resolveAccreditationScheme(
      bodyCode === undefined ? {} : { accreditationBodyCode: bodyCode },
    ).kind === "cgcre"
  );
}

export function accreditationNumberText(
  profile: AccreditationBodyFields & {
    accreditationNumber?: string | null;
  },
): string | null {
  if (resolveAccreditationScheme(profile).kind === "cgcre") {
    return formatAccreditationNumber(profile.accreditationNumber);
  }
  return profile.accreditationNumber?.trim() || null;
}

export const ACCREDITATION_SEAL_SCHEME = "ABNT NBR ISO/IEC 17025";

export const ACCREDITATION_SEAL_SCHEME_LINE1 = "ABNT NBR";

export const ACCREDITATION_SEAL_SCHEME_LINE2 = "ISO/IEC 17025";

export const ACCREDITATION_STANDARD = "ISO/IEC 17025";

export const ACCREDITATION_SEAL_FONT_FAMILY =
  'Arial, "Liberation Sans", Helvetica, sans-serif';

export function normalizeAccreditationNumber(value: string): string {
  return value.replace(/\D/g, "").slice(0, 6);
}

export function formatAccreditationNumber(
  value: string | null | undefined,
): string | null {
  const digits = normalizeAccreditationNumber(value ?? "");
  return digits ? `${ACCREDITATION_NUMBER_PREFIX} ${digits}` : null;
}

export type AccreditationProfile = AccreditationBodyFields & {
  accreditationActive?: boolean | null;
  accreditationNumber?: string | null;
  accreditationValidFrom?: Date | string | null;
  accreditationValidUntil?: Date | string | null;
  timeZone?: string | null;
};

export type AccreditationStatus =
  | "inactive"
  | "incomplete"
  | "active"
  | "expired";

function toDate(value: Date | string | null | undefined): Date | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dayKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function labDayKey(date: Date, timeZone: string): string {
  const { year, month, day } = getLabClock(date, timeZone);
  return dayKey(year, month, day);
}

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function accreditationDayToInstant(
  day: string,
  bound: "start" | "end",
  timeZone: string = labTimeZone(),
): Date | null {
  const match = DAY_PATTERN.exec(day);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, date));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== date
  ) {
    return null;
  }
  if (bound === "start") return startOfLabDay(year, month, date, timeZone);
  const nextDay = new Date(Date.UTC(year, month - 1, date + 1));
  const next = startOfLabDay(
    nextDay.getUTCFullYear(),
    nextDay.getUTCMonth() + 1,
    nextDay.getUTCDate(),
    timeZone,
  );
  return new Date(next.getTime() - 1);
}

export function accreditationBoundDay(
  value: Date | string | null | undefined,
  timeZone: string = labTimeZone(),
): string | null {
  const date = toDate(value);
  if (!date) return null;
  const isUtcMidnight =
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0;
  if (isUtcMidnight) {
    return dayKey(
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      date.getUTCDate(),
    );
  }
  return labDayKey(date, timeZone);
}

function isWithinAccreditationWindow(
  profile: AccreditationProfile,
  atDate: Date,
): boolean {
  return isLabDayWithinBounds(
    profile.accreditationValidFrom,
    profile.accreditationValidUntil,
    atDate,
    profile.timeZone ?? labTimeZone(),
  );
}

export function isLabDayWithinBounds(
  validFrom: Date | string | null | undefined,
  validUntil: Date | string | null | undefined,
  atDate: Date,
  timeZone: string = labTimeZone(),
): boolean {
  const from = accreditationBoundDay(validFrom, timeZone);
  const until = accreditationBoundDay(validUntil, timeZone);
  const day = labDayKey(atDate, timeZone);
  if (from && day < from) return false;
  if (until && day > until) return false;
  return true;
}

function namesAccreditationBody(profile: AccreditationBodyFields): boolean {
  const code = profile.accreditationBodyCode;
  if (code === undefined) return true;
  if (code === null || !isAccreditationBodyCode(code)) return false;
  return accreditationBodyName(profile) !== null;
}

export function getAccreditationStatus(
  profile: AccreditationProfile,
  atDate: Date = /* @__PURE__ */ new Date(),
): AccreditationStatus {
  if (!profile.accreditationActive) return "inactive";
  if (!accreditationNumberText(profile) || !namesAccreditationBody(profile)) {
    return "incomplete";
  }
  if (!isWithinAccreditationWindow(profile, atDate)) return "expired";
  return "active";
}

export type AccreditationSealEligibilityParams = {
  lab: AccreditationProfile;
  methodAccreditedScope: boolean | null | undefined;
  atDate?: Date;
  scopeOverrideJustification?: string | null;
  hasExternalProviderResults?: boolean;
};

export function isAccreditationSealEligible(
  params: AccreditationSealEligibilityParams,
): boolean {
  return eligibilityWithheldReason(params) === null;
}

export type AccreditationSealScopeEvaluation = {
  status: string;
  findings?: ReadonlyArray<{ kind: string }> | null;
  pointsTotal?: number | null;
};

export type AccreditationSealWithheldReason =
  | "external_provider_results"
  | "lab_accreditation_inactive"
  | "lab_accreditation_incomplete"
  | "lab_accreditation_expired"
  | "method_not_in_scope"
  | "method_not_validated"
  | "scope_override"
  | "scope_out_of_scope"
  | "scope_partly_outside"
  | "scope_u_below_cmc"
  | "scope_partially_evaluated"
  | "scope_not_evaluated"
  | "scope_no_scope_lines"
  | "scope_not_assessed";

export { SCOPE_VERDICTS, isScopeVerdict, type ScopeVerdict };

export type AccreditationSealDecision =
  | {
      accredited: true;
      withheldReason: null;
      verdict: ScopeVerdict;
      outsidePointsMarked: boolean;
    }
  | {
      accredited: false;
      withheldReason: AccreditationSealWithheldReason;
      verdict: ScopeVerdict;
      outsidePointsMarked: false;
    };

function eligibilityWithheldReason(
  params: AccreditationSealEligibilityParams,
): AccreditationSealWithheldReason | null {
  if (params.hasExternalProviderResults === true) {
    return "external_provider_results";
  }
  const labReason = labWithheldReason(params.lab, params.atDate);
  if (labReason) return labReason;
  if (params.methodAccreditedScope !== true) return "method_not_in_scope";
  if (params.scopeOverrideJustification?.trim()) return "scope_override";
  return null;
}

function labWithheldReason(
  lab: AccreditationProfile,
  atDate: Date | undefined,
): AccreditationSealWithheldReason | null {
  switch (getAccreditationStatus(lab, atDate)) {
    case "inactive":
      return "lab_accreditation_inactive";
    case "incomplete":
      return "lab_accreditation_incomplete";
    case "expired":
      return "lab_accreditation_expired";
    case "active":
      return null;
  }
}

function isAdverseFinding(finding: { kind: string }): boolean {
  return finding.kind === "out_of_scope" || finding.kind === "u_below_cmc";
}

export function scopeVerdictOfEvaluation(
  evaluation: AccreditationSealScopeEvaluation | null | undefined,
): Exclude<ScopeVerdict, "not_accredited"> {
  if (!evaluation) return "unverified";
  if (evaluation.status === "NO_SCOPE_LINES") return "outside";
  if (evaluation.status === "METHOD_NOT_VALIDATED") return "outside";
  const findings = evaluation.findings ?? [];
  const adverse = findings.filter(isAdverseFinding).length;
  const unresolved = findings.filter(
    (finding) => finding.kind === "not_evaluated",
  ).length;
  const total = evaluation.pointsTotal;
  if (adverse > 0) {
    return typeof total === "number" && adverse + unresolved < total
      ? "partly_outside"
      : "outside";
  }
  if (
    evaluation.status === "OUT_OF_SCOPE" ||
    evaluation.status === "U_BELOW_CMC"
  ) {
    return "outside";
  }
  if (evaluation.status === "PASS" && unresolved === 0) return "inside";
  return "unverified";
}

export function scopeVerdictOf(params: {
  lab: AccreditationProfile;
  atDate?: Date;
  scopeEvaluation: AccreditationSealScopeEvaluation | null | undefined;
}): ScopeVerdict {
  if (getAccreditationStatus(params.lab, params.atDate) !== "active") {
    return "not_accredited";
  }
  return scopeVerdictOfEvaluation(params.scopeEvaluation);
}

export function accreditationBodyAllowsMarkedOutsideResults(
  bodyCode: string | null | undefined,
): boolean {
  return accreditationBodyRules(bodyCode).partlyOutside === "mark_and_identify";
}

function scopeWithheldReason(
  evaluation: AccreditationSealScopeEvaluation | null | undefined,
  verdict: ScopeVerdict,
): AccreditationSealWithheldReason {
  if (!evaluation) return "scope_not_assessed";
  if (evaluation.status === "METHOD_NOT_VALIDATED") {
    return "method_not_validated";
  }
  if (verdict === "partly_outside") return "scope_partly_outside";
  if (evaluation.status === "NO_SCOPE_LINES") return "scope_no_scope_lines";
  if (verdict === "outside") {
    const findings = evaluation.findings ?? [];
    const onlyBelowCmc =
      findings.some((finding) => finding.kind === "u_below_cmc") &&
      !findings.some((finding) => finding.kind === "out_of_scope");
    return onlyBelowCmc || evaluation.status === "U_BELOW_CMC"
      ? "scope_u_below_cmc"
      : "scope_out_of_scope";
  }
  return evaluation.status === "NOT_EVALUATED"
    ? "scope_not_evaluated"
    : "scope_partially_evaluated";
}

export function decideAccreditationSeal(params: {
  lab: AccreditationProfile;
  atDate?: Date;
  hasExternalProviderResults?: boolean;
  scopeEvaluation: AccreditationSealScopeEvaluation | null;
}): AccreditationSealDecision {
  const verdict = scopeVerdictOf(params);
  const withheld = (
    withheldReason: AccreditationSealWithheldReason,
  ): AccreditationSealDecision => ({
    accredited: false,
    withheldReason,
    verdict,
    outsidePointsMarked: false,
  });
  if (params.hasExternalProviderResults === true) {
    return withheld("external_provider_results");
  }
  const labReason = labWithheldReason(params.lab, params.atDate);
  if (labReason) return withheld(labReason);
  if (verdict === "inside") {
    return {
      accredited: true,
      withheldReason: null,
      verdict,
      outsidePointsMarked: false,
    };
  }
  if (
    verdict === "partly_outside" &&
    accreditationBodyAllowsMarkedOutsideResults(
      params.lab.accreditationBodyCode,
    )
  ) {
    return {
      accredited: true,
      withheldReason: null,
      verdict,
      outsidePointsMarked: true,
    };
  }
  return withheld(scopeWithheldReason(params.scopeEvaluation, verdict));
}

export const ACCREDITATION_SEAL_WITHHELD_MESSAGES_PT: Readonly<
  Record<AccreditationSealWithheldReason, string>
> = uiTextRecord({
  external_provider_results: uiText(
    "O certificado tem resultados de provedor externo: o símbolo de acreditação não pode ser aplicado.",
  ),
  lab_accreditation_inactive: uiText(
    "Sem acreditação: o laboratório não tem acreditação ativa nas configurações.",
  ),
  lab_accreditation_incomplete: uiText(
    "Sem acreditação: o organismo ou o número da acreditação não está preenchido nas configurações do laboratório.",
  ),
  lab_accreditation_expired: uiText(
    "Sem acreditação: a data de emissão está fora da vigência da acreditação do laboratório.",
  ),
  method_not_in_scope: uiText(
    "O método estava marcado como fora do escopo da acreditação.",
  ),
  method_not_validated: uiText(
    "Fora do escopo da acreditação: a versão do método usada não tem a validação do laboratório registrada. Registre-a na página do método, no registro de validação, antes de emitir com acreditação.",
  ),
  scope_override: uiText(
    "A emissão foi confirmada fora do escopo da acreditação, com justificativa.",
  ),
  scope_out_of_scope: uiText(
    "Fora do escopo da acreditação: há ponto calibrado que nenhuma linha do escopo cobre (grandeza, faixa, tipo de instrumento ou método).",
  ),
  scope_partly_outside: uiText(
    "Parte dos pontos está fora do escopo da acreditação: um certificado com o símbolo só pode conter resultados dentro do escopo.",
  ),
  scope_u_below_cmc: uiText(
    "Fora do escopo da acreditação: a incerteza expandida reportada é menor que a CMC do escopo.",
  ),
  scope_partially_evaluated: uiText(
    "Parte dos pontos não pôde ser comparada ao escopo da acreditação (unidade incompatível com a CMC ou ponto sem incerteza).",
  ),
  scope_not_evaluated: uiText(
    "Nenhum ponto pôde ser comparado ao escopo da acreditação.",
  ),
  scope_no_scope_lines: uiText(
    "Fora do escopo da acreditação: a unidade não tem linhas de escopo cadastradas.",
  ),
  scope_not_assessed: uiText(
    "O escopo da acreditação não foi avaliado para esta calibração.",
  ),
});

export function accreditationSealWithheldMessage(
  reason: string | null | undefined,
): string | null {
  if (!reason) return null;
  const known = Object.entries(ACCREDITATION_SEAL_WITHHELD_MESSAGES_PT).find(
    ([code]) => code === reason,
  );
  return known ? known[1] : reason;
}

export function issuedScopeVerdict(params: {
  accredited: boolean;
  verdict?: unknown;
  withheldReason?: unknown;
}): ScopeVerdict {
  if (isScopeVerdict(params.verdict)) return params.verdict;
  if (params.accredited) return "inside";
  switch (params.withheldReason) {
    case "lab_accreditation_inactive":
    case "lab_accreditation_incomplete":
    case "lab_accreditation_expired":
      return "not_accredited";
    case "scope_partially_evaluated":
    case "scope_not_evaluated":
    case "scope_not_assessed":
      return "unverified";
    default:
      return "outside";
  }
}

export function resolveIssuedAccreditationSeal(params: {
  frozenSeal:
    | { accredited?: unknown; withheldReason?: unknown; verdict?: unknown }
    | null
    | undefined;
  legacy: AccreditationSealEligibilityParams;
}): {
  accredited: boolean;
  withheldReason: string | null;
  verdict: ScopeVerdict;
  source: "frozen" | "legacy";
} {
  const frozen = params.frozenSeal;
  if (frozen && typeof frozen.accredited === "boolean") {
    const withheldReason =
      frozen.accredited || typeof frozen.withheldReason !== "string"
        ? null
        : frozen.withheldReason;
    return {
      accredited: frozen.accredited,
      withheldReason,
      verdict: issuedScopeVerdict({
        accredited: frozen.accredited,
        verdict: frozen.verdict,
        withheldReason,
      }),
      source: "frozen",
    };
  }
  const legacyReason = eligibilityWithheldReason(params.legacy);
  return {
    accredited: legacyReason === null,
    withheldReason: null,
    verdict: issuedScopeVerdict({
      accredited: legacyReason === null,
      withheldReason: legacyReason,
    }),
    source: "legacy",
  };
}
