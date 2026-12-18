//! `PROTOCOL.md` and the code say the same thing: every code, limit and
//! operation of one is a row of the other.

use crate::v1::protocol::limits::BOUNDARY_LIMITS;
use crate::v1::protocol::{
    DiagnosticCode, ErrorCode, FormulaLimits, Layer, Operation, Severity, UncertaintyKind,
};

const DOC: &str = include_str!("../../../../../../PROTOCOL.md");

fn has_row(prefix: &str) -> bool {
    DOC.lines().any(|line| line.starts_with(prefix))
}

fn tokens(prefix: &str) -> Vec<String> {
    let mut found = Vec::new();
    let mut rest = DOC;
    while let Some(at) = rest.find(prefix) {
        let tail = rest.get(at..).unwrap_or_default();
        let length = tail
            .bytes()
            .take_while(|byte| byte.is_ascii_uppercase() || byte.is_ascii_digit() || *byte == b'_')
            .count();
        found.push(tail.get(..length).unwrap_or_default().to_owned());
        rest = tail.get(length.max(1)..).unwrap_or_default();
    }
    found
}

#[test]
fn every_error_code_is_a_row_of_the_table_with_its_layer() {
    for code in ErrorCode::ALL {
        let layer = match code.layer() {
            Layer::Request => "request",
            Layer::Calculation => "calculation",
        };
        assert!(
            has_row(&format!("| `{}` | {layer} |", code.as_str())),
            "{} is not a row of the table of error codes",
            code.as_str()
        );
    }
    assert_eq!(ErrorCode::ALL.len(), 49);
}

#[test]
fn every_diagnostic_code_is_a_row_with_its_severity() {
    for code in DiagnosticCode::ALL {
        let severity = match code.severity() {
            Severity::Info => "info",
            Severity::Warning => "warning",
        };
        assert!(
            has_row(&format!("| `{}` | {severity} |", code.as_str())),
            "{}",
            code.as_str()
        );
    }
    assert_eq!(DiagnosticCode::ALL.len(), 20);
}

#[test]
fn the_document_names_no_code_the_engine_does_not_have() {
    for token in tokens("ERR_") {
        if token == "ERR_" {
            continue;
        }
        assert!(ErrorCode::from_text(&token).is_some(), "{token}");
    }
    for token in tokens("DIAG_") {
        if token == "DIAG_" {
            continue;
        }
        assert!(DiagnosticCode::from_text(&token).is_some(), "{token}");
    }
}

#[test]
fn the_codes_are_unique_and_round_trip() {
    for (index, code) in ErrorCode::ALL.iter().enumerate() {
        assert!(code.as_str().starts_with("ERR_"));
        assert_eq!(ErrorCode::from_text(code.as_str()), Some(*code));
        for other in ErrorCode::ALL.iter().skip(index.saturating_add(1)) {
            assert_ne!(code.as_str(), other.as_str());
        }
    }
    for (index, code) in DiagnosticCode::ALL.iter().enumerate() {
        assert!(code.as_str().starts_with("DIAG_"));
        assert_eq!(DiagnosticCode::from_text(code.as_str()), Some(*code));
        for other in DiagnosticCode::ALL.iter().skip(index.saturating_add(1)) {
            assert_ne!(code.as_str(), other.as_str());
        }
    }
}

#[test]
fn every_boundary_limit_is_a_row_with_its_value() {
    for (name, value) in BOUNDARY_LIMITS {
        assert!(
            has_row(&format!("| `{name}` | {value} |")),
            "{name} {value}"
        );
    }
    use crate::v1::protocol::limits::{MC_MAX_SIGNIFICANT_DIGITS, MC_MAX_TRIALS, MC_MIN_TRIALS};
    let table = |name: &str| {
        BOUNDARY_LIMITS
            .iter()
            .find(|(candidate, _)| *candidate == name)
            .map(|(_, value)| u64::try_from(*value).unwrap_or(0))
    };
    assert_eq!(table("monteCarloMinTrials"), Some(MC_MIN_TRIALS));
    assert_eq!(table("monteCarloMaxTrials"), Some(MC_MAX_TRIALS));
    assert_eq!(
        table("monteCarloMaxSignificantDigits"),
        Some(MC_MAX_SIGNIFICANT_DIGITS)
    );
}

#[test]
fn every_formula_limit_is_a_row_with_its_default_ceiling_and_minimum() {
    let defaults = FormulaLimits::DEFAULT.entries();
    let ceilings = FormulaLimits::CEILING.entries();
    for (index, ((name, default), (_, ceiling))) in defaults.iter().zip(ceilings.iter()).enumerate()
    {
        let minimum = FormulaLimits::floor(index);
        assert!(
            has_row(&format!("| `{name}` | {default} | {ceiling} | {minimum} |")),
            "{name}"
        );
    }
}

#[test]
fn every_operation_and_every_kind_is_documented() {
    for operation in Operation::ALL {
        assert!(
            has_row(&format!("| `{}` |", operation.name())),
            "{}",
            operation.name()
        );
    }
    for kind in UncertaintyKind::ALL {
        assert!(
            has_row(&format!("| `{}` |", kind.name())),
            "{}",
            kind.name()
        );
    }
    assert!(
        has_row("| `correlation` or `covariance` |")
            || DOC.contains("`correlation` or `covariance`")
    );
}

#[test]
fn the_pinned_example_of_the_document_is_what_the_code_computes() {
    let request = crate::v1::protocol::decode_request(
        br#"{"op":"statistics.normalQuantile","input":{"cumulativeProbability":"0.975"}}"#,
    )
    .unwrap();
    let fingerprint = crate::v1::protocol::input_fingerprint(&request, None).unwrap();
    assert!(DOC.contains(&fingerprint), "{fingerprint}");
    let text = crate::v1::protocol::input_canonical_json(&request, None).unwrap();
    assert!(DOC.contains(&text), "{text}");
}

#[test]
fn the_pinned_worksheet_of_the_document_is_what_the_code_computes() {
    let request = crate::v1::protocol::decode_request(
        br#"{"op":"formula.evaluateSteps","input":{"values":{"m":"2.50","g":9.81},"steps":[{"name":"w","formula":"m * g"},{"name":"half","formula":"w / 2"},{"name":"bad","formula":"w +"},{"name":"after","formula":"bad * 2"}]}}"#,
    )
    .unwrap();
    let crate::v1::protocol::Request::FormulaEvaluateSteps(worksheet) = &request else {
        panic!("not a worksheet");
    };
    let forms = [Some("m*g"), Some("w/2"), None, Some("bad*2")];
    let text = crate::v1::protocol::steps_input_canonical_json(worksheet, &forms).unwrap();
    assert!(DOC.contains(&text), "{text}");
    let fingerprint = crate::v1::protocol::steps_input_fingerprint(worksheet, &forms).unwrap();
    assert!(DOC.contains(&fingerprint), "{fingerprint}");
    assert!(DOC.contains("9afb4a70ab98cb0c19015d586108acfdd8e712f0994193cff19bba477dcb0e45"));
}

#[test]
fn the_rows_that_say_what_spec_says() {
    for row in [
        "| `DIAG_SECOND_ORDER_SIGNIFICANT` | warning | 6 | the second-order terms raise u_c by more than 5 %",
        "| `DIAG_COVARIANCE_TERMS_INCLUDED` | info | 4.1 | relationships are declared and entered u_c | `count`: the number of relationships declared |",
        "| `DIAG_DEGREES_OF_FREEDOM_CORRELATED` | info | 4.3 | a relationship is declared and u_c is not zero",
        "| `ERR_WRONG_ARITY` | calculation | a call with the wrong number of arguments | `function`, `minimum`, `maximum`",
        "| `ERR_DEPENDENCY_FAILED` | calculation |",
        "| `ERR_DERIVATIVE_UNDEFINED` | calculation |",
        "| `formula.evaluateSteps` | `formulaLimits` |",
    ] {
        assert!(has_row(row), "{row}");
    }
    assert!(DOC.contains("`normalForm` (string, 8.1), `tree`"));
    assert!(DOC.contains("`value`, `combinedVariance`"));
}
