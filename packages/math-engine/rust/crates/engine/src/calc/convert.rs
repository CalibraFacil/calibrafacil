//! Conversions between the layers' representations, and nothing else: a
//! request's decimal to an exact value, an exact value to the text of SPEC
//! 2.3, an exact value to the binary64 number the two assessments read, and a
//! binary64 number back to the exact value it is.
//!
//! The text of a number has one implementation, the number layer's
//! [`real::to_text`] (RN34, then the General Decimal Arithmetic
//! to-scientific-string); the text of a binary64 assessment has one too, the
//! second-order layer's [`second_order::six_significant_digits`]. This module
//! only calls them.

use crate::bigint::BigInt;
use crate::gum;
use crate::protocol::{Decimal, Dof, ProtocolError, internal_error};
use crate::real::{self, Exact, RealError, Work, int};
use crate::second_order;

/// A number the request layer accepted, as an exact value: `±digits ×
/// 10^exponent`.
///
/// The request layer accepts a number only when its leading digit is at most
/// 10^4931 and its last non-zero digit at least 10^−4932 (PROTOCOL.md,
/// section 1), so its numerator and denominator are below 2^16384 and this
/// cannot fail for its size: a value that does not fit is a broken invariant
/// of the two layers, `ERR_INTERNAL`, never `ERR_RESULT_RANGE` (the fuzzer of
/// this layer asserts that no accepted request is answered with
/// `ERR_INTERNAL`). The only other failure is the work budget.
pub fn exact(value: &Decimal, work: &mut Work) -> Result<Exact, RealError> {
    computed_exact(value, work).map_err(|error| match error {
        RealError::ValueSize { .. } | RealError::ResultRange { .. } => RealError::Internal {
            what: "calc.acceptedNumberNotExact",
        },
        other => other,
    })
}

/// A decimal the request layer computed from numbers it accepted (the
/// half-width `(upper − lower)/2` of two limits), as an exact value: it can be
/// finer than any number accepted (`1.5e-4932`), and is then
/// `ERR_RESULT_RANGE` (SPEC 4.1).
pub fn computed_exact(value: &Decimal, work: &mut Work) -> Result<Exact, RealError> {
    if value.is_zero() {
        return Ok(Exact::zero());
    }
    let magnitude = int::parse_digits(value.digits(), work)?;
    let signed = if value.is_negative() {
        magnitude.negated()
    } else {
        magnitude
    };
    let exponent = value.exponent();
    let scale = usize::try_from(exponent.unsigned_abs()).map_err(|_| RealError::Internal {
        what: "a decimal exponent beyond usize",
    })?;
    let power = int::pow10_cached(scale, work)?;
    if exponent >= 0 {
        Exact::integer(int::mul(&signed, &power, work)?)
    } else {
        Exact::ratio(signed, power, work)
    }
}

/// Degrees of freedom of a request, for the uncertainty layer.
pub fn dof(value: &Dof, work: &mut Work) -> Result<gum::Dof, RealError> {
    Ok(match value {
        Dof::Infinite => gum::Dof::Infinite,
        Dof::Finite(number) => gum::Dof::Finite(exact(number, work)?),
    })
}

/// The text of an exact value (SPEC 2.3): RN34, then the text.
pub fn text(value: &Exact, work: &mut Work) -> Result<String, RealError> {
    real::to_text(value, work)
}

/// The text of degrees of freedom: `Infinity`, or the text of the number.
pub fn dof_text(value: &gum::Dof, work: &mut Work) -> Result<String, RealError> {
    match value {
        gum::Dof::Infinite => Ok("Infinity".to_owned()),
        gum::Dof::Finite(number) => text(number, work),
    }
}

/// A binary64 value of an assessment as the text of SPEC 6 and 7 (6
/// significant digits, ties to even). Every number an assessment reports is
/// finite by its own checks, so a value that is not is a broken invariant.
pub fn six_digits(value: f64, site: &'static str) -> Result<String, ProtocolError> {
    second_order::six_significant_digits(value).ok_or_else(|| internal_error(site))
}

const MANTISSA_BITS: u32 = 53;
const MIN_NORMAL_EXPONENT: i64 = -1022;
const MAX_EXPONENT: i64 = 1023;

/// The binary64 number nearest to an exact rational, ties to even: what the
/// two assessments read an exact value as. A value beyond the largest finite
/// double is infinite (the assessments refuse it or report it unavailable);
/// a value below the smallest subnormal rounds to zero.
///
/// The quotient `|num| · 2^s / den` is formed with at least 55 bits, its
/// remainder kept as a sticky bit, and rounded once to the 53 bits of a
/// normal number or the fewer bits of a subnormal one: no double rounding.
#[must_use]
pub fn nearest_f64(value: &Exact) -> f64 {
    if value.is_zero() {
        return 0.0;
    }
    let negative = value.is_negative();
    let numerator = value.numerator().abs();
    let denominator = value.denominator();
    let difference = i64::try_from(numerator.bit_length())
        .unwrap_or(i64::MAX)
        .saturating_sub(i64::try_from(denominator.bit_length()).unwrap_or(i64::MAX));
    // n/d lies in [2^(difference − 1), 2^(difference + 1)); scaled by 2^s it
    // lies in [2^54, 2^56).
    let s = 55_i64.saturating_sub(difference);
    let shift = usize::try_from(s.unsigned_abs()).unwrap_or(usize::MAX);
    let (scaled_num, scaled_den) = if s >= 0 {
        (numerator.shl(shift), denominator.clone())
    } else {
        (numerator, denominator.shl(shift))
    };
    let Some((quotient, remainder)) = scaled_num.div_rem(&scaled_den) else {
        return f64::NAN;
    };
    let Some(q) = quotient.to_u64() else {
        return f64::NAN;
    };
    let sticky = !remainder.is_zero();
    let q_bits = u64::BITS.saturating_sub(q.leading_zeros());
    // The value is q · 2^−s, with q of q_bits bits: its binary exponent.
    let exponent = i64::from(q_bits).saturating_sub(1).saturating_sub(s);
    if exponent > MAX_EXPONENT {
        return signed_infinity(negative);
    }
    // Bits of q to drop: down to 53 for a normal number, more for a subnormal.
    let mut drop = i64::from(q_bits.saturating_sub(MANTISSA_BITS));
    if exponent < MIN_NORMAL_EXPONENT {
        drop = drop.saturating_add(MIN_NORMAL_EXPONENT.saturating_sub(exponent));
    }
    let drop = u32::try_from(drop).unwrap_or(u32::MAX).min(120);
    let wide = u128::from(q);
    let kept = wide.checked_shr(drop).unwrap_or(0);
    let mask = 1_u128
        .checked_shl(drop)
        .map_or(u128::MAX, |power| power.saturating_sub(1));
    let dropped = wide & mask;
    let half = if drop == 0 {
        0
    } else {
        1_u128.checked_shl(drop.saturating_sub(1)).unwrap_or(0)
    };
    let round_up = drop > 0 && (dropped > half || (dropped == half && (sticky || kept & 1 == 1)));
    let mantissa = if round_up {
        kept.saturating_add(1)
    } else {
        kept
    };
    let Ok(mantissa) = u64::try_from(mantissa) else {
        return f64::NAN;
    };
    // A normal number: (biased exponent − 1) · 2^52 + mantissa with its hidden
    // bit, so that a mantissa carried to 2^53 moves the exponent up by one. A
    // subnormal one: the mantissa alone, which carried to 2^52 is the
    // smallest normal number.
    let bits = if exponent < MIN_NORMAL_EXPONENT {
        mantissa
    } else {
        let biased = u64::try_from(exponent.saturating_add(1022)).unwrap_or(0);
        biased.saturating_mul(1_u64 << 52).saturating_add(mantissa)
    };
    if bits >= 0x7ff0_0000_0000_0000 {
        return signed_infinity(negative);
    }
    let sign = if negative { 1_u64 << 63 } else { 0 };
    f64::from_bits(sign | bits)
}

fn signed_infinity(negative: bool) -> f64 {
    if negative {
        f64::NEG_INFINITY
    } else {
        f64::INFINITY
    }
}

/// The exact value of a finite binary64 number: `±m · 2^e`.
pub fn exact_of_f64(value: f64, work: &mut Work) -> Result<Exact, RealError> {
    if !value.is_finite() {
        return Err(RealError::Internal {
            what: "the exact value of a binary64 number that is not finite",
        });
    }
    let bits = value.to_bits();
    let negative = bits.checked_shr(63) == Some(1);
    let biased = bits.checked_shr(52).unwrap_or(0) & 0x7ff;
    let fraction = bits & 0x000f_ffff_ffff_ffff;
    let (mantissa, exponent) = if biased == 0 {
        (fraction, -1074_i64)
    } else {
        (
            fraction | (1_u64 << 52),
            i64::try_from(biased).unwrap_or(0).saturating_sub(1075),
        )
    };
    let magnitude = BigInt::from_u64(mantissa);
    let signed = if negative {
        magnitude.negated()
    } else {
        magnitude
    };
    Exact::integer(signed)?.mul_pow2(exponent, work)
}

/// 10^e as an exact value.
pub fn power_of_ten(exponent: i64, work: &mut Work) -> Result<Exact, RealError> {
    Exact::from_i64(10).pow_integer(&BigInt::from_i64(exponent), work)
}

/// The decade of a value that is not zero: the e with 10^e ≤ |x| < 10^(e+1),
/// found from the binary64 logarithm and then decided exactly (the guess is
/// within one of it, and two comparisons settle it).
pub fn decade(value: &Exact, work: &mut Work) -> Result<i64, RealError> {
    let size = value.abs(work)?;
    let guess = crate::binary64::log10(nearest_f64(&size).abs());
    let mut exponent = if guess.is_finite() {
        crate::binary64::f64_to_i64_exact(guess.floor()).unwrap_or(0)
    } else {
        // Beyond binary64: log10(2) ≈ 3/10 of the difference of the bit
        // lengths, within a decade or two of the value.
        int::i64_of(size.numerator().bit_length())
            .saturating_sub(int::i64_of(size.denominator().bit_length()))
            .saturating_mul(3)
            / 10
    };
    // Each step moves the guess one decade towards the value, which the guess
    // misses by a few decades at most; the loop is bounded by the 9 864
    // decades an exact value can span, a count that does not depend on any
    // floating-point growth.
    for _ in 0..10_000 {
        if power_of_ten(exponent, work)?.compare(&size, work)?.is_gt() {
            exponent = exponent.saturating_sub(1);
        } else if power_of_ten(exponent.saturating_add(1), work)?
            .compare(&size, work)?
            .is_le()
        {
            exponent = exponent.saturating_add(1);
        } else {
            return Ok(exponent);
        }
    }
    Err(RealError::Internal {
        what: "calc.decade",
    })
}

/// A value written to `digits` significant digits, ties to even, by the text
/// rule of SPEC 2.3: the correct rounding of the exact value itself (no
/// intermediate 34-digit rounding, so a tie of the short rounding is a tie
/// of the value). Zero is `0`.
pub fn significant_text(value: &Exact, digits: u32, work: &mut Work) -> Result<String, RealError> {
    if value.is_zero() {
        return Ok("0".to_owned());
    }
    let lead = decade(value, work)?;
    let shift = lead.saturating_sub(i64::from(digits)).saturating_add(1);
    let scaled = value.abs(work)?.div(&power_of_ten(shift, work)?, work)?;
    let floor = scaled.floor(work)?;
    let fraction = scaled.sub(&floor, work)?;
    let half = Exact::ratio(BigInt::from_u64(1), BigInt::from_u64(2), work)?;
    let up = match fraction.compare(&half, work)? {
        std::cmp::Ordering::Greater => true,
        std::cmp::Ordering::Less => false,
        std::cmp::Ordering::Equal => floor.numerator().is_odd(),
    };
    let coefficient = if up {
        floor.add(&Exact::one(), work)?
    } else {
        floor
    };
    let mut written = coefficient.mul(&power_of_ten(shift, work)?, work)?;
    if value.is_negative() {
        written = written.neg(work)?;
    }
    text(&written, work)
}
