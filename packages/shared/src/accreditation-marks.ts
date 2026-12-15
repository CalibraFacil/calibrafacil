import {
  ACCREDITATION_BODIES,
  type AccreditationBodyCode,
} from "./accreditation.js";
import {
  accreditationBodyRules,
  type AccreditationBodyRules,
  type RuleConfidence,
  type RuleSource,
  type VerbatimText,
} from "./accreditation-rules.js";
import { uiText } from "./ui-text.js";

export const GLOBAL_ACI_MARK_TARGET_DATE = "2027-05-01";

export type MarkPlacement = "allowed" | "forbidden" | "unknown";

export type AccreditationNumberFormat = {
  pattern: RegExp;
  example: string;
  confidence: RuleConfidence;
};

export type MarkLegendLine = VerbatimText & {
  repeat: "once" | "per_accreditation";
  exceptWhenIssuedIn?: string;
};

export type AccreditationMarkRules = {
  code: AccreditationBodyCode;
  numberFormat: AccreditationNumberFormat | null;
  legend: readonly MarkLegendLine[];
  onLabels: MarkPlacement;
  combinedMarkNeedsAuthorization: true;
  combinedMarkOnLabels: "forbidden";
  sizeHint: string | null;
  confidence: RuleConfidence;
  sources: readonly RuleSource[];
};

const MRA_P8: RuleSource = {
  document: "ILAC-P8:11/2023; Global ACI-MRA-006 v1.0",
};

function rules(
  code: AccreditationBodyCode,
  rest: Partial<Omit<AccreditationMarkRules, "code">> & {
    sources: readonly RuleSource[];
  },
): AccreditationMarkRules {
  return {
    code,
    numberFormat: null,
    legend: [],
    onLabels: "unknown",
    combinedMarkNeedsAuthorization: true,
    combinedMarkOnLabels: "forbidden",
    sizeHint: null,
    confidence: "fallback",
    ...rest,
  };
}

export const ACCREDITATION_MARK_RULES: Readonly<
  Record<AccreditationBodyCode, AccreditationMarkRules>
> = {
  cgcre: rules("cgcre", {
    numberFormat: {
      pattern: /^(CAL\s*)?\d{1,6}$/i,
      example: "CAL 0123",
      confidence: "verified",
    },
    onLabels: "allowed",
    confidence: "verified",
    sources: [{ document: "NIE-CGCRE-009 rev. 27 (jul/2024)" }],
  }),
  a2la: rules("a2la", {
    numberFormat: {
      pattern: /^\d{4}\.\d{2}$/,
      example: "1234.01",
      confidence: "secondary",
    },
    onLabels: "allowed",
    confidence: "secondary",
    sources: [{ document: "A2LA P102; A2LA symbol policy" }],
  }),
  anab: rules("anab", {
    numberFormat: {
      pattern: /^AC-\d{3,5}$/i,
      example: "AC-1736",
      confidence: "secondary",
    },
    sources: [MRA_P8],
  }),
  ias: rules("ias", { sources: [MRA_P8] }),
  nvlap: rules("nvlap", {
    numberFormat: {
      pattern: /^\d{6}-\d$/,
      example: "200123-0",
      confidence: "secondary",
    },
    sources: [{ document: "NIST Handbook 150:2020 Update 1" }],
  }),
  scc: rules("scc", {
    onLabels: "allowed",
    confidence: "secondary",
    sources: [
      { document: "SCC Policy on Accreditation Symbol Use (2025-06-30)" },
      MRA_P8,
    ],
  }),
  cala: rules("cala", {
    onLabels: "allowed",
    confidence: "secondary",
    sources: [{ document: "CALA P23" }, MRA_P8],
  }),
  ema: rules("ema", {
    legend: [
      {
        text: "Número de acreditación N° {number} Fecha de Acreditación {grantedAt}.",
        language: "es",
        repeat: "per_accreditation",
      },
    ],
    confidence: "verified",
    sources: [{ document: "ema MP-BE003" }],
  }),
  oaa: rules("oaa", { sources: [MRA_P8] }),
  ukas: rules("ukas", {
    numberFormat: {
      pattern: /^\d{3,5}$/,
      example: "0123",
      confidence: "secondary",
    },
    sizeHint: uiText(
      "A UKAS pede o número centralizado sob o símbolo, que normalmente tem pelo menos 20 mm de altura.",
    ),
    confidence: "verified",
    sources: [{ document: "UKAS GEN 6 Edition 2 (December 2022)" }],
  }),
  dakks: rules("dakks", {
    numberFormat: {
      pattern: /^D-K-\d{5}-\d{2}-\d{2}$/,
      example: "D-K-12345-01-00",
      confidence: "verified",
    },
    confidence: "secondary",
    sources: [{ document: "DAkkS R-17025-K rev. 1.0 (2025-02-10)" }],
  }),
  cofrac: rules("cofrac", {
    numberFormat: {
      pattern: /^2-\d{4}$/,
      example: "2-5904",
      confidence: "verified",
    },
    legend: [
      {
        text: "Portée disponible sur www.cofrac.fr",
        language: "fr",
        repeat: "once",
        onlyWhenIssuedIn: "fr",
      },
      {
        text: "Scope available on www.cofrac.fr",
        language: "en",
        repeat: "once",
        exceptWhenIssuedIn: "fr",
      },
    ],
    onLabels: "allowed",
    sizeHint: uiText(
      "O símbolo da Cofrac fica menor que o logotipo do laboratório e nunca é traduzido.",
    ),
    confidence: "verified",
    sources: [{ document: "Cofrac GEN REF 11 rév. 11 (2026-02-01)" }],
  }),
  enac: rules("enac", {
    numberFormat: {
      pattern: /^\d{1,3}\/LC10\.\d{3}$/,
      example: "45/LC10.025",
      confidence: "verified",
    },
    onLabels: "allowed",
    confidence: "secondary",
    sources: [{ document: "ENAC CEA-ENAC-01" }],
  }),
  accredia: rules("accredia", {
    numberFormat: {
      pattern: /^\d{5}$/,
      example: "00123",
      confidence: "verified",
    },
    onLabels: "allowed",
    confidence: "verified",
    sources: [{ document: "ACCREDIA RG-09 rev. 13 (2025-12-03)" }],
  }),
  belac: rules("belac", {
    numberFormat: {
      pattern: /^\d{3}-CAL$/i,
      example: "391-CAL",
      confidence: "verified",
    },
    confidence: "secondary",
    sources: [{ document: "BELAC 2-001; BELAC management manual" }],
  }),
  inab: rules("inab", {
    numberFormat: {
      pattern: /^\d{1,3}\s?C$/i,
      example: "186C",
      confidence: "verified",
    },
    onLabels: "allowed",
    confidence: "verified",
    sources: [{ document: "INAB R1 Issue 28 (May 2025)" }],
  }),
  ipac: rules("ipac", {
    numberFormat: {
      pattern: /^M\d{4}$/,
      example: "M0003",
      confidence: "secondary",
    },
    confidence: "secondary",
    sources: [{ document: "IPAC DRC002, OGC001" }],
  }),
  rva: rules("rva", {
    numberFormat: {
      pattern: /^[KL]\d{3}$/,
      example: "K168",
      confidence: "secondary",
    },
    confidence: "verified",
    sources: [{ document: "RvA ASR005-NL v1.0 (2025-09-15)" }],
  }),
  pca: rules("pca", {
    numberFormat: {
      pattern: /^AP \d{3}$/,
      example: "AP 082",
      confidence: "verified",
    },
    onLabels: "allowed",
    sizeHint: uiText(
      "A PCA pede o símbolo em 20 × 30 mm, com o número centralizado sob ele.",
    ),
    confidence: "verified",
    sources: [{ document: "PCA DA-02 issue 15 (2025-05-26)" }],
  }),
  aa: rules("aa", {
    numberFormat: {
      pattern: /^\d{4}$/,
      example: "0612",
      confidence: "secondary",
    },
    onLabels: "forbidden",
    sizeHint: uiText(
      "Na Akkreditierung Austria, o selo de reconhecimento mútuo tem o mesmo tamanho do símbolo do organismo (±10 %).",
    ),
    confidence: "verified",
    sources: [
      { document: "Akkreditierung Austria Leitfaden L04 (2022-01-19)" },
    ],
  }),
  other: rules("other", { sources: [MRA_P8] }),
};

export function accreditationMarkRules(
  bodyCode: string | null | undefined,
): AccreditationMarkRules {
  const code = bodyCode === undefined ? "cgcre" : bodyCode;
  const known = Object.entries(ACCREDITATION_MARK_RULES).find(
    ([key]) => key === code,
  );
  return known?.[1] ?? ACCREDITATION_MARK_RULES.other;
}

export type AccreditationBodyRegistryEntry = {
  code: AccreditationBodyCode;
  name: string;
  fullName: string;
  country: string | null;
  marks: AccreditationMarkRules;
  statements: AccreditationBodyRules;
};

export function accreditationBodyRegistry(): readonly AccreditationBodyRegistryEntry[] {
  return [
    ...ACCREDITATION_BODIES.map((body) => ({
      code: body.code,
      name: body.name,
      fullName: body.fullName,
      country: body.country,
      marks: accreditationMarkRules(body.code),
      statements: accreditationBodyRules(body.code),
    })),
    {
      code: "other",
      name: "",
      fullName: "",
      country: null,
      marks: ACCREDITATION_MARK_RULES.other,
      statements: accreditationBodyRules("other"),
    },
  ];
}

export function accreditationBodiesForCountry(
  country: string | null | undefined,
): readonly AccreditationBodyRegistryEntry[] {
  const all = accreditationBodyRegistry();
  const named = all.filter((entry) => entry.code !== "other");
  const own = named.filter((entry) => entry.country === country);
  const rest = named.filter((entry) => entry.country !== country);
  return [...own, ...rest, ...all.filter((entry) => entry.code === "other")];
}

export function accreditationNumberFitsBody(
  bodyCode: string | null | undefined,
  number: string,
): boolean {
  const format = accreditationMarkRules(bodyCode).numberFormat;
  const trimmed = number.trim();
  if (!format || !trimmed) return true;
  return format.pattern.test(trimmed);
}

export function bodyAllowsMarkOnLabels(
  bodyCode: string | null | undefined,
): boolean {
  return accreditationMarkRules(bodyCode).onLabels !== "forbidden";
}

function issuedIn(language: string): string {
  return language.split("-")[0] ?? language;
}

export function markLegendLinesFor(
  bodyCode: string | null | undefined,
  certificateLanguage: string,
): readonly MarkLegendLine[] {
  const language = issuedIn(certificateLanguage);
  return accreditationMarkRules(bodyCode).legend.filter(
    (line) =>
      (!line.onlyWhenIssuedIn || line.onlyWhenIssuedIn === language) &&
      (!line.exceptWhenIssuedIn || line.exceptWhenIssuedIn !== language),
  );
}

export function fillMarkLegend(
  template: string,
  values: { number: string; grantedAt: string | null },
): string {
  return template
    .replaceAll("{number}", values.number)
    .replaceAll("{grantedAt}", values.grantedAt ?? "")
    .replace(/\s+\./g, ".")
    .replace(/\s{2,}/g, " ")
    .trim();
}
