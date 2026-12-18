//! `reference_cases.jsonl` holds 2 403 calls of the four ops of this area, each
//! line a case of the conformance corpus (`id`, `op`, `args`, `expect`), written
//! by running the reference's own dispatcher (`conformance/dispatch.ts`, under
//! tsx, Node 26.13.1) on a fixed list of probes (a scratch generator, kept out
//! of the repo): the precedence table, every error each function can raise,
//! each limit one below, at and one above, nesting through every recursive
//! path, malformed trees, the options of `validateAst`, and every field of
//! `normalizeEngineOptions` at its bounds and past them. A probe on which the
//! reference throws something that is not a `CalculationEngineError` (a
//! `TypeError`) is not here; `parser/validate/tests.rs` pins those as
//! unmodelled. Nor is one whose expected result holds half of a surrogate pair,
//! which no JSON can carry (DIVERGENCES.md; the tokenizer's tests have them).

use super::dispatch as dispatch_area;
use crate::api::{Call, OpError, call};
use crate::conformance::{Summary, run_cases};
use crate::value::{JsValue, tjson};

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
    let row = |op: &str| {
        summary
            .per_op
            .iter()
            .find(|row| row.op == op)
            .map(|row| (row.passed, row.pending, row.unmodelled))
            .unwrap()
    };
    assert_eq!(row("internal.tokenizeFormula"), (417, 0, 0));
    assert_eq!(row("internal.parseFormula"), (558, 0, 0));
    assert_eq!(row("internal.validateAst"), (1047, 0, 12));
    assert_eq!(row("normalizeEngineOptions"), (369, 0, 0));
}

#[test]
fn the_cases_the_engine_declines_are_exactly_the_ones_documented() {
    let summary = on_a_big_stack(|| {
        let mut summary = Summary::default();
        run_cases("reference_cases.jsonl", CASES, &mut summary);
        summary
    });
    let documented = [
        "a variable name that is not a string but reads as an identifier (NaN, true, an array of one name…) joins the variables as the value it is",
        "an object of tag String converted to a string runs its toString, which may be the caller's",
        "a function converted to a string prints its source",
        "the reference's node is half of a surrogate pair, a string no wire carries",
        "building a set from an accessor element runs the caller's getter",
    ];
    assert_eq!(summary.unmodelled.len(), 12);
    for (place, reason) in &summary.unmodelled {
        assert!(documented.contains(&reason.as_str()), "{place}: {reason}");
    }
}

#[test]
#[cfg(not(feature = "wave-formula"))]
fn the_ops_of_the_next_wave_are_still_pending() {
    assert_eq!(
        call(r#"{"op":"engine.compileFormula","engine":{},"args":["a + 1"]}"#),
        r#"{"pending":true,"op":"engine.compileFormula"}"#
    );
}

#[test]
fn an_argument_the_op_cannot_take_is_a_protocol_error() {
    for request in [
        r#"{"op":"internal.tokenizeFormula","args":[5,{}]}"#,
        r#"{"op":"internal.tokenizeFormula","args":[]}"#,
        r#"{"op":"internal.parseFormula","args":[null]}"#,
        r#"{"op":"internal.tokenizeFormula","args":["x",5]}"#,
        r#"{"op":"internal.tokenizeFormula","args":["x",null]}"#,
        r#"{"op":"internal.tokenizeFormula","args":["x",[]]}"#,
        r#"{"op":"internal.parseFormula","args":["x",{"maxAstDepth":5}]}"#,
        r#"{"op":"internal.parseFormula","args":["x",{"maxExpressionLength":"2000","maxAstDepth":5,"maxAstNodes":5,"maxIdentifierLength":5,"maxNumberLiteralLength":5,"maxExponentMagnitude":5}]}"#,
        r#"{"op":"internal.parseFormula","args":["x",{"maxExpressionLength":2000,"maxAstDepth":5,"maxAstNodes":5,"maxIdentifierLength":5,"maxNumberLiteralLength":5,"maxExponentMagnitude":5,"maxSignificantDigits":"5"}]}"#,
    ] {
        assert!(
            call(request).starts_with(r#"{"protocolError":"#),
            "{request}: {}",
            call(request)
        );
    }
}

#[test]
fn limits_are_optional_and_the_defaults_when_absent() {
    assert_eq!(
        call(r#"{"op":"internal.tokenizeFormula","args":["x"]}"#),
        call(r#"{"op":"internal.tokenizeFormula","args":["x",{"$js":"undefined"}]}"#)
    );
    assert_eq!(
        call(r#"{"op":"internal.tokenizeFormula","args":["x"]}"#),
        r#"{"ok":true,"value":[{"type":"identifier","value":"x","position":0},{"type":"eof","value":"","position":1}]}"#
    );
    assert_eq!(
        call(r#"{"op":"internal.validateAst","args":[{"kind":"Variable","name":"x"}]}"#),
        r#"{"ok":true,"value":{"nodeCount":1,"depth":1,"variables":["x"]}}"#
    );
    assert_eq!(
        call(
            r#"{"op":"internal.parseFormula","args":["x",{"maxExpressionLength":2000,"maxAstDepth":5,"maxAstNodes":5,"maxIdentifierLength":5,"maxNumberLiteralLength":5,"maxExponentMagnitude":5,"maxSignificantDigits":null}]}"#
        ),
        r#"{"ok":true,"value":{"kind":"Variable","name":"x"}}"#
    );
}

#[test]
fn a_character_outside_the_basic_multilingual_plane_is_reported_whole_through_the_wire() {
    assert_eq!(
        call(r#"{"op":"internal.tokenizeFormula","args":["x\ud83d\ude00"]}"#),
        r#"{"ok":false,"error":{"code":"ERR_INVALID_TOKEN","message":"Formula contains an unsupported token.","details":{"token":"😀","position":1}}}"#
    );
    assert_eq!(
        call(r#"{"op":"internal.parseFormula","args":["(\ud83d\ude00)"]}"#),
        r#"{"ok":false,"error":{"code":"ERR_INVALID_TOKEN","message":"Formula contains an unsupported token.","details":{"token":"😀","position":1}}}"#
    );
}

#[test]
fn a_tree_the_wire_cannot_carry_is_unmodelled_not_an_error_or_a_crash() {
    on_a_big_stack(|| {
        let chain = format!("x{}", "+x".repeat(1500));
        let request = format!(
            r#"{{"op":"internal.parseFormula","args":["{chain}",{{"maxExpressionLength":100000,"maxAstDepth":256,"maxAstNodes":512,"maxIdentifierLength":96,"maxNumberLiteralLength":128,"maxExponentMagnitude":12}}]}}"#
        );
        assert!(call(&request).starts_with(r#"{"unmodelled":"#));
        let chain = format!("x{}", "+x".repeat(999));
        let request = format!(
            r#"{{"op":"internal.parseFormula","args":["{chain}",{{"maxExpressionLength":100000,"maxAstDepth":256,"maxAstNodes":512,"maxIdentifierLength":96,"maxNumberLiteralLength":128,"maxExponentMagnitude":12}}]}}"#
        );
        assert!(call(&request).starts_with(r#"{"ok":true,"value":"#));
        let hostile = format!("x{}", "+x".repeat(49_999));
        let request = format!(
            r#"{{"op":"internal.parseFormula","args":["{hostile}",{{"maxExpressionLength":100000,"maxAstDepth":256,"maxAstNodes":512,"maxIdentifierLength":96,"maxNumberLiteralLength":128,"maxExponentMagnitude":12}}]}}"#
        );
        assert!(call(&request).starts_with(r#"{"unmodelled":"#));
    });
}

fn dispatch(op: &str, args: &[JsValue]) -> Option<Result<JsValue, OpError>> {
    dispatch_area(&Call {
        op,
        args,
        engine: None,
    })
}

#[test]
fn only_its_own_ops_are_answered() {
    for op in [
        "normalizeEngineOptions",
        "internal.tokenizeFormula",
        "internal.parseFormula",
        "internal.validateAst",
    ] {
        assert!(dispatch(op, &[]).is_some(), "{op}");
    }
    for op in [
        "engine.compileFormula",
        "internal.symbolicDerivative",
        "stableHash",
        "mean",
        "internal.nope",
    ] {
        assert!(dispatch(op, &[]).is_none(), "{op}");
    }
}

#[test]
fn the_options_a_tree_is_validated_with_are_read_as_dispatch_ts_reads_them() {
    let run = |options: &str| {
        let value = tjson::decode_text(options).unwrap();
        match dispatch(
            "internal.validateAst",
            &[
                tjson::decode_text(r#"{"kind":"Variable","name":"a"}"#).unwrap(),
                JsValue::Undefined,
                value,
            ],
        ) {
            Some(Ok(_)) => "ok",
            Some(Err(OpError::Engine(_))) => "error",
            Some(Err(OpError::Unmodelled(_))) => "unmodelled",
            _ => "other",
        }
    };
    assert_eq!(run(r#"{"allowedVariables":["a"]}"#), "ok");
    assert_eq!(run(r#"{"allowedVariables":["b"]}"#), "error");
    assert_eq!(run(r#"{"allowedVariables":[]}"#), "error");
    assert_eq!(
        run(r#"{"allowedVariables":["b",5,null,{"$js":"hole"},"a"]}"#),
        "ok"
    );
    assert_eq!(run("{}"), "ok");
    assert_eq!(run(r#"{"allowedVariables":{"$js":"undefined"}}"#), "ok");
    assert_eq!(run(r#"{"other":1}"#), "ok");
    assert_eq!(run("[]"), "ok");
    assert_eq!(run(r#"["a"]"#), "ok");
    assert_eq!(run("5"), "ok");
    assert_eq!(run(r#""a""#), "ok");
    assert_eq!(run(r#"{"$js":"undefined"}"#), "ok");
    assert_eq!(run("null"), "unmodelled");
    assert_eq!(run(r#"{"allowedVariables":null}"#), "unmodelled");
    assert_eq!(run(r#"{"allowedVariables":"a"}"#), "unmodelled");
    assert_eq!(run(r#"{"allowedVariables":{}}"#), "unmodelled");
    assert_eq!(
        run(r#"{"allowedVariables":{"$js":"accessor"}}"#),
        "unmodelled"
    );
    assert_eq!(
        run(r#"{"allowedVariables":[{"$js":"accessor"},"a"]}"#),
        "unmodelled"
    );
}
