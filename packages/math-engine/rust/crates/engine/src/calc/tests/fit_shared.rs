//! `curve.fit` with observations that share influences (SPEC 4.5, contract
//! 1.4): EURAMET cg-18 C2.2 on example H1's data against exact fractions,
//! the uncorrelated limit equal to the weighted fit byte for byte, the
//! fitted values at the points, the parameters stated down to the shared
//! quantities, and the refusals. GTC's handling of correlated observations
//! is the differential `test/differential/gtc_fit.py`.

use crate::calc::{BUILD, Engine};
use crate::protocol::handle;

fn call(request: &str) -> String {
    handle(request.as_bytes(), &Engine::new(), &BUILD)
}

/// The value of the first `"name":"…"` member after `from`.
fn member<'a>(text: &'a str, from: usize, name: &str) -> &'a str {
    let key = format!("\"{name}\":\"");
    let start = text[from..].find(&key).unwrap() + from + key.len();
    let end = text[start..].find('"').unwrap() + start;
    &text[start..end]
}

/// The JSON of a member's value (an array or object), by bracket matching.
fn raw<'a>(text: &'a str, name: &str) -> &'a str {
    let key = format!("\"{name}\":");
    let start = text.find(&key).unwrap() + key.len();
    let bytes = text.as_bytes();
    let (open, close) = match bytes[start] {
        b'[' => (b'[', b']'),
        b'{' => (b'{', b'}'),
        _ => panic!("not a container: {name}"),
    };
    let mut depth = 0;
    for (offset, &byte) in bytes[start..].iter().enumerate() {
        if byte == open {
            depth += 1;
        } else if byte == close {
            depth -= 1;
            if depth == 0 {
                return &text[start..=start + offset];
            }
        }
    }
    panic!("unbalanced: {name}");
}

/// H1 (option 1, buoyancy by 7.1.2-5e, the table H1.4/A fits): the
/// indications, errors, u(I) and u(m_ref), a straight line through zero,
/// with U(e) = s sᵀ + diag(u²(I)) (C2.2-3a, C2.2-3b): one shared quantity
/// of unit variance with sensitivities u(m_ref).
const H1: &str = r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1,"intercept":false},"points":[{"x":"0","y":"0","standardUncertainty":"0.000118"},{"x":"50.0004","y":"0.0004","standardUncertainty":"0.000124","influences":{"reference":"0.000107"}},{"x":"100.0006","y":"0.0007","standardUncertainty":"0.000134","influences":{"reference":"0.000205"}},{"x":"150.0009","y":"0.0010","standardUncertainty":"0.000149","influences":{"reference":"0.000312"}},{"x":"220.0014","y":"0.0013","standardUncertainty":"0.000175","influences":{"reference":"0.000459"}}],"quantities":{"reference":{"estimate":"0","uncertainty":{"kind":"standard","standardUncertainty":"1"}}},"evaluateAt":["100"],"parameterNames":["a1"]}}"#;

/// The figures an independent computation gives in exact fractions, the
/// 5 × 5 covariance inverted whole (`h1_gls.py` of the dossier): a₁, u(a₁),
/// the observed chi-squared and u(E_appr) at 100 g. The weighted fit that
/// leaves the correlation out (H1.4/A's) gives a₁ = 6.7096·10⁻⁶ with
/// u(a₁) = 1.2416·10⁻⁶: the shared reference takes it to 2.151·10⁻⁶.
#[test]
fn cg_18_c2_2_on_h1_against_exact_fractions() {
    let response = call(H1);
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
    let parameters = raw(&response, "parameters");
    assert_eq!(
        member(parameters, 0, "value"),
        "0.000006425564185789341191619091055173721"
    );
    assert_eq!(
        member(parameters, 0, "standardUncertainty"),
        "0.000002151065799589720316397762374372413"
    );
    assert_eq!(
        member(&response, 0, "residualSumOfSquares"),
        "1.067278802293897524314097283540589"
    );
    let predictions = raw(&response, "predictions");
    assert_eq!(
        member(predictions, 0, "standardUncertainty"),
        "0.0002151065799589720316397762374372413"
    );
    // The parameter stated down to the shared quantity.
    let quantities = raw(&response, "quantities");
    assert!(quantities.contains(r#""reference":""#), "{quantities}");
    assert!(
        quantities.contains(r#""y5":{"estimate":"0.0013""#),
        "{quantities}"
    );
}

/// The same points with no influence, and with one of a shared quantity of
/// zero variance: the generalised fit has the weighted fit's exact values,
/// so every member the two share is the same text.
#[test]
fn the_uncorrelated_limit_is_the_weighted_fit_byte_for_byte() {
    let plain = r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":2},"points":[{"x":"1","y":"2.1","standardUncertainty":"0.1"},{"x":"2","y":"3.9","standardUncertainty":"0.2"},{"x":"3","y":"6.2","standardUncertainty":"0.1"},{"x":"4","y":"7.8","standardUncertainty":"0.3"},{"x":"5","y":"10.1","standardUncertainty":"0.1"}],"evaluateAt":["2.5","7"],"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}"#;
    let shared = plain
        .replace(
            r#""standardUncertainty":"0.1"}"#,
            r#""standardUncertainty":"0.1","influences":{"z":"3"}}"#,
        )
        .replace(
            r#""evaluateAt""#,
            r#""quantities":{"z":{"estimate":"0","uncertainty":{"kind":"standard","standardUncertainty":"0"}}},"evaluateAt""#,
        );
    let first = call(plain);
    let second = call(&shared);
    assert!(first.starts_with(r#"{"ok":true"#), "{first}");
    assert!(second.starts_with(r#"{"ok":true"#), "{second}");
    for name in [
        "parameters",
        "covariance",
        "correlation",
        "predictions",
        "fitted",
    ] {
        assert_eq!(raw(&first, name), raw(&second, name), "{name}");
    }
    for name in ["degreesOfFreedom", "residualSumOfSquares", "rSquared"] {
        assert_eq!(member(&first, 0, name), member(&second, 0, name), "{name}");
    }
}

/// The uncorrelated limit of a linear model, with and without its
/// intercept: the regressors are the basis, and the generalised fit has the
/// weighted fit's exact values.
#[test]
fn the_uncorrelated_limit_of_a_linear_model_is_the_weighted_fit_byte_for_byte() {
    for intercept in ["true", "false"] {
        let plain = format!(
            r#"{{"op":"curve.fit","input":{{"model":{{"kind":"linear","regressors":2,"intercept":{intercept}}},"points":[{{"regressors":["1","0.5"],"y":"2.1","standardUncertainty":"0.1"}},{{"regressors":["2","0.1"],"y":"3.9","standardUncertainty":"0.2"}},{{"regressors":["3","1.5"],"y":"6.2","standardUncertainty":"0.1"}},{{"regressors":["4","0.7"],"y":"7.8","standardUncertainty":"0.3"}},{{"regressors":["5","2.2"],"y":"10.1","standardUncertainty":"0.1"}}],"evaluateAtRegressors":[["2.5","1"]],"coverageFactor":"2"}}}}"#
        );
        let shared = plain
            .replace(
                r#""standardUncertainty":"0.1"}"#,
                r#""standardUncertainty":"0.1","influences":{"z":"3"}}"#,
            )
            .replace(
                r#""evaluateAtRegressors""#,
                r#""quantities":{"z":{"estimate":"0","uncertainty":{"kind":"standard","standardUncertainty":"0"}}},"evaluateAtRegressors""#,
            );
        let first = call(&plain);
        let second = call(&shared);
        assert!(first.starts_with(r#"{"ok":true"#), "{first}");
        assert!(second.starts_with(r#"{"ok":true"#), "{second}");
        for name in ["parameters", "covariance", "predictions", "fitted"] {
            assert_eq!(raw(&first, name), raw(&second, name), "{intercept} {name}");
        }
        assert_eq!(
            member(&first, 0, "residualSumOfSquares"),
            member(&second, 0, "residualSumOfSquares"),
            "{intercept}"
        );
    }
}

/// The fitted values at the points: φ(x_i)ᵀb, its standard uncertainty, the
/// residual, and the coverage the request states; worked by hand for a line
/// through (1, 1), (2, 3), (3, 2) by ordinary least squares: b = (1, 1/2),
/// ŷ = 3/2, 2, 5/2, residuals −1/2, 1, −1/2, σ̂² = 3/2, u²(ŷ₁) = σ̂²·5/6.
#[test]
fn the_fitted_values_at_the_points() {
    let response = call(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":1,"y":1},{"x":2,"y":3},{"x":3,"y":2}],"coverageFactor":"2"}}"#,
    );
    let fitted = raw(&response, "fitted");
    assert_eq!(
        fitted,
        r#"[{"value":"1.5","standardUncertainty":"1.118033988749894848204586834365638","residual":"-0.5","coverageFactor":"2","expandedUncertainty":"2.236067977499789696409173668731276"},{"value":"2","standardUncertainty":"0.707106781186547524400844362104849","residual":"1","coverageFactor":"2","expandedUncertainty":"1.414213562373095048801688724209698"},{"value":"2.5","standardUncertainty":"1.118033988749894848204586834365638","residual":"-0.5","coverageFactor":"2","expandedUncertainty":"2.236067977499789696409173668731276"}]"#
    );
}

/// A shared quantity of finite degrees of freedom gives each prediction its
/// own ν_eff: ν_shared·(u_c²/u_shared²)². Two points of own u = 0.1, a shared
/// offset of u = 0.1 with 4 degrees of freedom, a line: at x halfway the
/// prediction's variance is 0.1²/2 + 0.1², the shared part 0.1², so ν_eff =
/// 4·(1.5)² = 9.
#[test]
fn a_shared_quantity_of_finite_degrees_of_freedom() {
    let response = call(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":0,"y":1,"standardUncertainty":"0.1","influences":{"o":1}},{"x":2,"y":3,"standardUncertainty":"0.1","influences":{"o":1}}],"quantities":{"o":{"estimate":0,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"},"degreesOfFreedom":4}},"evaluateAt":["1"],"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}"#,
    );
    let predictions = raw(&response, "predictions");
    assert_eq!(member(predictions, 0, "coverageDegreesOfFreedom"), "9");
    assert_eq!(member(predictions, 0, "value"), "2");
}

/// Two shared quantities of finite degrees of freedom whose parts cancel:
/// equal uncertainties, a correlation of −1 and equal sensitivities on every
/// point, so the shared covariance C U Cᵀ is zero although each shared
/// quantity is uncertain. Every value read from the fit then has no shared
/// contribution, and its degrees of freedom are the own parts', infinite;
/// the fit is the weighted one.
#[test]
fn shared_parts_that_cancel_leave_infinite_degrees_of_freedom() {
    let response = call(
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":0,"y":1,"standardUncertainty":"0.1","influences":{"a":1,"b":1}},{"x":1,"y":2.1,"standardUncertainty":"0.1","influences":{"a":1,"b":1}},{"x":2,"y":3,"standardUncertainty":"0.1","influences":{"a":1,"b":1}}],"quantities":{"a":{"estimate":0,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"},"degreesOfFreedom":4},"b":{"estimate":0,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"},"degreesOfFreedom":6}},"relationships":[{"kind":"correlation","between":["a","b"],"value":"-1"}],"evaluateAt":["1"],"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}"#,
    );
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
    let predictions = raw(&response, "predictions");
    assert_eq!(
        member(predictions, 0, "coverageDegreesOfFreedom"),
        "Infinity"
    );
    let fitted = raw(&response, "fitted");
    assert_eq!(member(fitted, 0, "coverageDegreesOfFreedom"), "Infinity");
}

/// The fit as quantities of a later request is given while the
/// observations, the parameters and the shared quantities are at most 256
/// together, and omitted with `DIAG_FIT_QUANTITIES_OMITTED` above.
#[test]
fn the_stated_form_holds_at_most_256_quantities_with_the_shared_ones() {
    let request = |points: usize| {
        let body: Vec<String> = (0..points)
            .map(|i| {
                format!(
                    r#"{{"x":{i},"y":"{}.{}","standardUncertainty":"0.1","influences":{{"o":1}}}}"#,
                    2 * i + 1,
                    i % 7
                )
            })
            .collect();
        format!(
            r#"{{"op":"curve.fit","input":{{"model":{{"kind":"polynomial","degree":1}},"points":[{}],"quantities":{{"o":{{"estimate":0,"uncertainty":{{"kind":"standard","standardUncertainty":"0.1"}}}}}}}}}}"#,
            body.join(",")
        )
    };
    let within = call(&request(253));
    assert!(within.starts_with(r#"{"ok":true"#), "{within}");
    assert!(within.contains(r#""quantities":{"#), "253 + 2 + 1");
    assert!(!within.contains("DIAG_FIT_QUANTITIES_OMITTED"));
    let beyond = call(&request(254));
    assert!(beyond.starts_with(r#"{"ok":true"#), "{beyond}");
    assert!(!beyond.contains(r#""quantities":{"#), "254 + 2 + 1");
    assert!(
        beyond.contains(r#"{"code":"DIAG_FIT_QUANTITIES_OMITTED","severity":"info","params":{"points":"254","maximum":"253"}}"#),
        "{beyond}"
    );
}

#[test]
fn the_refusals_of_shared_influences() {
    let base = r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":0,"y":1,"standardUncertainty":"0.1","influences":{"o":1}},{"x":2,"y":3,"standardUncertainty":"0.1"}],"quantities":{"o":{"estimate":0,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"}}}}}"#;
    assert!(call(base).starts_with(r#"{"ok":true"#));
    let cases = [
        (
            base.replace(r#"{"o":1}"#, r#"{"p":1}"#),
            r#""code":"ERR_UNKNOWN_SYMBOL","path":"input.points[0].influences.p""#,
        ),
        (
            base.replace(r#","standardUncertainty":"0.1","influences""#, r#","influences""#)
                .replace(r#"{"x":2,"y":3,"standardUncertainty":"0.1"}"#, r#"{"x":2,"y":3}"#),
            r#""code":"ERR_MISSING_FIELD","path":"input.points[0].standardUncertainty""#,
        ),
        (
            base.replace(r#""quantities":{"o""#, r#""quantities":{"y1""#)
                .replace(r#"{"o":1}"#, r#"{"y1":1}"#),
            r#""code":"ERR_DUPLICATE_ITEM","path":"input.quantities.y1""#,
        ),
        (
            base.replace(
                r#""quantities":{"o":"#,
                r#""quantities":{"q":{"estimate":0,"uncertainty":{"kind":"standard","standardUncertainty":"1"}},"o":"#,
            ),
            r#""code":"ERR_UNUSED_QUANTITY","path":"input.quantities.q""#,
        ),
        (
            base.replace(r#""influences":{"o":1}"#, r#""influences":{}"#),
            r#""code":"ERR_TOO_FEW_ITEMS","path":"input.points[0].influences""#,
        ),
        (
            base.replace(
                r#""quantities":{"o":{"estimate":0,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"}}}"#,
                r#""quantities":{"o":{"estimate":0,"uncertainty":{"kind":"influences","sensitivities":{"t":"2"}}},"t":{"estimate":0,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"}}}"#,
            ),
            r#""code":"ERR_DERIVED_QUANTITY","path":"input.points[0].influences.o""#,
        ),
    ];
    for (request, expected) in cases {
        let response = call(&request);
        assert!(response.contains(expected), "{request}\n{response}");
    }
}
