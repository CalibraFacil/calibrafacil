//! Tests of the procedure: the fixed and the adaptive run, the report, the
//! policy for trials where the model is undefined, the properties that make a
//! run reproducible, and the memory cap.

use super::*;
use crate::mc::distribution::InputSpec;
use crate::mc::summary::{median, summarize};
use crate::mc::test_support::{gaussian, model_of, probability, rectangular, student_t};
use crate::mc::validation::{GumInterval, validate_gum_interval};

fn two_normals() -> McModel {
    model_of(
        "x1 + x2",
        &[gaussian("x1", 0.0, 1.0), gaussian("x2", 0.0, 1.0)],
    )
}

fn fixed(seed: u64, p: f64, trials: u64) -> McOptions {
    McOptions::fixed(seed, probability(p), trials)
}

#[test]
fn a_fixed_run_reports_everything_of_spec_7() {
    let report = two_normals().run(&fixed(1, 0.95, 200_000)).unwrap();
    let sigma = 2.0_f64.sqrt();
    assert_eq!(report.trials, 200_000);
    assert_eq!(report.valid_trials, 200_000);
    assert_eq!(report.failures, FailureTally::default());
    assert_eq!(report.procedure, ProcedureOutcome::Fixed);
    assert_eq!(report.coverage_count, 190_000);
    assert_eq!(report.symmetric.first_rank, 5_000);
    assert!(report.mean.unwrap().abs() <= 4.5 * sigma / 200_000.0_f64.sqrt());
    assert!((report.standard_uncertainty.unwrap() / sigma - 1.0).abs() < 0.01);
    assert!(report.median.abs() < 0.02);
    assert!((report.symmetric.high - 1.959_963_985 * sigma).abs() < 0.04);
    assert!((report.symmetric.low + 1.959_963_985 * sigma).abs() < 0.04);
    assert!(report.skewness.unwrap().abs() < 0.03);
    assert!(report.excess_kurtosis.unwrap().abs() < 0.06);
    assert!(report.minimum < -4.0 && report.maximum > 4.0);
    assert!(
        report.shortest.high - report.shortest.low <= report.symmetric.high - report.symmetric.low
    );
    assert!(report.heavy_tailed_inputs.is_empty());
    assert_eq!(report.validation, None);
}

#[test]
fn a_run_is_a_function_of_model_seed_and_options() {
    let a = two_normals().run(&fixed(7, 0.95, 50_000)).unwrap();
    let b = two_normals().run(&fixed(7, 0.95, 50_000)).unwrap();
    let c = two_normals().run(&fixed(8, 0.95, 50_000)).unwrap();
    assert_eq!(a, b);
    assert_ne!(a.mean, c.mean);
    assert_ne!(a.symmetric, c.symmetric);
}

#[test]
fn a_run_that_stops_after_t_trials_is_the_fixed_run_of_t_trials() {
    let model = two_normals();
    let adaptive = McOptions {
        procedure: Procedure::Adaptive(AdaptiveOptions {
            ndig: 1,
            ..AdaptiveOptions::default()
        }),
        ..McOptions::adaptive(5, probability(0.95))
    };
    let report = model.run(&adaptive).unwrap();
    let ProcedureOutcome::Adaptive(outcome) = report.procedure else {
        panic!("not adaptive");
    };
    assert!(outcome.stabilized && outcome.batches >= 2);
    assert_eq!(report.trials, outcome.batches * outcome.batch_trials);
    let same_total = model.run(&fixed(5, 0.95, report.trials)).unwrap();
    for (a, b) in [
        (report.mean, same_total.mean),
        (report.standard_uncertainty, same_total.standard_uncertainty),
        (report.skewness, same_total.skewness),
        (report.excess_kurtosis, same_total.excess_kurtosis),
    ] {
        assert_eq!(a.map(f64::to_bits), b.map(f64::to_bits));
    }
    assert_eq!(report.median.to_bits(), same_total.median.to_bits());
    assert_eq!(report.symmetric, same_total.symmetric);
    assert_eq!(report.shortest, same_total.shortest);
    assert_eq!(report.coverage_count, same_total.coverage_count);
}

#[test]
fn the_result_does_not_depend_on_the_batch_size() {
    let model = model_of(
        "exp(x1) + x2 * x2",
        &[gaussian("x1", 0.0, 0.5), rectangular("x2", -1.0, 2.0)],
    );
    let never_stabilizes = |batch: u64| McOptions {
        procedure: Procedure::Adaptive(AdaptiveOptions {
            ndig: 15,
            batch_trials: Some(batch),
            max_trials: 60_000,
            minimum_batches: 2,
            ..AdaptiveOptions::default()
        }),
        ..McOptions::adaptive(9, probability(0.95))
    };
    let reports: Vec<McReport> = [10_000, 15_000, 20_000, 30_000]
        .iter()
        .map(|&batch| model.run(&never_stabilizes(batch)).unwrap())
        .collect();
    for report in &reports {
        assert_eq!(report.trials, 60_000);
        let ProcedureOutcome::Adaptive(outcome) = report.procedure else {
            panic!("not adaptive");
        };
        assert!(!outcome.stabilized);
    }
    for report in &reports[1..] {
        assert_eq!(
            report.mean.map(f64::to_bits),
            reports[0].mean.map(f64::to_bits)
        );
        assert_eq!(
            report.standard_uncertainty.map(f64::to_bits),
            reports[0].standard_uncertainty.map(f64::to_bits)
        );
        assert_eq!(report.median.to_bits(), reports[0].median.to_bits());
        assert_eq!(report.symmetric, reports[0].symmetric);
        assert_eq!(report.shortest, reports[0].shortest);
        assert_eq!(
            report.skewness.map(f64::to_bits),
            reports[0].skewness.map(f64::to_bits)
        );
    }
}

#[test]
fn the_result_does_not_depend_on_the_order_of_evaluation() {
    let model = model_of(
        "x1 / (2 + x2) + x3",
        &[
            gaussian("x1", 1.0, 0.2),
            rectangular("x2", -1.0, 1.0),
            student_t("x3", 0.0, 1.0, 9.0),
        ],
    );
    let trials: u64 = 30_011;
    let seed = 77;
    let report = model.run(&fixed(seed, 0.9, trials)).unwrap();
    let step = 12_347;
    let mut workspace = model.workspace();
    let mut values = Vec::new();
    for k in 0..trials {
        let trial = (k * step + 5) % trials;
        values.push(model.trial(seed, trial, &mut workspace).unwrap());
    }
    values.sort_unstable_by(f64::total_cmp);
    let summary = summarize(&values, probability(0.9)).unwrap();
    assert_eq!(
        report.mean.map(f64::to_bits),
        Some(summary.moments.mean.to_bits())
    );
    assert_eq!(
        report.standard_uncertainty.map(f64::to_bits),
        summary.moments.standard_deviation().map(f64::to_bits)
    );
    assert_eq!(report.median.to_bits(), median(&values).unwrap().to_bits());
    assert_eq!(report.symmetric, summary.symmetric);
    assert_eq!(report.shortest, summary.shortest);
    let mut reversed = Vec::new();
    for trial in (0..trials).rev() {
        reversed.push(model.trial(seed, trial, &mut workspace).unwrap());
    }
    reversed.sort_unstable_by(f64::total_cmp);
    assert_eq!(
        reversed.iter().map(|x| x.to_bits()).collect::<Vec<_>>(),
        values.iter().map(|x| x.to_bits()).collect::<Vec<_>>()
    );
}

#[test]
fn a_trial_does_not_remember_the_one_before() {
    let model = model_of(
        "if_zero(x1 - 1, 7, x1 * x2)",
        &[rectangular("x1", 0.0, 2.0), gaussian("x2", 0.0, 1.0)],
    );
    let mut shared = model.workspace();
    for trial in [5_u64, 2, 900, 2, 5] {
        let alone = model.trial(3, trial, &mut model.workspace()).unwrap();
        let reused = model.trial(3, trial, &mut shared).unwrap();
        assert_eq!(alone.to_bits(), reused.to_bits());
    }
}

#[test]
fn the_batch_of_the_adaptive_procedure_is_max_of_j_and_ten_thousand() {
    let model = two_normals();
    let run_with_cap = |p: f64, cap: u64| {
        model.run(&McOptions {
            procedure: Procedure::Adaptive(AdaptiveOptions {
                ndig: 15,
                max_trials: cap,
                minimum_batches: 2,
                ..AdaptiveOptions::default()
            }),
            ..McOptions::adaptive(1, probability(p))
        })
    };
    let ProcedureOutcome::Adaptive(light) = run_with_cap(0.95, 20_000).unwrap().procedure else {
        panic!("not adaptive");
    };
    assert_eq!(light.batch_trials, 10_000);
    let ProcedureOutcome::Adaptive(heavy) = run_with_cap(0.999, 200_000).unwrap().procedure else {
        panic!("not adaptive");
    };
    assert_eq!(heavy.batch_trials, 100_000);
    assert!(matches!(
        run_with_cap(0.999, 150_000),
        Err(McError::InvalidOptions { .. })
    ));
    assert!(matches!(
        run_with_cap(0.9999, 1_000_000),
        Err(McError::InvalidOptions { .. })
    ));
}

#[test]
fn the_adaptive_procedure_reports_the_tolerance_and_the_standard_errors_it_tested() {
    let report = two_normals()
        .run(&McOptions {
            procedure: Procedure::Adaptive(AdaptiveOptions {
                ndig: 2,
                tolerance_divisor: 5.0,
                ..AdaptiveOptions::default()
            }),
            ..McOptions::adaptive(2, probability(0.95))
        })
        .unwrap();
    let ProcedureOutcome::Adaptive(outcome) = report.procedure else {
        panic!("not adaptive");
    };
    assert!(outcome.stabilized);
    assert_eq!(outcome.ndig, 2);
    assert_eq!(outcome.tolerance_divisor, 5.0);
    let delta = outcome.delta.unwrap();
    assert_eq!(
        delta,
        numerical_tolerance(report.standard_uncertainty.unwrap(), 2).unwrap()
    );
    assert_eq!(outcome.test_tolerance, Some(delta / 5.0));
    let errors = outcome.standard_errors.unwrap();
    for error in [
        errors.estimate,
        errors.standard_uncertainty,
        errors.symmetric_low,
        errors.symmetric_high,
        errors.shortest_low,
        errors.shortest_high,
    ] {
        assert!(2.0 * error <= delta / 5.0 * 1.5, "{error}");
    }
    assert!(report.trials > 100_000);
}

#[test]
fn when_the_cap_is_reached_the_report_says_the_run_did_not_stabilize() {
    let report = two_normals()
        .run(&McOptions {
            procedure: Procedure::Adaptive(AdaptiveOptions {
                ndig: 6,
                max_trials: 45_000,
                minimum_batches: 2,
                ..AdaptiveOptions::default()
            }),
            ..McOptions::adaptive(2, probability(0.95))
        })
        .unwrap();
    let ProcedureOutcome::Adaptive(outcome) = report.procedure else {
        panic!("not adaptive");
    };
    assert!(!outcome.stabilized);
    assert_eq!(outcome.batches, 4);
    assert_eq!(report.trials, 40_000);
}

#[test]
fn a_constant_output_stabilizes_at_once_and_has_no_tolerance() {
    let model = model_of("3 + 0 * x1", &[gaussian("x1", 0.0, 1.0)]);
    let report = model
        .run(&McOptions::adaptive(1, probability(0.95)))
        .unwrap();
    let ProcedureOutcome::Adaptive(outcome) = report.procedure else {
        panic!("not adaptive");
    };
    assert!(outcome.stabilized);
    assert_eq!(outcome.batches, DEFAULT_MINIMUM_BATCHES);
    assert_eq!(outcome.delta, None);
    assert_eq!(report.mean, Some(3.0));
    assert_eq!(report.standard_uncertainty, Some(0.0));
    assert_eq!(report.skewness, None);
    assert_eq!(report.excess_kurtosis, None);
    assert_eq!((report.symmetric.low, report.symmetric.high), (3.0, 3.0));
}

#[test]
fn options_outside_their_domain_are_refused() {
    let model = two_normals();
    let p = probability(0.95);
    for options in [
        fixed(1, 0.95, 0),
        fixed(1, 0.95, MAX_TRIALS + 1),
        McOptions {
            procedure: Procedure::Adaptive(AdaptiveOptions {
                ndig: 0,
                ..AdaptiveOptions::default()
            }),
            ..McOptions::adaptive(1, p)
        },
        McOptions {
            procedure: Procedure::Adaptive(AdaptiveOptions {
                tolerance_divisor: 0.5,
                ..AdaptiveOptions::default()
            }),
            ..McOptions::adaptive(1, p)
        },
        McOptions {
            procedure: Procedure::Adaptive(AdaptiveOptions {
                tolerance_divisor: f64::NAN,
                ..AdaptiveOptions::default()
            }),
            ..McOptions::adaptive(1, p)
        },
        McOptions {
            procedure: Procedure::Adaptive(AdaptiveOptions {
                batch_trials: Some(0),
                ..AdaptiveOptions::default()
            }),
            ..McOptions::adaptive(1, p)
        },
        McOptions {
            procedure: Procedure::Adaptive(AdaptiveOptions {
                max_trials: MAX_TRIALS + 1,
                ..AdaptiveOptions::default()
            }),
            ..McOptions::adaptive(1, p)
        },
        McOptions {
            procedure: Procedure::Adaptive(AdaptiveOptions {
                max_trials: 15_000,
                ..AdaptiveOptions::default()
            }),
            ..McOptions::adaptive(1, p)
        },
        McOptions {
            procedure: Procedure::Adaptive(AdaptiveOptions {
                minimum_batches: 1,
                ..AdaptiveOptions::default()
            }),
            ..McOptions::adaptive(1, p)
        },
        McOptions {
            procedure: Procedure::Adaptive(AdaptiveOptions {
                minimum_batches: 10,
                max_trials: 99_999,
                ..AdaptiveOptions::default()
            }),
            ..McOptions::adaptive(1, p)
        },
    ] {
        assert!(
            matches!(model.run(&options), Err(McError::InvalidOptions { .. })),
            "{options:?}"
        );
    }
}

#[test]
fn too_few_trials_for_the_coverage_probability_is_an_error() {
    let model = two_normals();
    assert!(matches!(
        model.run(&fixed(1, 0.999, 100)),
        Err(McError::TooFewTrials { valid: 100, .. })
    ));
    assert!(model.run(&fixed(1, 0.99, 100)).is_ok());
}

fn square_root_model() -> McModel {
    model_of("sqrt(x1)", &[gaussian("x1", 0.1, 0.1)])
}

#[test]
fn trials_outside_the_domain_are_refused_by_default_and_counted() {
    let outcome = square_root_model().run(&fixed(1, 0.95, 50_000));
    let Err(McError::ModelUndefined {
        evaluated,
        failed,
        first,
    }) = outcome
    else {
        panic!("expected ModelUndefined, got {outcome:?}");
    };
    assert_eq!(evaluated, 50_000);
    let share = binary64::u64_to_f64(failed) / 50_000.0;
    assert!((share - 0.1587).abs() < 0.01, "{share}");
    assert_eq!((first.kind, first.site), (FailureKind::Domain, "sqrt"));
}

#[test]
fn the_discarding_policy_reports_the_counts_and_the_statistics_of_the_defined_draws() {
    let options = McOptions {
        domain_policy: DomainPolicy::DiscardUndefined,
        ..fixed(1, 0.95, 50_000)
    };
    let report = square_root_model().run(&options).unwrap();
    assert_eq!(report.trials, 50_000);
    assert_eq!(report.valid_trials + report.failures.total(), 50_000);
    assert_eq!(report.failures.domain, report.failures.total());
    assert_eq!(
        report.failures.division_by_zero + report.failures.non_finite,
        0
    );
    let first = report.failures.first.unwrap();
    assert_eq!(
        (first.failure.kind, first.failure.site),
        (FailureKind::Domain, "sqrt")
    );
    assert!(report.minimum >= 0.0);
    assert!(report.failures.total() > 6_000 && report.failures.total() < 9_500);
}

#[test]
fn the_failure_counts_are_by_kind() {
    let model = model_of(
        "1 / x1 + sqrt(x2)",
        &[rectangular("x1", -1.0, 1.0), rectangular("x2", -1.0, 3.0)],
    );
    let options = McOptions {
        domain_policy: DomainPolicy::DiscardUndefined,
        ..fixed(4, 0.9, 20_000)
    };
    let report = model.run(&options).unwrap();
    assert_eq!(report.failures.division_by_zero, 0);
    assert!(report.failures.domain > 4_000);
    let always = model_of("1 / x1", &[gaussian("x1", 0.0, 0.0)]);
    assert!(matches!(
        always.run(&options),
        Err(McError::NoValidTrials { evaluated: 20_000 })
    ));
    assert!(matches!(
        always.run(&fixed(1, 0.9, 100)),
        Err(McError::ModelUndefined { failed: 100, .. })
    ));
}

#[test]
fn an_overflow_of_a_draw_is_a_non_finite_failure() {
    let model = model_of("x1", &[student_t("x1", 0.0, 1e300, 0.4)]);
    let options = McOptions {
        domain_policy: DomainPolicy::DiscardUndefined,
        ..fixed(1, 0.9, 20_000)
    };
    let report = model.run(&options).unwrap();
    assert!(report.failures.non_finite > 0);
    assert_eq!(report.failures.domain + report.failures.division_by_zero, 0);
    assert_eq!(report.failures.first.unwrap().failure.site, "draw");
}

#[test]
fn a_t_input_with_few_degrees_of_freedom_removes_the_moments_that_do_not_exist() {
    let report_for = |nu: f64| {
        model_of(
            "x1 + x2",
            &[gaussian("x1", 0.0, 1.0), student_t("x2", 0.0, 1.0, nu)],
        )
        .run(&fixed(3, 0.95, 40_000))
        .unwrap()
    };
    for nu in [0.5, 1.0, 2.0] {
        let report = report_for(nu);
        assert_eq!(
            (report.mean, report.standard_uncertainty),
            (None, None),
            "nu = {nu}"
        );
        assert_eq!((report.skewness, report.excess_kurtosis), (None, None));
        assert!(report.median.is_finite());
        assert!(
            report.symmetric.low < report.symmetric.high
                && report.shortest.low < report.shortest.high
        );
        assert_eq!(report.heavy_tailed_inputs, vec![("x2".to_owned(), nu)]);
    }
    let three = report_for(3.0);
    assert!(three.mean.is_some() && three.standard_uncertainty.is_some());
    assert!(three.skewness.is_none() && three.excess_kurtosis.is_none());
    let four = report_for(4.0);
    assert!(four.skewness.is_some() && four.excess_kurtosis.is_none());
    let five = report_for(5.0);
    assert!(five.skewness.is_some() && five.excess_kurtosis.is_some());
    assert!(five.heavy_tailed_inputs.is_empty());
    let infinite = report_for(f64::INFINITY);
    assert!(infinite.excess_kurtosis.is_some() && infinite.heavy_tailed_inputs.is_empty());
}

#[test]
fn a_t_input_the_formula_does_not_read_does_not_remove_anything() {
    let report = model_of(
        "x1",
        &[gaussian("x1", 0.0, 1.0), student_t("x2", 0.0, 1.0, 1.0)],
    )
    .run(&fixed(3, 0.95, 20_000))
    .unwrap();
    assert!(report.mean.is_some() && report.heavy_tailed_inputs.is_empty());
}

#[test]
fn inputs_the_formula_does_not_read_are_not_drawn_and_do_not_change_the_others() {
    let plain = model_of("x1 * 2", &[gaussian("x1", 1.0, 0.5)]);
    let with_extra = model_of(
        "x1 * 2",
        &[gaussian("x1", 1.0, 0.5), rectangular("unused", 0.0, 1.0)],
    );
    let a = plain.run(&fixed(6, 0.95, 30_000)).unwrap();
    let b = with_extra.run(&fixed(6, 0.95, 30_000)).unwrap();
    assert_eq!(a, b);
}

#[test]
fn symbols_must_be_defined_once_and_used_ones_defined() {
    let tree =
        crate::formula::Formula::parse("a + b", &crate::formula::FormulaLimits::DEFAULT).unwrap();
    assert!(matches!(
        McModel::new(&tree, &[gaussian("a", 0.0, 1.0)]),
        Err(McError::UnknownSymbol { name }) if name == "b"
    ));
    assert!(matches!(
        McModel::new(&tree, &[gaussian("a", 0.0, 1.0), gaussian("a", 0.0, 1.0), gaussian("b", 0.0, 1.0)]),
        Err(McError::DuplicateSymbol { name }) if name == "a"
    ));
    let joint = InputSpec::JointGaussian {
        symbols: vec!["a".to_owned(), "b".to_owned()],
        means: vec![0.0, 0.0],
        covariance: vec![1.0, 0.0, 0.0, 1.0],
    };
    assert!(McModel::new(&tree, std::slice::from_ref(&joint)).is_ok());
    assert!(matches!(
        McModel::new(&tree, &[joint, gaussian("b", 0.0, 1.0)]),
        Err(McError::DuplicateSymbol { name }) if name == "b"
    ));
}

#[test]
fn the_validation_of_clause_8_is_part_of_the_report() {
    let model = two_normals();
    let gum = GumInterval::from_coverage_factor(0.0, 2.0_f64.sqrt(), 1.96);
    let wrong = GumInterval::new(0.0, 1.0);
    let options = McOptions {
        validation: Some(ValidationRequest {
            ndig: 1,
            interval: IntervalKind::ProbabilisticallySymmetric,
            gum: Some(gum),
            second_order: Some(wrong),
        }),
        ..McOptions::adaptive(11, probability(0.95))
    };
    let report = model.run(&options).unwrap();
    let validation = report.validation.unwrap();
    let delta = numerical_tolerance(report.standard_uncertainty.unwrap(), 1).unwrap();
    assert_eq!(validation.delta, Some(delta));
    assert_eq!(delta, 0.5);
    let direct = validate_gum_interval(gum, &report.symmetric, delta);
    let reported = validation.gum.unwrap();
    assert_eq!(
        (
            reported.d_low,
            reported.d_high,
            reported.delta,
            reported.validated
        ),
        (direct.d_low, direct.d_high, direct.delta, direct.validated)
    );
    // The run's own standard errors are those of its endpoints' order
    // statistics (validation.rs).
    assert!(reported.standard_error_low > 0.0 && reported.standard_error_high > 0.0);
    assert!(validation.gum.unwrap().validated);
    assert!(!validation.second_order.unwrap().validated);
    let shortest = McOptions {
        validation: Some(ValidationRequest {
            interval: IntervalKind::Shortest,
            gum: Some(gum),
            second_order: None,
            ndig: 1,
        }),
        ..fixed(11, 0.95, 100_000)
    };
    let report = model.run(&shortest).unwrap();
    let validation = report.validation.unwrap();
    let direct = validate_gum_interval(gum, &report.shortest, validation.delta.unwrap());
    let reported = validation.gum.unwrap();
    assert_eq!(
        (reported.d_low, reported.d_high, reported.validated),
        (direct.d_low, direct.d_high, direct.validated)
    );
    assert_eq!(validation.second_order, None);
}

#[test]
fn the_cap_is_what_the_memory_ceiling_holds() {
    assert_eq!(MAX_TRIALS, 33_554_432);
    assert_eq!(MAX_TRIALS * 8, 256 * 1024 * 1024);
    const { assert!(MAX_TRIALS * 8 * 3 / 2 <= 1 << 29) };
    let mut values: Vec<f64> = Vec::new();
    assert!(reserve_values(&mut values, 10, 100).is_ok());
    assert!(values.capacity() >= 10);
    assert!(matches!(
        reserve_values(&mut values, 101, 100),
        Err(McError::OutOfMemory { .. })
    ));
    assert!(matches!(
        reserve_values(&mut values, usize::MAX, usize::MAX),
        Err(McError::OutOfMemory { .. })
    ));
}

#[test]
fn the_standards_literal_procedure_tests_from_the_second_batch() {
    let model = model_of("3 + 0 * x1", &[gaussian("x1", 0.0, 1.0)]);
    let literal = McOptions {
        procedure: Procedure::Adaptive(AdaptiveOptions {
            minimum_batches: 2,
            ..AdaptiveOptions::default()
        }),
        ..McOptions::adaptive(1, probability(0.95))
    };
    let report = model.run(&literal).unwrap();
    let ProcedureOutcome::Adaptive(outcome) = report.procedure else {
        panic!("not adaptive");
    };
    assert_eq!((outcome.batches, report.trials), (2, 20_000));
    let default_run = model
        .run(&McOptions::adaptive(1, probability(0.95)))
        .unwrap();
    assert_eq!(default_run.trials, 10 * MIN_BATCH_TRIALS);
}

#[test]
fn without_a_standard_deviation_the_adaptive_procedure_tests_the_endpoints_and_takes_delta_from_the_interval()
 {
    let model = model_of(
        "x1 + x2",
        &[gaussian("x1", 0.0, 1.0), student_t("x2", 0.0, 1.0, 1.0)],
    );
    let run_with = |endpoints: StabilizationEndpoints| {
        model.run(&McOptions {
            procedure: Procedure::Adaptive(AdaptiveOptions {
                ndig: 2,
                endpoints,
                ..AdaptiveOptions::default()
            }),
            ..McOptions::adaptive(12, probability(0.95))
        })
    };
    let report = run_with(StabilizationEndpoints::Symmetric).unwrap();
    let ProcedureOutcome::Adaptive(outcome) = report.procedure else {
        panic!("not adaptive");
    };
    assert_eq!((report.mean, report.standard_uncertainty), (None, None));
    assert_eq!(
        outcome.tolerance_basis,
        ToleranceBasis::HalfLengthOfSymmetricInterval
    );
    assert!(outcome.stabilized, "{} trials", report.trials);
    let half_length = (report.symmetric.high - report.symmetric.low) / 2.0;
    assert_eq!(outcome.delta, numerical_tolerance(half_length, 2));
    assert!(half_length > 12.0 && half_length < 14.0, "{half_length}");
    assert!(matches!(
        run_with(StabilizationEndpoints::None),
        Err(McError::InvalidOptions { .. })
    ));
    let with_moments = two_normals()
        .run(&McOptions::adaptive(1, probability(0.95)))
        .unwrap();
    let ProcedureOutcome::Adaptive(plain) = with_moments.procedure else {
        panic!("not adaptive");
    };
    assert_eq!(plain.tolerance_basis, ToleranceBasis::StandardUncertainty);
}

/// What a trial costs beyond its static work is counted as it is spent
/// (SPEC 7, finding H2 of the review of 2026-12-18): `sin` of an argument
/// near 1e22 takes the long reduction, which the static weight does not
/// price; the run's work holds it, a fixed run that would pass the limit is
/// refused at the trial that passes it, an adaptive one ends there, not
/// stabilized, and both are functions of the draws alone.
#[test]
fn the_work_only_the_draws_decide_is_counted_against_the_limit() {
    let near = model_of(
        "sin(x * 10000000000000000000000)",
        &[rectangular("x", 1.0, 2.0)],
    );
    let plain = model_of("sin(x)", &[rectangular("x", 1.0, 2.0)]);
    assert_eq!(near.trial_cost(), plain.trial_cost().saturating_add(1));
    let report = near.run(&fixed(1, 0.95, 10_000)).unwrap();
    let static_work = near.trial_cost().saturating_mul(10_000);
    assert_eq!(
        report.work,
        static_work.saturating_add(super::super::cost::LARGE_REDUCTION.saturating_mul(10_000))
    );
    let plain_report = plain.run(&fixed(1, 0.95, 10_000)).unwrap();
    assert_eq!(plain_report.work, plain.trial_cost().saturating_mul(10_000));

    // A limit the static work of 10 000 trials fits but the counted work
    // does not: refused before the trial that could pass it (each trial at
    // its worst is the static work and one long reduction), the same one
    // each time, and the work never above the limit.
    let limit = static_work.saturating_mul(3);
    let refused = near.run_within(&fixed(1, 0.95, 10_000), limit);
    let per_trial = near
        .trial_cost()
        .saturating_add(super::super::cost::LARGE_REDUCTION);
    assert_eq!(near.trial_bound(), per_trial);
    let passing = limit / per_trial;
    assert_eq!(refused, Err(McError::WorkExceeded { evaluated: passing }));
    assert_eq!(near.run_within(&fixed(1, 0.95, 10_000), limit), refused);
    assert!(plain.run_within(&fixed(1, 0.95, 10_000), limit).is_ok());

    // An adaptive run ends before a trial could pass the limit, not
    // stabilized, with the trials it has, its work within the limit.
    let adaptive = McOptions {
        procedure: Procedure::Adaptive(AdaptiveOptions {
            ndig: 4,
            max_trials: 1_000_000,
            ..AdaptiveOptions::default()
        }),
        domain_policy: DomainPolicy::DiscardUndefined,
        ..fixed(1, 0.95, 1)
    };
    let limit = per_trial.saturating_mul(250_000);
    let report = near.run_within(&adaptive, limit).unwrap();
    let ProcedureOutcome::Adaptive(outcome) = report.procedure else {
        panic!("not adaptive");
    };
    assert!(!outcome.stabilized && outcome.work_exhausted);
    assert_eq!(report.trials, limit / per_trial);
    assert!(report.work <= limit);
    assert_eq!(near.run_within(&adaptive, limit).unwrap(), report);
    // Too few trials for the interval when the limit is spent: refused.
    let tiny = per_trial.saturating_mul(10);
    assert_eq!(
        near.run_within(&adaptive, tiny),
        Err(McError::WorkExceeded { evaluated: 10 })
    );
}
