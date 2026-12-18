//! `formula.evaluateSteps`: its shape, the errors of its request with their
//! paths and their rank, its fingerprints, and the check that its outcomes
//! belong to its request.

use crate::v1::protocol::{
    Calculator, ErrorCode, Evaluated, FormulaEvaluateStepsResult, Outcome, Params, ProtocolError,
    Request, ResultBody, StepOutcome, handle, input_fingerprint, result_canonical_json,
    result_fingerprint, seal, steps_input_canonical_json, steps_input_fingerprint,
};

use super::support::{BUILD, J, Mock, STEPS, accepted, check_response, error_of, refusal};
use crate::v1::tree::Limit;

fn worksheet(input: &str) -> String {
    format!(r#"{{"op":"formula.evaluateSteps","input":{{{input}}}}}"#)
}

fn expect(input: &str, code: &str, path: &str) {
    assert_eq!(
        refusal(&worksheet(input)),
        (code.to_owned(), path.to_owned()),
        "{input}"
    );
}

fn steps_of(request: &Request) -> &crate::v1::protocol::FormulaEvaluateStepsRequest {
    match request {
        Request::FormulaEvaluateSteps(worksheet) => worksheet,
        other => panic!("not a worksheet: {other:?}"),
    }
}

fn steps_json(count: usize) -> String {
    (0..count)
        .map(|index| format!(r#"{{"name":"s{index}","formula":"v0 + {index}"}}"#))
        .collect::<Vec<_>>()
        .join(",")
}

fn values_json(count: usize) -> String {
    (0..count)
        .map(|index| format!(r#""v{index}":{index}"#))
        .collect::<Vec<_>>()
        .join(",")
}

#[test]
fn a_worksheet_is_read_into_typed_data() {
    let request = accepted(STEPS);
    let worksheet = steps_of(&request);
    assert_eq!(worksheet.limits.get(Limit::AstNodes), 64);
    assert_eq!(worksheet.limits.get(Limit::AstDepth), 256);
    let names: Vec<&str> = worksheet
        .steps
        .iter()
        .map(|step| step.name.as_str())
        .collect();
    assert_eq!(names, ["w", "half", "bad", "after"]);
    assert_eq!(worksheet.steps[1].formula, "w / 2");
    assert_eq!(worksheet.values["m"].to_canonical_text(), "2.5");
    assert_eq!(worksheet.values["g"].to_canonical_text(), "9.81");

    let steps_first = accepted(&worksheet_with(
        r#""steps":[{"formula":"1","name":"a"}],"values":{}"#,
    ));
    let worksheet = steps_of(&steps_first);
    assert!(worksheet.values.is_empty());
    assert_eq!(worksheet.steps.len(), 1);
    assert_eq!(worksheet.limits.get(Limit::AstNodes), 512);
    let escaped = accepted(&worksheet_with(
        r#""values":{},"steps":[{"name":"a","formula":"1\u0020+\t2"}]"#,
    ));
    assert_eq!(steps_of(&escaped).steps[0].formula, "1 +\t2");
}

fn worksheet_with(input: &str) -> String {
    worksheet(input)
}

#[test]
fn the_worksheet_takes_formula_limits_and_no_other_option() {
    assert!(
        crate::v1::protocol::decode_request(
            br#"{"op":"formula.evaluateSteps","options":{"formulaLimits":{"maxExpressionLength":20000}},"input":{"values":{},"steps":[{"name":"a","formula":"1"}]}}"#
        )
        .is_ok()
    );
    assert_eq!(
        refusal(
            r#"{"op":"formula.evaluateSteps","options":{"secondOrder":true},"input":{"values":{},"steps":[{"name":"a","formula":"1"}]}}"#
        ),
        (
            "ERR_UNKNOWN_FIELD".to_owned(),
            "options.secondOrder".to_owned()
        )
    );
    assert_eq!(
        refusal(
            r#"{"op":"formula.evaluateSteps","options":{"formulaLimits":{"maxAstNodes":10001}},"input":{"values":{},"steps":[{"name":"a","formula":"1"}]}}"#
        ),
        (
            "ERR_OUT_OF_RANGE".to_owned(),
            "options.formulaLimits.maxAstNodes".to_owned()
        )
    );
    assert_eq!(
        refusal(r#"{"op":"formula.evaluateSteps"}"#),
        ("ERR_MISSING_FIELD".to_owned(), "input".to_owned())
    );
}

#[test]
fn the_shapes_of_a_worksheet() {
    expect("", "ERR_MISSING_FIELD", "input.values");
    expect(r#""values":{}"#, "ERR_MISSING_FIELD", "input.steps");
    expect(
        r#""steps":[{"name":"a","formula":"1"}]"#,
        "ERR_MISSING_FIELD",
        "input.values",
    );
    expect(
        r#""values":{},"steps":[]"#,
        "ERR_TOO_FEW_ITEMS",
        "input.steps",
    );
    expect(
        r#""values":[],"steps":[]"#,
        "ERR_WRONG_TYPE",
        "input.values",
    );
    expect(r#""values":{},"steps":{}"#, "ERR_WRONG_TYPE", "input.steps");
    expect(
        r#""values":{},"steps":["a = 1"]"#,
        "ERR_WRONG_TYPE",
        "input.steps[0]",
    );
    expect(
        r#""values":{},"steps":[{"name":"a"}]"#,
        "ERR_MISSING_FIELD",
        "input.steps[0].formula",
    );
    expect(
        r#""values":{},"steps":[{"formula":"1"}]"#,
        "ERR_MISSING_FIELD",
        "input.steps[0].name",
    );
    expect(
        r#""values":{},"steps":[{}]"#,
        "ERR_MISSING_FIELD",
        "input.steps[0].name",
    );
    expect(
        r#""values":{},"steps":[{"name":"a","formula":"1","unit":"V"}]"#,
        "ERR_UNKNOWN_FIELD",
        "input.steps[0].unit",
    );
    expect(
        r#""values":{},"steps":[{"name":"a","formula":1}]"#,
        "ERR_WRONG_TYPE",
        "input.steps[0].formula",
    );
    expect(
        r#""values":{},"steps":[{"name":"1a","formula":"1"}]"#,
        "ERR_INVALID_IDENTIFIER",
        "input.steps[0].name",
    );
    expect(
        r#""values":{},"steps":[{"name":"","formula":"1"}]"#,
        "ERR_INVALID_IDENTIFIER",
        "input.steps[0].name",
    );
    expect(
        r#""values":{"x":"1,5"},"steps":[{"name":"a","formula":"x"}]"#,
        "ERR_INVALID_NUMBER",
        "input.values.x",
    );
    expect(
        r#""values":{"x y":1},"steps":[{"name":"a","formula":"1"}]"#,
        "ERR_INVALID_IDENTIFIER",
        r#"input.values["x y"]"#,
    );
    expect(
        r#""values":{},"steps":[{"name":"a","formula":"1"}],"formula":"1""#,
        "ERR_UNKNOWN_FIELD",
        "input.formula",
    );
    expect(
        r#""values":{},"steps":[{"name":"a","formula":"1","name":"b"}]"#,
        "ERR_DUPLICATE_KEY",
        "input.steps[0].name",
    );
}

#[test]
fn the_limits_of_a_worksheet() {
    assert!(
        crate::v1::protocol::decode_request(
            worksheet(&format!(
                r#""values":{{{}}},"steps":[{}]"#,
                values_json(16_384),
                steps_json(4096)
            ))
            .as_bytes()
        )
        .is_ok()
    );
    expect(
        &format!(
            r#""values":{{{}}},"steps":[{}]"#,
            values_json(16_385),
            steps_json(1)
        ),
        "ERR_COLLECTION_TOO_LARGE",
        "input.values.v16384",
    );
    expect(
        &format!(
            r#""values":{{{}}},"steps":[{}]"#,
            values_json(1),
            steps_json(4097)
        ),
        "ERR_COLLECTION_TOO_LARGE",
        "input.steps[4096]",
    );
    let at_limit = "1".repeat(20_000);
    let over = "1".repeat(20_001);
    assert!(
        crate::v1::protocol::decode_request(
            worksheet(&format!(
                r#""values":{{}},"steps":[{{"name":"a","formula":"{at_limit}"}}]"#
            ))
            .as_bytes()
        )
        .is_ok()
    );
    expect(
        &format!(r#""values":{{}},"steps":[{{"name":"a","formula":"{over}"}}]"#),
        "ERR_STRING_TOO_LONG",
        "input.steps[0].formula",
    );
    let long_name = "n".repeat(257);
    expect(
        &format!(r#""values":{{}},"steps":[{{"name":"{long_name}","formula":"1"}}]"#),
        "ERR_INVALID_IDENTIFIER",
        "input.steps[0].name",
    );
    // Formulas at their cap fill the request before the steps reach theirs:
    // 800 of 20 000 bytes are 16 MB, within the 16 MiB of a request.
    let long_steps: Vec<String> = (0..800)
        .map(|index| format!(r#"{{"name":"s{index}","formula":"{at_limit}"}}"#))
        .collect();
    let text = worksheet(&format!(
        r#""values":{{}},"steps":[{}]"#,
        long_steps.join(",")
    ));
    assert!(text.len() > 16_000_000 && text.len() < 16_777_216);
    assert_eq!(steps_of(&accepted(&text)).steps.len(), 800);
}

#[test]
fn a_name_is_given_once_among_the_values_and_the_steps() {
    expect(
        r#""values":{},"steps":[{"name":"a","formula":"1"},{"name":"a","formula":"2"}]"#,
        "ERR_DUPLICATE_ITEM",
        "input.steps[1].name",
    );
    expect(
        r#""values":{},"steps":[{"name":"a","formula":"1"},{"name":"b","formula":"2"},{"formula":"3","name":"a"}]"#,
        "ERR_DUPLICATE_ITEM",
        "input.steps[2].name",
    );
    expect(
        r#""values":{"m":1,"g":2},"steps":[{"name":"w","formula":"m"},{"name":"g","formula":"2"}]"#,
        "ERR_DUPLICATE_ITEM",
        "input.steps[1].name",
    );
    expect(
        r#""steps":[{"name":"w","formula":"m"},{"name":"g","formula":"2"}],"values":{"m":1,"g":2}"#,
        "ERR_DUPLICATE_ITEM",
        "input.values.g",
    );
    expect(
        r#""steps":[{"name":"w","formula":"m"}],"values":{"m":1,"w":"x"}"#,
        "ERR_DUPLICATE_ITEM",
        "input.values.w",
    );
    let error = crate::v1::protocol::decode_request(
        worksheet(r#""values":{"m":1},"steps":[{"name":"m","formula":"1"}]"#).as_bytes(),
    )
    .unwrap_err();
    assert_eq!(error.params.get_text("item"), Some("m"));
}

#[test]
fn the_errors_of_a_worksheet_rank_in_document_order() {
    expect(
        r#""values":{},"steps":[{"name":"a","formula":"1"},{"formula":3,"name":"a"}]"#,
        "ERR_WRONG_TYPE",
        "input.steps[1].formula",
    );
    expect(
        r#""values":{},"steps":[{"name":"a","formula":"1"},{"name":"a","formula":3}]"#,
        "ERR_DUPLICATE_ITEM",
        "input.steps[1].name",
    );
    expect(
        r#""values":{},"steps":[{"name":"a","formula":"1"},{"name":"a"}]"#,
        "ERR_DUPLICATE_ITEM",
        "input.steps[1].name",
    );
    expect(
        r#""values":{},"steps":[{"name":"a"},{"name":"a","formula":"1"}]"#,
        "ERR_MISSING_FIELD",
        "input.steps[0].formula",
    );
    expect(
        r#""values":{"m":"?"},"steps":[{"name":"m","formula":"1"}]"#,
        "ERR_INVALID_NUMBER",
        "input.values.m",
    );
    expect(
        r#""steps":[{"name":"m","formula":"1"}],"values":{"1m":1,"m":1}"#,
        "ERR_INVALID_IDENTIFIER",
        "input.values[\"1m\"]",
    );
    expect(
        r#""steps":[{"name":"m","formula":"1"}],"values":{"m":"?"}"#,
        "ERR_DUPLICATE_ITEM",
        "input.values.m",
    );
    expect(
        r#""steps":[],"values":{"m":"?"}"#,
        "ERR_TOO_FEW_ITEMS",
        "input.steps",
    );
    expect(
        r#""values":{"m":1},"steps":[{"name":"m","formula":"1"},"#,
        "ERR_DUPLICATE_ITEM",
        "input.steps[0].name",
    );
    let truncated = r#"{"op":"formula.evaluateSteps","input":{"values":{},"steps":[{"name":"a","formula":"1"},{"name":"a""#;
    assert_eq!(
        refusal(truncated),
        (
            "ERR_DUPLICATE_ITEM".to_owned(),
            "input.steps[1].name".to_owned()
        ),
        "found at the token, before the end of the text is read"
    );
    let op_last = r#"{"input":{"values":{},"steps":[{"name":"a","formula":"1"},{"name":"a","formula":"1"}]},"op":"formula.evaluateSteps"}"#;
    assert_eq!(
        refusal(op_last),
        (
            "ERR_DUPLICATE_ITEM".to_owned(),
            "input.steps[1].name".to_owned()
        )
    );
}

const PINNED: &str = r#"{"op":"formula.evaluateSteps","input":{"values":{"m":"2.50","g":9.81},"steps":[
  {"name":"w","formula":"m * g"},{"name":"half","formula":"w / 2"},
  {"name":"bad","formula":"w +"},{"name":"after","formula":"bad * 2"}]}}"#;

fn pinned_forms() -> [Option<&'static str>; 4] {
    [Some("m*g"), Some("w/2"), None, Some("bad*2")]
}

fn pinned_evaluated() -> Evaluated {
    let path = |index: usize| format!("input.steps[{index}].formula");
    Evaluated {
        normal_form: None,
        diagnostics: vec![],
        body: ResultBody::FormulaEvaluateSteps(FormulaEvaluateStepsResult {
            steps: vec![
                StepOutcome {
                    name: "w".into(),
                    normal_form: Some("m*g".into()),
                    outcome: Ok("24.525".into()),
                },
                StepOutcome {
                    name: "half".into(),
                    normal_form: Some("w/2".into()),
                    outcome: Ok("12.2625".into()),
                },
                StepOutcome {
                    name: "bad".into(),
                    normal_form: None,
                    outcome: Err(ProtocolError::new(
                        ErrorCode::FormulaSyntax,
                        path(2),
                        Params::new().text("position", "3").text("found", ""),
                    )),
                },
                StepOutcome {
                    name: "after".into(),
                    normal_form: Some("bad*2".into()),
                    outcome: Err(ProtocolError::new(
                        ErrorCode::DependencyFailed,
                        path(3),
                        Params::new().text("step", "bad"),
                    )),
                },
            ],
        }),
    }
}

#[test]
fn the_pinned_worksheet_of_the_document() {
    let request = accepted(PINNED);
    let text = steps_input_canonical_json(steps_of(&request), &pinned_forms()).unwrap();
    assert_eq!(
        text,
        r#"{"contract":"1.0","input":{"steps":[{"formula":"m*g","name":"w"},{"formula":"w/2","name":"half"},{"name":"bad","text":"w +"},{"formula":"bad*2","name":"after"}],"values":{"g":"9.81","m":"2.5"}},"op":"formula.evaluateSteps"}"#
    );
    let input = steps_input_fingerprint(steps_of(&request), &pinned_forms()).unwrap();
    assert_eq!(
        input, "0771f9228bc30284a0db5495787c8567a923a6d2b4edef0911e3a8796928905c",
        "computed independently with Python's hashlib"
    );
    let evaluated = pinned_evaluated();
    let sealed = seal(&request, &evaluated).unwrap();
    assert_eq!(sealed.input, input);
    assert_eq!(
        result_canonical_json(&input, &evaluated).unwrap(),
        r#"{"diagnostics":[],"inputFingerprint":"0771f9228bc30284a0db5495787c8567a923a6d2b4edef0911e3a8796928905c","result":{"steps":[{"name":"w","value":"24.525"},{"name":"half","value":"12.2625"},{"error":{"code":"ERR_FORMULA_SYNTAX","params":{"found":"","position":"3"}},"name":"bad"},{"error":{"code":"ERR_DEPENDENCY_FAILED","params":{"step":"bad"}},"name":"after"}]}}"#
    );
    assert_eq!(
        sealed.result,
        "9afb4a70ab98cb0c19015d586108acfdd8e712f0994193cff19bba477dcb0e45"
    );
}

fn input_of(text: &str, forms: &[Option<&str>]) -> String {
    steps_input_fingerprint(steps_of(&accepted(text)), forms).unwrap()
}

#[test]
fn what_enters_the_input_fingerprint_of_a_worksheet() {
    let forms = pinned_forms();
    let reference = input_of(PINNED, &forms);
    for spelled in [
        PINNED.replace(r#""m":"2.50""#, r#""m":2.5"#),
        PINNED.replace(r#""g":9.81"#, r#""g":"981e-2""#),
        PINNED.replace(r#""m":"2.50","g":9.81"#, r#""g":9.81,"m":"2.50""#),
        PINNED.replace(
            r#"{"name":"w","formula":"m * g"}"#,
            r#"{"formula":"m * g","name":"w"}"#,
        ),
        PINNED.replace("\n  ", ""),
        PINNED.replace(r#""formula":"w +""#, r#""formula":"w\u0020+""#),
        format!(
            r#"{{"op":"formula.evaluateSteps","options":{{"formulaLimits":{{"maxAstNodes":9}}}},{}"#,
            PINNED.trim_start_matches(r#"{"op":"formula.evaluateSteps","#)
        ),
    ] {
        assert_eq!(input_of(&spelled, &forms), reference, "{spelled}");
    }
    let mut seen = vec![reference.clone()];
    let mut different = |fingerprint: String, why: &str| {
        assert!(!seen.contains(&fingerprint), "{why}");
        seen.push(fingerprint);
    };
    different(
        input_of(&PINNED.replace(r#""m":"2.50""#, r#""m":"2.51""#), &forms),
        "a value",
    );
    different(
        input_of(
            &PINNED.replace(r#""name":"half""#, r#""name":"halved""#),
            &forms,
        ),
        "a name",
    );
    different(
        input_of(
            &PINNED.replace(r#""formula":"w +""#, r#""formula":"w  +""#),
            &forms,
        ),
        "the text of a step that is not read is as written",
    );
    different(
        input_of(
            PINNED,
            &[Some("m*g"), Some("w/2"), Some("w"), Some("bad*2")],
        ),
        "a normal form against a text",
    );
    different(
        input_of(PINNED, &[Some("m*g"), Some("w/2"), None, None]),
        "a text against a normal form",
    );
    different(
        input_of(PINNED, &[Some("g*m"), Some("w/2"), None, Some("bad*2")]),
        "the normal form",
    );
    different(
        input_of(
            &PINNED.replace(
                r#"{"name":"w","formula":"m * g"},{"name":"half","formula":"w / 2"}"#,
                r#"{"name":"half","formula":"w / 2"},{"name":"w","formula":"m * g"}"#,
            ),
            &[Some("w/2"), Some("m*g"), None, Some("bad*2")],
        ),
        "the order of the steps",
    );
    different(
        input_of(
            &PINNED.replace(
                r#""m":"2.50","g":9.81"#,
                r#""m":"2.50","g":9.81,"unused":1"#,
            ),
            &forms,
        ),
        "a value no step uses",
    );
    let request = accepted(PINNED);
    assert!(steps_input_fingerprint(steps_of(&request), &forms[..3]).is_err());
    assert!(input_fingerprint(&request, Some("m*g")).is_err());
    assert!(input_fingerprint(&request, None).is_err());
}

#[test]
fn what_enters_the_result_fingerprint_of_a_worksheet() {
    let request = accepted(PINNED);
    let evaluated = pinned_evaluated();
    let sealed = seal(&request, &evaluated).unwrap();
    let mut path = evaluated.clone();
    if let Err(error) = &mut step(&mut path, 2).outcome {
        error.path = "input.steps[2]".into();
    }
    assert_eq!(
        seal(&request, &path).unwrap(),
        sealed,
        "the path is not in it"
    );

    let mut value = evaluated.clone();
    step(&mut value, 0).outcome = Ok("24.5250000000000000000000000000001".into());
    let mut code = evaluated.clone();
    if let Err(error) = &mut step(&mut code, 2).outcome {
        error.code = ErrorCode::FormulaLimit;
    }
    let mut params = evaluated.clone();
    if let Err(error) = &mut step(&mut params, 2).outcome {
        error.params = Params::new().text("position", "2").text("found", "+");
    }
    let mut seen = vec![sealed.result.clone()];
    for other in [value, code, params] {
        let fingerprint = result_fingerprint(&sealed.input, &other).unwrap();
        assert!(!seen.contains(&fingerprint));
        seen.push(fingerprint);
    }
    let text = result_canonical_json(&sealed.input, &evaluated).unwrap();
    assert!(!text.contains("message") && !text.contains("path") && !text.contains("input.steps"));
}

fn step(evaluated: &mut Evaluated, index: usize) -> &mut StepOutcome {
    match &mut evaluated.body {
        ResultBody::FormulaEvaluateSteps(result) => &mut result.steps[index],
        _ => panic!("not a worksheet"),
    }
}

fn sealed_error(evaluated: &Evaluated) -> ProtocolError {
    seal(&accepted(PINNED), evaluated).unwrap_err()
}

fn edited(edit: impl FnOnce(&mut Vec<StepOutcome>)) -> Evaluated {
    let mut evaluated = pinned_evaluated();
    if let ResultBody::FormulaEvaluateSteps(result) = &mut evaluated.body {
        edit(&mut result.steps);
    }
    evaluated
}

#[test]
fn outcomes_that_do_not_belong_to_the_worksheet_are_refused() {
    let site = |evaluated: &Evaluated| {
        let error = sealed_error(evaluated);
        assert_eq!(error.code, ErrorCode::Internal);
        error.params.get_text("site").unwrap_or_default().to_owned()
    };
    assert_eq!(
        site(&edited(|steps| {
            steps.pop();
        })),
        "seal.steps"
    );
    assert_eq!(
        site(&edited(|steps| steps[1].name = "other".into())),
        "seal.stepName"
    );
    assert_eq!(
        site(&edited(|steps| steps[0].normal_form = None)),
        "seal.stepValue"
    );
    assert_eq!(
        site(&edited(|steps| {
            steps[2].outcome = Err(ProtocolError::new(
                ErrorCode::UnknownField,
                "input.steps[2].formula",
                Params::new().text("field", "x"),
            ));
        })),
        "seal.stepError"
    );
    assert_eq!(
        site(&edited(|steps| {
            steps[2].outcome = Err(ProtocolError::new(
                ErrorCode::DivisionByZero,
                "input.steps[1].formula",
                Params::new(),
            ));
        })),
        "seal.stepError"
    );
    assert_eq!(
        site(&edited(|steps| {
            steps[2].outcome = Err(ProtocolError::new(
                ErrorCode::DivisionByZero,
                "input.steps[22].formula",
                Params::new(),
            ));
        })),
        "seal.stepError"
    );
    assert_eq!(
        site(&edited(|steps| {
            steps[1].outcome = Err(ProtocolError::new(
                ErrorCode::WorkExceeded,
                "input.steps[1].formula",
                Params::new(),
            ));
        })),
        "seal.stepWork",
        "after the budget is spent the syntax error of step 2 cannot be"
    );
    assert_eq!(
        site(&edited(|steps| {
            steps[2].outcome = Err(ProtocolError::new(
                ErrorCode::WorkExceeded,
                "input.steps[2].formula",
                Params::new(),
            ));
        })),
        "seal.stepWork"
    );
    assert_eq!(
        site(&edited(|steps| {
            steps[3].outcome = Err(ProtocolError::new(
                ErrorCode::DependencyFailed,
                "input.steps[3].formula",
                Params::new().text("step", "half"),
            ));
        })),
        "seal.stepDependency"
    );
    let spent = edited(|steps| {
        for (index, step) in steps.iter_mut().enumerate().skip(2) {
            step.outcome = Err(ProtocolError::new(
                ErrorCode::WorkExceeded,
                format!("input.steps[{index}].formula"),
                Params::new(),
            ));
        }
    });
    assert!(seal(&accepted(PINNED), &spent).is_ok());
    let internal = edited(|steps| {
        steps[1].outcome = Err(ProtocolError::new(
            ErrorCode::Internal,
            "",
            Params::new().text("site", "calculator.step"),
        ));
    });
    let error = sealed_error(&internal);
    assert_eq!(error.params.get_text("site"), Some("calculator.step"));
}

struct Fixed(Evaluated);

impl Calculator for Fixed {
    fn evaluate(&self, _request: &Request) -> Outcome<Evaluated> {
        Ok(self.0.clone())
    }
}

#[test]
fn the_worksheet_response() {
    let response = handle(PINNED.as_bytes(), &Fixed(pinned_evaluated()), &BUILD);
    let parsed = check_response(&response);
    let result = parsed.get("result").unwrap();
    let J::Arr(steps) = result.get("steps").unwrap() else {
        panic!("{response}")
    };
    assert_eq!(steps.len(), 4);
    assert_eq!(steps[0].get("name").and_then(J::str), Some("w"));
    assert_eq!(steps[0].get("value").and_then(J::str), Some("24.525"));
    assert!(steps[0].get("error").is_none());
    let error = steps[2].get("error").unwrap();
    assert_eq!(
        error.get("code").and_then(J::str),
        Some("ERR_FORMULA_SYNTAX")
    );
    assert_eq!(
        error.get("path").and_then(J::str),
        Some("input.steps[2].formula")
    );
    assert_eq!(
        error
            .get("params")
            .and_then(|p| p.get("found"))
            .and_then(J::str),
        Some("")
    );
    assert_eq!(
        error.get("message").and_then(J::str),
        Some("The formula ends at position 3 where it needs more.")
    );
    let dependency = steps[3].get("error").unwrap();
    assert_eq!(
        dependency.get("message").and_then(J::str),
        Some("The step uses \"bad\", an earlier step that failed.")
    );
    assert_eq!(
        result.get("inputFingerprint").and_then(J::str),
        Some("0771f9228bc30284a0db5495787c8567a923a6d2b4edef0911e3a8796928905c")
    );
    assert!(result.get("value").is_none() && result.get("normalForm").is_none());

    let mock = check_response(&handle(STEPS.as_bytes(), &Mock, &BUILD));
    assert_eq!(mock.get("ok"), Some(&J::Bool(true)));
    let broken = handle(
        PINNED.as_bytes(),
        &Fixed(edited(|steps| steps[0].name = "x".into())),
        &BUILD,
    );
    assert_eq!(error_of(&broken).0, "ERR_INTERNAL");
}
