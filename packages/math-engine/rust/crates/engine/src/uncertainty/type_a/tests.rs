//! Type A and the numeric-validation options against the reference.
//!
//! `reference_cases.jsonl` holds the calls the reference answered with the
//! values a double cannot carry, a variance below the double range, mixed
//! numbers and strings, each option at and past its bounds and every kind of
//! malformed input (`/tmp` scratch generator, run through
//! `rust/conformance/dispatch.ts`): each line is a corpus case.
//!
//! The budget tests hold what the corpus cannot: the accepted answer of
//! 100 000 observations lists every one of them. The flip points and the work
//! counts were read from the reference under tsx (Node 26.13.1), the counts
//! from a copy of `src/` whose `decimal.ts` exports the units spent.

#![allow(
    clippy::arithmetic_side_effects,
    clippy::unwrap_used,
    reason = "test code: the observations are generated from an index, and a failure to build one is a failed test"
)]

use super::*;
use crate::conformance::{Summary, run_cases};
use crate::numeric::decimal::{MAX_ARITHMETIC_WORK, arithmetic_work_spent};

const CASES: &str = include_str!("reference_cases.jsonl");

#[test]
fn the_calls_the_reference_answered_are_answered_the_same() {
    let mut summary = Summary::default();
    run_cases("type_a/reference_cases.jsonl", CASES, &mut summary);
    let totals = summary.totals();
    assert_eq!(totals.failed, 0, "{}", summary.report());
    assert_eq!(totals.pending, 0);
    assert_eq!(totals.unmodelled, 0, "{}", summary.report());
    assert_eq!(totals.passed, CASES.lines().count(), "{}", summary.report());
}

type Family = fn(usize) -> String;

fn digit(i: usize) -> String {
    (i % 10).to_string()
}

fn twenty_four_digits(i: usize) -> String {
    (123_456_789_012_345_678_901_234u128 + u128::try_from(i).unwrap() * 7919).to_string()
}

fn thirty_places(i: usize) -> String {
    format!(
        "0.{:030}",
        123_456_789_012_345_678_901_234_567_890u128 + u128::try_from(i).unwrap() * 7919
    )
}

fn observations(family: Family, count: usize) -> JsValue {
    JsValue::Array((0..count).map(|i| JsValue::from(family(i))).collect())
}

fn wide_exponent() -> JsValue {
    NumericValidationOptionSubset {
        max_exponent_magnitude: Some(100.0),
        ..NumericValidationOptionSubset::default()
    }
    .to_js()
}

fn run(
    family: Family,
    count: usize,
    options: Option<&JsValue>,
) -> Result<TypeAUncertaintyResult, Failure> {
    type_a_from_repeated_observations(&observations(family, count), options)
}

fn assert_work_exceeded(result: &Result<TypeAUncertaintyResult, Failure>) {
    let Err(Failure::Engine(error)) = result else {
        panic!("expected a refusal, got {result:?}");
    };
    assert_eq!(error.code, ErrorCode::ArithmeticWorkExceeded);
    assert_eq!(
        error.message,
        "The calculation needs more exact arithmetic than one evaluation is allowed."
    );
    let details = error.details.as_ref().unwrap();
    assert_eq!(details.len(), 2);
    assert!(matches!(
        details.first(),
        Some((key, JsValue::Number(max))) if key == "maxArithmeticWork" && *max == 524_288.0
    ));
    assert!(matches!(
        details.get(1),
        Some((key, JsValue::String(text))) if key == "suggestedRemediation"
            && text == "Reduce the number of terms, the number of digits of the inputs, or the depth of divisions and powers; split the model into intermediate results."
    ));
}

fn assert_accepted(
    result: Result<TypeAUncertaintyResult, Failure>,
    count: usize,
) -> TypeAUncertaintyResult {
    let result = result.unwrap_or_else(|failure| panic!("expected an answer, got {failure:?}"));
    assert_eq!(result.count, count);
    assert_eq!(result.observations.len(), count);
    assert_eq!(result.canonical_observations.len(), count);
    result
}

fn bits(x: f64) -> u64 {
    x.to_bits()
}

#[test]
fn one_digit_observations_flip_at_104857() {
    let accepted = assert_accepted(run(digit, 104_855, None), 104_855);
    assert_eq!(accepted.canonical_mean, "4.499880787754518");
    assert_eq!(
        bits(accepted.sample_standard_deviation),
        bits(2.8722950173373034)
    );
    let last = assert_accepted(run(digit, 104_856, None), 104_856);
    assert_eq!(last.canonical_mean, "4.499885557335775");
    assert_eq!(bits(last.mean), bits(4.499885557335775));
    assert_eq!(
        bits(last.sample_standard_deviation),
        bits(2.8722817360328117)
    );
    assert_eq!(bits(last.standard_uncertainty), bits(0.008870138345494518));
    assert_eq!(bits(last.degrees_of_freedom), bits(104_855.0));
    assert_work_exceeded(&run(digit, 104_857, None));
    assert_work_exceeded(&run(digit, 104_858, None));
}

#[test]
fn twenty_four_digit_observations_flip_at_104857() {
    let last = assert_accepted(run(twenty_four_digits, 104_856, None), 104_856);
    assert_eq!(last.canonical_mean, "123456789012346094074606.5");
    assert_eq!(bits(last.mean), bits(1.2345678901234609e+23));
    assert_eq!(
        bits(last.sample_standard_deviation),
        bits(239_703_887.398_100_88)
    );
    assert_eq!(bits(last.standard_uncertainty), bits(740_250.030_664_020_6));
    assert_work_exceeded(&run(twenty_four_digits, 104_857, None));
    assert_work_exceeded(&run(twenty_four_digits, 104_858, None));
}

/// Thirty fractional places make the mean's denominator large enough to cost
/// more than a unit for some values, and how much depends on the count's
/// factors: the reference accepts 47725, 47729 and 47745 and refuses the
/// counts between them.
#[test]
fn thirty_places_flip_where_the_reference_flips() {
    let options = wide_exponent();
    let accepted = [
        (
            47_725,
            "0.123456789012345678901423531068",
            1.0910137070682603e-22,
        ),
        (
            47_729,
            "0.123456789012345678901423546906",
            1.0911051478038996e-22,
        ),
        (
            47_745,
            "0.123456789012345678901423610258",
            1.0914709107464567e-22,
        ),
    ];
    for (count, mean, deviation) in accepted {
        let result = assert_accepted(run(thirty_places, count, Some(&options)), count);
        assert_eq!(result.canonical_mean, mean);
        assert_eq!(bits(result.mean), bits(0.12345678901234568));
        assert_eq!(bits(result.sample_standard_deviation), bits(deviation));
    }
    for count in [47_715, 47_724, 47_726, 47_728, 47_730, 47_731, 47_744] {
        assert_work_exceeded(&run(thirty_places, count, Some(&options)));
    }
}

/// Units of arithmetic work the reference spent on a call.
#[test]
fn the_work_spent_is_the_references() {
    let rows: [(Family, usize, bool, i64); 13] = [
        (digit, 2, false, 16),
        (digit, 3, false, 21),
        (digit, 10, false, 56),
        (digit, 1000, false, 5006),
        (twenty_four_digits, 2, false, 16),
        (twenty_four_digits, 3, false, 21),
        (twenty_four_digits, 7, false, 41),
        (twenty_four_digits, 1000, false, 5006),
        (thirty_places, 2, true, 22),
        (thirty_places, 3, true, 26),
        (thirty_places, 5, true, 46),
        (thirty_places, 40, true, 435),
        (thirty_places, 1000, true, 10984),
    ];
    let options = wide_exponent();
    for (family, count, wide, expected) in rows {
        let spent = with_arithmetic_budget(|| {
            let result = run(family, count, wide.then_some(&options));
            assert!(result.is_ok(), "{result:?}");
            arithmetic_work_spent().unwrap()
        });
        assert_eq!(spent, expected, "{count} observations");
    }
}

#[test]
fn a_call_inside_a_calculation_shares_its_budget() {
    let ((first, second), spent) = with_arithmetic_budget(|| {
        let first = run(digit, 100_000, None);
        let second = run(digit, 5000, None);
        ((first, second), arithmetic_work_spent().unwrap())
    });
    assert!(first.is_ok());
    assert_work_exceeded(&second);
    assert!(spent > MAX_ARITHMETIC_WORK);
    assert!(run(digit, 5000, None).is_ok());
    assert_eq!(arithmetic_work_spent(), None);
}

#[test]
fn the_typed_result_is_the_value_the_reference_returns() {
    let result = type_a_with_options(
        &JsValue::Array(vec![
            JsValue::Number(1.0),
            JsValue::from("2.5"),
            JsValue::Number(4.0),
        ]),
        &NumericValidationOptionSubset {
            decimal_precision: Some(3.0),
            ..NumericValidationOptionSubset::default()
        },
    )
    .unwrap();
    assert_eq!(result.count, 3);
    assert_eq!(result.observations, vec![1.0, 2.5, 4.0]);
    assert_eq!(result.canonical_observations, ["1", "2.5", "4"]);
    assert_eq!(result.canonical_mean, "2.5");
    assert_eq!(bits(result.mean), bits(2.5));
    assert_eq!(bits(result.degrees_of_freedom), bits(2.0));
    let wire = crate::value::tjson::encode_to_string(&result.to_js());
    assert_eq!(
        wire,
        r#"{"observations":[1,2.5,4],"canonicalObservations":["1","2.5","4"],"count":3,"mean":2.5,"canonicalMean":"2.5","sampleStandardDeviation":1.5,"standardUncertainty":0.8660254037844387,"degreesOfFreedom":2}"#
    );
}

#[test]
fn the_options_default_and_keep_their_bounds() {
    let defaults = normalize_numeric_validation_options(None).unwrap();
    assert_eq!(defaults.decimal_precision, 16.0);
    assert_eq!(defaults.max_exponent_magnitude, 12.0);
    assert_eq!(defaults.max_numeric_input_length, 512.0);
    assert_eq!(defaults.max_significant_digits, 128.0);
    assert_eq!(
        normalize_numeric_validation_options(Some(&JsValue::Undefined)).unwrap(),
        defaults
    );
    let widest = NumericValidationOptionSubset {
        decimal_precision: Some(21.0),
        max_exponent_magnitude: Some(100_000.0),
        max_numeric_input_length: Some(10_000.0),
        max_significant_digits: Some(10_000.0),
    };
    let normalized = normalize_numeric_validation_options(Some(&widest.to_js())).unwrap();
    assert_eq!(normalized.to_js().as_record().unwrap().len(), 4);
    assert_eq!(normalized.max_exponent_magnitude, 100_000.0);
    let narrowest = NumericValidationOptionSubset {
        decimal_precision: Some(1.0),
        max_exponent_magnitude: Some(0.0),
        max_numeric_input_length: Some(1.0),
        max_significant_digits: Some(1.0),
    };
    assert!(normalize_numeric_validation_options(Some(&narrowest.to_js())).is_ok());
    for (key, value) in [
        ("decimalPrecision", 0.0),
        ("decimalPrecision", 22.0),
        ("maxExponentMagnitude", -1.0),
        ("maxExponentMagnitude", 100_001.0),
        ("maxNumericInputLength", 0.0),
        ("maxNumericInputLength", 10_001.0),
        ("maxSignificantDigits", 0.0),
        ("maxSignificantDigits", 10_001.0),
        ("maxSignificantDigits", 1.5),
        ("maxSignificantDigits", f64::NAN),
        ("maxSignificantDigits", 9_007_199_254_740_992.0),
    ] {
        let options = JsValue::object(vec![(key.to_owned(), JsValue::Number(value))]);
        let error = normalize_numeric_validation_options(Some(&options)).unwrap_err();
        assert_eq!(error.code, ErrorCode::InvalidOptions, "{key} {value}");
        assert_eq!(error.path(), Some(format!("options.{key}").as_str()));
    }
}
