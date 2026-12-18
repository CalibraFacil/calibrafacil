use super::*;
use crate::engine::options::normalize_engine_options;
use crate::numeric::decimal::arithmetic_work_spent;
use crate::value::tjson::decode_text;

fn options(text: &str) -> NormalizedCalculationEngineOptions {
    normalize_engine_options(Some(&decode_text(text).unwrap())).unwrap()
}

fn error_code<T>(result: Result<T, Failure>) -> Option<&'static str> {
    match result {
        Err(Failure::Engine(error)) => Some(error.code.as_str()),
        _ => None,
    }
}

const WIDE: &str = r#"{"maxAstNodes":4000,"maxExpressionLength":20000,"maxAstDepth":500,"maxSignificantDigits":500,"maxNumericInputLength":600"#;

fn product_of_200() -> (String, JsValue) {
    let names: Vec<String> = (0..200).map(|index| format!("q{index}")).collect();
    let inputs = JsValue::object(
        names
            .iter()
            .enumerate()
            .map(|(index, name)| {
                (
                    name.clone(),
                    JsValue::from(format!("1.0147036925814703692581{}", index % 10)),
                )
            })
            .collect(),
    );
    (names.join(" * "), inputs)
}

/// The product of 200 inputs of 25 digits: in decimal mode the evaluation
/// runs in a budget and exceeds it; in number mode none is opened, and the
/// product is the reference's (tsx: 18.52883702582247 and its fingerprint).
#[test]
fn the_budget_is_the_decimal_modes_alone() {
    let (formula, inputs) = product_of_200();
    let decimal = compile_formula_text(
        &formula,
        &options(&format!(r#"{WIDE},"numericMode":"decimal"}}"#)),
        &CompileFormulaOptions::default(),
    )
    .unwrap();
    assert_eq!(
        error_code(decimal.evaluate(&inputs, None)),
        Some("ERR_ARITHMETIC_WORK_EXCEEDED")
    );
    assert_eq!(arithmetic_work_spent(), None);
    let number = compile_formula_text(
        &formula,
        &options(&format!(r#"{WIDE},"numericMode":"number"}}"#)),
        &CompileFormulaOptions::default(),
    )
    .unwrap();
    let result = number.evaluate(&inputs, None).unwrap();
    assert_eq!(result.value_text, "18.52883702582247");
    assert_eq!(
        result.calculation_fingerprint,
        "sha256:8e3779d9b81908b2e4221bc07ce90b78aaf35206fa6cf6020c36fe56a1844329"
    );
}

/// Compiling opens no budget: inside one opened by the caller (the
/// measurement model), parsing the literals is charged to it; an evaluation
/// inside it shares it.
#[test]
fn compiling_is_charged_to_the_callers_budget() {
    let engine_options = options("{}");
    let spent = with_arithmetic_budget(|| {
        let compiled = compile_formula_text(
            "x * 2.5 + 1",
            &engine_options,
            &CompileFormulaOptions::default(),
        )
        .unwrap();
        let after_compile = arithmetic_work_spent().unwrap();
        compiled
            .evaluate(&decode_text(r#"{"x":"2"}"#).unwrap(), None)
            .unwrap();
        (after_compile, arithmetic_work_spent().unwrap())
    });
    // Two literals, each parsed three times (formatted, normalized, fingerprinted).
    assert_eq!(spent.0, 6);
    assert!(spent.1 > spent.0);
}

/// A fingerprint is SHA-256 over exactly the reference's canonical object:
/// these are the reference's (tsx) for `a * b + 0.5` with a = "1.5", b = 2.
#[test]
fn fingerprints_are_the_references() {
    for (mode, formula_fingerprint, calculation_fingerprint, options_fingerprint) in [
        (
            "decimal",
            "sha256:e7f96ce13c617c84857a5c02ec85f2300992a2ab0876768886a3f5c901e10954",
            "sha256:10aa6d75077949892b75b75da75c7ffd737aa1134700b2c9ecca2e670793cc4e",
            "sha256:aa5295bf800d634ec79b780844b88309f1e83141798e571a72ea48c67c1fbdfb",
        ),
        (
            "number",
            "sha256:6be1e7b6df452ac7479d5ef27cb0385c907f4811dec3aa3e993e52b63345e0fc",
            "sha256:7c30e147ccbfa0c3affd7f875f1c60b3bf7d038163650af41c70ffeeffbc7dcd",
            "sha256:c3a8d7b6a65ae4cd0403173c1f752fbd36a70507fe0bf86a975fbcfd7a83e519",
        ),
    ] {
        let compiled = compile_formula_text(
            "a * b + 0.5",
            &options(&format!(r#"{{"numericMode":"{mode}"}}"#)),
            &CompileFormulaOptions::default(),
        )
        .unwrap();
        let result = compiled
            .evaluate(&decode_text(r#"{"a":"1.5","b":2}"#).unwrap(), None)
            .unwrap();
        assert_eq!(
            compiled.options_fingerprint(),
            options_fingerprint,
            "{mode}"
        );
        assert_eq!(result.formula_fingerprint, formula_fingerprint, "{mode}");
        assert_eq!(
            result.calculation_fingerprint, calculation_fingerprint,
            "{mode}"
        );
    }
}

#[test]
fn a_formula_is_compatible_only_with_its_own_options() {
    let decimal = options(r#"{"numericMode":"decimal"}"#);
    let compiled = compile_formula_text("a", &decimal, &CompileFormulaOptions::default()).unwrap();
    assert!(compiled.assert_compatible_with_options(&decimal).is_ok());
    assert!(
        compiled
            .assert_compatible_with_options(&options("{}"))
            .is_ok()
    );
    let Err(Failure::Engine(error)) =
        compiled.assert_compatible_with_options(&options(r#"{"decimalPrecision":17}"#))
    else {
        panic!("a formula compiled with other options was accepted");
    };
    assert_eq!(error.code, ErrorCode::IncompatibleCompiledFormula);
    assert_eq!(
        error
            .detail("compiledOptionsFingerprint")
            .and_then(JsValue::as_str),
        Some(compiled.options_fingerprint())
    );
}
