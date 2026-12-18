//! π, ln 2 and ln 10 as balls: from stored limbs up to [`STORED_PREC`]
//! bits, and by Machin-like series beyond.
//!
//! - `π = 16·atan(1/5) − 4·atan(1/239)` (Machin, 1706);
//! - `ln 2 = 14·acoth(31) + 10·acoth(49) + 6·acoth(161)` and
//!   `ln 10 = 46·acoth(31) + 34·acoth(49) + 20·acoth(161)`, from
//!   `ln 2`, `ln 3`, `ln 5` written in the three arguments (each identity is
//!   an integer relation between `ln(31±1)`, `ln(49±1)`, `ln(161±1)`; the
//!   tests check both, and the stored limbs, by computing each with its
//!   series to 2200 bits and requiring the two balls to overlap).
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
//! Below [`STORED_PREC`] bits, which is every precision the functions reach
//! for an argument of ordinary size, the stored limbs are used instead, at
//! the cost of building an integer of `p/64 + 2` limbs.

use crate::numeric::bigint::BigInt;

use super::ball::Ball;
use super::error::RealError;
use super::int;
use super::work::Work;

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

/// The limbs stored of each constant.
const STORED_LIMBS: usize = 34;

/// The precision up to which the stored limbs are used: they hold
/// `floor(C · 2^(64·34 − 8))`, and a few bits are kept in hand.
pub const STORED_PREC: usize = 64 * STORED_LIMBS - 16;

// `floor(C · 2^2168)` for each constant, as 64-bit limbs, most significant
// first. They are the output of `oracle/real_sweep.py constants` (mpmath at
// 900 digits), and `tests/properties.rs` recomputes every limb with the
// series above, which is the proof that they are right.
const PI_LIMBS: [u64; STORED_LIMBS] = [
    0x03243f6a8885a308,
    0xd313198a2e037073,
    0x44a4093822299f31,
    0xd0082efa98ec4e6c,
    0x89452821e638d013,
    0x77be5466cf34e90c,
    0x6cc0ac29b7c97c50,
    0xdd3f84d5b5b54709,
    0x179216d5d98979fb,
    0x1bd1310ba698dfb5,
    0xac2ffd72dbd01adf,
    0xb7b8e1afed6a267e,
    0x96ba7c9045f12c7f,
    0x9924a19947b3916c,
    0xf70801f2e2858efc,
    0x16636920d871574e,
    0x69a458fea3f4933d,
    0x7e0d95748f728eb6,
    0x58718bcd5882154a,
    0xee7b54a41dc25a59,
    0xb59c30d5392af260,
    0x13c5d1b023286085,
    0xf0ca417918b8db38,
    0xef8e79dcb0603a18,
    0x0e6c9e0e8bb01e8a,
    0x3ed71577c1bd314b,
    0x2778af2fda55605c,
    0x60e65525f3aa55ab,
    0x945748986263e814,
    0x4055ca396a2aab10,
    0xb6b4cc5c341141e8,
    0xcea15486af7c72e9,
    0x93b3ee1411636fbc,
    0x2a2ba9c55d741831,
];
const LN2_LIMBS: [u64; STORED_LIMBS] = [
    0x00b17217f7d1cf79,
    0xabc9e3b39803f2f6,
    0xaf40f343267298b6,
    0x2d8a0d175b8baafa,
    0x2be7b876206debac,
    0x98559552fb4afa1b,
    0x10ed2eae35c13821,
    0x4427573b291169b8,
    0x253e96ca16224ae8,
    0xc51acbda11317c38,
    0x7eb9ea9bc3b13660,
    0x3b256fa0ec7657f7,
    0x4b72ce87b19d6548,
    0xcaf5dfa6bd383032,
    0x48655fa1872f20e3,
    0xa2da2d97c50f3fd5,
    0xc607f4ca11fb5bfb,
    0x90610d30f88fe551,
    0xa2ee569d6dfc1efa,
    0x157d2e23de1400b3,
    0x9617460775db8990,
    0xe5c943e732b479cd,
    0x33cccc4e65939351,
    0x4c4c1a1e0bd1d609,
    0x5d25669b333564a3,
    0x376a9c7f8a5e148e,
    0x82074db6015cfe7a,
    0xa30c480a5417350d,
    0x2c955d5179b1e17b,
    0x9dae313cdb6c606c,
    0xb1078f735d1b2db3,
    0x1b5f50b5185064c1,
    0x8b4d162db3b36585,
    0x3d7598a1951ae273,
];
const LN10_LIMBS: [u64; STORED_LIMBS] = [
    0x024d763776aaa2b0,
    0x5ba95b58ae0b4c28,
    0xa38a3fb3e76977e4,
    0x3a0f187a0807c0b5,
    0xca58bc0b5ec6a041,
    0x7331c32f00b17c35,
    0xa0b1889061042f8b,
    0x6bee3de2100b945b,
    0x59e0b3e28a2a3244,
    0x79d96a9b0ec360c7,
    0xefbd9b3ac12acf1b,
    0xe94586ed2748671e,
    0xef299ecd6c8d8142,
    0x163a4cda3511e271,
    0x3d6c22c15f57b788,
    0x3d1a7a963a4c17a6,
    0x07891e3f2ab4ebba,
    0x627356d0b9a89c58,
    0x6691fb2c9a5e3175,
    0x3f6c74a3a95f53f7,
    0x03902fcf30785049,
    0xa915d973789a0ce7,
    0x6fd1fea5b7ac9c41,
    0x82be2121baa6dd00,
    0x78f7f4f145d239b5,
    0xb8e12323497ebc6f,
    0x2ba2011fc5ec366d,
    0x42a527aaab7da7a2,
    0x97ddf8dd813a50e5,
    0x838e295c03ff78b6,
    0xc6b5afefff6086e8,
    0x2932c119b586e992,
    0x3bbe672397da5d3c,
    0xd8e60a9e3291777f,
];

/// `C` at precision `prec <= STORED_PREC` from its stored limbs.
///
/// The first `n` limbs, as an integer, are `floor(C · 2^(64n − 8))`: the
/// base-2^64 expansion truncated. Shifting that right by `64n − 8 − prec`
/// bits gives `floor(C · 2^prec)` exactly (the floor of a floor by a power of
/// two is the floor of the quotient), within one ulp of `C`: `r = 1`.
fn stored(limbs: &[u64; STORED_LIMBS], prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let needed = prec
        .saturating_add(8)
        .div_ceil(64)
        .saturating_add(1)
        .min(STORED_LIMBS);
    let mut value = BigInt::zero();
    for limb in limbs.iter().take(needed) {
        value = int::add(&int::shl(&value, 64, work)?, &BigInt::from_u64(*limb), work)?;
    }
    let held = needed.saturating_mul(64).saturating_sub(8);
    let shift = held
        .checked_sub(prec)
        .ok_or_else(|| RealError::internal("a stored constant asked beyond its limbs"))?;
    Ball::from_parts(int::shr(&value, shift, work)?, BigInt::one(), prec)
}

/// π at precision `prec`.
pub fn pi(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    if prec <= STORED_PREC {
        return stored(&PI_LIMBS, prec, work);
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
        return stored(&LN2_LIMBS, prec, work);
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
        return stored(&LN10_LIMBS, prec, work);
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
