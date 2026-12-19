use crate::protocol::{
    Calculator, Diagnostic, DiagnosticCode, Evaluated, ModelResult, Params, ResultBody,
    TypeAResult, decode_request, input_canonical_json, input_fingerprint, result_canonical_json,
    result_fingerprint, seal, sha256_hex,
};

use super::support::{MODEL, Mock, accepted};

const NORMAL_FORM: &str = "((r * i) / (1 + (alpha * t)))";

fn input_of(text: &str) -> String {
    input_fingerprint(&accepted(text), Some(NORMAL_FORM)).unwrap()
}

fn base() -> String {
    MODEL.to_owned()
}

fn changed(from: &str, to: &str) -> String {
    let text = base();
    assert!(text.contains(from), "{from}");
    text.replacen(from, to, 1)
}

#[test]
fn sha256_known_answers() {
    assert_eq!(
        sha256_hex(""),
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
    assert_eq!(
        sha256_hex("abc"),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
}

#[test]
fn the_canonical_document_of_a_small_request() {
    let request =
        accepted(r#"{"op":"statistics.normalQuantile","input":{"cumulativeProbability":"0.975"}}"#);
    let text = input_canonical_json(&request, None).unwrap();
    assert_eq!(
        text,
        r#"{"contract":"1.1","input":{"cumulativeProbability":"0.975"},"op":"statistics.normalQuantile"}"#
    );
    assert_eq!(
        input_fingerprint(&request, None).unwrap(),
        sha256_hex(&text)
    );
    assert_eq!(
        sha256_hex(&text),
        "cce0e3622afa71085bf4129c497b5b08881fa5a8b24646c51c2d609636e8ae47",
        "computed independently with Python's hashlib"
    );
}

#[test]
fn the_canonical_document_of_a_model() {
    let request = accepted(
        r#"{"op":"model.evaluate","input":{"formula":"a*b","quantities":{
            "b":{"estimate":"2.50","unit":"V","uncertainty":{"kind":"rectangular","limits":{"lower":-1,"upper":"1.0"}},"degreesOfFreedom":10},
            "a":{"uncertainty":{"kind":"typeA","observations":["1.0",1.5e0,2]},"metadata":{"k":"v"}}},
          "relationships":[{"kind":"covariance","between":["b","a"],"value":"1e-3"}],"coverageFactor":2}}"#,
    );
    let text = input_canonical_json(&request, Some("(a * b)")).unwrap();
    assert_eq!(
        text,
        concat!(
            r#"{"contract":"1.1","formula":"(a * b)","input":{"coverageFactor":"2","quantities":{"a":{"degreesOfFreedom":"2","uncertainty":{"kind":"typeA","observations":["1","1.5","2"]}},"#,
            r#""b":{"degreesOfFreedom":"10","estimate":"2.5","uncertainty":{"halfWidth":"1","kind":"rectangular"}}},"#,
            r#""relationships":[{"between":["a","b"],"kind":"covariance","value":"0.001"}]},"#,
            r#""op":"model.evaluate","options":{"secondOrder":true}}"#
        )
    );
}

#[test]
fn spelling_does_not_change_the_input_fingerprint() {
    let reference = input_of(&base());
    for (from, to) in [
        (r#""estimate": "100.0""#, r#""estimate": 100"#),
        (r#""estimate": "100.0""#, r#""estimate": "1e2""#),
        (r#""estimate": "100.0""#, r#""estimate": 1.00E+2"#),
        (r#""estimate": "100.0""#, r#""estimate": "100.00000""#),
        (
            r#""coverageProbability": "0.9545","degreesOfFreedomRule":"fractional""#,
            r#""coverageProbability": 0.9545,"degreesOfFreedomRule":"fractional""#,
        ),
        (
            r#""coverageProbability": "0.9545","degreesOfFreedomRule":"fractional""#,
            r#""coverageProbability": "9.545e-1","degreesOfFreedomRule":"fractional""#,
        ),
        (r#""estimate": "0.00385""#, r#""estimate": 3.85e-3"#),
        (r#""estimate": 20"#, r#""estimate": "20.0""#),
        (r#""lower": "-0.1""#, r#""lower": -1e-1"#),
        (r#""value": "1e-9""#, r#""value": "0.000000001""#),
        (r#""coverageFactor": 2"#, r#""coverageFactor": "2.0""#),
    ] {
        assert_eq!(input_of(&changed(from, to)), reference, "{from} -> {to}");
    }
}

#[test]
fn layout_does_not_change_the_input_fingerprint() {
    let reference = input_of(&base());
    let compact: String = MODEL.split('\n').map(str::trim).collect();
    assert!(compact.len() < MODEL.len());
    assert_eq!(input_of(&compact), reference);
    let reordered = r#"{"input":{"coverageProbability":"0.9545","degreesOfFreedomRule":"fractional","relationships":[{"value":"1e-9","between":["t","alpha"],"kind":"covariance"},{"value":"0.25","between":["t","r"],"kind":"correlation"}],"quantities":{"t":{"uncertainty":{"divisor":"1.7","limits":{"upper":"0.1","lower":"-0.1"},"kind":"custom"},"estimate":20},"alpha":{"uncertainty":{"halfWidth":"0.00001","kind":"rectangular"},"sensitivity":"-2","estimate":"0.00385"},"i":{"uncertainty":{"observations":["1.01","1.02","1.00","1.03"],"kind":"typeA"}},"r":{"degreesOfFreedom":"50","uncertainty":{"coverageFactor":2,"expandedUncertainty":"0.02","kind":"normal"},"metadata":{"x":null,"ok":true,"n":"3","lab":"L1"},"notes":"n","calibrationDate":"2026-03-01","certificateId":"C-17","source":"cert 17","unit":"ohm","estimate":"100.0"}},"formula":"r * i / (1 + alpha * t)"},"options":{"monteCarlo":{"seed":"18446744073709551615","maxTrials":2000000,"significantDigits":2,"kind":"adaptive"},"secondOrder":true,"formulaLimits":{"maxAstDepth":128}},"op":"model.evaluate"}"#;
    assert_eq!(input_of(reordered), reference);
    let escaped = changed("\"formula\": \"r * i", "\"f\\u006frmula\": \"r * i");
    assert_eq!(input_of(&escaped), reference);
}

#[test]
fn what_is_not_a_number_does_not_change_the_input_fingerprint() {
    let reference = input_of(&base());
    for (from, to) in [
        ("\"unit\": \"ohm\"", "\"unit\": \"Ω\""),
        ("\"source\": \"cert 17\"", "\"source\": \"another\""),
        ("\"certificateId\": \"C-17\"", "\"certificateId\": \"C-18\""),
        (
            "\"calibrationDate\": \"2026-03-01\"",
            "\"calibrationDate\": \"2027-01-01\"",
        ),
        ("\"notes\": \"n\"", "\"notes\": \"other notes\""),
        ("\"lab\": \"L1\"", "\"lab\": \"L2\""),
        ("\"n\": \"3\"", "\"n\": \"4\""),
    ] {
        assert_eq!(input_of(&changed(from, to)), reference, "{from}");
    }
}

#[test]
fn explicit_defaults_are_the_defaults_and_formula_limits_are_no_part_of_a_fingerprint() {
    let plain = r#"{"op":"model.evaluate","input":{"formula":"a","coverageProbability":"0.95","degreesOfFreedomRule":"fractional","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}}}}"#;
    let spelled = r#"{"op":"model.evaluate","options":{"secondOrder":true,"formulaLimits":{"maxExpressionLength":2000,"maxAstDepth":256,"maxAstNodes":512,"maxIdentifierLength":96,"maxNumberLiteralLength":128,"maxSignificantDigits":128,"maxExponentMagnitude":12}},"input":{"formula":"a","coverageProbability":"0.95","degreesOfFreedomRule":"fractional","relationships":[],"quantities":{"a":{"estimate":1,"degreesOfFreedom":"Infinity","uncertainty":{"kind":"standard","standardUncertainty":1}}}}}"#;
    assert_eq!(input_of(plain), input_of(spelled));
    let lowered = r#"{"op":"model.evaluate","options":{"formulaLimits":{"maxAstNodes":8,"maxExponentMagnitude":0}},"input":{"formula":"a","coverageProbability":"0.95","degreesOfFreedomRule":"fractional","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}}}}"#;
    assert_eq!(input_of(plain), input_of(lowered));
    let text = input_canonical_json(&accepted(lowered), Some("a")).unwrap();
    assert!(!text.contains("limits") && !text.contains("max"), "{text}");
    let check = accepted(r#"{"op":"formula.check","input":{"formula":"a+b"}}"#);
    let limited = accepted(
        r#"{"op":"formula.check","options":{"formulaLimits":{"maxAstNodes":64}},"input":{"formula":"a+b"}}"#,
    );
    assert_eq!(
        input_fingerprint(&check, Some("(a + b)")).unwrap(),
        input_fingerprint(&limited, Some("(a + b)")).unwrap()
    );
}

#[test]
fn a_relationship_is_a_set_of_pairs() {
    let reference = input_of(&base());
    let swapped = changed(
        r#"{ "kind": "correlation", "between": ["r", "t"], "value": "0.25" },
      { "kind": "covariance", "between": ["alpha", "t"], "value": "1e-9" }"#,
        r#"{ "kind": "covariance", "between": ["t", "alpha"], "value": "1e-9" },
      { "kind": "correlation", "between": ["t", "r"], "value": "0.25" }"#,
    );
    assert_eq!(input_of(&swapped), reference);
}

#[test]
fn every_value_the_engine_reads_changes_the_input_fingerprint() {
    let reference = input_of(&base());
    let mut seen = vec![reference.clone()];
    for (from, to) in [
        (r#""estimate": "100.0""#, r#""estimate": "100.1""#),
        (r#""estimate": "100.0""#, r#""estimate": "-100.0""#),
        (
            r#""expandedUncertainty": "0.02""#,
            r#""expandedUncertainty": "0.021""#,
        ),
        (r#""coverageFactor": 2"#, r#""coverageFactor": 3"#),
        (r#""degreesOfFreedom": "50""#, r#""degreesOfFreedom": "51""#),
        (
            r#""observations": ["1.01", "1.02", "1.00", "1.03"]"#,
            r#""observations": ["1.01", "1.02", "1.00", "1.031"]"#,
        ),
        (
            r#""observations": ["1.01", "1.02", "1.00", "1.03"]"#,
            r#""observations": ["1.02", "1.01", "1.00", "1.03"]"#,
        ),
        (
            r#""observations": ["1.01", "1.02", "1.00", "1.03"]"#,
            r#""observations": ["1.01", "1.02", "1.00", "1.03", "1.03"]"#,
        ),
        (r#""sensitivity": "-2""#, r#""sensitivity": "-3""#),
        (
            r#""degreesOfFreedom": "50""#,
            r#""degreesOfFreedom": "Infinity""#,
        ),
        (r#""halfWidth": "0.00001""#, r#""halfWidth": "0.00002""#),
        (r#""kind": "rectangular""#, r#""kind": "triangular""#),
        (r#""upper": "0.1""#, r#""upper": "0.2""#),
        (r#""divisor": "1.7""#, r#""divisor": "1.8""#),
        (r#""value": "0.25""#, r#""value": "0.26""#),
        (r#""value": "1e-9""#, r#""value": "1e-8""#),
        (r#""kind": "correlation""#, r#""kind": "covariance""#),
        (r#""between": ["r", "t"]"#, r#""between": ["r", "i"]"#),
        (
            r#""coverageProbability": "0.9545","degreesOfFreedomRule":"fractional""#,
            r#""coverageProbability": "0.95","degreesOfFreedomRule":"fractional""#,
        ),
        (
            r#""coverageProbability": "0.9545","degreesOfFreedomRule":"fractional""#,
            r#""coverageFactor": "2""#,
        ),
        (r#""secondOrder": true"#, r#""secondOrder": false"#),
        (r#""significantDigits": 2"#, r#""significantDigits": 3"#),
        (r#""maxTrials": 2000000"#, r#""maxTrials": 2000001"#),
        (
            r#""seed": "18446744073709551615""#,
            r#""seed": "18446744073709551614""#,
        ),
        (r#""kind": "adaptive""#, r#""kind": "fixed""#),
    ] {
        let text = changed(from, to);
        if let Ok(request) = decode_request(text.as_bytes()) {
            let fingerprint = input_fingerprint(&request, Some(NORMAL_FORM)).unwrap();
            assert!(!seen.contains(&fingerprint), "{from} -> {to}");
            seen.push(fingerprint);
        }
    }
    assert!(seen.len() > 20);
    let request = accepted(&base());
    let other_formula = input_fingerprint(&request, Some("((r * i) / (alpha * t))")).unwrap();
    assert!(!seen.contains(&other_formula));
}

#[test]
fn the_operation_and_the_contract_are_in_the_fingerprint() {
    let a = accepted(
        r#"{"op":"statistics.studentTQuantile","input":{"cumulativeProbability":"0.975","degreesOfFreedom":10}}"#,
    );
    let b =
        accepted(r#"{"op":"statistics.studentTCdf","input":{"t":"0.975","degreesOfFreedom":10}}"#);
    assert_ne!(
        input_fingerprint(&a, None).unwrap(),
        input_fingerprint(&b, None).unwrap()
    );
    let text = input_canonical_json(&a, None).unwrap();
    assert!(text.contains(r#""contract":"1.1""#));
    assert!(text.contains(r#""op":"statistics.studentTQuantile""#));
}

#[test]
fn formula_operations_need_the_normal_form_and_info_has_no_fingerprint() {
    let check = accepted(r#"{"op":"formula.check","input":{"formula":"a+b"}}"#);
    assert!(input_fingerprint(&check, None).is_err());
    let first = input_fingerprint(&check, Some("(a + b)")).unwrap();
    assert_ne!(first, input_fingerprint(&check, Some("(b + a)")).unwrap());
    let limits = accepted(
        r#"{"op":"formula.check","options":{"formulaLimits":{"maxAstNodes":64}},"input":{"formula":"a+b"}}"#,
    );
    assert_eq!(first, input_fingerprint(&limits, Some("(a + b)")).unwrap());
    let variables =
        accepted(r#"{"op":"formula.check","input":{"formula":"a+b","variables":["b","a"]}}"#);
    let sorted =
        accepted(r#"{"op":"formula.check","input":{"formula":"a+b","variables":["a","b"]}}"#);
    assert_eq!(
        input_fingerprint(&variables, Some("(a + b)")).unwrap(),
        input_fingerprint(&sorted, Some("(a + b)")).unwrap()
    );
    assert_ne!(first, input_fingerprint(&sorted, Some("(a + b)")).unwrap());
    let info = accepted(r#"{"op":"info"}"#);
    assert!(input_fingerprint(&info, None).is_err());
}

fn evaluated_model() -> (crate::protocol::Request, Evaluated) {
    let request = accepted(MODEL);
    let mut evaluated = Mock.evaluate(&request).unwrap();
    evaluated.normal_form = Some(NORMAL_FORM.to_owned());
    (request, evaluated)
}

fn model_of(evaluated: &mut Evaluated) -> &mut ModelResult {
    match &mut evaluated.body {
        ResultBody::Model(model) => model,
        _ => panic!("not a model"),
    }
}

#[test]
fn the_result_fingerprint_covers_the_numbers_and_the_diagnostics_and_nothing_else() {
    let (request, evaluated) = evaluated_model();
    let sealed = seal(&request, &evaluated).unwrap();
    assert_eq!(sealed.input, input_of(&base()));
    assert_eq!(
        sealed.result,
        result_fingerprint(&sealed.input, &evaluated).unwrap()
    );

    let mut metadata = evaluated.clone();
    for entry in &mut model_of(&mut metadata).budget {
        entry.meta.unit = Some("changed".into());
        entry.meta.notes = Some("changed".into());
        entry.meta.metadata.clear();
    }
    assert_eq!(
        result_fingerprint(&sealed.input, &metadata).unwrap(),
        sealed.result
    );

    let mut message = evaluated.clone();
    message.normal_form = Some("anything".into());
    assert_eq!(
        result_fingerprint(&sealed.input, &message).unwrap(),
        sealed.result
    );

    type Edit = Box<dyn Fn(&mut ModelResult)>;
    let edits: Vec<Edit> = vec![
        Box::new(|m| m.value = "3.0000000000000000000000000000000001".into()),
        Box::new(|m| m.combined_standard_uncertainty = "0.21".into()),
        Box::new(|m| m.effective_degrees_of_freedom = "12".into()),
        Box::new(|m| m.coverage_factor = "2.1".into()),
        Box::new(|m| m.coverage_probability = None),
        Box::new(|m| m.expanded_uncertainty = "0.41".into()),
        Box::new(|m| m.budget[0].share = Some("0.51".into())),
        Box::new(|m| m.budget[1].degrees_of_freedom = "3".into()),
        Box::new(|m| m.budget[2].contribution = "0.011".into()),
        Box::new(|m| {
            m.budget.pop();
        }),
    ];
    let mut seen = vec![sealed.result.clone()];
    for edit in edits {
        let mut other = evaluated.clone();
        edit(model_of(&mut other));
        let fingerprint = result_fingerprint(&sealed.input, &other).unwrap();
        assert!(!seen.contains(&fingerprint));
        seen.push(fingerprint);
    }
    let other_input = input_of(&changed(r#""estimate": "100.0""#, r#""estimate": "100.1""#));
    assert!(!seen.contains(&result_fingerprint(&other_input, &evaluated).unwrap()));
}

#[test]
fn diagnostics_enter_by_code_and_parameters_in_any_order() {
    let (request, mut evaluated) = evaluated_model();
    evaluated.diagnostics = vec![
        Diagnostic::new(DiagnosticCode::ZeroCombinedUncertainty, Params::new()),
        Diagnostic::new(
            DiagnosticCode::SecondOrderSignificant,
            Params::new().text("relativeIncrease", "0.07"),
        ),
        Diagnostic::new(
            DiagnosticCode::SecondOrderNearDomainEdge,
            Params::new().text("quantity", "t"),
        ),
    ];
    let sealed = seal(&request, &evaluated).unwrap();
    let mut shuffled = evaluated.clone();
    shuffled.diagnostics.reverse();
    assert_eq!(seal(&request, &shuffled).unwrap(), sealed);
    let mut rotated = evaluated.clone();
    rotated.diagnostics.rotate_left(1);
    assert_eq!(seal(&request, &rotated).unwrap(), sealed);

    let mut changed_param = evaluated.clone();
    changed_param.diagnostics[1] = Diagnostic::new(
        DiagnosticCode::SecondOrderSignificant,
        Params::new().text("relativeIncrease", "0.08"),
    );
    assert_ne!(
        seal(&request, &changed_param).unwrap().result,
        sealed.result
    );
    let mut removed = evaluated.clone();
    removed.diagnostics.pop();
    assert_ne!(seal(&request, &removed).unwrap().result, sealed.result);
    let mut another_code = evaluated.clone();
    another_code.diagnostics[0] =
        Diagnostic::new(DiagnosticCode::CoverageFactorFixed, Params::new());
    assert_ne!(seal(&request, &another_code).unwrap().result, sealed.result);
    assert_eq!(seal(&request, &changed_param).unwrap().input, sealed.input);
    let text = result_canonical_json(&sealed.input, &evaluated).unwrap();
    assert!(text.contains(r#""code":"DIAG_ZERO_COMBINED_UNCERTAINTY""#));
    assert!(!text.contains("severity"));
    assert!(!text.contains("message"));
    assert!(!text.contains("1.0.0"));
}

#[test]
fn a_result_that_does_not_belong_to_the_request_is_refused() {
    let request = accepted(r#"{"op":"uncertainty.typeA","input":{"observations":[1,2]}}"#);
    let (_, model_result) = evaluated_model();
    let error = seal(&request, &model_result).unwrap_err();
    assert_eq!(error.code.as_str(), "ERR_INTERNAL");
    let good = Mock.evaluate(&request).unwrap();
    assert!(seal(&request, &good).is_ok());
    let wrong = Evaluated {
        normal_form: None,
        diagnostics: vec![],
        body: ResultBody::TypeA(TypeAResult {
            count: 2,
            mean: "1".into(),
            sample_variance: "1".into(),
            sample_standard_deviation: "1".into(),
            variance_of_mean: "1".into(),
            standard_uncertainty: "1".into(),
            degrees_of_freedom: "1".into(),
        }),
    };
    assert_ne!(
        seal(&request, &wrong).unwrap().result,
        seal(&request, &good).unwrap().result
    );
}
