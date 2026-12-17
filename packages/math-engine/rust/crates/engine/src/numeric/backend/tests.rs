//! The two backends against the reference.
//!
//! `reference_cases.jsonl` holds 3600 calls of a `NumberBackend` or
//! `DecimalBackend` method, each line `{mode, params, method, args (TJSON;
//! a decimal value is {n, d}), libm?, expect, work}`: what the reference
//! returned or threw, and the units of arithmetic work the call spent. It was
//! written by `gen-backend.ts` (kept out of the repository, under
//! `~/.cache/calibra-rust/scratch/numeric`), running `src/numeric/backend.ts`
//! under tsx (Node 26.13.1) from a copy of `src/` whose `decimal.ts` exports
//! the spent count. Each call ran in its own `withArithmeticBudget`, its
//! decimal arguments built outside it; so does each call here.
//!
//! A `libm` case (`sin`…`atan`, `pow`) goes through the runtime's `Math` in
//! the reference: it passes when the outcome and the error code agree and the
//! value is within four units in the last place (an exact value compared as
//! the double nearest it). Every other case is compared exactly, and so is
//! the work of every case whose result is exactly the reference's.

use super::*;
use crate::conformance::{Class, Expected, parse_case, ulps_between, values_equal};
use crate::numeric::bigint::BigInt;
use crate::numeric::decimal::{arithmetic_work_spent, with_arithmetic_budget};
use crate::value::json::{self, Json};
use crate::value::tjson;

const CASES: &str = include_str!("reference_cases.jsonl");

/// How a mode's values cross the test file.
trait Wire: NumericBackend {
    fn value_from(value: &JsValue) -> Self::Value;
    fn value_to(value: &Self::Value) -> JsValue;
}

impl Wire for NumberBackend {
    fn value_from(value: &JsValue) -> f64 {
        value.as_number().expect("a number")
    }
    fn value_to(value: &f64) -> JsValue {
        JsValue::Number(*value)
    }
}

impl Wire for DecimalBackend {
    fn value_from(value: &JsValue) -> DeterministicDecimal {
        let part = |key: &str| {
            BigInt::parse_decimal(value.get(key).and_then(JsValue::as_str).expect("{n, d}"))
                .expect("digits")
        };
        DeterministicDecimal::of(part("n"), part("d")).expect("an exact value")
    }
    fn value_to(value: &DeterministicDecimal) -> JsValue {
        JsValue::object(vec![
            (
                "n".to_owned(),
                JsValue::from(value.numerator().to_decimal_string()),
            ),
            (
                "d".to_owned(),
                JsValue::from(value.denominator().to_decimal_string()),
            ),
        ])
    }
}

type Outcome = (Result<JsValue, Failure>, i64);

fn call<B: Wire>(backend: &B, method: &str, args: &[JsValue]) -> Outcome {
    let arg = |index: usize| args.get(index).cloned().unwrap_or(JsValue::Undefined);
    let value = |index: usize| B::value_from(&arg(index));
    let label = |index: usize| arg(index).as_str().unwrap_or("value").to_owned();
    // Arguments are built before the budget opens, as in the generator.
    let (a, b) = match method {
        "zero" | "one" | "fromInput" | "fromNumberLiteral" | "fromNumber" | "min" | "max" => {
            (None, None)
        }
        "add" | "sub" | "mul" | "div" | "pow" => (Some(value(0)), Some(value(1))),
        _ => (Some(value(0)), None),
    };
    let list: Vec<B::Value> = match arg(0) {
        JsValue::Array(elements) if matches!(method, "min" | "max") => {
            elements.iter().map(B::value_from).collect()
        }
        _ => Vec::new(),
    };
    with_arithmetic_budget(|| {
        let a = || a.clone().expect("a");
        let b = || b.clone().expect("b");
        let wrap = |result: Result<B::Value, Failure>| result.map(|v| B::value_to(&v));
        let result = match method {
            "zero" => wrap(backend.zero()),
            "one" => wrap(backend.one()),
            "fromInput" => wrap(backend.from_input(&arg(0), &label(1))),
            "fromNumberLiteral" => wrap(backend.from_number_literal(arg(0).as_str().unwrap())),
            "fromNumber" => wrap(backend.from_number(arg(0).as_number().unwrap(), &label(1))),
            "min" => wrap(backend.min(&list)),
            "max" => wrap(backend.max(&list)),
            "toNumber" => backend.to_number(&a()).map(JsValue::Number),
            "toOutput" => backend.to_output(&a()).map(|output| output.to_js()),
            "toCanonicalString" => backend.to_canonical_string(&a()).map(JsValue::from),
            "toInputText" => backend.to_input_text(&a()).map(JsValue::from),
            "isZero" => Ok(JsValue::Bool(backend.is_zero(&a()))),
            "abs" => wrap(backend.abs(&a())),
            "neg" => wrap(backend.neg(&a())),
            "add" => wrap(backend.add(&a(), &b())),
            "sub" => wrap(backend.sub(&a(), &b())),
            "mul" => wrap(backend.mul(&a(), &b())),
            "div" => wrap(backend.div(&a(), &b())),
            "pow" => wrap(backend.pow(&a(), &b())),
            "sqrt" => wrap(backend.sqrt(&a())),
            "sin" => wrap(backend.sin(&a())),
            "cos" => wrap(backend.cos(&a())),
            "tan" => wrap(backend.tan(&a())),
            "asin" => wrap(backend.asin(&a())),
            "acos" => wrap(backend.acos(&a())),
            "atan" => wrap(backend.atan(&a())),
            "log" => wrap(backend.log(&a())),
            "log10" => wrap(backend.log10(&a())),
            "exp" => wrap(backend.exp(&a())),
            "floor" => wrap(backend.floor(&a())),
            "ceil" => wrap(backend.ceil(&a())),
            "round" => wrap(backend.round(&a())),
            other => panic!("no method {other}"),
        };
        (result, arithmetic_work_spent().unwrap())
    })
}

/// An exact value `{n, d}` as the double nearest it, a number as itself.
fn as_double(value: &JsValue) -> Option<f64> {
    if let Some(number) = value.as_number() {
        return Some(number);
    }
    let n = BigInt::parse_decimal(value.get("n")?.as_str()?)?;
    let d = BigInt::parse_decimal(value.get("d")?.as_str()?)?;
    DeterministicDecimal::of(n, d).ok()?.to_number().ok()
}

fn error_equal(expected: &Expected, error: &EngineError, libm: bool) -> bool {
    let Expected::Error {
        code,
        message,
        details,
    } = expected
    else {
        return false;
    };
    if code != error.code.as_str() {
        return false;
    }
    // A libm error's message and details hold the input, not the result.
    *message == error.message
        && match (details, &error.details) {
            (Some(a), Some(b)) => values_equal(a, &JsValue::object(b.clone()), Class::Exact),
            (None, None) => true,
            _ => libm,
        }
}

#[test]
fn every_reference_case() {
    let mut count = 0usize;
    let mut libm_inexact = 0usize;
    let mut charged = 0usize;
    for line in CASES.lines() {
        let tree = json::parse(line).unwrap();
        let mode = tree.get("mode").and_then(Json::as_str).unwrap();
        let method = tree.get("method").and_then(Json::as_str).unwrap();
        let libm = matches!(tree.get("libm"), Some(Json::Bool(true)));
        let Some(Json::Array(params)) = tree.get("params") else {
            panic!("params")
        };
        let params: Vec<f64> = params
            .iter()
            .map(|param| tjson::decode(param).unwrap().as_number().unwrap())
            .collect();
        let Some(Json::Array(raw_args)) = tree.get("args") else {
            panic!("args")
        };
        let args: Vec<JsValue> = raw_args
            .iter()
            .map(|arg| tjson::decode(arg).unwrap())
            .collect();
        let work = match tree.get("work") {
            Some(Json::Number(work)) => js::f64_to_i64_exact(*work).unwrap(),
            _ => panic!("work"),
        };
        let case = format!(
            r#"{{"id":"x","op":"stableHash","expect":{}}}"#,
            json::to_text(tree.get("expect").unwrap())
        );
        let expected = parse_case(&case).unwrap().expect;
        let (actual, spent) = if mode == "decimal" {
            let backend = DecimalBackend::new(params[0], params[1], params[2], params[3]);
            call(&backend, method, &args)
        } else {
            let backend = NumberBackend::new(params[0], params[1], params[2], params[3]);
            call(&backend, method, &args)
        };
        let exact = match (&expected, &actual) {
            (Expected::Value(value), Ok(ours)) => values_equal(value, ours, Class::Exact),
            (_, Err(Failure::Engine(error))) => error_equal(&expected, error, false),
            _ => false,
        };
        let same = exact
            || (libm
                && match (&expected, &actual) {
                    (Expected::Value(value), Ok(ours)) => {
                        match (as_double(value), as_double(ours)) {
                            (Some(a), Some(b)) => ulps_between(a, b) <= 4,
                            _ => false,
                        }
                    }
                    (_, Err(Failure::Engine(error))) => error_equal(&expected, error, true),
                    _ => false,
                });
        let shown = match &actual {
            Ok(value) => tjson::encode_to_string(value),
            Err(Failure::Engine(error)) => tjson::encode_to_string(&error.to_structured()),
            Err(Failure::Unmodelled(unmodelled)) => format!("unmodelled {}", unmodelled.reason),
        };
        assert!(same, "{line}\n  ours: {shown}");
        if exact {
            assert_eq!(spent, work, "work of {line}");
        } else {
            libm_inexact += 1;
        }
        if work > 1 {
            charged += 1;
        }
        count += 1;
    }
    assert_eq!(count, 3600);
    assert!(charged >= 100, "{charged} cases spent more than one unit");
    println!(
        "backend replay: {count} cases, {charged} charged more than one unit, {libm_inexact} libm cases not bit-identical"
    );
    assert!(
        libm_inexact <= 200,
        "{libm_inexact} libm cases off in the last place"
    );
}

#[test]
fn canonical_number_follows_the_reference() {
    // new NumberBackend(p, 12).toCanonicalString(x) under tsx.
    let rows: &[(f64, f64, &str)] = &[
        (0.1 + 0.2, 16.0, "0.3"),
        (1e21, 16.0, "1e21"),
        (-0.0, 3.0, "0"),
        (123.456, 2.0, "1.2e2"),
        (1.0000000000000006e224, 100.0, "1.00000000000000058597e224"),
        (-4.094_298_546_420_814e-68, 2.0, "-4.1e-68"),
        (4.500_000_000_000_001_4e-7, 1.0, "5e-7"),
        (0.000_001, -100.0, "0.000001"),
    ];
    for &(x, precision, expected) in rows {
        assert_eq!(
            canonical_number(x, precision).unwrap(),
            expected,
            "{x} {precision}"
        );
    }
    assert!(matches!(
        canonical_number(1.0, f64::NAN),
        Err(Failure::Unmodelled(_))
    ));
    assert!(matches!(
        canonical_number(f64::NAN, f64::NAN),
        Err(Failure::Engine(error)) if error.code == ErrorCode::NonFiniteResult
    ));
}
