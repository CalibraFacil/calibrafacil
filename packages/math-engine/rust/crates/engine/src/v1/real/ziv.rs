//! Ziv's strategy: evaluate in a ball, round both ends, and accept only when
//! they round alike (SPEC.md, section 2.2).
//!
//! # Why accepting is correct
//!
//! RN34 is monotone (non-decreasing). If the two ends of a ball round to the
//! same `d`, every point between them rounds to `d`, the true value among
//! them (the ball contains it, `ball.rs`). Nothing about the function or the
//! size of the radius is assumed: a ball too wide to decide simply fails the
//! test.
//!
//! # Why the loop ends
//!
//! For each function the exact cases are taken out before the loop
//! (`functions.rs`); at every other exact argument the value is irrational
//! (`exp`, `log`, the trigonometric functions and their inverses are
//! transcendental at a non-zero algebraic argument, by the
//! Lindemann–Weierstrass theorem; `log10 x` is rational only when `x = 10^n`,
//! by unique factorisation: `log10 x = a/b` with `x = p/q` in lowest terms
//! gives `p^b = 10^a·q^b`, so `q = 1` and `p = 10^(a/b)`, an integer only
//! when `b` divides `a` (Gelfond–Schneider makes it transcendental, but
//! irrational is all that is needed); a power with a non-integer exponent of
//! a base that is not a perfect power is an irrational algebraic number). It
//! is therefore not a rounding boundary, which is rational, and at some
//! finite precision the ball excludes every boundary.
//! How high that precision is has no a priori bound, so the loop has a cap:
//! [`precision_cap`] bits, above which the answer is
//! [`RealError::RoundingUndecided`], never a guess.
//!
//! # Precision schedule
//!
//! The first attempt uses [`START_BITS`] plus the function's guard for its
//! argument (34 digits need 113 bits; the rest leaves the radius room to
//! grow). After an attempt fails:
//!
//! - if the ball's relative accuracy (`Ball::rel_bits`) is positive but
//!   below [`TARGET_BITS`], the ball shows how many bits were missing (a
//!   guard too small for this argument): the next attempt is aimed at
//!   exactly that, the deficit plus 32;
//! - if the ball holds zero or the step was `Imprecise`, it shows nothing
//!   reliable: the precision grows by the deficit plus 32 and at least by
//!   half;
//! - otherwise the value sits close to a boundary, and nothing in the ball
//!   says how close (its midpoint's distance to the boundary is within its
//!   radius by definition): the precision grows by half. That factor bounds
//!   the total work of the attempts by about `1/(1 − 1.5^−2) ≈ 1.8` times the
//!   last one's, and the last one at `1.5` times the precision needed.
//!
//! The precision never exceeds the cap, and the last attempt is made at the
//! cap itself. Each attempt adds at least 32 bits, so the loop makes at most
//! `(cap − start)/32 + 1` attempts, and in practice `log(cap/start)/log(1.5)`;
//! [`MAX_ATTEMPTS`] bounds it as well.

use crate::numeric::bigint::BigInt;

use super::ball::Ball;
use super::error::{Fail, Function, RealError, Step};
use super::exact::Exact;
use super::int;
use super::rn34::{self, Decimal34};
use super::work::Work;

/// The precision of the first attempt.
pub const START_BITS: usize = 144;

/// The relative accuracy, in bits, below which an undecided ball is taken
/// as too imprecise rather than as near a boundary.
pub const TARGET_BITS: i64 = 120;

/// The attempts one evaluation may make.
pub const MAX_ATTEMPTS: u32 = 64;

/// The largest adjusted decimal exponent of a rounded result.
pub const RESULT_EXPONENT_MAX: i64 = 4800;
/// The smallest adjusted decimal exponent of a rounded result.
pub const RESULT_EXPONENT_MIN: i64 = -4800;

/// `2^15949 > 10^4801` and `2^−15949 < 10^−4801`: a magnitude certainly
/// beyond either is out of range without being rounded.
const RANGE_BITS: i64 = 15949;

/// The largest precision any attempt uses: products of two balls then stay
/// below `MAX_INTERNAL_BITS` (`work.rs`).
pub const MAX_PRECISION: usize = 1 << 16;

/// The precision cap for arguments of `argument_bits` bits in total: 4096
/// bits beyond the starting precision, plus twice the argument's size (a
/// longer argument can sit closer to a boundary of its function), and never
/// above [`MAX_PRECISION`].
#[must_use]
pub fn precision_cap(start: usize, argument_bits: usize) -> usize {
    start
        .saturating_add(4096)
        .saturating_add(argument_bits.saturating_mul(2))
        .min(MAX_PRECISION)
}

/// An enclosure of a function's value: it lies in `ball · 2^exp2`.
#[derive(Clone, Debug)]
pub struct Approx {
    pub ball: Ball,
    pub exp2: i64,
}

impl Approx {
    #[must_use]
    pub fn new(ball: Ball) -> Approx {
        Approx { ball, exp2: 0 }
    }
}

/// A decided rounding, and what it took.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Decided {
    pub value: Decimal34,
    /// The attempts made: 1 when the first precision decided.
    pub attempts: u32,
    /// The precision of the attempt that decided.
    pub precision: usize,
}

/// The value is certainly beyond the result range (true) or certainly
/// inside its smallest magnitude (also an error), from bit lengths alone.
fn certainly_out_of_range(approx: &Approx, work: &mut Work) -> Result<bool, RealError> {
    let scale = approx.exp2.saturating_sub(int::i64_of(approx.ball.prec()));
    let upper = approx.ball.mag_upper(work)?;
    let lower = approx.ball.mag_lower(work)?;
    let tiny = int::i64_of(upper.bit_length()).saturating_add(scale) <= RANGE_BITS.saturating_neg();
    let huge = !lower.is_zero()
        && int::i64_of(lower.bit_length())
            .saturating_sub(1)
            .saturating_add(scale)
            >= RANGE_BITS;
    Ok(tiny || huge)
}

/// The rounding both ends of the enclosure agree on, if they do.
fn decide(approx: &Approx, work: &mut Work) -> Result<Option<Decimal34>, RealError> {
    let scale = approx.exp2.saturating_sub(int::i64_of(approx.ball.prec()));
    let (low, high) = approx.ball.ends(work)?;
    let low = rn34::round_dyadic(&low, scale, work)?;
    let high = rn34::round_dyadic(&high, scale, work)?;
    Ok((low == high).then_some(low))
}

/// Runs `evaluate` at increasing precisions until its enclosure decides
/// RN34, from `start` bits up to `cap`. `evaluate` receives the precision to
/// aim for (the relative accuracy the result should have, in bits).
pub fn ziv(
    work: &mut Work,
    function: Function,
    arguments: &[&Exact],
    start: usize,
    cap: usize,
    mut evaluate: impl FnMut(&mut Work, usize) -> Step<Approx>,
) -> Result<Decided, RealError> {
    let error_arguments = || arguments.iter().map(|x| (*x).clone()).collect::<Vec<_>>();
    let mut precision = start.min(cap);
    for attempt in 1..=MAX_ATTEMPTS {
        let rel_bits = match evaluate(work, precision) {
            Ok(approx) => {
                if certainly_out_of_range(&approx, work)? {
                    return Err(RealError::ResultRange {
                        function,
                        arguments: error_arguments(),
                    });
                }
                if let Some(value) = decide(&approx, work)? {
                    let exponent = value.adjusted_exponent();
                    if !value.is_zero()
                        && !(RESULT_EXPONENT_MIN..=RESULT_EXPONENT_MAX).contains(&exponent)
                    {
                        return Err(RealError::ResultRange {
                            function,
                            arguments: error_arguments(),
                        });
                    }
                    return Ok(Decided {
                        value,
                        attempts: attempt,
                        precision,
                    });
                }
                approx.ball.rel_bits()
            }
            Err(Fail::Imprecise) => 0,
            Err(Fail::Error(error)) => return Err(error),
        };
        let deficit = TARGET_BITS.saturating_sub(rel_bits);
        let aimed = int::usize_of(deficit).unwrap_or(0).saturating_add(32);
        let growth = if deficit > 0 && rel_bits > 0 {
            aimed
        } else if deficit > 0 {
            aimed.max(precision / 2)
        } else {
            (precision / 2).max(32)
        };
        if precision >= cap {
            break;
        }
        // The last attempt is made at the cap itself, not skipped over.
        precision = precision.saturating_add(growth).min(cap);
    }
    Err(RealError::RoundingUndecided {
        function,
        arguments: error_arguments(),
        precision_bits: cap,
    })
}

/// `2^bits`, for the callers that compare against a power of two.
pub fn pow2(bits: usize, work: &mut Work) -> Result<BigInt, RealError> {
    int::shl(&BigInt::one(), bits, work)
}
