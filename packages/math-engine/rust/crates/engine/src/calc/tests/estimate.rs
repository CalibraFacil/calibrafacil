//! `model.estimate` and the caller's work limit (PROTOCOL 4.4, 4.4.2): the
//! price of a run before it is made, against the work the run then does,
//! and the limit never passed.

use crate::calc::{BUILD, Engine};
use crate::protocol::handle;

fn call(request: &str) -> String {
    handle(request.as_bytes(), &Engine::new(), &BUILD)
}

/// The decimal text of a member, as a whole number.
fn number(text: &str, name: &str) -> u64 {
    let key = format!("\"{name}\":\"");
    let start = text.find(&key).unwrap() + key.len();
    let end = text[start..].find('"').unwrap() + start;
    text[start..end].parse().unwrap()
}

const MODEL: &str = r#""input":{"formula":"a*sin(b)","quantities":{"a":{"estimate":"2","uncertainty":{"kind":"rectangular","halfWidth":"0.1"}},"b":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"0.01"}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}"#;

#[test]
fn the_estimate_bounds_the_run() {
    for run in [
        r#"{"kind":"fixed","trials":100000}"#,
        r#"{"kind":"fixed","trials":20000,"maxWork":3000000}"#,
        r#"{"kind":"adaptive","significantDigits":2,"maxWork":20000000}"#,
        r#"{"kind":"adaptive","significantDigits":1}"#,
    ] {
        let estimate = call(&format!(
            r#"{{"op":"model.estimate","options":{{"monteCarlo":{run}}},{MODEL}}}"#
        ));
        let result = call(&format!(
            r#"{{"op":"model.evaluate","options":{{"monteCarlo":{run}}},{MODEL}}}"#
        ));
        assert!(estimate.starts_with(r#"{"ok":true"#), "{estimate}");
        assert!(result.starts_with(r#"{"ok":true"#), "{result}");
        let maximum = number(&estimate, "maximumWork");
        let limit = number(&estimate, "workLimit");
        assert!(maximum <= limit, "{estimate}");
        assert_eq!(number(&result, "workLimit"), limit, "{run}");
        let spent = number(&result, "work");
        assert!(spent <= maximum, "{run}: {spent} > {maximum}");
        assert!(number(&estimate, "trialWork") <= number(&estimate, "trialWorkBound"));
    }
}

#[test]
fn a_run_the_limit_cannot_price_is_refused_by_both() {
    let run = r#"{"kind":"fixed","trials":100000,"maxWork":1000000}"#;
    for op in ["model.estimate", "model.evaluate"] {
        let response = call(&format!(
            r#"{{"op":"{op}","options":{{"monteCarlo":{run}}},{MODEL}}}"#
        ));
        assert!(
            response.contains(r#""code":"ERR_WORK_EXCEEDED","path":"options.monteCarlo","params":{"maximumTrials":"#),
            "{response}"
        );
    }
}

#[test]
fn an_estimate_needs_a_run_and_names_contract_1_4() {
    let response = call(&format!(r#"{{"op":"model.estimate",{MODEL}}}"#));
    assert!(
        response.contains(r#""code":"ERR_MISSING_FIELD","path":"options.monteCarlo""#),
        "{response}"
    );
    let canonical = crate::protocol::input_canonical_json(
        &crate::protocol::decode_request(
            format!(
                r#"{{"op":"model.estimate","options":{{"monteCarlo":{{"kind":"fixed","trials":1000,"maxWork":500000000}}}},{MODEL}}}"#
            )
            .as_bytes(),
        )
        .unwrap(),
        Some("a*sin(b)"),
    )
    .unwrap();
    assert!(canonical.contains(r#""contract":"1.4""#), "{canonical}");
    // maxWork at its default is the default: not written.
    assert!(!canonical.contains("maxWork"), "{canonical}");
}
