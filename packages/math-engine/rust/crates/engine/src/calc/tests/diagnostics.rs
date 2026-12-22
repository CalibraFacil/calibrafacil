//! Every diagnostic of PROTOCOL.md section 7 through `handle` with the real
//! engine, each driven once, with its severity and parameters.

use std::collections::BTreeSet;

use crate::calc::{BUILD, Engine};
use crate::protocol::{DiagnosticCode, handle};

fn quantity(symbol: &str, estimate: &str, source: &str, extra: &str) -> String {
    format!(r#""{symbol}":{{"estimate":{estimate},"uncertainty":{source}{extra}}}"#)
}

fn standard(u: &str) -> String {
    format!(r#"{{"kind":"standard","standardUncertainty":{u}}}"#)
}

fn request(options: &str, formula: &str, quantities: &[String], rest: &str) -> String {
    format!(
        r#"{{"op":"model.evaluate","options":{{{options}}},"input":{{"formula":"{formula}","quantities":{{{}}}{rest}}}}}"#,
        quantities.join(",")
    )
}

const K: &str = r#","coverageFactor":2"#;
const P: &str = r#","coverageProbability":0.95,"degreesOfFreedomRule":"fractional""#;

/// A request and a diagnostic its response must hold, as written.
fn cases() -> Vec<(String, DiagnosticCode, &'static str)> {
    let a1 = quantity("a", "1", &standard("1"), "");
    vec![
        (
            request("", "a", &[quantity("a", "1", &standard("0"), "")], P),
            DiagnosticCode::ZeroCombinedUncertainty,
            "{}",
        ),
        (
            request("", "a", &[quantity("a", "1", &standard("0"), "")], P),
            DiagnosticCode::SecondOrderRatioUndefined,
            "{}",
        ),
        (
            request(
                "",
                "a",
                &[quantity(
                    "a",
                    "1",
                    &standard("1"),
                    r#","degreesOfFreedom":"0.5""#,
                )],
                K,
            ),
            DiagnosticCode::EffectiveDegreesOfFreedomBelowOne,
            r#"{"effectiveDegreesOfFreedom":"0.5"}"#,
        ),
        (
            request("", "a", std::slice::from_ref(&a1), K),
            DiagnosticCode::CoverageFactorFixed,
            r#"{"coverageFactor":"2"}"#,
        ),
        (
            request(
                "",
                "a+abs(b)",
                &[
                    a1.clone(),
                    quantity("b", "-2", &standard("1"), r#","sensitivity":-1"#),
                ],
                K,
            ),
            DiagnosticCode::ExplicitSensitivity,
            r#"{"quantity":"b"}"#,
        ),
        (
            request(
                "",
                "a+abs(b)",
                &[
                    a1.clone(),
                    quantity("b", "-2", &standard("1"), r#","sensitivity":-1"#),
                ],
                K,
            ),
            DiagnosticCode::NonSmoothModel,
            r#"{"functions":["abs"]}"#,
        ),
        (
            request(
                "",
                "a+abs(b)",
                &[
                    a1.clone(),
                    quantity("b", "-2", &standard("1"), r#","sensitivity":-1"#),
                ],
                K,
            ),
            DiagnosticCode::SecondOrderQuantitiesLeftOut,
            r#"{"quantities":["b"]}"#,
        ),
        (
            request(
                "",
                "a+b",
                &[a1.clone(), quantity("b", "1", &standard("1"), "")],
                &format!(
                    r#","relationships":[{{"kind":"correlation","between":["a","b"],"value":0.5}}]{P}"#
                ),
            ),
            DiagnosticCode::CovarianceTermsIncluded,
            r#"{"count":"1"}"#,
        ),
        (
            request(
                "",
                "a+b",
                &[a1.clone(), quantity("b", "1", &standard("1"), "")],
                &format!(
                    r#","relationships":[{{"kind":"correlation","between":["a","b"],"value":0.5}}]{P}"#
                ),
            ),
            DiagnosticCode::DegreesOfFreedomCorrelated,
            "{}",
        ),
        (
            request(
                "",
                "a+b",
                &[a1.clone(), quantity("b", "1", &standard("1"), "")],
                &format!(
                    r#","relationships":[{{"kind":"correlation","between":["a","b"],"value":0.5}}]{P}"#
                ),
            ),
            DiagnosticCode::SecondOrderCorrelatedInputs,
            r#"{"count":"1","quantities":[]}"#,
        ),
        (
            request(
                "",
                "a",
                &[quantity(
                    "a",
                    "5",
                    r#"{"kind":"typeA","observations":[1,2,3]}"#,
                    "",
                )],
                P,
            ),
            DiagnosticCode::TypeAEstimateGiven,
            r#"{"quantity":"a"}"#,
        ),
        (
            request(
                r#""secondOrder":false"#,
                "a+b",
                &[
                    quantity("a", "0", r#"{"kind":"rectangular","halfWidth":1}"#, ""),
                    quantity("b", "0", &standard("0.1"), ""),
                ],
                P,
            ),
            DiagnosticCode::DominantNonNormalContribution,
            r#"{"quantity":"a","distribution":"rectangular","share":"0.9708737864077669902912621359223301","ratio":"0.1732050807568877293527446341505872","coverageFactor":"1.645448267190433428851074024430579","convolutionCoverageFactor":"1.674547126064326115734579251373317","distributionFactorCoverage":"0.9396408392826259685566981500586043"}"#,
        ),
        (
            request(
                "",
                "a^2",
                &[quantity("a", r#""0.1""#, &standard("1"), "")],
                K,
            ),
            DiagnosticCode::SecondOrderSignificant,
            r#"{"relativeIncrease":"6.14143"}"#,
        ),
        (
            request("", "sqrt(a)", &[quantity("a", "1", &standard("2"), "")], K),
            DiagnosticCode::SecondOrderNearDomainEdge,
            r#"{"quantity":"a"}"#,
        ),
        (
            request(
                "",
                "a",
                &[quantity(
                    "a",
                    "1",
                    r#"{"kind":"custom","halfWidth":1,"divisor":2}"#,
                    "",
                )],
                K,
            ),
            DiagnosticCode::SecondOrderKurtosisAssumed,
            r#"{"quantities":["a"]}"#,
        ),
        (
            request(
                r#""formulaLimits":{"maxExponentMagnitude":400}"#,
                "a^2",
                &[quantity("a", r#""1e200""#, &standard(r#""1e199""#), "")],
                K,
            ),
            DiagnosticCode::SecondOrderUnavailable,
            r#"{"reason":"overflow"}"#,
        ),
        (
            request(
                "",
                "log(0.3 - 0.1 - 0.2 + 0.00000000000000000001) + a",
                std::slice::from_ref(&a1),
                K,
            ),
            DiagnosticCode::SecondOrderUnavailable,
            r#"{"reason":"undefined"}"#,
        ),
        (
            request("", "a - a^3", &[quantity("a", "0", &standard("1"), "")], K),
            DiagnosticCode::SecondOrderVarianceNegative,
            r#"{"variance":"-5"}"#,
        ),
        (
            request(
                r#""monteCarlo":{"kind":"fixed","trials":100000,"seed":7}"#,
                "a^2",
                std::slice::from_ref(&a1),
                P,
            ),
            DiagnosticCode::MonteCarloNotValidated,
            r#"{"against":"gum","dLow":"2.92275","dHigh":"3.83083","delta":"0.05","deltaBasis":"gum","standardErrorLow":"0.000117587","standardErrorHigh":"0.0474307","sideLow":"outside","sideHigh":"inside","stateLow":"beyond","stateHigh":"beyond"}"#,
        ),
        (
            request(
                r#""monteCarlo":{"kind":"fixed","trials":100000,"seed":7}"#,
                "a^2",
                std::slice::from_ref(&a1),
                P,
            ),
            DiagnosticCode::MonteCarloNotValidated,
            r#"{"against":"secondOrder","dLow":"2.80374","dHigh":"1.94984","delta":"0.05","deltaBasis":"secondOrder","standardErrorLow":"0.000117587","standardErrorHigh":"0.0474307","sideLow":"outside","sideHigh":"inside","stateLow":"beyond","stateHigh":"beyond"}"#,
        ),
        (
            // 10^4 trials of a normal output: d_low = 0.044 is below δ =
            // 0.05, which 8.1.3 to the letter calls validated, but within
            // two standard errors (0.024) of it.
            request(
                r#""monteCarlo":{"kind":"fixed","trials":10000,"seed":7}"#,
                "a",
                std::slice::from_ref(&a1),
                P,
            ),
            DiagnosticCode::MonteCarloValidationInconclusive,
            r#"{"against":"gum","dLow":"0.0438557","dHigh":"0.00177807","delta":"0.05","deltaBasis":"gum","standardErrorLow":"0.0240996","standardErrorHigh":"0.0236698","sideLow":"outside","sideHigh":"inside","stateLow":"undecided","stateHigh":"within"}"#,
        ),
        (
            request(
                r#""monteCarlo":{"kind":"adaptive","significantDigits":4,"maxTrials":100000,"seed":7}"#,
                "a",
                std::slice::from_ref(&a1),
                P,
            ),
            DiagnosticCode::MonteCarloNotStabilized,
            r#"{"trials":"100000","reason":"trialCap"}"#,
        ),
        (
            request(
                r#""secondOrder":false,"monteCarlo":{"kind":"fixed","trials":1000,"seed":7}"#,
                "a+b",
                &[
                    quantity("a", "0", r#"{"kind":"rectangular","halfWidth":1}"#, ""),
                    quantity("b", "0", &standard("1"), ""),
                ],
                &format!(
                    r#","relationships":[{{"kind":"correlation","between":["a","b"],"value":0.5}}]{P}"#
                ),
            ),
            DiagnosticCode::MonteCarloNormalMarginals,
            r#"{"quantities":["a"]}"#,
        ),
        (
            r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":1,"y":"2.1"},{"x":2,"y":"3.9"},{"x":3,"y":"6.2"}]}}"#.to_owned(),
            DiagnosticCode::FitSharedDegreesOfFreedom,
            r#"{"degreesOfFreedom":"1","observations":"3"}"#,
        ),
        (
            {
                let points: Vec<String> = (0..256).map(|i| format!(r#"{{"x":{i},"y":{}}}"#, i * 2 + i % 3)).collect();
                format!(r#"{{"op":"curve.fit","input":{{"model":{{"kind":"polynomial","degree":1}},"points":[{}]}}}}"#, points.join(","))
            },
            DiagnosticCode::FitQuantitiesOmitted,
            r#"{"points":"256","maximum":"254"}"#,
        ),
        (
            // A literal binary64 rounds to zero: the run would report a
            // distribution of zeros beside a GUM result that is not zero.
            request(
                r#""formulaLimits":{"maxExponentMagnitude":400},"monteCarlo":{"kind":"fixed","trials":1000,"seed":7}"#,
                "a*1e-400",
                std::slice::from_ref(&a1),
                P,
            ),
            DiagnosticCode::MonteCarloUnavailable,
            r#"{"reason":"precision"}"#,
        ),
        (
            request(
                r#""monteCarlo":{"kind":"fixed","trials":10000,"seed":7}"#,
                "a",
                &[quantity(
                    "a",
                    "1",
                    &standard("1"),
                    r#","degreesOfFreedom":2"#,
                )],
                P,
            ),
            DiagnosticCode::MonteCarloMomentsUndefined,
            r#"{"quantity":"a","degreesOfFreedom":"2"}"#,
        ),
        (
            request(
                r#""monteCarlo":{"kind":"fixed","trials":10000,"seed":7}"#,
                "sqrt(a)",
                &[a1],
                P,
            ),
            DiagnosticCode::MonteCarloUndefinedDraws,
            r#"{"count":"1558","trials":"10000"}"#,
        ),
    ]
}

#[test]
fn every_diagnostic_is_reported_with_its_severity_and_parameters() {
    let engine = Engine::new();
    for (text, code, params) in cases() {
        let response = handle(text.as_bytes(), &engine, &BUILD);
        let expected = format!(
            r#"{{"code":"{}","severity":"{}","params":{params}}}"#,
            code.as_str(),
            code.severity().as_str()
        );
        assert!(
            response.contains(&expected),
            "{}\n  expected {expected}\n  in {response}",
            code.as_str()
        );
    }
}

#[test]
fn the_table_drives_every_diagnostic_of_the_protocol() {
    let driven: BTreeSet<DiagnosticCode> = cases().into_iter().map(|(_, code, _)| code).collect();
    let missing: Vec<&str> = DiagnosticCode::ALL
        .iter()
        .filter(|code| !driven.contains(code))
        .map(|code| code.as_str())
        .collect();
    assert!(missing.is_empty(), "not driven: {missing:?}");
    assert_eq!(DiagnosticCode::ALL.len(), 26);
}

#[test]
fn binary64_is_checked_against_the_exact_result_before_it_is_believed() {
    // u_c is exactly zero (the sensitivity of x cancels: x · (π/x)/k), while
    // binary64 differentiation leaves rounding noise in c_x: no assessment.
    let cancelled = request(
        "",
        "x*((pi()/x)/(0.1^0.75))",
        &[quantity(
            "x",
            r#""58.7""#,
            r#"{"kind":"triangular","halfWidth":"0.0008474"}"#,
            "",
        )],
        K,
    );
    // x2 cancels from x2/(x1·x2·x1) while x1 does not: the noise in x2's
    // term is 10^-2 of x1's.
    let partly = request(
        "",
        "x2/(x1*x2*x1)",
        &[
            quantity(
                "x1",
                r#""443437307145""#,
                r#"{"kind":"normal","expandedUncertainty":"0.71e-3","coverageFactor":"3"}"#,
                "",
            ),
            quantity(
                "x2",
                r#""9.4""#,
                r#"{"kind":"uShaped","halfWidth":"0.53"}"#,
                "",
            ),
        ],
        K,
    );
    // A periodic function of an argument binary64 cannot hold.
    let periodic = request(
        "",
        "sin(x)",
        &[quantity("x", r#""294636345770320.93""#, &standard("1"), "")],
        K,
    );
    for text in [cancelled, partly, periodic] {
        let response = handle(text.as_bytes(), &Engine::new(), &BUILD);
        assert!(!response.contains(r#""secondOrder""#), "{response}");
        assert!(
            response.contains(r#"{"code":"DIAG_SECOND_ORDER_UNAVAILABLE","severity":"info","params":{"reason":"precision"}}"#),
            "{response}"
        );
    }
    // A first-order part that binary64 also finds to be exactly zero, and the
    // ordinary case, are believed.
    for text in [
        request("", "x^2", &[quantity("x", "0", &standard("1"), "")], K),
        request(
            "",
            "x^2 + y",
            &[
                quantity("x", "3", &standard("0.1"), ""),
                quantity("y", "1", &standard("0.2"), ""),
            ],
            K,
        ),
    ] {
        let response = handle(text.as_bytes(), &Engine::new(), &BUILD);
        assert!(response.contains(r#""secondOrder":{"#), "{response}");
    }
}
