//! The validation of clause 8 as contract 1.3 makes it (SPEC 7): δ formed
//! from the standard uncertainty of the result compared, decided exactly;
//! each endpoint's side and state decided before rounding; a run whose
//! moments do not exist still compared.

use crate::calc::monte_carlo::exact_tolerance;
use crate::calc::{BUILD, Engine};
use crate::protocol::handle;
use crate::real::{Exact, Work, to_text};

fn call(request: &str) -> String {
    handle(request.as_bytes(), &Engine::new(), &BUILD)
}

/// The text of member `name` inside the member `within` of a response.
fn member<'a>(response: &'a str, within: &str, name: &str) -> Option<&'a str> {
    let start = response.find(&format!(r#""{within}":"#))?;
    let rest = response.get(start..)?;
    let key = format!(r#""{name}":""#);
    let at = rest.find(&key)?;
    let value = rest.get(at + key.len()..)?;
    value.get(..value.find('"')?)
}

fn decimal(text: &str, work: &mut Work) -> Exact {
    let (digits, exponent) = match text.split_once('e') {
        Some((digits, exponent)) => (digits, exponent.parse::<i64>().unwrap()),
        None => (text, 0),
    };
    let (whole, fraction) = digits.split_once('.').unwrap_or((digits, ""));
    let numerator = crate::real::int::parse_digits(&format!("{whole}{fraction}"), work).unwrap();
    let scale = exponent - i64::try_from(fraction.len()).unwrap();
    let ten = crate::calc::convert::power_of_ten(scale, work).unwrap();
    Exact::integer(numerator).unwrap().mul(&ten, work).unwrap()
}

/// 7.9.2 decided exactly: the standard's own example (0.0754 at one digit
/// is 0.08, so δ = 0.005), and the boundary of a power of ten at two digits,
/// where 9.95 rounds (half up) to 10 and takes its exponent.
#[test]
fn delta_is_decided_exactly_at_the_boundary_of_a_power_of_ten() {
    let mut work = Work::new(1 << 30);
    for (u, ndig, delta) in [
        ("0.0754", 1, "0.005"),
        ("9.9", 2, "0.05"),
        ("9.949999999999999999999", 2, "0.05"),
        ("9.95", 2, "0.5"),
        ("9.96", 2, "0.5"),
        ("1", 2, "0.05"),
        ("2", 2, "0.05"),
        ("123", 4, "0.05"),
        ("1e-7", 1, "5E-8"),
        ("99.5", 2, "5"),
        ("0.000999", 3, "5E-7"),
    ] {
        let value = decimal(u, &mut work);
        let found = exact_tolerance(&value, ndig, &mut work).unwrap();
        assert_eq!(to_text(&found, &mut work).unwrap(), delta, "{u} at {ndig}");
    }
}

/// A Type A input of three readings is a t input with 2 degrees of freedom:
/// the run has no mean and no standard deviation, but u_c, U and the run's
/// interval endpoints (quantiles) exist, and the comparison is made with δ
/// of u_c. 1.2 gave no `againstGum` here.
#[test]
fn a_run_without_moments_is_still_compared_against_the_gum_result() {
    let response = call(
        r#"{"op":"model.evaluate","options":{"monteCarlo":{"kind":"fixed","trials":200000,"seed":11}},"input":{"formula":"a","quantities":{"a":{"uncertainty":{"kind":"typeA","observations":[10.1,10.3,10.2]}}},"coverageProbability":0.95,"degreesOfFreedomRule":"fractional"}}"#,
    );
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
    assert!(member(&response, "monteCarlo", "standardDeviation").is_none());
    assert!(member(&response, "monteCarlo", "mean").is_none());
    assert_eq!(member(&response, "againstGum", "deltaBasis"), Some("gum"));
    assert_eq!(member(&response, "againstGum", "delta"), Some("0.0005"));
    assert!(
        member(&response, "againstGum", "stateLow").is_some(),
        "{response}"
    );
    assert!(
        member(&response, "againstGum", "verdict").is_some(),
        "{response}"
    );
}

/// The direction of each endpoint, decided exactly where the six-digit
/// figures cannot show it: y = 10^11 with u = 1, so every endpoint of either
/// interval writes, to six digits, as `100000000000`. A fixed k of 3 against the run's 95 %
/// interval (k about 1.96) is longer at both ends (`outside`, conservative);
/// a fixed k of 1 is shorter at both (`inside`: it would understate U).
#[test]
fn the_side_of_each_endpoint_is_decided_where_the_figures_hide_it() {
    let request = |k: &str| {
        call(&format!(
            r#"{{"op":"model.evaluate","options":{{"monteCarlo":{{"kind":"fixed","trials":100000,"seed":5,"coverageProbability":0.95}}}},"input":{{"formula":"a","quantities":{{"a":{{"estimate":"100000000000","uncertainty":{{"kind":"standard","standardUncertainty":1}}}}}},"coverageFactor":{k}}}}}"#
        ))
    };
    let wide = request("3");
    assert_eq!(
        member(&wide, "symmetricInterval", "low"),
        Some("100000000000"),
        "{wide}"
    );
    assert_eq!(
        member(&wide, "againstGum", "sideLow"),
        Some("outside"),
        "{wide}"
    );
    assert_eq!(member(&wide, "againstGum", "sideHigh"), Some("outside"));
    assert_eq!(member(&wide, "againstGum", "stateLow"), Some("beyond"));
    assert_eq!(member(&wide, "againstGum", "verdict"), Some("notValidated"));
    let narrow = request("1");
    assert_eq!(
        member(&narrow, "againstGum", "sideLow"),
        Some("inside"),
        "{narrow}"
    );
    assert_eq!(member(&narrow, "againstGum", "sideHigh"), Some("inside"));
    assert_eq!(member(&narrow, "againstGum", "stateHigh"), Some("beyond"));
}

/// The basis of δ follows the result compared: u_c for the GUM interval,
/// u₂ for the second-order one, and the run's u(y) where the result's is
/// zero (x² at 0: u_c = 0, u₂ = √2·u²). The GUM interval is the point 0,
/// below the run's interval (a χ² of one degree of freedom): its low end is
/// outside the run's and its high end inside.
#[test]
fn delta_is_formed_from_the_result_compared_and_the_run_where_that_is_zero() {
    let response = call(
        r#"{"op":"model.evaluate","options":{"monteCarlo":{"kind":"fixed","trials":100000,"seed":3}},"input":{"formula":"a^2","quantities":{"a":{"estimate":0,"uncertainty":{"kind":"standard","standardUncertainty":1}}},"coverageProbability":0.95,"degreesOfFreedomRule":"fractional"}}"#,
    );
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
    assert_eq!(
        member(&response, "againstGum", "deltaBasis"),
        Some("monteCarlo"),
        "{response}"
    );
    assert_eq!(
        member(&response, "againstGum", "sideLow"),
        Some("outside"),
        "{response}"
    );
    assert_eq!(
        member(&response, "againstGum", "sideHigh"),
        Some("inside"),
        "{response}"
    );
    assert_eq!(
        member(&response, "againstSecondOrder", "deltaBasis"),
        Some("secondOrder"),
        "{response}"
    );
}

/// The text of a value to n significant digits (`convert::significant_text`)
/// is the correct rounding of the exact value, ties to even, and the decade
/// beneath it is decided exactly, also beyond the range of binary64.
#[test]
fn significant_digits_of_an_exact_value() {
    use crate::calc::convert::{decade, power_of_ten, significant_text};
    use crate::real::{NumberLimits, parse_decimal};
    let mut work = Work::default();
    let value =
        |text: &str| parse_decimal(text, &NumberLimits::DEFAULT, &mut Work::default()).unwrap();
    let cases = [
        ("0", 2, "0"),
        ("0.125", 2, "0.12"),
        ("0.135", 2, "0.14"),
        ("-0.125", 2, "-0.12"),
        ("-0.1251", 2, "-0.13"),
        ("99.95", 3, "100"),
        ("1234.5", 4, "1234"),
        ("1235.5", 4, "1236"),
        ("0.000999", 1, "0.001"),
    ];
    for (input, digits, expected) in cases {
        let text = significant_text(&value(input), digits, &mut work).unwrap();
        assert_eq!(text, expected, "{input} to {digits}");
    }
    for exponent in [-400_i64, -308, 0, 308, 400] {
        let power = power_of_ten(exponent, &mut work).unwrap();
        assert_eq!(decade(&power, &mut work).unwrap(), exponent);
        let below = power
            .sub(&power_of_ten(exponent - 40, &mut work).unwrap(), &mut work)
            .unwrap();
        assert_eq!(decade(&below, &mut work).unwrap(), exponent - 1);
        assert_eq!(
            decade(&below.neg(&mut work).unwrap(), &mut work).unwrap(),
            exponent - 1
        );
    }
    let third = Exact::from_i64(1)
        .div(&Exact::from_i64(3), &mut work)
        .unwrap();
    assert_eq!(significant_text(&third, 3, &mut work).unwrap(), "0.333");
    assert_eq!(to_text(&third, &mut work).unwrap().len(), 36);
}

/// The nearest binary64 number to an exact value (`convert::nearest_f64`),
/// which the validation's exact comparison and the second order read their
/// figures back through: ties to even, subnormals, the overflow to an
/// infinity of the right sign, and the round trip of `exact_of_f64`.
#[test]
fn the_nearest_binary64_number_to_an_exact_value() {
    use crate::calc::convert::{exact_of_f64, nearest_f64, power_of_ten};
    let mut work = Work::default();
    for value in [
        0.1,
        -2.5,
        f64::MAX,
        f64::MIN_POSITIVE,
        5.0e-324,
        -1.0e-310,
        1.0e300,
    ] {
        let exact = exact_of_f64(value, &mut work).unwrap();
        assert_eq!(nearest_f64(&exact).to_bits(), value.to_bits(), "{value}");
    }
    let huge = power_of_ten(400, &mut work).unwrap();
    assert_eq!(nearest_f64(&huge), f64::INFINITY);
    assert_eq!(
        nearest_f64(&huge.neg(&mut work).unwrap()),
        f64::NEG_INFINITY
    );
    let max = exact_of_f64(f64::MAX, &mut work).unwrap();
    let half_ulp = exact_of_f64(f64::from_bits((970 + 1023) << 52), &mut work).unwrap();
    let beyond = max.add(&half_ulp, &mut work).unwrap();
    assert_eq!(nearest_f64(&beyond), f64::INFINITY);
    let below = max
        .add(
            &half_ulp.div(&Exact::from_i64(2), &mut work).unwrap(),
            &mut work,
        )
        .unwrap();
    assert_eq!(nearest_f64(&below), f64::MAX);
    let one = Exact::one();
    let tie = one
        .add(
            &exact_of_f64(f64::EPSILON / 2.0, &mut work).unwrap(),
            &mut work,
        )
        .unwrap();
    assert_eq!(nearest_f64(&tie), 1.0);
    let tie_up = exact_of_f64(1.0 + f64::EPSILON, &mut work)
        .unwrap()
        .add(
            &exact_of_f64(f64::EPSILON / 2.0, &mut work).unwrap(),
            &mut work,
        )
        .unwrap();
    assert_eq!(nearest_f64(&tie_up), 1.0 + 2.0 * f64::EPSILON);
    assert!(exact_of_f64(f64::NAN, &mut work).is_err());
    assert!(exact_of_f64(f64::INFINITY, &mut work).is_err());
}

/// A run over a custom divisor (sampled as a Gaussian of its standard
/// uncertainty, SPEC 7) and a relationship written in the other order of
/// the quantities: the correlated rectangular quantity is drawn with a
/// normal marginal and named, the custom ones are not (they state no shape),
/// and both comparisons are made.
#[test]
fn a_custom_divisor_and_a_relationship_in_either_order() {
    let response = call(
        r#"{"op":"model.evaluate","options":{"monteCarlo":{"kind":"fixed","trials":100000,"seed":3}},"input":{"formula":"a + b + c","quantities":{"a":{"estimate":"1","uncertainty":{"kind":"custom","halfWidth":"0.3","divisor":"3"}},"b":{"estimate":"2","uncertainty":{"kind":"rectangular","halfWidth":"0.2"}},"c":{"estimate":"0","uncertainty":{"kind":"custom","halfWidth":"0.05","divisor":"2"}}},"relationships":[{"kind":"correlation","between":["b","a"],"value":"0.5"}],"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}"#,
    );
    let marginals = response
        .find(r#""code":"DIAG_MONTE_CARLO_NORMAL_MARGINALS""#)
        .and_then(|at| response.get(at..))
        .and_then(|rest| rest.get(..rest.find('}')?));
    assert!(
        marginals.is_some_and(|text| text.contains(r#""quantities":["b"]"#)),
        "{response}"
    );
    assert!(
        member(&response, "againstGum", "deltaBasis").is_some(),
        "{response}"
    );
    assert!(
        member(&response, "againstSecondOrder", "deltaBasis").is_some(),
        "{response}"
    );
}
