//! Tests of the numerical tolerance (JCGM 101 7.9.2) and of the validation of
//! clause 8, with the values the standard publishes.

use super::*;

fn close(a: f64, b: f64) -> bool {
    (a - b).abs() <= 1e-12
}

fn interval(low: f64, high: f64) -> Interval {
    Interval {
        low,
        high,
        first_rank: 1,
    }
}

#[test]
fn the_tolerance_of_the_standards_examples() {
    for (value, ndig, expected, where_) in [
        (
            0.00035,
            2,
            0.000_005,
            "7.9.2 example 1: u = 0.000 35 g, c = 35, l = -5",
        ),
        (
            0.0004,
            1,
            0.000_05,
            "7.9.2 example 2: u = 0.000 4 g, c = 4, l = -4",
        ),
        (2.0, 1, 0.5, "7.9.2 example 3: u = 2 K, c = 2, l = 0"),
        (2.00, 2, 0.05, "9.2.2.7: u(y) = 2.0 = 20 x 10^-1"),
        (10.1, 2, 0.5, "9.2.4.5: u(y) = 10 x 10^0"),
        (0.0754, 1, 0.005, "9.3.2.6: u = 0.08 = 8 x 10^-2"),
        (0.0755, 1, 0.005, "GUM-5 7.3.7: the same"),
        (36.0, 2, 0.5, "9.5: delta = 0.5 nm for u = 36 nm"),
        (10.0, 1, 5.0, "9.2.4.5: one digit, delta = 5"),
    ] {
        let delta = numerical_tolerance(value, ndig).unwrap();
        assert!(close(delta, expected), "{where_}: {delta} vs {expected}");
    }
}

#[test]
fn a_value_that_rounds_up_to_a_power_of_ten_takes_the_exponent_of_the_rounded_form() {
    assert!(close(numerical_tolerance(9.96, 2).unwrap(), 0.5));
    assert!(close(numerical_tolerance(9.94, 2).unwrap(), 0.05));
    assert!(close(numerical_tolerance(0.0996, 1).unwrap(), 0.05));
    assert!(close(numerical_tolerance(0.0949, 1).unwrap(), 0.005));
    assert!(close(numerical_tolerance(999.7, 3).unwrap(), 5.0));
    assert!(close(numerical_tolerance(1000.0, 3).unwrap(), 5.0));
}

#[test]
fn the_tolerance_is_defined_by_magnitude_and_digits_only() {
    assert_eq!(
        numerical_tolerance(-0.0754, 1),
        numerical_tolerance(0.0754, 1)
    );
    assert!(close(numerical_tolerance(1e-9, 1).unwrap(), 5e-10));
    assert!(close(numerical_tolerance(3.5e21, 2).unwrap(), 0.5e20));
    assert!(numerical_tolerance(2.0e30, 1).is_some());
    for (value, ndig) in [
        (0.0, 2),
        (f64::NAN, 2),
        (f64::INFINITY, 2),
        (1.0, 0),
        (1.0, 16),
    ] {
        assert_eq!(numerical_tolerance(value, ndig), None, "{value}, {ndig}");
    }
}

#[test]
fn clause_8_reproduces_the_published_endpoint_differences_and_verdicts() {
    let gum_normal = GumInterval::new(0.0, 3.92);
    let rows = [
        (
            "Table 2, adaptive MCM 1.23e6",
            gum_normal,
            interval(-3.92, 3.93),
            0.05,
            (0.00, 0.01, true),
        ),
        (
            "Table 2, adaptive MCM 1.02e6",
            gum_normal,
            interval(-3.92, 3.92),
            0.05,
            (0.00, 0.00, true),
        ),
        (
            "Table 3, adaptive MCM 1.02e6",
            gum_normal,
            interval(-3.88, 3.89),
            0.05,
            (0.04, 0.03, true),
        ),
        (
            "Table 4, adaptive MCM 0.03e6",
            GumInterval::new(0.0, 19.9),
            interval(-17.1, 17.1),
            0.5,
            (2.8, 2.8, false),
        ),
        (
            "Table 4, adaptive MCM 0.08e6",
            GumInterval::new(0.0, 19.9),
            interval(-17.0, 17.0),
            0.5,
            (2.9, 2.9, false),
        ),
        (
            "Table 6, GUF1 against MCM",
            GumInterval::new(1.2340, 0.1055),
            interval(1.0834, 1.3825),
            0.005,
            (0.0451, 0.0430, false),
        ),
        (
            "Table 6, GUF2 against MCM",
            GumInterval::new(1.2340, 0.1470),
            interval(1.0834, 1.3825),
            0.005,
            (0.0036, 0.0015, true),
        ),
        (
            "GUM-5 Table 7.2, GUF1 against MCM",
            GumInterval::new(1.2340, 0.1055),
            interval(1.0843, 1.3838),
            0.005,
            (0.0442, 0.0443, false),
        ),
        (
            "GUM-5 Table 7.2, GUF2 against MCM",
            GumInterval::new(1.2340, 0.1470),
            interval(1.0843, 1.3838),
            0.005,
            (0.0027, 0.0028, true),
        ),
    ];
    for (name, gum, monte_carlo, delta, (d_low, d_high, verdict)) in rows {
        let result = validate_gum_interval(gum, &monte_carlo, delta);
        assert!(
            (result.d_low - d_low).abs() < 5e-5 && (result.d_high - d_high).abs() < 5e-5,
            "{name}: d = ({}, {}), published ({d_low}, {d_high})",
            result.d_low,
            result.d_high
        );
        assert_eq!(result.validated, verdict, "{name}");
    }
}

#[test]
fn the_unvalidated_rectangular_row_needs_more_digits_than_the_table_prints() {
    let published =
        validate_gum_interval(GumInterval::new(0.0, 3.92), &interval(-3.87, 3.87), 0.05);
    assert!(published.validated);
    let more_digits = validate_gum_interval(
        GumInterval::new(0.0, 3.919_928),
        &interval(-3.869_4, 3.869_4),
        0.05,
    );
    assert!(more_digits.d_low > 0.05 && !more_digits.validated);
}

#[test]
fn both_endpoints_must_be_within_delta_and_equality_counts() {
    let gum = GumInterval::new(10.0, 2.0);
    assert!(validate_gum_interval(gum, &interval(8.0, 12.0), 0.0).validated);
    assert!(validate_gum_interval(gum, &interval(7.5, 12.5), 0.5).validated);
    assert!(!validate_gum_interval(gum, &interval(7.5, 12.6), 0.5).validated);
    assert!(!validate_gum_interval(gum, &interval(7.4, 12.5), 0.5).validated);
    let second = GumInterval::from_coverage_factor(10.0, 1.0, 1.96);
    assert!(close(second.low(), 8.04) && close(second.high(), 11.96));
}

#[test]
fn the_verdict_has_three_values_and_the_letter_of_8_1_3_is_kept() {
    let gum = GumInterval::new(0.0, 1.0);
    let at =
        |low: f64, high: f64, s: f64| validate_with_errors(gum, &interval(low, high), 0.05, s, s);
    // Both differences well inside δ: validated.
    let inside = at(-1.01, 1.01, 0.005);
    assert_eq!(inside.verdict, Verdict::Validated);
    assert!(inside.validated);
    // One difference well beyond: not validated, whatever the other.
    let beyond = at(-1.2, 1.0, 0.005);
    assert_eq!(beyond.verdict, Verdict::NotValidated);
    assert!(!beyond.validated);
    // Within two standard errors of δ on either side: inconclusive, while
    // 8.1.3 to the letter says yes for one and no for the other.
    let below = at(-1.045, 1.0, 0.005);
    assert_eq!(below.verdict, Verdict::Inconclusive);
    assert!(below.validated);
    let above = at(-1.055, 1.0, 0.005);
    assert_eq!(above.verdict, Verdict::Inconclusive);
    assert!(!above.validated);
    // With no error the verdict is the letter of 8.1.3, at δ itself too.
    assert_eq!(at(-1.04, 1.0, 0.0).verdict, Verdict::Validated);
    assert_eq!(at(-1.06, 1.0, 0.0).verdict, Verdict::NotValidated);
    let at_delta = validate_gum_interval(gum, &interval(-1.5, 1.5), 0.5);
    assert_eq!(at_delta.verdict, Verdict::Validated);
    assert!(at_delta.validated);
    // d + 2s exactly δ is validated, d − 2s exactly δ is not refused.
    assert_eq!(
        validate_with_errors(gum, &interval(-1.25, 1.25), 0.5, 0.125, 0.125).verdict,
        Verdict::Validated
    );
    assert_eq!(
        validate_with_errors(gum, &interval(-1.75, 1.75), 0.5, 0.125, 0.125).verdict,
        Verdict::Inconclusive
    );
    assert_eq!(Verdict::NotValidated.as_str(), "notValidated");
}

#[test]
fn the_standard_error_of_an_order_statistic() {
    // A uniform grid on [0, 1): the quantile of probability a is a, the
    // density is 1, and the standard error √(a(1 − a)/M).
    let m = 1_000_000_u64;
    let sorted: Vec<f64> = (0..m)
        .map(|i| binary64::u64_to_f64(i) / binary64::u64_to_f64(m))
        .collect();
    for (rank, a) in [(25_000_u64, 0.025), (975_000, 0.975), (500_000, 0.5)] {
        let s = order_statistic_standard_error(&sorted, rank).unwrap();
        let expected = (a * (1.0 - a) / 1.0e6_f64).sqrt();
        assert!(
            (s / expected - 1.0).abs() < 0.01,
            "{rank}: {s} against {expected}"
        );
    }
    // The ranks are kept inside the sample; outside it there is none.
    assert!(order_statistic_standard_error(&sorted, 1).unwrap() >= 0.0);
    assert!(order_statistic_standard_error(&sorted, m).unwrap() >= 0.0);
    assert_eq!(order_statistic_standard_error(&sorted, 0), None);
    assert_eq!(order_statistic_standard_error(&sorted, m + 1), None);
    // A constant sample has no spread.
    assert_eq!(order_statistic_standard_error(&[2.0; 100], 50), Some(0.0));
}
