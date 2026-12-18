//! The measurement model against the reference, beyond the corpus.
//!
//! - `handwritten.jsonl`: cases for paths random generation rarely reaches,
//!   each recorded from the reference with `rust/conformance/dispatch.ts`
//!   (requests written by hand, `expect` and `class` as the corpus writes
//!   them).
//! - The five golden models of `src/audit/propagation-goldens.ts`, against
//!   the `expected` block of `validation/math-engine/v0.7.0/manifest.json`.
//! - The two 256-quantity sums (the most the default `maxAstNodes` allows),
//!   by their calculation fingerprints, which cover every byte of the
//!   canonical input and result.
//! - The work budget spent inside a symbolic derivative ends the calculation.

use super::*;
use crate::conformance::{Summary, run_cases};
use crate::engine::create::{CalculationEngine, create_calculation_engine};
use crate::engine::options::METHOD_ENGINE_OPTIONS;
use crate::numeric::bigint::BigInt;
use crate::numeric::decimal::{DeterministicDecimal, MAX_ARITHMETIC_WORK, arithmetic_work_spent};
use crate::value::json::{self, Json};
use crate::value::tjson;

fn engine(options: &str) -> CalculationEngine {
    create_calculation_engine(Some(&tjson::decode_text(options).unwrap())).unwrap()
}

fn text(output: &NumericOutput) -> String {
    output_text(output)
}

#[test]
fn the_handwritten_cases_match_the_reference() {
    let mut summary = Summary::default();
    run_cases(
        "gum/measurement/handwritten.jsonl",
        include_str!("handwritten.jsonl"),
        &mut summary,
    );
    let totals = summary.totals();
    assert!(
        totals.failed == 0 && totals.pending == 0 && totals.unmodelled == 0,
        "{}",
        summary.report()
    );
    assert_eq!(totals.passed, 95);
}

/// The goldens run under `METHOD_ENGINE_OPTIONS`, as the certificate path
/// does, and reproduce the dossier's pinned texts and fingerprints.
#[test]
fn the_golden_models_reproduce_the_manifest() {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../../../validation/math-engine/v0.7.0/manifest.json");
    let manifest = json::parse(&std::fs::read_to_string(path).unwrap()).unwrap();
    let Some(Json::Array(goldens)) = manifest.get("propagationGoldens") else {
        panic!("the manifest has no propagationGoldens");
    };
    assert_eq!(goldens.len(), 5);
    let engine = create_calculation_engine(Some(&METHOD_ENGINE_OPTIONS.to_js())).unwrap();
    for golden in goldens {
        let id = golden.get("id").and_then(Json::as_str).unwrap();
        let model = tjson::decode(golden.get("model").unwrap()).unwrap();
        let expected = golden.get("expected").unwrap();
        let expected_text = |key: &str| expected.get(key).and_then(Json::as_str).unwrap();
        let result = engine
            .evaluate_measurement_model(&model)
            .unwrap_or_else(|failure| panic!("{id}: {failure:?}"));
        assert_eq!(text(&result.value), expected_text("value"), "{id}");
        assert_eq!(
            text(&result.combined_standard_uncertainty),
            expected_text("combinedStandardUncertainty"),
            "{id}"
        );
        assert_eq!(
            result.effective_degrees_of_freedom.to_text(),
            expected_text("effectiveDegreesOfFreedom"),
            "{id}"
        );
        assert_eq!(
            text(&result.coverage_factor),
            expected_text("coverageFactor"),
            "{id}"
        );
        assert_eq!(
            text(&result.expanded_uncertainty),
            expected_text("expandedUncertainty"),
            "{id}"
        );
        let Some(Json::Object(sensitivities)) = expected.get("sensitivityCoefficients") else {
            panic!("{id}: no sensitivityCoefficients");
        };
        assert_eq!(result.sensitivity_coefficients.len(), sensitivities.len());
        for (symbol, value) in sensitivities {
            let ours = result
                .sensitivity_coefficients
                .iter()
                .find(|(name, _)| name == symbol)
                .map(|(_, output)| text(output));
            assert_eq!(ours.as_deref(), value.as_str(), "{id}: {symbol}");
        }
        assert_eq!(
            result.calculation_fingerprint,
            expected_text("calculationFingerprint"),
            "{id}"
        );
    }
}

/// `q000 + q001 + … + q255`, estimates `(i % 7).5`, uncertainties
/// `0.0(1 + i % 9)`: the largest model the default options accept.
fn sum_of_256() -> JsValue {
    let names: Vec<String> = (0..256).map(|index| format!("q{index:03}")).collect();
    let quantities: Vec<(String, JsValue)> = names
        .iter()
        .enumerate()
        .map(|(index, name)| {
            (
                name.clone(),
                JsValue::object(vec![
                    (
                        "estimate".to_owned(),
                        JsValue::from(format!("{}.5", index % 7)),
                    ),
                    (
                        "standardUncertainty".to_owned(),
                        JsValue::from(format!("0.0{}", (index % 9).saturating_add(1))),
                    ),
                ]),
            )
        })
        .collect();
    JsValue::object(vec![
        ("formula".to_owned(), JsValue::from(names.join(" + "))),
        ("quantities".to_owned(), JsValue::object(quantities)),
    ])
}

/// Recorded from the reference (`engine.evaluateMeasurementModel` through
/// `dispatch.ts`): value, u_c, ν_eff and the calculation fingerprint.
#[test]
fn the_largest_sum_matches_the_reference() {
    let model = sum_of_256();
    let decimal = engine(r#"{"numericMode":"decimal"}"#)
        .evaluate_measurement_model(&model)
        .unwrap();
    assert_eq!(text(&decimal.value), "890");
    assert_eq!(
        text(&decimal.combined_standard_uncertainty),
        "0.8949860334105778"
    );
    assert_eq!(decimal.effective_degrees_of_freedom.to_text(), "Infinity");
    assert_eq!(
        decimal.calculation_fingerprint,
        "sha256:fee2a293d1840be26d6f8b565d05a4b0faf7956ff5046375eb55fbe253fecbe7"
    );
    let number = engine(r#"{"numericMode":"number"}"#)
        .evaluate_measurement_model(&model)
        .unwrap();
    assert_eq!(number.value, NumericOutput::Number(890.0));
    assert_eq!(
        number.combined_standard_uncertainty,
        NumericOutput::Number(0.8949860334105778)
    );
    assert_eq!(
        number.calculation_fingerprint,
        "sha256:4672fbe8070310eab1e710f7af25321cdc02c2bfcbe89000fdf3d52c928c8695"
    );
}

/// Spends the active budget to exactly nothing left: the next exact value
/// built exceeds it.
fn spend_the_whole_budget() {
    let large = BigInt::from_u64(2).pow(16_000);
    while arithmetic_work_spent().unwrap().saturating_add(4_000) < MAX_ARITHMETIC_WORK {
        DeterministicDecimal::of_integer(large.clone()).unwrap();
    }
    while arithmetic_work_spent().unwrap() < MAX_ARITHMETIC_WORK {
        DeterministicDecimal::one().unwrap();
    }
    assert_eq!(arithmetic_work_spent(), Some(MAX_ARITHMETIC_WORK));
}

/// A spent budget inside a symbolic derivative is rethrown, not taken for a
/// derivative that failed: with estimates a double carries, the numerical
/// fallback would have succeeded and answered a coefficient.
#[test]
fn a_spent_budget_inside_a_derivative_ends_the_calculation() {
    let options = engine(r#"{"numericMode":"decimal"}"#).options().clone();
    let model = tjson::decode_text(
        r#"{"formula":"a * b","quantities":{"a":{"estimate":"1.5","standardUncertainty":"0.1"},"b":{"estimate":"2","standardUncertainty":"0.1"}}}"#,
    )
    .unwrap();
    let resolved = resolve_input(&model, &options).unwrap();
    let compiled = resolve_compiled_formula(
        field(resolved.record, "formula"),
        &resolved.symbols,
        &options,
    )
    .unwrap();
    let mut diagnostics = Vec::new();
    let outcome = with_arithmetic_budget(|| {
        spend_the_whole_budget();
        sensitivity::resolve_sensitivity_coefficients(
            &compiled,
            &resolved.quantities,
            &options,
            &mut diagnostics,
        )
    });
    match outcome {
        Err(Failure::Engine(error)) => assert_eq!(error.code, ErrorCode::ArithmeticWorkExceeded),
        other => panic!("expected the work budget to end the calculation, got {other:?}"),
    }
    assert!(diagnostics.is_empty());

    // Outside any budget the same quantities resolve symbolically.
    let sensitivities = sensitivity::resolve_sensitivity_coefficients(
        &compiled,
        &resolved.quantities,
        &options,
        &mut diagnostics,
    )
    .unwrap();
    assert_eq!(sensitivities, [2.0, 1.5]);
}

/// The budget of a model is the whole calculation's: a model started inside
/// a budget already spent is refused at its first exact value.
#[test]
fn a_model_shares_an_enclosing_budget() {
    let options = engine(r#"{"numericMode":"decimal"}"#).options().clone();
    let model = tjson::decode_text(
        r#"{"formula":"x","quantities":{"x":{"estimate":"1","standardUncertainty":"0.1"}}}"#,
    )
    .unwrap();
    let outcome = with_arithmetic_budget(|| {
        spend_the_whole_budget();
        evaluate_measurement_model_internal(&model, &options)
    });
    match outcome {
        Err(Failure::Engine(error)) => assert_eq!(error.code, ErrorCode::ArithmeticWorkExceeded),
        other => panic!("expected the work budget to refuse the model, got {other:?}"),
    }
    assert!(evaluate_measurement_model_internal(&model, &options).is_ok());
}

#[test]
fn non_smooth_names_are_sorted_by_code_units() {
    let ast = crate::parser::parser::parse_formula(
        "round(x) + abs(y) + max(x, if_zero(y, 1, 2)) + abs(x)",
        &engine("{}").options().formula_limits(),
    )
    .unwrap();
    assert_eq!(
        smoothness::non_smooth_functions_in_ast(&ast),
        ["abs", "if_zero", "max", "round"]
    );
    assert_eq!(
        smoothness::variables_in_ast(&ast)
            .into_iter()
            .collect::<Vec<_>>(),
        ["x", "y"]
    );
}
