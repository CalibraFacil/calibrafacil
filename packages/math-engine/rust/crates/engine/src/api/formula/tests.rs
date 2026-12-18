//! `reference_cases.jsonl` holds 448 calls of the four ops of this area, each
//! line a case of the conformance corpus (`id`, `op`, `args`, `expect`), written
//! by running the reference's own dispatcher (`conformance/dispatch.ts`, under
//! tsx, Node 26.13.1) on a fixed list of probes (a scratch generator, kept out
//! of the repo) aimed at what random generation rarely reaches, in both numeric
//! modes: `if_zero` leaving a division by zero in the branch it does not take;
//! `0^0`, `0^-1`, non-integer powers of a negative base; every exponent limit
//! (0, 3, 12) one below, at and one above, through a literal, a signed literal
//! and an expression; `rejectUnusedInputs` from the engine and from the call,
//! each overriding the other; input records with dangerous keys, accessors (an
//! enumerable one and a hidden one), reserved, invalid and too-long
//! identifiers, every kind of value; results that do not terminate (1/3) and
//! that terminate beyond 120 fractional places (2^-121, an input of 1e-121);
//! `student_t_inverse_2t` with ν truncated, out-of-range alphas, and as a
//! constant factor; the checks of the compile options and of the formula
//! options in their order; the derivative of each function, of `x^n` for the
//! literal exponents 0, 1, 2, −1 (a signed literal), 1.1, 0.5, 1e999,
//! 00002, -0, 0x10, 130 ones, and for an exponent that is not a literal; the
//! numerical derivative's step rules and its fallback to the central
//! difference.
//!
//! Every expected value is the reference's; none is written by hand. The
//! power cases use exponents whose results are exact in binary64, so that
//! they do not depend on the host's `pow` (see the report on number-mode
//! powers).

use crate::api::call;
use crate::conformance::{Summary, run_cases};

const CASES: &str = include_str!("reference_cases.jsonl");

fn on_a_big_stack<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> T {
    std::thread::Builder::new()
        .stack_size(crate::api::DEEPEST_REQUEST_STACK)
        .spawn(work)
        .unwrap()
        .join()
        .unwrap()
}

#[test]
fn every_reference_case() {
    let summary = on_a_big_stack(|| {
        let mut summary = Summary::default();
        run_cases("reference_cases.jsonl", CASES, &mut summary);
        summary
    });
    assert_eq!(summary.failed_total, 0, "\n{}", summary.report());
    assert!(summary.unmodelled.is_empty(), "\n{}", summary.report());
    let row = |op: &str| {
        summary
            .per_op
            .iter()
            .find(|row| row.op == op)
            .map(|row| (row.passed, row.pending))
            .unwrap()
    };
    assert_eq!(row("engine.evaluateFormula"), (331, 0));
    assert_eq!(row("engine.compileFormula"), (41, 0));
    assert_eq!(row("internal.symbolicDerivative"), (60, 0));
    assert_eq!(row("internal.numericalDerivative"), (16, 0));
}

/// The reference throws a plain `Error` ("Missing finite estimate for x"),
/// not an engine error, when the variable has no finite estimate: unmodelled.
#[test]
fn a_missing_or_non_finite_estimate_is_unmodelled() {
    let x = r#"{"kind":"Variable","name":"x"}"#;
    let options = r#"{"maxExponentMagnitude":12,"decimalPrecision":16}"#;
    for estimates in [
        r#"{}"#,
        r#"{"y":1}"#,
        r#"{"x":{"$js":"NaN"}}"#,
        r#"{"x":{"$js":"Infinity"}}"#,
        r#"{"x":"1"}"#,
        r#"{"x":null}"#,
    ] {
        let response = call(&format!(
            r#"{{"op":"internal.numericalDerivative","args":[{x},"x",{estimates},{options}]}}"#
        ));
        assert!(
            response.starts_with(r#"{"unmodelled":"the reference throws a plain Error"#),
            "{estimates}: {response}"
        );
    }
    let accessor = call(&format!(
        r#"{{"op":"internal.numericalDerivative","args":[{x},"x",{{"x":1,"y":{{"$js":"accessor"}}}},{options}]}}"#
    ));
    assert!(accessor.starts_with(r#"{"unmodelled":"#), "{accessor}");
    let other_not_a_number = call(&format!(
        r#"{{"op":"internal.numericalDerivative","args":[{{"kind":"BinaryExpression","operator":"+","left":{x},"right":{{"kind":"Variable","name":"y"}}}},"x",{{"x":1,"y":"2"}},{options}]}}"#
    ));
    assert!(
        other_not_a_number.starts_with(r#"{"unmodelled":"#),
        "{other_not_a_number}"
    );
}

/// What the internal ops are called with is the harness's to get right: a
/// tree that is not one, a variable that is not a string, estimates or
/// options that are not objects of numbers are protocol errors.
#[test]
fn malformed_internal_arguments_are_protocol_errors() {
    for request in [
        r#"{"op":"internal.symbolicDerivative","args":[{"kind":"Nope"},"x"]}"#,
        r#"{"op":"internal.symbolicDerivative","args":[{"kind":"Variable","name":"x"},1]}"#,
        r#"{"op":"internal.symbolicDerivative","args":[{"kind":"CallExpression","functionName":"nope","args":[]},"x"]}"#,
        r#"{"op":"internal.numericalDerivative","args":[{"kind":"Variable","name":"x"},"x",[1],{"maxExponentMagnitude":12}]}"#,
        r#"{"op":"internal.numericalDerivative","args":[{"kind":"Variable","name":"x"},"x",{"x":1},{"maxExponentMagnitude":"12"}]}"#,
        r#"{"op":"internal.numericalDerivative","args":[{"kind":"Variable","name":"x"},"x",{"x":1},{"maxExponentMagnitude":12,"relativeStep":"1e-6"}]}"#,
    ] {
        let response = call(request);
        assert!(
            response.starts_with(r#"{"protocolError":"#),
            "{request}: {response}"
        );
    }
}

/// A call short of the arguments its function reads exists only in a tree
/// that was never validated; the reference passes `undefined` on.
#[test]
fn a_call_short_of_arguments_is_unmodelled() {
    let response = call(
        r#"{"op":"internal.numericalDerivative","args":[{"kind":"CallExpression","functionName":"if_zero","args":[{"kind":"Variable","name":"x"}]},"x",{"x":1},{"maxExponentMagnitude":12,"decimalPrecision":16}]}"#,
    );
    assert!(
        response.starts_with(r#"{"unmodelled":"a call with fewer"#),
        "{response}"
    );
}
