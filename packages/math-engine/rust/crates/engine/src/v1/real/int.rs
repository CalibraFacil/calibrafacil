//! Big-integer primitives that charge the work budget before they run.
//!
//! The ball kernel, the rounding to 34 digits and the integer roots are
//! written with these and nothing else, so that every big-integer operation
//! they perform is charged by its operands' sizes (`work.rs` has the model).
//! The exact-value operations of `exact.rs` charge their composite bound up
//! front instead and then call the facade directly.

use std::cmp::Ordering;

use crate::numeric::bigint::BigInt;

use super::error::RealError;
use super::work::{
    Work, check_bits, cost_div, cost_gcd, cost_linear, cost_mul, cost_pow, cost_radix, cost_sqrt,
};

pub fn add(a: &BigInt, b: &BigInt, work: &mut Work) -> Result<BigInt, RealError> {
    work.charge(cost_linear(a.bit_length(), b.bit_length()))?;
    Ok(a.add(b))
}

pub fn sub(a: &BigInt, b: &BigInt, work: &mut Work) -> Result<BigInt, RealError> {
    work.charge(cost_linear(a.bit_length(), b.bit_length()))?;
    Ok(a.sub(b))
}

pub fn mul(a: &BigInt, b: &BigInt, work: &mut Work) -> Result<BigInt, RealError> {
    let (x, y) = (a.bit_length(), b.bit_length());
    check_bits(x.saturating_add(y))?;
    work.charge(cost_mul(x, y))?;
    Ok(a.mul(b))
}

/// The quotient truncated toward zero and the remainder with the sign of the
/// dividend. The divisor is never zero where this is called; a zero divisor
/// is an internal error.
pub fn div_rem(a: &BigInt, b: &BigInt, work: &mut Work) -> Result<(BigInt, BigInt), RealError> {
    work.charge(cost_div(a.bit_length(), b.bit_length()))?;
    a.div_rem(b)
        .ok_or_else(|| RealError::internal("division by a zero integer"))
}

/// The quotient truncated toward zero.
pub fn div(a: &BigInt, b: &BigInt, work: &mut Work) -> Result<BigInt, RealError> {
    Ok(div_rem(a, b, work)?.0)
}

/// `trunc(a / ±d)` for a machine word `d > 0`, negated when `negative`:
/// [`div`] by a one-limb divisor, without building it or the remainder.
pub fn div_word(a: &BigInt, d: u64, negative: bool, work: &mut Work) -> Result<BigInt, RealError> {
    work.charge(cost_div(a.bit_length(), 64))?;
    let quotient = a
        .div_rem_u64(d)
        .ok_or_else(|| RealError::internal("division by a zero word"))?
        .0;
    Ok(if negative {
        quotient.negated()
    } else {
        quotient
    })
}

/// The quotient rounded toward negative infinity.
pub fn div_floor(a: &BigInt, b: &BigInt, work: &mut Work) -> Result<BigInt, RealError> {
    let (quotient, remainder) = div_rem(a, b, work)?;
    if !remainder.is_zero() && (remainder.is_negative() != b.is_negative()) {
        return Ok(quotient.sub(&BigInt::one()));
    }
    Ok(quotient)
}

pub fn gcd(a: &BigInt, b: &BigInt, work: &mut Work) -> Result<BigInt, RealError> {
    work.charge(cost_gcd(a.bit_length(), b.bit_length()))?;
    Ok(a.gcd(b))
}

/// `a · 2^bits`.
pub fn shl(a: &BigInt, bits: usize, work: &mut Work) -> Result<BigInt, RealError> {
    let x = a.bit_length();
    check_bits(x.saturating_add(bits))?;
    work.charge(cost_linear(x, bits))?;
    Ok(a.shl(bits))
}

/// `floor(a / 2^bits)`.
pub fn shr(a: &BigInt, bits: usize, work: &mut Work) -> Result<BigInt, RealError> {
    work.charge(cost_linear(a.bit_length(), 0))?;
    Ok(a.shr(bits))
}

/// `a^n`.
pub fn pow(a: &BigInt, n: usize, work: &mut Work) -> Result<BigInt, RealError> {
    let x = a.bit_length();
    check_bits(x.saturating_mul(n))?;
    work.charge(cost_pow(x, n))?;
    Ok(a.pow(n))
}

/// `10^n`.
pub fn pow10(n: usize, work: &mut Work) -> Result<BigInt, RealError> {
    pow(&BigInt::from_u64(10), n, work)
}

/// `floor(sqrt(a))` of a non-negative `a`.
pub fn sqrt_floor(a: &BigInt, work: &mut Work) -> Result<BigInt, RealError> {
    work.charge(cost_sqrt(a.bit_length()))?;
    a.sqrt_floor()
        .ok_or_else(|| RealError::internal("square root of a negative integer"))
}

pub fn compare(a: &BigInt, b: &BigInt, work: &mut Work) -> Result<Ordering, RealError> {
    work.charge(cost_linear(a.bit_length(), b.bit_length()))?;
    Ok(a.compare(b))
}

/// Decimal digits of `|a|`.
pub fn digits(a: &BigInt, work: &mut Work) -> Result<String, RealError> {
    let estimate = a.bit_length() / 3;
    work.charge(cost_radix(estimate))?;
    Ok(a.abs().to_decimal_string())
}

/// An integer from ASCII decimal digits (no sign).
pub fn parse_digits(digits: &str, work: &mut Work) -> Result<BigInt, RealError> {
    work.charge(cost_radix(digits.len()))?;
    BigInt::parse_decimal(digits).ok_or_else(|| RealError::internal("digits that do not parse"))
}

/// `|a|`.
pub fn abs(a: &BigInt) -> BigInt {
    a.abs()
}

/// `a` from a `usize`.
pub fn of_usize(n: usize) -> BigInt {
    BigInt::from_u64(u64::try_from(n).unwrap_or(u64::MAX))
}

/// The value as an `i64`, when it is one.
pub fn to_i64(a: &BigInt) -> Option<i64> {
    let magnitude = i64::try_from(a.abs().to_u64()?).ok()?;
    if a.is_negative() {
        magnitude.checked_neg()
    } else {
        Some(magnitude)
    }
}

/// A `usize` as an `i64`, saturating (sizes here are far below either bound).
pub fn i64_of(n: usize) -> i64 {
    i64::try_from(n).unwrap_or(i64::MAX)
}

/// A non-negative `i64` as a `usize`; `None` when negative.
pub fn usize_of(n: i64) -> Option<usize> {
    usize::try_from(n).ok()
}
