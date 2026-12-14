export function centsToDecimal(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new Error(`Not a non-negative amount in cents: ${cents}`);
  }
  const text = String(cents).padStart(3, "0");
  return `${text.slice(0, -2)}.${text.slice(-2)}`;
}

export function decimalToCents(
  value: string | null | undefined,
): number | null {
  const match = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec((value ?? "").trim());
  if (!match) return null;
  const [, whole = "0", fraction = ""] = match;
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function bpsToPercent(bps: number): string {
  return centsToDecimal(bps);
}
