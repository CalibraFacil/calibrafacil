//! The worked examples of JCGM 101:2008 clause 9, reproduced from the
//! document: the additive model (Tables 2 to 4), mass calibration (Tables 5 to
//! 7), comparison loss in microwave power meter calibration (Tables 8 and 9,
//! Annex F) and the gauge block (Tables 10 and 11), against
//!
//! 1. the published Monte Carlo rows, and
//! 2. the analytic results (Annexes E and F, and exact moments and exact
//!    distribution functions computed independently in
//!    `examples_reference.py`, which uses scipy and mpmath only).
//!
//! ## Tolerances, and why
//!
//! Monte Carlo is stochastic: a published row is one realisation, with its own
//! error, and so is this module's. Each comparison therefore says what error
//! it allows and from where.
//!
//! * **Against an analytic value**: 4 standard errors of this run's own
//!   estimate (`s` of 7.9.4 g, h: the standard deviation of the average over
//!   the batches, which the adaptive procedure reports), plus the error of the
//!   reference where it is numerical. A correct implementation fails this one
//!   time in 16 000. It is the tight test: the adaptive procedure was run as
//!   the standard did for each example, to delta / 5 (8.2) for the additive
//!   model and the mass calibration, so that 2s <= delta / 5 and
//!   4s <= 2 delta / 5, and to delta itself for the gauge block (9.5.3.2:
//!   "a numerical tolerance (delta = 0.5)"); the comparison loss was
//!   published at M = 10^6 and is run here to two digits, delta, which gives
//!   a comparable number of trials.
//! * **Against a published row**: the standard's own yardstick, delta
//!   (7.9.2; "agree with these results to within the numerical tolerance
//!   used"), plus half a unit of the last digit printed. This is loose by
//!   design; the standard asks no more of two Monte Carlo runs, and the
//!   published runs are one draw each. The tight statistical figure (the
//!   difference in units of the combined standard error, the published run
//!   having s <= delta / 10 for adaptive rows, and M = 10^6 for the others)
//!   is printed beside it.
//! * **Verdicts of clause 8** close to the boundary are stochastic (Table 3
//!   publishes both); they are asserted where the analytic distance d is far
//!   from delta, and otherwise the endpoint distances are asserted within 4s
//!   of the analytic ones.
//!
//! Run `cargo test -p calibra-math-engine mc::tests --
//! --nocapture` to see every number next to the published one.

use super::*;
use crate::binary64;
use crate::mc::test_support::{gaussian, input, model_of, probability, rectangular};

const SYMMETRIC: StabilizationEndpoints = StabilizationEndpoints::Symmetric;
const SHORTEST: StabilizationEndpoints = StabilizationEndpoints::Shortest;
const BOTH: StabilizationEndpoints = StabilizationEndpoints::Both;

const SEED_ADDITIVE_NORMAL: u64 = 20_001;
const SEED_ADDITIVE_RECTANGULAR: u64 = 20_002;
const SEED_ADDITIVE_WIDE: u64 = 20_003;
const SEED_MASS: u64 = 20_004;
const SEED_COMPARISON: u64 = 20_005;
const SEED_GAUGE: u64 = 20_006;

/// Collects the comparisons of one example, prints them as a table, and fails
/// at the end with all of the ones that did not hold.
struct Table {
    title: &'static str,
    failures: Vec<String>,
}

impl Table {
    fn new(title: &'static str) -> Table {
        eprintln!("\n{title}");
        eprintln!(
            "{:<44} {:>14} {:>14} {:>11} {:>11}  basis",
            "quantity", "this module", "reference", "difference", "allowed"
        );
        Table {
            title,
            failures: Vec::new(),
        }
    }

    fn within(&mut self, quantity: &str, mine: f64, reference: f64, allowed: f64, basis: &str) {
        let difference = mine - reference;
        let verdict = if difference.abs() <= allowed {
            ""
        } else {
            "  <-- FAILS"
        };
        eprintln!(
            "{quantity:<44} {mine:>14.6} {reference:>14.6} {difference:>11.6} {allowed:>11.6}  {basis}{verdict}"
        );
        if !verdict.is_empty() {
            self.failures.push(format!(
                "{quantity}: {mine} vs {reference} ({basis}), allowed {allowed}"
            ));
        }
    }

    fn note(&self, text: &str) {
        eprintln!("  {text}");
    }

    fn finish(self) {
        assert!(
            self.failures.is_empty(),
            "{}: {}",
            self.title,
            self.failures.join("; ")
        );
    }
}

/// The adaptive procedure as the standard runs it for its examples: the
/// endpoints it tests are those of the interval the example reports (the
/// probabilistically symmetric one for the additive model, the shortest one
/// for the others).
fn adaptive_options(
    seed: u64,
    p: f64,
    ndig: u32,
    divisor: f64,
    endpoints: StabilizationEndpoints,
    validation: Option<ValidationRequest>,
) -> McOptions {
    McOptions {
        procedure: Procedure::Adaptive(AdaptiveOptions {
            ndig,
            tolerance_divisor: divisor,
            endpoints,
            ..AdaptiveOptions::default()
        }),
        validation,
        ..McOptions::adaptive(seed, probability(p))
    }
}

fn outcome_of(report: &McReport) -> AdaptiveOutcome {
    match report.procedure {
        ProcedureOutcome::Adaptive(outcome) => outcome,
        ProcedureOutcome::Fixed => panic!("a fixed run"),
    }
}

fn trials_in_millions(report: &McReport) -> f64 {
    binary64::u64_to_f64(report.trials) / 1.0e6
}

/// The yardstick against a published adaptive row: its own standard error is
/// at most delta / 10 (it stopped when 2s <= delta / 5).
fn published_adaptive_standard_error(delta: f64) -> f64 {
    delta / 10.0
}

fn combined(a: f64, b: f64) -> f64 {
    (a * a + b * b).sqrt()
}

#[test]
fn table_2_additive_model_with_standard_gaussian_inputs() {
    let inputs: Vec<InputSpec> = (1..=4)
        .map(|i| gaussian(&format!("x{i}"), 0.0, 1.0))
        .collect();
    let model = model_of("x1 + x2 + x3 + x4", &inputs);
    let gum = GumInterval::from_coverage_factor(0.0, 2.0, 1.96);
    let validation = ValidationRequest {
        ndig: 2,
        interval: IntervalKind::ProbabilisticallySymmetric,
        gum: Some(gum),
        second_order: None,
    };
    let report = model
        .run(&adaptive_options(
            SEED_ADDITIVE_NORMAL,
            0.95,
            2,
            5.0,
            SYMMETRIC,
            Some(validation),
        ))
        .unwrap();
    let outcome = outcome_of(&report);
    let errors = outcome.standard_errors.unwrap();
    let delta = outcome.delta.unwrap();
    let mut table = Table::new("JCGM 101 Table 2: Y = X1 + X2 + X3 + X4, Xi ~ N(0, 1), p = 0.95");
    table.note(&format!(
        "adaptive, delta/5: {:.2} x 10^6 trials in {} batches (published 1.23 and 1.02 x 10^6), delta = {delta}",
        trials_in_millions(&report),
        outcome.batches
    ));
    assert!(outcome.stabilized);
    assert_eq!(delta, 0.05);
    let analytic_half = 2.0 * 1.959_963_984_540_054;
    table.within(
        "y",
        report.mean.unwrap(),
        0.0,
        4.0 * errors.estimate,
        "analytic, 4s",
    );
    table.within(
        "u(y)",
        report.standard_uncertainty.unwrap(),
        2.0,
        4.0 * errors.standard_uncertainty,
        "analytic, 4s",
    );
    table.within(
        "y_low (symmetric)",
        report.symmetric.low,
        -analytic_half,
        4.0 * errors.symmetric_low,
        "analytic, 4s",
    );
    table.within(
        "y_high (symmetric)",
        report.symmetric.high,
        analytic_half,
        4.0 * errors.symmetric_high,
        "analytic, 4s",
    );
    for (label, published_low, published_high, published_s) in [
        (
            "adaptive 1.23e6",
            -3.92,
            3.93,
            published_adaptive_standard_error(delta),
        ),
        (
            "adaptive 1.02e6",
            -3.92,
            3.92,
            published_adaptive_standard_error(delta),
        ),
    ] {
        let z = |mine: f64, published: f64, ours: f64| {
            (mine - published).abs() / combined(ours, published_s)
        };
        table.within(
            &format!("y_low vs published {label}"),
            report.symmetric.low,
            published_low,
            delta + 0.005,
            &format!(
                "published, delta; z = {:.1}",
                z(report.symmetric.low, published_low, errors.symmetric_low)
            ),
        );
        table.within(
            &format!("y_high vs published {label}"),
            report.symmetric.high,
            published_high,
            delta + 0.005,
            &format!(
                "published, delta; z = {:.1}",
                z(report.symmetric.high, published_high, errors.symmetric_high)
            ),
        );
    }
    let validated = report.validation.unwrap().gum.unwrap();
    table.note(&format!(
        "d_low = {:.4}, d_high = {:.4}, GUF validated: {} (published: 0.00 / 0.01 / Yes and 0.00 / 0.00 / Yes)",
        validated.d_low, validated.d_high, validated.validated
    ));
    assert!(validated.validated);
    table.finish();
    for (trials, row) in [(100_000_u64, "M = 10^5"), (1_000_000, "M = 10^6")] {
        let fixed = model
            .run(&McOptions::fixed(
                SEED_ADDITIVE_NORMAL + u64::from(trials > 100_000),
                probability(0.95),
                trials,
            ))
            .unwrap();
        let sigma_edge = 0.0053 * (1.0e6 / binary64::u64_to_f64(trials)).sqrt();
        assert!(
            (fixed.symmetric.high - analytic_half).abs() <= 4.0 * sigma_edge,
            "{row}"
        );
        assert!(
            (fixed.symmetric.low + analytic_half).abs() <= 4.0 * sigma_edge,
            "{row}"
        );
        assert!(
            (fixed.standard_uncertainty.unwrap() - 2.0).abs() < 0.05,
            "{row}"
        );
        assert!(
            (fixed.symmetric.high - 3.92).abs() <= 0.05
                && (fixed.symmetric.low + 3.92).abs() <= 0.05,
            "{row}: within delta of the published [-3.92, 3.92]"
        );
    }
}

fn rectangular_inputs(count: usize, wide_last: bool) -> Vec<InputSpec> {
    let unit = 3.0_f64.sqrt();
    (1..=count)
        .map(|i| {
            let half = if wide_last && i == count {
                10.0 * unit
            } else {
                unit
            };
            rectangular(&format!("x{i}"), -half, half)
        })
        .collect()
}

#[test]
fn table_3_additive_model_with_rectangular_inputs_of_equal_width() {
    let model = model_of("x1 + x2 + x3 + x4", &rectangular_inputs(4, false));
    let gum = GumInterval::from_coverage_factor(0.0, 2.0, 1.96);
    let validation = ValidationRequest {
        ndig: 2,
        interval: IntervalKind::ProbabilisticallySymmetric,
        gum: Some(gum),
        second_order: None,
    };
    let report = model
        .run(&adaptive_options(
            SEED_ADDITIVE_RECTANGULAR,
            0.95,
            2,
            5.0,
            SYMMETRIC,
            Some(validation),
        ))
        .unwrap();
    let outcome = outcome_of(&report);
    let errors = outcome.standard_errors.unwrap();
    let delta = outcome.delta.unwrap();
    assert!(outcome.stabilized);
    assert_eq!(delta, 0.05);
    let annex_e = 2.0 * 3.0_f64.sqrt() * (2.0 - binary64::pow(0.6, 0.25));
    let mut table = Table::new(
        "JCGM 101 Table 3: the same with rectangular R(-sqrt 3, sqrt 3) inputs, p = 0.95",
    );
    table.note(&format!(
        "adaptive, delta/5: {:.2} x 10^6 trials (published 1.02 and 0.86 x 10^6); Annex E: +-2 sqrt(3) [2 - (3/5)^(1/4)] = {annex_e:.6}",
        trials_in_millions(&report)
    ));
    table.within(
        "y",
        report.mean.unwrap(),
        0.0,
        4.0 * errors.estimate,
        "analytic, 4s",
    );
    table.within(
        "u(y)",
        report.standard_uncertainty.unwrap(),
        2.0,
        4.0 * errors.standard_uncertainty,
        "analytic, 4s",
    );
    table.within(
        "y_low (symmetric)",
        report.symmetric.low,
        -annex_e,
        4.0 * errors.symmetric_low,
        "Annex E, 4s",
    );
    table.within(
        "y_high (symmetric)",
        report.symmetric.high,
        annex_e,
        4.0 * errors.symmetric_high,
        "Annex E, 4s",
    );
    for (label, published_low, published_high) in [
        ("adaptive 1.02e6", -3.88, 3.89),
        ("adaptive 0.86e6", -3.87, 3.87),
        ("M = 10^6 (a)", -3.89, 3.88),
        ("M = 10^6 (b)", -3.88, 3.88),
        ("M = 10^5", -3.90, 3.89),
    ] {
        table.within(
            &format!("y_low vs published {label}"),
            report.symmetric.low,
            published_low,
            delta + 0.005,
            "published, delta",
        );
        table.within(
            &format!("y_high vs published {label}"),
            report.symmetric.high,
            published_high,
            delta + 0.005,
            "published, delta",
        );
    }
    let validated = report.validation.unwrap().gum.unwrap();
    let analytic_distance = 3.92 - annex_e;
    table.within(
        "d_low (GUF 3.92 vs MC)",
        validated.d_low,
        analytic_distance,
        4.0 * errors.symmetric_low,
        "analytic d, 4s",
    );
    table.within(
        "d_high (GUF 3.92 vs MC)",
        validated.d_high,
        analytic_distance,
        4.0 * errors.symmetric_high,
        "analytic d, 4s",
    );
    table.note(&format!(
        "this run: d = ({:.4}, {:.4}), GUF validated: {} (published: 0.04 / 0.03 / Yes and 0.05 / 0.05 / No; the analytic distance {analytic_distance:.4} is below delta = 0.05, so the verdict is Yes unless the run lands 2s away, which is what the published 'No' row was)",
        validated.d_low, validated.d_high, validated.validated
    ));
    assert!(analytic_distance <= delta);
    table.finish();
}

#[test]
fn table_4_additive_model_with_one_wide_rectangular_input() {
    let model = model_of("x1 + x2 + x3 + x4", &rectangular_inputs(4, true));
    let gum = GumInterval::from_coverage_factor(0.0, 103.0_f64.sqrt(), 1.96);
    let validation = ValidationRequest {
        ndig: 2,
        interval: IntervalKind::ProbabilisticallySymmetric,
        gum: Some(gum),
        second_order: None,
    };
    let report = model
        .run(&adaptive_options(
            SEED_ADDITIVE_WIDE,
            0.95,
            2,
            5.0,
            SYMMETRIC,
            Some(validation),
        ))
        .unwrap();
    let outcome = outcome_of(&report);
    let errors = outcome.standard_errors.unwrap();
    let delta = outcome.delta.unwrap();
    assert!(outcome.stabilized);
    assert_eq!(delta, 0.5);
    let exact_sd = 103.0_f64.sqrt();
    let exact_half = 17.015_814_099_866_674;
    let mut table =
        Table::new("JCGM 101 Table 4: the fourth input has standard deviation 10, p = 0.95");
    table.note(&format!(
        "adaptive, delta/5: {:.3} x 10^6 trials (published 0.03 and 0.08 x 10^6), delta = {delta}; the exact half-width of the interval is {exact_half:.6} (convolution of the four uniform distributions)",
        trials_in_millions(&report)
    ));
    table.within(
        "y",
        report.mean.unwrap(),
        0.0,
        4.0 * errors.estimate,
        "analytic, 4s",
    );
    table.within(
        "u(y)",
        report.standard_uncertainty.unwrap(),
        exact_sd,
        4.0 * errors.standard_uncertainty,
        "analytic, 4s",
    );
    table.within(
        "y_low (symmetric)",
        report.symmetric.low,
        -exact_half,
        4.0 * errors.symmetric_low,
        "exact, 4s",
    );
    table.within(
        "y_high (symmetric)",
        report.symmetric.high,
        exact_half,
        4.0 * errors.symmetric_high,
        "exact, 4s",
    );
    for (label, published_u, published_half) in [
        ("adaptive 0.03e6", 10.2, 17.1),
        ("adaptive 0.08e6", 10.1, 17.0),
        ("M = 10^6", 10.1, 17.0),
    ] {
        table.within(
            &format!("u(y) vs published {label}"),
            report.standard_uncertainty.unwrap(),
            published_u,
            delta + 0.05,
            "published, delta",
        );
        table.within(
            &format!("|y_low| vs published {label}"),
            report.symmetric.low.abs(),
            published_half,
            delta + 0.05,
            "published, delta",
        );
        table.within(
            &format!("|y_high| vs published {label}"),
            report.symmetric.high.abs(),
            published_half,
            delta + 0.05,
            "published, delta",
        );
    }
    let validated = report.validation.unwrap().gum.unwrap();
    table.note(&format!(
        "d = ({:.2}, {:.2}), GUF validated: {} (published: 2.8 / 2.8 / No and 2.9 / 2.9 / No)",
        validated.d_low, validated.d_high, validated.validated
    ));
    assert!(!validated.validated);
    assert!((validated.d_low - 2.9).abs() < 0.2 && (validated.d_high - 2.9).abs() < 0.2);
    let one_digit = numerical_tolerance(report.standard_uncertainty.unwrap(), 1).unwrap();
    table.note(&format!(
        "with one significant digit (9.2.4.5), delta = {one_digit}: validated: {}",
        validate_gum_interval(gum, &report.symmetric, one_digit).validated
    ));
    assert!(validate_gum_interval(gum, &report.symmetric, one_digit).validated);
    table.finish();
}

fn mass_model() -> McModel {
    model_of(
        "(mR + dmR) * (1 + (ra - 1.2) * (1 / rW - 1 / rR)) - 100000",
        &[
            gaussian("mR", 100_000.000, 0.050),
            gaussian("dmR", 1.234, 0.020),
            rectangular("ra", 1.10, 1.30),
            rectangular("rW", 7000.0, 9000.0),
            rectangular("rR", 7950.0, 8050.0),
        ],
    )
}

/// GUF2 of 5.1.2 note, JCGM 100: the second-order terms of the standard
/// uncertainty of the mass calibration model. Of the five inputs only the
/// pairs (rho_a, rho_W) and (rho_a, rho_R) have a mixed second derivative at
/// the estimates; the first-order sensitivities of rho_a, rho_W, rho_R are 0.
fn mass_second_order_standard_uncertainty() -> (f64, f64) {
    let first = (0.050_f64 * 0.050 + 0.020 * 0.020).sqrt();
    let m = 100_001.234;
    let ura = 0.10 / 3.0_f64.sqrt();
    let urw = 1000.0 / 3.0_f64.sqrt();
    let urr = 0.05 / 3.0_f64.sqrt();
    let c_w = -m / (8000.0 * 8000.0);
    let c_r = m / (8000.0 * 8000.0);
    let (term_w, term_r) = (c_w * ura * urw, c_r * ura * urr);
    let second = (first * first + term_w * term_w + term_r * term_r).sqrt();
    (first, second)
}

#[test]
fn tables_5_to_7_mass_calibration() {
    let (u_guf1, u_guf2) = mass_second_order_standard_uncertainty();
    let guf1 = GumInterval::from_coverage_factor(1.2340, u_guf1, 1.96);
    let guf2 = GumInterval::from_coverage_factor(1.2340, u_guf2, 1.96);
    let validation = ValidationRequest {
        ndig: 1,
        interval: IntervalKind::Shortest,
        gum: Some(guf1),
        second_order: Some(guf2),
    };
    let report = mass_model()
        .run(&adaptive_options(
            SEED_MASS,
            0.95,
            1,
            5.0,
            SHORTEST,
            Some(validation),
        ))
        .unwrap();
    let outcome = outcome_of(&report);
    let errors = outcome.standard_errors.unwrap();
    let delta = outcome.delta.unwrap();
    assert!(outcome.stabilized);
    assert_eq!(delta, 0.005);
    let (exact_mean, exact_sd) = (1.234, 0.075_435_271_179_380_56);
    let (numeric_low, numeric_high) = (1.084_528_762_088_435_6, 1.383_451_237_911_968);
    let numeric_error = 2.0e-4;
    let mut table = Table::new(
        "JCGM 101 Tables 5 to 7: mass calibration, shortest 95 % interval, deltam in mg",
    );
    table.note(&format!(
        "adaptive, delta/5, one digit: {:.2} x 10^6 trials (published 0.72 x 10^6), delta = {delta}",
        trials_in_millions(&report)
    ));
    table.note(&format!(
        "GUF1: u = {u_guf1:.4}, GUF2: u = {u_guf2:.4} (published 0.0539 and 0.0750)"
    ));
    assert!((u_guf1 - 0.0539).abs() < 5e-5 && (u_guf2 - 0.0750).abs() < 1e-4);
    table.within(
        "y",
        report.mean.unwrap(),
        exact_mean,
        4.0 * errors.estimate,
        "exact E(Y), 4s",
    );
    table.within(
        "u(y)",
        report.standard_uncertainty.unwrap(),
        exact_sd,
        4.0 * errors.standard_uncertainty,
        "exact sd, 4s",
    );
    table.within(
        "y_low (shortest)",
        report.shortest.low,
        numeric_low,
        4.0 * errors.shortest_low + numeric_error,
        "quadrature, 4s + 2e-4",
    );
    table.within(
        "y_high (shortest)",
        report.shortest.high,
        numeric_high,
        4.0 * errors.shortest_high + numeric_error,
        "quadrature, 4s + 2e-4",
    );
    for (label, published_y, published_u, published_low, published_high) in [
        ("JCGM 101 Table 6", 1.2341, 0.0754, 1.0834, 1.3825),
        ("GUM-5 Table 7.2", 1.2340, 0.0755, 1.0843, 1.3838),
    ] {
        table.within(
            &format!("y vs {label}"),
            report.mean.unwrap(),
            published_y,
            delta + 0.00005,
            "published, delta",
        );
        table.within(
            &format!("u(y) vs {label}"),
            report.standard_uncertainty.unwrap(),
            published_u,
            delta + 0.00005,
            "published, delta",
        );
        table.within(
            &format!("y_low vs {label}"),
            report.shortest.low,
            published_low,
            delta + 0.00005,
            "published, delta",
        );
        table.within(
            &format!("y_high vs {label}"),
            report.shortest.high,
            published_high,
            delta + 0.00005,
            "published, delta",
        );
    }
    let validation = report.validation.unwrap();
    let first = validation.gum.unwrap();
    let second = validation.second_order.unwrap();
    table.note(&format!(
        "GUF1: d = ({:.4}, {:.4}), validated: {} (published 0.0451 / 0.0430 / No)",
        first.d_low, first.d_high, first.validated
    ));
    table.note(&format!(
        "GUF2: d = ({:.4}, {:.4}), validated: {} (published 0.0036 / 0.0015 / Yes)",
        second.d_low, second.d_high, second.validated
    ));
    assert!(!first.validated);
    assert!(second.validated);
    let analytic_low = (guf1.low() - numeric_low).abs();
    let analytic_high = (guf1.high() - numeric_high).abs();
    assert!((first.d_low - analytic_low).abs() <= 4.0 * errors.shortest_low + numeric_error);
    assert!((first.d_high - analytic_high).abs() <= 4.0 * errors.shortest_high + numeric_error);
    assert!(
        (first.d_low - 0.0451).abs() < delta / 2.0 && (first.d_high - 0.0430).abs() < delta / 2.0
    );
    table.finish();
}

fn comparison_loss_model(x1: f64, correlation: f64) -> McModel {
    let u = 0.005;
    if correlation == 0.0 {
        model_of(
            "x1 * x1 + x2 * x2",
            &[gaussian("x1", x1, u), gaussian("x2", 0.0, u)],
        )
    } else {
        model_of(
            "x1 * x1 + x2 * x2",
            &[InputSpec::JointGaussian {
                symbols: vec!["x1".to_owned(), "x2".to_owned()],
                means: vec![x1, 0.0],
                covariance: vec![u * u, correlation * u * u, correlation * u * u, u * u],
            }],
        )
    }
}

/// x1, r, then in units of 1e-6: the analytic estimate, standard uncertainty
/// (F.1), the exact shortest 95 % interval; the published Monte Carlo
/// estimate, standard uncertainty and shortest interval; the published GUF
/// first-order interval.
struct ComparisonRow {
    x1: f64,
    r: f64,
    estimate: f64,
    u: f64,
    low: f64,
    high: f64,
    published_estimate: f64,
    published_u: f64,
    published_low: f64,
    published_high: f64,
}

const COMPARISON_ROWS: [ComparisonRow; 6] = [
    ComparisonRow {
        x1: 0.0,
        r: 0.0,
        estimate: 50.0,
        u: 50.0,
        low: 0.0,
        high: 149.786_613_677_699_48,
        published_estimate: 50.0,
        published_u: 50.0,
        published_low: 0.0,
        published_high: 150.0,
    },
    ComparisonRow {
        x1: 0.010,
        r: 0.0,
        estimate: 150.0,
        u: 111.803_398_874_989_49,
        low: 0.0,
        high: 366.005_289_746_775_9,
        published_estimate: 150.0,
        published_u: 112.0,
        published_low: 0.0,
        published_high: 367.0,
    },
    ComparisonRow {
        x1: 0.050,
        r: 0.0,
        estimate: 2550.0,
        u: 502.493_781_056_044_4,
        low: 1_593.569_680_731_543_5,
        high: 3_548.569_825_881_417,
        published_estimate: 2551.0,
        published_u: 502.0,
        published_low: 1590.0,
        published_high: 3543.0,
    },
    ComparisonRow {
        x1: 0.0,
        r: 0.9,
        estimate: 50.0,
        u: 67.268_120_235_368_56,
        low: 0.0,
        high: 185.056_461_141_336_5,
        published_estimate: 50.0,
        published_u: 67.0,
        published_low: 0.0,
        published_high: 185.0,
    },
    ComparisonRow {
        x1: 0.010,
        r: 0.9,
        estimate: 150.0,
        u: 120.519_707_931_939_4,
        low: 12.651_559_128_043_162,
        high: 397.478_781_223_990_5,
        published_estimate: 150.0,
        published_u: 121.0,
        published_low: 13.0,
        published_high: 398.0,
    },
    ComparisonRow {
        x1: 0.050,
        r: 0.9,
        estimate: 2550.0,
        u: 504.504_707_609_354_3,
        low: 1_624.418_573_338_392_7,
        high: 3_554.682_452_138_324,
        published_estimate: 2551.0,
        published_u: 504.0,
        published_low: 1628.0,
        published_high: 3555.0,
    },
];

#[test]
fn tables_8_and_9_comparison_loss() {
    let mut table = Table::new(
        "JCGM 101 Tables 8 and 9: comparison loss, deltaY = X1^2 + X2^2, u(x1) = u(x2) = 0.005, shortest 95 % interval, in units of 1e-6",
    );
    for (index, row) in COMPARISON_ROWS.iter().enumerate() {
        let report = comparison_loss_model(row.x1, row.r)
            .run(&adaptive_options(
                SEED_COMPARISON + u64::try_from(index).unwrap(),
                0.95,
                2,
                1.0,
                SHORTEST,
                None,
            ))
            .unwrap();
        let outcome = outcome_of(&report);
        let errors = outcome.standard_errors.unwrap();
        let scale = 1.0e6;
        let label = format!("x1 = {:.3}, r = {}", row.x1, row.r);
        table.note(&format!(
            "{label}: {:.2} x 10^6 trials, stabilized: {} (delta = {:.2e})",
            trials_in_millions(&report),
            outcome.stabilized,
            outcome.delta.unwrap()
        ));
        assert!(outcome.stabilized, "{label}");
        let published_trials = 1.0e6;
        let ratio = (binary64::u64_to_f64(report.trials) / published_trials).sqrt();
        let published_se = |mine: f64| mine * ratio;
        let z = |mine: f64, published: f64, s: f64| {
            (mine - published).abs() / combined(s, published_se(s))
        };
        let y = report.mean.unwrap() * scale;
        let u = report.standard_uncertainty.unwrap() * scale;
        let (s_y, s_u) = (errors.estimate * scale, errors.standard_uncertainty * scale);
        let (s_low, s_high) = (errors.shortest_low * scale, errors.shortest_high * scale);
        table.within(
            &format!("{label}: y"),
            y,
            row.estimate,
            4.0 * s_y,
            "F.1 exact, 4s",
        );
        table.within(
            &format!("{label}: u(y)"),
            u,
            row.u,
            4.0 * s_u,
            "F.1 exact, 4s",
        );
        table.within(
            &format!("{label}: y_low"),
            report.shortest.low * scale,
            row.low,
            4.0 * s_low + 1e-9,
            "exact distribution, 4s",
        );
        table.within(
            &format!("{label}: y_high"),
            report.shortest.high * scale,
            row.high,
            4.0 * s_high,
            "exact distribution, 4s",
        );
        let tolerance = |s: f64, unit: f64| 4.0 * combined(s, published_se(s)) + 0.5 * unit;
        table.within(
            &format!("{label}: y vs published"),
            y,
            row.published_estimate,
            tolerance(s_y, 1.0),
            &format!(
                "published M = 10^6; z = {:.1}",
                z(y, row.published_estimate, s_y)
            ),
        );
        table.within(
            &format!("{label}: u(y) vs published"),
            u,
            row.published_u,
            tolerance(s_u, 1.0),
            &format!("published M = 10^6; z = {:.1}", z(u, row.published_u, s_u)),
        );
        table.within(
            &format!("{label}: y_low vs published"),
            report.shortest.low * scale,
            row.published_low,
            tolerance(s_low, 1.0),
            &format!(
                "published M = 10^6; z = {:.1}",
                z(report.shortest.low * scale, row.published_low, s_low)
            ),
        );
        table.within(
            &format!("{label}: y_high vs published"),
            report.shortest.high * scale,
            row.published_high,
            tolerance(s_high, 1.0),
            &format!(
                "published M = 10^6; z = {:.1}",
                z(report.shortest.high * scale, row.published_high, s_high)
            ),
        );
    }
    table.finish();
}

#[test]
fn annex_f_the_expectation_the_variance_and_the_intervals_at_zero_estimates() {
    let u = 0.005_f64;
    let p = 0.95_f64;
    let report = comparison_loss_model(0.0, 0.0)
        .run(&adaptive_options(
            SEED_COMPARISON + 100,
            p,
            2,
            1.0,
            BOTH,
            None,
        ))
        .unwrap();
    let errors = outcome_of(&report).standard_errors.unwrap();
    let mut table =
        Table::new("JCGM 101 Annex F: x1 = x2 = 0, r = 0, u = 0.005, deltaY = u^2 chi-squared(2)");
    table.within(
        "E(deltaY) = 2 u^2 (F.2.4)",
        report.mean.unwrap(),
        2.0 * u * u,
        4.0 * errors.estimate,
        "F.2.4, 4s",
    );
    table.within(
        "u(deltaY) = 2 u^2 (F.2.4)",
        report.standard_uncertainty.unwrap(),
        2.0 * u * u,
        4.0 * errors.standard_uncertainty,
        "F.2.4, 4s",
    );
    let shortest_high = -2.0 * u * u * binary64::log(1.0 - p);
    table.within(
        "shortest 95 % interval, low = 0 (F.2.7)",
        report.shortest.low,
        0.0,
        4.0 * errors.shortest_low + 1e-12,
        "F.2.7, 4s",
    );
    table.within(
        "shortest 95 % interval, high (F.2.7: 0.000 149 8)",
        report.shortest.high,
        shortest_high,
        4.0 * errors.shortest_high,
        "F.2.7, 4s",
    );
    assert!((shortest_high - 0.000_149_8).abs() < 5e-8);
    let symmetric_low = -2.0 * u * u * binary64::log(0.975);
    let symmetric_high = -2.0 * u * u * binary64::log(0.025);
    table.within(
        "symmetric 95 % interval, low (F.2.8: 0.000 001 3)",
        report.symmetric.low,
        symmetric_low,
        4.0 * errors.symmetric_low,
        "F.2.8, 4s",
    );
    table.within(
        "symmetric 95 % interval, high (F.2.8: 0.000 184 4)",
        report.symmetric.high,
        symmetric_high,
        4.0 * errors.symmetric_high,
        "F.2.8, 4s",
    );
    assert!(
        (symmetric_low - 0.000_001_3).abs() < 5e-8 && (symmetric_high - 0.000_184_4).abs() < 5e-8
    );
    let exact_ratio = (symmetric_high - symmetric_low) / shortest_high;
    assert!(
        exact_ratio > 1.2 && exact_ratio < 1.25,
        "F.2.8: 20 % longer"
    );
    table.within(
        "symmetric length / shortest length (F.2.8: 20 % longer)",
        (report.symmetric.high - report.symmetric.low)
            / (report.shortest.high - report.shortest.low),
        exact_ratio,
        0.01,
        "exact ratio, 1 %",
    );
    table.finish();
}

/// Table 10 as printed (sigma 25, 6, 4, 7) and Table 8.1 of GUM-5 (the same
/// with 5.8, 3.9, 6.7, the unrounded 13/sqrt(5), 10/2.57, 20/3).
fn gauge_inputs(sigma: [f64; 4]) -> Vec<InputSpec> {
    let t = |symbol: &str, location: f64, scale: f64, nu: f64| {
        input(
            symbol,
            Distribution::StudentT {
                location,
                scale,
                degrees_of_freedom: nu,
            },
        )
    };
    vec![
        t("Ls", 50_000_623.0, sigma[0], 18.0),
        t("D", 215.0, sigma[1], 24.0),
        t("d1", 0.0, sigma[2], 5.0),
        t("d2", 0.0, sigma[3], 8.0),
        rectangular("als", 9.5e-6, 13.5e-6),
        gaussian("th0", -0.1, 0.2),
        input(
            "De",
            Distribution::Arcsine {
                lower: -0.5,
                upper: 0.5,
            },
        ),
        input(
            "dal",
            Distribution::CurvilinearTrapezoid {
                lower: -1.0e-6,
                upper: 1.0e-6,
                d: 0.1e-6,
            },
        ),
        input(
            "dth",
            Distribution::CurvilinearTrapezoid {
                lower: -0.050,
                upper: 0.050,
                d: 0.025,
            },
        ),
    ]
}

const MODEL_37: &str = "Ls + D + d1 + d2 - Ls * (dal * (th0 + De) + als * dth) - 50000000";
const MODEL_36: &str =
    "(Ls * (1 + als * (th0 + De - dth)) + D + d1 + d2) / (1 + (als + dal) * (th0 + De)) - 50000000";

/// The exact mean and standard deviation of model (37) for the inputs of
/// Table 10: every term but Ls, D, d1, d2 has zero mean and they are
/// uncorrelated with each other, so the variance is the sum of those of the
/// t inputs and of E(Ls^2) E(dalpha^2) E((theta0 + Delta)^2) and
/// E(Ls^2) E(alpha_s^2) E(dtheta^2).
fn gauge_exact_sd(sigma: [f64; 4]) -> f64 {
    let t_variance = |s: f64, nu: f64| s * s * nu / (nu - 2.0);
    let sum = t_variance(sigma[0], 18.0)
        + t_variance(sigma[1], 24.0)
        + t_variance(sigma[2], 5.0)
        + t_variance(sigma[3], 8.0);
    let e_ls2 = 50_000_623.0 * 50_000_623.0 + t_variance(sigma[0], 18.0);
    let var_dal = 4.0e-12 / 12.0 + (0.1e-6) * (0.1e-6) / 9.0;
    let var_dth = 0.01 / 12.0 + 0.025 * 0.025 / 9.0;
    let e_theta2 = 0.04 + 0.01 + 0.125;
    let e_als2 = 11.5e-6 * 11.5e-6 + 16.0e-12 / 12.0;
    (sum + e_ls2 * var_dal * e_theta2 + e_ls2 * e_als2 * var_dth).sqrt()
}

#[test]
fn tables_10_and_11_gauge_block() {
    let mut table =
        Table::new("JCGM 101 Tables 10 and 11: gauge block, deltaL in nm, shortest 99 % interval");
    let guf = GumInterval::from_coverage_factor(838.0, 32.0, 2.920_781_622_425_1);
    for (label, sigma, formula, exact_sd) in [
        (
            "model (37), Table 10 sigmas",
            [25.0, 6.0, 4.0, 7.0],
            MODEL_37,
            Some(35.808_078_603_008_73),
        ),
        (
            "model (37), GUM-5 sigmas",
            [25.0, 13.0 / 5.0_f64.sqrt(), 10.0 / 2.57, 20.0 / 3.0],
            MODEL_37,
            Some(35.669_476_356_863_08),
        ),
        (
            "model (36), Table 10 sigmas",
            [25.0, 6.0, 4.0, 7.0],
            MODEL_36,
            None,
        ),
    ] {
        if let Some(value) = exact_sd {
            assert!((gauge_exact_sd(sigma) - value).abs() < 1e-9, "{label}");
        }
        let validation = ValidationRequest {
            ndig: 2,
            interval: IntervalKind::Shortest,
            gum: Some(guf),
            second_order: None,
        };
        let report = model_of(formula, &gauge_inputs(sigma))
            .run(&adaptive_options(
                SEED_GAUGE,
                0.99,
                2,
                1.0,
                SHORTEST,
                Some(validation),
            ))
            .unwrap();
        let outcome = outcome_of(&report);
        let errors = outcome.standard_errors.unwrap();
        let delta = outcome.delta.unwrap();
        table.note(&format!(
            "{label}: {:.2} x 10^6 trials (published 1.26), stabilized: {}, delta = {delta}",
            trials_in_millions(&report),
            outcome.stabilized
        ));
        assert!(outcome.stabilized, "{label}");
        assert_eq!(delta, 0.5);
        table.within(
            &format!("{label}: y"),
            report.mean.unwrap(),
            838.0,
            4.0 * errors.estimate + 1e-3,
            "exact E(Y) = 838, 4s",
        );
        if let Some(value) = exact_sd {
            table.within(
                &format!("{label}: u(y)"),
                report.standard_uncertainty.unwrap(),
                value,
                4.0 * errors.standard_uncertainty,
                "exact sd, 4s",
            );
        }
        table.within(
            &format!("{label}: y vs published 838"),
            report.mean.unwrap(),
            838.0,
            delta + 0.5,
            "published, delta + 0.5",
        );
        table.within(
            &format!("{label}: u(y) vs published 36"),
            report.standard_uncertainty.unwrap(),
            36.0,
            delta + 0.5,
            "published, delta + 0.5",
        );
        let tolerance = |s: f64| 4.0 * combined(s, published_adaptive_standard_error(delta)) + 0.5;
        if sigma[1] == 6.0 {
            table.within(
                &format!("{label}: y_low vs published 745"),
                report.shortest.low,
                745.0,
                tolerance(errors.shortest_low),
                "published, 4 sigma + 0.5 (rounding)",
            );
            table.within(
                &format!("{label}: y_high vs published 932"),
                report.shortest.high,
                932.0,
                tolerance(errors.shortest_high),
                "published, 4 sigma + 0.5 (rounding)",
            );
        } else {
            let width = report.shortest.high - report.shortest.low;
            table.note(&format!(
                "{label}: the published [745, 932] used Table 10's rounded sigmas; with the unrounded ones the interval is {:.2} nm shorter (width {width:.2} against 187)",
                187.0 - width
            ));
        }
        let validated = report.validation.unwrap().gum.unwrap();
        table.note(&format!(
            "{label}: against the GUF interval [{:.1}, {:.1}] (t, nu = 16): d = ({:.2}, {:.2}), validated: {}",
            guf.low(),
            guf.high(),
            validated.d_low,
            validated.d_high,
            validated.validated
        ));
    }
    table.note("GUF: 838, 32, [745, 931] (published) against MCM 838, 36, [745, 932]");
    table.finish();
}

#[test]
fn table_11_models_36_and_37_agree_to_the_digits_given() {
    let sigma = [25.0, 6.0, 4.0, 7.0];
    let options = McOptions::fixed(SEED_GAUGE + 1, probability(0.95), 400_000);
    let linear = model_of(MODEL_37, &gauge_inputs(sigma))
        .run(&options)
        .unwrap();
    let nonlinear = model_of(MODEL_36, &gauge_inputs(sigma))
        .run(&options)
        .unwrap();
    assert!((linear.mean.unwrap() - nonlinear.mean.unwrap()).abs() < 0.01);
    assert!(
        (linear.standard_uncertainty.unwrap() - nonlinear.standard_uncertainty.unwrap()).abs()
            < 0.01
    );
    assert!((linear.shortest.low - nonlinear.shortest.low).abs() < 0.05);
    assert!((linear.shortest.high - nonlinear.shortest.high).abs() < 0.05);
    assert!((linear.symmetric.low - nonlinear.symmetric.low).abs() < 0.05);
}

#[test]
fn table_11_at_95_percent() {
    let sigma = [25.0, 6.0, 4.0, 7.0];
    let report = model_of(MODEL_37, &gauge_inputs(sigma))
        .run(&adaptive_options(
            SEED_GAUGE + 2,
            0.95,
            2,
            1.0,
            SHORTEST,
            None,
        ))
        .unwrap();
    let outcome = outcome_of(&report);
    eprintln!(
        "\nGauge block, model (37), p = 0.95: {:.2} x 10^6 trials (published 0.53), y = {:.3}, u = {:.3}, shortest [{:.2}, {:.2}], symmetric [{:.2}, {:.2}]",
        trials_in_millions(&report),
        report.mean.unwrap(),
        report.standard_uncertainty.unwrap(),
        report.shortest.low,
        report.shortest.high,
        report.symmetric.low,
        report.symmetric.high
    );
    assert!(outcome.stabilized);
    assert!(
        report.trials > 200_000 && report.trials < 3_000_000,
        "published 0.53 x 10^6"
    );
    let k95 = 2.119_905_299_221_254_6;
    let errors = outcome.standard_errors.unwrap();
    let half = (report.shortest.high - report.shortest.low) / 2.0;
    assert!(half > k95 * 30.0 && half < k95 * 38.0, "{half}");
    assert!((report.mean.unwrap() - 838.0).abs() < 4.0 * errors.estimate + 1e-3);
}

/// Every error of the Monte Carlo layer is written in words that name what
/// went wrong, with its parameters, and every kind of trial failure has its
/// stable name.
#[test]
fn every_error_is_written_in_words() {
    use super::error::{FailureKind, McError, TrialFailure};
    let first = TrialFailure {
        kind: FailureKind::Domain,
        site: "sqrt",
    };
    let cases = [
        (McError::UnknownSymbol { name: "q".into() }, "q"),
        (McError::DuplicateSymbol { name: "q".into() }, "q"),
        (
            McError::StreamCollision {
                first: "a".into(),
                second: "b".into(),
            },
            "b",
        ),
        (McError::InvalidFormula { reason: "arity" }, "arity"),
        (McError::LiteralOverflow, "binary64"),
        (McError::WorkExceeded { evaluated: 7 }, "7"),
        (
            McError::InvalidDistribution {
                symbol: "x".into(),
                reason: "width",
            },
            "width",
        ),
        (McError::InvalidCovariance { reason: "square" }, "square"),
        (McError::InvalidOptions { reason: "trials" }, "trials"),
        (
            McError::ModelUndefined {
                evaluated: 9,
                failed: 3,
                first,
            },
            "sqrt",
        ),
        (McError::NoValidTrials { evaluated: 5 }, "5"),
        (
            McError::TooFewTrials {
                valid: 11,
                needed: 12,
            },
            "12",
        ),
        (McError::OutOfMemory { trials: 13 }, "13"),
        (McError::Internal { what: "defect" }, "defect"),
    ];
    for (error, word) in cases {
        let text = error.to_string();
        assert!(text.contains(word), "{error:?}: {text}");
        let source: &dyn std::error::Error = &error;
        assert!(source.source().is_none());
    }
    let names: Vec<&str> = [
        FailureKind::DivisionByZero,
        FailureKind::Domain,
        FailureKind::NonFinite,
    ]
    .into_iter()
    .map(FailureKind::as_str)
    .collect();
    assert_eq!(names, ["division_by_zero", "domain", "non_finite"]);
}
