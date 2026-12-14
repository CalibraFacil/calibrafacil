import { uiText, uiTextRecord } from "./ui-text.js";
import { getLabClock, labTimeZone, startOfLabDay } from "./calendar-date.js";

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
};

export type AccreditationSealWithheldReason =
  | "external_provider_results"
  | "lab_accreditation_inactive"
  | "lab_accreditation_incomplete"
  | "lab_accreditation_expired"
  | "method_not_in_scope"
  | "scope_override"
  | "scope_out_of_scope"
  | "scope_u_below_cmc"
  | "scope_partially_evaluated"
  | "scope_not_evaluated"
  | "scope_no_scope_lines"
  | "scope_not_assessed";

export type AccreditationSealDecision =
  | { accredited: true; withheldReason: null }
  | { accredited: false; withheldReason: AccreditationSealWithheldReason };

function eligibilityWithheldReason(
  params: AccreditationSealEligibilityParams,
): AccreditationSealWithheldReason | null {
  if (params.hasExternalProviderResults === true) {
    return "external_provider_results";
  }
  switch (getAccreditationStatus(params.lab, params.atDate)) {
    case "inactive":
      return "lab_accreditation_inactive";
    case "incomplete":
      return "lab_accreditation_incomplete";
    case "expired":
      return "lab_accreditation_expired";
    case "active":
      break;
  }
  if (params.methodAccreditedScope !== true) return "method_not_in_scope";
  if (params.scopeOverrideJustification?.trim()) return "scope_override";
  return null;
}

function scopeWithheldReason(
  evaluation: AccreditationSealScopeEvaluation | null | undefined,
): AccreditationSealWithheldReason | null {
  if (!evaluation) return "scope_not_assessed";
  switch (evaluation.status) {
    case "PASS":
      return (evaluation.findings ?? []).some(
        (finding) => finding.kind === "not_evaluated",
      )
        ? "scope_partially_evaluated"
        : null;
    case "OUT_OF_SCOPE":
      return "scope_out_of_scope";
    case "U_BELOW_CMC":
      return "scope_u_below_cmc";
    case "PARTIALLY_EVALUATED":
      return "scope_partially_evaluated";
    case "NOT_EVALUATED":
      return "scope_not_evaluated";
    case "NO_SCOPE_LINES":
      return "scope_no_scope_lines";
    default:
      return "scope_not_assessed";
  }
}

export function decideAccreditationSeal(
  params: AccreditationSealEligibilityParams & {
    scopeEvaluation: AccreditationSealScopeEvaluation | null;
  },
): AccreditationSealDecision {
  const reason =
    eligibilityWithheldReason(params) ??
    scopeWithheldReason(params.scopeEvaluation);
  return reason === null
    ? { accredited: true, withheldReason: null }
    : { accredited: false, withheldReason: reason };
}

export function shouldRenderAccreditationSeal(
  params: Parameters<typeof decideAccreditationSeal>[0],
): boolean {
  return decideAccreditationSeal(params).accredited;
}

export const ACCREDITATION_SEAL_WITHHELD_MESSAGES_PT: Readonly<
  Record<AccreditationSealWithheldReason, string>
> = uiTextRecord({
  external_provider_results: uiText(
    "O certificado tem resultados de provedor externo: o símbolo de acreditação não pode ser aplicado.",
  ),
  lab_accreditation_inactive: uiText(
    "A acreditação do laboratório não está ativa nas configurações.",
  ),
  lab_accreditation_incomplete: uiText(
    "O organismo ou o número da acreditação não está preenchido nas configurações do laboratório.",
  ),
  lab_accreditation_expired: uiText(
    "A data de emissão está fora da vigência da acreditação do laboratório.",
  ),
  method_not_in_scope: uiText("O método não está no escopo acreditado."),
  scope_override: uiText(
    "A emissão foi liberada com justificativa de desvio do escopo acreditado.",
  ),
  scope_out_of_scope: uiText(
    "Há ponto calibrado fora do escopo acreditado (faixa ou grandeza sem linha de escopo).",
  ),
  scope_u_below_cmc: uiText(
    "A incerteza expandida reportada é menor que a CMC do escopo acreditado.",
  ),
  scope_partially_evaluated: uiText(
    "Parte dos pontos não pôde ser comparada ao escopo acreditado (unidade incompatível com a CMC ou ponto sem incerteza).",
  ),
  scope_not_evaluated: uiText(
    "Nenhum ponto pôde ser comparado ao escopo acreditado.",
  ),
  scope_no_scope_lines: uiText(
    "A unidade não tem linhas de escopo acreditado (CMC) cadastradas; o escopo não pôde ser verificado.",
  ),
  scope_not_assessed: uiText(
    "O escopo acreditado não foi avaliado para este job.",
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

export function resolveIssuedAccreditationSeal(params: {
  frozenSeal:
    | { accredited?: unknown; withheldReason?: unknown }
    | null
    | undefined;
  legacy: AccreditationSealEligibilityParams;
}): {
  accredited: boolean;
  withheldReason: string | null;
  source: "frozen" | "legacy";
} {
  const frozen = params.frozenSeal;
  if (frozen && typeof frozen.accredited === "boolean") {
    return {
      accredited: frozen.accredited,
      withheldReason:
        frozen.accredited || typeof frozen.withheldReason !== "string"
          ? null
          : frozen.withheldReason,
      source: "frozen",
    };
  }
  return {
    accredited: isAccreditationSealEligible(params.legacy),
    withheldReason: null,
    source: "legacy",
  };
}
