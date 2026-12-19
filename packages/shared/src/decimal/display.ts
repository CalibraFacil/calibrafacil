import { decimalSeparator } from "../format";
import {
  leadingDigitExponent,
  normalizedDecimal,
  plainDecimalText,
  roundToFractionDigits,
  toExactDecimal,
  type ExactDecimal,
  type RoundingRule,
} from "./exact";

export const DISPLAY_ROUNDING: RoundingRule = "half-even";

export type DecimalDisplayOptions = {
  maxFractionDigits?: number;
  significantDigits?: number;
  maxAdaptiveFractionDigits?: number;
  decimalSeparator?: "." | ",";
  wrapArrays?: boolean;
};

function separatorOf(options: DecimalDisplayOptions): "." | "," {
  return options.decimalSeparator ?? (decimalSeparator() === "." ? "." : ",");
}

function formatExact(
  value: ExactDecimal,
  options: DecimalDisplayOptions,
): string {
  if (value.coefficient === 0n) return "0";
  const maxFractionDigits = options.maxFractionDigits ?? 6;
  const significantDigits = options.significantDigits ?? 6;
  const maxAdaptiveFractionDigits = options.maxAdaptiveFractionDigits ?? 12;
  const leading = leadingDigitExponent(value);
  const fractionDigits =
    leading < -maxFractionDigits
      ? Math.min(maxAdaptiveFractionDigits, -leading + significantDigits - 1)
      : maxFractionDigits;
  const text = plainDecimalText(
    normalizedDecimal(
      roundToFractionDigits(value, fractionDigits, DISPLAY_ROUNDING),
    ),
  );
  return separatorOf(options) === "," ? text.replace(".", ",") : text;
}

export function formatDecimalValue(
  value: unknown,
  options: DecimalDisplayOptions = {},
): string {
  if (value === null || value === undefined || value === "") return "-";
  if (Array.isArray(value)) {
    const formatted = value
      .map((item) => formatDecimalValue(item, options))
      .join(separatorOf(options) === "," ? "; " : ", ");
    return options.wrapArrays ? `[${formatted}]` : formatted;
  }
  const exact = toExactDecimal(value);
  return exact === null ? String(value) : formatExact(exact, options);
}
