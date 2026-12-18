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
    Work, check_bits, cost_div, cost_gcd, cost_linear, cost_mul, cost_pow, cost_radix,
    cost_radix_parse, cost_sqrt,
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

/// The largest power of ten the reading of numbers keeps: the scale of any
/// number a request or a formula can write (its leading digit at most
/// 10^4931, its last at least 10^-4932). Every power up to it held at once
/// is about 5 MB (`10^n` has `n log2(10)` bits), a bound on the cache's
/// memory whatever the request.
pub const CACHED_POWERS_OF_TEN: usize = 4932;

/// `10^n` for reading a number, from the calculation's cache when it holds
/// it: the first time built and charged as [`pow10`], every later time
/// charged as a copy of it (a linear pass). Reading the 20 000 literals of a
/// worksheet written `1e-4931` builds that power once, not 20 000 times
/// (SPEC 10: the reading of every number is charged, by what it costs).
pub fn pow10_cached(n: usize, work: &mut Work) -> Result<BigInt, RealError> {
    let cached = work.powers_of_ten.get(&n).cloned();
    if let Some(power) = cached {
        work.charge(cost_linear(power.bit_length(), 0))?;
        return Ok(power);
    }
    let power = pow10(n, work)?;
    if n <= CACHED_POWERS_OF_TEN {
        work.powers_of_ten.insert(n, power.clone());
    }
    Ok(power)
}

/// Up to this many bits [`sqrt_floor`] takes the facade's square root
/// directly; above, it builds the root from the root of the top half.
const SQRT_DIRECT_BITS: usize = 2048;

/// `floor(sqrt(a))` of a non-negative `a`.
///
/// Above [`SQRT_DIRECT_BITS`], from the top down: `a_k = ⌊a / 4^(D_k)⌋` for
/// shifts `D_k` that halve the size at each level, the smallest root by the
/// facade, then at each level up `x_0 = (r + 1)·2^d`, where `r = ⌊sqrt(a_(k+1))⌋`
/// and `a_k < (a_(k+1) + 1)·4^d`, so `x_0 > sqrt(a_k)`: Newton's integer
/// iteration `x ← ⌊(x + ⌊a_k/x⌋)/2⌋` from any start at or above the root
/// decreases to `⌊sqrt(a_k)⌋` and stops there (the first `x` whose successor
/// is not smaller is the root). The start is within a relative `2^(−bits/4)`,
/// so two or three divisions settle each level, against about
/// `log2(bits)` from the facade's start at `2^⌈bits/2⌉`. Should a level not
/// settle in 16 steps (it cannot), the facade's root is taken instead.
pub fn sqrt_floor(a: &BigInt, work: &mut Work) -> Result<BigInt, RealError> {
    if a.is_negative() {
        return Err(RealError::internal("square root of a negative integer"));
    }
    if a.bit_length() <= SQRT_DIRECT_BITS {
        return sqrt_floor_direct(a, work);
    }
    let mut shifts: Vec<usize> = Vec::new();
    let mut bits = a.bit_length();
    for _ in 0..64 {
        if bits <= SQRT_DIRECT_BITS {
            break;
        }
        let d = bits / 4;
        shifts.push(d);
        bits = bits.saturating_sub(d.saturating_mul(2));
    }
    let mut below: usize = shifts.iter().fold(0_usize, |t, &d| t.saturating_add(d));
    let mut root = sqrt_floor_direct(&shr(a, below.saturating_mul(2), work)?, work)?;
    for &d in shifts.iter().rev() {
        below = below.saturating_sub(d);
        let level = shr(a, below.saturating_mul(2), work)?;
        let mut x = shl(&add(&root, &BigInt::one(), work)?, d, work)?;
        let mut settled = false;
        for _ in 0..16 {
            let quotient = div(&level, &x, work)?;
            let next = shr(&add(&x, &quotient, work)?, 1, work)?;
            if compare(&next, &x, work)?.is_ge() {
                settled = true;
                break;
            }
            x = next;
        }
        root = if settled {
            x
        } else {
            sqrt_floor_direct(&level, work)?
        };
    }
    Ok(root)
}

/// `floor(sqrt(a))` by the facade.
fn sqrt_floor_direct(a: &BigInt, work: &mut Work) -> Result<BigInt, RealError> {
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
    work.charge(cost_radix_parse(digits.len()))?;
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
