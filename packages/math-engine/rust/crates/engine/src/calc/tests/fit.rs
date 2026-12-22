//! `curve.fit` (SPEC 4.5): NIST's Statistical Reference Datasets for linear
//! regression to every certified digit, GUM H.3, fits worked by hand in
//! exact fractions, and the refusals.
//!
//! The eleven StRD files (`strd/*.dat`, from itl.nist.gov/div898/strd, a
//! work of the U.S. Government) are read as NIST wrote them: the model from
//! the set's name, the data from the line after `Data:`, the certified
//! values from the table `Certified Regression Statistics`. Each certified
//! value (15 significant digits, NIST's own) is compared with the engine's
//! 34-digit value rounded to the certified number of digits, half to even:
//! the parameters, their standard deviations, the residual standard
//! deviation and R².

use crate::calc::{BUILD, Engine};
use crate::protocol::handle;

fn call(request: &str) -> String {
    handle(request.as_bytes(), &Engine::new(), &BUILD)
}

/// A token of a StRD file as JSON number text (`.5` is `0.5`, `-.5` is
/// `-0.5`, `760.` is `760`, a leading `+` dropped).
fn json_number(token: &str) -> String {
    let token = token.trim_start_matches('+').trim_end_matches('.');
    if let Some(rest) = token.strip_prefix("-.") {
        format!("\"-0.{rest}\"")
    } else if let Some(rest) = token.strip_prefix('.') {
        format!("\"0.{rest}\"")
    } else {
        format!("\"{token}\"")
    }
}

/// `text` (decimal, possibly with an exponent) rounded to `digits`
/// significant digits, half to even, as a digit string and the exponent of
/// its leading digit; exact decimal arithmetic on strings.
fn rounded(text: &str, digits: usize) -> (String, i64) {
    let (mantissa, exponent) = match text.split_once(['E', 'e']) {
        Some((m, e)) => (m, e.parse::<i64>().unwrap()),
        None => (text, 0),
    };
    let negative = mantissa.starts_with('-');
    let mantissa = mantissa.trim_start_matches(['-', '+']);
    let (whole, fraction) = mantissa.split_once('.').unwrap_or((mantissa, ""));
    let all: String = format!("{whole}{fraction}");
    let leading_zeros = all.len() - all.trim_start_matches('0').len();
    let significant: Vec<u8> = all
        .trim_start_matches('0')
        .bytes()
        .map(|b| b - b'0')
        .collect();
    if significant.is_empty() {
        // Zero, however many zeros it is written with (Wampler1 is an exact
        // fit: its certified deviations are 0.000000000000000).
        return ("0".to_owned(), 0);
    }
    let lead =
        i64::try_from(whole.len()).unwrap() - i64::try_from(leading_zeros).unwrap() - 1 + exponent;
    let mut kept: Vec<u8> = significant.iter().take(digits).copied().collect();
    while kept.len() < digits {
        kept.push(0);
    }
    let rest: Vec<u8> = significant.iter().skip(digits).copied().collect();
    let first = rest.first().copied().unwrap_or(0);
    let beyond = rest.iter().skip(1).any(|d| *d != 0);
    let up = first > 5 || (first == 5 && (beyond || kept.last().is_some_and(|d| d % 2 == 1)));
    let mut lead = lead;
    if up {
        let mut index = kept.len();
        loop {
            if index == 0 {
                kept.insert(0, 1);
                kept.pop();
                lead += 1;
                break;
            }
            index -= 1;
            if kept[index] == 9 {
                kept[index] = 0;
            } else {
                kept[index] += 1;
                break;
            }
        }
    }
    let sign = if negative { "-" } else { "" };
    (
        format!(
            "{sign}{}",
            kept.iter()
                .map(|d| char::from(b'0' + d))
                .collect::<String>()
        ),
        lead,
    )
}

fn significant_digits(text: &str) -> usize {
    let mantissa = text.split(['E', 'e']).next().unwrap();
    let digits: String = mantissa.chars().filter(char::is_ascii_digit).collect();
    digits.trim_start_matches('0').len().max(1)
}

/// The text of member `name` of the JSON object `within` (the first after
/// `from`).
fn member<'a>(text: &'a str, from: usize, name: &str) -> Option<&'a str> {
    let rest = text.get(from..)?;
    let key = format!(r#""{name}":""#);
    let at = rest.find(&key)?;
    let value = rest.get(at + key.len()..)?;
    value.get(..value.find('"')?)
}

struct Certified {
    parameters: Vec<(String, String)>,
    residual_sd: String,
    r_squared: String,
    rows: Vec<Vec<String>>,
}

fn read(text: &str) -> Certified {
    let lines: Vec<&str> = text
        .lines()
        .map(|line| line.trim_end_matches('\r'))
        .collect();
    let mut parameters = Vec::new();
    let mut residual_sd = String::new();
    let mut r_squared = String::new();
    let mut data = None;
    for (index, line) in lines.iter().enumerate() {
        let fields: Vec<&str> = line.split_whitespace().collect();
        if fields.len() == 3 && fields[0].starts_with('B') && fields[0][1..].parse::<u32>().is_ok()
        {
            parameters.push((fields[1].to_owned(), fields[2].to_owned()));
        }
        if line.trim_start().starts_with("Standard Deviation")
            && lines[index - 1].contains("Residual")
        {
            residual_sd = fields.last().unwrap().to_string();
        }
        if line.trim_start().starts_with("R-Squared") {
            r_squared = fields.last().unwrap().to_string();
        }
        if line.starts_with("Data:") {
            data = Some(index + 1);
        }
    }
    let rows = lines[data.unwrap()..]
        .iter()
        .filter(|line| !line.trim().is_empty())
        .map(|line| line.split_whitespace().map(json_number).collect())
        .collect();
    Certified {
        parameters,
        residual_sd,
        r_squared,
        rows,
    }
}

fn check(name: &str, text: &str, model: &str, linear: bool) -> usize {
    let set = read(text);
    let points: Vec<String> = set
        .rows
        .iter()
        .map(|row| {
            if linear {
                format!(
                    r#"{{"regressors":[{}],"y":{}}}"#,
                    row[1..].join(","),
                    row[0]
                )
            } else {
                format!(r#"{{"x":{},"y":{}}}"#, row[1], row[0])
            }
        })
        .collect();
    let request = format!(
        r#"{{"op":"curve.fit","input":{{"model":{model},"points":[{}]}}}}"#,
        points.join(",")
    );
    let response = call(&request);
    assert!(response.starts_with(r#"{"ok":true"#), "{name}: {response}");
    let mut checked = 0;
    let mut from = response.find(r#""parameters""#).unwrap();
    for (value, deviation) in &set.parameters {
        let at = from + response[from..].find(r#""value""#).unwrap();
        for (certified, field) in [(value, "value"), (deviation, "standardUncertainty")] {
            let found = member(&response, at, field).unwrap();
            let digits = significant_digits(certified);
            assert_eq!(
                rounded(found, digits),
                rounded(certified, digits),
                "{name} {field}: {found} against {certified}"
            );
            checked += 1;
        }
        from = at + 1;
    }
    for (certified, field) in [
        (&set.residual_sd, "residualStandardDeviation"),
        (&set.r_squared, "rSquared"),
    ] {
        let found = member(&response, 0, field).unwrap();
        let digits = significant_digits(certified);
        assert_eq!(
            rounded(found, digits),
            rounded(certified, digits),
            "{name} {field}: {found} against {certified}"
        );
        checked += 1;
    }
    checked
}

#[test]
fn nist_strd_linear_regression_to_every_certified_digit() {
    let polynomial = |degree: u32, intercept: bool| {
        format!(r#"{{"kind":"polynomial","degree":{degree},"intercept":{intercept}}}"#)
    };
    let sets: [(&str, &str, String, bool); 11] = [
        (
            "Norris",
            include_str!("strd/Norris.dat"),
            polynomial(1, true),
            false,
        ),
        (
            "Pontius",
            include_str!("strd/Pontius.dat"),
            polynomial(2, true),
            false,
        ),
        (
            "NoInt1",
            include_str!("strd/NoInt1.dat"),
            polynomial(1, false),
            false,
        ),
        (
            "NoInt2",
            include_str!("strd/NoInt2.dat"),
            polynomial(1, false),
            false,
        ),
        (
            "Filip",
            include_str!("strd/Filip.dat"),
            polynomial(10, true),
            false,
        ),
        (
            "Longley",
            include_str!("strd/Longley.dat"),
            r#"{"kind":"linear","regressors":6}"#.to_owned(),
            true,
        ),
        (
            "Wampler1",
            include_str!("strd/Wampler1.dat"),
            polynomial(5, true),
            false,
        ),
        (
            "Wampler2",
            include_str!("strd/Wampler2.dat"),
            polynomial(5, true),
            false,
        ),
        (
            "Wampler3",
            include_str!("strd/Wampler3.dat"),
            polynomial(5, true),
            false,
        ),
        (
            "Wampler4",
            include_str!("strd/Wampler4.dat"),
            polynomial(5, true),
            false,
        ),
        (
            "Wampler5",
            include_str!("strd/Wampler5.dat"),
            polynomial(5, true),
            false,
        ),
    ];
    let mut total = 0;
    for (name, text, model, linear) in &sets {
        total += check(name, text, model, *linear);
    }
    // 2·(2 + 3 + 1 + 1 + 11 + 7 + 6·5) parameters' values and deviations,
    // and a residual standard deviation and an R² per set.
    assert_eq!(total, 2 * 55 + 2 * 11);
}

const H3: &str = r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1,"center":"20"},"points":[{"x":"21.521","y":"-0.171"},{"x":"22.012","y":"-0.169"},{"x":"22.512","y":"-0.166"},{"x":"23.003","y":"-0.159"},{"x":"23.507","y":"-0.164"},{"x":"23.999","y":"-0.165"},{"x":"24.513","y":"-0.156"},{"x":"25.002","y":"-0.157"},{"x":"25.503","y":"-0.159"},{"x":"26.010","y":"-0.161"},{"x":"26.511","y":"-0.160"}],"evaluateAt":["30"],"coverageProbability":"0.95","degreesOfFreedomRule":"truncated","parameterNames":["y1","y2"],"observationPrefix":"b"}}"#;

/// GUM H.3, the calibration of a thermometer (Table H.6, t₀ = 20 °C): y1 =
/// −0,171 2 °C, s(y1) = 0,002 9 °C, y2 = 0,002 18, s(y2) = 0,000 67, r(y1,
/// y2) = −0,930, s = 0,003 5 °C; at 30 °C the correction −0,149 4 °C with
/// u_c = 0,004 1 °C (u_c² = 17,1·10⁻⁶ °C²) and ν = 9. Each printed figure is
/// the engine's rounded to its printed digits.
#[test]
fn gum_h3_thermometer() {
    let response = call(H3);
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
    let figure = |name: &str, nth: usize| -> String {
        let mut from = 0;
        for _ in 0..nth {
            from += response[from..].find(&format!(r#""{name}""#)).unwrap() + 1;
        }
        member(&response, from - 1, name).unwrap().to_owned()
    };
    let digits = |text: &str, d: usize| rounded(text, d);
    assert_eq!(digits(&figure("value", 1), 4), rounded("-0.1712", 4));
    assert_eq!(
        digits(&figure("standardUncertainty", 1), 2),
        rounded("0.0029", 2)
    );
    assert_eq!(digits(&figure("value", 2), 3), rounded("0.00218", 3));
    assert_eq!(
        digits(&figure("standardUncertainty", 2), 2),
        rounded("0.00067", 2)
    );
    assert!(response.contains(r#""-0.9304296030934458805125824301038921""#));
    assert_eq!(
        digits(
            member(&response, 0, "residualStandardDeviation").unwrap(),
            2
        ),
        rounded("0.0035", 2)
    );
    let prediction = response.find(r#""predictions""#).unwrap();
    assert_eq!(
        digits(member(&response, prediction, "value").unwrap(), 4),
        rounded("-0.1494", 4)
    );
    let u = member(&response, prediction, "standardUncertainty").unwrap();
    assert_eq!(digits(u, 2), rounded("0.0041", 2));
    assert_eq!(
        member(&response, prediction, "coverageDegreesOfFreedom"),
        Some("9")
    );
    assert!(response.contains(r#""degreesOfFreedom":"9""#));
}

/// The points (0, 1), (1, 3), (2, 4), by hand: N = [3 3; 3 5], det 6,
/// N⁻¹ = [5/6 −1/2; −1/2 1/2]; b1 = 3/2, b0 = 7/6; the residuals −1/6, 1/3,
/// −1/6, so RSS = 1/6 and, from the residuals (ν = 1), σ̂² = 1/6 and the
/// covariance [5/36 −1/12; −1/12 1/12]; r = −√(3/5). With u(y) = 1/2 stated
/// for each point the weights are 4: the parameters are the same, the
/// covariance is N⁻¹/4 = [5/24 −1/8; −1/8 1/8], χ² = 4·RSS = 2/3 and ν is
/// infinite. At x = 3: 7/6 + 9/2 = 17/3, with u² = (1, 3)ᵀC(1, 3): 5/36 −
/// 6/12 + 9/12 = 7/18 from the residuals. The roots by mpmath at 50 digits.
#[test]
fn a_fit_worked_by_hand_in_exact_fractions() {
    let residuals = call(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":0,"y":1},{"x":1,"y":3},{"x":2,"y":4}],"evaluateAt":[3]}}"#,
    );
    for expected in [
        r#""value":"1.166666666666666666666666666666667""#,
        r#""value":"1.5""#,
        r#""covariance":[["0.1388888888888888888888888888888889","-0.08333333333333333333333333333333333"],["-0.08333333333333333333333333333333333","0.08333333333333333333333333333333333"]]"#,
        r#""-0.7745966692414833770358530799564799""#,
        r#""standardUncertainty":"0.6236095644623235642639581220527582""#,
        r#""residualSumOfSquares":"0.1666666666666666666666666666666667""#,
        r#""degreesOfFreedom":"1""#,
        r#""value":"5.666666666666666666666666666666667""#,
        r#""rSquared":"0.9642857142857142857142857142857143""#,
    ] {
        assert!(residuals.contains(expected), "{expected}\n{residuals}");
    }
    let stated = call(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":0,"y":1,"standardUncertainty":"0.5"},{"x":1,"y":3,"standardUncertainty":"0.5"},{"x":2,"y":4,"standardUncertainty":"0.5"}]}}"#,
    );
    for expected in [
        r#""value":"1.5""#,
        r#""covariance":[["0.2083333333333333333333333333333333","-0.125"],["-0.125","0.125"]]"#,
        r#""residualSumOfSquares":"0.6666666666666666666666666666666667""#,
        r#""degreesOfFreedom":"Infinity""#,
        r#""residualDegreesOfFreedom":"1""#,
    ] {
        assert!(stated.contains(expected), "{expected}\n{stated}");
    }
    assert!(!stated.contains("residualStandardDeviation"));
    assert!(!stated.contains("DIAG_FIT_SHARED_DEGREES_OF_FREEDOM"));
}

/// The fit's `quantities`, merged into a later request, give back the
/// fitted value and its uncertainty at a point (here GUM H.3 at 30 °C,
/// written as the stated parameters' formula y1 + y2·(30 − 20)), to the
/// digits the stated form carries (34 for each sensitivity).
#[test]
fn the_fit_as_quantities_gives_back_its_prediction() {
    let response = call(H3);
    let start = response.find(r#""quantities":"#).unwrap() + r#""quantities":"#.len();
    let mut depth = 0;
    let mut end = start;
    for (offset, byte) in response[start..].bytes().enumerate() {
        match byte {
            b'{' => depth += 1,
            b'}' => {
                depth -= 1;
                if depth == 0 {
                    end = start + offset + 1;
                    break;
                }
            }
            _ => {}
        }
    }
    let quantities = &response[start..end];
    let later = call(&format!(
        r#"{{"op":"model.evaluate","options":{{"secondOrder":false}},"input":{{"formula":"y1 + y2*(30 - 20)","quantities":{quantities},"coverageFactor":1}}}}"#
    ));
    assert!(later.starts_with(r#"{"ok":true"#), "{later}");
    let value = member(&later, 0, "value").unwrap();
    let u = member(&later, 0, "combinedStandardUncertainty").unwrap();
    assert_eq!(
        rounded(value, 30),
        rounded("-0.1493768127324771973366758190878038", 30)
    );
    assert_eq!(
        rounded(u, 30),
        rounded("0.004138595752854947411703726838398797", 30)
    );
}

#[test]
fn the_refusals_of_a_fit() {
    let refused = |request: &str, code: &str, path: &str| {
        let response = call(request);
        assert!(
            response.contains(&format!(r#""code":"{code}","path":"{path}""#)),
            "{code} at {path}: {response}"
        );
    };
    refused(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":1,"y":1},{"x":2,"y":2}]}}"#,
        "ERR_TOO_FEW_ITEMS",
        "input.points",
    );
    refused(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":1,"y":1},{"x":1,"y":2},{"x":1,"y":3}]}}"#,
        "ERR_SINGULAR_DESIGN",
        "input.points",
    );
    refused(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":1,"y":1,"weight":2},{"x":2,"y":2},{"x":3,"y":2,"weight":1}]}}"#,
        "ERR_MISSING_FIELD",
        "input.points[1].weight",
    );
    refused(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":1,"y":1,"weight":2,"standardUncertainty":1}]}}"#,
        "ERR_EXCLUSIVE_FIELDS",
        "input.points[0].standardUncertainty",
    );
    refused(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":1,"y":1,"xUncertainty":1}]}}"#,
        "ERR_UNKNOWN_FIELD",
        "input.points[0].xUncertainty",
    );
    refused(
        r#"{"op":"curve.fit","input":{"model":{"kind":"linear","regressors":2},"points":[{"regressors":[1,2],"y":1},{"regressors":[1],"y":1},{"regressors":[3,4],"y":2},{"regressors":[5,1],"y":2}]}}"#,
        "ERR_TOO_FEW_ITEMS",
        "input.points[1].regressors",
    );
    refused(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":0,"intercept":false},"points":[{"x":1,"y":1},{"x":2,"y":2}]}}"#,
        "ERR_OUT_OF_RANGE",
        "input.model.degree",
    );
    refused(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":1,"y":1},{"x":2,"y":2},{"x":3,"y":2}],"parameterNames":["a","y2"]}}"#,
        "ERR_DUPLICATE_ITEM",
        "input.parameterNames[1]",
    );
}

/// Weights that are all 1 are the unweighted fit, one input; spelling and
/// member order do not change the input fingerprint.
#[test]
fn unit_weights_are_the_unweighted_fit() {
    let fingerprint = |request: &str| {
        let response = call(request);
        member(&response, 0, "inputFingerprint").unwrap().to_owned()
    };
    let plain = fingerprint(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":1,"y":1},{"x":2,"y":2},{"x":3,"y":2}]}}"#,
    );
    let ones = fingerprint(
        r#"{"op":"curve.fit","input":{"points":[{"y":"1.0","x":1,"weight":1},{"x":"2","y":2,"weight":"1.00"},{"x":3,"y":2,"weight":1}],"model":{"degree":1,"kind":"polynomial","intercept":true,"center":0}}}"#,
    );
    assert_eq!(plain, ones);
}

/// A prediction at a point whose terms have denominators that do not divide
/// one another once reduced (0.5 and 0.2 are 1/2 and 1/5): found by the
/// oracle's generated fits (`fit-00294`), where 1.3.0's first common
/// denominator, the largest, was not one.
#[test]
fn a_prediction_whose_terms_reduce_to_coprime_denominators() {
    let response = call(
        r#"{"op":"curve.fit","input":{"model":{"kind":"linear","regressors":2},"points":[{"regressors":[1,0],"y":1},{"regressors":[0,1],"y":2},{"regressors":[1,1],"y":3},{"regressors":[2,1],"y":"4.5"}],"evaluateAtRegressors":[["0.5","0.2"]]}}"#,
    );
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
}
