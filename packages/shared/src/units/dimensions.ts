import { type QuantityKind, unitKind } from "./registry";

export interface Rational {
  readonly n: number;
  readonly d: number;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0 ? 1 : x;
}

export function rational(n: number, d = 1): Rational {
  if (!Number.isInteger(n) || !Number.isInteger(d)) {
    throw new RangeError(`rational() needs integers, got ${n}/${d}`);
  }
  if (d === 0) {
    throw new RangeError("rational() denominator cannot be zero");
  }
  if (n === 0) {
    return { n: 0, d: 1 };
  }
  let num = n;
  let den = d;
  if (den < 0) {
    num = -num;
    den = -den;
  }
  const g = gcd(num, den);
  return { n: num / g, d: den / g };
}

const RAT_ZERO: Rational = { n: 0, d: 1 };
const RAT_ONE: Rational = { n: 1, d: 1 };

export function ratAdd(a: Rational, b: Rational): Rational {
  return rational(a.n * b.d + b.n * a.d, a.d * b.d);
}

export function ratSub(a: Rational, b: Rational): Rational {
  return rational(a.n * b.d - b.n * a.d, a.d * b.d);
}

export function ratMul(a: Rational, b: Rational): Rational {
  return rational(a.n * b.n, a.d * b.d);
}

function ratEq(a: Rational, b: Rational): boolean {
  return a.n === b.n && a.d === b.d;
}

export function ratIsZero(a: Rational): boolean {
  return a.n === 0;
}

const BASE_DIMENSIONS = ["M", "L", "T", "I", "Θ", "N", "J"] as const;

export type BaseDimension = (typeof BASE_DIMENSIONS)[number];

export type Dimension = Readonly<Record<BaseDimension, Rational>>;

export const DIMENSIONLESS: Dimension = {
  M: RAT_ZERO,
  L: RAT_ZERO,
  T: RAT_ZERO,
  I: RAT_ZERO,
  Θ: RAT_ZERO,
  N: RAT_ZERO,
  J: RAT_ZERO,
};

export function dimension(
  exponents: Partial<Record<BaseDimension, Rational>>,
): Dimension {
  return { ...DIMENSIONLESS, ...exponents };
}

function combine(
  a: Dimension,
  b: Dimension,
  op: (x: Rational, y: Rational) => Rational,
): Dimension {
  const out: Partial<Record<BaseDimension, Rational>> = {};
  for (const base of BASE_DIMENSIONS) {
    out[base] = op(a[base], b[base]);
  }
  return dimension(out);
}

export function multiplyDimensions(a: Dimension, b: Dimension): Dimension {
  return combine(a, b, ratAdd);
}

export function divideDimensions(a: Dimension, b: Dimension): Dimension {
  return combine(a, b, ratSub);
}

export function powerDimension(a: Dimension, exp: Rational): Dimension {
  const out: Partial<Record<BaseDimension, Rational>> = {};
  for (const base of BASE_DIMENSIONS) {
    out[base] = ratMul(a[base], exp);
  }
  return dimension(out);
}

export function dimensionsEqual(a: Dimension, b: Dimension): boolean {
  for (const base of BASE_DIMENSIONS) {
    if (!ratEq(a[base], b[base])) return false;
  }
  return true;
}

export function isDimensionless(a: Dimension): boolean {
  return dimensionsEqual(a, DIMENSIONLESS);
}

function superscriptExponent(e: Rational): string {
  if (e.d === 1) {
    return e.n === 1 ? "" : `^${e.n}`;
  }
  return `^(${e.n}/${e.d})`;
}

export function formatDimension(a: Dimension): string {
  const parts: string[] = [];
  for (const base of BASE_DIMENSIONS) {
    const e = a[base];
    if (e.n === 0) continue;
    parts.push(`${base}${superscriptExponent(e)}`);
  }
  return parts.length > 0 ? parts.join("·") : "1";
}

export const KIND_DIMENSIONS = {
  mass: dimension({ M: RAT_ONE }),
  length: dimension({ L: RAT_ONE }),
  time: dimension({ T: RAT_ONE }),
  temperature: dimension({ Θ: RAT_ONE }),
  current: dimension({ I: RAT_ONE }),
  force: dimension({ M: RAT_ONE, L: RAT_ONE, T: rational(-2) }),
  pressure: dimension({ M: RAT_ONE, L: rational(-1), T: rational(-2) }),
  voltage: dimension({
    M: RAT_ONE,
    L: rational(2),
    T: rational(-3),
    I: rational(-1),
  }),
  resistance: dimension({
    M: RAT_ONE,
    L: rational(2),
    T: rational(-3),
    I: rational(-2),
  }),
  frequency: dimension({ T: rational(-1) }),
  torque: dimension({ M: RAT_ONE, L: rational(2), T: rational(-2) }),
  volume: dimension({ L: rational(3) }),
  humidity: DIMENSIONLESS,
} as const satisfies Record<QuantityKind, Dimension>;

export function dimensionForRegistryUnit(unit: unknown): Dimension | null {
  const kind = unitKind(unit);
  return kind ? KIND_DIMENSIONS[kind] : null;
}
