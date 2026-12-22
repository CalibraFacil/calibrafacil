//! Every error code of PROTOCOL.md section 6 through `handle` with the real
//! engine: the code, the path and the parameters, each driven at least once.

use std::collections::BTreeSet;

use crate::calc::errors::real_error;
use crate::calc::{BUILD, Engine};
use crate::protocol::{Calculator, ErrorCode, Evaluated, Outcome, ProtocolError, Request, handle};
use crate::real::{Exact, Function, RealError};

const A: &str = r#""a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}"#;
const B: &str = r#""b":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}"#;
const C: &str = r#""c":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}"#;

fn model(formula: &str, quantities: &str, rest: &str) -> String {
    format!(
        r#"{{"op":"model.evaluate","input":{{"formula":"{formula}","quantities":{{{quantities}}}{rest},"coverageFactor":2}}}}"#
    )
}

/// The request, and the code, path and parameters (as the response writes
/// them) it must be refused with.
fn cases() -> Vec<(Vec<u8>, ErrorCode, String, String)> {
    let long_unit = "u".repeat(300);
    let long_key = "k".repeat(300);
    let mut deep = String::from(r#"{"input":"#);
    deep.push_str(&"[".repeat(40));
    deep.push_str(&"]".repeat(40));
    deep.push_str(r#","op":"formula.evaluate"}"#);
    let many: Vec<String> = (0..257).map(|i| format!(r#""v{i}""#)).collect();
    let many = format!(
        r#"{{"op":"formula.check","input":{{"formula":"1","variables":[{}]}}}}"#,
        many.join(",")
    );
    let mut too_large = br#"{"op":"info"}"#.to_vec();
    too_large.resize(16_777_217, b' ');
    let mut not_utf8 = br#"{"op":"formula.evaluate","input":{"formula":""#.to_vec();
    not_utf8.extend_from_slice(b"\xc0\xaf\"}}");
    let two = format!("{A},{B}");
    let three = format!("{A},{B},{C}");
    let raw = |text: &str| text.as_bytes().to_vec();
    let s = |text: &str| text.to_owned();
    vec![
        (too_large, ErrorCode::RequestTooLarge, s(""), s(r#"{"maximum":"16777216"}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":"1",}}"#), ErrorCode::JsonSyntax, s("input"), s(r#"{"offset":"48","reason":"expected_key"}"#)),
        (not_utf8, ErrorCode::InvalidUtf8, s("input.formula"), s(r#"{"offset":"45"}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":"\ud800","values":{}}}"#), ErrorCode::LoneSurrogate, s("input.formula"), s(r#"{"offset":"45"}"#)),
        (raw(r#"{"op":"info"} x"#), ErrorCode::TrailingData, s(""), s(r#"{"offset":"14"}"#)),
        (deep.into_bytes(), ErrorCode::NestingTooDeep, s("input"), s(r#"{"maximum":"32"}"#)),
        (many.into_bytes(), ErrorCode::CollectionTooLarge, s("input.variables[256]"), s(r#"{"maximum":"256","scope":"array"}"#)),
        (raw(r#"{"op":"info","op":"info"}"#), ErrorCode::DuplicateKey, s("op"), s(r#"{"key":"op"}"#)),
        (model("a", &format!(r#""a":{{"estimate":1,"unit":"{long_unit}","uncertainty":{{"kind":"standard","standardUncertainty":1}}}}"#), "").into_bytes(), ErrorCode::StringTooLong, s("input.quantities.a.unit"), s(r#"{"maximum":"256"}"#)),
        (format!(r#"{{"op":"formula.evaluate","input":{{"formula":"1","values":{{}},"{long_key}":1}}}}"#).into_bytes(), ErrorCode::KeyTooLong, s("input"), s(r#"{"maximum":"256"}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":1,"values":{}}}"#), ErrorCode::WrongType, s("input.formula"), s(r#"{"expected":"string","found":"number"}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":"1","values":{},"extra":1}}"#), ErrorCode::UnknownField, s("input.extra"), s(r#"{"field":"extra"}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"values":{}}}"#), ErrorCode::MissingField, s("input.formula"), s(r#"{"field":"formula"}"#)),
        (raw(r#"{"op":"uncertainty.typeB","input":{"kind":"rectangular"}}"#), ErrorCode::MissingOneOf, s("input"), s(r#"{"fields":["halfWidth","limits"]}"#)),
        (raw(r#"{"op":"uncertainty.typeB","input":{"kind":"rectangular","halfWidth":1,"limits":{"lower":0,"upper":1}}}"#), ErrorCode::ExclusiveFields, s("input.limits"), s(r#"{"fields":["halfWidth","limits"]}"#)),
        (raw(r#"{"op":"formula.explode"}"#), ErrorCode::UnknownOperation, s("op"), s(r#"{"value":"formula.explode","allowed":["info","formula.check","formula.evaluate","formula.evaluateSteps","model.evaluate","model.evaluateJoint","model.estimate","curve.fit","uncertainty.typeA","uncertainty.typeB","statistics.coverageFactor","statistics.studentTQuantile","statistics.studentTCdf","statistics.normalQuantile","statistics.welchSatterthwaite","statistics.dominantCoverageFactor"]}"#)),
        (model("a+q", &format!(r#"{A},"q":{{"estimate":1,"uncertainty":{{"kind":"influences","sensitivities":{{"a":1}}}}}}"#), r#","relationships":[{"kind":"correlation","between":["a","q"],"value":0.5}]"#).into_bytes(), ErrorCode::DerivedQuantity, s("input.relationships[0].between[1]"), s(r#"{"symbol":"q"}"#)),
        (raw(r#"{"op":"uncertainty.typeB","input":{"kind":"gaussian"}}"#), ErrorCode::UnknownVariant, s("input.kind"), s(r#"{"value":"gaussian","allowed":["standard","normal","rectangular","triangular","uShaped","custom","trapezoidal","curvilinearTrapezoid"]}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":"x","values":{"x":"1,5"}}}"#), ErrorCode::InvalidNumber, s("input.values.x"), s(r#"{"reason":"syntax"}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":"x","values":{"x":"1e-4933"}}}"#), ErrorCode::InvalidNumber, s("input.values.x"), s(r#"{"reason":"exponent","minimum":"-4932"}"#)),
        (model("a", A, "").replace(r#""input""#, r#""options":{"monteCarlo":{"kind":"fixed","trials":1000.5}},"input""#).into_bytes(), ErrorCode::NotAnInteger, s("options.monteCarlo.trials"), s("{}")),
        (model("a", A, "").replace(r#""input""#, r#""options":{"monteCarlo":{"kind":"fixed","trials":10}},"input""#).into_bytes(), ErrorCode::OutOfRange, s("options.monteCarlo.trials"), s(r#"{"minimum":"1000","maximum":"10000000"}"#)),
        (raw(r#"{"op":"formula.check","input":{"formula":"a","variables":["a","b","a"]}}"#), ErrorCode::DuplicateItem, s("input.variables[2]"), s(r#"{"item":"a"}"#)),
        (raw(r#"{"op":"uncertainty.typeA","input":{"observations":[1]}}"#), ErrorCode::TooFewItems, s("input.observations"), s(r#"{"minimum":"2"}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":"1","values":{"1a":1}}}"#), ErrorCode::InvalidIdentifier, s(r#"input.values[\"1a\"]"#), s(r#"{"reason":"first_character"}"#)),
        (raw(r#"{"op":"statistics.normalQuantile","input":{"cumulativeProbability":1}}"#), ErrorCode::InvalidProbability, s("input.cumulativeProbability"), s("{}")),
        (raw(r#"{"op":"uncertainty.typeB","input":{"kind":"custom","halfWidth":1,"divisor":0}}"#), ErrorCode::NotPositive, s("input.divisor"), s("{}")),
        (raw(r#"{"op":"uncertainty.typeB","input":{"kind":"standard","standardUncertainty":-1}}"#), ErrorCode::NegativeValue, s("input.standardUncertainty"), s("{}")),
        (raw(r#"{"op":"uncertainty.typeB","input":{"kind":"rectangular","limits":{"lower":2,"upper":1}}}"#), ErrorCode::InvalidLimits, s("input.limits"), s("{}")),
        (model("a+b", &two, r#","relationships":[{"kind":"correlation","between":["a","b"],"value":1.5}]"#).into_bytes(), ErrorCode::InvalidCorrelation, s("input.relationships[0].value"), s("{}")),
        (model("a+b", &two, r#","relationships":[{"kind":"correlation","between":["a","c"],"value":0.5}]"#).into_bytes(), ErrorCode::UnknownSymbol, s("input.relationships[0].between[1]"), s(r#"{"symbol":"c"}"#)),
        (model("a+b", &two, r#","relationships":[{"kind":"correlation","between":["a","a"],"value":0.5}]"#).into_bytes(), ErrorCode::SelfRelationship, s("input.relationships[0].between"), s(r#"{"symbol":"a"}"#)),
        (model("a+b", &two, r#","relationships":[{"kind":"correlation","between":["a","b"],"value":0.5},{"kind":"covariance","between":["b","a"],"value":0.5}]"#).into_bytes(), ErrorCode::DuplicateRelationship, s("input.relationships[1]"), s(r#"{"first":"a","second":"b"}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":"1 +","values":{}}}"#), ErrorCode::FormulaSyntax, s("input.formula"), s(r#"{"position":"3","found":""}"#)),
        (raw(r#"{"op":"formula.evaluate","options":{"formulaLimits":{"maxAstNodes":3}},"input":{"formula":"1+1+1","values":{}}}"#), ErrorCode::FormulaLimit, s("input.formula"), s(r#"{"limit":"maxAstNodes","maximum":"3"}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":"zz + b + a","values":{"b":1}}}"#), ErrorCode::UnknownIdentifier, s("input.formula"), s(r#"{"identifier":"a","identifiers":["a","zz"]}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":"foo(1)","values":{}}}"#), ErrorCode::UnknownFunction, s("input.formula"), s(r#"{"function":"foo"}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":"atan(1, 2)","values":{}}}"#), ErrorCode::WrongArity, s("input.formula"), s(r#"{"function":"atan","minimum":"1","maximum":"1","found":"2"}"#)),
        (model("a", &two, "").into_bytes(), ErrorCode::UnusedQuantity, s("input.quantities.b"), s(r#"{"symbol":"b"}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":"log(x - 3)","values":{"x":1}}}"#), ErrorCode::Domain, s("input.formula"), s(r#"{"function":"log","argument":"-2"}"#)),
        (raw(r#"{"op":"formula.evaluate","input":{"formula":"1/(x-x)","values":{"x":1}}}"#), ErrorCode::DivisionByZero, s("input.formula"), s("{}")),
        (raw(r#"{"op":"formula.evaluate","options":{"formulaLimits":{"maxExponentMagnitude":4000}},"input":{"formula":"10^4000 * 10^4000","values":{}}}"#), ErrorCode::ResultRange, s("input.formula"), s("{}")),
        (model("abs(a)", A, "").into_bytes(), ErrorCode::NonDifferentiableModel, s("input.quantities.a"), s(r#"{"function":"abs","quantity":"a"}"#)),
        (model("sqrt(a)", &A.replace(r#""estimate":1"#, r#""estimate":0"#), "").into_bytes(), ErrorCode::DerivativeUndefined, s("input.quantities.a"), s(r#"{"function":"sqrt","quantity":"a"}"#)),
        (model("a+b", &two, r#","relationships":[{"kind":"covariance","between":["a","b"],"value":2}]"#).into_bytes(), ErrorCode::InvalidCovariance, s("input.relationships[0]"), s(r#"{"first":"a","second":"b"}"#)),
        (model("a+b+c", &three, r#","relationships":[{"kind":"correlation","between":["a","b"],"value":0.9},{"kind":"correlation","between":["a","c"],"value":0.9},{"kind":"correlation","between":["b","c"],"value":-0.9}]"#).into_bytes(), ErrorCode::CovarianceNotPsd, s("input.relationships"), s(r#"{"symbol":"c"}"#)),
        (br#"{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedom":"0.75","degreesOfFreedomRule":"truncated"}}"#.to_vec(), ErrorCode::DegreesOfFreedomBelowOne, s("input.degreesOfFreedomRule"), s(r#"{"degreesOfFreedom":"0.75"}"#)),
        (raw(r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":2},"points":[{"x":1,"y":1},{"x":1,"y":2},{"x":2,"y":3},{"x":2,"y":5}]}}"#), ErrorCode::SingularDesign, s("input.points"), s(r#"{"parameters":"3"}"#)),
    ]
}

fn prefix(code: ErrorCode, path: &str, params: &str) -> String {
    format!(
        r#"{{"ok":false,"error":{{"code":"{}","path":"{path}","params":{params},"message":"#,
        code.as_str()
    )
}

#[test]
fn every_reachable_code_is_answered_with_its_path_and_parameters() {
    let engine = Engine::new();
    for (request, code, path, params) in cases() {
        let response = handle(&request, &engine, &BUILD);
        let expected = prefix(code, &path, &params);
        assert!(
            response.starts_with(&expected),
            "{}\n  expected {expected}\n  got      {}",
            code.as_str(),
            response.get(..400).unwrap_or(&response)
        );
    }
}

#[test]
fn the_paths_of_request_errors_are_the_examples_of_the_protocol_table() {
    let rows = crate::protocol::tests::docs::request_path_rows();
    for (_, code, path, _) in cases() {
        if code.layer() != crate::protocol::Layer::Request {
            continue;
        }
        let example = rows
            .iter()
            .find(|(name, _)| name == code.as_str())
            .map(|(_, example)| example.replace("\\\"", "\""));
        let path = path.replace("\\\"", "\"");
        assert_eq!(example.as_deref(), Some(path.as_str()), "{}", code.as_str());
    }
}

#[test]
fn a_worksheet_step_that_spends_the_budget_and_every_later_one_fail_with_work_exceeded() {
    let request = br#"{"op":"formula.evaluateSteps","input":{"values":{"x":2},"steps":[{"name":"a","formula":"x+1"},{"name":"b","formula":"sqrt(x)*exp(x)*sin(x)"},{"name":"c","formula":"1 +"},{"name":"d","formula":"a"}]}}"#;
    // The smallest budget, in steps of 100 units, under which the first step
    // succeeds: the second, which calls three rounded functions, spends it.
    let first = r#"{"name":"a","value":"3"}"#;
    let limit = (1..1000)
        .map(|hundreds| hundreds * 100)
        .find(|limit| handle(request, &Engine::with_work_limit(*limit), &BUILD).contains(first))
        .unwrap();
    let response = handle(request, &Engine::with_work_limit(limit), &BUILD);
    assert!(response.contains(first), "{response}");
    for step in ["1", "2", "3"] {
        let error = format!(
            r#""error":{{"code":"ERR_WORK_EXCEEDED","path":"input.steps[{step}].formula","params":{{}}"#
        );
        assert!(response.contains(&error), "step {step}: {response}");
    }
}

#[test]
fn a_dependency_on_a_failed_step_is_its_own_code() {
    let request = br#"{"op":"formula.evaluateSteps","input":{"values":{"x":1},"steps":[{"name":"q","formula":"1/(x-x)"},{"name":"p","formula":"sqrt(-x)"},{"name":"r","formula":"q + p"},{"name":"s","formula":"q + zz"}]}}"#;
    let response = handle(request, &Engine::new(), &BUILD);
    assert!(
        response.contains(r#""error":{"code":"ERR_DEPENDENCY_FAILED","path":"input.steps[2].formula","params":{"step":"p"}"#),
        "{response}"
    );
    assert!(
        response.contains(r#""error":{"code":"ERR_UNKNOWN_IDENTIFIER","path":"input.steps[3].formula","params":{"identifier":"zz","identifiers":["zz"]}"#),
        "{response}"
    );
}

#[test]
fn work_exceeded_is_at_the_place_the_budget_ran_out() {
    // The limit is one unit short of what each request spends, measured, so
    // that the budget runs out in the last thing the request does (the
    // formula's value; the coverage factor), whatever the unit's calibration.
    for (request, path) in [
        (
            &br#"{"op":"formula.evaluate","input":{"formula":"exp(x)","values":{"x":"0.5"}}}"#[..],
            "input.formula",
        ),
        (
            &br#"{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedomRule":"fractional","degreesOfFreedom":"7.5"}}"#[..],
            "input.coverageProbability",
        ),
    ] {
        let decoded = crate::protocol::decode_request(request).unwrap();
        let (outcome, spent) = Engine::new().evaluate_with_work(&decoded);
        assert!(outcome.is_ok());
        let engine = Engine::with_work_limit(spent - 1);
        let response = handle(request, &engine, &BUILD);
        assert!(
            response.starts_with(&prefix(ErrorCode::WorkExceeded, path, "{}")),
            "{spent}: {response}"
        );
    }
}

/// A calculator that refuses every request with one error: how a layer's
/// error that the real engine never reaches with a valid request (a rounding
/// the precision cap cannot decide, a broken invariant) leaves `handle`.
struct Refusing(ProtocolError);

impl Calculator for Refusing {
    fn evaluate(&self, _: &Request) -> Outcome<Evaluated> {
        Err(self.0.clone())
    }
}

#[test]
fn the_codes_no_valid_request_reaches_are_mapped_and_written() {
    let undecided = real_error(
        &RealError::RoundingUndecided {
            function: Function::Exp,
            arguments: vec![Exact::one()],
            precision_bits: 1 << 16,
        },
        "input.formula",
    );
    let statistic = real_error(
        &RealError::RoundingUndecided {
            function: Function::CoverageFactor,
            arguments: vec![Exact::one()],
            precision_bits: 1 << 16,
        },
        "input.coverageProbability",
    );
    let internal = real_error(&RealError::Internal { what: "a test" }, "input");
    let request = br#"{"op":"formula.evaluate","input":{"formula":"exp(1)","values":{}}}"#;
    for (error, expected) in [
        (
            undecided,
            prefix(
                ErrorCode::RoundingUndecided,
                "input.formula",
                r#"{"function":"exp"}"#,
            ),
        ),
        (
            statistic,
            prefix(
                ErrorCode::RoundingUndecided,
                "input.coverageProbability",
                r#"{"function":"coverage_factor"}"#,
            ),
        ),
        (
            internal,
            prefix(ErrorCode::Internal, "", r#"{"site":"a test"}"#),
        ),
    ] {
        let response = handle(request, &Refusing(error), &BUILD);
        assert!(response.starts_with(&expected), "{response}");
    }
}

#[test]
fn the_table_drives_every_code_of_the_protocol() {
    let mut driven: BTreeSet<ErrorCode> = cases().into_iter().map(|(_, code, _, _)| code).collect();
    driven.insert(ErrorCode::WorkExceeded);
    driven.insert(ErrorCode::DependencyFailed);
    driven.insert(ErrorCode::RoundingUndecided);
    driven.insert(ErrorCode::Internal);
    let missing: Vec<&str> = ErrorCode::ALL
        .iter()
        .filter(|code| !driven.contains(code))
        .map(|code| code.as_str())
        .collect();
    assert!(missing.is_empty(), "not driven: {missing:?}");
    assert_eq!(ErrorCode::ALL.len(), 51);
}
