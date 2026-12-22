//! The statistics of the 1.0 engine (SPEC.md, sections 2.2, 3 and 4.3): the
//! normal and Student's t distribution functions and quantiles, each
//! correctly rounded to 34 significant digits (RN34) at its exact arguments.
//!
//! # Functions
//!
//! | function | value |
//! | --- | --- |
//! | [`normal_cdf`]`(x)` | `Φ(x)` |
//! | [`normal_quantile`]`(p)` | `Φ⁻¹(p)`, `p ∈ (0, 1)` |
//! | [`student_t_cdf`]`(t, ν)` | `P(T <= t)`, `ν > 0` real, `None` = ∞ |
//! | [`student_t_quantile`]`(p, ν)` | the `t` with `P(T <= t) = p` |
//! | [`coverage_factor`]`(p, ν)` | the `k > 0` with `P(|T| <= k) = p` |
//! | [`student_t_inverse_2t`]`(α, ν)` | the `t` with `P(|T| > t) = α`, `α ∈ (0, 1)`, `ν` truncated to an integer `>= 1` (`TINV`) |
//!
//! Each returns an [`Evaluation`] as `real` does: `value` is RN34 of the
//! mathematical value; `exact` is true when that value is the mathematical
//! value itself (it is a decimal of at most 34 digits, proved by exact
//! arithmetic: `½`, `¼`, `¾`, `0`, `1.75`); `attempts` and `precision`
//! describe the enclosures that decided it.
//!
//! Every probability enters exactly, so `1 − p` is exact: the coverage
//! factor at `p = 0.999999999` is solved at the tail `(1 − p)/2 = 5·10^−10`
//! itself, and at `p = 10^−20` at the central half `p/2` itself; nothing is
//! lost to a subtraction from one.
//!
//! # How a digit is decided
//!
//! - A distribution function is evaluated in balls (`tail.rs`, rigorous
//!   enclosures whose derivations are given there) under Ziv's loop
//!   (`rounding.rs`): accepted when both ends of the enclosure round alike.
//! - A quantile is decided by bracketing (`quantile.rs`): the distribution
//!   function is strictly monotone, so the candidate `c` is RN34 of the
//!   quantile exactly when the function's enclosures at the two rounding
//!   boundaries around `c` lie on opposite sides of the exact probability.
//!   Those enclosures come from the search's last evaluation and two density
//!   enclosures (the density is decreasing on `t > 0`), or, when that does
//!   not decide, from evaluating the function at the boundary itself. How
//!   `c` was found (Halley's method from a binary64 start) decides nothing.
//! - Reaching the precision cap (`real::ziv::precision_cap`: 4096 bits
//!   beyond the start plus twice the arguments' size) is
//!   `ERR_ROUNDING_UNDECIDED`, never a guess.
//!
//! # Exact cases
//!
//! Detected before any approximation: `normal_cdf(0) = student_t_cdf(0, ν) =
//! ½`; every one-sided quantile at `p = ½` is `0`; at `ν = 1`, `P(T <= ±1) = ½ ± ¼`; at an even integer `ν` with `ν + t²`
//! the square of a rational, `P(T <= t)` is rational and computed exactly
//! (`exact.rs`), which also decides a quantile that falls exactly on a
//! rounding boundary there (`ν = 2`, `p = 8/9` gives `1.75`, exactly).
//!
//! Every other value at a rational argument is irrational where that is
//! proved, so Ziv's loop ends on it: for `ν = 1`, `½ + atan(t)/π` with Niven's
//! theorem; for odd `ν >= 3`, `P(T <= t) = ½ + (θ + A)/π` with `θ =
//! atan(t/√ν)` and `A` a non-zero algebraic number for `t ≠ 0`, and `θ + A =
//! rπ` would make `e^(iA) = e^(i(rπ − θ))` algebraic, which Lindemann–
//! Weierstrass forbids; for even `ν`, by the finite form (irrational unless
//! `ν + t²` is a rational square). A quantile is then irrational too (its
//! tail is a rational `p`). Where it is not proved (the normal distribution,
//! a `ν` that is not an integer) a rational value that is itself a rounding
//! boundary would reach the cap and be refused as undecided, not misrounded.
//!
//! # Limits
//!
//! - Every `ν > 0` is evaluated (`ν <= 0` is `ERR_DOMAIN`); whether a result
//!   is in range is decided from enclosures, never assumed. At a tiny `ν`
//!   most quantiles are outside it (the 95 % coverage factor is about
//!   `10^1443` at `ν = 9·10^−4` and leaves the range near `ν = 2.7·10^−4`),
//!   while those near `p = ½` and every distribution function remain.
//! - No upper limit on `ν` but the size of an exact value: the cost does not
//!   grow with `ν` (series B, the u-series of `a·ln x` and the Stirling
//!   terms are written so that `ν = 10^4000` costs about what `ν = 1000`
//!   does), and the values converge to the normal ones because they are
//!   those of `ν` exactly (at `ν >= 10^40` they agree to 34 digits with the
//!   normal quantile except within `10^−37` of a boundary).
//! - A result's adjusted exponent must be within `[−4800, 4800]`
//!   (`ERR_RESULT_RANGE`): `Φ(x)` for `x` below about `−148.4`, a Student tail
//!   below `10^−4800`, a quantile beyond `10^4800` or below `10^−4800`.
//! - A probability is an exact value, so it is at least `2^−16384` away from 0
//!   and 1; every such probability is accepted.
//! - The normalising constant `ln(R(ν/2)/√π)` is taken in closed form for an
//!   integer `ν <= 512` (`gamma::closed_log_norm`), else by Stirling's series
//!   after a shift (`gamma.rs`); either is computed once per call.
//! - The work budget (`Work`) bounds every call. Typical quantiles (`p` from
//!   0.68 to 0.9973, `ν` from 1 to 10^6 or infinite) take 0.16 to 0.56·10^6
//!   units (0.12 to 0.4 ms natively, 0.26 to 0.85 ms in WebAssembly under
//!   Node 26); a distribution function 0.05 to 0.27·10^6. The cost does not
//!   grow with `ν` up to `10^300` (0.26 to 0.62·10^6 units for a coverage
//!   factor); beyond, the integer of `ν` itself grows (`ν = 10^4000` has
//!   13 300 bits, which every exact ratio of the series carries) and the
//!   cost with it, to about 2–3·10^6 units at `10^4000`.
//!
//! # Errors
//!
//! The number layer's [`RealError`], naming the statistic with its own
//! [`Function`] variant: `ERR_DOMAIN` (a probability outside `(0, 1)`, `ν <=
//! 0`, `ν < 1` for `student_t_inverse_2t`), `ERR_RESULT_RANGE`,
//! `ERR_ROUNDING_UNDECIDED`, `ERR_WORK_EXCEEDED`, `ERR_INTERNAL`.

mod bounded;
mod convolution;
mod error;
mod estimate;
mod exact;
mod gamma;
mod quantile;
mod rounding;
mod tail;
mod tangents;
mod util;

#[cfg(test)]
mod tests;

use std::cmp::Ordering;

use crate::bigint::BigInt;
use crate::real::rn34::round_exact;
use crate::real::ziv::{self, START_BITS};
use crate::real::{Evaluation, Exact, Function, RealError, Work};

pub use bounded::{Shape, bounded_coverage_factor};
pub use convolution::{convolution_coverage, convolution_coverage_factor};
use quantile::{Solved, Target};
use rounding::{Attempt, End};
use tail::{Dist, Enclosure, Side};
use util::Pos;

fn exact_evaluation(value: Exact) -> Evaluation {
    Evaluation {
        value,
        exact: true,
        attempts: 0,
        precision: 0,
    }
}

/// RN34 of an exact value, flagged exact when it is that value.
fn rounded_exact(value: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    let rounded = round_exact(value, work)?.to_exact(work)?;
    let exact = rounded == *value;
    Ok(Evaluation {
        value: rounded,
        exact,
        attempts: 0,
        precision: 0,
    })
}

fn half(work: &mut Work) -> Result<Exact, RealError> {
    Exact::ratio(BigInt::one(), BigInt::from_u64(2), work)
}

/// The distribution for `ν` (`None`: normal); `ν <= 0` is a domain error.
fn distribution(
    function: Function,
    argument: &Exact,
    nu: Option<&Exact>,
) -> Result<Dist, RealError> {
    let Some(nu) = nu else {
        return Ok(Dist::normal());
    };
    if !nu.is_positive() {
        return Err(error::domain(function, argument, Some(nu)));
    }
    Ok(Dist::student(Pos::new(
        nu.numerator().clone(),
        nu.denominator().clone(),
    )?))
}

fn argument_bits(values: &[&Exact]) -> usize {
    values.iter().fold(0_usize, |total, x| {
        total
            .saturating_add(x.numerator().bit_length())
            .saturating_add(x.denominator().bit_length())
    })
}

fn map_end(end: End, function: Function, argument: &Exact, nu: Option<&Exact>) -> RealError {
    match end {
        End::Range => error::result_range(function, argument, nu),
        End::Undecided(precision_bits) => error::undecided(function, argument, nu, precision_bits),
        End::Real(error) => error,
    }
}

// --- distribution functions --------------------------------------------------------

/// `Φ(x)`.
pub fn normal_cdf(x: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    cdf(Function::NormalCdf, x, None, work)
}

/// `P(T <= t)` for Student's t with `ν` degrees of freedom (`None`: the
/// normal distribution).
pub fn student_t_cdf(
    t: &Exact,
    nu: Option<&Exact>,
    work: &mut Work,
) -> Result<Evaluation, RealError> {
    cdf(Function::StudentTCdf, t, nu, work)
}

fn cdf(
    function: Function,
    t: &Exact,
    nu: Option<&Exact>,
    work: &mut Work,
) -> Result<Evaluation, RealError> {
    let mut dist = distribution(function, t, nu)?;
    if t.is_zero() {
        return Ok(exact_evaluation(half(work)?));
    }
    let magnitude = Pos::new(t.numerator().abs(), t.denominator().clone())?;
    let side = if t.is_positive() {
        Side::Lower
    } else {
        Side::Upper
    };
    if let Some(nu_pos) = dist.nu().cloned() {
        // ν = 1: P(T <= ±1) = ½ ± ¼.
        if nu_pos.num.is_one() && nu_pos.den.is_one() && magnitude.num == magnitude.den {
            let quarter = Exact::ratio(
                BigInt::from_u64(if t.is_positive() { 3 } else { 1 }),
                BigInt::from_u64(4),
                work,
            )?;
            return Ok(exact_evaluation(quarter));
        }
        if let Some(h) = exact::exact_h(&nu_pos, &magnitude, work)? {
            let value = if t.is_positive() {
                half(work)?.add(&h, work)?
            } else {
                half(work)?.sub(&h, work)?
            };
            return rounded_exact(&value, work);
        }
    }
    let args = [t].into_iter().chain(nu).collect::<Vec<_>>();
    let start = START_BITS;
    let cap = ziv::precision_cap(start, argument_bits(&args));
    let decided = rounding::ziv(work, start, cap, |work, prec| {
        match tail::evaluate(&mut dist, &magnitude, side, prec, work) {
            Ok(Enclosure::Tiny) => Ok(Attempt::Range),
            Ok(Enclosure::Value(approx)) => Ok(Attempt::Value(approx)),
            Err(crate::real::error::Fail::Imprecise) => Ok(Attempt::Imprecise),
            Err(crate::real::error::Fail::Error(error)) => Err(error),
        }
    })
    .map_err(|end| map_end(end, function, t, nu))?;
    Ok(Evaluation {
        value: decided.value.to_exact(work)?,
        exact: false,
        attempts: decided.attempts,
        precision: decided.precision,
    })
}

// --- quantiles ----------------------------------------------------------------

/// `Φ⁻¹(p)`, `p ∈ (0, 1)`.
pub fn normal_quantile(p: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    one_sided(Function::NormalQuantile, p, None, work)
}

/// The `t` with `P(T <= t) = p` (`None`: normal), `p ∈ (0, 1)`.
pub fn student_t_quantile(
    p: &Exact,
    nu: Option<&Exact>,
    work: &mut Work,
) -> Result<Evaluation, RealError> {
    one_sided(Function::StudentTQuantile, p, nu, work)
}

/// The `k` with `P(|T| <= k) = p`, `p ∈ (0, 1)`: the quantile at `(1 + p)/2`,
/// solved at the exact tail `(1 − p)/2` (or the exact central half `p/2`).
pub fn coverage_factor(
    p: &Exact,
    nu: Option<&Exact>,
    work: &mut Work,
) -> Result<Evaluation, RealError> {
    let function = Function::CoverageFactor;
    check_probability(function, p, nu, work)?;
    let mut dist = distribution(function, p, nu)?;
    let tail_alpha = Exact::one().sub(p, work)?.div(&Exact::from_i64(2), work)?;
    let central = p.div(&Exact::from_i64(2), work)?;
    solve(
        function,
        p,
        nu,
        &mut dist,
        &tail_alpha,
        &central,
        false,
        work,
    )
}

/// `TINV(α, ν)`: the `t` with `P(|T| > t) = α`, `α ∈ (0, 1)` (SPEC 3), at `ν`
/// truncated towards zero to an integer of at least 1.
pub fn student_t_inverse_2t(
    alpha: &Exact,
    nu: &Exact,
    work: &mut Work,
) -> Result<Evaluation, RealError> {
    let function = Function::StudentTInverse2t;
    check_probability(function, alpha, Some(nu), work)?;
    let truncated = nu.floor(work)?;
    if truncated.compare(&Exact::one(), work)? == Ordering::Less {
        return Err(error::domain(function, alpha, Some(nu)));
    }
    let mut dist = distribution(function, alpha, Some(&truncated))?;
    let tail_alpha = alpha.div(&Exact::from_i64(2), work)?;
    let central = Exact::one()
        .sub(alpha, work)?
        .div(&Exact::from_i64(2), work)?;
    solve(
        function,
        alpha,
        Some(nu),
        &mut dist,
        &tail_alpha,
        &central,
        false,
        work,
    )
}

/// `p ∈ (0, 1)`, else `ERR_DOMAIN`.
fn check_probability(
    function: Function,
    p: &Exact,
    nu: Option<&Exact>,
    work: &mut Work,
) -> Result<(), RealError> {
    if !p.is_positive() || p.compare(&Exact::one(), work)? != Ordering::Less {
        return Err(error::domain(function, p, nu));
    }
    Ok(())
}

fn one_sided(
    function: Function,
    p: &Exact,
    nu: Option<&Exact>,
    work: &mut Work,
) -> Result<Evaluation, RealError> {
    check_probability(function, p, nu, work)?;
    let mut dist = distribution(function, p, nu)?;
    let h = half(work)?;
    let order = p.compare(&h, work)?;
    if order == Ordering::Equal {
        return Ok(exact_evaluation(Exact::zero()));
    }
    let negative = order == Ordering::Less;
    // The tail beyond |t*| and the central part up to it.
    let tail_alpha = if negative {
        p.clone()
    } else {
        Exact::one().sub(p, work)?
    };
    let central = if negative {
        h.sub(p, work)?
    } else {
        p.sub(&h, work)?
    };
    solve(
        function,
        p,
        nu,
        &mut dist,
        &tail_alpha,
        &central,
        negative,
        work,
    )
}

/// Solves at the tail `α` when `α <= ¼`, else at the central part `½ − α`
/// (given exactly, not recomputed), and signs the result.
#[allow(
    clippy::too_many_arguments,
    reason = "the statistic and its arguments travel with the target for the errors"
)]
fn solve(
    function: Function,
    argument: &Exact,
    nu: Option<&Exact>,
    dist: &mut Dist,
    tail_alpha: &Exact,
    central: &Exact,
    negative: bool,
    work: &mut Work,
) -> Result<Evaluation, RealError> {
    let quarter = Exact::ratio(BigInt::one(), BigInt::from_u64(4), work)?;
    let target = if tail_alpha.compare(&quarter, work)? == Ordering::Greater {
        Target {
            side: Side::Center,
            num: central.numerator().clone(),
            den: central.denominator().clone(),
        }
    } else {
        Target {
            side: Side::Upper,
            num: tail_alpha.numerator().clone(),
            den: tail_alpha.denominator().clone(),
        }
    };
    let mut sizes = vec![argument, tail_alpha];
    if let Some(nu) = nu {
        sizes.push(nu);
    }
    let cap = ziv::precision_cap(START_BITS, argument_bits(&sizes));
    let solved: Solved = quantile::solve(dist, &target, cap, work)
        .map_err(|end| map_end(end, function, argument, nu))?;
    let value = if negative {
        solved.value.neg(work)?
    } else {
        solved.value
    };
    Ok(Evaluation {
        value,
        exact: solved.exact,
        attempts: solved.attempts,
        precision: solved.precision,
    })
}
