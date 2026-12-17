//! Port of `src/numeric/elementary.ts`: exp, log, log1p and log10 computed
//! with IEEE-754 additions, subtractions, multiplications and divisions only,
//! so every runtime returns the same double for the same argument. Line for
//! line: the expressions, their order and their constants are the
//! reference's (rule 2).
//!
//! The reference reads a double's words through a big-endian `DataView`: the
//! high word as a signed 32-bit integer (`getInt32(0)`), the low as unsigned
//! (`getUint32(4)`), and writes the high word back with `setInt32`, which
//! takes it modulo 2^32. Its integer operators are JavaScript's: `&`, `|`,
//! `^`, `>>` on signed 32-bit integers, `<<` dropping the bits shifted out.
//! The port keeps the words as `i32`/`u32` and uses the wrapping forms where
//! JavaScript wraps.
//!
//! The functions the reference takes from the runtime's `Math` (`sin`, `cos`,
//! `tan`, `asin`, `acos`, `atan` and `**` with a non-integer exponent) are
//! below as thin wrappers over the `libm` crate, pinned exactly: the reference
//! itself differs between runtimes in their last bit, so there is no double to
//! match; what matters here is that this engine gives the same one on every
//! target.
//!
//! The algorithms and constants are those of FreeBSD's msun (fdlibm 5.3):
//!
//! ====================================================
//! Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//!
//! Developed at SunSoft, a Sun Microsystems, Inc. business.
//! Permission to use, copy, modify, and distribute this
//! software is freely granted, provided that this notice
//! is preserved.
//! ====================================================

#![allow(
    clippy::excessive_precision,
    clippy::approx_constant,
    reason = "the constants are written digit for digit as in the reference and fdlibm, so the two can be compared"
)]

use crate::js;

/// The high 32 bits of a double (sign, exponent, top of the fraction), as a signed integer.
fn high_word(x: f64) -> i32 {
    // The top half of the bit pattern, reinterpreted as two's complement.
    let high = (x.to_bits() >> 32).to_be_bytes();
    let [_, _, _, _, b0, b1, b2, b3] = high;
    i32::from_be_bytes([b0, b1, b2, b3])
}

/// The low 32 bits of a double, as an unsigned integer.
fn low_word(x: f64) -> u32 {
    let [_, _, _, _, b0, b1, b2, b3] = x.to_bits().to_be_bytes();
    u32::from_be_bytes([b0, b1, b2, b3])
}

/// The double with the given high word and the low word of `x`.
fn with_high_word(x: f64, high: i32) -> f64 {
    let [h0, h1, h2, h3] = high.to_be_bytes();
    let [_, _, _, _, l0, l1, l2, l3] = x.to_bits().to_be_bytes();
    f64::from_bits(u64::from_be_bytes([h0, h1, h2, h3, l0, l1, l2, l3]))
}

/// `a + b` on two int32 values, then `setInt32`'s ToInt32.
fn add_int32(a: i32, b: i32) -> i32 {
    a.wrapping_add(b)
}

/// `a << n` for a small `n`: JavaScript drops the bits shifted out of 32.
fn shl_int32(a: i32, n: u32) -> i32 {
    a.wrapping_shl(n)
}

/// `k * c` where `k` is an int32 held in a JavaScript number.
fn times(k: i32, c: f64) -> f64 {
    f64::from(k) * c
}

const LN2_HI: f64 = 6.93147180369123816490e-1;
const LN2_LO: f64 = 1.90821492927058770002e-10;
const INV_LN2: f64 = 1.44269504088896338700;
const TWO_54: f64 = 18014398509481984.0;
const TWO_1023: f64 = 8.98846567431158e307;
const TWO_M1000: f64 = 9.33263618503218878990e-302;

const EXP_OVERFLOW: f64 = 7.09782712893383973096e2;
const EXP_UNDERFLOW: f64 = -7.45133219101941108420e2;
const P1: f64 = 1.66666666666666019037e-1;
const P2: f64 = -2.77777777770155933842e-3;
const P3: f64 = 6.61375632143793436117e-5;
const P4: f64 = -1.65339022054652515390e-6;
const P5: f64 = 4.13813679705723846039e-8;

/// `Math.E`.
const E: f64 = 2.718281828459045;

/// e^x. x = k·ln2 + r with |r| <= ln2/2; e^r from a degree-5 rational form in
/// r²; the result is scaled by 2^k on the exponent field.
#[must_use]
pub fn exp(x: f64) -> f64 {
    // The reduction below gives e one unit in the last place high; this is the
    // correctly rounded e, which is also what V8 returns for exp(1).
    if x == 1.0 {
        return E;
    }
    let mut hx = high_word(x);
    let negative = hx < 0;
    hx &= 0x7fffffff;

    if hx >= 0x40862e42 {
        if hx >= 0x7ff00000 {
            if ((hx & 0xfffff).cast_unsigned() | low_word(x)) != 0 {
                return f64::NAN;
            }
            return if negative { 0.0 } else { x };
        }
        if x > EXP_OVERFLOW {
            return f64::INFINITY;
        }
        if x < EXP_UNDERFLOW {
            return 0.0;
        }
    }

    let mut hi = 0.0;
    let mut lo = 0.0;
    let mut k: i32 = 0;
    let mut r = x;
    if hx > 0x3fd62e42 {
        if hx < 0x3ff0a2b2 {
            hi = if negative { x + LN2_HI } else { x - LN2_HI };
            lo = if negative { -LN2_LO } else { LN2_LO };
            k = if negative { -1 } else { 1 };
        } else {
            // |x| < 746 here, so the truncation is a small integer.
            k = js::to_int32(js::math_trunc(
                INV_LN2 * x + (if negative { -0.5 } else { 0.5 }),
            ));
            hi = x - times(k, LN2_HI);
            lo = times(k, LN2_LO);
        }
        r = hi - lo;
    } else if hx < 0x3e300000 {
        return 1.0 + x;
    }

    let t = r * r;
    let c = r - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
    if k == 0 {
        return 1.0 - ((r * c) / (c - 2.0) - r);
    }
    let y = 1.0 - (lo - (r * c) / (2.0 - c) - hi);
    if k >= -1021 {
        if k == 1024 {
            return y * 2.0 * TWO_1023;
        }
        return with_high_word(y, add_int32(high_word(y), shl_int32(k, 20)));
    }
    with_high_word(
        y,
        add_int32(high_word(y), shl_int32(k.wrapping_add(1000), 20)),
    ) * TWO_M1000
}

const LG1: f64 = 6.666666666666735130e-1;
const LG2: f64 = 3.999999999940941908e-1;
const LG3: f64 = 2.857142874366239149e-1;
const LG4: f64 = 2.222219843214978396e-1;
const LG5: f64 = 1.818357216161805012e-1;
const LG6: f64 = 1.531383769920937332e-1;
const LG7: f64 = 1.479819860511658591e-1;

/// ln x. x = 2^k·(1 + f) with √2/2 < 1 + f < √2; ln(1 + f) from s = f/(2 + f)
/// and a degree-14 polynomial in s; k·ln2 is added in two parts.
#[must_use]
pub fn log(x: f64) -> f64 {
    let mut hx = high_word(x);
    let lx = low_word(x);
    let mut k: i32 = 0;
    let mut value = x;
    if hx < 0x00100000 {
        if ((hx & 0x7fffffff).cast_unsigned() | lx) == 0 {
            return f64::NEG_INFINITY;
        }
        if hx < 0 {
            return f64::NAN;
        }
        k = k.wrapping_sub(54);
        value *= TWO_54;
        hx = high_word(value);
    }
    if hx >= 0x7ff00000 {
        return value + value;
    }
    // hx is in [0x00100000, 0x7ff00000): hx >> 20 is a biased exponent.
    k = k.wrapping_add((hx >> 20).wrapping_sub(1023));
    hx &= 0x000fffff;
    let i = hx.wrapping_add(0x95f64) & 0x100000;
    value = with_high_word(value, hx | (i ^ 0x3ff00000));
    k = k.wrapping_add(i >> 20);
    let f = value - 1.0;
    if (0x000fffff & 2i32.wrapping_add(hx)) < 3 {
        if f == 0.0 {
            return if k == 0 {
                0.0
            } else {
                times(k, LN2_HI) + times(k, LN2_LO)
            };
        }
        let big_r = f * f * (0.5 - 0.33333333333333333 * f);
        return if k == 0 {
            f - big_r
        } else {
            times(k, LN2_HI) - (big_r - times(k, LN2_LO) - f)
        };
    }
    let s = f / (2.0 + f);
    let z = s * s;
    let w = z * z;
    let t1 = w * (LG2 + w * (LG4 + w * LG6));
    let t2 = z * (LG1 + w * (LG3 + w * (LG5 + w * LG7)));
    let big_r = t2 + t1;
    if (hx.wrapping_sub(0x6147a) | 0x6b851i32.wrapping_sub(hx)) > 0 {
        let hfsq = 0.5 * f * f;
        return if k == 0 {
            f - (hfsq - s * (hfsq + big_r))
        } else {
            times(k, LN2_HI) - (hfsq - (s * (hfsq + big_r) + times(k, LN2_LO)) - f)
        };
    }
    if k == 0 {
        f - s * (f - big_r)
    } else {
        times(k, LN2_HI) - (s * (f - big_r) - times(k, LN2_LO) - f)
    }
}

/// ln(1 + x), accurate where 1 + x rounds: the rounding error of 1 + x is
/// recovered and added back as a correction term.
#[must_use]
pub fn log1p(x: f64) -> f64 {
    let hx = high_word(x);
    let ax = hx & 0x7fffffff;
    let mut k: i32 = 1;
    let mut f = 0.0;
    let mut hu: i32 = 0;
    let mut c = 0.0;
    if hx < 0x3fda827a {
        if ax >= 0x3ff00000 {
            return if x == -1.0 {
                f64::NEG_INFINITY
            } else {
                f64::NAN
            };
        }
        if ax < 0x3e200000 {
            return if ax < 0x3c900000 { x } else { x - x * x * 0.5 };
        }
        // `0xbfd2bec4 | 0`: the high word of -0.2929, as a signed integer.
        if hx > 0 || hx <= 0xbfd2bec4u32.cast_signed() {
            k = 0;
            f = x;
            hu = 1;
        }
    }
    if hx >= 0x7ff00000 {
        return x + x;
    }
    if k != 0 {
        let mut u;
        if hx < 0x43400000 {
            u = 1.0 + x;
            hu = high_word(u);
            k = (hu >> 20).wrapping_sub(1023);
            c = if k > 0 { 1.0 - (u - x) } else { x - (u - 1.0) };
            c /= u;
        } else {
            u = x;
            hu = high_word(u);
            k = (hu >> 20).wrapping_sub(1023);
            c = 0.0;
        }
        hu &= 0x000fffff;
        if hu < 0x6a09e {
            u = with_high_word(u, hu | 0x3ff00000);
        } else {
            k = k.wrapping_add(1);
            u = with_high_word(u, hu | 0x3fe00000);
            hu = 0x00100000i32.wrapping_sub(hu) >> 2;
        }
        f = u - 1.0;
    }
    let hfsq = 0.5 * f * f;
    if hu == 0 {
        if f == 0.0 {
            return if k == 0 {
                0.0
            } else {
                times(k, LN2_HI) + (c + times(k, LN2_LO))
            };
        }
        let big_r = hfsq * (1.0 - 0.66666666666666666 * f);
        return if k == 0 {
            f - big_r
        } else {
            times(k, LN2_HI) - (big_r - (times(k, LN2_LO) + c) - f)
        };
    }
    let s = f / (2.0 + f);
    let z = s * s;
    let big_r = z * (LG1 + z * (LG2 + z * (LG3 + z * (LG4 + z * (LG5 + z * (LG6 + z * LG7))))));
    if k == 0 {
        f - (hfsq - s * (hfsq + big_r))
    } else {
        times(k, LN2_HI) - (hfsq - (s * (hfsq + big_r) + (times(k, LN2_LO) + c)) - f)
    }
}

const INV_LN10: f64 = 4.34294481903251816668e-1;
const LOG10_2_HI: f64 = 3.01029995663611771306e-1;
const LOG10_2_LO: f64 = 3.69423907715893078616e-13;

/// log₁₀ x = k·log₁₀2 + ln(x/2^k)/ln10, the first term in two parts.
#[must_use]
pub fn log10(x: f64) -> f64 {
    let mut hx = high_word(x);
    let lx = low_word(x);
    let mut k: i32 = 0;
    let mut value = x;
    if hx < 0x00100000 {
        if ((hx & 0x7fffffff).cast_unsigned() | lx) == 0 {
            return f64::NEG_INFINITY;
        }
        if hx < 0 {
            return f64::NAN;
        }
        k = k.wrapping_sub(54);
        value *= TWO_54;
        hx = high_word(value);
    }
    if hx >= 0x7ff00000 {
        return value + value;
    }
    k = k.wrapping_add((hx >> 20).wrapping_sub(1023));
    let i: i32 = if k < 0 { 1 } else { 0 };
    hx = (hx & 0x000fffff) | shl_int32(0x3ffi32.wrapping_sub(i), 20);
    let y = k.wrapping_add(i);
    value = with_high_word(value, hx);
    let z = times(y, LOG10_2_LO) + INV_LN10 * log(value);
    z + times(y, LOG10_2_HI)
}

/// `Math.sin`, from the pinned `libm` crate (see the module notes).
#[must_use]
pub fn sin(x: f64) -> f64 {
    libm::sin(x)
}

/// `Math.cos`, from the pinned `libm` crate.
#[must_use]
pub fn cos(x: f64) -> f64 {
    libm::cos(x)
}

/// `Math.tan`, from the pinned `libm` crate.
#[must_use]
pub fn tan(x: f64) -> f64 {
    libm::tan(x)
}

/// `Math.asin`, from the pinned `libm` crate.
#[must_use]
pub fn asin(x: f64) -> f64 {
    libm::asin(x)
}

/// `Math.acos`, from the pinned `libm` crate.
#[must_use]
pub fn acos(x: f64) -> f64 {
    libm::acos(x)
}

/// `Math.atan`, from the pinned `libm` crate.
#[must_use]
pub fn atan(x: f64) -> f64 {
    libm::atan(x)
}

/// `x ** y` (`Math.pow`), from the pinned `libm` crate. ECMAScript differs
/// from C's `pow` in one place: `(±1) ** ±Infinity` and `1 ** NaN` are NaN
/// in JavaScript, 1 in C.
#[must_use]
pub fn pow(x: f64, y: f64) -> f64 {
    if y.is_nan() {
        return f64::NAN;
    }
    if y.is_infinite() && x.abs() == 1.0 {
        return f64::NAN;
    }
    libm::pow(x, y)
}

#[cfg(test)]
mod tests;
