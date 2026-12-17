//! `reference_cases.jsonl` holds 160 calls of the exported functions of
//! `src/numeric/validation.ts` and what the reference returned or threw, each
//! line `{"fn", "args" (TJSON), "expect"}`. It was written by running the
//! reference under tsx (Node 26.13.1) on a fixed list of arguments
//! (`/tmp/cf-rust-scratch/gen-foundation.mts`, kept out of the repo). Every
//! line runs here through the Rust function of the same name.

use super::*;
use crate::conformance::{Class, Expected, values_equal};
use crate::value::json::{self, Json};
use crate::value::tjson;

const CASES: &str = include_str!("reference_cases.jsonl");

fn limits(value: &JsValue) -> NumericValidationLimits {
    match crate::api::foundation_limits(value) {
        Ok(limits) => limits,
        Err(error) => panic!("limits: {error:?}"),
    }
}

fn run(name: &str, args: &[JsValue]) -> Result<JsValue, EngineError> {
    let arg = |index: usize| args.get(index).cloned().unwrap_or(JsValue::Undefined);
    let number = |index: usize| arg(index).as_number().expect("a number argument");
    match name {
        "validateNumericString" => {
            validate_numeric_string(&arg(0), &limits(&arg(1))).map(|parts| parts.to_js())
        }
        "validateNumericInput" => {
            validate_numeric_input(&arg(0), &limits(&arg(1))).map(|parts| parts.to_js())
        }
        "assertFiniteNumberInput" => {
            assert_finite_number_input(number(0), &limits(&arg(1))).map(JsValue::Number)
        }
        "safeNumberFromInput" => {
            safe_number_from_input(&arg(0), &limits(&arg(1))).map(JsValue::Number)
        }
        "assertFiniteResult" => {
            assert_finite_result(number(0), arg(1).as_str().expect("a label")).map(JsValue::Number)
        }
        "numberInputText" => Ok(JsValue::from(number_input_text(number(0)))),
        "roundTripsThroughDouble" => Ok(JsValue::Bool(round_trips_through_double(
            arg(0).as_str().expect("a text"),
        ))),
        other => panic!("no function {other}"),
    }
}

#[test]
fn every_reference_case() {
    let mut count = 0usize;
    for line in CASES.lines() {
        let tree = json::parse(line).unwrap();
        let name = tree.get("fn").and_then(Json::as_str).unwrap();
        let Some(Json::Array(raw_args)) = tree.get("args") else {
            panic!("args")
        };
        let args: Vec<JsValue> = raw_args
            .iter()
            .map(|arg| tjson::decode(arg).unwrap())
            .collect();
        let case = format!(
            r#"{{"id":"x","op":"stableHash","expect":{}}}"#,
            json::to_text(tree.get("expect").unwrap())
        );
        let expected = crate::conformance::parse_case(&case).unwrap().expect;
        let actual = run(name, &args);
        let same = match (&expected, &actual) {
            (Expected::Value(value), Ok(ours)) => values_equal(value, ours, Class::Exact),
            (
                Expected::Error {
                    code,
                    message,
                    details,
                },
                Err(error),
            ) => {
                code == error.code.as_str()
                    && *message == error.message
                    && match (details, &error.details) {
                        (Some(a), Some(b)) => {
                            values_equal(a, &JsValue::object(b.clone()), Class::Exact)
                        }
                        (None, None) => true,
                        _ => false,
                    }
            }
            _ => false,
        };
        let shown = match &actual {
            Ok(value) => tjson::encode_to_string(value),
            Err(error) => tjson::encode_to_string(&error.to_structured()),
        };
        assert!(same, "{line}\n  ours: {shown}");
        count += 1;
    }
    assert_eq!(count, 160);
}

#[test]
fn describe_rejected_input_cuts_at_200_utf16_units() {
    // describeRejectedInput("x".repeat(199) + "😀" + "y") in the reference is
    // "x" * 199 + "\ud83d" + "…" (a lone surrogate); the port writes U+FFFD
    // for the cut half (DIVERGENCES.md).
    let text = format!("{}😀y", "x".repeat(199));
    let described = describe_rejected_input(&JsValue::from(text.as_str()));
    assert_eq!(described, format!("{}\u{FFFD}…", "x".repeat(199)));
    assert_eq!(describe_rejected_input(&JsValue::from("abc")), "abc");
    assert_eq!(describe_rejected_input(&JsValue::Null), "null");
    assert_eq!(describe_rejected_input(&JsValue::Undefined), "undefined");
    assert_eq!(describe_rejected_input(&JsValue::Number(-0.0)), "0");
    assert_eq!(describe_rejected_input(&JsValue::Function), "function");
    assert_eq!(
        describe_rejected_input(&JsValue::Exotic {
            tag: "Date".into(),
            entries: Vec::new()
        }),
        "object"
    );
    // describeRejectedInput through validateNumericString(Symbol("s")),
    // Symbol() and Symbol("") under tsx: "Symbol(s)", "Symbol()", "Symbol()".
    assert_eq!(
        describe_rejected_input(&JsValue::Symbol(Some("s".into()))),
        "Symbol(s)"
    );
    assert_eq!(describe_rejected_input(&JsValue::Symbol(None)), "Symbol()");
    assert_eq!(
        describe_rejected_input(&JsValue::Symbol(Some(String::new()))),
        "Symbol()"
    );
}
