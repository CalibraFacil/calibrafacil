//! Tests of the exact coverage probability.

use super::*;

#[test]
fn a_decimal_double_is_recovered_as_its_decimal() {
    for (p, numerator, denominator) in [
        (0.95, 95, 100),
        (0.9545, 9545, 10_000),
        (0.99, 99, 100),
        (0.5, 5, 10),
        (0.683, 683, 1000),
        (0.999_999, 999_999, 1_000_000),
        (0.000_1, 1, 10_000),
    ] {
        let probability = Probability::from_decimal_f64(p).unwrap();
        assert_eq!(
            (probability.numerator(), probability.denominator()),
            (numerator, denominator),
            "{p}"
        );
        assert_eq!(probability.as_f64().to_bits(), p.to_bits());
    }
}

#[test]
fn what_is_not_a_probability_is_refused() {
    for p in [0.0, 1.0, -0.5, 1.5, f64::NAN, f64::INFINITY, 1e-20] {
        assert!(Probability::from_decimal_f64(p).is_err(), "{p}");
    }
    assert!(Probability::new(0, 10).is_err());
    assert!(Probability::new(10, 10).is_err());
    assert!(Probability::new(11, 10).is_err());
    assert!(Probability::new(1, 2).is_ok());
}

#[test]
fn q_is_pm_when_an_integer_and_the_integer_part_of_pm_plus_one_half_otherwise() {
    let p95 = Probability::from_decimal_f64(0.95).unwrap();
    assert_eq!(p95.coverage_count(1_000_000), Some(950_000));
    assert_eq!(p95.coverage_count(100), Some(95));
    assert_eq!(p95.coverage_count(10), Some(10));
    assert_eq!(p95.coverage_count(11), Some(10));
    assert_eq!(p95.coverage_count(30), Some(29));
    let p9545 = Probability::from_decimal_f64(0.9545).unwrap();
    assert_eq!(p9545.coverage_count(100_000), Some(95_450));
    let half = Probability::from_decimal_f64(0.5).unwrap();
    assert_eq!(half.coverage_count(7), Some(4));
    assert_eq!(half.coverage_count(6), Some(3));
}

#[test]
fn the_rule_does_not_flip_on_the_rounding_of_a_double_product() {
    let p = Probability::from_decimal_f64(0.35).unwrap();
    for trials in [20_u64, 40, 60, 100, 1_000, 123_456] {
        let exact = (35 * trials + 50) / 100;
        assert_eq!(p.coverage_count(trials), Some(exact), "{trials}");
    }
}

#[test]
fn j_is_the_smallest_integer_not_below_100_over_one_minus_p() {
    for (p, expected) in [
        (0.95, 2000),
        (0.99, 10_000),
        (0.9545, 2198),
        (0.5, 200),
        (0.9, 1000),
        (0.999, 100_000),
    ] {
        assert_eq!(
            Probability::from_decimal_f64(p)
                .unwrap()
                .hundred_over_complement(),
            Some(expected),
            "{p}"
        );
    }
}
