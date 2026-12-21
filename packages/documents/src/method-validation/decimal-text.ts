import { formatNumber } from "@calibra-facil/shared/format";

type Exact = { negative: boolean; coefficient: bigint; exponent: number };

const DECIMAL = /^(-)?(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;

function parse(text: string): Exact | null {
  const match = DECIMAL.exec(text.trim());
  if (!match) return null;
  const [, sign, whole = "0", fraction = "", exponent = "0"] = match;
  return {
    negative: sign === "-",
    coefficient: BigInt(`${whole}${fraction}`),
    exponent: Number(exponent) - fraction.length,
  };
}

function roundAt(value: Exact, exponent: number): Exact {
  if (value.exponent >= exponent) return value;
  const scale = 10n ** BigInt(exponent - value.exponent);
  const quotient = value.coefficient / scale;
  const remainder = value.coefficient % scale;
  const twice = remainder * 2n;
  const up = twice > scale || (twice === scale && quotient % 2n === 1n);
  return {
    negative: value.negative,
    coefficient: up ? quotient + 1n : quotient,
    exponent,
  };
}

function plain(value: Exact): string {
  let { coefficient, exponent } = value;
  while (coefficient !== 0n && coefficient % 10n === 0n && exponent < 0) {
    coefficient /= 10n;
    exponent += 1;
  }
  const digits = coefficient.toString();
  const body =
    exponent >= 0
      ? `${digits}${"0".repeat(exponent)}`
      : digits.length > -exponent
        ? `${digits.slice(0, exponent)}.${digits.slice(exponent)}`
        : `0.${"0".repeat(-exponent - digits.length)}${digits}`;
  return value.negative && coefficient !== 0n ? `-${body}` : body;
}

function localized(text: string): string {
  const separator = formatNumber(1.5, { decimals: 1, grouping: false }).charAt(
    1,
  );
  const minus = formatNumber(-1, { decimals: 0, grouping: false }).slice(0, -1);
  const unsigned = text.startsWith("-") ? text.slice(1) : text;
  const body = unsigned.replace(".", separator);
  return text.startsWith("-") ? `${minus || "-"}${body}` : body;
}

export function significantText(text: string, digits: number): string {
  if (text === "Infinity") return "∞";
  const value = parse(text);
  if (value === null) return text;
  if (value.coefficient === 0n) return localized("0");
  const length = value.coefficient.toString().length;
  const leading = value.exponent + length - 1;
  return localized(plain(roundAt(value, leading - digits + 1)));
}

export function percentText(fraction: string, decimals: number): string | null {
  const value = parse(fraction);
  if (value === null) return null;
  const shifted = { ...value, exponent: value.exponent + 2 };
  const rounded = roundAt(shifted, -decimals);
  const text = plain(rounded);
  const [whole, part = ""] = text.split(".");
  return localized(
    decimals === 0 ? (whole ?? "0") : `${whole}.${part.padEnd(decimals, "0")}`,
  );
}

export function writtenText(text: string): string {
  const value = parse(text);
  return value === null ? text : localized(plain(value));
}
