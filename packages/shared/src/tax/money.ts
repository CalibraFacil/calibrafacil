export const RATE_DECIMALS = 4;
export const EXCHANGE_RATE_DECIMALS = 10;

const RATE_SCALE = 10n ** BigInt(RATE_DECIMALS);
const PERCENT_RATE_DIVISOR = 100n * RATE_SCALE;

export const TAX_MATH_ERROR_CODES = [
  "tax_rate_invalid",
  "tax_math_divisor",
  "tax_amount_overflow",
  "tax_amount_not_cents",
  "tax_amount_negative",
  "tax_allocation_empty",
  "exchange_rate_invalid",
  "tax_type_invalid",
  "tax_category_invalid",
  "tax_rate_category_mismatch",
  "tax_type_not_allowed",
  "tax_type_duplicated",
  "tax_combination_invalid",
] as const;

export type TaxMathErrorCode = (typeof TAX_MATH_ERROR_CODES)[number];

export class TaxMathError extends Error {
  readonly code: TaxMathErrorCode;
  constructor(code: TaxMathErrorCode, message: string) {
    super(message);
    this.name = "TaxMathError";
    this.code = code;
  }
}

export type ScaledDecimal = { units: bigint; decimals: number };

export function trimTrailingZeros(digits: string): string {
  let end = digits.length;
  while (end > 0 && digits.charCodeAt(end - 1) === 48) end -= 1;
  return digits.slice(0, end);
}

export function parseDecimal(
  raw: string,
  maxDecimals: number,
): ScaledDecimal | null {
  const text = raw.trim().replace(",", ".");
  const match = /^(\d{1,12})(?:\.(\d+))?$/.exec(text);
  if (!match) return null;
  const whole = match[1] ?? "0";
  const fraction = trimTrailingZeros(match[2] ?? "");
  if (fraction.length > maxDecimals) return null;
  const padded = fraction.padEnd(maxDecimals, "0");
  return {
    units: BigInt(whole) * 10n ** BigInt(maxDecimals) + BigInt(padded || "0"),
    decimals: maxDecimals,
  };
}

export function formatScaledDecimal(value: ScaledDecimal): string {
  const scale = 10n ** BigInt(value.decimals);
  const whole = value.units / scale;
  const fraction = trimTrailingZeros(
    (value.units % scale).toString().padStart(value.decimals, "0"),
  );
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export function parseRatePercent(raw: string): bigint {
  const parsed = parseDecimal(raw, RATE_DECIMALS);
  if (!parsed) {
    throw new TaxMathError(
      "tax_rate_invalid",
      `Tax rate "${raw}" is not a decimal with at most ${RATE_DECIMALS} places`,
    );
  }
  if (parsed.units > 100n * RATE_SCALE) {
    throw new TaxMathError(
      "tax_rate_invalid",
      `Tax rate "${raw}" is above 100%`,
    );
  }
  return parsed.units;
}

export function isValidRatePercent(raw: string): boolean {
  try {
    parseRatePercent(raw);
    return true;
  } catch {
    return false;
  }
}

export function normalizeRatePercent(raw: string): string {
  return formatScaledDecimal({
    units: parseRatePercent(raw),
    decimals: RATE_DECIMALS,
  });
}

export function divideRoundHalfUp(numerator: bigint, divisor: bigint): bigint {
  if (divisor <= 0n) {
    throw new TaxMathError("tax_math_divisor", "Divisor must be positive");
  }
  const negative = numerator < 0n;
  const magnitude = negative ? -numerator : numerator;
  const quotient = magnitude / divisor;
  const remainder = magnitude % divisor;
  const rounded = remainder * 2n >= divisor ? quotient + 1n : quotient;
  return negative ? -rounded : rounded;
}

function requireSafeCents(value: bigint, label: string): number {
  if (
    value > BigInt(Number.MAX_SAFE_INTEGER) ||
    value < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    throw new TaxMathError("tax_amount_overflow", `${label} is too large`);
  }
  return Number(value);
}

export function requireCents(value: number, label: string): bigint {
  if (!Number.isSafeInteger(value)) {
    throw new TaxMathError(
      "tax_amount_not_cents",
      `${label} must be a whole number of cents`,
    );
  }
  return BigInt(value);
}

export function taxOnBase(baseCents: number, ratePercent: string): number {
  const base = requireCents(baseCents, "Tax base");
  const rate = parseRatePercent(ratePercent);
  return requireSafeCents(
    divideRoundHalfUp(base * rate, PERCENT_RATE_DIVISOR),
    "Tax amount",
  );
}

export function convertCents(cents: number, exchangeRate: string): number {
  const amount = requireCents(cents, "Amount");
  const rate = parseDecimal(exchangeRate, EXCHANGE_RATE_DECIMALS);
  if (!rate || rate.units === 0n) {
    throw new TaxMathError(
      "exchange_rate_invalid",
      `Exchange rate "${exchangeRate}" must be a positive decimal with at most ${EXCHANGE_RATE_DECIMALS} places`,
    );
  }
  return requireSafeCents(
    divideRoundHalfUp(
      amount * rate.units,
      10n ** BigInt(EXCHANGE_RATE_DECIMALS),
    ),
    "Converted amount",
  );
}

export function isValidExchangeRate(raw: string): boolean {
  const rate = parseDecimal(raw, EXCHANGE_RATE_DECIMALS);
  return rate !== null && rate.units > 0n;
}

export function normalizeExchangeRate(raw: string): string {
  const rate = parseDecimal(raw, EXCHANGE_RATE_DECIMALS);
  if (!rate || rate.units === 0n) {
    throw new TaxMathError(
      "exchange_rate_invalid",
      `Exchange rate "${raw}" must be a positive decimal`,
    );
  }
  return formatScaledDecimal(rate);
}

export function allocateProportionally(
  totalCents: number,
  weights: readonly number[],
): number[] {
  const total = requireCents(totalCents, "Amount to allocate");
  const scaled = weights.map((weight, index) => {
    const value = requireCents(weight, `Weight ${index + 1}`);
    if (value < 0n) {
      throw new TaxMathError(
        "tax_amount_negative",
        "Allocation weights cannot be negative",
      );
    }
    return value;
  });
  const weightSum = scaled.reduce((sum, value) => sum + value, 0n);
  if (weights.length === 0) {
    if (total !== 0n) {
      throw new TaxMathError(
        "tax_allocation_empty",
        "Cannot allocate an amount over no lines",
      );
    }
    return [];
  }
  if (weightSum === 0n) {
    const shares = scaled.map(() => 0n);
    shares[0] = total;
    return shares.map((share) => requireSafeCents(share, "Allocated share"));
  }
  const negative = total < 0n;
  const magnitude = negative ? -total : total;
  const floors = scaled.map((weight) => (magnitude * weight) / weightSum);
  const remainders = scaled.map((weight) => (magnitude * weight) % weightSum);
  let leftover = magnitude - floors.reduce((sum, value) => sum + value, 0n);
  const order = remainders
    .map((remainder, index) => ({ remainder, index }))
    .sort((a, b) =>
      a.remainder === b.remainder
        ? a.index - b.index
        : a.remainder > b.remainder
          ? -1
          : 1,
    );
  const shares = [...floors];
  for (const { index } of order) {
    if (leftover === 0n) break;
    shares[index] = (shares[index] ?? 0n) + 1n;
    leftover -= 1n;
  }
  return shares.map((share) =>
    requireSafeCents(negative ? -share : share, "Allocated share"),
  );
}
