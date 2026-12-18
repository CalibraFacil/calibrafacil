import {
  digitCountOf,
  exactDecimal,
  normalizedDecimal,
  parseDecimal,
  type ExactDecimal,
  type RoundingRule,
} from "./exact";

export type ExactRational = {
  readonly numerator: bigint;
  readonly denominator: bigint;
};

export type RationalRounding = {
  readonly significantDigits: number;
  readonly rule: RoundingRule;
};

export const ENGINE_WORKING_PRECISION: RationalRounding = {
  significantDigits: 34,
  rule: "half-even",
};

function gcd(left: bigint, right: bigint): bigint {
  let a = left < 0n ? -left : left;
  let b = right < 0n ? -right : right;
  while (b !== 0n) {
    const rest = a % b;
    a = b;
    b = rest;
  }
  return a;
}

function pow10(exponent: number): bigint {
  return 10n ** BigInt(exponent);
}

export function exactRational(
  numerator: bigint,
  denominator: bigint,
): ExactRational {
  if (denominator === 0n)
    throw new RangeError("a rational has no zero denominator");
  const sign = denominator < 0n ? -1n : 1n;
  const common = gcd(numerator, denominator) || 1n;
  return {
    numerator: (sign * numerator) / common,
    denominator: (sign * denominator) / common,
  };
}

export function rationalOfDecimal(value: ExactDecimal): ExactRational {
  const signed = value.negative ? -value.coefficient : value.coefficient;
  return value.exponent >= 0
    ? exactRational(signed * pow10(value.exponent), 1n)
    : exactRational(signed, pow10(-value.exponent));
}

export function parseRational(text: string): ExactRational | null {
  const [numeratorText = "", denominatorText, ...rest] = text.split("/");
  if (rest.length > 0) return null;
  const numerator = parseDecimal(numeratorText);
  if (numerator === null) return null;
  if (denominatorText === undefined) return rationalOfDecimal(numerator);
  const denominator = parseDecimal(denominatorText);
  if (denominator === null || denominator.coefficient === 0n) return null;
  return divideRationals(
    rationalOfDecimal(numerator),
    rationalOfDecimal(denominator),
  );
}

export function addRationals(
  left: ExactRational,
  right: ExactRational,
): ExactRational {
  return exactRational(
    left.numerator * right.denominator + right.numerator * left.denominator,
    left.denominator * right.denominator,
  );
}

export function negateRational(value: ExactRational): ExactRational {
  return { numerator: -value.numerator, denominator: value.denominator };
}

export function multiplyRationals(
  left: ExactRational,
  right: ExactRational,
): ExactRational {
  return exactRational(
    left.numerator * right.numerator,
    left.denominator * right.denominator,
  );
}

export function divideRationals(
  dividend: ExactRational,
  divisor: ExactRational,
): ExactRational {
  return exactRational(
    dividend.numerator * divisor.denominator,
    dividend.denominator * divisor.numerator,
  );
}

function terminatingScale(denominator: bigint): number | null {
  let rest = denominator;
  let twos = 0;
  let fives = 0;
  while (rest % 2n === 0n) {
    rest /= 2n;
    twos += 1;
  }
  while (rest % 5n === 0n) {
    rest /= 5n;
    fives += 1;
  }
  return rest === 1n ? Math.max(twos, fives) : null;
}

export function isTerminatingRational(value: ExactRational): boolean {
  return terminatingScale(value.denominator) !== null;
}

function roundedQuotient(
  dividend: bigint,
  divisor: bigint,
  rule: RoundingRule,
): bigint {
  const quotient = dividend / divisor;
  const remainder = dividend % divisor;
  if (remainder === 0n || rule === "toward-zero") return quotient;
  if (rule === "away-from-zero") return quotient + 1n;
  const twice = remainder * 2n;
  if (twice > divisor) return quotient + 1n;
  if (twice < divisor) return quotient;
  return rule === "half-away-from-zero" || quotient % 2n === 1n
    ? quotient + 1n
    : quotient;
}

export function decimalOfRational(
  value: ExactRational,
  rounding: RationalRounding,
): ExactDecimal {
  const negative = value.numerator < 0n;
  const magnitude = negative ? -value.numerator : value.numerator;
  if (magnitude === 0n) return exactDecimal(false, 0n, 0);
  const scale = terminatingScale(value.denominator);
  if (scale !== null) {
    return normalizedDecimal(
      exactDecimal(
        negative,
        (magnitude * pow10(scale)) / value.denominator,
        -scale,
      ),
    );
  }
  let leading = digitCountOf(magnitude) - digitCountOf(value.denominator);
  const atLeading =
    leading >= 0
      ? magnitude >= value.denominator * pow10(leading)
      : magnitude * pow10(-leading) >= value.denominator;
  if (!atLeading) leading -= 1;
  const exponent = leading - (rounding.significantDigits - 1);
  const dividend = exponent < 0 ? magnitude * pow10(-exponent) : magnitude;
  const divisor =
    exponent > 0 ? value.denominator * pow10(exponent) : value.denominator;
  return normalizedDecimal(
    exactDecimal(
      negative,
      roundedQuotient(dividend, divisor, rounding.rule),
      exponent,
    ),
  );
}
