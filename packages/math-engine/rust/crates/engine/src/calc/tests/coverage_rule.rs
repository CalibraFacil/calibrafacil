//! The rule for the degrees of freedom of the coverage factor (SPEC 4.3,
//! PROTOCOL 4.4 and 4.7) through `handle`: what each rule takes k at, the
//! refusal of the truncated rule below one degree of freedom, the reader's
//! rules for the member, and the fingerprint.

use crate::calc::{BUILD, Engine};
use crate::protocol::handle;

fn call(request: &str) -> String {
    handle(request.as_bytes(), &Engine::new(), &BUILD)
}

/// The string value of `"name":"…"` in a response (the first one).
fn member<'a>(response: &'a str, name: &str) -> Option<&'a str> {
    let key = format!(r#""{name}":""#);
    let start = response.find(&key)?.checked_add(key.len())?;
    let rest = response.get(start..)?;
    rest.get(..rest.find('"')?)
}

/// `a + b`, standard uncertainties of 1 with 3 and 5 degrees of freedom:
/// ν_eff = 4/(1/3 + 1/5) = 7.5 exactly.
fn model(rule: &str, probability: &str) -> String {
    format!(
        r#"{{"op":"model.evaluate","options":{{"secondOrder":false}},"input":{{"formula":"a+b","quantities":{{"a":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":1}},"degreesOfFreedom":3}},"b":{{"estimate":2,"uncertainty":{{"kind":"standard","standardUncertainty":1}},"degreesOfFreedom":5}}}},"coverageProbability":"{probability}"{rule}}}}}"#
    )
}

fn factor(probability: &str, nu: &str, rule: &str) -> String {
    let response = call(&format!(
        r#"{{"op":"statistics.coverageFactor","input":{{"coverageProbability":"{probability}","degreesOfFreedom":"{nu}","degreesOfFreedomRule":"{rule}"}}}}"#
    ));
    member(&response, "coverageFactor")
        .unwrap_or_else(|| panic!("{response}"))
        .to_owned()
}

#[test]
fn the_truncated_rule_takes_k_at_the_integer_part_of_the_reported_nu() {
    let truncated = call(&model(r#","degreesOfFreedomRule":"truncated""#, "0.9545"));
    assert_eq!(
        member(&truncated, "effectiveDegreesOfFreedom"),
        Some("7.5"),
        "{truncated}"
    );
    assert_eq!(member(&truncated, "coverageDegreesOfFreedom"), Some("7"));
    let at_seven = factor("0.9545", "7", "fractional");
    assert_eq!(
        member(&truncated, "coverageFactor"),
        Some(at_seven.as_str())
    );
    // EA-4/02 M:2022 Table E.1 prints k = 2,43 at ν_eff = 7.
    assert!(at_seven.starts_with("2.42"), "{at_seven}");
    let fractional = call(&model(r#","degreesOfFreedomRule":"fractional""#, "0.9545"));
    assert_eq!(member(&fractional, "coverageDegreesOfFreedom"), Some("7.5"));
    assert_eq!(
        member(&fractional, "coverageFactor"),
        Some(factor("0.9545", "7.5", "fractional").as_str())
    );
    assert_ne!(
        member(&fractional, "coverageFactor"),
        member(&truncated, "coverageFactor")
    );
    // The rule is part of what was asked: the two inputs differ.
    assert_ne!(
        member(&fractional, "inputFingerprint"),
        member(&truncated, "inputFingerprint")
    );
}

#[test]
fn the_statistics_operation_truncates_the_degrees_of_freedom_it_is_given() {
    for (nu, integer) in [("7.9999", "7"), ("8", "8"), ("1", "1"), ("1.5", "1")] {
        let response = call(&format!(
            r#"{{"op":"statistics.coverageFactor","input":{{"coverageProbability":"0.95","degreesOfFreedom":"{nu}","degreesOfFreedomRule":"truncated"}}}}"#
        ));
        assert_eq!(
            member(&response, "coverageDegreesOfFreedom"),
            Some(integer),
            "{response}"
        );
        assert_eq!(
            member(&response, "coverageFactor"),
            Some(factor("0.95", integer, "fractional").as_str())
        );
    }
    for rule in ["truncated", "fractional"] {
        let response = call(&format!(
            r#"{{"op":"statistics.coverageFactor","input":{{"coverageProbability":"0.95","degreesOfFreedomRule":"{rule}"}}}}"#
        ));
        assert_eq!(
            member(&response, "coverageDegreesOfFreedom"),
            Some("Infinity"),
            "{response}"
        );
        assert!(
            member(&response, "coverageFactor").is_some_and(|k| k.starts_with("1.959963984540054")),
            "{response}"
        );
    }
}

#[test]
fn the_truncated_rule_refuses_degrees_of_freedom_below_one() {
    // a with 1 degree of freedom and b with 1 give ν_eff = 4/(1 + 1) = 2;
    // with a sensitivity of 3 on a, (9 + 1)²/(81 + 1) = 100/82 = 1.2195…;
    // with u_a = 1 and ν_a = 0.5 alone, ν_eff = 0.5.
    let below = r#"{"op":"model.evaluate","options":{"secondOrder":false},"input":{"formula":"a","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1},"degreesOfFreedom":0.5}},"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}"#;
    let response = call(below);
    assert!(
        response.starts_with(
            r#"{"ok":false,"error":{"code":"ERR_DEGREES_OF_FREEDOM_BELOW_ONE","path":"input.degreesOfFreedomRule","params":{"degreesOfFreedom":"0.5"},"#
        ),
        "{response}"
    );
    // The fractional rule answers, with its diagnostic.
    let fractional = call(&below.replace("truncated", "fractional"));
    assert!(fractional.starts_with(r#"{"ok":true"#), "{fractional}");
    assert!(fractional.contains("DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE"));
    assert_eq!(member(&fractional, "coverageDegreesOfFreedom"), Some("0.5"));
    let statistics = call(
        r#"{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedom":"0.999","degreesOfFreedomRule":"truncated"}}"#,
    );
    assert!(
        statistics.starts_with(
            r#"{"ok":false,"error":{"code":"ERR_DEGREES_OF_FREEDOM_BELOW_ONE","path":"input.degreesOfFreedomRule","params":{"degreesOfFreedom":"0.999"},"#
        ),
        "{statistics}"
    );
}

#[test]
fn the_rule_is_required_with_a_probability_and_refused_with_a_fixed_factor() {
    let missing = call(&model("", "0.95"));
    assert!(
        missing.starts_with(
            r#"{"ok":false,"error":{"code":"ERR_MISSING_FIELD","path":"input.degreesOfFreedomRule","#
        ),
        "{missing}"
    );
    let unknown = call(&model(r#","degreesOfFreedomRule":"real""#, "0.95"));
    assert!(
        unknown.starts_with(
            r#"{"ok":false,"error":{"code":"ERR_UNKNOWN_VARIANT","path":"input.degreesOfFreedomRule","params":{"value":"real","allowed":["truncated","fractional"]},"#
        ),
        "{unknown}"
    );
    let base = r#"{"op":"model.evaluate","input":{"formula":"a","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}}"#;
    for (members, path) in [
        (
            r#","coverageFactor":2,"degreesOfFreedomRule":"truncated""#,
            "input.degreesOfFreedomRule",
        ),
        (
            r#","degreesOfFreedomRule":"truncated","coverageFactor":2"#,
            "input.coverageFactor",
        ),
    ] {
        let response = call(&format!("{base}{members}}}}}"));
        assert!(
            response.starts_with(&format!(
                r#"{{"ok":false,"error":{{"code":"ERR_EXCLUSIVE_FIELDS","path":"{path}","params":{{"fields":["coverageFactor","degreesOfFreedomRule"]}},"#
            )),
            "{response}"
        );
    }
    let statistics = call(
        r#"{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedom":"8"}}"#,
    );
    assert!(
        statistics.starts_with(
            r#"{"ok":false,"error":{"code":"ERR_MISSING_FIELD","path":"input.degreesOfFreedomRule","#
        ),
        "{statistics}"
    );
}

#[test]
fn a_fixed_factor_reports_no_degrees_of_freedom_of_its_own() {
    let base = r#"{"op":"model.evaluate","input":{"formula":"a","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1},"degreesOfFreedom":3}},"coverageFactor":2}}"#;
    let response = call(base);
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
    assert!(!response.contains("coverageDegreesOfFreedom"), "{response}");
}
