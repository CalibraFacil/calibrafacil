//! Small pieces shared by the evaluators: positive rationals as pairs of
//! integers, operations on balls that `v1::real::ball` does not have, and the
//! conversions between big numbers and binary64 used for estimates.
//!
//! # Binary64 here
//!
//! The functions at the end of this file turn integers and balls into
//! binary64 logarithms and back. They are used for two things only: to choose
//! which rigorous method evaluates a value (the choice changes the cost, never
//! the result, because every method returns an enclosure of the same number)
//! and to produce the starting points of the quantile search (which are then
//! verified by enclosures). They use the engine's own `elementary` functions,
//! so even those choices are the same on every platform.

use crate::numeric::bigint::BigInt;
use crate::numeric::elementary;
use crate::v1::real::ball::Ball;
use crate::v1::real::ziv::Approx;
use crate::v1::real::{RealError, Work, int};

use super::error::internal;

/// `ln 2` in binary64 (for estimates only).
pub(super) const LN_2: f64 = core::f64::consts::LN_2;

/// A positive rational `num / den`, both parts positive; not necessarily in
/// lowest terms (it is only ever an argument of ratios).
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct Pos {
    pub num: BigInt,
    pub den: BigInt,
}

impl Pos {
    pub fn new(num: BigInt, den: BigInt) -> Result<Pos, RealError> {
        if !num.is_positive() || !den.is_positive() {
            return Err(internal("a positive rational that is not positive"));
        }
        Ok(Pos { num, den })
    }

    /// Its natural logarithm in binary64 (for estimates).
    pub fn ln(&self) -> f64 {
        ln_big(&self.num) - ln_big(&self.den)
    }
}

/// A series stops when its term's midpoint has at most this many bits (64
/// ulps), as in `v1::real::kernel`.
pub(super) const SMALL_BITS: usize = 6;

pub(super) fn is_small(ball: &Ball) -> bool {
    ball.mid().bit_length() <= SMALL_BITS
}

/// `2^bits`.
pub(super) fn pow2(bits: usize, work: &mut Work) -> Result<BigInt, RealError> {
    int::shl(&BigInt::one(), bits, work)
}

/// An integer at least `m·a/b` for `m >= 0`, `a >= 0`, `b > 0`: `⌊m·a/b⌋ + 1`.
pub(super) fn ceil_ratio(
    m: &BigInt,
    a: &BigInt,
    b: &BigInt,
    work: &mut Work,
) -> Result<BigInt, RealError> {
    let product = int::mul(m, a, work)?;
    int::add(&int::div(&product, b, work)?, &BigInt::one(), work)
}

/// The smallest ball containing two balls of the same precision: with `lo`
/// and `hi` the lowest and highest end of either, `m = ⌊(lo + hi)/2⌋` and
/// `r = hi − m`, which is at least `m − lo` because the floor only lowers
/// `m`. Both balls, and every value between them, are inside `[m − r, m + r]`.
pub(super) fn hull(a: &Ball, b: &Ball, work: &mut Work) -> Result<Ball, RealError> {
    if a.prec() != b.prec() {
        return Err(internal("the hull of balls of different precisions"));
    }
    let (a_lo, a_hi) = a.ends(work)?;
    let (b_lo, b_hi) = b.ends(work)?;
    let lo = if int::compare(&a_lo, &b_lo, work)?.is_lt() {
        a_lo
    } else {
        b_lo
    };
    let hi = if int::compare(&a_hi, &b_hi, work)?.is_gt() {
        a_hi
    } else {
        b_hi
    };
    let mid = int::shr(&int::add(&lo, &hi, work)?, 1, work)?;
    let rad = int::sub(&hi, &mid, work)?;
    Ball::from_parts(mid, rad, a.prec())
}

/// `ln(num/den)` for positive integers by `kernel::ln_ratio`, always on a
/// ratio of at least one: `ln(num/den) = −ln(den/num)` when `num < den`.
/// `kernel::ln_ratio` above its refinement threshold multiplies the ratio
/// into the mantissa of `e^−y` before scaling it by `2^k`, so for a ratio far
/// below one (`2^−2271` at 684 bits) the product underflows and every
/// attempt is `Imprecise`; its reciprocal has no such step.
pub(super) fn ln_ratio(
    num: &BigInt,
    den: &BigInt,
    prec: usize,
    work: &mut Work,
) -> crate::v1::real::error::Step<Ball> {
    if int::compare(num, den, work)?.is_lt() {
        return Ok(crate::v1::real::kernel::ln_ratio(den, num, prec, work)?.neg());
    }
    crate::v1::real::kernel::ln_ratio(num, den, prec, work)
}

/// An enclosure `ball·2^exp2` as a fixed-point ball at precision `prec`.
///
/// The value is `m·2^(exp2 − p)`; relabelling the ball to `prec` bits
/// (`Ball::with_prec`, containment kept) and multiplying or dividing it by
/// `2^|exp2|` (`scale_up` is exact, `scale_down` widens by its truncation)
/// keeps the containment property.
pub(super) fn to_fixed(approx: &Approx, prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let ball = approx.ball.with_prec(prec, work)?;
    let shift = usize::try_from(approx.exp2.unsigned_abs())
        .map_err(|_| internal("a binary exponent beyond usize"))?;
    if approx.exp2 >= 0 {
        if shift > prec.saturating_add(64) {
            return Err(internal("a fixed-point value far above one"));
        }
        ball.scale_up(shift, work)
    } else {
        ball.scale_down(shift, work)
    }
}

/// An integer at least as large as every value of the ball, in its own units
/// (`⌊(m + r)/2^p⌋ + 1`), saturated to `i64`.
pub(super) fn upper_integer(ball: &Ball, work: &mut Work) -> Result<i64, RealError> {
    let (_, hi) = ball.ends(work)?;
    let floor = int::shr(&hi, ball.prec(), work)?;
    Ok(signed_i64(&floor).saturating_add(1))
}

/// An integer at most as large as every value of the ball (`⌊(m − r)/2^p⌋`).
pub(super) fn lower_integer(ball: &Ball, work: &mut Work) -> Result<i64, RealError> {
    let (lo, _) = ball.ends(work)?;
    let floor = int::shr(&lo, ball.prec(), work)?;
    Ok(signed_i64(&floor))
}

/// The value as an `i64`, saturated.
pub(super) fn signed_i64(n: &BigInt) -> i64 {
    int::to_i64(n).unwrap_or(if n.is_negative() { i64::MIN } else { i64::MAX })
}

/// `n` as a big integer.
pub(super) fn big(n: usize) -> BigInt {
    int::of_usize(n)
}

/// `a·b + c` for loop indices, as a big integer (`None` on overflow).
pub(super) fn index(a: usize, b: usize, c: usize) -> Result<BigInt, RealError> {
    a.checked_mul(b)
        .and_then(|p| p.checked_add(c))
        .map(big)
        .ok_or_else(|| internal("a series index overflows"))
}

// --- binary64 estimates --------------------------------------------------------

/// `n` as a binary64 when `n < 2^53`, through two 32-bit halves.
fn small_f64(n: u64) -> f64 {
    let high = u32::try_from(n.checked_shr(32).unwrap_or(0)).unwrap_or(u32::MAX);
    let low = u32::try_from(n & 0xffff_ffff).unwrap_or(u32::MAX);
    f64::from(high) * 4_294_967_296.0 + f64::from(low)
}

/// A `usize` (a bit count) as a binary64.
pub(super) fn usize_f64(n: usize) -> f64 {
    small_f64(u64::try_from(n).unwrap_or(u64::MAX))
}

/// An `i64` (a bit count) as a binary64.
pub(super) fn i64_f64(n: i64) -> f64 {
    let magnitude = small_f64(n.unsigned_abs());
    if n < 0 { -magnitude } else { magnitude }
}

/// `ln |n|` in binary64 from the top 53 bits and the bit length; `-inf` for
/// zero.
pub(super) fn ln_big(n: &BigInt) -> f64 {
    let bits = n.bit_length();
    if bits == 0 {
        return f64::NEG_INFINITY;
    }
    let shift = bits.saturating_sub(53);
    let top = n.abs().shr(shift).to_u64().unwrap_or(u64::MAX);
    elementary::log(small_f64(top)) + usize_f64(shift) * LN_2
}

/// `ln` of the value of a ball's midpoint, `m·2^(exp2 − p)`, for `m > 0`.
pub(super) fn ln_ball_mid(ball: &Ball, exp2: i64) -> f64 {
    ln_big(ball.mid()) + (i64_f64(exp2) - usize_f64(ball.prec())) * LN_2
}

/// The midpoint of a ball as a binary64 (`m·2^−p`, not overflowing for the
/// small values it is used on).
pub(super) fn ball_f64(ball: &Ball) -> f64 {
    let m = ball.mid();
    if m.is_zero() {
        return 0.0;
    }
    let magnitude = elementary::exp(ln_ball_mid(&ball_abs(ball), 0));
    if m.is_negative() {
        -magnitude
    } else {
        magnitude
    }
}

fn ball_abs(ball: &Ball) -> Ball {
    if ball.mid().is_negative() {
        ball.neg()
    } else {
        ball.clone()
    }
}

/// `√x` in binary64 through the engine's own `pow`.
pub(super) fn sqrt_f64(x: f64) -> f64 {
    elementary::pow(x, 0.5)
}

/// A positive finite binary64 as `m·2^e` exactly: the mantissa with its
/// hidden bit, and the exponent. `None` for zero, subnormals, infinities and
/// NaN.
pub(super) fn dyadic_of(x: f64) -> Option<(BigInt, i64)> {
    if x.is_nan() || x <= 0.0 || !x.is_finite() {
        return None;
    }
    let bits = x.to_bits();
    let field = bits.checked_shr(52).unwrap_or(0) & 0x7ff;
    if field == 0 {
        return None;
    }
    let mantissa = (bits & 0x000f_ffff_ffff_ffff) | 0x0010_0000_0000_0000;
    let exponent = i64::try_from(field).ok()?.checked_sub(1075)?;
    Some((BigInt::from_u64(mantissa), exponent))
}

/// `⌈x⌉` of a binary64 as a `usize`, 0 for anything not positive or NaN,
/// saturated above (for guard-bit estimates).
pub(super) fn usize_of_f64(x: f64) -> usize {
    if x.is_nan() || x <= 0.0 {
        return 0;
    }
    if x >= 1.0e15 {
        return usize::MAX;
    }
    let Some((m, e)) = dyadic_of(x) else {
        return 1;
    };
    let shift = usize::try_from(e.unsigned_abs()).unwrap_or(usize::MAX);
    let value = if e >= 0 {
        m.shl(shift)
    } else {
        // ⌈m / 2^shift⌉.
        let floor = m.shr(shift);
        if floor.shl(shift) == m {
            floor
        } else {
            floor.add(&BigInt::one())
        }
    };
    value
        .to_u64()
        .and_then(|v| usize::try_from(v).ok())
        .unwrap_or(usize::MAX)
}
