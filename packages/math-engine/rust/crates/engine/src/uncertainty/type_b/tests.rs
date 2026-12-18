//! Type B against the reference.
//!
//! `reference_cases.jsonl` holds the calls the reference answered: every
//! distribution through every branch of `typeBStandardUncertainty` and every
//! refusal, malformed inputs and options, and `assertSupportedTypeBDistribution`
//! with its paths (a scratch generator, run through
//! `rust/conformance/dispatch.ts`): each line is a corpus case.

#![allow(
    clippy::unwrap_used,
    reason = "test code: a failure to build a value is a failed test"
)]

use super::*;
use crate::conformance::{Summary, run_cases};
use crate::value::tjson::{decode_text, encode_to_string};

const CASES: &str = include_str!("reference_cases.jsonl");

#[test]
fn the_calls_the_reference_answered_are_answered_the_same() {
    let mut summary = Summary::default();
    run_cases("type_b/reference_cases.jsonl", CASES, &mut summary);
    let totals = summary.totals();
    assert_eq!(totals.failed, 0, "{}", summary.report());
    assert_eq!(totals.pending, 0);
    assert_eq!(totals.unmodelled, 0, "{}", summary.report());
    assert_eq!(totals.passed, CASES.lines().count(), "{}", summary.report());
    assert_eq!(summary.per_op.len(), 2);
}

fn value(text: &str) -> JsValue {
    decode_text(text).unwrap()
}

fn solve(text: &str) -> Result<TypeBUncertaintyResult, Failure> {
    type_b_standard_uncertainty(&value(text), None)
}

fn bits(x: f64) -> u64 {
    x.to_bits()
}

#[test]
fn the_fixed_divisors_are_the_square_roots_the_reference_takes() {
    assert_eq!(
        bits(TypeBDistribution::Rectangular.fixed_divisor()),
        bits(1.7320508075688772)
    );
    assert_eq!(
        bits(TypeBDistribution::Uniform.fixed_divisor()),
        bits(1.7320508075688772)
    );
    assert_eq!(
        bits(TypeBDistribution::Triangular.fixed_divisor()),
        bits(2.449489742783178)
    );
    assert_eq!(
        bits(TypeBDistribution::UShaped.fixed_divisor()),
        bits(std::f64::consts::SQRT_2)
    );
    assert_eq!(
        bits(TypeBDistribution::Arcsine.fixed_divisor()),
        bits(std::f64::consts::SQRT_2)
    );
    assert_eq!(bits(TypeBDistribution::Normal.fixed_divisor()), bits(1.0));
    assert_eq!(bits(TypeBDistribution::Custom.fixed_divisor()), bits(1.0));
}

#[test]
fn every_branch_answers_a_typed_result() {
    let standard = solve(r#"{"distribution":"arcsine","standardUncertainty":"0.25"}"#).unwrap();
    assert_eq!(standard.distribution, TypeBDistribution::Arcsine);
    assert_eq!(bits(standard.standard_uncertainty), bits(0.25));
    assert_eq!(bits(standard.divisor), bits(1.0));
    assert_eq!(standard.source, TypeBSource::StandardUncertainty);

    let expanded =
        solve(r#"{"distribution":"normal","expandedUncertainty":0.5,"coverageFactor":2}"#).unwrap();
    assert_eq!(expanded.source, TypeBSource::ExpandedUncertainty);
    assert_eq!(bits(expanded.standard_uncertainty), bits(0.25));
    assert_eq!(bits(expanded.divisor), bits(2.0));

    let half_width = solve(r#"{"distribution":"triangular","halfWidth":3}"#).unwrap();
    assert_eq!(half_width.source, TypeBSource::HalfWidth);
    assert_eq!(bits(half_width.divisor), bits(2.449489742783178));
    assert_eq!(
        bits(half_width.standard_uncertainty),
        bits(3.0 / 2.449489742783178)
    );

    let limits =
        solve(r#"{"distribution":"rectangular","lowerLimit":"-1.5","upperLimit":2}"#).unwrap();
    assert_eq!(limits.source, TypeBSource::Limits);
    assert_eq!(
        bits(limits.standard_uncertainty),
        bits(1.75 / 1.7320508075688772)
    );

    let custom = solve(r#"{"distribution":"custom","halfWidth":3,"divisor":"1.5"}"#).unwrap();
    assert_eq!(custom.source, TypeBSource::HalfWidth);
    assert_eq!(bits(custom.divisor), bits(1.5));
    assert_eq!(bits(custom.standard_uncertainty), bits(2.0));
}

#[test]
fn a_result_is_written_in_the_references_key_order() {
    let result = solve(r#"{"distribution":"u-shaped","halfWidth":2}"#).unwrap();
    assert_eq!(
        encode_to_string(&result.to_js()),
        r#"{"distribution":"u-shaped","standardUncertainty":1.414213562373095,"divisor":1.4142135623730951,"source":"halfWidth"}"#
    );
}

#[test]
fn an_overflowing_quotient_is_not_refused() {
    let options = value(r#"{"maxExponentMagnitude":400}"#);
    let input = value(
        r#"{"distribution":"normal","expandedUncertainty":"1e300","coverageFactor":"1e-300"}"#,
    );
    let result = type_b_standard_uncertainty(&input, Some(&options)).unwrap();
    assert_eq!(result.standard_uncertainty, f64::INFINITY);
}

#[test]
fn a_distribution_is_named_as_the_reference_names_it() {
    for name in [
        "normal",
        "rectangular",
        "uniform",
        "triangular",
        "u-shaped",
        "arcsine",
        "custom",
    ] {
        let distribution = TypeBDistribution::from_name(name).unwrap();
        assert_eq!(distribution.as_str(), name);
        assert_eq!(
            assert_supported_type_b_distribution(&JsValue::from(name), "path").unwrap(),
            distribution
        );
    }
    assert_eq!(TypeBDistribution::from_name("Normal"), None);
    let error = assert_supported_type_b_distribution(&JsValue::Number(5.0), "typeB.distribution")
        .unwrap_err();
    assert_eq!(error.code, ErrorCode::InvalidDistribution);
    assert_eq!(error.path(), Some("typeB.distribution"));
    assert_eq!(
        encode_to_string(&JsValue::object(error.details.unwrap())),
        r#"{"path":"typeB.distribution","value":"number","supportedDistributions":["arcsine","custom","normal","rectangular","triangular","u-shaped","uniform"]}"#
    );
}

#[test]
fn a_key_with_the_value_undefined_is_present() {
    let error = solve(r#"{"distribution":"normal","standardUncertainty":{"$js":"undefined"}}"#)
        .unwrap_err();
    let Failure::Engine(error) = error else {
        panic!("not modelled");
    };
    assert_eq!(error.code, ErrorCode::InvalidNumericInput);
    let error = solve(
        r#"{"distribution":"normal","standardUncertainty":1,"halfWidth":{"$js":"undefined"}}"#,
    )
    .unwrap_err();
    let Failure::Engine(error) = error else {
        panic!("not modelled");
    };
    assert_eq!(error.code, ErrorCode::InvalidTypeBConfiguration);
}

#[test]
fn a_hidden_accessor_is_refused_as_an_accessor() {
    let input = value(
        r#"{"distribution":"normal","standardUncertainty":1,"halfWidth":{"$js":"accessor","enumerable":false}}"#,
    );
    let Err(Failure::Engine(error)) = type_b_standard_uncertainty(&input, None) else {
        panic!("not refused");
    };
    assert_eq!(error.code, ErrorCode::InvalidInputShape);
    assert_eq!(
        error.message,
        "Accessor properties are not accepted in input objects."
    );
    assert_eq!(error.path(), Some("typeB.halfWidth"));
}
