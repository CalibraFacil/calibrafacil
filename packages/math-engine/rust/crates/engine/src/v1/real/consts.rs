//! π, ln 2 and ln 10 as balls: from stored limbs (`consts/limbs.rs`) up to
//! [`STORED_PREC`] bits, which covers every precision the engine asks for,
//! and by Machin-like series beyond.
//!
//! - `π = 16·atan(1/5) − 4·atan(1/239)` (Machin, 1706);
//! - `ln 2 = 14·acoth(31) + 10·acoth(49) + 6·acoth(161)` and
//!   `ln 10 = 46·acoth(31) + 34·acoth(49) + 20·acoth(161)`, from
//!   `ln 2`, `ln 3`, `ln 5` written in the three arguments (each identity is
//!   an integer relation between `ln(31±1)`, `ln(49±1)`, `ln(161±1)`; the
//!   tests check both, and the stored limbs, by computing each with its
//!   series to the limbs' full length and requiring the two balls to
//!   overlap).
//!
//! # Error analysis
//!
//! `atan(1/n) = Σ (−1)^i / ((2i+1)·n^(2i+1))` and `acoth(n) = Σ 1 / ((2i+1)·n^(2i+1))`.
//! The powers `P_i = n^−(2i+1)` are balls (`P_0 = 1/n` from the exact
//! fraction, then `P_i = P_(i−1) / n²` by [`Ball::div_int`]), and each term is
//! `P_i / (2i+1)`, so every rounding is inside the balls. The loop stops at
//! the first `i` with `|mid(P_i)| < 64` ulps, having added the term `i`. The
//! part of the series not summed is bounded by the true `P_(i+1)/(2i+3)`
//! (alternating, decreasing terms) for `atan`, and by `P_i · Σ_k n^−2k =
//! P_i/(n²−1)` for `acoth`; both are below the true `P_i`, which is at most
//! `mag_upper(P_i)`, so the sum's radius is widened by that.
//!
//! The powers shrink by `n² >= 25` per step, so the loop runs at most
//! `p/4 + 4` times at precision `p`; its bound is written as `p + 16`.
//!
//! The series are computed at `p + bits(p) + 12` bits and lowered to `p`,
//! and kept in the calculation's [`Work`] at the highest precision asked so
//! far: a later request at a lower precision is the cached ball lowered (one
//! rounding), never a recomputation. The cache belongs to one calculation.
//! Up to [`STORED_PREC`] the stored limbs are used instead, at the cost of
//! building an integer of `p/64 + 2` limbs: a series costs about `p²/300`
//! limb operations (40 ms at 42 000 bits), the limbs a few microseconds.

use crate::numeric::bigint::BigInt;

use super::ball::Ball;
use super::error::RealError;
use super::int;
use super::work::{Work, cost_linear};

/// The constants one calculation has computed, at the precision of each.
#[derive(Clone, Debug, Default)]
pub struct Constants {
    pi: Option<Ball>,
    ln2: Option<Ball>,
    ln10: Option<Ball>,
}

/// The guard bits the constants are computed with: the sum of at most
/// `p/4 + 4` terms, each with a radius of at most 5 ulps, scaled by at most
/// 46, stays below 2^(bits(p) + 10).
fn guard(prec: usize) -> usize {
    let bits_of_prec =
        usize::try_from(usize::BITS.saturating_sub(prec.leading_zeros())).unwrap_or(64);
    bits_of_prec.saturating_add(12)
}

/// The sum of `±1/((2i+1)·n^(2i+1))`, alternating when `alternate`.
fn arctangent_series(
    n: u64,
    alternate: bool,
    prec: usize,
    work: &mut Work,
) -> Result<Ball, RealError> {
    let n_big = BigInt::from_u64(n);
    let n_squared = BigInt::from_u64(
        n.checked_mul(n)
            .ok_or_else(|| RealError::internal("a series argument too large"))?,
    );
    let mut power = Ball::ratio(&BigInt::one(), &n_big, prec, work)?;
    let mut sum = power.clone();
    let limit = prec.saturating_add(16);
    for i in 1..=limit {
        power = power.div_int(&n_squared, work)?;
        let odd = u64::try_from(i)
            .ok()
            .and_then(|i| i.checked_mul(2))
            .and_then(|i| i.checked_add(1))
            .ok_or_else(|| RealError::internal("a series index too large"))?;
        let term = power.div_int(&BigInt::from_u64(odd), work)?;
        sum = if alternate && i & 1 == 1 {
            sum.sub(&term, work)?
        } else {
            sum.add(&term, work)?
        };
        if power.mid().bit_length() <= 6 {
            let tail = power.mag_upper(work)?;
            return sum.widen(&tail, work);
        }
    }
    Err(RealError::internal("a constant's series did not converge"))
}

fn combine(parts: &[(i64, &Ball)], work: &mut Work) -> Result<Ball, RealError> {
    let mut total: Option<Ball> = None;
    for (factor, ball) in parts {
        let scaled = ball.mul_int(&BigInt::from_i64(*factor), work)?;
        total = Some(match total {
            None => scaled,
            Some(sum) => sum.add(&scaled, work)?,
        });
    }
    total.ok_or_else(|| RealError::internal("an empty combination"))
}

fn cached(slot: Option<&Ball>, prec: usize, work: &mut Work) -> Result<Option<Ball>, RealError> {
    match slot {
        Some(ball) if ball.prec() >= prec => Ok(Some(ball.with_prec(prec, work)?)),
        _ => Ok(None),
    }
}

mod limbs;

/// The precision up to which the stored limbs are used: they hold
/// `floor(C · 2^(64·1300 − 8))`, 83 192 bits, and a few are kept in hand.
/// That is more than any path asks for: the Ziv cap is 65 536 bits, `exp`
/// adds the bits of its reduction's multiple and its squarings (under 300),
/// the reduction modulo π/2 adds the bits of the multiple (at most 16 384,
/// for an argument of the size cap), and `pow`'s logarithm adds the bits of
/// the exponent's magnitude (at most 16 384 likewise). The series below are
/// only reached beyond that, and by the test that checks the limbs.
pub const STORED_PREC: usize = 64 * limbs::LIMBS - 16;

/// The precision up to which π comes from its stored limbs (the same as
/// [`STORED_PREC`]).
pub const PI_STORED_PREC: usize = STORED_PREC;

/// `C` at a precision its stored limbs cover, from them.
///
/// The first `n` limbs, as an integer, are `floor(C · 2^(64n − 8))`: the
/// base-2^64 expansion truncated. Shifting that right by `64n − 8 − prec`
/// bits gives `floor(C · 2^prec)` exactly (the floor of a floor by a power of
/// two is the floor of the quotient), within one ulp of `C`: `r = 1`.
fn stored(limbs: &[u64], prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let needed = prec
        .saturating_add(8)
        .div_ceil(64)
        .saturating_add(1)
        .min(limbs.len());
    let digits = limbs
        .get(..needed)
        .ok_or_else(|| RealError::internal("a stored constant asked beyond its limbs"))?;
    work.charge(cost_linear(needed.saturating_mul(64), 0))?;
    let value = BigInt::from_u64_digits_be(digits);
    let held = needed.saturating_mul(64).saturating_sub(8);
    let shift = held
        .checked_sub(prec)
        .ok_or_else(|| RealError::internal("a stored constant asked beyond its limbs"))?;
    Ball::from_parts(int::shr(&value, shift, work)?, BigInt::one(), prec)
}

/// π at precision `prec`.
pub fn pi(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    if prec <= STORED_PREC {
        return stored(&limbs::PI, prec, work);
    }
    pi_series(prec, work)
}

/// π at precision `prec` by Machin's series (beyond the stored limbs, and
/// in the test that checks them).
pub fn pi_series(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let slot = work.constants.pi.clone();
    if let Some(ball) = cached(slot.as_ref(), prec, work)? {
        return Ok(ball);
    }
    let inner = prec.saturating_add(guard(prec));
    let a = arctangent_series(5, true, inner, work)?;
    let b = arctangent_series(239, true, inner, work)?;
    let value = combine(&[(16, &a), (-4, &b)], work)?;
    let value = value.with_prec(prec, work)?;
    work.constants.pi = Some(value.clone());
    Ok(value)
}

/// ln 2 and ln 10 at precision `prec`, computed together.
fn logarithms(prec: usize, work: &mut Work) -> Result<(Ball, Ball), RealError> {
    let inner = prec.saturating_add(guard(prec));
    let a = arctangent_series(31, false, inner, work)?;
    let b = arctangent_series(49, false, inner, work)?;
    let c = arctangent_series(161, false, inner, work)?;
    let ln2 = combine(&[(14, &a), (10, &b), (6, &c)], work)?.with_prec(prec, work)?;
    let ln10 = combine(&[(46, &a), (34, &b), (20, &c)], work)?.with_prec(prec, work)?;
    work.constants.ln2 = Some(ln2.clone());
    work.constants.ln10 = Some(ln10.clone());
    Ok((ln2, ln10))
}

/// ln 2 at precision `prec`.
pub fn ln2(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    if prec <= STORED_PREC {
        return stored(&limbs::LN2, prec, work);
    }
    ln2_series(prec, work)
}

/// ln 2 by its series.
pub fn ln2_series(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let slot = work.constants.ln2.clone();
    if let Some(ball) = cached(slot.as_ref(), prec, work)? {
        return Ok(ball);
    }
    Ok(logarithms(prec, work)?.0)
}

/// ln 10 at precision `prec`.
pub fn ln10(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    if prec <= STORED_PREC {
        return stored(&limbs::LN10, prec, work);
    }
    ln10_series(prec, work)
}

/// ln 10 by its series.
pub fn ln10_series(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let slot = work.constants.ln10.clone();
    if let Some(ball) = cached(slot.as_ref(), prec, work)? {
        return Ok(ball);
    }
    Ok(logarithms(prec, work)?.1)
}

/// `k·ln 2` at precision `prec`, with `ln 2` taken `bits(k)` bits finer so
/// that the product's radius stays a few ulps.
pub fn k_ln2(k: &BigInt, prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let finer = prec.saturating_add(k.bit_length()).saturating_add(2);
    ln2(finer, work)?.mul_int(k, work)?.with_prec(prec, work)
}

/// `k·π/2` at precision `prec`, likewise.
pub fn k_half_pi(k: &BigInt, prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let finer = prec.saturating_add(k.bit_length()).saturating_add(3);
    pi(finer, work)?
        .mul_int(k, work)?
        .scale_down(1, work)?
        .with_prec(prec, work)
}
