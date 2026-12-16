import {
  INFINITE_DEGREES_OF_FREEDOM,
  formatCombinedUncertainty,
  formatEffectiveDegreesOfFreedom,
  formatExpandedUncertainty,
  formatNominalPoint,
  formatOnReportGrid,
  reportGrid,
} from "@calibra-facil/shared/measurement-report";

const MINUS = "−";

function required(text: string | null, what: string): string {
  if (text === null) throw new Error(`no report value for ${what}`);
  return text;
}

export function formatUncertaintyMg(expandedMg: number): string {
  return required(formatExpandedUncertainty(expandedMg), "U");
}

export function formatCombinedMg(combinedMg: number): string {
  return required(formatCombinedUncertainty(combinedMg), "u_c");
}

export function formatUncertaintyGrams(expandedMg: number): string {
  return required(formatExpandedUncertainty(expandedMg / 1000), "U");
}

export function formatCertificateError(
  errorMg: number,
  expandedMg: number,
): string {
  return required(
    formatOnReportGrid(errorMg / 1000, reportGrid(expandedMg / 1000)),
    "E",
  );
}

export function formatGrams(
  errorMg: number,
  expandedMg: number,
  signed = false,
): string {
  const text = formatCertificateError(errorMg, expandedMg);
  if (text.startsWith("-")) return MINUS + text.slice(1);
  const zero = /^0(?:[.,]0*)?$/.test(text);
  return signed && !zero ? `+${text}` : text;
}

export function truncatedDof(veff: number): string {
  if (!(veff > 0)) throw new Error("no report value for ν_eff");
  return veff >= INFINITE_DEGREES_OF_FREEDOM ? "∞" : String(Math.trunc(veff));
}

export function formatPointGrams(referenceGrams: number, resolution: number) {
  return required(
    formatNominalPoint(referenceGrams, { resolution }),
    "the point",
  );
}

export function reportedDof(veff: number): string {
  return required(formatEffectiveDegreesOfFreedom(veff), "ν_eff");
}
