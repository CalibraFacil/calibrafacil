import { formatCalibrationValue } from "@calibra-facil/shared";
import { formatExpandedUncertainty as formatUncertaintyDigits } from "@calibra-facil/shared/measurement-report";
import { parseNumericValue } from "@calibra-facil/shared/units";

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

function numericValues(value: unknown): number[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => numericValues(item));
  }
  const parsed = parseNumericValue(value);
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
    const values = numericValues(results?.[key]);
    if (values.length === 0) continue;
    const max = Math.max(...values.map((value) => Math.abs(value)));
    const unit = unitByOutputKey.get(key);
    const text = formatUncertaintyDigits(max) ?? formatCalibrationValue(max);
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

  const margins = numericValues(results?.[MARGIN_OUTPUT_KEY]);
  const pointsTotal = margins.length;
  const pointsWithin = margins.filter((margin) => margin >= 0).length;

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
