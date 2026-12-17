//! `reference_cases.jsonl` holds 96 calls of the exported functions of
//! `src/validation/shape.ts` and what the reference returned or threw, each
//! line `{"fn", "args" (TJSON), "expect"}`, written by running the reference
//! under tsx (Node 26.13.1) on a fixed list of arguments
//! (`/tmp/cf-rust-scratch/gen-foundation.mts`, kept out of the repo). A code
//! argument is the code string; `assertAllowedKeys` takes its set as an array.

use super::*;
use crate::conformance::{Class, Expected, values_equal};
use crate::value::json::{self, Json};
use crate::value::{Record, tjson};

const CASES: &str = include_str!("reference_cases.jsonl");

fn code(args: &[JsValue], index: usize, default: ErrorCode) -> ErrorCode {
    match args.get(index) {
        Some(JsValue::String(text)) => ErrorCode::from_code(text).expect("a known code"),
        _ => default,
    }
}

fn entries(value: &JsValue) -> &Record {
    match value {
        JsValue::Object(record) => record,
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
            .map(|record| JsValue::Object(record.clone()))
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

fn record(tjson_text: &str) -> JsValue {
    tjson::decode_text(tjson_text).unwrap()
}

fn error_text(error: EngineError) -> String {
    tjson::encode_to_string(&error.to_structured())
}

const ACCESSOR_REMEDIATION: &str =
    "Pass plain JSON-like data properties instead of getters or setters.";

/// Under tsx from `src/validation/shape.ts`, with `h` defined by
/// `Object.defineProperty(o, "h", { get: () => 1, enumerable: false })`
/// (`/tmp/cf-rust-scratch/truth.mts`): `Object.keys` leaves it out, `hasOwn`
/// sees it, `assertPlainRecord` refuses it, the first accessor in
/// `Reflect.ownKeys` order being the one named, enumerable or not.
#[test]
fn hidden_accessors_follow_the_reference() {
    let hidden = record(r#"{"a":1,"h":{"$js":"accessor","enumerable":false}}"#);
    let JsValue::Object(hidden_record) = &hidden else {
        panic!("a record")
    };
    assert!(has_own(hidden_record, "h"));
    assert!(
        assert_allowed_keys(hidden_record, &["a"], "p", ErrorCode::UnsupportedInputField).is_ok()
    );
    let dangerous = record(r#"{"a":1,"toString":{"$js":"accessor","enumerable":false}}"#);
    assert!(
        assert_no_dangerous_keys(entries(&dangerous), "p", ErrorCode::InvalidInputShape).is_ok()
    );

    let refused = |value: &JsValue, path: &str| {
        error_text(
            assert_plain_record(
                value,
                path,
                ErrorCode::InvalidInputShape,
                PLAIN_RECORD_MESSAGE,
            )
            .unwrap_err(),
        )
    };
    let expected = |path: &str, key: &str| {
        format!(
            r#"{{"code":"INVALID_INPUT_SHAPE","message":"Accessor properties are not accepted in input objects.","path":"{path}","suggestedRemediation":"{ACCESSOR_REMEDIATION}","details":{{"path":"{path}","key":"{key}","suggestedRemediation":"{ACCESSOR_REMEDIATION}"}}}}"#
        )
    };
    assert_eq!(refused(&hidden, "opts"), expected("opts.h", "h"));
    assert_eq!(refused(&hidden, ""), expected("h", "h"));
    // h hidden, then e enumerable accessor, then a: "p.h".
    let hidden_first =
        record(r#"{"h":{"$js":"accessor","enumerable":false},"e":{"$js":"accessor"},"a":1}"#);
    assert_eq!(refused(&hidden_first, "p"), expected("p.h", "h"));
    // a, e enumerable accessor, then h hidden: "p.e".
    let enumerable_first =
        record(r#"{"a":1,"e":{"$js":"accessor"},"h":{"$js":"accessor","enumerable":false}}"#);
    assert_eq!(refused(&enumerable_first, "p"), expected("p.e", "e"));
    // b, e enumerable accessor, then "5" hidden: the index key comes first, "p.5".
    let index_key =
        record(r#"{"b":1,"e":{"$js":"accessor"},"5":{"$js":"accessor","enumerable":false}}"#);
    assert_eq!(refused(&index_key, "p"), expected("p.5", "5"));
}

/// `assertPlainRecord(new (class A { x = 1 })(), "inputs")` under tsx: an
/// instance with fields is not a plain record.
#[test]
fn a_class_instance_is_not_a_plain_record() {
    let instance = record(r#"{"$js":"object","tag":"Object","entries":[["x",1]]}"#);
    assert!(!is_plain_record(&instance));
    assert_eq!(value_kind(&instance), "object");
    assert_eq!(
        error_text(
            assert_plain_record(
                &instance,
                "inputs",
                ErrorCode::InvalidInputShape,
                PLAIN_RECORD_MESSAGE
            )
            .unwrap_err()
        ),
        r#"{"code":"INVALID_INPUT_SHAPE","message":"Input field must be a plain object.","path":"inputs","details":{"path":"inputs","valueType":"object"}}"#
    );
}
