import {
  formatCombinedUncertainty,
  formatEffectiveDegreesOfFreedom,
  formatExpandedUncertainty,
  formatOnReportGrid,
  reportGrid,
} from "@calibra-facil/shared/measurement-report";

/*
 * The page writes every result number with the product's own report rules
 * (packages/shared/src/measurement-report.ts), the same functions the lab
 * app's results table and the certificate use, so the page, the screenshots
 * and the PDF cannot disagree about a digit:
 *
 * - U at two significant digits, its zeros kept (0,00090);
 * - E on U's last decimal place, never a signed zero;
 * - u_c at three significant digits, so k·u_c reproduces U;
 * - ν_eff truncated (GUM G.4.1), "∞" past the product's cut-off.
 *
 * calibration-example.ts keeps the engine's values in mg; these take mg.
 */

const MINUS = "−";

function required(text: string | null, what: string): string {
  if (text === null) throw new Error(`no report value for ${what}`);
  return text;
}

/** U in mg, as the page states it: "0,22". */
export function formatUncertaintyMg(expandedMg: number): string {
  return required(formatExpandedUncertainty(expandedMg), "U");
}

/** u_c in mg, one significant digit more than U: "0,109". */
export function formatCombinedMg(combinedMg: number): string {
  return required(formatCombinedUncertainty(combinedMg), "u_c");
}

/** U in g, as the record and the certificate print it: "0,00022". */
export function formatUncertaintyGrams(expandedMg: number): string {
  return required(formatExpandedUncertainty(expandedMg / 1000), "U");
}

/** E in g on U's grid, as the certificate prints it: "-0,00010". */
export function formatCertificateError(
  errorMg: number,
  expandedMg: number,
): string {
  return required(
    formatOnReportGrid(errorMg / 1000, reportGrid(expandedMg / 1000)),
    "E",
  );
}

/**
 * E in g on U's grid, as the lab app prints it: a true minus sign, and with
 * `signed` a "+" before a positive value ("+0,00009"); zero has no sign.
 */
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

/** ν_eff truncated, as the GUM enters the t table with it: "138". */
export function truncatedDof(veff: number): string {
  return required(formatEffectiveDegreesOfFreedom(veff), "ν_eff");
}
