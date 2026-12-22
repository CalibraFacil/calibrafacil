//! The second-order assessment of correlated inputs (SPEC 6, contract 1.3):
//! the inputs taken as jointly normal, whitened by the Cholesky factor of
//! their covariance matrix (`second_order::whiten`).

use crate::calc::{BUILD, Engine};
use crate::protocol::handle;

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

fn product(correlation: &str) -> String {
    call(&format!(
        r#"{{"op":"model.evaluate","input":{{"formula":"x*y","quantities":{{"x":{{"estimate":2,"uncertainty":{{"kind":"standard","standardUncertainty":"0.5"}}}},"y":{{"estimate":3,"uncertainty":{{"kind":"standard","standardUncertainty":"0.25"}}}}}},"relationships":[{{"kind":"correlation","between":["x","y"],"value":"{correlation}"}}],"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#
    ))
}

/// The product of two jointly normal inputs has, exactly (Isserlis; the
/// third derivatives are zero, so the second-order terms are the whole
/// story): E[XY] = x y + ρ σx σy and Var[XY] = x² σy² + y² σx² + 2 x y ρ σx
/// σy + σx² σy² (1 + ρ²). At x = 2, y = 3, σx = 1/2, σy = 1/4: with ρ = 1/2
/// the shift is 1/16 and Var = 1/4 + 9/4 + 3/4 + (1/64)(5/4) = 3.26953125,
/// u_c² = 3.25; with ρ = −1/2 the shift is −1/16 and Var = 1.76953125,
/// u_c² = 1.75. Values by hand, exact in binary64; written to 6 digits.
#[test]
fn the_product_of_correlated_normal_inputs_is_exact() {
    for (correlation, shift, variance) in
        [("0.5", "0.0625", "3.26953"), ("-0.5", "-0.0625", "1.76953")]
    {
        let response = product(correlation);
        assert!(response.starts_with(r#"{"ok":true"#), "{response}");
        assert_eq!(
            member(&response, "secondOrder", "estimateShift"),
            Some(shift),
            "{response}"
        );
        assert_eq!(
            member(&response, "secondOrder", "variance"),
            Some(variance),
            "{response}"
        );
    }
}

/// Correlated inputs whose own distributions are not normal are taken as
/// normal by the assessment and named; independent ones keep their
/// kurtosis.
#[test]
fn correlated_inputs_of_other_shapes_are_named_as_taken_normal() {
    let response = call(
        r#"{"op":"model.evaluate","input":{"formula":"a*b + c^2","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"rectangular","halfWidth":"0.1"}},"b":{"estimate":2,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"}},"c":{"estimate":1,"uncertainty":{"kind":"rectangular","halfWidth":"0.1"}}},"relationships":[{"kind":"correlation","between":["a","b"],"value":"0.3"}],"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}"#,
    );
    assert!(response.contains(r#"{"code":"DIAG_SECOND_ORDER_CORRELATED_INPUTS","severity":"info","params":{"count":"1","quantities":["a"]}}"#), "{response}");
    assert!(
        member(&response, "secondOrder", "variance").is_some(),
        "{response}"
    );
}

/// Two inputs fully correlated with exact covariances factor exactly (the
/// second pivot is an exact zero): with r = 1 and equal estimates and
/// uncertainties, x² + y² is 2X² with X ~ N(1, 0.01), whose shift is 2u² =
/// 0.02 and whose variance is 4·(4x²u² + 2u⁴) = 0.1608 (by hand).
#[test]
fn two_fully_correlated_inputs_factor_exactly() {
    let response = call(
        r#"{"op":"model.evaluate","input":{"formula":"x^2 + y^2","quantities":{"x":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"}},"y":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"}}},"relationships":[{"kind":"correlation","between":["x","y"],"value":1}],"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}"#,
    );
    assert_eq!(
        member(&response, "secondOrder", "estimateShift"),
        Some("0.02"),
        "{response}"
    );
    assert_eq!(
        member(&response, "secondOrder", "variance"),
        Some("0.1608"),
        "{response}"
    );
}

/// The factor of a correlated group carries a relative allowance of
/// 2·10⁻³⁰ on each variance (SPEC 6), not more: the figures of a correlated
/// model (generated case 17 of the oracle's corpus, whose increase of the
/// uncertainty is 8.8·10⁻¹⁷) are written to the digits their bounds allow,
/// six here, which a wider allowance would cut.
#[test]
fn the_allowance_of_the_factor_does_not_coarsen_the_figures() {
    let response = call(
        r#"{"op":"model.evaluate","options":{},"input":{"formula":"(((((-(3/x4))*x1)-x2)*x3)+x5)","quantities":{"x1":{"estimate":"5.2e6","uncertainty":{"kind":"standard","standardUncertainty":"0.9e-6"}},"x2":{"estimate":650137921.2345514,"uncertainty":{"kind":"standard","standardUncertainty":8.64}},"x3":{"estimate":"-8294e1","uncertainty":{"kind":"standard","standardUncertainty":"6794906528e-6"}},"x4":{"estimate":62115.9414668255,"uncertainty":{"kind":"triangular","halfWidth":"475e-6"}},"x5":{"uncertainty":{"kind":"typeA","observations":["55.396616000000","55.411952000000","55.390154000000","55.390820000000","55.389812000000","55.421690000000"]}}},"relationships":[{"kind":"correlation","between":["x2","x5"],"value":"0.12"},{"kind":"correlation","between":["x3","x4"],"value":0.2},{"kind":"covariance","between":["x1","x3"],"value":"-2.202e-03"},{"kind":"covariance","between":["x2","x4"],"value":"3.016e-04"},{"kind":"covariance","between":["x4","x5"],"value":-6.727e-07}],"coverageProbability":0.95,"degreesOfFreedomRule":"truncated"}}"#,
    );
    assert_eq!(
        member(&response, "secondOrder", "relativeIncrease"),
        Some("8.83052E-17"),
        "{response}"
    );
    assert_eq!(
        member(&response, "secondOrder", "estimateShift"),
        Some("0.0010656")
    );
}
