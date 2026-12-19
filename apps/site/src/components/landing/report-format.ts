import {
  formatCombinedUncertainty,
  formatEffectiveDegreesOfFreedom,
  formatExpandedUncertainty,
  formatNominalPoint,
  formatOnReportGrid,
  reportGrid,
  shiftDecimal,
  toExactDecimal,
  truncateToInteger,
  type ExactDecimal,
} from "@calibra-facil/shared/decimal";

const INFINITE_DEGREES_OF_FREEDOM = 1_000_000n;

type Figure = number | string;

function grams(milligrams: Figure): ExactDecimal | null {
  const exact = toExactDecimal(milligrams);
  return exact === null ? null : shiftDecimal(exact, -3);
}

const MINUS = "−";

function required(text: string | null, what: string): string {
  if (text === null) throw new Error(`no report value for ${what}`);
  return text;
}

export function formatUncertaintyMg(expandedMg: Figure): string {
  return required(formatExpandedUncertainty(expandedMg), "U");
}

export function formatCombinedMg(combinedMg: Figure): string {
  return required(formatCombinedUncertainty(combinedMg), "u_c");
}

export function formatUncertaintyGrams(expandedMg: Figure): string {
  return required(formatExpandedUncertainty(grams(expandedMg)), "U");
}

export function formatCertificateError(
  errorMg: Figure,
  expandedMg: Figure,
): string {
  return required(
    formatOnReportGrid(grams(errorMg), reportGrid(grams(expandedMg))),
    "E",
  );
}

export function formatGrams(
  errorMg: Figure,
  expandedMg: Figure,
  signed = false,
): string {
  const text = formatCertificateError(errorMg, expandedMg);
  if (text.startsWith("-")) return MINUS + text.slice(1);
  const zero = /^0(?:[.,]0*)?$/.test(text);
  return signed && !zero ? `+${text}` : text;
}

export function truncatedDof(veff: Figure): string {
  const exact = toExactDecimal(veff);
  if (exact === null || exact.negative || exact.coefficient === 0n) {
    throw new Error("no report value for ν_eff");
  }
  const whole = truncateToInteger(exact);
  return whole >= INFINITE_DEGREES_OF_FREEDOM ? "∞" : whole.toString();
}

export function formatPointGrams(referenceGrams: Figure, resolution: Figure) {
  return required(
    formatNominalPoint(referenceGrams, { resolution }),
    "the point",
  );
}

export function reportedDof(veff: Figure): string {
  return required(formatEffectiveDegreesOfFreedom(veff), "ν_eff");
}
