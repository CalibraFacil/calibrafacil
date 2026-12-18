import {
  absoluteDecimal,
  compareDecimals,
  formatExpandedUncertainty as formatReportedUncertainty,
  readReportValue,
  type ExactDecimal,
} from "@calibra-facil/shared/decimal";

type CertificateConformity = "CONFORMING" | "NON_CONFORMING" | "UNKNOWN";

export type PortalCertificateVerdict = {
  conformity: CertificateConformity;
  pointsTotal: number;
  pointsWithin: number;
  expandedUncertainty: string | null;
};

type FormulaLike = {
  outputKey?: string | null;
  unit?: string | null;
};

function decimalValues(value: unknown): ExactDecimal[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => decimalValues(item));
  }
  const parsed = readReportValue(value);
  return parsed === null ? [] : [parsed];
}

const UNCERTAINTY_OUTPUT_KEYS = [
  "incerteza_expandida_apos",
  "incerteza_expandida_antes",
] as const;

const MARGIN_OUTPUT_KEY = "margem_conformidade_apos";

function formatExpandedUncertainty(
  results: Record<string, unknown> | null,
  formulas: FormulaLike[],
): string | null {
  const unitByOutputKey = new Map(
    formulas
      .filter((formula) => typeof formula.outputKey === "string")
      .map((formula) => [formula.outputKey, formula.unit ?? null] as const),
  );

  for (const key of UNCERTAINTY_OUTPUT_KEYS) {
    const magnitudes = decimalValues(results?.[key]).map(absoluteDecimal);
    const [first, ...rest] = magnitudes;
    if (first === undefined) continue;
    const max = rest.reduce(
      (largest, value) =>
        compareDecimals(value, largest) > 0 ? value : largest,
      first,
    );
    const text = formatReportedUncertainty(max);
    if (text === null) continue;
    const unit = unitByOutputKey.get(key);
    return `±${text}${unit ? ` ${unit}` : ""}`;
  }

  return null;
}

export function buildPortalCertificateVerdict(input: {
  results: Record<string, unknown> | null | undefined;
  formulas: FormulaLike[] | null | undefined;
}): PortalCertificateVerdict {
  const results = input.results ?? null;
  const formulas = input.formulas ?? [];

  const margins = decimalValues(results?.[MARGIN_OUTPUT_KEY]);
  const pointsTotal = margins.length;
  const pointsWithin = margins.filter((margin) => !margin.negative).length;

  const conformity: CertificateConformity =
    pointsTotal === 0
      ? "UNKNOWN"
      : pointsWithin === pointsTotal
        ? "CONFORMING"
        : "NON_CONFORMING";

  return {
    conformity,
    pointsTotal,
    pointsWithin,
    expandedUncertainty: formatExpandedUncertainty(results, formulas),
  };
}
