//! Expected values come from the reference under tsx (Node 26.13.1), by
//! `JSON.stringify(normalizeEngineOptions(...))` (the key order is the order of
//! the text) and, for the errors, from the wire cases of
//! `api/syntax/reference_cases.jsonl`, which cover every field at and around
//! each bound.

use super::*;
use crate::value::tjson;

fn options(source: &str) -> JsValue {
    tjson::decode_text(source).unwrap()
}

fn normalized(source: &str) -> Result<NormalizedCalculationEngineOptions, EngineError> {
    normalize_engine_options(Some(&options(source)))
}

fn text(result: &NormalizedCalculationEngineOptions) -> String {
    tjson::encode_to_string(&result.to_js())
}

const LIMITS: &str = r#""maxExpressionLength":2000,"maxAstDepth":256,"maxAstNodes":512,"maxIdentifierLength":96,"maxNumberLiteralLength":128,"maxExponentMagnitude":12"#;

#[test]
fn nothing_given_is_the_defaults_in_the_references_key_order() {
    let expected = format!(
        r#"{{{LIMITS},"numericMode":"decimal","angleMode":"radian","decimalPrecision":16,"maxNumericInputLength":512,"maxSignificantDigits":128,"rejectUnusedInputs":false,"numericalDerivativeRelativeStep":0.000001,"covarianceMatrixTolerance":1e-12,"engineVersion":"0.7.0"}}"#
    );
    assert_eq!(text(&normalize_engine_options(None).unwrap()), expected);
    assert_eq!(
        text(&normalize_engine_options(Some(&JsValue::Undefined)).unwrap()),
        expected
    );
    assert_eq!(text(&normalized("{}").unwrap()), expected);
    assert_eq!(
        text(
            &normalized(
                r#"{"numericMode":{"$js":"undefined"},"rejectUnusedInputs":{"$js":"undefined"}}"#
            )
            .unwrap()
        ),
        expected
    );
    assert_eq!(
        text(&normalized(r#"{"maxSignificantDigits":{"$js":"undefined"}}"#).unwrap()),
        expected
    );
}

#[test]
fn a_given_maximum_of_significant_digits_keeps_its_place_among_the_limits() {
    let early = |digits: &str, rest: &str| {
        format!(
            r#"{{{LIMITS},"maxSignificantDigits":{digits},"numericMode":"{rest}","angleMode":"radian","decimalPrecision":16,"maxNumericInputLength":512,"rejectUnusedInputs":false,"numericalDerivativeRelativeStep":0.000001,"covarianceMatrixTolerance":1e-12,"engineVersion":"0.7.0"}}"#
        )
    };
    assert_eq!(
        text(&normalized(r#"{"maxSignificantDigits":24,"numericMode":"number"}"#).unwrap()),
        early("24", "number")
    );
    assert_eq!(
        text(&normalized(r#"{"numericMode":"number","maxSignificantDigits":24}"#).unwrap()),
        early("24", "number")
    );
    assert_eq!(
        text(&normalized(r#"{"maxSignificantDigits":null}"#).unwrap()),
        early("128", "decimal")
    );
}

#[test]
fn the_method_options_normalize_as_the_reference_does() {
    let result = normalize_engine_options(Some(&METHOD_ENGINE_OPTIONS.to_js())).unwrap();
    assert_eq!(
        text(&result),
        r#"{"maxExpressionLength":2000,"maxAstDepth":256,"maxAstNodes":512,"maxIdentifierLength":96,"maxNumberLiteralLength":128,"maxExponentMagnitude":12,"maxSignificantDigits":24,"numericMode":"decimal","angleMode":"radian","decimalPrecision":16,"maxNumericInputLength":512,"rejectUnusedInputs":true,"numericalDerivativeRelativeStep":0.000001,"covarianceMatrixTolerance":1e-12,"engineVersion":"0.7.0"}"#
    );
    assert_eq!(result.numeric_mode, NumericMode::Decimal);
    assert!(result.reject_unused_inputs);
    assert_eq!(result.max_significant_digits, 24.0);
    assert_eq!(result.engine_version, ENGINE_VERSION);
    assert_eq!(ENGINE_VERSION, crate::REFERENCE_ENGINE_VERSION);
}

#[test]
fn the_normalized_options_hand_the_formula_limits_to_the_parser() {
    let result = normalized(r#"{"maxAstDepth":7,"maxSignificantDigits":9}"#).unwrap();
    let limits = result.formula_limits();
    assert_eq!(limits.max_ast_depth, 7.0);
    assert_eq!(limits.max_significant_digits, Some(9.0));
    assert_eq!(limits.max_expression_length, 2000.0);
    let defaults = normalized("{}").unwrap().formula_limits();
    assert_eq!(defaults.max_significant_digits, Some(128.0));
}

#[test]
fn every_field_at_its_extremes() {
    let full = r#"{"numericMode":"number","angleMode":"radian","decimalPrecision":21,"maxExpressionLength":100000,"maxAstDepth":500,"maxAstNodes":100000,"maxIdentifierLength":1024,"maxNumberLiteralLength":10000,"maxExponentMagnitude":100000,"maxNumericInputLength":10000,"maxSignificantDigits":10000,"rejectUnusedInputs":true,"numericalDerivativeRelativeStep":0.1,"covarianceMatrixTolerance":0.001}"#;
    let result = normalized(full).unwrap();
    assert_eq!(result.numeric_mode, NumericMode::Number);
    assert_eq!(result.decimal_precision, 21);
    assert_eq!(result.max_ast_depth, 500.0);
    assert_eq!(result.max_exponent_magnitude, 100_000.0);
    assert_eq!(result.numerical_derivative_relative_step, 0.1);
    assert_eq!(result.covariance_matrix_tolerance, 0.001);
    assert_eq!(
        text(&result),
        r#"{"maxExpressionLength":100000,"maxAstDepth":500,"maxAstNodes":100000,"maxIdentifierLength":1024,"maxNumberLiteralLength":10000,"maxExponentMagnitude":100000,"maxSignificantDigits":10000,"numericMode":"number","angleMode":"radian","decimalPrecision":21,"maxNumericInputLength":10000,"rejectUnusedInputs":true,"numericalDerivativeRelativeStep":0.1,"covarianceMatrixTolerance":0.001,"engineVersion":"0.7.0"}"#
    );
}

#[test]
fn a_negative_zero_is_accepted_where_the_reference_accepts_it() {
    let result = normalized(
        r#"{"maxExponentMagnitude":{"$js":"-0"},"covarianceMatrixTolerance":{"$js":"-0"}}"#,
    )
    .unwrap();
    assert!(js::is_negative_zero(result.max_exponent_magnitude));
    assert!(js::is_negative_zero(result.covariance_matrix_tolerance));
    assert!(text(&result).contains(r#""maxExponentMagnitude":{"$js":"-0"}"#));
    for field in [
        "decimalPrecision",
        "maxAstDepth",
        "numericalDerivativeRelativeStep",
    ] {
        let error = normalized(&format!(r#"{{"{field}":{{"$js":"-0"}}}}"#)).unwrap_err();
        assert_eq!(error.code, ErrorCode::InvalidOptions, "{field}");
    }
}

fn error_text(error: &EngineError) -> String {
    format!(
        "{} {} {}",
        error.code.as_str(),
        error.message,
        error
            .details
            .as_ref()
            .map_or(String::new(), |details| tjson::encode_to_string(
                &JsValue::object(details.clone())
            ))
    )
}

#[test]
fn the_first_failing_check_in_the_references_order_is_the_one_reported() {
    let fields = [
        (
            "maxExpressionLength",
            "maxExpressionLength must be an integer between 1 and 100000.",
        ),
        (
            "maxAstDepth",
            "maxAstDepth must be an integer between 1 and 500.",
        ),
        (
            "maxAstNodes",
            "maxAstNodes must be an integer between 1 and 100000.",
        ),
        (
            "maxIdentifierLength",
            "maxIdentifierLength must be an integer between 1 and 1024.",
        ),
        (
            "maxNumberLiteralLength",
            "maxNumberLiteralLength must be an integer between 1 and 10000.",
        ),
        (
            "maxExponentMagnitude",
            "maxExponentMagnitude must be an integer between 0 and 100000.",
        ),
        ("numericMode", "numericMode must be decimal or number."),
        (
            "angleMode",
            "Only radian angle mode is currently supported.",
        ),
        (
            "decimalPrecision",
            "decimalPrecision must be an integer between 1 and 21.",
        ),
        (
            "maxNumericInputLength",
            "maxNumericInputLength must be an integer between 1 and 10000.",
        ),
        (
            "maxSignificantDigits",
            "maxSignificantDigits must be an integer between 1 and 10000.",
        ),
        ("rejectUnusedInputs", "Input field must be a boolean."),
        (
            "numericalDerivativeRelativeStep",
            "numericalDerivativeRelativeStep must be positive, finite, and <= 0.1.",
        ),
        (
            "covarianceMatrixTolerance",
            "covarianceMatrixTolerance must be finite and between 0 and 1e-3.",
        ),
    ];
    let bad = |field: &str| match field {
        "numericMode" | "angleMode" => r#""x""#,
        "rejectUnusedInputs" => r#""x""#,
        "maxExponentMagnitude" | "covarianceMatrixTolerance" => "-1",
        _ => "0",
    };
    for (index, (field, message)) in fields.iter().enumerate() {
        let error = normalized(&format!(r#"{{"{field}":{}}}"#, bad(field))).unwrap_err();
        assert_eq!(error.message, *message, "{field}");
        for (later, _) in fields.iter().skip(index + 1) {
            let both = format!(r#"{{"{later}":{},"{field}":{}}}"#, bad(later), bad(field));
            assert_eq!(
                normalized(&both).unwrap_err().message,
                *message,
                "{field} before {later}"
            );
        }
    }
}

#[test]
fn the_shape_checks_come_before_any_value_check() {
    assert_eq!(
        error_text(&normalized("null").unwrap_err()),
        r#"ERR_INVALID_OPTIONS Calculation engine options must be a plain object. {"path":"options","valueType":"null"}"#
    );
    assert_eq!(
        error_text(
            &normalized(r#"{"$js":"object","tag":"Object","entries":[["numericMode","number"]]}"#)
                .unwrap_err()
        ),
        r#"ERR_INVALID_OPTIONS Calculation engine options must be a plain object. {"path":"options","valueType":"object"}"#
    );
    assert_eq!(
        error_text(&normalized(r#"{"numericMode":"x","constructor":1}"#).unwrap_err()),
        r#"ERR_INVALID_OPTIONS Object contains a reserved or unsafe key. {"path":"options.constructor","key":"constructor","suggestedRemediation":"Use simple data keys that cannot affect prototypes or built-in object behavior."}"#
    );
    assert_eq!(
        error_text(&normalized(r#"{"numericMode":"x","foo":1}"#).unwrap_err()),
        r#"ERR_INVALID_OPTIONS Object contains an unsupported field. {"path":"options.foo","field":"foo","allowedFields":["angleMode","covarianceMatrixTolerance","decimalPrecision","maxAstDepth","maxAstNodes","maxExponentMagnitude","maxExpressionLength","maxIdentifierLength","maxNumberLiteralLength","maxNumericInputLength","maxSignificantDigits","numericMode","numericalDerivativeRelativeStep","rejectUnusedInputs"]}"#
    );
    assert_eq!(
        error_text(&normalized(r#"{"numericMode":{"$js":"accessor"},"foo":1}"#).unwrap_err()),
        r#"ERR_INVALID_OPTIONS Accessor properties are not accepted in input objects. {"path":"options.numericMode","key":"numericMode","suggestedRemediation":"Pass plain JSON-like data properties instead of getters or setters."}"#
    );
}

#[test]
fn an_option_that_is_not_a_number_is_shown_as_it_was_given() {
    assert_eq!(
        error_text(&normalized(r#"{"decimalPrecision":"16"}"#).unwrap_err()),
        r#"ERR_INVALID_OPTIONS decimalPrecision must be an integer between 1 and 21. {"decimalPrecision":"16"}"#
    );
    assert_eq!(
        error_text(&normalized(r#"{"maxAstDepth":{"$js":"NaN"}}"#).unwrap_err()),
        r#"ERR_INVALID_OPTIONS maxAstDepth must be an integer between 1 and 500. {"maxAstDepth":{"$js":"NaN"}}"#
    );
    assert_eq!(
        error_text(
            &normalized(r#"{"numericMode":{"$js":"symbol","description":"s"}}"#).unwrap_err()
        ),
        r#"ERR_INVALID_OPTIONS numericMode must be decimal or number. {"numericMode":{"$js":"symbol","description":"s"}}"#
    );
    assert_eq!(
        error_text(&normalized(r#"{"decimalPrecision":{"$js":"bigint","text":"5"}}"#).unwrap_err()),
        r#"ERR_INVALID_OPTIONS decimalPrecision must be an integer between 1 and 21. {"decimalPrecision":{"$js":"bigint","text":"5"}}"#
    );
    assert_eq!(
        error_text(&normalized(r#"{"maxAstDepth":9007199254740992}"#).unwrap_err()),
        r#"ERR_INVALID_OPTIONS maxAstDepth must be an integer between 1 and 500. {"maxAstDepth":9007199254740992}"#
    );
}

#[test]
fn the_typed_options_write_the_object_a_caller_would() {
    assert_eq!(
        tjson::encode_to_string(&METHOD_ENGINE_OPTIONS.to_js()),
        r#"{"numericMode":"decimal","maxExponentMagnitude":12,"maxSignificantDigits":24,"rejectUnusedInputs":true}"#
    );
    assert_eq!(
        tjson::encode_to_string(&CalculationEngineOptions::default().to_js()),
        "{}"
    );
    let all = CalculationEngineOptions {
        numeric_mode: Some(NumericMode::Number),
        angle_mode: Some(AngleMode::Radian),
        decimal_precision: Some(21.0),
        max_expression_length: Some(1.0),
        max_ast_depth: Some(2.0),
        max_ast_nodes: Some(3.0),
        max_identifier_length: Some(4.0),
        max_number_literal_length: Some(5.0),
        max_exponent_magnitude: Some(0.0),
        max_numeric_input_length: Some(7.0),
        max_significant_digits: Some(8.0),
        reject_unused_inputs: Some(false),
        numerical_derivative_relative_step: Some(0.1),
        covariance_matrix_tolerance: Some(0.0),
    };
    let result = normalize_engine_options(Some(&all.to_js())).unwrap();
    assert_eq!(result.max_number_literal_length, 5.0);
    assert!(!result.reject_unused_inputs);
}
