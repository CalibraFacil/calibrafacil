//! Tests of the deviates: distribution (Kolmogorov-Smirnov and Anderson-Darling
//! against the exact distribution function, 10^6 draws), moments (JCGM 101
//! clause 6.4), determinism, the draws each deviate consumes, and the
//! multivariate Gaussian.

use super::*;
use crate::v1::mc::philox::{Stream, uniform_at};
use crate::v1::mc::test_support::{
    arcsine_reference, assert_fits, assert_moments, curvilinear_trapezoid_reference,
    normal_reference, sorted_sample, student_t_reference, student_t1_reference,
    student_t2_reference, trapezoid_reference, triangular_reference, uniform_reference,
};

const DRAWS: usize = 1_000_000;
const SIGMAS: f64 = 4.5;

fn quick_sample(distribution: &Distribution, seed: u64) -> Vec<f64> {
    sorted_sample(distribution, seed, DRAWS)
}

#[test]
fn gaussian_is_normal() {
    let distribution = Distribution::Gaussian {
        mean: -1.5,
        standard_deviation: 0.25,
    };
    let sample = quick_sample(&distribution, 11);
    assert_fits("gaussian", &sample, &normal_reference(-1.5, 0.25));
    assert_moments(&sample, -1.5, 0.0625, SIGMAS, true);
}

#[test]
fn rectangular_is_uniform() {
    let distribution = Distribution::Rectangular {
        lower: -3.0,
        upper: 7.0,
    };
    let sample = quick_sample(&distribution, 12);
    assert_fits("rectangular", &sample, &uniform_reference(-3.0, 7.0));
    assert_moments(&sample, 2.0, 100.0 / 12.0, SIGMAS, true);
}

#[test]
fn triangular_is_triangular() {
    let distribution = Distribution::Triangular {
        lower: 1.0,
        upper: 5.0,
    };
    let sample = quick_sample(&distribution, 13);
    assert_fits("triangular", &sample, &triangular_reference(1.0, 5.0));
    assert_moments(&sample, 3.0, 16.0 / 24.0, SIGMAS, true);
}

#[test]
fn arcsine_is_u_shaped() {
    let distribution = Distribution::Arcsine {
        lower: -0.5,
        upper: 0.5,
    };
    let sample = quick_sample(&distribution, 14);
    assert_fits("arcsine", &sample, &arcsine_reference(-0.5, 0.5));
    assert_moments(&sample, 0.0, 1.0 / 8.0, SIGMAS, true);
}

#[test]
fn trapezoidal_is_trapezoidal() {
    let distribution = Distribution::Trapezoidal {
        lower: -1.0,
        upper: 3.0,
        beta: 0.4,
    };
    let sample = quick_sample(&distribution, 15);
    assert_fits("trapezoidal", &sample, &trapezoid_reference(-1.0, 3.0, 0.4));
    assert_moments(&sample, 1.0, 16.0 * (1.0 + 0.16) / 24.0, SIGMAS, true);
}

#[test]
fn curvilinear_trapezoid_is_the_distribution_of_6_4_3() {
    for (lower, upper, d, seed) in [(-1.0, 1.0, 0.1, 16), (-0.05, 0.05, 0.025, 17)] {
        let distribution = Distribution::CurvilinearTrapezoid { lower, upper, d };
        let sample = quick_sample(&distribution, seed);
        assert_fits(
            "curvilinear trapezoid",
            &sample,
            &curvilinear_trapezoid_reference(lower, upper, d),
        );
        let width = upper - lower;
        assert_moments(
            &sample,
            0.0,
            width * width / 12.0 + d * d / 9.0,
            SIGMAS,
            true,
        );
    }
}

#[test]
fn the_reference_t_distribution_functions_agree_with_each_other() {
    for t in [-30.0, -3.0, -0.5, 0.0, 0.7, 2.0, 12.0] {
        let cauchy = (student_t1_reference(0.0, 1.0).cdf)(t);
        let engine = (student_t_reference(0.0, 1.0, 1.0).cdf)(t);
        assert!((cauchy - engine).abs() <= 1e-13, "nu = 1, t = {t}");
        let two = (student_t2_reference(0.0, 1.0).cdf)(t);
        let engine = (student_t_reference(0.0, 1.0, 2.0).cdf)(t);
        assert!((two - engine).abs() <= 1e-13, "nu = 2, t = {t}");
        let ratio = t * t / (1.0 + t * t / 4.0);
        let four = 0.5 + 3.0 / 8.0 * t / (1.0 + t * t / 4.0).sqrt() * (1.0 - ratio / 12.0);
        let engine = (student_t_reference(0.0, 1.0, 4.0).cdf)(t);
        assert!((four - engine).abs() <= 1e-13, "nu = 4, t = {t}");
    }
}

#[test]
fn student_t_with_one_and_two_degrees_of_freedom_is_exact() {
    let cauchy = quick_sample(
        &Distribution::StudentT {
            location: 3.0,
            scale: 2.0,
            degrees_of_freedom: 1.0,
        },
        21,
    );
    assert_fits("t1", &cauchy, &student_t1_reference(3.0, 2.0));
    let two = quick_sample(
        &Distribution::StudentT {
            location: -4.0,
            scale: 0.5,
            degrees_of_freedom: 2.0,
        },
        22,
    );
    assert_fits("t2", &two, &student_t2_reference(-4.0, 0.5));
}

/// The engine's incomplete beta costs about ten microseconds a point, so these
/// use 2 x 10^5 draws; the degrees of freedom are the ones of the standard's
/// examples (5, 8, 18, 24 in the gauge block) and two with no moments or
/// few of them.
#[test]
fn student_t_with_other_degrees_of_freedom_is_exact() {
    let count = 200_000;
    for (nu, seed) in [
        (0.5, 23),
        (2.5, 24),
        (5.0, 25),
        (8.0, 26),
        (18.0, 27),
        (24.0, 28),
    ] {
        let distribution = Distribution::StudentT {
            location: 10.0,
            scale: 3.0,
            degrees_of_freedom: nu,
        };
        let sample = sorted_sample(&distribution, seed, count);
        assert_fits(
            &format!("t{nu}"),
            &sample,
            &student_t_reference(10.0, 3.0, nu),
        );
        if nu > 4.5 {
            assert_moments(&sample, 10.0, 9.0 * nu / (nu - 2.0), SIGMAS, false);
        }
    }
}

#[test]
fn student_t_moments_where_they_exist() {
    for (nu, seed) in [(9.5, 31), (18.0, 32), (24.0, 33), (1000.0, 34)] {
        let distribution = Distribution::StudentT {
            location: -2.0,
            scale: 0.5,
            degrees_of_freedom: nu,
        };
        let sample = quick_sample(&distribution, seed);
        assert_moments(&sample, -2.0, 0.25 * nu / (nu - 2.0), SIGMAS, true);
    }
}

#[test]
fn a_huge_nu_is_the_normal_distribution_without_losing_digits_to_cancellation() {
    for (nu, seed) in [(1e6, 41), (1e12, 42), (1e100, 43)] {
        let distribution = Distribution::StudentT {
            location: 0.0,
            scale: 1.0,
            degrees_of_freedom: nu,
        };
        let sample = quick_sample(&distribution, seed);
        assert_fits(&format!("t{nu:e}"), &sample, &normal_reference(0.0, 1.0));
        assert!(sample.iter().all(|x| x.is_finite()));
    }
}

#[test]
fn student_t_with_infinite_degrees_of_freedom_is_the_gaussian_draw() {
    let t = Sampler::new(
        "x",
        &Distribution::StudentT {
            location: 1.0,
            scale: 2.0,
            degrees_of_freedom: f64::INFINITY,
        },
    )
    .unwrap();
    let normal = Sampler::new(
        "x",
        &Distribution::Gaussian {
            mean: 1.0,
            standard_deviation: 2.0,
        },
    )
    .unwrap();
    for trial in 0..1000 {
        let a = t.sample(&mut Stream::new(5, trial, 0));
        let b = normal.sample(&mut Stream::new(5, trial, 0));
        assert_eq!(a.to_bits(), b.to_bits());
    }
}

#[test]
fn expm1_keeps_its_relative_accuracy() {
    for exponent in -30..=-2 {
        let x = elementary::pow(10.0, f64::from(exponent));
        let mut term = x;
        let mut series = x;
        for order in 2..=7 {
            term *= x / f64::from(order);
            series += term;
        }
        let got = expm1_of_nonnegative(x);
        assert!(
            ((got - series) / series).abs() <= 8.0 * f64::EPSILON,
            "x = {x:e}: {got:e} vs {series:e}"
        );
    }
    for x in [0.5, 1.0, 5.0, 40.0, 300.0] {
        let expected = elementary::exp(x) - 1.0;
        assert!(((expm1_of_nonnegative(x) - expected) / expected).abs() <= 1e-15);
    }
    assert_eq!(expm1_of_nonnegative(0.0), 0.0);
    assert!(expm1_of_nonnegative(1000.0).is_infinite());
}

#[test]
fn every_deviate_is_a_function_of_exactly_its_documented_draws() {
    let seed = 0xDEAD_BEEF_u64;
    let (trial, input) = (123_456_u64, 4_u32);
    let u = |draw: u32| uniform_at(seed, trial, input, draw);
    let draw_with = |distribution: &Distribution| {
        let sampler = Sampler::new("x", distribution).unwrap();
        sampler.sample(&mut Stream::new(seed, trial, input))
    };
    let tau = TAU;
    assert_eq!(
        draw_with(&Distribution::Gaussian {
            mean: 2.0,
            standard_deviation: 3.0
        })
        .to_bits(),
        (2.0 + 3.0 * standard_normal_quantile(u(0))).to_bits()
    );
    assert_eq!(
        draw_with(&Distribution::Rectangular {
            lower: -1.0,
            upper: 4.0
        })
        .to_bits(),
        (-1.0 + 5.0 * u(0)).to_bits()
    );
    assert_eq!(
        draw_with(&Distribution::Triangular {
            lower: -1.0,
            upper: 4.0
        })
        .to_bits(),
        (-1.0 + 2.5 * (u(0) + u(1))).to_bits()
    );
    assert_eq!(
        draw_with(&Distribution::Arcsine {
            lower: -1.0,
            upper: 4.0
        })
        .to_bits(),
        (1.5 + 2.5 * elementary::sin(tau * u(0))).to_bits()
    );
    let beta = 0.25;
    assert_eq!(
        draw_with(&Distribution::Trapezoidal {
            lower: -1.0,
            upper: 4.0,
            beta
        })
        .to_bits(),
        (-1.0 + 2.5 * ((1.0 + beta) * u(0) + (1.0 - beta) * u(1))).to_bits()
    );
    let (a, b, d) = (-1.0, 4.0, 0.5);
    let a_sampled = (a - d) + 2.0 * d * u(0);
    let b_sampled = (a + b) - a_sampled;
    assert_eq!(
        draw_with(&Distribution::CurvilinearTrapezoid {
            lower: a,
            upper: b,
            d
        })
        .to_bits(),
        (a_sampled + (b_sampled - a_sampled) * u(1)).to_bits()
    );
    let nu = 7.0;
    let radius_squared = nu * (elementary::exp(-2.0 * elementary::log(u(0)) / nu) - 1.0);
    let expected = 3.0 + 2.0 * (radius_squared.sqrt() * elementary::cos(tau * u(1)));
    let got = draw_with(&Distribution::StudentT {
        location: 3.0,
        scale: 2.0,
        degrees_of_freedom: nu,
    });
    assert!(((got - expected) / expected).abs() <= 1e-14);
}

#[test]
fn the_draw_of_one_input_does_not_depend_on_the_others() {
    let sampler = Sampler::new(
        "x",
        &Distribution::Triangular {
            lower: 0.0,
            upper: 1.0,
        },
    )
    .unwrap();
    let alone = sampler.sample(&mut Stream::new(1, 77, 3));
    for other_input in [0, 1, 2, 4, 255] {
        let _ = sampler.sample(&mut Stream::new(1, 77, other_input));
    }
    let again = sampler.sample(&mut Stream::new(1, 77, 3));
    assert_eq!(alone.to_bits(), again.to_bits());
}

#[test]
fn a_sample_is_deterministic_and_seeds_differ() {
    let distribution = Distribution::StudentT {
        location: 0.0,
        scale: 1.0,
        degrees_of_freedom: 5.0,
    };
    let a = sorted_sample(&distribution, 3, 5000);
    let b = sorted_sample(&distribution, 3, 5000);
    let c = sorted_sample(&distribution, 4, 5000);
    assert_eq!(
        a.iter().map(|x| x.to_bits()).collect::<Vec<_>>(),
        b.iter().map(|x| x.to_bits()).collect::<Vec<_>>()
    );
    assert_ne!(
        a.iter().map(|x| x.to_bits()).collect::<Vec<_>>(),
        c.iter().map(|x| x.to_bits()).collect::<Vec<_>>()
    );
}

#[test]
fn invalid_distributions_are_refused() {
    let nan = f64::NAN;
    let infinity = f64::INFINITY;
    let cases = [
        Distribution::Gaussian {
            mean: nan,
            standard_deviation: 1.0,
        },
        Distribution::Gaussian {
            mean: 0.0,
            standard_deviation: -1.0,
        },
        Distribution::Gaussian {
            mean: 0.0,
            standard_deviation: infinity,
        },
        Distribution::Rectangular {
            lower: 2.0,
            upper: 1.0,
        },
        Distribution::Rectangular {
            lower: 0.0,
            upper: infinity,
        },
        Distribution::Triangular {
            lower: nan,
            upper: 1.0,
        },
        Distribution::Arcsine {
            lower: 1.0,
            upper: 0.0,
        },
        Distribution::Trapezoidal {
            lower: 0.0,
            upper: 1.0,
            beta: 1.5,
        },
        Distribution::CurvilinearTrapezoid {
            lower: 0.0,
            upper: 1.0,
            d: 0.6,
        },
        Distribution::CurvilinearTrapezoid {
            lower: 0.0,
            upper: 1.0,
            d: -0.1,
        },
        Distribution::StudentT {
            location: 0.0,
            scale: 1.0,
            degrees_of_freedom: 0.0,
        },
        Distribution::StudentT {
            location: 0.0,
            scale: 1.0,
            degrees_of_freedom: nan,
        },
        Distribution::StudentT {
            location: 0.0,
            scale: -1.0,
            degrees_of_freedom: 5.0,
        },
    ];
    for case in &cases {
        assert!(
            matches!(
                Sampler::new("x", case),
                Err(McError::InvalidDistribution { .. })
            ),
            "{case:?}"
        );
    }
    assert!(
        Sampler::new(
            "x",
            &Distribution::Rectangular {
                lower: 1.0,
                upper: 1.0
            }
        )
        .is_ok()
    );
}

fn joint(means: &[f64], covariance: &[f64]) -> Result<JointSampler, McError> {
    let symbols: Vec<String> = (0..means.len()).map(|i| format!("x{i}")).collect();
    JointSampler::new(&symbols, means, covariance)
}

fn draw_joint(sampler: &JointSampler, seed: u64, trial: u64) -> Vec<f64> {
    let mut stream = Stream::new(seed, trial, 9);
    let (mut z, mut out) = (Vec::new(), Vec::new());
    sampler.sample(&mut stream, &mut z, &mut out);
    out
}

#[test]
fn the_bivariate_gaussian_has_the_stated_expectation_and_covariance() {
    let (u1, u2, r) = (0.005_f64, 0.005_f64, 0.9_f64);
    let covariance = [u1 * u1, r * u1 * u2, r * u1 * u2, u2 * u2];
    let sampler = joint(&[0.01, -2.0], &covariance).unwrap();
    let n = 200_000_u64;
    let (mut sum1, mut sum2) = (0.0, 0.0);
    let mut points = Vec::new();
    for trial in 0..n {
        let x = draw_joint(&sampler, 31, trial);
        sum1 += x[0];
        sum2 += x[1];
        points.push((x[0], x[1]));
    }
    let count = crate::js::u64_to_f64(n);
    let (m1, m2) = (sum1 / count, sum2 / count);
    let (mut s11, mut s22, mut s12) = (0.0, 0.0, 0.0);
    for (a, b) in &points {
        s11 += (a - m1) * (a - m1);
        s22 += (b - m2) * (b - m2);
        s12 += (a - m1) * (b - m2);
    }
    let (v1, v2, c12) = (
        s11 / (count - 1.0),
        s22 / (count - 1.0),
        s12 / (count - 1.0),
    );
    let sigma = count.sqrt();
    assert!((m1 - 0.01).abs() <= 4.5 * u1 / sigma);
    assert!((m2 + 2.0).abs() <= 4.5 * u2 / sigma);
    assert!((v1 / (u1 * u1) - 1.0).abs() <= 4.5 * 2.0_f64.sqrt() / sigma);
    assert!((v2 / (u2 * u2) - 1.0).abs() <= 4.5 * 2.0_f64.sqrt() / sigma);
    let correlation = c12 / (v1 * v2).sqrt();
    let correlation_error = (1.0 - r * r) / sigma;
    assert!(
        (correlation - r).abs() <= 4.5 * correlation_error,
        "{correlation}"
    );
}

#[test]
fn a_singular_covariance_works() {
    let sampler = joint(&[1.0, 3.0], &[1.0, 1.0, 1.0, 1.0]).unwrap();
    for trial in 0..100 {
        let x = draw_joint(&sampler, 1, trial);
        assert!(((x[0] - 1.0) - (x[1] - 3.0)).abs() <= 1e-14 * (1.0 + (x[0] - 1.0).abs()));
    }
    let anticorrelated = joint(&[0.0, 0.0], &[4.0, -4.0, -4.0, 4.0]).unwrap();
    for trial in 0..100 {
        let x = draw_joint(&anticorrelated, 1, trial);
        assert_eq!(x[0].to_bits(), (-x[1]).to_bits());
    }
    let rank_two = joint(&[0.0, 0.0, 0.0], &rank_two_covariance()).unwrap();
    for trial in 0..100 {
        assert!(
            draw_joint(&rank_two, 2, trial)
                .iter()
                .all(|value| value.is_finite())
        );
    }
    let zero = joint(&[5.0, 6.0], &[0.0; 4]).unwrap();
    assert_eq!(draw_joint(&zero, 1, 1), vec![5.0, 6.0]);
}

/// A A^T for A of three rows and two columns: rank 2, so singular.
fn rank_two_covariance() -> Vec<f64> {
    let a = [[1.0, 0.5], [2.0, -1.0], [0.0, 3.0]];
    a.iter()
        .flat_map(|row| {
            a.iter()
                .map(move |other| row[0] * other[0] + row[1] * other[1])
        })
        .collect()
}

#[test]
fn the_factor_of_a_singular_matrix_reproduces_it() {
    let covariance = rank_two_covariance();
    let factor = cholesky_semidefinite(&covariance, 3).unwrap();
    for (i, row) in factor.iter().enumerate() {
        for (j, other) in factor.iter().enumerate() {
            let product: f64 = row.iter().zip(other.iter()).map(|(a, b)| a * b).sum();
            let expected = covariance[i.saturating_mul(3).saturating_add(j)];
            assert!(
                (product - expected).abs() <= 1e-13,
                "({i}, {j}): {product} vs {expected}"
            );
        }
    }
    let rank = factor
        .iter()
        .filter(|row| row.last().copied() != Some(0.0))
        .count();
    assert_eq!(rank, 2);
}

#[test]
fn the_joint_draw_is_the_mean_plus_the_factor_times_the_normal_deviates() {
    let covariance = [4.0, 2.0, 2.0, 5.0];
    let sampler = joint(&[1.0, -1.0], &covariance).unwrap();
    let z0 = standard_normal_quantile(uniform_at(8, 5, 9, 0));
    let z1 = standard_normal_quantile(uniform_at(8, 5, 9, 1));
    let l00 = 2.0_f64;
    let l10 = 2.0 / l00;
    let l11 = (5.0 - l10 * l10).sqrt();
    let x = draw_joint(&sampler, 8, 5);
    assert_eq!(x[0].to_bits(), (1.0 + l00 * z0).to_bits());
    assert_eq!(x[1].to_bits(), (-1.0 + (l10 * z0 + l11 * z1)).to_bits());
}

#[test]
fn covariance_matrices_that_cannot_be_covariances_are_refused() {
    let not_psd = [1.0, 2.0, 2.0, 1.0];
    assert!(matches!(
        joint(&[0.0, 0.0], &not_psd),
        Err(McError::InvalidCovariance { .. })
    ));
    let negative_variance = [-1.0, 0.0, 0.0, 1.0];
    assert!(matches!(
        joint(&[0.0, 0.0], &negative_variance),
        Err(McError::InvalidCovariance { .. })
    ));
    let not_symmetric = [1.0, 0.5, 0.2, 1.0];
    assert!(matches!(
        joint(&[0.0, 0.0], &not_symmetric),
        Err(McError::InvalidCovariance { .. })
    ));
    assert!(matches!(
        joint(&[0.0, 0.0], &[1.0, 0.0, 0.0]),
        Err(McError::InvalidCovariance { .. })
    ));
    assert!(matches!(
        joint(&[0.0], &[1.0, 0.0, 0.0, 1.0]),
        Err(McError::InvalidCovariance { .. })
    ));
    assert!(matches!(
        joint(&[0.0, 0.0], &[1.0, f64::NAN, f64::NAN, 1.0]),
        Err(McError::InvalidCovariance { .. })
    ));
    let indefinite = [1.0, 0.9, 0.9, 0.9, 1.0, -0.9, 0.9, -0.9, 1.0];
    assert!(matches!(
        joint(&[0.0, 0.0, 0.0], &indefinite),
        Err(McError::InvalidCovariance { .. })
    ));
    assert!(matches!(
        JointSampler::new(
            &["a".to_owned(), "b".to_owned()],
            &[f64::NAN, 0.0],
            &[1.0, 0.0, 0.0, 1.0]
        ),
        Err(McError::InvalidDistribution { .. })
    ));
}

fn correlation(pairs: &[(f64, f64)]) -> f64 {
    let count = crate::js::usize_to_f64(pairs.len());
    let mean_a = pairs.iter().map(|(a, _)| a).sum::<f64>() / count;
    let mean_b = pairs.iter().map(|(_, b)| b).sum::<f64>() / count;
    let (mut ab, mut aa, mut bb) = (0.0, 0.0, 0.0);
    for (a, b) in pairs {
        ab += (a - mean_a) * (b - mean_b);
        aa += (a - mean_a) * (a - mean_a);
        bb += (b - mean_b) * (b - mean_b);
    }
    ab / (aa * bb).sqrt()
}

/// The inputs of a trial, the trials of an input and the draws of one input
/// are separate counters of the generator: none of them is correlated with
/// another. 10^6 pairs, so the standard error of a correlation is 0.001.
#[test]
fn the_streams_of_inputs_trials_and_draws_are_uncorrelated() {
    let normal = Sampler::new(
        "x",
        &Distribution::Gaussian {
            mean: 0.0,
            standard_deviation: 1.0,
        },
    )
    .unwrap();
    let n = 1_000_000_u64;
    let bound = 4.5 / crate::js::u64_to_f64(n).sqrt();
    let mut inputs = Vec::new();
    let mut trials = Vec::new();
    let mut adjacent_inputs = Vec::new();
    let mut draws = Vec::new();
    for trial in 0..n {
        let first = normal.sample(&mut Stream::new(17, trial, 0));
        let second = normal.sample(&mut Stream::new(17, trial, 1));
        let third = normal.sample(&mut Stream::new(17, trial, 2));
        let next = normal.sample(&mut Stream::new(17, trial.wrapping_add(1), 0));
        inputs.push((first, second));
        adjacent_inputs.push((second, third));
        trials.push((first, next));
        let mut stream = Stream::new(17, trial, 5);
        draws.push((stream.uniform(), stream.uniform()));
    }
    for (name, pairs) in [
        ("input 0 and 1", &inputs),
        ("input 1 and 2", &adjacent_inputs),
        ("trial i and i + 1", &trials),
        ("draw 0 and 1", &draws),
    ] {
        let r = correlation(pairs);
        assert!(r.abs() <= bound, "{name}: correlation {r}, bound {bound}");
    }
    let squares: Vec<(f64, f64)> = inputs.iter().map(|(a, b)| (a * a, b * b)).collect();
    assert!(correlation(&squares).abs() <= bound);
}
