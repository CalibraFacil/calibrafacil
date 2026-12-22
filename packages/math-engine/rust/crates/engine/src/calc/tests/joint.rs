//! The sources and the operation contract 1.2 added (SPEC 4.1 and 4.4),
//! through `handle` with the real engine: exact variances and kurtoses of
//! the new sources, the fingerprint rules that keep one input one
//! fingerprint, and `model.evaluateJoint` on the published examples (GUM-6
//! 10.5, GUM H.2) and on the properties that tie it to `model.evaluate`.

use crate::calc::{BUILD, Engine};
use crate::protocol::handle;
use crate::protocol::tests::support::{J, parse_json};

fn call(request: &str) -> J {
    let response = handle(request.as_bytes(), &Engine::new(), &BUILD);
    parse_json(&response).unwrap_or_else(|error| panic!("{error}: {response}"))
}

fn ok(request: &str) -> J {
    let response = call(request);
    assert_eq!(
        response.get("ok"),
        Some(&J::Bool(true)),
        "{request}\n{response:?}"
    );
    response.get("result").cloned().unwrap_or(J::Null)
}

fn text<'a>(value: &'a J, path: &[&str]) -> &'a str {
    let mut at = value;
    for name in path {
        at = match (at, name.parse::<usize>()) {
            (J::Arr(items), Ok(index)) => items.get(index).unwrap_or(&J::Null),
            _ => at.get(name).unwrap_or(&J::Null),
        };
    }
    at.str().unwrap_or_else(|| panic!("{path:?} in {value:?}"))
}

/// The value rounded to `places` decimal places, half away from zero, as
/// text: how the publications print their figures.
fn rounded(value: &str, places: usize) -> String {
    let negative = value.starts_with('-');
    let digits = value.trim_start_matches('-');
    let (whole, fraction) = digits.split_once('.').unwrap_or((digits, ""));
    let mut kept: Vec<u8> = whole
        .bytes()
        .chain(fraction.bytes().chain(std::iter::repeat(b'0')).take(places))
        .collect();
    let next = fraction.as_bytes().get(places).copied().unwrap_or(b'0');
    if next >= b'5' {
        let mut index = kept.len();
        loop {
            if index == 0 {
                kept.insert(0, b'1');
                break;
            }
            index -= 1;
            if kept[index] == b'9' {
                kept[index] = b'0';
            } else {
                kept[index] += 1;
                break;
            }
        }
    }
    let split = kept.len() - places;
    let mut out = String::new();
    if negative {
        out.push('-');
    }
    out.push_str(std::str::from_utf8(&kept[..split]).unwrap_or("0"));
    if places > 0 {
        out.push('.');
        out.push_str(std::str::from_utf8(&kept[split..]).unwrap_or(""));
    }
    out
}

fn type_b(source: &str) -> J {
    ok(&format!(r#"{{"op":"uncertainty.typeB","input":{source}}}"#))
}

#[test]
fn the_new_sources_have_their_exact_variances() {
    // GUM 4.3.9 Eq. 9a: a²(1 + β²)/6 = 1·(5/4)/6 = 5/24.
    let trapezoid = type_b(r#"{"kind":"trapezoidal","halfWidth":1,"beta":"0.5"}"#);
    assert_eq!(
        text(&trapezoid, &["variance"]),
        "0.2083333333333333333333333333333333"
    );
    // β = 1 is the rectangular distribution, β = 0 the triangular one.
    for (beta, divisor) in [("1", "rectangular"), ("0", "triangular")] {
        let trapezoid = type_b(&format!(
            r#"{{"kind":"trapezoidal","halfWidth":"0.3","beta":"{beta}"}}"#
        ));
        let shape = type_b(&format!(r#"{{"kind":"{divisor}","halfWidth":"0.3"}}"#));
        assert_eq!(text(&trapezoid, &["variance"]), text(&shape, &["variance"]));
    }
    // JCGM 101 6.4.3.3, its example: 10.0 V ± 0.1 V with limits known to
    // ± 0.05 V: u² = 0.2²/12 + 0.05²/9 = 13/3600, printed 0.003 6, and u =
    // 0.060 V against 0.058 V for exact limits.
    let inexact = type_b(
        r#"{"kind":"curvilinearTrapezoid","limits":{"lower":"9.9","upper":"10.1"},"limitHalfWidth":"0.05"}"#,
    );
    assert_eq!(
        text(&inexact, &["variance"]),
        "0.003611111111111111111111111111111111"
    );
    assert_eq!(
        rounded(text(&inexact, &["standardUncertainty"]), 3),
        "0.060"
    );
    let exact = type_b(r#"{"kind":"rectangular","halfWidth":"0.1"}"#);
    assert_eq!(rounded(text(&exact, &["standardUncertainty"]), 3), "0.058");
    // A standard uncertainty given as its variance.
    let by_variance = type_b(r#"{"kind":"standard","variance":"0.02"}"#);
    assert_eq!(text(&by_variance, &["variance"]), "0.02");
}

#[test]
fn a_type_a_source_averages_the_readings_it_says() {
    // EURAMET cg-18 7.1.1: s of a repeatability test, the indication the
    // mean of N readings: s²/N with the test's degrees of freedom.
    let model = |source: &str, dof: &str| {
        ok(&format!(
            r#"{{"op":"model.evaluate","options":{{"secondOrder":false}},"input":{{"formula":"I","quantities":{{"I":{{"estimate":"100.0002","uncertainty":{source}{dof}}}}},"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}}}"#
        ))
    };
    let by_s = model(
        r#"{"kind":"typeA","standardDeviation":"0.0003","averagedReadings":3}"#,
        r#","degreesOfFreedom":9"#,
    );
    assert_eq!(text(&by_s, &["combinedVariance"]), "3E-8");
    assert_eq!(text(&by_s, &["effectiveDegreesOfFreedom"]), "9");
    let by_variance = model(
        r#"{"kind":"typeA","variance":"9e-8","averagedReadings":3}"#,
        r#","degreesOfFreedom":9"#,
    );
    // One number given as s or as s² is one input (PROTOCOL 8.1).
    assert_eq!(
        text(&by_s, &["inputFingerprint"]),
        text(&by_variance, &["inputFingerprint"])
    );
    // A series, the mean of two other readings now: s²/2 with n − 1.
    let series = model(
        r#"{"kind":"typeA","observations":["1.0","1.2","1.4","1.6"],"averagedReadings":2}"#,
        "",
    );
    let s2 = ok(r#"{"op":"uncertainty.typeA","input":{"observations":["1.0","1.2","1.4","1.6"]}}"#);
    assert_eq!(
        text(&s2, &["sampleVariance"]),
        "0.06666666666666666666666666666666667"
    );
    assert_eq!(
        text(&series, &["combinedVariance"]),
        "0.03333333333333333333333333333333333"
    );
    assert_eq!(text(&series, &["effectiveDegreesOfFreedom"]), "3");
    let averaged = ok(
        r#"{"op":"uncertainty.typeA","input":{"observations":["1.0","1.2","1.4","1.6"],"averagedReadings":2}}"#,
    );
    assert_eq!(
        text(&averaged, &["varianceOfMean"]),
        "0.03333333333333333333333333333333333"
    );
    // averagedReadings equal to the count is the default, written out.
    let spelled = ok(
        r#"{"op":"uncertainty.typeA","input":{"observations":["1.0","1.2","1.4","1.6"],"averagedReadings":4}}"#,
    );
    assert_eq!(
        text(&spelled, &["inputFingerprint"]),
        text(&s2, &["inputFingerprint"])
    );
}

#[test]
fn an_integer_effective_degrees_of_freedom_stays_that_integer() {
    // u_a² = 0.1²/3 with ν = 2 and u_b² = 0.02/3 with ν = 8: ν_eff =
    // (3/300)²/((1/300)²/2 + (2/300)²/8) = 9 exactly. Stated as standard
    // uncertainties rounded to 34 digits, the same budget's ν_eff is not 9.
    let exact = ok(
        r#"{"op":"model.evaluate","options":{"secondOrder":false},"input":{"formula":"a+b","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"typeA","standardDeviation":"0.1","averagedReadings":3},"degreesOfFreedom":2},"b":{"estimate":1,"uncertainty":{"kind":"typeA","variance":"0.02","averagedReadings":3},"degreesOfFreedom":8}},"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}"#,
    );
    assert_eq!(text(&exact, &["effectiveDegreesOfFreedom"]), "9");
    assert_eq!(text(&exact, &["coverageDegreesOfFreedom"]), "9");
    let ua = ok(
        r#"{"op":"uncertainty.typeB","input":{"kind":"standard","variance":"0.003333333333333333333333333333333333"}}"#,
    );
    let rounded_ua = text(&ua, &["standardUncertainty"]).to_owned();
    let ub = ok(
        r#"{"op":"uncertainty.typeB","input":{"kind":"standard","variance":"0.006666666666666666666666666666666667"}}"#,
    );
    let rounded_ub = text(&ub, &["standardUncertainty"]).to_owned();
    let old = ok(&format!(
        r#"{{"op":"model.evaluate","options":{{"secondOrder":false}},"input":{{"formula":"a+b","quantities":{{"a":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":"{rounded_ua}"}},"degreesOfFreedom":2}},"b":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":"{rounded_ub}"}},"degreesOfFreedom":8}}}},"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}}}"#
    ));
    assert_ne!(text(&old, &["effectiveDegreesOfFreedom"]), "9");
}

#[test]
fn a_request_contract_1_1_could_make_keeps_its_fingerprint() {
    let canonical = |request: &str| {
        let decoded = crate::protocol::decode_request(request.as_bytes()).unwrap();
        crate::protocol::input_canonical_json(&decoded, Some("x")).unwrap()
    };
    // The second-order assessment off: contract 1.3 changed what it
    // computes (its bounds), so a request with it on names 1.3.
    let model = |source: &str| {
        format!(
            r#"{{"op":"model.evaluate","options":{{"secondOrder":false}},"input":{{"formula":"x","quantities":{{"x":{{"estimate":1,"uncertainty":{source}}}}},"coverageFactor":2}}}}"#
        )
    };
    let by_root = canonical(&model(r#"{"kind":"standard","standardUncertainty":"0.1"}"#));
    let by_square = canonical(&model(r#"{"kind":"standard","variance":"0.01"}"#));
    assert_eq!(by_root, by_square);
    assert!(by_root.contains(r#""contract":"1.1""#), "{by_root}");
    let irrational = canonical(&model(r#"{"kind":"standard","variance":"0.02"}"#));
    assert!(irrational.contains(r#""contract":"1.2""#), "{irrational}");
    assert!(irrational.contains(r#""variance":"0.02""#), "{irrational}");
    let trapezoid = canonical(&model(
        r#"{"kind":"trapezoidal","halfWidth":1,"beta":"0.5"}"#,
    ));
    assert!(trapezoid.contains(r#""contract":"1.2""#), "{trapezoid}");
    let assessed = canonical(
        r#"{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"}}},"coverageFactor":2}}"#,
    );
    assert!(assessed.contains(r#""contract":"1.3""#), "{assessed}");
}

/// GUM-6 (JCGM GUM-6:2020) 10.5, "calibrated resistors in series": ten
/// resistors R_i = α_i·R_S calibrated against one standard with u(R_S) =
/// 100 mΩ, with a negligible uncertainty of comparison, in series:
/// u(R_ref) = 10 × 100 mΩ = 1 Ω, and "0.32 Ω, which is incorrect" when the
/// correlation is not taken into account.
fn resistors(alpha_uncertainty: &str) -> String {
    let mut quantities = vec![
        r#""RS":{"estimate":"1000","uncertainty":{"kind":"standard","standardUncertainty":"0.1"}}"#
            .to_owned(),
    ];
    let mut measurands = Vec::new();
    for i in 1..=10 {
        quantities.push(format!(
            r#""a{i}":{{"estimate":"1","uncertainty":{{"kind":"standard","standardUncertainty":"{alpha_uncertainty}"}}}}"#
        ));
        measurands.push(format!(r#"{{"name":"R{i}","formula":"a{i}*RS"}}"#));
    }
    let sum: Vec<String> = (1..=10).map(|i| format!("R{i}")).collect();
    measurands.push(format!(
        r#"{{"name":"Rref","formula":"{}"}}"#,
        sum.join("+")
    ));
    format!(
        r#"{{"op":"model.evaluateJoint","input":{{"quantities":{{{}}},"measurands":[{}],"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}}}"#,
        quantities.join(","),
        measurands.join(",")
    )
}

#[test]
fn gum_6_resistors_in_series_share_their_standard() {
    let joint = ok(&resistors("0"));
    assert_eq!(text(&joint, &["measurands", "10", "name"]), "Rref");
    assert_eq!(
        text(&joint, &["measurands", "10", "combinedStandardUncertainty"]),
        "1"
    );
    // Every pair of the ten is fully correlated.
    for (k, l) in [(0, 1), (3, 7), (2, 10)] {
        assert_eq!(
            text(&joint, &["correlation", &k.to_string(), &l.to_string()]),
            "1"
        );
    }
    // The second stage taken as independent inputs: the published wrong one.
    let mut quantities = Vec::new();
    for i in 1..=10 {
        quantities.push(format!(
            r#""R{i}":{{"estimate":"1000","uncertainty":{{"kind":"standard","standardUncertainty":"0.1"}}}}"#
        ));
    }
    let sum: Vec<String> = (1..=10).map(|i| format!("R{i}")).collect();
    let independent = ok(&format!(
        r#"{{"op":"model.evaluate","input":{{"formula":"{}","quantities":{{{}}},"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}}}"#,
        sum.join("+"),
        quantities.join(",")
    ));
    assert_eq!(
        rounded(text(&independent, &["combinedStandardUncertainty"]), 2),
        "0.32"
    );
    // The second stage from the first stage's results, each stated by its
    // influences (its sensitivities to R_S and to its α_i, from its budget):
    // the shared standard is one influence again, and u is 1 Ω.
    let mut quantities = vec![
        r#""RS":{"estimate":"1000","uncertainty":{"kind":"standard","standardUncertainty":"0.1"}}"#
            .to_owned(),
    ];
    for i in 1..=10 {
        let budget = |name: &str| {
            let J::Arr(lines) = joint
                .get("measurands")
                .and_then(|m| match m {
                    J::Arr(items) => items.get(i - 1),
                    _ => None,
                })
                .and_then(|m| m.get("budget"))
                .cloned()
                .unwrap_or(J::Null)
            else {
                panic!("no budget")
            };
            lines
                .iter()
                .find(|line| line.get("symbol").and_then(J::str) == Some(name))
                .and_then(|line| line.get("sensitivity"))
                .and_then(J::str)
                .unwrap_or_else(|| panic!("{name}"))
                .to_owned()
        };
        let value = text(&joint, &["measurands", &(i - 1).to_string(), "value"]);
        quantities.push(format!(
            r#""a{i}":{{"estimate":"1","uncertainty":{{"kind":"standard","standardUncertainty":"0"}}}}"#
        ));
        quantities.push(format!(
            r#""R{i}":{{"estimate":"{value}","uncertainty":{{"kind":"influences","sensitivities":{{"RS":"{}","a{i}":"{}"}}}}}}"#,
            budget("RS"),
            budget(&format!("a{i}"))
        ));
    }
    let staged = ok(&format!(
        r#"{{"op":"model.evaluate","input":{{"formula":"{}","quantities":{{{}}},"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}}}"#,
        sum.join("+"),
        quantities.join(",")
    ));
    assert_eq!(text(&staged, &["combinedStandardUncertainty"]), "1");
    assert_eq!(text(&staged, &["value"]), "10000");
}

/// GUM H.2, simultaneous resistance and reactance measurement, approach 1
/// (Table H.3): R = (V/I) cos φ, X = (V/I) sin φ, Z = V/I from the five sets
/// of Table H.2 (I in mA, so the formulas carry 1000 to give ohms), the means'
/// covariances the exact sample covariances of the data (Equation (17) in
/// 5.2.3: −1.08·10⁻⁵, 2.07·10⁻⁶, −4.595·10⁻⁶). With the correlation
/// coefficients as printed to two decimals (−0,36, 0,86, −0,65) u_c(R) is
/// 0,070, not 0,071: the published-example ledger records it.
fn gum_h_2(relationships: &str) -> J {
    ok(&format!(
        r#"{{"op":"model.evaluateJoint","options":{{"secondOrder":false}},"input":{{"quantities":{{"V":{{"uncertainty":{{"kind":"typeA","observations":["5.007","4.994","5.005","4.990","4.999"]}}}},"I":{{"uncertainty":{{"kind":"typeA","observations":["19.663","19.639","19.640","19.685","19.678"]}}}},"phi":{{"uncertainty":{{"kind":"typeA","observations":["1.0456","1.0438","1.0468","1.0428","1.0433"]}}}}}},"relationships":[{relationships}],"measurands":[{{"name":"R","formula":"1000*V/I*cos(phi)"}},{{"name":"X","formula":"1000*V/I*sin(phi)"}},{{"name":"Z","formula":"1000*V/I"}}],"coverageFactor":2}}}}"#
    ))
}

#[test]
fn gum_h_2_resistance_reactance_and_impedance_are_correlated_as_published() {
    let joint = gum_h_2(
        r#"{"kind":"covariance","between":["V","I"],"value":"-1.08e-5"},{"kind":"covariance","between":["V","phi"],"value":"2.07e-6"},{"kind":"covariance","between":["I","phi"],"value":"-4.595e-6"}"#,
    );
    let printed = [
        ("0", "127.732", "0.071"),
        ("1", "219.847", "0.296"),
        ("2", "254.260", "0.236"),
    ];
    for (index, value, uncertainty) in printed {
        assert_eq!(
            rounded(text(&joint, &["measurands", index, "value"]), 3),
            value
        );
        assert_eq!(
            rounded(
                text(
                    &joint,
                    &["measurands", index, "combinedStandardUncertainty"]
                ),
                3
            ),
            uncertainty
        );
    }
    for (k, l, r) in [
        ("0", "1", "-0.588"),
        ("0", "2", "-0.485"),
        ("1", "2", "0.993"),
    ] {
        assert_eq!(rounded(text(&joint, &["correlation", k, l]), 3), r);
        assert_eq!(
            text(&joint, &["correlation", k, l]),
            text(&joint, &["correlation", l, k])
        );
    }
    let printed_r = gum_h_2(
        r#"{"kind":"correlation","between":["V","I"],"value":"-0.36"},{"kind":"correlation","between":["V","phi"],"value":"0.86"},{"kind":"correlation","between":["I","phi"],"value":"-0.65"}"#,
    );
    assert_eq!(
        rounded(
            text(
                &printed_r,
                &["measurands", "0", "combinedStandardUncertainty"]
            ),
            3
        ),
        "0.070"
    );
}

#[test]
fn a_measurand_in_stages_is_the_measurand_in_one_formula() {
    let quantities = r#""x":{"estimate":"2","uncertainty":{"kind":"normal","expandedUncertainty":"0.1","coverageFactor":2}},"y":{"estimate":"3","uncertainty":{"kind":"rectangular","halfWidth":"0.05"}},"z":{"estimate":"0.5","uncertainty":{"kind":"typeA","observations":["0.49","0.51","0.5","0.52"]}}"#;
    let joint = ok(&format!(
        r#"{{"op":"model.evaluateJoint","input":{{"quantities":{{{quantities}}},"measurands":[{{"name":"p","formula":"x*y"}},{{"name":"q","formula":"sqrt(p)+z"}},{{"name":"w","formula":"q*exp(z)-p"}}],"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#
    ));
    let single = ok(&format!(
        r#"{{"op":"model.evaluate","input":{{"formula":"(sqrt(x*y)+z)*exp(z)-x*y","quantities":{{{quantities}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#
    ));
    let J::Arr(measurands) = joint.get("measurands").cloned().unwrap_or(J::Null) else {
        panic!()
    };
    let staged = measurands.get(2).cloned().unwrap_or(J::Null);
    for member in [
        "value",
        "combinedVariance",
        "combinedStandardUncertainty",
        "effectiveDegreesOfFreedom",
        "coverageFactor",
        "coverageDegreesOfFreedom",
        "expandedUncertainty",
        "budget",
        "secondOrder",
    ] {
        assert_eq!(staged.get(member), single.get(member), "{member}");
    }
    let diagnostics = |of: &J| {
        let J::Arr(items) = of.get("diagnostics").cloned().unwrap_or(J::Null) else {
            panic!()
        };
        items
    };
    assert_eq!(diagnostics(&staged), diagnostics(&single));
}

#[test]
fn a_quantity_less_itself_is_zero_with_no_uncertainty() {
    let joint = ok(
        r#"{"op":"model.evaluateJoint","input":{"quantities":{"x":{"estimate":"2","uncertainty":{"kind":"standard","standardUncertainty":"0.1"}}},"measurands":[{"name":"a","formula":"2*x"},{"name":"d","formula":"a-x-x"}],"coverageFactor":2}}"#,
    );
    assert_eq!(text(&joint, &["measurands", "1", "value"]), "0");
    assert_eq!(text(&joint, &["measurands", "1", "combinedVariance"]), "0");
    assert_eq!(text(&joint, &["covariance", "0", "1"]), "0");
    assert_eq!(
        joint
            .get("correlation")
            .and_then(|rows| match rows {
                J::Arr(rows) => rows.first(),
                _ => None,
            })
            .and_then(|row| match row {
                J::Arr(cells) => cells.get(1),
                _ => None,
            }),
        Some(&J::Null)
    );
}

#[test]
fn the_joint_reader_and_calculation_refuse_what_they_must() {
    let refused = |request: &str| {
        let response = call(request);
        let error = response.get("error").cloned().unwrap_or(J::Null);
        (
            error.get("code").and_then(J::str).unwrap_or("").to_owned(),
            error.get("path").and_then(J::str).unwrap_or("").to_owned(),
        )
    };
    let x = r#""x":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}"#;
    assert_eq!(
        refused(&format!(
            r#"{{"op":"model.evaluateJoint","input":{{"quantities":{{{x}}},"measurands":[{{"name":"a","formula":"b+x"}},{{"name":"b","formula":"x"}}],"coverageFactor":2}}}}"#
        )),
        (
            "ERR_UNKNOWN_IDENTIFIER".to_owned(),
            "input.measurands[0].formula".to_owned()
        )
    );
    assert_eq!(
        refused(&format!(
            r#"{{"op":"model.evaluateJoint","input":{{"quantities":{{{x}}},"measurands":[{{"name":"x","formula":"x"}}],"coverageFactor":2}}}}"#
        )),
        (
            "ERR_DUPLICATE_ITEM".to_owned(),
            "input.measurands[0].name".to_owned()
        )
    );
    assert_eq!(
        refused(&format!(
            r#"{{"op":"model.evaluateJoint","input":{{"quantities":{{{x},"y":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":1}}}}}},"measurands":[{{"name":"a","formula":"x"}}],"coverageFactor":2}}}}"#
        )),
        (
            "ERR_UNUSED_QUANTITY".to_owned(),
            "input.quantities.y".to_owned()
        )
    );
    assert_eq!(
        refused(
            r#"{"op":"model.evaluateJoint","input":{"quantities":{"x":{"estimate":1,"sensitivity":2,"uncertainty":{"kind":"standard","standardUncertainty":1}}},"measurands":[{"name":"a","formula":"x"}],"coverageFactor":2}}"#
        ),
        (
            "ERR_UNKNOWN_FIELD".to_owned(),
            "input.quantities.x.sensitivity".to_owned()
        )
    );
    // A chain that doubles at every stage is refused before it is built.
    let mut measurands = vec![r#"{"name":"m0","formula":"x"}"#.to_owned()];
    for i in 1..20 {
        measurands.push(format!(
            r#"{{"name":"m{i}","formula":"m{}+m{}"}}"#,
            i - 1,
            i - 1
        ));
    }
    assert_eq!(
        refused(&format!(
            r#"{{"op":"model.evaluateJoint","input":{{"quantities":{{{x}}},"measurands":[{}],"coverageFactor":2}}}}"#,
            measurands.join(",")
        )),
        (
            "ERR_FORMULA_LIMIT".to_owned(),
            "input.measurands[16].formula".to_owned()
        )
    );
    assert_eq!(
        refused(&format!(
            r#"{{"op":"model.evaluate","input":{{"formula":"q","quantities":{{{x},"q":{{"estimate":1,"degreesOfFreedom":3,"uncertainty":{{"kind":"influences","sensitivities":{{"x":1}}}}}}}},"coverageFactor":2}}}}"#
        )),
        (
            "ERR_UNKNOWN_FIELD".to_owned(),
            "input.quantities.q.degreesOfFreedom".to_owned()
        )
    );
    assert_eq!(
        refused(&format!(
            r#"{{"op":"model.evaluate","input":{{"formula":"q+p","quantities":{{{x},"p":{{"estimate":1,"uncertainty":{{"kind":"influences","sensitivities":{{"x":1}}}}}},"q":{{"estimate":1,"uncertainty":{{"kind":"influences","sensitivities":{{"p":1}}}}}}}},"coverageFactor":2}}}}"#
        )),
        (
            "ERR_DERIVED_QUANTITY".to_owned(),
            "input.quantities.q.uncertainty.sensitivities.p".to_owned()
        )
    );
    assert_eq!(
        refused(
            r#"{"op":"uncertainty.typeB","input":{"kind":"curvilinearTrapezoid","halfWidth":"0.1","limitHalfWidth":"0.2"}}"#
        ),
        (
            "ERR_OUT_OF_RANGE".to_owned(),
            "input.limitHalfWidth".to_owned()
        )
    );
    assert_eq!(
        refused(
            r#"{"op":"uncertainty.typeB","input":{"kind":"trapezoidal","halfWidth":"0.1","beta":"1.5"}}"#
        ),
        ("ERR_OUT_OF_RANGE".to_owned(), "input.beta".to_owned())
    );
    assert_eq!(
        refused(
            r#"{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":1,"uncertainty":{"kind":"typeA","standardDeviation":"0.1","averagedReadings":3}}},"coverageFactor":2}}"#
        ),
        (
            "ERR_MISSING_FIELD".to_owned(),
            "input.quantities.x.degreesOfFreedom".to_owned()
        )
    );
    assert_eq!(
        refused(
            r#"{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"uncertainty":{"kind":"typeA","observations":[1,2],"averagedReadings":3}}},"coverageFactor":2}}"#
        ),
        (
            "ERR_MISSING_FIELD".to_owned(),
            "input.quantities.x.estimate".to_owned()
        )
    );
}

#[test]
fn the_kurtosis_of_a_trapezoid_reaches_the_second_order_terms() {
    // x² with x trapezoidal: the term with i = j of SPEC 6 is ¼(κ − 1)
    // (∂²f/∂x²)² u⁴ = (κ − 1)·u⁴ for f'' = 2, so u₂² − u_c² = (κ − 1)u⁴; at
    // x = 0 the first order vanishes and u₂² = (κ − 1)u⁴.
    let second = |source: &str| {
        let result = ok(&format!(
            r#"{{"op":"model.evaluate","input":{{"formula":"x^2","quantities":{{"x":{{"estimate":0,"uncertainty":{source}}}}},"coverageFactor":2}}}}"#
        ));
        text(&result, &["secondOrder", "variance"]).to_owned()
    };
    // β = 0: triangular, κ = 12/5, u² = 1/6: (7/5)/36 = 0.0388889.
    assert_eq!(
        second(r#"{"kind":"trapezoidal","halfWidth":1,"beta":0}"#),
        second(r#"{"kind":"triangular","halfWidth":1}"#)
    );
    // d = 0: rectangular.
    assert_eq!(
        second(r#"{"kind":"curvilinearTrapezoid","halfWidth":1,"limitHalfWidth":0}"#),
        second(r#"{"kind":"rectangular","halfWidth":1}"#)
    );
    // β = 1/2: κ = 3 − (3/5)(1 + 6/4 + 1/16)/(5/4)² = 3 − (3/5)(41/16)(16/25) = 252/125;
    // u² = 5/24, so (κ − 1)u⁴ = (127/125)(25/576) = 127/2880 = 0.0440972.
    assert_eq!(
        second(r#"{"kind":"trapezoidal","halfWidth":1,"beta":"0.5"}"#),
        "0.0440972"
    );
    // d = a/2: μ₄ = (1 + 2/4 + 1/80)/5 = 121/400 and u² = 1/3 + 1/36 =
    // 13/36, so (κ − 1)u⁴ = μ₄ − u⁴ = 121/400 − 169/1296 = 0.172099.
    assert_eq!(
        second(r#"{"kind":"curvilinearTrapezoid","halfWidth":1,"limitHalfWidth":"0.5"}"#),
        "0.172099"
    );
}

#[test]
fn the_new_members_are_refused_where_they_conflict_or_are_missing() {
    let x = r#""x":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}"#;
    let cases = [
        (
            r#"{"op":"uncertainty.typeB","input":{"kind":"standard","standardUncertainty":"0.1","variance":"0.01"}}"#.to_owned(),
            "ERR_EXCLUSIVE_FIELDS",
            "input.variance",
        ),
        (
            r#"{"op":"uncertainty.typeB","input":{"kind":"standard","variance":"0.01","standardUncertainty":"0.1"}}"#.to_owned(),
            "ERR_EXCLUSIVE_FIELDS",
            "input.standardUncertainty",
        ),
        (
            r#"{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":1,"degreesOfFreedom":3,"uncertainty":{"kind":"typeA","observations":[1,2],"standardDeviation":"0.1","averagedReadings":2}}},"coverageFactor":2}}"#.to_owned(),
            "ERR_EXCLUSIVE_FIELDS",
            "input.quantities.x.uncertainty.standardDeviation",
        ),
        (
            r#"{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":1,"uncertainty":{"kind":"typeA"}}},"coverageFactor":2}}"#.to_owned(),
            "ERR_MISSING_ONE_OF",
            "input.quantities.x.uncertainty",
        ),
        (
            format!(r#"{{"op":"model.evaluate","input":{{"formula":"q","quantities":{{{x},"q":{{"estimate":1,"uncertainty":{{"kind":"influences","sensitivities":{{}}}}}}}},"coverageFactor":2}}}}"#),
            "ERR_TOO_FEW_ITEMS",
            "input.quantities.q.uncertainty.sensitivities",
        ),
        (
            format!(r#"{{"op":"model.evaluate","input":{{"formula":"q","quantities":{{{x},"q":{{"estimate":1,"uncertainty":{{"kind":"influences","sensitivities":{{"zz":1}}}}}}}},"coverageFactor":2}}}}"#),
            "ERR_UNKNOWN_SYMBOL",
            "input.quantities.q.uncertainty.sensitivities.zz",
        ),
        (
            format!(r#"{{"op":"model.evaluateJoint","input":{{"quantities":{{{x}}},"measurands":[],"coverageFactor":2}}}}"#),
            "ERR_TOO_FEW_ITEMS",
            "input.measurands",
        ),
        (
            format!(r#"{{"op":"model.evaluateJoint","input":{{"quantities":{{{x}}},"measurands":[{{"name":"a","formula":"x"}},{{"name":"a","formula":"2*x"}}],"coverageFactor":2}}}}"#),
            "ERR_DUPLICATE_ITEM",
            "input.measurands[1].name",
        ),
        // A stated result whose elementary quantity is a series of one
        // reading: refused where its mean is taken, at the series.
        (
            r#"{"op":"model.evaluate","input":{"formula":"q","quantities":{"t":{"uncertainty":{"kind":"typeA","observations":["1"]}},"q":{"estimate":1,"uncertainty":{"kind":"influences","sensitivities":{"t":2}}}},"coverageFactor":2}}"#.to_owned(),
            "ERR_TOO_FEW_ITEMS",
            "input.quantities.t.uncertainty.observations",
        ),
    ];
    for (request, code, path) in cases {
        let response = call(&request);
        let error = response.get("error").cloned().unwrap_or(J::Null);
        assert_eq!(
            (
                error.get("code").and_then(J::str),
                error.get("path").and_then(J::str)
            ),
            (Some(code), Some(path)),
            "{request}"
        );
    }
}

/// A stated result `y + c·(t − t̄)` whose elementary quantity is a Type A
/// series with no estimate takes the series' mean as `t̄`: the model is
/// the formula written out with that mean.
#[test]
fn a_stated_result_takes_a_series_mean_as_its_estimate() {
    let t = r#""t":{"uncertainty":{"kind":"typeA","observations":["1","2","3","6"]}}"#;
    let stated = ok(&format!(
        r#"{{"op":"model.evaluate","input":{{"formula":"q","quantities":{{{t},"q":{{"estimate":"10","uncertainty":{{"kind":"influences","sensitivities":{{"t":2}}}}}}}},"coverageFactor":2}}}}"#
    ));
    let written = ok(&format!(
        r#"{{"op":"model.evaluate","input":{{"formula":"10+2*(t-3)","quantities":{{{t}}},"coverageFactor":2}}}}"#
    ));
    // s² = 14/3 over 4 readings: u²(t) = 7/6, u²(q) = 4·7/6 = 14/3.
    assert_eq!(text(&stated, &["value"]), "10");
    assert_eq!(
        text(&stated, &["combinedVariance"]),
        "4.666666666666666666666666666666667"
    );
    for member in [
        "value",
        "combinedVariance",
        "effectiveDegreesOfFreedom",
        "expandedUncertainty",
    ] {
        assert_eq!(stated.get(member), written.get(member), "{member}");
    }
}

/// The measurands of one request share its one second-order work limit:
/// `sqrt` of a sum of 256 quantities needs 67 371 520 of the 80 million
/// units, so one such measurand is assessed and two are refused, at
/// `options.secondOrder`; without the assessment the two are answered.
#[test]
fn the_measurands_share_the_requests_second_order_work_limit() {
    let symbols: Vec<String> = (0..256).map(|index| format!("q{index}")).collect();
    let quantities = symbols
        .iter()
        .enumerate()
        .map(|(index, symbol)| {
            format!(
                r#""{symbol}":{{"estimate":"1.{index}","uncertainty":{{"kind":"standard","standardUncertainty":"0.001"}}}}"#
            )
        })
        .collect::<Vec<_>>()
        .join(",");
    let sum = balanced(&symbols);
    let request = |options: &str, count: usize| {
        let measurands = (0..count)
            .map(|index| format!(r#"{{"name":"m{index}","formula":"sqrt({sum})"}}"#))
            .collect::<Vec<_>>()
            .join(",");
        format!(
            r#"{{"op":"model.evaluateJoint","options":{{"formulaLimits":{{"maxExpressionLength":5000}}{options}}},"input":{{"quantities":{{{quantities}}},"measurands":[{measurands}],"coverageFactor":2}}}}"#
        )
    };
    let one = ok(&request("", 1));
    assert!(text(&one, &["measurands", "0", "secondOrder", "variance"]).len() > 1);
    let two = call(&request("", 2));
    let error = two.get("error").cloned().unwrap_or(J::Null);
    assert_eq!(
        (
            error.get("code").and_then(J::str),
            error.get("path").and_then(J::str)
        ),
        (Some("ERR_WORK_EXCEEDED"), Some("options.secondOrder"))
    );
    let without = ok(&request(r#","secondOrder":false"#, 2));
    assert!(!text(&without, &["measurands", "1", "combinedVariance"]).is_empty());
}

/// The sum of `terms` as a balanced tree, `(a+b)+(c+d)`: 256 terms are 9
/// levels deep, where the sum written in a row is 256.
fn balanced(terms: &[String]) -> String {
    match terms {
        [one] => one.clone(),
        _ => {
            let (left, right) = terms.split_at(terms.len() / 2);
            format!("({})+({})", balanced(left), balanced(right))
        }
    }
}
