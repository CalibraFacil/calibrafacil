//! Exact integer roots: whether `n` is a perfect `k`-th power, and its root.
//!
//! `x ^ (a/b)` is exact when the base's numerator and denominator are perfect
//! `b`-th powers (SPEC 2.2), and that must be decided before any
//! approximation. The root is found by approximating it in a ball, taking
//! the integer nearest the ball's midpoint, and checking `candidate^k = n`
//! exactly. The ball is made narrow enough (radius below 1/4) that, if `n`
//! has an integer root, the root is that nearest integer; the final check
//! makes the answer exact either way.

use crate::numeric::bigint::BigInt;

use super::ball::Ball;
use super::error::{Fail, RealError};
use super::int;
use super::kernel;
use super::work::Work;

/// The `k`-th root of `n >= 0` when `n` is a perfect `k`-th power, `k >= 1`.
pub fn exact_root(n: &BigInt, k: usize, work: &mut Work) -> Result<Option<BigInt>, RealError> {
    if n.is_negative() || k == 0 {
        return Err(RealError::internal(
            "a root of a negative integer or of order zero",
        ));
    }
    if n.is_zero() || n.is_one() || k == 1 {
        return Ok(Some(n.clone()));
    }
    let bits = n.bit_length();
    // n >= 2 and k >= bits(n) > log2(n): the root would lie in (1, 2).
    if k >= bits {
        return Ok(None);
    }
    let candidate = if k == 2 {
        int::sqrt_floor(n, work)?
    } else {
        let Some(candidate) = approximate_root(n, k, work)? else {
            return Err(RealError::internal(
                "an integer root that the balls could not isolate",
            ));
        };
        candidate
    };
    let power = int::pow(&candidate, k, work)?;
    Ok((power == *n).then_some(candidate))
}

/// The integer nearest `n^(1/k)` from a ball of radius below 1/4, computed
/// as `exp(ln(n)/k)`; `None` if four precisions, each twice the last, did
/// not give one that narrow.
fn approximate_root(n: &BigInt, k: usize, work: &mut Work) -> Result<Option<BigInt>, RealError> {
    let root_bits = n.bit_length().checked_div(k).unwrap_or(0).saturating_add(1);
    let mut prec = root_bits.saturating_add(24);
    let quarter_bits: i64 = -2;
    for _ in 0..4 {
        let attempt = (|| -> Result<Option<BigInt>, Fail> {
            let log = kernel::ln_ratio(n, &BigInt::one(), prec, work)?;
            let scaled = log.mul_ratio(&BigInt::one(), &int::of_usize(k), work)?;
            let (ball, exp2) = kernel::exp_ball(&scaled, work)?;
            // The root lies in ball · 2^exp2: as a fixed-point ball, at
            // precision prec − exp2.
            let shift = int::i64_of(ball.prec()).saturating_sub(exp2);
            let ball = if shift >= 0 {
                Ball::from_parts(
                    ball.mid().clone(),
                    ball.rad().clone(),
                    int::usize_of(shift).ok_or_else(|| RealError::internal("a negative shift"))?,
                )?
            } else {
                let up = int::usize_of(shift.saturating_neg())
                    .ok_or_else(|| RealError::internal("a negative shift"))?;
                Ball::from_parts(
                    int::shl(ball.mid(), up, work)?,
                    int::shl(ball.rad(), up, work)?,
                    0,
                )?
            };
            // radius < 2^(prec_of_ball − 2) means below a quarter.
            let narrow = int::i64_of(ball.rad().bit_length())
                <= int::i64_of(ball.prec()).saturating_add(quarter_bits);
            if !narrow {
                return Ok(None);
            }
            Ok(Some(ball.nearest_integer(work)?))
        })();
        match attempt {
            Ok(Some(candidate)) => return Ok(Some(candidate)),
            Ok(None) | Err(Fail::Imprecise) => prec = prec.saturating_mul(2),
            Err(Fail::Error(error)) => return Err(error),
        }
    }
    Ok(None)
}
