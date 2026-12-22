use crate::protocol::{
    Build, Calculator, ErrorCode, Evaluated, Outcome, Params, ProtocolError, Request, ResultBody,
    TypeAResult, field_path, handle, index_path, render_message,
};

use super::support::{BUILD, J, MODEL, Mock, check_response, error_of, is_hex64, valid_requests};

fn numbers(value: &J, path: &str, out: &mut Vec<String>) {
    match value {
        J::Num(_) => out.push(path.to_owned()),
        J::Arr(items) => {
            for (index, item) in items.iter().enumerate() {
                numbers(item, &format!("{path}[{index}]"), out);
            }
        }
        J::Obj(members) => {
            for (name, item) in members {
                numbers(item, &format!("{path}.{name}"), out);
            }
        }
        _ => {}
    }
}

#[test]
fn every_operation_is_answered_with_a_well_formed_success() {
    for (name, text) in valid_requests() {
        let response = handle(text.as_bytes(), &Mock, &BUILD);
        let parsed = check_response(&response);
        assert_eq!(parsed.get("ok"), Some(&J::Bool(true)), "{name}: {response}");
        let result = parsed.get("result").unwrap();
        if name == "info" {
            assert_eq!(
                result.get("contractVersion").and_then(J::str),
                Some(crate::protocol::CONTRACT_VERSION)
            );
            assert_eq!(
                result.get("engineVersion").and_then(J::str),
                Some("1.0.0-test")
            );
            let J::Arr(operations) = result.get("operations").unwrap() else {
                panic!()
            };
            assert_eq!(operations.len(), crate::protocol::Operation::ALL.len());
            assert!(operations.contains(&J::Str("formula.evaluateSteps".into())));
            let limits = result.get("limits").unwrap();
            assert_eq!(limits.get("steps").and_then(J::str), Some("4096"));
            assert_eq!(limits.get("stepValues").and_then(J::str), Some("16384"));
            assert_eq!(limits.get("tagBytes").and_then(J::str), Some("64"));
            assert!(result.get("limits").is_some());
            assert!(
                result
                    .get("formulaLimits")
                    .and_then(|l| l.get("ceiling"))
                    .is_some()
            );
        } else {
            assert!(is_hex64(
                result.get("inputFingerprint").and_then(J::str).unwrap()
            ));
            assert!(is_hex64(
                result.get("resultFingerprint").and_then(J::str).unwrap()
            ));
            assert_eq!(
                result
                    .get("build")
                    .and_then(|b| b.get("engineVersion"))
                    .and_then(J::str),
                Some("1.0.0-test")
            );
        }
    }
}

/// No response holds a JSON number at all (PROTOCOL 1): every number is
/// text, and a metadata value is a string, a boolean or null (a number there
/// is refused when the request is read).
#[test]
fn no_response_holds_a_json_number() {
    for (name, text) in valid_requests() {
        let parsed = check_response(&handle(text.as_bytes(), &Mock, &BUILD));
        let mut found = Vec::new();
        numbers(&parsed, "", &mut found);
        assert!(found.is_empty(), "{name}: {found:?}");
    }
    let response = handle(MODEL.as_bytes(), &Mock, &BUILD);
    assert!(response.contains(r#""metadata":{"lab":"L1","n":"3","ok":true,"x":null}"#));
    let wide = MODEL.replace(r#""n": "3""#, r#""n": 1.50E+2"#);
    let refused = handle(wide.as_bytes(), &Mock, &BUILD);
    assert!(
        refused.starts_with(
            r#"{"ok":false,"error":{"code":"ERR_WRONG_TYPE","path":"input.quantities.r.metadata.n","params":{"expected":"metadata value","found":"number"}"#
        ),
        "{refused}"
    );
}

#[test]
fn the_model_response_carries_the_budget_and_the_untouched_metadata() {
    let parsed = check_response(&handle(MODEL.as_bytes(), &Mock, &BUILD));
    let result = parsed.get("result").unwrap();
    let J::Arr(budget) = result.get("budget").unwrap() else {
        panic!()
    };
    let symbols: Vec<&str> = budget
        .iter()
        .map(|e| e.get("symbol").and_then(J::str).unwrap())
        .collect();
    assert_eq!(symbols, ["alpha", "i", "r", "t"]);
    let r = &budget[2];
    assert_eq!(r.get("kind").and_then(J::str), Some("normal"));
    assert_eq!(r.get("unit").and_then(J::str), Some("ohm"));
    assert_eq!(r.get("source").and_then(J::str), Some("cert 17"));
    assert_eq!(r.get("certificateId").and_then(J::str), Some("C-17"));
    assert_eq!(
        r.get("calibrationDate").and_then(J::str),
        Some("2026-03-01")
    );
    assert_eq!(r.get("notes").and_then(J::str), Some("n"));
    assert_eq!(r.get("degreesOfFreedom").and_then(J::str), Some("Infinity"));
    assert_eq!(
        parsed
            .get("result")
            .and_then(|x| x.get("effectiveDegreesOfFreedom"))
            .and_then(J::str),
        Some("Infinity")
    );
    assert_eq!(
        result.get("coverageProbability").and_then(J::str),
        Some("0.9545")
    );
    let J::Arr(diagnostics) = result.get("diagnostics").unwrap() else {
        panic!()
    };
    assert_eq!(
        diagnostics[0].get("code").and_then(J::str),
        Some("DIAG_COVARIANCE_TERMS_INCLUDED")
    );
    assert_eq!(
        diagnostics[0].get("severity").and_then(J::str),
        Some("info")
    );
    assert_eq!(
        diagnostics[0]
            .get("params")
            .and_then(|p| p.get("count"))
            .and_then(J::str),
        Some("2")
    );
}

#[test]
fn an_error_response_has_the_documented_shape() {
    let response = handle(br#"{"op":"info","input":{}}"#, &Mock, &BUILD);
    assert_eq!(
        response,
        r#"{"ok":false,"error":{"code":"ERR_UNKNOWN_FIELD","path":"input","params":{"field":"input"},"message":"The field \"input\" is not part of the schema at this place."}}"#
    );
    let response = handle(b"{\"op\":\"info\"} x", &Mock, &BUILD);
    assert!(
        response.contains(r#""params":{"offset":"14"}"#),
        "numbers are text: {response}"
    );
    assert_eq!(
        error_of(&handle(b"\xff", &Mock, &BUILD)).0,
        "ERR_JSON_SYNTAX"
    );
    assert_eq!(error_of(&handle(b"", &Mock, &BUILD)).0, "ERR_JSON_SYNTAX");
}

#[test]
fn the_message_is_a_function_of_the_code_and_the_parameters() {
    let one = ProtocolError::new(
        ErrorCode::OutOfRange,
        "a.b",
        Params::new().text("minimum", "1").text("maximum", "9"),
    );
    let two = ProtocolError::new(
        ErrorCode::OutOfRange,
        "x[3]",
        Params::new().text("minimum", "1").text("maximum", "9"),
    );
    assert_eq!(one.message(), two.message());
    assert_eq!(
        one.message(),
        render_message(ErrorCode::OutOfRange, &one.params)
    );
    assert_eq!(one.message(), "The value must be between 1 and 9.");
    let other = ProtocolError::new(
        ErrorCode::OutOfRange,
        "a.b",
        Params::new().text("minimum", "1").text("maximum", "10"),
    );
    assert_ne!(one.message(), other.message());
    for code in ErrorCode::ALL {
        let message = render_message(*code, &Params::new());
        assert!(!message.is_empty(), "{code:?}");
        assert!(message.is_ascii() || message.chars().all(|c| c != '\u{fffd}'));
    }
}

struct Failing(ProtocolError);

impl Calculator for Failing {
    fn evaluate(&self, _request: &Request) -> Outcome<Evaluated> {
        Err(self.0.clone())
    }
}

struct Wrong;

impl Calculator for Wrong {
    fn evaluate(&self, _request: &Request) -> Outcome<Evaluated> {
        Ok(Evaluated {
            normal_form: None,
            diagnostics: vec![],
            body: ResultBody::TypeA(TypeAResult {
                count: 1,
                mean: "1".into(),
                sample_variance: "1".into(),
                sample_standard_deviation: "1".into(),
                variance_of_mean: "1".into(),
                standard_uncertainty: "1".into(),
                degrees_of_freedom: "1".into(),
            }),
        })
    }
}

#[test]
fn the_calculation_layers_refuse_with_the_same_shape() {
    let refusal = ProtocolError::new(
        ErrorCode::Domain,
        field_path("input", "formula"),
        Params::new().text("function", "log").text("argument", "-1"),
    );
    let response = handle(
        br#"{"op":"formula.evaluate","input":{"formula":"log(x)","values":{"x":-1}}}"#,
        &Failing(refusal),
        &BUILD,
    );
    assert_eq!(
        response,
        r#"{"ok":false,"error":{"code":"ERR_DOMAIN","path":"input.formula","params":{"function":"log","argument":"-1"},"message":"log is not defined at -1."}}"#
    );
    let wrong = handle(
        br#"{"op":"statistics.normalQuantile","input":{"cumulativeProbability":0.5}}"#,
        &Wrong,
        &BUILD,
    );
    assert_eq!(error_of(&wrong).0, "ERR_INTERNAL");
    let info = handle(
        br#"{"op":"info"}"#,
        &Failing(ProtocolError::new(ErrorCode::Internal, "", Params::new())),
        &Build {
            engine_version: "9",
        },
    );
    assert!(
        info.contains(r#""engineVersion":"9""#),
        "info does not reach the calculator"
    );
}

#[test]
fn paths() {
    assert_eq!(field_path("", "input"), "input");
    assert_eq!(field_path("input", "a"), "input.a");
    assert_eq!(field_path("input", "a.b"), r#"input["a.b"]"#);
    assert_eq!(field_path("input", "a\"b"), r#"input["a\"b"]"#);
    assert_eq!(field_path("input", "x y"), r#"input["x y"]"#);
    assert_eq!(field_path("input", ""), r#"input[""]"#);
    assert_eq!(field_path("input", "1a"), r#"input["1a"]"#);
    assert_eq!(field_path("input", "é"), "input[\"é\"]");
    assert_eq!(
        index_path("input.relationships", 3),
        "input.relationships[3]"
    );
    assert_eq!(index_path("", 0), "[0]");
    assert_eq!(
        field_path(&index_path("input.relationships", 0), "between"),
        "input.relationships[0].between"
    );
}
