//! Binary64 arithmetic the engine does not take from the platform.
//!
//! The binary64 layers (Monte Carlo, SPEC section 5; the second-order
//! assessment, section 6; the first guesses of the exact quantile searches)
//! must give the same bits on every target, natively and in WebAssembly. IEEE
//! `+ − × ÷` and `sqrt` are correctly rounded everywhere; everything else a
//! binary64 layer computes comes from here:
//!
//! - the elementary functions [`exp`], [`log`], [`log1p`], [`log10`],
//!   [`sin`], [`cos`], [`tan`], [`asin`], [`acos`], [`atan`] and [`pow`],
//!   written with IEEE operations only (the algorithms and constants of
//!   FreeBSD's msun, fdlibm 5.3), so that no platform `libm` is ever called
//!   (`clippy.toml` forbids the `f64` methods that would);
//! - [`max`], [`min`], [`round_half_up`], [`trunc`] and the rest, with their
//!   NaN, signed-zero and tie rules written down, where the `f64` methods have
//!   rules of their own;
//! - the conversions between integers and doubles, each with its range
//!   checked: this is the only module where `as` converts between them;
//! - [`from_decimal_text`], the nearest double to a decimal text.

#![allow(
    clippy::as_conversions,
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    clippy::cast_precision_loss,
    clippy::cast_possible_wrap,
    reason = "the float/integer conversions of the engine live in this module, each with its range checked"
)]

mod elementary;

pub use elementary::{acos, asin, atan, cos, exp, log, log1p, log10, pow, sin, tan};

const TWO_32: f64 = 4_294_967_296.0;
const TWO_31: f64 = 2_147_483_648.0;
const TWO_63: f64 = 9_223_372_036_854_775_808.0;
const TWO_64: f64 = 18_446_744_073_709_551_616.0;

/// The larger of `a` and `b`: NaN when either is NaN; +0 is larger than -0.
#[must_use]
pub fn max(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        return f64::NAN;
    }
    if a == 0.0 && b == 0.0 {
        return if a.is_sign_negative() && b.is_sign_negative() {
            -0.0
        } else {
            0.0
        };
    }
    if a > b { a } else { b }
}

/// The smaller of `a` and `b`: NaN when either is NaN; -0 is smaller than +0.
#[must_use]
pub fn min(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        return f64::NAN;
    }
    if a == 0.0 && b == 0.0 {
        return if a.is_sign_negative() || b.is_sign_negative() {
            -0.0
        } else {
            0.0
        };
    }
    if a < b { a } else { b }
}

/// The nearest integer, a tie going up (toward +infinity): `floor(x + 1/2)`
/// computed exactly; -0 for arguments in [-0.5, -0]. Not the rounded sum
/// `floor(x + 0.5)`, which is wrong for 0.49999999999999994 and for odd
/// integers above 2^52, and not `f64::round`, which takes a tie away from zero.
#[must_use]
pub fn round_half_up(x: f64) -> f64 {
    if !x.is_finite() || x == 0.0 {
        return x;
    }
    if (0.0..0.5).contains(&x) {
        return 0.0;
    }
    if (-0.5..0.0).contains(&x) {
        return -0.0;
    }
    let floor = x.floor();
    // x - floor(x) is exact: it is the fraction bits of x.
    if x - floor >= 0.5 { floor + 1.0 } else { floor }
}

/// The integer part of `x`, toward zero.
#[must_use]
pub fn trunc(x: f64) -> f64 {
    x.trunc()
}

/// -1, +1, or `x` itself for a zero (with its sign) and for NaN.
#[must_use]
pub fn sign(x: f64) -> f64 {
    if x.is_nan() || x == 0.0 {
        x
    } else if x > 0.0 {
        1.0
    } else {
        -1.0
    }
}

/// The remainder truncated toward zero, with the sign of the dividend (C's
/// `fmod`). It is exact (the result is always representable), so every
/// correct implementation agrees to the bit, and Rust's `%` on a double is one
/// on every target.
#[must_use]
pub fn remainder(dividend: f64, divisor: f64) -> f64 {
    dividend % divisor
}

/// Whether `x` is an integer (finite, no fraction bits).
#[must_use]
pub fn is_integer(x: f64) -> bool {
    x.is_finite() && x.trunc() == x
}

/// The integer part of `x` modulo 2^32, in `0..2^32`; 0 for NaN and the
/// infinities.
#[must_use]
pub fn to_uint32(x: f64) -> u32 {
    if !x.is_finite() || x == 0.0 {
        return 0;
    }
    let mut modulo = x.trunc() % TWO_32;
    if modulo < 0.0 {
        modulo += TWO_32;
    }
    // modulo is an integer in [0, 2^32), so the cast is exact.
    modulo as u32
}

/// The integer part of `x` modulo 2^32, as a two's-complement `i32`: the
/// conversion fdlibm's `(int)` casts make where its argument is known to fit.
#[must_use]
pub fn to_int32(x: f64) -> i32 {
    let unsigned = f64::from(to_uint32(x));
    let signed = if unsigned >= TWO_31 {
        unsigned - TWO_32
    } else {
        unsigned
    };
    signed as i32
}

/// A number that is an integer in `0..2^64`, as a `u64`; `None` otherwise.
#[must_use]
pub fn f64_to_u64_exact(x: f64) -> Option<u64> {
    if is_integer(x) && (0.0..TWO_64).contains(&x) {
        Some(x as u64)
    } else {
        None
    }
}

/// A number that is an integer in `-2^63..2^63`, as an `i64`; `None` otherwise.
#[must_use]
pub fn f64_to_i64_exact(x: f64) -> Option<i64> {
    if is_integer(x) && (-TWO_63..TWO_63).contains(&x) {
        Some(x as i64)
    } else {
        None
    }
}

/// A number that is an integer in the range of `i32`, as an `i32`.
#[must_use]
pub fn f64_to_i32_exact(x: f64) -> Option<i32> {
    f64_to_i64_exact(x).and_then(|value| i32::try_from(value).ok())
}

/// Rust's `x as i32`, which is what a C cast to `int` is where the C source
/// the engine ports leaves the range open: the integer part of `x`, saturating
/// at `i32::MIN` and `i32::MAX`, and 0 for NaN. Not [`to_int32`], which wraps.
#[must_use]
pub fn f64_to_i32_saturating(x: f64) -> i32 {
    x as i32
}

/// A count as a number. Exact below 2^53, which every length and index in the
/// engine is; above, rounded to nearest-even.
#[must_use]
pub fn usize_to_f64(n: usize) -> f64 {
    n as f64
}

/// A `u64` as a number, rounded to nearest-even.
#[must_use]
pub fn u64_to_f64(n: u64) -> f64 {
    n as f64
}

/// 2^exponent as a number, built from its bit pattern: exact, a subnormal
/// below 2^-1022, 0 below 2^-1074 and infinity above 2^1023.
#[must_use]
pub fn pow2(exponent: i32) -> f64 {
    if exponent > 1023 {
        f64::INFINITY
    } else if exponent >= -1022 {
        // The biased exponent is in [1, 2046].
        f64::from_bits(u64::try_from(exponent.saturating_add(1023)).unwrap_or(0) << 52)
    } else if exponent >= -1074 {
        // The single fraction bit 2^(exponent + 1074) of a subnormal.
        f64::from_bits(1u64 << u32::try_from(exponent.saturating_add(1074)).unwrap_or(0))
    } else {
        0.0
    }
}

/// The nearest double to a decimal text (a tie to even), infinity beyond the
/// largest double, zero below the smallest; NaN for a text that is not a
/// decimal `[+-]? (D+ (. D*)? | . D+) ([eE] [+-]? D+)?`. The formula's number
/// literals (SPEC section 3) are such texts. Rust's reader is correctly rounded
/// for decimal texts of any length, and pure Rust: the same on every target.
#[must_use]
pub fn from_decimal_text(text: &str) -> f64 {
    if !is_decimal_text(text) {
        return f64::NAN;
    }
    text.parse::<f64>().unwrap_or(f64::NAN)
}

/// Whether the whole of `text` is `[+-]? (D+ (. D*)? | . D+) ([eE] [+-]? D+)?`.
fn is_decimal_text(text: &str) -> bool {
    let bytes = text.as_bytes();
    let mut position = 0usize;
    let peek = |at: usize| bytes.get(at).copied();
    if let Some(b'+' | b'-') = peek(position) {
        position = position.saturating_add(1);
    }
    let count_digits = |from: usize| {
        bytes
            .iter()
            .skip(from)
            .take_while(|byte| byte.is_ascii_digit())
            .count()
    };
    let integer_digits = count_digits(position);
    position = position.saturating_add(integer_digits);
    let mut fraction_digits = 0usize;
    if peek(position) == Some(b'.') {
        position = position.saturating_add(1);
        fraction_digits = count_digits(position);
        position = position.saturating_add(fraction_digits);
    }
    if integer_digits == 0 && fraction_digits == 0 {
        return false;
    }
    if let Some(b'e' | b'E') = peek(position) {
        position = position.saturating_add(1);
        if let Some(b'+' | b'-') = peek(position) {
            position = position.saturating_add(1);
        }
        let exponent_digits = count_digits(position);
        if exponent_digits == 0 {
            return false;
        }
        position = position.saturating_add(exponent_digits);
    }
    position == bytes.len()
}

#[cfg(test)]
#[allow(
    clippy::arithmetic_side_effects,
    clippy::float_cmp,
    reason = "test code: exact float comparison is the point, overflow cannot occur"
)]
mod tests {
    use super::*;

    fn bits(x: f64) -> u64 {
        x.to_bits()
    }

    #[test]
    fn max_and_min_order_signed_zeros_and_propagate_nan() {
        assert!(max(f64::NAN, 1.0).is_nan());
        assert!(max(1.0, f64::NAN).is_nan());
        assert!(min(f64::NAN, 1.0).is_nan());
        assert_eq!(bits(max(0.0, -0.0)), bits(0.0));
        assert_eq!(bits(max(-0.0, 0.0)), bits(0.0));
        assert_eq!(bits(max(-0.0, -0.0)), bits(-0.0));
        assert_eq!(bits(min(0.0, -0.0)), bits(-0.0));
        assert_eq!(bits(min(-0.0, 0.0)), bits(-0.0));
        assert_eq!(bits(min(0.0, 0.0)), bits(0.0));
        assert_eq!(max(-1.0, -2.0), -1.0);
        assert_eq!(min(-1.0, -2.0), -2.0);
    }

    #[test]
    fn round_half_up_is_the_exact_floor_of_x_plus_one_half() {
        let rows: &[(f64, f64)] = &[
            (0.5, 1.0),
            (-0.5, -0.0),
            (-0.4, -0.0),
            (0.4, 0.0),
            (1.5, 2.0),
            (2.5, 3.0),
            (-1.5, -1.0),
            (-2.5, -2.0),
            (-2.6, -3.0),
            (0.49999999999999994, 0.0),
            (-0.49999999999999994, -0.0),
            (4503599627370495.5, 4503599627370496.0),
            (4503599627370497.0, 4503599627370497.0),
            (-4503599627370495.5, -4503599627370495.0),
            (9007199254740993.0, 9007199254740992.0),
            (1e300, 1e300),
            (5e-324, 0.0),
            (-5e-324, -0.0),
            (-0.0, -0.0),
            (f64::INFINITY, f64::INFINITY),
            (f64::NEG_INFINITY, f64::NEG_INFINITY),
        ];
        for &(x, expected) in rows {
            assert_eq!(bits(round_half_up(x)), bits(expected), "round_half_up({x})");
        }
        assert!(round_half_up(f64::NAN).is_nan());
    }

    #[test]
    fn trunc_sign_and_remainder() {
        assert_eq!(bits(trunc(-0.5)), bits(-0.0));
        assert_eq!(bits(trunc(2.9)), bits(2.0));
        assert_eq!(bits(sign(-0.0)), bits(-0.0));
        assert_eq!(sign(-3.0), -1.0);
        assert!(sign(f64::NAN).is_nan());
        assert_eq!(remainder(5.5, 2.0), 1.5);
        assert_eq!(remainder(-5.5, 2.0), -1.5);
        assert_eq!(remainder(5.0, -3.0), 2.0);
        assert_eq!(bits(remainder(-0.0, 5.0)), bits(-0.0));
        assert!(remainder(1.0, 0.0).is_nan());
        assert_eq!(remainder(1.0, f64::INFINITY), 1.0);
        assert_eq!(bits(remainder(0.3, 0.1)), bits(0.09999999999999998));
    }

    #[test]
    fn saturating_conversion_is_the_rust_cast() {
        assert_eq!(f64_to_i32_saturating(0.0), 0);
        assert_eq!(f64_to_i32_saturating(-0.0), 0);
        assert_eq!(f64_to_i32_saturating(2.9), 2);
        assert_eq!(f64_to_i32_saturating(-2.9), -2);
        assert_eq!(f64_to_i32_saturating(16777215.0), 16777215);
        assert_eq!(f64_to_i32_saturating(2147483647.0), i32::MAX);
        assert_eq!(f64_to_i32_saturating(2147483648.0), i32::MAX);
        assert_eq!(f64_to_i32_saturating(-2147483648.0), i32::MIN);
        assert_eq!(f64_to_i32_saturating(-2147483649.0), i32::MIN);
        assert_eq!(f64_to_i32_saturating(1e300), i32::MAX);
        assert_eq!(f64_to_i32_saturating(f64::NEG_INFINITY), i32::MIN);
        assert_eq!(f64_to_i32_saturating(f64::INFINITY), i32::MAX);
        assert_eq!(f64_to_i32_saturating(f64::NAN), 0);
    }

    #[test]
    fn wrapping_conversions_take_the_integer_part_modulo_two_to_the_32() {
        let rows: &[(f64, i32, u32)] = &[
            (0.0, 0, 0),
            (-0.0, 0, 0),
            (1.9, 1, 1),
            (-1.9, -1, 4_294_967_295),
            (2_147_483_648.0, -2_147_483_648, 2_147_483_648),
            (4_294_967_296.0, 0, 0),
            (4_294_967_297.5, 1, 1),
            (-4_294_967_297.0, -1, 4_294_967_295),
            (1e20, 1_661_992_960, 1_661_992_960),
            (-1e20, -1_661_992_960, 2_632_974_336),
            (f64::NAN, 0, 0),
            (f64::INFINITY, 0, 0),
        ];
        for &(x, int32, uint32) in rows {
            assert_eq!(to_int32(x), int32, "to_int32({x})");
            assert_eq!(to_uint32(x), uint32, "to_uint32({x})");
        }
    }

    #[test]
    fn exact_conversions_check_their_range() {
        assert_eq!(f64_to_u64_exact(3.0), Some(3));
        assert_eq!(f64_to_u64_exact(-0.0), Some(0));
        assert_eq!(f64_to_u64_exact(-1.0), None);
        assert_eq!(f64_to_u64_exact(1.5), None);
        assert_eq!(f64_to_u64_exact(f64::NAN), None);
        assert_eq!(f64_to_u64_exact(TWO_64), None);
        assert_eq!(f64_to_i64_exact(-TWO_63), Some(i64::MIN));
        assert_eq!(f64_to_i64_exact(TWO_63), None);
        assert_eq!(f64_to_i32_exact(2_147_483_648.0), None);
        assert_eq!(f64_to_i32_exact(-2_147_483_648.0), Some(i32::MIN));
        assert!(is_integer(1e300));
        assert!(!is_integer(f64::INFINITY));
        assert_eq!(u64_to_f64(u64::MAX), TWO_64);
        assert_eq!(usize_to_f64(3), 3.0);
        assert_eq!(pow2(0), 1.0);
        assert_eq!(bits(pow2(1023)), 0x7fe0_0000_0000_0000);
        assert_eq!(bits(pow2(-1023)), 0x0008_0000_0000_0000);
        assert_eq!(bits(pow2(-1074)), 1);
        assert_eq!(pow2(-1075), 0.0);
        assert_eq!(pow2(1024), f64::INFINITY);
        assert_eq!(pow2(-1022), f64::MIN_POSITIVE);
    }

    /// `text bits` per line: decimal texts at and about halfway points between
    /// doubles, with long digit strings, underflow and overflow, read by an
    /// independent correctly rounded reader (Node's `Number`), by bit pattern;
    /// and texts that are not decimals (`nan`).
    const PARSE_CASES: &str = include_str!("binary64/parse_cases.txt");

    #[test]
    fn decimal_texts_read_as_the_nearest_double() {
        let mut decimals = 0usize;
        for line in PARSE_CASES.lines() {
            let (text, expected) = line.rsplit_once(' ').unwrap();
            let text = text
                .replace("\\n", "\n")
                .replace("\\t", "\t")
                .replace("\\s", " ");
            let read = from_decimal_text(&text);
            if is_decimal_text(&text) {
                assert_ne!(expected, "nan", "{text:?} is a decimal");
                assert_eq!(format!("{:016x}", read.to_bits()), expected, "{text:?}");
                decimals += 1;
            } else {
                assert!(read.is_nan(), "{text:?} is not a decimal");
            }
        }
        assert!(decimals >= 250, "{decimals} decimal cases");
        assert_eq!(from_decimal_text("-0").to_bits(), (-0.0f64).to_bits());
        assert_eq!(from_decimal_text("1e400"), f64::INFINITY);
        assert_eq!(from_decimal_text("1e-400"), 0.0);
        assert_eq!(from_decimal_text(".5e-3"), 0.0005);
        assert_eq!(from_decimal_text("1."), 1.0);
        for text in [
            "", " 1", "1 ", "Infinity", "0x10", "1_000", "e5", "1e", ".", "+",
        ] {
            assert!(from_decimal_text(text).is_nan(), "{text:?}");
        }
    }
}
