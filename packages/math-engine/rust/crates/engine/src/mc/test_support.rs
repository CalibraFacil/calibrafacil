//! Shared by the tests of the module: reference distribution functions and the
//! goodness-of-fit statistics.
//!
//! The thresholds are the 0.999 quantiles of the *asymptotic* null distributions
//! (the samples have 10^6 points, where the asymptotics are exact to the digits
//! used), so a correct sampler fails one test in a thousand, at fixed seeds
//! deterministically: a failure is investigated, never re-seeded.
//!
//! * Kolmogorov-Smirnov: sqrt(n) D_n < 1.9495 (`scipy.stats.kstwobign.isf(0.001)`);
//! * Anderson-Darling, a specified distribution: A^2 < 5.97 (the 0.999 quantile
//!   of the limiting distribution, 5.967, by the formula of Marsaglia and
//!   Marsaglia, "Evaluating the Anderson-Darling distribution", J. Stat.
//!   Software 9(2), 2004, rounded up), which weighs the tails that
//!   Kolmogorov-Smirnov barely sees.

use std::f64::consts::{FRAC_1_SQRT_2, PI};

use crate::binary64;

use super::distribution::{Distribution, InputSpec, Sampler};
use super::model::McModel;
use super::philox::Stream;
use super::probability::Probability;
use super::summary::{Compensated, moments};

pub(crate) const KOLMOGOROV_SMIRNOV_THRESHOLD: f64 = 1.9495;
pub(crate) const ANDERSON_DARLING_THRESHOLD: f64 = 5.97;

fn erf_series(x: f64) -> f64 {
    let two_x_squared = 2.0 * x * x;
    let mut term = x;
    let mut sum = x;
    for n in 1..200_u32 {
        term *= two_x_squared / (2.0 * f64::from(n) + 1.0);
        let next = sum + term;
        if next == sum {
            break;
        }
        sum = next;
    }
    2.0 / PI.sqrt() * binary64::exp(-x * x) * sum
}

fn erfc_continued_fraction(x: f64) -> f64 {
    let mut fraction = x;
    let mut c = x;
    let mut d = 0.0;
    for n in 1..300_u32 {
        let numerator = f64::from(n) / 2.0;
        d = 1.0 / (x + numerator * d);
        c = x + numerator / c;
        let delta = c * d;
        fraction *= delta;
        if (delta - 1.0).abs() <= f64::EPSILON {
            break;
        }
    }
    binary64::exp(-x * x) / (PI.sqrt() * fraction)
}

/// erfc(x), A&S 7.1.6 below 2 and 7.1.14 from 2 (about 1e-14 relative).
pub(crate) fn erfc(x: f64) -> f64 {
    if x < 0.0 {
        2.0 - erfc(-x)
    } else if x < 2.0 {
        1.0 - erf_series(x)
    } else {
        erfc_continued_fraction(x)
    }
}

pub(crate) fn normal_cdf(z: f64) -> f64 {
    0.5 * erfc(-z * FRAC_1_SQRT_2)
}

pub(crate) fn normal_sf(z: f64) -> f64 {
    0.5 * erfc(z * FRAC_1_SQRT_2)
}

/// A reference distribution: its distribution function F and survival
/// function S = 1 - F, each accurate where it is small.
pub(crate) struct Reference {
    pub(crate) cdf: Box<dyn Fn(f64) -> f64>,
    pub(crate) sf: Box<dyn Fn(f64) -> f64>,
}

pub(crate) fn uniform_reference(lower: f64, upper: f64) -> Reference {
    let width = upper - lower;
    Reference {
        cdf: Box::new(move |x| unit((x - lower) / width)),
        sf: Box::new(move |x| unit((upper - x) / width)),
    }
}

fn unit(x: f64) -> f64 {
    binary64::min(binary64::max(x, 0.0), 1.0)
}

fn within_one(x: f64) -> f64 {
    binary64::min(binary64::max(x, -1.0), 1.0)
}

pub(crate) fn triangular_reference(lower: f64, upper: f64) -> Reference {
    let half = (upper - lower) / 2.0;
    let center = lower + half;
    let lower_tail = move |x: f64| {
        let t = (x - lower) / half;
        0.5 * t * t
    };
    let upper_tail = move |x: f64| {
        let t = (upper - x) / half;
        0.5 * t * t
    };
    Reference {
        cdf: Box::new(move |x| {
            if x <= center {
                lower_tail(x)
            } else {
                1.0 - upper_tail(x)
            }
        }),
        sf: Box::new(move |x| {
            if x >= center {
                upper_tail(x)
            } else {
                1.0 - lower_tail(x)
            }
        }),
    }
}

/// The arc sine distribution of limits a and b: F = acos(-z) / pi with
/// z = (2x - a - b) / (b - a).
pub(crate) fn arcsine_reference(lower: f64, upper: f64) -> Reference {
    let center = (lower + upper) / 2.0;
    let half = (upper - lower) / 2.0;
    Reference {
        cdf: Box::new(move |x| binary64::acos(-within_one((x - center) / half)) / PI),
        sf: Box::new(move |x| binary64::acos(within_one((x - center) / half)) / PI),
    }
}

pub(crate) fn normal_reference(mean: f64, standard_deviation: f64) -> Reference {
    Reference {
        cdf: Box::new(move |x| normal_cdf((x - mean) / standard_deviation)),
        sf: Box::new(move |x| normal_sf((x - mean) / standard_deviation)),
    }
}

/// The trapezoidal distribution of JCGM 101 6.4.4: x = a + (b - a)/2 s with s
/// the sum of rectangular variables on [0, 1 + beta] and [0, 1 - beta]; for
/// beta < 1.
pub(crate) fn trapezoid_reference(lower: f64, upper: f64, beta: f64) -> Reference {
    let half = (upper - lower) / 2.0;
    let rise = 1.0 - beta;
    let plateau_end = 1.0 + beta;
    let area = 2.0 * (1.0 - beta * beta);
    let cdf_of_s = move |s: f64| {
        if s <= 0.0 {
            0.0
        } else if s <= rise {
            s * s / area
        } else if s <= plateau_end {
            rise * rise / area + (s - rise) / plateau_end
        } else if s < 2.0 {
            1.0 - (2.0 - s) * (2.0 - s) / area
        } else {
            1.0
        }
    };
    let sf_of_s = move |s: f64| {
        if s >= 2.0 {
            0.0
        } else if s >= plateau_end {
            (2.0 - s) * (2.0 - s) / area
        } else if s >= rise {
            1.0 - (rise * rise / area + (s - rise) / plateau_end)
        } else if s > 0.0 {
            1.0 - s * s / area
        } else {
            1.0
        }
    };
    Reference {
        cdf: Box::new(move |x| cdf_of_s((x - lower) / half)),
        sf: Box::new(move |x| sf_of_s((x - lower) / half)),
    }
}

/// The curvilinear trapezoid CTrap(a, b, d) of JCGM 101 6.4.3, from the
/// density (3) integrated in closed form: with u = x - (a + b)/2, w = (b - a)/2,
/// c = w + d and s = |u|, the half-density g0 = ln(c / (w - d)) / (4 d) is the
/// plateau and the flank integrates as s ln(c / s) + s.
pub(crate) fn curvilinear_trapezoid_reference(lower: f64, upper: f64, d: f64) -> Reference {
    let w = (upper - lower) / 2.0;
    let c = w + d;
    let center = (lower + upper) / 2.0;
    let plateau = binary64::log(c / (w - d)) / (4.0 * d);
    let half_probability = move |s: f64| -> f64 {
        if s <= w - d {
            plateau * s
        } else if s < c {
            let flank = |t: f64| t * binary64::log(c / t) + t;
            plateau * (w - d) + (flank(s) - flank(w - d)) / (4.0 * d)
        } else {
            0.5
        }
    };
    Reference {
        cdf: Box::new(move |x| {
            let u = x - center;
            if u >= 0.0 {
                0.5 + half_probability(u)
            } else {
                0.5 - half_probability(-u)
            }
        }),
        sf: Box::new(move |x| {
            let u = x - center;
            if u >= 0.0 {
                0.5 - half_probability(u)
            } else {
                0.5 + half_probability(-u)
            }
        }),
    }
}

/// The Cauchy distribution, t with one degree of freedom.
pub(crate) fn student_t1_reference(location: f64, scale: f64) -> Reference {
    Reference {
        cdf: Box::new(move |x| {
            let t = (x - location) / scale;
            if t < 0.0 {
                binary64::atan(1.0 / -t) / PI
            } else {
                1.0 - binary64::atan(1.0 / t) / PI
            }
        }),
        sf: Box::new(move |x| {
            let t = (x - location) / scale;
            if t > 0.0 {
                binary64::atan(1.0 / t) / PI
            } else {
                1.0 - binary64::atan(1.0 / -t) / PI
            }
        }),
    }
}

/// t with two degrees of freedom: F = 1/2 + t / (2 sqrt(2 + t^2)).
pub(crate) fn student_t2_reference(location: f64, scale: f64) -> Reference {
    let tail = |t: f64| {
        let root = (2.0 + t * t).sqrt();
        1.0 / (root * (root + t))
    };
    Reference {
        cdf: Box::new(move |x| {
            let t = (x - location) / scale;
            if t < 0.0 { tail(-t) } else { 1.0 - tail(t) }
        }),
        sf: Box::new(move |x| {
            let t = (x - location) / scale;
            if t > 0.0 { tail(t) } else { 1.0 - tail(-t) }
        }),
    }
}

/// t from the two-tailed probability of `super::student` (the continued
/// fraction of the incomplete beta function, in logs), which the tests check
/// against the closed forms for nu = 1, 2 and 4 and the samplers do not use.
pub(crate) fn student_t_reference(location: f64, scale: f64, nu: f64) -> Reference {
    let lower = move |z: f64| {
        if z.is_nan() {
            f64::NAN
        } else if z == 0.0 {
            0.5
        } else if z < 0.0 {
            0.5 * super::student::two_tailed_probability(-z, nu)
        } else {
            1.0 - 0.5 * super::student::two_tailed_probability(z, nu)
        }
    };
    Reference {
        cdf: Box::new(move |x| lower((x - location) / scale)),
        sf: Box::new(move |x| lower(-(x - location) / scale)),
    }
}

/// The Kolmogorov-Smirnov statistic sqrt(n) D_n of a sorted sample.
pub(crate) fn kolmogorov_smirnov(sorted: &[f64], reference: &Reference) -> f64 {
    let count = binary64::usize_to_f64(sorted.len());
    let mut worst: f64 = 0.0;
    for (index, &value) in sorted.iter().enumerate() {
        let probability = (reference.cdf)(value);
        let above = binary64::usize_to_f64(index.saturating_add(1)) / count - probability;
        let below = probability - binary64::usize_to_f64(index) / count;
        worst = binary64::max(worst, binary64::max(above, below));
    }
    worst * count.sqrt()
}

/// The Anderson-Darling statistic A^2 of a sorted sample against a specified
/// distribution.
pub(crate) fn anderson_darling(sorted: &[f64], reference: &Reference) -> f64 {
    let count = binary64::usize_to_f64(sorted.len());
    let mut sum = Compensated::default();
    for (index, (&low, &high)) in sorted.iter().zip(sorted.iter().rev()).enumerate() {
        let weight = 2.0 * binary64::usize_to_f64(index) + 1.0;
        let term = binary64::log((reference.cdf)(low)) + binary64::log((reference.sf)(high));
        sum.add(weight * term);
    }
    -count - sum.total() / count
}

/// `count` draws of `distribution` from trials 0 .. count - 1 of the run
/// `seed`, input 0, sorted.
pub(crate) fn sorted_sample(distribution: &Distribution, seed: u64, count: usize) -> Vec<f64> {
    let sampler = Sampler::new("x", distribution).unwrap();
    let mut values = Vec::with_capacity(count);
    for trial in 0..count {
        let mut stream = Stream::new(seed, u64::try_from(trial).unwrap(), 0);
        values.push(sampler.sample(&mut stream));
    }
    values.sort_unstable_by(f64::total_cmp);
    values
}

/// Checks the sample against the exact mean and variance within `sigmas`
/// standard errors, the standard error of the variance taken from the
/// sample's own fourth moment.
pub(crate) fn assert_moments(
    sample: &[f64],
    mean: f64,
    variance: f64,
    sigmas: f64,
    check_variance: bool,
) {
    let measured = moments(sample).unwrap();
    let count = measured.count;
    let sample_variance = measured.sum_squares() / (count - 1.0);
    let mean_error = (sample_variance / count).sqrt();
    assert!(
        (measured.mean - mean).abs() <= sigmas * mean_error,
        "mean {} vs {mean}, standard error {mean_error}",
        measured.mean
    );
    if check_variance {
        let second = measured.sum_squares() / count;
        let fourth = measured.sum_fourth_powers() / count;
        let variance_error = ((fourth - second * second) / count).sqrt();
        assert!(
            (sample_variance - variance).abs() <= sigmas * variance_error,
            "variance {sample_variance} vs {variance}, standard error {variance_error}"
        );
    }
}

/// The goodness-of-fit assertions of this module's tests.
pub(crate) fn assert_fits(name: &str, sorted: &[f64], reference: &Reference) {
    let d = kolmogorov_smirnov(sorted, reference);
    let a2 = anderson_darling(sorted, reference);
    eprintln!("{name}: sqrt(n) D = {d:.4}, A^2 = {a2:.4}");
    assert!(
        d < KOLMOGOROV_SMIRNOV_THRESHOLD,
        "{name}: Kolmogorov-Smirnov sqrt(n) D = {d}"
    );
    assert!(
        a2 < ANDERSON_DARLING_THRESHOLD,
        "{name}: Anderson-Darling A^2 = {a2}"
    );
}

/// A model from formula text and inputs.
pub(crate) fn model_of(formula: &str, inputs: &[InputSpec]) -> McModel {
    let tree = crate::formula::Formula::parse(formula, &crate::formula::FormulaLimits::DEFAULT)
        .unwrap_or_else(|_| panic!("does not parse: {formula}"));
    McModel::new(&tree, inputs).unwrap()
}

pub(crate) fn input(symbol: &str, distribution: Distribution) -> InputSpec {
    InputSpec::Independent {
        symbol: symbol.to_owned(),
        distribution,
    }
}

pub(crate) fn gaussian(symbol: &str, mean: f64, standard_deviation: f64) -> InputSpec {
    input(
        symbol,
        Distribution::Gaussian {
            mean,
            standard_deviation,
        },
    )
}

pub(crate) fn rectangular(symbol: &str, lower: f64, upper: f64) -> InputSpec {
    input(symbol, Distribution::Rectangular { lower, upper })
}

pub(crate) fn student_t(symbol: &str, location: f64, scale: f64, nu: f64) -> InputSpec {
    input(
        symbol,
        Distribution::StudentT {
            location,
            scale,
            degrees_of_freedom: nu,
        },
    )
}

pub(crate) fn probability(p: f64) -> Probability {
    Probability::from_decimal_f64(p).unwrap()
}
