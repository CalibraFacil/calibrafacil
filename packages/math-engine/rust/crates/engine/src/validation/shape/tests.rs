//! `reference_cases.jsonl` holds 96 calls of the exported functions of
//! `src/validation/shape.ts` and what the reference returned or threw, each
//! line `{"fn", "args" (TJSON), "expect"}`, written by running the reference
//! under tsx (Node 26.13.1) on a fixed list of arguments
//! (`/tmp/cf-rust-scratch/gen-foundation.mts`, kept out of the repo). A code
//! argument is the code string; `assertAllowedKeys` takes its set as an array.

use super::*;
use crate::conformance::{Class, Expected, values_equal};
use crate::value::json::{self, Json};
use crate::value::tjson;

const CASES: &str = include_str!("reference_cases.jsonl");

fn code(args: &[JsValue], index: usize, default: ErrorCode) -> ErrorCode {
    match args.get(index) {
        Some(JsValue::String(text)) => ErrorCode::from_code(text).expect("a known code"),
        _ => default,
    }
}

fn entries(value: &JsValue) -> &[(String, JsValue)] {
    match value {
        JsValue::Object(entries) => entries,
        _ => panic!("a record argument"),
    }
}

fn run(name: &str, args: &[JsValue]) -> Result<JsValue, EngineError> {
    let undefined = JsValue::Undefined;
    let arg = |index: usize| args.get(index).unwrap_or(&undefined);
    let text = |index: usize| arg(index).as_str().expect("a string argument");
    match name {
        "valueKind" => Ok(JsValue::from(value_kind(arg(0)))),
        "isPlainRecord" => Ok(JsValue::Bool(is_plain_record(arg(0)))),
        "assertPlainRecord" => {
            let message = args
                .get(3)
                .and_then(JsValue::as_str)
                .unwrap_or(PLAIN_RECORD_MESSAGE);
            assert_plain_record(
                arg(0),
                text(1),
                code(args, 2, ErrorCode::InvalidInputShape),
                message,
            )
            .map(|record| JsValue::Object(record.to_vec()))
        }
        "assertDenseArray" => {
            let JsValue::Array(elements) = arg(0) else {
                panic!("an array argument")
            };
            assert_dense_array(
                elements,
                text(1),
                code(args, 2, ErrorCode::InvalidInputShape),
            )
            .map(|elements| JsValue::Array(elements.to_vec()))
        }
        "assertNoDangerousKeys" => assert_no_dangerous_keys(
            entries(arg(0)),
            text(1),
            code(args, 2, ErrorCode::InvalidInputShape),
        )
        .map(|()| JsValue::Undefined),
        "assertAllowedKeys" => {
            let JsValue::Array(allowed) = arg(1) else {
                panic!("an array of keys")
            };
            let allowed: Vec<&str> = allowed
                .iter()
                .map(|key| key.as_str().expect("a key"))
                .collect();
            assert_allowed_keys(
                entries(arg(0)),
                &allowed,
                text(2),
                code(args, 3, ErrorCode::UnsupportedInputField),
            )
            .map(|()| JsValue::Undefined)
        }
        "assertString" => {
            assert_string(arg(0), text(1), code(args, 2, ErrorCode::InvalidInputShape))
                .map(JsValue::from)
        }
        "assertBoolean" => {
            assert_boolean(arg(0), text(1), code(args, 2, ErrorCode::InvalidInputShape))
                .map(JsValue::Bool)
        }
        "hasOwn" => Ok(JsValue::Bool(has_own(entries(arg(0)), text(1)))),
        "isDangerousKey" => Ok(JsValue::Bool(is_dangerous_key(text(0)))),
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
                            values_equal(a, &JsValue::Object(b.clone()), Class::Exact)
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
    assert_eq!(count, 96);
}

#[test]
fn dangerous_keys_are_the_reference_set() {
    // [...DANGEROUS_KEYS].join(",") under tsx.
    assert_eq!(
        DANGEROUS_KEYS.join(","),
        "__proto__,prototype,constructor,toString,toLocaleString,valueOf,hasOwnProperty,isPrototypeOf,propertyIsEnumerable,__defineGetter__,__defineSetter__,__lookupGetter__,__lookupSetter__"
    );
}
