//! The coverage factor of a bounded distribution at a coverage probability
//! `p`: what EA-4/02 M:2022 S9.14 and EURAMET cg-18 B4 prescribe when one
//! contribution of that distribution dominates the budget (the
//! `DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION` diagnostic, SPEC 5).
//!
//! # The three factors
//!
//! For a distribution symmetric about 0 on `[−a, a]` with standard deviation
//! `u`, the interval symmetric about the estimate of probability `p` is
//! `[−U, U]` with `P(|Y| <= U) = p`, and `k = U/u` (EA-4/02 M:2022 S9.5 and
//! S9.6). For the rectangular and triangular distributions it is also the
//! shortest interval of probability `p`; for the U-shaped one, whose density
//! is lowest at its centre, it is the longest, and it is the interval whose
//! factor cg-18 B4 gives (1,41 at 95 %):
//!
//! | distribution | `P(|Y| <= U)` | `u` | `k(p)` |
//! | --- | --- | --- | --- |
//! | rectangular | `U/a` | `a/√3` | `p·√3 = √(3p²)` |
//! | triangular | `1 − (1 − U/a)²` | `a/√6` | `√6·(1 − √(1 − p)) = √(6p²)/(1 + √(1 − p))` |
//! | U-shaped (arcsine) | `(2/π)·asin(U/a)` | `a/√2` | `√2·sin(πp/2) = 2√2·sin(πp/4)·cos(πp/4)` |
//!
//! (EA-4/02 S9.8 is the first row; cg-18 B4 gives 1,65, 1,90 and 1,41 at
//! 95 %, which these round to.) The second forms have no cancellation: for
//! a small `p` each is `p` times a factor near a constant.
//!
//! # Correct rounding
//!
//! Each is RN34 of its value, decided by Ziv's loop on balls (`real::ziv`):
//! the square roots of exact rationals by `Ball::sqrt`, π by
//! `real::consts::pi`, `sin` and `cos` of `πp/4 <= π/4 < 1` by
//! `kernel::sin_cos`. The balls are fixed point, so each attempt runs at the
//! precision asked plus twice the bits by which `p` is below one (the value
//! is about `p` for a small `p`, the arguments of the roots about `p²`) plus
//! a guard of 16 bits for the few operations.
//!
//! Exact cases: `√(3p²)` is `p√3`, irrational for every rational `p > 0`. The
//! triangular factor `√6 − √(6(1 − p))` equal to a rational `r` would give
//! `√6 = (6p + r²)/(2r)` (squaring `√(6(1 − p)) = √6 − r`), rational, for
//! `r ≠ 0`, and `r = 0` is `p = 0`: never rational. The U-shaped factor is
//! algebraic; it is rational only when `sin²(πp/2) = k²/2` is, and by
//! Niven's theorem on the rational values of `sin²` at rational multiples of
//! π (0, ¼, ½, ¾, 1) the only `p` in `(0, 1)` with `k` rational is `p = ½`,
//! `k = 1`, which is taken out before the loop. So the loop ends on every
//! other `p` (an irrational value is not a rounding boundary).

use crate::bigint::BigInt;
use crate::real::ball::Ball;
use crate::real::error::Step;
use crate::real::ziv::{self, Approx, START_BITS};
use crate::real::{Evaluation, Exact, Function, RealError, Work, consts, int, kernel};

/// The bounded distributions whose coverage factor is known in closed form.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Shape {
    Rectangular,
    Triangular,
    UShaped,
}

/// `k(p)` of `shape` (module documentation), `p ∈ (0, 1)`, RN34.
pub fn bounded_coverage_factor(
    shape: Shape,
    p: &Exact,
    work: &mut Work,
) -> Result<Evaluation, RealError> {
    let function = Function::CoverageFactor;
    if !p.is_positive() || p.compare(&Exact::one(), work)?.is_ge() {
        return Err(RealError::Domain {
            function,
            arguments: vec![p.clone()],
        });
    }
    let half = Exact::ratio(BigInt::one(), BigInt::from_u64(2), work)?;
    if shape == Shape::UShaped && *p == half {
        return Ok(Evaluation {
            value: Exact::one(),
            exact: true,
            attempts: 0,
            precision: 0,
        });
    }
    // The value is about `p` times a constant: with `b` the bits by which
    // `p` is below one, a fixed point of `precision + 2b + 16` bits leaves
    // the square roots (whose arguments are about `p²`, so `2b` bits short
    // of the fixed point, and halve the relative error) and the products
    // `precision + 16` bits of relative accuracy.
    let small = p
        .denominator()
        .bit_length()
        .saturating_sub(p.numerator().bit_length())
        .saturating_mul(2)
        .saturating_add(16);
    let argument_bits = p
        .numerator()
        .bit_length()
        .saturating_add(p.denominator().bit_length());
    let cap = ziv::precision_cap(START_BITS, argument_bits);
    let decided = ziv::ziv(work, function, &[p], START_BITS, cap, |work, precision| {
        evaluate(shape, p, precision.saturating_add(small), work)
    })?;
    Ok(Evaluation {
        value: decided.value.to_exact(work)?,
        exact: false,
        attempts: decided.attempts,
        precision: decided.precision,
    })
}

/// An enclosure of `k(p)` at fixed point `prec`.
fn evaluate(shape: Shape, p: &Exact, prec: usize, work: &mut Work) -> Step<Approx> {
    let (pn, pd) = (p.numerator(), p.denominator());
    let pn2 = int::mul(pn, pn, work)?;
    let pd2 = int::mul(pd, pd, work)?;
    let ball = match shape {
        Shape::Rectangular => {
            let three = int::mul(&pn2, &BigInt::from_u64(3), work)?;
            Ball::ratio(&three, &pd2, prec, work)?.sqrt(work)?
        }
        Shape::Triangular => {
            let six = int::mul(&pn2, &BigInt::from_u64(6), work)?;
            let top = Ball::ratio(&six, &pd2, prec, work)?.sqrt(work)?;
            let q = int::sub(pd, pn, work)?;
            let root_q = Ball::ratio(&q, pd, prec, work)?.sqrt(work)?;
            let bottom = Ball::one(prec, work)?.add(&root_q, work)?;
            top.div(&bottom, work)?
        }
        Shape::UShaped => {
            // a = πp/4, in (0, π/4).
            let angle = consts::pi(prec, work)?.mul_ratio(pn, &int::shl(pd, 2, work)?, work)?;
            let (sin, cos) = kernel::sin_cos(&angle, work)?;
            let root_two =
                Ball::ratio(&BigInt::from_u64(2), &BigInt::one(), prec, work)?.sqrt(work)?;
            sin.mul(&cos, work)?
                .mul(&root_two, work)?
                .mul_int(&BigInt::from_u64(2), work)?
        }
    };
    Ok(Approx::new(ball))
}
