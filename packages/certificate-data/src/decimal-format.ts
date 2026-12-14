import { formatNumber } from "@calibra-facil/shared/format";

export function fractionDigitsOf(value: number): number {
  if (Number.isInteger(value)) return 0;
  const exponential = Math.abs(value).toExponential();
  const eIndex = exponential.indexOf("e");
  const mantissa = exponential.slice(0, eIndex);
  const exponent = Number(exponential.slice(eIndex + 1));
  const dotIndex = mantissa.indexOf(".");
  const fractionLength = dotIndex === -1 ? 0 : mantissa.length - dotIndex - 1;
  return Math.max(0, fractionLength - exponent);
}

export function formatDecimalPtBr(
  value: number,
  fractionDigits?: number,
): string {
  const decimals =
    fractionDigits ??
    (Number.isInteger(value)
      ? 0
      : Math.min(6, Math.max(1, fractionDigitsOf(value))));

  return formatNumber(value, { decimals, grouping: false });
}
