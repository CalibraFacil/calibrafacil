/**
 * exp, log, log1p and log10 computed with IEEE-754 additions, subtractions,
 * multiplications and divisions only, so every runtime returns the same double
 * for the same argument.
 *
 * ECMA-262 leaves `Math.exp`, `Math.log`, `Math.log1p` and `Math.log10`
 * implementation-approximated, and they do differ: V8 (Node, Chromium) and
 * JavaScriptCore (Bun, Safari) disagree in the last bit for about one argument
 * in ten. Up to 0.6.0 Student's t went through them, so the coverage factor of
 * the same model could differ in its last digit between the cloud API and the
 * desktop server (ν = 3 at 95 %: 3.182446305283708 against 3.1824463052837086),
 * and with it U and the calculation fingerprint. The four basic operations are
 * correctly rounded everywhere, and a double is assembled or taken apart here
 * through a DataView with a fixed byte order: nothing below depends on the
 * runtime or on the machine.
 *
 * The algorithms and constants are those of FreeBSD's msun (fdlibm 5.3). Against
 * mpmath at 200 bits, on 80 000 arguments each, the largest error is 0.82 units
 * in the last place for exp, 0.84 for log, 0.75 for log1p and 1.8 for log10.
 * They are also, bit for bit, what V8 returns for `Math.exp`, `Math.log`,
 * `Math.log1p` and `Math.log10` (3 000 000 arguments each), so no result
 * computed under Node or Chromium moved when the engine took them over:
 *
 * ====================================================
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunSoft, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 */

const WORDS = new DataView(new ArrayBuffer(8));

/** The high 32 bits of a double (sign, exponent, top of the fraction), as a signed integer. */
function highWord(x: number): number {
  WORDS.setFloat64(0, x);
  return WORDS.getInt32(0);
}

function lowWord(x: number): number {
  WORDS.setFloat64(0, x);
  return WORDS.getUint32(4);
}

/** The double with the given high word and the low word of `x`. */
function withHighWord(x: number, high: number): number {
  WORDS.setFloat64(0, x);
  WORDS.setInt32(0, high);
  return WORDS.getFloat64(0);
}

const LN2_HI = 6.93147180369123816490e-1;
const LN2_LO = 1.90821492927058770002e-10;
const INV_LN2 = 1.44269504088896338700;
const TWO_54 = 18014398509481984;
const TWO_1023 = 8.98846567431158e307;
const TWO_M1000 = 9.33263618503218878990e-302;

const EXP_OVERFLOW = 7.09782712893383973096e2;
const EXP_UNDERFLOW = -7.45133219101941108420e2;
const P1 = 1.66666666666666019037e-1;
const P2 = -2.77777777770155933842e-3;
const P3 = 6.61375632143793436117e-5;
const P4 = -1.65339022054652515390e-6;
const P5 = 4.13813679705723846039e-8;

/**
 * e^x. x = k·ln2 + r with |r| <= ln2/2; e^r from a degree-5 rational form in
 * r²; the result is scaled by 2^k on the exponent field.
 */
export function exp(x: number): number {
  // The reduction below gives e one unit in the last place high; this is the
  // correctly rounded e, which is also what V8 returns for exp(1).
  if (x === 1) return Math.E;
  let hx = highWord(x);
  const negative = hx < 0;
  hx &= 0x7fffffff;

  if (hx >= 0x40862e42) {
    if (hx >= 0x7ff00000) {
      if (((hx & 0xfffff) | lowWord(x)) !== 0) return Number.NaN;
      return negative ? 0 : x;
    }
    if (x > EXP_OVERFLOW) return Number.POSITIVE_INFINITY;
    if (x < EXP_UNDERFLOW) return 0;
  }

  let hi = 0;
  let lo = 0;
  let k = 0;
  let r = x;
  if (hx > 0x3fd62e42) {
    if (hx < 0x3ff0a2b2) {
      hi = negative ? x + LN2_HI : x - LN2_HI;
      lo = negative ? -LN2_LO : LN2_LO;
      k = negative ? -1 : 1;
    } else {
      k = Math.trunc(INV_LN2 * x + (negative ? -0.5 : 0.5));
      hi = x - k * LN2_HI;
      lo = k * LN2_LO;
    }
    r = hi - lo;
  } else if (hx < 0x3e300000) {
    return 1 + x;
  }

  const t = r * r;
  const c = r - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (k === 0) return 1 - ((r * c) / (c - 2) - r);
  const y = 1 - (lo - (r * c) / (2 - c) - hi);
  if (k >= -1021) {
    if (k === 1024) return y * 2 * TWO_1023;
    return withHighWord(y, highWord(y) + (k << 20));
  }
  return withHighWord(y, highWord(y) + ((k + 1000) << 20)) * TWO_M1000;
}

const LG1 = 6.666666666666735130e-1;
const LG2 = 3.999999999940941908e-1;
const LG3 = 2.857142874366239149e-1;
const LG4 = 2.222219843214978396e-1;
const LG5 = 1.818357216161805012e-1;
const LG6 = 1.531383769920937332e-1;
const LG7 = 1.479819860511658591e-1;

/**
 * ln x. x = 2^k·(1 + f) with √2/2 < 1 + f < √2; ln(1 + f) from s = f/(2 + f)
 * and a degree-14 polynomial in s; k·ln2 is added in two parts.
 */
export function log(x: number): number {
  let hx = highWord(x);
  const lx = lowWord(x);
  let k = 0;
  let value = x;
  if (hx < 0x00100000) {
    if (((hx & 0x7fffffff) | lx) === 0) return Number.NEGATIVE_INFINITY;
    if (hx < 0) return Number.NaN;
    k -= 54;
    value *= TWO_54;
    hx = highWord(value);
  }
  if (hx >= 0x7ff00000) return value + value;
  k += (hx >> 20) - 1023;
  hx &= 0x000fffff;
  const i = (hx + 0x95f64) & 0x100000;
  value = withHighWord(value, hx | (i ^ 0x3ff00000));
  k += i >> 20;
  const f = value - 1;
  if ((0x000fffff & (2 + hx)) < 3) {
    if (f === 0) return k === 0 ? 0 : k * LN2_HI + k * LN2_LO;
    const R = f * f * (0.5 - 0.33333333333333333 * f);
    return k === 0 ? f - R : k * LN2_HI - (R - k * LN2_LO - f);
  }
  const s = f / (2 + f);
  const z = s * s;
  const w = z * z;
  const t1 = w * (LG2 + w * (LG4 + w * LG6));
  const t2 = z * (LG1 + w * (LG3 + w * (LG5 + w * LG7)));
  const R = t2 + t1;
  if (((hx - 0x6147a) | (0x6b851 - hx)) > 0) {
    const hfsq = 0.5 * f * f;
    return k === 0 ? f - (hfsq - s * (hfsq + R)) : k * LN2_HI - (hfsq - (s * (hfsq + R) + k * LN2_LO) - f);
  }
  return k === 0 ? f - s * (f - R) : k * LN2_HI - (s * (f - R) - k * LN2_LO - f);
}

/**
 * ln(1 + x), accurate where 1 + x rounds: the rounding error of 1 + x is
 * recovered and added back as a correction term.
 */
export function log1p(x: number): number {
  const hx = highWord(x);
  const ax = hx & 0x7fffffff;
  let k = 1;
  let f = 0;
  let hu = 0;
  let c = 0;
  if (hx < 0x3fda827a) {
    if (ax >= 0x3ff00000) return x === -1 ? Number.NEGATIVE_INFINITY : Number.NaN;
    if (ax < 0x3e200000) return ax < 0x3c900000 ? x : x - x * x * 0.5;
    if (hx > 0 || hx <= (0xbfd2bec4 | 0)) {
      k = 0;
      f = x;
      hu = 1;
    }
  }
  if (hx >= 0x7ff00000) return x + x;
  if (k !== 0) {
    let u: number;
    if (hx < 0x43400000) {
      u = 1 + x;
      hu = highWord(u);
      k = (hu >> 20) - 1023;
      c = k > 0 ? 1 - (u - x) : x - (u - 1);
      c /= u;
    } else {
      u = x;
      hu = highWord(u);
      k = (hu >> 20) - 1023;
      c = 0;
    }
    hu &= 0x000fffff;
    if (hu < 0x6a09e) {
      u = withHighWord(u, hu | 0x3ff00000);
    } else {
      k += 1;
      u = withHighWord(u, hu | 0x3fe00000);
      hu = (0x00100000 - hu) >> 2;
    }
    f = u - 1;
  }
  const hfsq = 0.5 * f * f;
  if (hu === 0) {
    if (f === 0) return k === 0 ? 0 : k * LN2_HI + (c + k * LN2_LO);
    const R = hfsq * (1 - 0.66666666666666666 * f);
    return k === 0 ? f - R : k * LN2_HI - (R - (k * LN2_LO + c) - f);
  }
  const s = f / (2 + f);
  const z = s * s;
  const R = z * (LG1 + z * (LG2 + z * (LG3 + z * (LG4 + z * (LG5 + z * (LG6 + z * LG7))))));
  return k === 0 ? f - (hfsq - s * (hfsq + R)) : k * LN2_HI - (hfsq - (s * (hfsq + R) + (k * LN2_LO + c)) - f);
}

const INV_LN10 = 4.34294481903251816668e-1;
const LOG10_2_HI = 3.01029995663611771306e-1;
const LOG10_2_LO = 3.69423907715893078616e-13;

/** log₁₀ x = k·log₁₀2 + ln(x/2^k)/ln10, the first term in two parts. */
export function log10(x: number): number {
  let hx = highWord(x);
  const lx = lowWord(x);
  let k = 0;
  let value = x;
  if (hx < 0x00100000) {
    if (((hx & 0x7fffffff) | lx) === 0) return Number.NEGATIVE_INFINITY;
    if (hx < 0) return Number.NaN;
    k -= 54;
    value *= TWO_54;
    hx = highWord(value);
  }
  if (hx >= 0x7ff00000) return value + value;
  k += (hx >> 20) - 1023;
  const i = k < 0 ? 1 : 0;
  hx = (hx & 0x000fffff) | ((0x3ff - i) << 20);
  const y = k + i;
  value = withHighWord(value, hx);
  const z = y * LOG10_2_LO + INV_LN10 * log(value);
  return z + y * LOG10_2_HI;
}
