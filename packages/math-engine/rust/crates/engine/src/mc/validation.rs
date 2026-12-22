//! The numerical tolerance of JCGM 101:2008 7.9.2 and the validation of a GUM
//! result of clause 8.
//!
//! ## 7.9.2
//!
//! Given the number of significant decimal digits `ndig` regarded as
//! meaningful in a value z, write z (rounded to `ndig` digits) as c x 10^l
//! with c an `ndig`-digit integer; the tolerance is delta = (1/2) 10^l. The
//! rounding is part of the definition (the standard's example 1 rounds
//! 0.0754 to 0.08 before reading c = 8, l = -2): a value that rounds up to the
//! next power of ten (9.96 with two digits is 10 = 10 x 10^0) takes the
//! exponent of the rounded form.
//!
//! ## Clause 8
//!
//! The GUM uncertainty framework gives y and an expanded uncertainty U_p, so
//! the interval [y - U_p, y + U_p]; the Monte Carlo method gives [y_low,
//! y_high], both intervals for the same coverage probability. With
//!
//! d_low = |y - U_p - y_low|, d_high = |y + U_p - y_high|
//!
//! (equations (19) and (20)) the GUM result is validated when both are no
//! larger than delta (8.1.3). The comparison is the same for a result that
//! includes second-order terms; only the (y, U_p) the caller passes differ.
//! 8.2 recommends Monte Carlo results obtained to a tolerance of delta / 5,
//! which the adaptive procedure does when asked for a `tolerance_divisor`
//! of 5.
//!
//! ## The verdict and the run's own error
//!
//! `y_low` and `y_high` are estimates, so a comparison of `d` with `delta`
//! that is close is decided by the draws: at `d = delta` a yes/no verdict is
//! a coin toss. So each endpoint is given its standard error `s` (below),
//! and the verdict has three values: `validated` when both `d + 2s <=
//! delta`, `notValidated` when either `d − 2s > delta`, and `inconclusive`
//! otherwise (some `d` within two standard errors of `delta`). The factor 2
//! is 7.9.4's own (its NOTE 6: about 95 %). With `s = 0` the verdict is the
//! test of 8.1.3 itself (`d <= delta` validated, `d > delta` not), and the
//! letter of 8.1.3 is kept as [`Validation::validated`].
//!
//! ## The standard error of an endpoint
//!
//! An endpoint is the order statistic `y_(r)` of the sorted sample of `M`
//! values, an estimate of the quantile `η` of probability `a = r/M`. The
//! number of draws below `η` is binomial, `M·a` on average with standard
//! deviation `j = √(M·a·(1 − a))`; so `η` lies between `y_(r − j)` and `y_(r +
//! j)` about as often as a normal variable lies within one standard
//! deviation, and with `f` the density at `η`, `y_(r + j) − y_(r − j) ≈
//! 2j/(M·f)` while the standard error of `y_(r)` is `√(a(1 − a)/M)/f =
//! j/(M·f)`. So `s = (y_(r + j) − y_(r − j))/2`, `j` rounded up and the ranks
//! kept inside `[1, M]`. It is formed from the very sample that gives the
//! endpoint (where the batch averages of 7.9.4 estimate a different
//! estimator), for a fixed run as for an adaptive one, and it needs no
//! density. It is an approximation, like the factor 2: what it buys is that a
//! verdict near `delta` says so.

use crate::binary64;

use super::summary::Interval;

/// 10^k as the double nearest to it for |k| <= 22 (exact quotient or product
/// of exact numbers), through the engine's `pow` beyond.
fn power_of_ten(exponent: i32) -> f64 {
    const EXACT: [f64; 23] = [
        1.0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16,
        1e17, 1e18, 1e19, 1e20, 1e21, 1e22,
    ];
    let magnitude = usize::try_from(exponent.unsigned_abs()).unwrap_or(usize::MAX);
    match EXACT.get(magnitude) {
        Some(&power) => {
            if exponent >= 0 {
                power
            } else {
                1.0 / power
            }
        }
        None => binary64::pow(10.0, f64::from(exponent)),
    }
}

/// The exponent l of 7.9.2 for `value` and `ndig` digits: the exponent of the
/// last of the `ndig` significant digits of the rounded value.
fn last_digit_exponent(magnitude: f64, ndig: u32) -> Option<i32> {
    let mut leading = binary64::f64_to_i32_exact(binary64::log10(magnitude).floor())?;
    while power_of_ten(leading) > magnitude {
        leading = leading.checked_sub(1)?;
    }
    while power_of_ten(leading.checked_add(1)?) <= magnitude {
        leading = leading.checked_add(1)?;
    }
    let digits = i32::try_from(ndig).ok()?;
    let mut exponent = leading.checked_sub(digits.checked_sub(1)?)?;
    let scaled = if exponent >= 0 {
        magnitude / power_of_ten(exponent)
    } else {
        magnitude * power_of_ten(exponent.checked_neg()?)
    };
    if binary64::round_half_up(scaled) >= power_of_ten(digits) {
        exponent = exponent.checked_add(1)?;
    }
    Some(exponent)
}

/// The numerical tolerance delta of 7.9.2 for `value` with `ndig` meaningful
/// significant digits; `None` for zero, a non-finite value, or `ndig` outside
/// 1 to 15.
#[must_use]
pub fn numerical_tolerance(value: f64, ndig: u32) -> Option<f64> {
    if !(1..=15).contains(&ndig) || !value.is_finite() || value == 0.0 {
        return None;
    }
    let exponent = last_digit_exponent(value.abs(), ndig)?;
    Some(power_of_ten(exponent) * 0.5)
}

/// A GUM result as the interval y +- U_p of one coverage probability.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct GumInterval {
    pub estimate: f64,
    pub expanded_uncertainty: f64,
}

impl GumInterval {
    #[must_use]
    pub fn new(estimate: f64, expanded_uncertainty: f64) -> GumInterval {
        GumInterval {
            estimate,
            expanded_uncertainty,
        }
    }

    /// y +- k u.
    #[must_use]
    pub fn from_coverage_factor(
        estimate: f64,
        standard_uncertainty: f64,
        coverage_factor: f64,
    ) -> GumInterval {
        GumInterval {
            estimate,
            expanded_uncertainty: coverage_factor * standard_uncertainty,
        }
    }

    #[must_use]
    pub fn low(&self) -> f64 {
        self.estimate - self.expanded_uncertainty
    }

    #[must_use]
    pub fn high(&self) -> f64 {
        self.estimate + self.expanded_uncertainty
    }
}

/// The three-valued verdict (module documentation).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Verdict {
    Validated,
    NotValidated,
    Inconclusive,
}

impl Verdict {
    /// The verdict's name in a response.
    #[must_use]
    pub fn as_str(self) -> &'static str {
        match self {
            Verdict::Validated => "validated",
            Verdict::NotValidated => "notValidated",
            Verdict::Inconclusive => "inconclusive",
        }
    }
}

/// The outcome of comparing a GUM interval with a Monte Carlo interval.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Validation {
    pub delta: f64,
    pub d_low: f64,
    pub d_high: f64,
    /// The standard errors of the two Monte Carlo endpoints, which are those
    /// of `d_low` and `d_high` (the GUM endpoints are not random).
    pub standard_error_low: f64,
    pub standard_error_high: f64,
    /// `d_low <= delta && d_high <= delta`: 8.1.3 to the letter.
    pub validated: bool,
    /// The verdict with the run's own error taken into account.
    pub verdict: Verdict,
}

/// Equations (19) and (20) and the test of 8.1.3, with no allowance for the
/// run's error.
#[must_use]
pub fn validate_gum_interval(gum: GumInterval, monte_carlo: &Interval, delta: f64) -> Validation {
    validate_with_errors(gum, monte_carlo, delta, 0.0, 0.0)
}

/// Equations (19) and (20), the test of 8.1.3 and the three-valued verdict
/// for endpoints with standard errors `standard_error_low` and
/// `standard_error_high` (module documentation).
#[must_use]
pub fn validate_with_errors(
    gum: GumInterval,
    monte_carlo: &Interval,
    delta: f64,
    standard_error_low: f64,
    standard_error_high: f64,
) -> Validation {
    let d_low = (gum.low() - monte_carlo.low).abs();
    let d_high = (gum.high() - monte_carlo.high).abs();
    let ends = [(d_low, standard_error_low), (d_high, standard_error_high)];
    let verdict = if ends.iter().any(|(d, s)| *d - 2.0 * s > delta) {
        Verdict::NotValidated
    } else if ends.iter().all(|(d, s)| *d + 2.0 * s <= delta) {
        Verdict::Validated
    } else {
        Verdict::Inconclusive
    };
    Validation {
        delta,
        d_low,
        d_high,
        standard_error_low,
        standard_error_high,
        validated: d_low <= delta && d_high <= delta,
        verdict,
    }
}

/// The standard error of the order statistic of rank `rank` (from 1) of the
/// sorted sample `sorted` (module documentation); `None` for a rank outside
/// the sample.
#[must_use]
pub fn order_statistic_standard_error(sorted: &[f64], rank: u64) -> Option<f64> {
    let count = u64::try_from(sorted.len()).ok()?;
    if rank == 0 || rank > count {
        return None;
    }
    let m = binary64::u64_to_f64(count);
    let a = binary64::u64_to_f64(rank) / m;
    // j <= √(M/4) <= 2^12.5 for M <= 2^25: exact in binary64 and in u64.
    let j = binary64::f64_to_u64_exact((m * a * (1.0 - a)).sqrt().ceil())?;
    let low = rank.saturating_sub(j).max(1);
    let high = rank.saturating_add(j).min(count);
    let at = |r: u64| -> Option<f64> {
        sorted
            .get(usize::try_from(r.checked_sub(1)?).ok()?)
            .copied()
    };
    Some((at(high)? - at(low)?) / 2.0)
}

/// Which Monte Carlo interval the GUM interval is compared with: the
/// probabilistically symmetric one (the standard's additive examples) or the
/// shortest one (its mass calibration, comparison loss and gauge block
/// examples).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum IntervalKind {
    ProbabilisticallySymmetric,
    Shortest,
}

/// What to validate, when a run is asked to.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ValidationRequest {
    /// The number of meaningful significant digits of u(y) that fixes delta.
    pub ndig: u32,
    pub interval: IntervalKind,
    /// The GUM uncertainty framework result (first order).
    pub gum: Option<GumInterval>,
    /// The GUM result with second-order terms, y_2 +- k u_2.
    pub second_order: Option<GumInterval>,
}

/// The validation of a run.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ValidationReport {
    pub ndig: u32,
    pub interval: IntervalKind,
    /// delta of 7.9.2 for the run's u(y); `None` when u(y) is zero.
    pub delta: Option<f64>,
    /// The Monte Carlo interval the comparisons are made with, and the
    /// standard errors of its two endpoints (module documentation), for a
    /// caller that makes the comparison itself in exact arithmetic.
    pub interval_low: f64,
    pub interval_high: f64,
    pub standard_error_low: f64,
    pub standard_error_high: f64,
    pub gum: Option<Validation>,
    pub second_order: Option<Validation>,
}

#[cfg(test)]
mod tests;
