import {
  fixedDecimalText,
  isZeroDecimal,
  localizeDecimalText,
  parseDecimal,
  plainDecimalText,
  roundToSignificantDigits,
  shiftDecimal,
} from "@calibra-facil/shared/decimal";

export function significantText(text: string, digits: number): string {
  if (text === "Infinity") return "∞";
  const value = parseDecimal(text);
  if (value === null) return text;
  if (isZeroDecimal(value)) return localizeDecimalText("0");
  return localizeDecimalText(
    plainDecimalText(roundToSignificantDigits(value, digits, "half-even")),
  );
}

export function percentText(fraction: string, decimals: number): string | null {
  const value = parseDecimal(fraction);
  if (value === null) return null;
  return localizeDecimalText(
    fixedDecimalText(shiftDecimal(value, 2), decimals, "half-even"),
  );
}

export function writtenText(text: string): string {
  const value = parseDecimal(text);
  return value === null
    ? text
    : localizeDecimalText(plainDecimalText(value));
}
