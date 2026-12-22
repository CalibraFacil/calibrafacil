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

/// A sine of an argument near 10^15: every trial takes the long reduction,
/// its data-dependent path, so the run spends its bound in every trial and
/// more than the price it was admitted at, `(trials − 1)` static trials and
/// one bound. The estimate's `maximumWork` is every trial at its bound, at
/// most the limit, and the run stays within it.
const HUGE: &str = r#""input":{"formula":"sin(x)","quantities":{"x":{"estimate":"1e15","uncertainty":{"kind":"standard","standardUncertainty":"1e14"}}},"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}"#;

#[test]
fn the_estimate_bounds_a_run_whose_every_trial_takes_its_dearest_path() {
    for (run, trials) in [
        (r#"{"kind":"fixed","trials":100000,"seed":7}"#, 100_000_u64),
        (
            r#"{"kind":"fixed","trials":20000,"seed":7,"maxWork":3000000}"#,
            20_000,
        ),
    ] {
        let estimate = call(&format!(
            r#"{{"op":"model.estimate","options":{{"monteCarlo":{run}}},{HUGE}}}"#
        ));
        let result = call(&format!(
            r#"{{"op":"model.evaluate","options":{{"monteCarlo":{run}}},{HUGE}}}"#
        ));
        assert!(estimate.starts_with(r#"{"ok":true"#), "{estimate}");
        let static_work = number(&estimate, "trialWork");
        let bound = number(&estimate, "trialWorkBound");
        let limit = number(&estimate, "workLimit");
        let maximum = number(&estimate, "maximumWork");
        assert!(bound > static_work, "{estimate}");
        assert_eq!(maximum, (trials * bound).min(limit), "{estimate}");
        let price = (trials - 1) * static_work + bound;
        if result.starts_with(r#"{"ok":true"#) {
            let spent = number(&result, "work");
            assert_eq!(spent, trials * bound, "{result}");
            assert!(spent > price && spent <= maximum, "{result}");
        } else {
            // A fixed run that cannot start its next trial is refused at
            // the limit, having spent no more than it.
            assert!(trials * bound > limit, "{result}");
            assert!(
                result.contains(r#""code":"ERR_WORK_EXCEEDED","path":"options.monteCarlo""#),
                "{result}"
            );
        }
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

/// Bounded work, request by request: under every limit from 2^10 to 2^28
/// units, each new kind of request of contract 1.4 is either answered
/// exactly as without the limit or refused with `ERR_WORK_EXCEEDED`; no
/// limit gives another answer or another error.
#[test]
fn every_budget_answers_or_refuses_for_work() {
    let requests = [
        format!(
            r#"{{"op":"model.estimate","options":{{"monteCarlo":{{"kind":"fixed","trials":100000}}}},{MODEL}}}"#
        ),
        r#"{"op":"statistics.dominantCoverageFactor","input":{"distribution":"triangular","coverageProbability":"0.95","ratio":"0.2"}}"#.to_owned(),
        r#"{"op":"statistics.dominantCoverageFactor","input":{"distribution":"uShaped","coverageProbability":"0.9545","ratio":"0.3"}}"#.to_owned(),
        r#"{"op":"model.evaluate","input":{"formula":"a+b","quantities":{"a":{"estimate":"1","uncertainty":{"kind":"rectangular","halfWidth":"0.1"}},"b":{"estimate":"2","uncertainty":{"kind":"standard","standardUncertainty":"0.01"}}},"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}"#.to_owned(),
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":2},"points":[{"x":1,"y":"2.1","standardUncertainty":"0.1","influences":{"s":"1"}},{"x":2,"y":"3.9","standardUncertainty":"0.1","influences":{"s":"1","t":"0.5"}},{"x":3,"y":"6.2","standardUncertainty":"0.2","influences":{"t":"1"}},{"x":4,"y":"7.8","standardUncertainty":"0.2"}],"quantities":{"s":{"estimate":"0","uncertainty":{"kind":"standard","standardUncertainty":"0.05"},"degreesOfFreedom":"8"},"t":{"estimate":"0","uncertainty":{"kind":"rectangular","halfWidth":"0.1"}}},"relationships":[{"kind":"correlation","between":["s","t"],"value":"0.5"}],"evaluateAt":["2.5"],"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}"#.to_owned(),
        r#"{"op":"model.evaluateJoint","options":{"secondOrder":false,"monteCarlo":{"kind":"fixed","trials":2000,"seed":5,"coverageProbability":"0.95"}},"input":{"quantities":{"a":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"0.1"}},"b":{"estimate":"2","uncertainty":{"kind":"rectangular","halfWidth":"0.2"}}},"measurands":[{"name":"m1","formula":"a+b"},{"name":"m2","formula":"m1*b","coverageFactor":"2"}],"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}"#.to_owned(),
    ];
    for request in &requests {
        let full = call(request);
        assert!(full.starts_with(r#"{"ok":true"#), "{full}");
        for shift in 10..=28_u32 {
            let limit = 1_u64 << shift;
            let limited = handle(request.as_bytes(), &Engine::with_work_limit(limit), &BUILD);
            assert!(
                limited == full || limited.contains(r#""code":"ERR_WORK_EXCEEDED""#),
                "limit {limit}: {limited}"
            );
        }
    }
}
