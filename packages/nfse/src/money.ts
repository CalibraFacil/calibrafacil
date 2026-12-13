/**
 * Money on the DPS and the NFS-e: decimals with two places and a point
 * (`TSDec15V2`), cents everywhere else in the product. Converted as text, so
 * no float is involved.
 */

/** `15000` → `"150.00"`. */
export function centsToDecimal(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new Error(`Not a non-negative amount in cents: ${cents}`);
  }
  const text = String(cents).padStart(3, "0");
  return `${text.slice(0, -2)}.${text.slice(-2)}`;
}

/** `"150.00"`, `"150.5"` or `"150"` → `15000`, `15050`, `15000`; null when it is not a decimal. */
export function decimalToCents(
  value: string | null | undefined,
): number | null {
  const match = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec((value ?? "").trim());
  if (!match) return null;
  const [, whole = "0", fraction = ""] = match;
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Basis points as the percentage the layout writes: `250` → `"2.50"`. */
export function bpsToPercent(bps: number): string {
  return centsToDecimal(bps);
}
