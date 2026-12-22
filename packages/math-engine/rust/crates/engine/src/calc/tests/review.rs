//! Regression tests of the findings of the security review of 2026-12-18,
//! each through `handle` with the real engine, most on the reviewer's own
//! requests as saved (`review-security/req/*.json`, `fuzz/prob_*.json`); the
//! large ones (5 MB worksheets, 256 correlated quantities) are measured by
//! the time table of the report, not here.

use crate::calc::{BUILD, Engine};
use crate::protocol::handle;

fn respond(text: &str) -> String {
    handle(text.as_bytes(), &Engine::new(), &BUILD)
}

/// The text of the first string member `name` after the member `within`.
fn member<'a>(response: &'a str, within: &str, name: &str) -> Option<&'a str> {
    let start = response.find(&format!(r#""{within}":"#))?;
    let rest = response.get(start..)?;
    let key = format!(r#""{name}":""#);
    let at = rest.find(&key)?;
    let value = rest.get(at + key.len()..)?;
    value.get(..value.find('"')?)
}

fn unavailable(response: &str, which: &str, reason: &str) -> bool {
    response.contains(&format!(
        r#"{{"code":"DIAG_{which}_UNAVAILABLE","severity":"{}","params":{{"reason":"{reason}"}}}}"#,
        if which == "MONTE_CARLO" {
            "warning"
        } else {
            "info"
        }
    ))
}

/// C1: the Student t inverse of a run takes the tail probability itself. At
/// alpha = 1e-15 and nu = 1 the quantile is 636 619 772 367 581.3; the old
/// `1 - alpha/2` gave 5.734e14 (10 % low).
#[test]
fn a_run_reads_the_student_t_inverse_of_a_small_tail_correctly() {
    let response = respond(
        r#"{"op":"model.evaluate","options":{"formulaLimits":{"maxExponentMagnitude":15},"secondOrder":false,"monteCarlo":{"kind":"fixed","trials":10000,"seed":3}},"input":{"formula":"x*student_t_inverse_2t(1e-15,1)","quantities":{"x":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}"#,
    );
    let mean: f64 = member(&response, "monteCarlo", "mean")
        .and_then(|text| text.parse().ok())
        .unwrap_or_else(|| panic!("{response}"));
    let exact = 636_619_772_367_581.3_f64;
    assert!(((mean - exact) / exact).abs() < 0.005, "{mean} {response}");
    // nu = 2 and 5 at the same tail (the old inverse was 5 % and 2 % off).
    for (nu, exact) in [
        (2.0_f64, 31_622_776.601_683_77_f64),
        (5.0, 1_801.608_763_214_35),
    ] {
        let response = respond(&format!(
            r#"{{"op":"model.evaluate","options":{{"formulaLimits":{{"maxExponentMagnitude":15}},"secondOrder":false,"monteCarlo":{{"kind":"fixed","trials":10000,"seed":3}}}},"input":{{"formula":"x*student_t_inverse_2t(1e-15,{nu})","quantities":{{"x":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":"0.1"}}}}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#
        ));
        let mean: f64 = member(&response, "monteCarlo", "mean")
            .and_then(|text| text.parse().ok())
            .unwrap_or_else(|| panic!("{response}"));
        assert!(
            ((mean - exact) / exact).abs() < 0.005,
            "nu={nu}: {mean} {response}"
        );
    }
}

/// C2: binary64 is checked against the exact result before a run is
/// believed. The reviewer's requests: a literal that underflows (the run
/// reported a distribution of zeros), a standard deviation whose square is
/// subnormal, a sum binary64 cannot resolve (x + 6.4e14 with u = 1).
#[test]
fn a_run_binary64_cannot_hold_is_not_reported() {
    for (text, reason) in [
        (
            r#"{"op": "model.evaluate", "input": {"formula": "x*1e-400", "quantities": {"x": {"estimate": "1", "uncertainty": {"kind": "standard", "standardUncertainty": "0.1"}}}, "coverageProbability": "0.95","degreesOfFreedomRule":"fractional"}, "options": {"formulaLimits": {"maxExponentMagnitude": 4931}, "monteCarlo": {"kind": "fixed", "trials": 1000}}}"#,
            "precision",
        ),
        (
            r#"{"op": "model.evaluate", "input": {"formula": "x*1e-300", "quantities": {"x": {"estimate": "1", "uncertainty": {"kind": "standard", "standardUncertainty": "0.1"}}}, "coverageProbability": "0.95","degreesOfFreedomRule":"fractional"}, "options": {"formulaLimits": {"maxExponentMagnitude": 4931}, "monteCarlo": {"kind": "fixed", "trials": 1000}}}"#,
            "precision",
        ),
        (
            r#"{"op": "model.evaluate", "input": {"formula": "x+student_t_inverse_2t(1e-15,1)", "quantities": {"x": {"estimate": "0", "uncertainty": {"kind": "standard", "standardUncertainty": "1"}}}, "coverageProbability": "0.95","degreesOfFreedomRule":"fractional"}, "options": {"monteCarlo": {"kind": "fixed", "trials": 1000}, "formulaLimits": {"maxExponentMagnitude": 4931}}}"#,
            "precision",
        ),
    ] {
        let response = respond(text);
        assert!(response.starts_with(r#"{"ok":true"#), "{response}");
        assert!(!response.contains(r#""monteCarlo":"#), "{response}");
        assert!(unavailable(&response, "MONTE_CARLO", reason), "{response}");
    }
}

/// M4: a literal beyond binary64 is never `ERR_RESULT_RANGE`: the GUM result
/// stands, the run is unavailable (`overflow`).
#[test]
fn a_literal_beyond_binary64_leaves_the_gum_result() {
    let response = respond(
        r#"{"op": "model.evaluate", "input": {"formula": "x+0*1e400", "quantities": {"x": {"estimate": "1", "uncertainty": {"kind": "standard", "standardUncertainty": "0.1"}}}, "coverageProbability": "0.95","degreesOfFreedomRule":"fractional"}, "options": {"formulaLimits": {"maxExponentMagnitude": 4931}, "secondOrder": false, "monteCarlo": {"kind": "fixed", "trials": 1000}}}"#,
    );
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
    assert!(
        unavailable(&response, "MONTE_CARLO", "overflow"),
        "{response}"
    );
}

/// C2: a model undefined in every trial is a diagnostic, not an error
/// (`ERR_MONTE_CARLO_UNDEFINED` is removed): the GUM result is returned.
#[test]
fn a_model_undefined_in_every_trial_returns_the_gum_result() {
    let response = respond(
        r#"{"op":"model.evaluate","options":{"secondOrder":false,"monteCarlo":{"kind":"fixed","trials":1000,"seed":1}},"input":{"formula":"if_zero(a - 1, 1, sqrt(-1))","quantities":{"a":{"estimate":1,"sensitivity":0,"uncertainty":{"kind":"standard","standardUncertainty":1}}},"coverageProbability":0.95,"degreesOfFreedomRule":"fractional"}}"#,
    );
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
    assert!(
        unavailable(&response, "MONTE_CARLO", "undefined"),
        "{response}"
    );
}

/// H2: the reduction of huge arguments is counted as it is spent: the
/// reviewer's fixed run of `sin(a*1e22)` terms at its own trial cap took
/// 4.1 s; it is now refused before a trial could pass the limit, with the
/// trials it had (contract 1.4 prices the last trial at its worst, so the
/// most trials this model may have is 321 533).
#[test]
fn a_fixed_run_that_spends_the_work_limit_is_refused() {
    let response = respond(
        r#"{"op": "model.evaluate", "input": {"formula": "((((((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+(sin(a*1e22)+(sin(a*1e22)+sin(a*1e22))))+((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+(sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))))+(((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+(sin(a*1e22)+(sin(a*1e22)+sin(a*1e22))))+((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+((sin(a*1e22)+sin(a*1e22))+(sin(a*1e22)+sin(a*1e22))))))+((((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+(sin(a*1e22)+(sin(a*1e22)+sin(a*1e22))))+((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+(sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))))+(((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+(sin(a*1e22)+(sin(a*1e22)+sin(a*1e22))))+((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+((sin(a*1e22)+sin(a*1e22))+(sin(a*1e22)+sin(a*1e22)))))))+(((((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+(sin(a*1e22)+(sin(a*1e22)+sin(a*1e22))))+((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+(sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))))+(((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+(sin(a*1e22)+(sin(a*1e22)+sin(a*1e22))))+((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+((sin(a*1e22)+sin(a*1e22))+(sin(a*1e22)+sin(a*1e22))))))+((((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+(sin(a*1e22)+(sin(a*1e22)+sin(a*1e22))))+((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+(sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))))+(((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+(sin(a*1e22)+(sin(a*1e22)+sin(a*1e22))))+((sin(a*1e22)+(sin(a*1e22)+sin(a*1e22)))+((sin(a*1e22)+sin(a*1e22))+(sin(a*1e22)+sin(a*1e22))))))))", "quantities": {"a": {"estimate": "0", "uncertainty": {"kind": "standard", "standardUncertainty": "0.01"}}}, "coverageProbability": "0.95","degreesOfFreedomRule":"fractional"}, "options": {"formulaLimits": {"maxExpressionLength": 20000, "maxAstDepth": 512, "maxAstNodes": 10000, "maxIdentifierLength": 256, "maxNumberLiteralLength": 512, "maxSignificantDigits": 512, "maxExponentMagnitude": 4931}, "secondOrder": false, "monteCarlo": {"kind": "fixed", "trials": 321533}}}"#,
    );
    assert!(
        response.starts_with(
            r#"{"ok":false,"error":{"code":"ERR_WORK_EXCEEDED","path":"options.monteCarlo","params":{"trials":"#
        ),
        "{response}"
    );
}

/// H3: a literal beyond binary64 with the second-order assessment on (the
/// default) was `ERR_INTERNAL`; and the five requests of the reviewer's
/// fuzzer that reached it.
#[test]
fn a_literal_beyond_binary64_makes_the_assessment_unavailable() {
    let response = respond(
        r#"{"op": "model.evaluate", "input": {"formula": "x+0*1e400", "quantities": {"x": {"estimate": "1", "uncertainty": {"kind": "standard", "standardUncertainty": "0.1"}}}, "coverageProbability": "0.95","degreesOfFreedomRule":"fractional"}, "options": {"formulaLimits": {"maxExponentMagnitude": 4931}}}"#,
    );
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
    assert!(
        unavailable(&response, "SECOND_ORDER", "overflow"),
        "{response}"
    );
    for text in [
        r#"{"op":"model.evaluate","input":{"formula":"round(x0*x0-1e4800)","quantities":{"x0":{"uncertainty":{"observations":["0.4079664822453165","-0.1087581364074666","0.29102155012339787",-320215.2953075726,"0.6049644677621263","-1.3029016597144472","980836.945510804","-792997.6396928933","0.015604265250998412",-253783.3772051268],"kind":"typeA"},"sensitivity":"959950.4685504979"},"x1":{"estimate":"363283.50352177257","uncertainty":{"limits":{"lower":"212405.56706598098","upper":"466563.05546976347"},"kind":"uShaped"},"sensitivity":612595.5075009561}},"coverageProbability":0.2810126781817296,"degreesOfFreedomRule":"fractional"},"options":{"formulaLimits":{"maxExponentMagnitude":4931,"maxAstNodes":10000,"maxIdentifierLength":256,"maxSignificantDigits":512,"maxExpressionLength":20000}}}"#,
        r#"{"op":"model.evaluate","input":{"formula":"min(x0,x0,1e4800,89998633,47404,1E+5)","quantities":{"x0":{"estimate":-670394.0419488881,"uncertainty":{"kind":"standard","standardUncertainty":"3"},"degreesOfFreedom":"2","unit":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx","metadata":{},"sensitivity":"0e99999999999999999999"}},"coverageProbability":0.04592394850705528,"degreesOfFreedomRule":"fractional"},"options":{"secondOrder":true,"formulaLimits":{"maxExpressionLength":20000,"maxAstDepth":512,"maxIdentifierLength":256,"maxNumberLiteralLength":512,"maxSignificantDigits":512,"maxExponentMagnitude":4931}}}"#,
        r#"{"op":"model.evaluate","input":{"formula":"min(12345678901234567890123456789012345,1e4800,x0)","quantities":{"x0":{"estimate":"201388.7866162688","uncertainty":{"kind":"triangular","halfWidth":"2.002540135865134"},"degreesOfFreedom":"Infinity","sensitivity":1.0}},"coverageProbability":0.5437568493258735,"degreesOfFreedomRule":"fractional"},"options":{"formulaLimits":{"maxAstDepth":512,"maxAstNodes":10000,"maxIdentifierLength":256,"maxNumberLiteralLength":512,"maxSignificantDigits":512,"maxExponentMagnitude":4931}}}"#,
        r#"{"op":"model.evaluate","input":{"formula":"tan(if_zero(x0,((round(x0^2))/((if_zero(x0-x0,1e16,0.0000001))^(0)))*(tan(if_zero(max(94932362521622166.775e+17,x0,x0)-max(94932362521622166.775e+17,x0,x0),min(exp(x0)),log10(x0)))),(floor(if_zero(x0,x0-x0,sqrt(9.99e4931))))*(2488568324)))","quantities":{"x0":{"estimate":169489.87109073997,"uncertainty":{"kind":"triangular","halfWidth":0.021340799260644028},"sensitivity":"-879816.4726964377"}},"coverageProbability":0.09075346218930402,"degreesOfFreedomRule":"fractional"},"options":{"formulaLimits":{"maxExpressionLength":20000,"maxAstNodes":10000,"maxIdentifierLength":256,"maxNumberLiteralLength":512,"maxSignificantDigits":512,"maxExponentMagnitude":4931}}}"#,
        r#"{"op":"model.evaluate","input":{"formula":"ceil(if_zero(9.99e4931,-x2,x1))-floor((log10(student_t_inverse_2t(0.05,1.9)))*(cos(x0)))","quantities":{"x0":{"estimate":"-0","uncertainty":{"divisor":8.770663241780138,"kind":"custom","limits":{"lower":"-185268.72509116668","upper":399553.03089858964}},"sensitivity":"423385.13617806486"},"x1":{"estimate":740431.7483081731,"uncertainty":{"kind":"normal","expandedUncertainty":"1.0116591714997059","coverageFactor":"1.7628643403292221"},"sensitivity":54927.00019018422},"x2":{"estimate":"2e-4932","uncertainty":{"halfWidth":"5.3331781038334185","kind":"triangular"},"degreesOfFreedom":"10","sensitivity":197961.29309106315}},"coverageProbability":0.95,"degreesOfFreedomRule":"fractional"},"options":{"secondOrder":true,"formulaLimits":{"maxAstNodes":10000,"maxIdentifierLength":256,"maxNumberLiteralLength":512,"maxExponentMagnitude":4931,"maxAstDepth":512}}}"#,
    ] {
        let response = respond(text);
        assert!(!response.contains("ERR_INTERNAL"), "{response}");
    }
}

/// M3: the coverage member missing comes before a relationship's unknown
/// symbol (PROTOCOL 2.2, rule 3).
#[test]
fn a_missing_alternative_comes_before_a_cross_reference() {
    let response = respond(
        r#"{"op":"model.evaluate","input":{"formula":"a","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}},"relationships":[{"kind":"correlation","between":["a","zz"],"value":0}]}}"#,
    );
    assert!(
        response.starts_with(r#"{"ok":false,"error":{"code":"ERR_MISSING_ONE_OF","path":"input""#),
        "{response}"
    );
}

/// L1: a Type A source with its default degrees of freedom spelled out is
/// the same input as one without them.
#[test]
fn the_default_degrees_of_freedom_of_type_a_are_one_input() {
    let absent = respond(
        r#"{"op": "model.evaluate", "input": {"formula": "x", "quantities": {"x": {"uncertainty": {"kind": "typeA", "observations": ["1", "2", "4"]}}}, "coverageProbability": "0.95","degreesOfFreedomRule":"fractional"}}"#,
    );
    let spelled = respond(
        r#"{"op": "model.evaluate", "input": {"formula": "x", "quantities": {"x": {"uncertainty": {"kind": "typeA", "observations": ["1", "2", "4"]}, "degreesOfFreedom": "2"}}, "coverageProbability": "0.95","degreesOfFreedomRule":"fractional"}}"#,
    );
    for name in ["inputFingerprint", "resultFingerprint"] {
        let of = |response: &str| {
            let key = format!(r#""{name}":""#);
            let at = response.find(&key).map(|at| at + key.len()).unwrap_or(0);
            response.get(at..at + 64).map(str::to_owned)
        };
        assert_eq!(of(&absent), of(&spelled), "{name}");
    }
}

/// L3: the errors of a Type A series are at its `observations` field.
#[test]
fn the_errors_of_a_series_are_at_its_field() {
    let response = respond(
        r#"{"op":"uncertainty.typeA","input":{"observations":["9.99e4931","-9.99e4931","1e-4932"]}}"#,
    );
    assert!(
        response.starts_with(
            r#"{"ok":false,"error":{"code":"ERR_RESULT_RANGE","path":"input.observations""#
        ),
        "{response}"
    );
    let many: Vec<String> = (0..2000)
        .map(|index| format!(r#""{index}.5e-4400""#))
        .collect();
    let text = format!(
        r#"{{"op":"model.evaluate","input":{{"formula":"q","quantities":{{"q":{{"uncertainty":{{"kind":"typeA","observations":[{}]}}}}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#,
        many.join(",")
    );
    let response = handle(text.as_bytes(), &Engine::with_work_limit(2_000_000), &BUILD);
    assert!(
        response.starts_with(
            r#"{"ok":false,"error":{"code":"ERR_WORK_EXCEEDED","path":"input.quantities.q.uncertainty.observations""#
        ),
        "{response}"
    );
}

/// L8: a u_c that is not zero but whose binary64 square underflows is not
/// reported as a zero u_c.
#[test]
fn a_tiny_uncertainty_is_not_called_zero() {
    let response = respond(
        r#"{"op":"model.evaluate","options":{"formulaLimits":{"maxExponentMagnitude":400}},"input":{"formula":"x*1e-300","quantities":{"x":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}"#,
    );
    assert!(
        !response.contains("DIAG_SECOND_ORDER_RATIO_UNDEFINED"),
        "{response}"
    );
    assert!(
        unavailable(&response, "SECOND_ORDER", "precision"),
        "{response}"
    );
}

/// H1: reading a literal is charged, and a worksheet stops reading its
/// steps once the budget is spent: the steps after are not read (their text
/// enters the fingerprint), so a worksheet of long formulas costs what its
/// budget allows.
#[test]
fn literals_are_charged_and_a_spent_worksheet_reads_no_more() {
    let long = vec!["1e-4931"; 2000].join("+");
    let (_, spent) = Engine::new().evaluate_with_work(&crate::protocol::decode_request(
        format!(
            r#"{{"op":"formula.check","options":{{"formulaLimits":{{"maxExponentMagnitude":4931,"maxAstNodes":10000,"maxExpressionLength":20000}}}},"input":{{"formula":"{long}"}}}}"#
        )
        .as_bytes(),
    )
    .unwrap());
    assert!(spent > 2000 * 100, "{spent}");
    let steps: Vec<String> = (0..64)
        .map(|index| format!(r#"{{"name":"s{index}","formula":"{long}"}}"#))
        .collect();
    let text = format!(
        r#"{{"op":"formula.evaluateSteps","options":{{"formulaLimits":{{"maxExponentMagnitude":4931,"maxAstNodes":10000,"maxExpressionLength":20000}}}},"input":{{"values":{{}},"steps":[{}]}}}}"#,
        steps.join(",")
    );
    let response = handle(text.as_bytes(), &Engine::with_work_limit(5_000_000), &BUILD);
    assert!(
        response.starts_with(r#"{"ok":true"#),
        "{}",
        &response[..200]
    );
    let exceeded = response.matches("ERR_WORK_EXCEEDED").count();
    assert!(exceeded > 50, "{exceeded}");
}

/// A2: `formula.check` without the tree.
#[test]
fn a_check_may_leave_the_tree_out() {
    let with = respond(r#"{"op":"formula.check","input":{"formula":"a+b"}}"#);
    let without =
        respond(r#"{"op":"formula.check","options":{"tree":false},"input":{"formula":"a+b"}}"#);
    assert!(with.contains(r#""tree":"#), "{with}");
    assert!(!without.contains(r#""tree":"#), "{without}");
    assert!(without.contains(r#""normalForm":"a+b""#), "{without}");
    let fingerprint = |response: &str| {
        response
            .find("inputFingerprint")
            .map(|at| response[at..at + 90].to_owned())
    };
    assert_eq!(fingerprint(&with), fingerprint(&without));
}

/// A3: every unknown name at once, in UTF-16 order.
#[test]
fn every_unknown_name_is_listed() {
    let model = respond(
        r#"{"op":"model.evaluate","input":{"formula":"zeta + B + a + b","quantities":{"b":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}},"coverageFactor":2}}"#,
    );
    assert!(
        model.contains(r#""params":{"identifier":"B","identifiers":["B","a","zeta"]}"#),
        "{model}"
    );
    let steps = respond(
        r#"{"op":"formula.evaluateSteps","input":{"values":{"v":1},"steps":[{"name":"s","formula":"v + w + later"},{"name":"later","formula":"1"}]}}"#,
    );
    assert!(
        steps.contains(r#""params":{"identifier":"later","identifiers":["later","w"]}"#),
        "{steps}"
    );
}

/// Found while fixing M4: the exact comparison of a binary64 value with the
/// exact one is itself an exact operation, and a subnormal double (a
/// denominator of 2^1074) beside a value whose denominator is near 2^16384
/// (`(1/3)^9600`) passes the size limit of exact values. The second-order
/// check answered `ERR_RESULT_RANGE` for it before this round, and a run
/// would have too; binary64 failing to hold the model is `precision`.
#[test]
fn an_exact_comparison_too_large_for_the_engine_is_precision() {
    let model = |options: &str| {
        format!(
            r#"{{"op":"model.evaluate","options":{{"formulaLimits":{{"maxExponentMagnitude":200}}{options}}},"input":{{"formula":"z*1e-100+(1/3)^9600","quantities":{{"z":{{"estimate":"1e-210","uncertainty":{{"kind":"standard","standardUncertainty":1}}}}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#
        )
    };
    let response = respond(&model(""));
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
    assert!(
        unavailable(&response, "SECOND_ORDER", "precision"),
        "{response}"
    );
    let response = respond(&model(
        r#","secondOrder":false,"monteCarlo":{"kind":"fixed","trials":1000,"seed":1}"#,
    ));
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
    assert!(
        unavailable(&response, "MONTE_CARLO", "precision"),
        "{response}"
    );
}
