//! Ziv's loop for the distribution functions, and the comparison of an
//! enclosure with an exact probability for the quantiles.
//!
//! The loop is `v1::real::ziv`'s, with the same precision schedule and cap
//! (`ziv::precision_cap`), restated here because that one reports its
//! errors with `v1::real::Function`, which has no statistics. Accepting a
//! rounding is correct for the reason given there: RN34 is monotone, so when
//! both ends of an enclosure round alike, so does the true value inside it.

use std::cmp::Ordering;

use crate::numeric::bigint::BigInt;
use crate::v1::real::rn34::{self, Decimal34};
use crate::v1::real::ziv::{
    Approx, MAX_ATTEMPTS, RESULT_EXPONENT_MAX, RESULT_EXPONENT_MIN, TARGET_BITS,
};
use crate::v1::real::{RealError, Work, int};

/// Why a loop stopped without a value.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) enum End {
    /// The value is certainly outside the result range.
    Range,
    /// The cap was reached; the precision of the last attempt.
    Undecided(usize),
    Real(RealError),
}

impl From<RealError> for End {
    fn from(error: RealError) -> End {
        End::Real(error)
    }
}

/// What one attempt gave.
pub(super) enum Attempt {
    Value(Approx),
    /// Retry at a higher precision.
    Imprecise,
    /// The value is certainly outside the result range.
    Range,
}

/// A decided rounding.
#[derive(Clone, Debug)]
pub(super) struct Decided {
    pub value: Decimal34,
    pub attempts: u32,
    pub precision: usize,
}

/// `2^15949 > 10^4801`: a magnitude certainly beyond, or certainly inside
/// `2^−15949`, is out of range (as in `v1::real::ziv`).
const RANGE_BITS: i64 = 15949;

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

fn decide(approx: &Approx, work: &mut Work) -> Result<Option<Decimal34>, RealError> {
    let scale = approx.exp2.saturating_sub(int::i64_of(approx.ball.prec()));
    let (low, high) = approx.ball.ends(work)?;
    let low = rn34::round_dyadic(&low, scale, work)?;
    let high = rn34::round_dyadic(&high, scale, work)?;
    Ok((low == high).then_some(low))
}

/// The next precision after an attempt that did not decide (`v1::real::ziv`).
pub(super) fn grow(precision: usize, rel_bits: i64) -> usize {
    let deficit = TARGET_BITS.saturating_sub(rel_bits);
    let growth = if deficit > 0 {
        int::usize_of(deficit)
            .unwrap_or(0)
            .saturating_add(32)
            .max(precision / 4)
    } else {
        (precision / 2).max(32)
    };
    precision.saturating_add(growth)
}

/// Ziv's loop from `start` to `cap` bits.
pub(super) fn ziv(
    work: &mut Work,
    start: usize,
    cap: usize,
    mut evaluate: impl FnMut(&mut Work, usize) -> Result<Attempt, RealError>,
) -> Result<Decided, End> {
    let mut precision = start.min(cap);
    for attempt in 1..=MAX_ATTEMPTS {
        let rel_bits = match evaluate(work, precision)? {
            Attempt::Range => return Err(End::Range),
            Attempt::Imprecise => 0,
            Attempt::Value(approx) => {
                if certainly_out_of_range(&approx, work)? {
                    return Err(End::Range);
                }
                if let Some(value) = decide(&approx, work)? {
                    let exponent = value.adjusted_exponent();
                    if !value.is_zero()
                        && !(RESULT_EXPONENT_MIN..=RESULT_EXPONENT_MAX).contains(&exponent)
                    {
                        return Err(End::Range);
                    }
                    return Ok(Decided {
                        value,
                        attempts: attempt,
                        precision,
                    });
                }
                approx.ball.rel_bits()
            }
        };
        if precision >= cap {
            break;
        }
        precision = grow(precision, rel_bits).min(cap);
    }
    Err(End::Undecided(cap))
}

/// How the enclosed value compares with `num/den > 0`: `Some` when every
/// value of the enclosure is on the same side, `None` when it straddles.
pub(super) fn compare(
    approx: &Approx,
    num: &BigInt,
    den: &BigInt,
    work: &mut Work,
) -> Result<Option<Ordering>, RealError> {
    let (low, high) = approx.ball.ends(work)?;
    let scale = approx.exp2.saturating_sub(int::i64_of(approx.ball.prec()));
    if side(&low, scale, num, den, work)? == Ordering::Greater {
        return Ok(Some(Ordering::Greater));
    }
    if side(&high, scale, num, den, work)? == Ordering::Less {
        return Ok(Some(Ordering::Less));
    }
    Ok(None)
}

/// `end·2^scale` against `num/den`, exactly.
fn side(
    end: &BigInt,
    scale: i64,
    num: &BigInt,
    den: &BigInt,
    work: &mut Work,
) -> Result<Ordering, RealError> {
    let shift = usize::try_from(scale.unsigned_abs()).map_err(|_| RealError::Internal {
        what: "a binary scale beyond usize",
    })?;
    let left = int::mul(end, den, work)?;
    if scale >= 0 {
        int::compare(&int::shl(&left, shift, work)?, num, work)
    } else {
        int::compare(&left, &int::shl(num, shift, work)?, work)
    }
}
