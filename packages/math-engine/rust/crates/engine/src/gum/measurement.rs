//! Port of `src/gum/measurement.ts`: the GUM measurement model, what a
//! calibration certificate prints.
//!
//! The reference's one file is split by stage, each module named after the
//! reference functions it holds, in the reference's order:
//!
//! - `quantity`: `assertQuantityShape`, `resolveQuantity` and their helpers;
//! - `smoothness`: the walks of the tree, `assertGumFormulaSmoothness`,
//!   `assertSmoothDomains` and the scopes they evaluate in;
//! - `sensitivity`: `resolveSensitivityCoefficients`;
//! - `relationships`: `collectRelationships`, `covarianceFromRelationships`,
//!   `validateCovarianceMatrix`, `canonicalRelationships`;
//! - `second_order`: `assessSecondOrderTerms`;
//! - this file: `evaluateMeasurementModelInternal`, the combined variance, the
//!   degrees of freedom, the coverage factor, the outputs, the canonical texts
//!   and fingerprints, and `validateMeasurementResult`.
//!
//! Everything runs inside one arithmetic work budget, as in the reference; in
//! decimal mode every exact value it builds (an estimate parsed, a scope, an
//! output rendered) is charged where the reference builds it, so a model is
//! accepted or refused at the same size (README rule 9).
//!
//! Loops are bounded by the number of quantities, which is capped at
//! `ceil(maxAstNodes / 2)` before anything is resolved, or by the formula's
//! tree, which the validator bounded; every walk of a tree keeps its stack on
//! the heap.

mod quantity;
mod relationships;
mod second_order;
mod sensitivity;
mod smoothness;

use std::collections::BTreeMap;

use crate::audit::canonical_json::canonical_json;
use crate::audit::fingerprint::fingerprint_text_str;
use crate::details;
use crate::engine::options::NormalizedCalculationEngineOptions;
use crate::errors::{Details, EngineError, ErrorCode, Failure, make_error};
use crate::formula::compiled::{
    CompileFormulaOptions, CompiledFormula, FormulaEvaluationOptions, compile_formula_text,
};
use crate::formula::diagnostics::{CalculationDiagnostic, DiagnosticSeverity};
use crate::gum::statistics::{
    coverage_factor_for_probability, generalized_welch_satterthwaite_degrees_of_freedom,
    welch_satterthwaite_degrees_of_freedom,
};
use crate::js;
use crate::numeric::NumericMode;
use crate::numeric::backend::{DecimalBackend, NumberBackend};
use crate::numeric::decimal::with_arithmetic_budget;
use crate::numeric::number_text::{number_to_string, parse_number};
use crate::numeric::types::{NumericBackend, NumericOutput};
use crate::numeric::validation::{NumericValidationLimits, safe_number_from_input};
use crate::parser::identifiers::assert_safe_identifier_record;
use crate::uncertainty::type_b::TypeBDistribution;
use crate::validation::shape::{
    assert_allowed_keys, assert_boolean, assert_no_dangerous_keys, assert_plain_record, value_kind,
};
use crate::value::{JsValue, Record};

pub use quantity::ResolvedQuantity;

/// `MEASUREMENT_MODEL_INPUT_KEYS`.
const MEASUREMENT_MODEL_INPUT_KEYS: [&str; 8] = [
    "formula",
    "quantities",
    "correlations",
    "covariances",
    "coverageProbability",
    "coverageFactor",
    "allowNonSmoothWithExplicitSensitivities",
    "correlatedDegreesOfFreedom",
];

/// `CORRELATED_DOF_POLICIES`, in its insertion order.
const CORRELATED_DOF_POLICIES: [&str; 2] = ["generalized", "diagonal"];

/// `CorrelatedDegreesOfFreedomPolicy`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CorrelatedDegreesOfFreedomPolicy {
    Generalized,
    Diagonal,
}

impl CorrelatedDegreesOfFreedomPolicy {
    /// `"generalized"` or `"diagonal"`.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            CorrelatedDegreesOfFreedomPolicy::Generalized => "generalized",
            CorrelatedDegreesOfFreedomPolicy::Diagonal => "diagonal",
        }
    }
}

/// `NumericOutput | "Infinity"`: a degrees-of-freedom output.
#[derive(Clone, Debug, PartialEq)]
pub enum OutputDegreesOfFreedom {
    Finite(NumericOutput),
    Infinity,
}

impl OutputDegreesOfFreedom {
    /// The JavaScript value.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        match self {
            OutputDegreesOfFreedom::Finite(output) => output.to_js(),
            OutputDegreesOfFreedom::Infinity => JsValue::from("Infinity"),
        }
    }

    /// `String(value)`.
    #[must_use]
    pub fn to_text(&self) -> String {
        match self {
            OutputDegreesOfFreedom::Finite(output) => output_text(output),
            OutputDegreesOfFreedom::Infinity => "Infinity".to_owned(),
        }
    }
}

/// `UncertaintyBudgetEntry`.
#[derive(Clone, Debug)]
pub struct UncertaintyBudgetEntry {
    pub symbol: String,
    pub estimate: NumericOutput,
    pub standard_uncertainty: NumericOutput,
    pub sensitivity_coefficient: NumericOutput,
    pub contribution_variance: NumericOutput,
    pub contribution_percent: NumericOutput,
    pub degrees_of_freedom: OutputDegreesOfFreedom,
    pub distribution: TypeBDistribution,
    pub unit: Option<String>,
    pub metadata: Option<Details>,
}

impl UncertaintyBudgetEntry {
    /// The entry the reference builds, keys in its literal's order.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        let mut entries = vec![
            ("symbol".to_owned(), JsValue::from(self.symbol.as_str())),
            ("estimate".to_owned(), self.estimate.to_js()),
            (
                "standardUncertainty".to_owned(),
                self.standard_uncertainty.to_js(),
            ),
            (
                "sensitivityCoefficient".to_owned(),
                self.sensitivity_coefficient.to_js(),
            ),
            (
                "contributionVariance".to_owned(),
                self.contribution_variance.to_js(),
            ),
            (
                "contributionPercent".to_owned(),
                self.contribution_percent.to_js(),
            ),
            (
                "degreesOfFreedom".to_owned(),
                self.degrees_of_freedom.to_js(),
            ),
            (
                "distribution".to_owned(),
                JsValue::from(self.distribution.as_str()),
            ),
        ];
        if let Some(unit) = &self.unit {
            entries.push(("unit".to_owned(), JsValue::from(unit.as_str())));
        }
        if let Some(metadata) = &self.metadata {
            entries.push(("metadata".to_owned(), metadata_value(metadata)));
        }
        JsValue::object(entries)
    }

    /// `budgetEntryCanonical(entry)`: every number as `String(value)`.
    fn canonical(&self) -> JsValue {
        JsValue::object(vec![
            ("symbol".to_owned(), JsValue::from(self.symbol.as_str())),
            (
                "estimate".to_owned(),
                JsValue::from(output_text(&self.estimate)),
            ),
            (
                "standardUncertainty".to_owned(),
                JsValue::from(output_text(&self.standard_uncertainty)),
            ),
            (
                "sensitivityCoefficient".to_owned(),
                JsValue::from(output_text(&self.sensitivity_coefficient)),
            ),
            (
                "contributionVariance".to_owned(),
                JsValue::from(output_text(&self.contribution_variance)),
            ),
            (
                "contributionPercent".to_owned(),
                JsValue::from(output_text(&self.contribution_percent)),
            ),
            (
                "degreesOfFreedom".to_owned(),
                JsValue::from(self.degrees_of_freedom.to_text()),
            ),
            (
                "distribution".to_owned(),
                JsValue::from(self.distribution.as_str()),
            ),
            ("unit".to_owned(), optional_text(self.unit.as_deref())),
            (
                "metadata".to_owned(),
                self.metadata
                    .as_ref()
                    .map_or(JsValue::Undefined, metadata_value),
            ),
        ])
    }
}

/// `MeasurementModelResult`.
#[derive(Clone, Debug)]
pub struct MeasurementModelResult {
    pub value: NumericOutput,
    pub combined_standard_uncertainty: NumericOutput,
    pub expanded_uncertainty: NumericOutput,
    pub coverage_factor: NumericOutput,
    pub coverage_probability: f64,
    pub effective_degrees_of_freedom: OutputDegreesOfFreedom,
    /// One entry per quantity, in the order of the sorted symbols.
    pub sensitivity_coefficients: Vec<(String, NumericOutput)>,
    pub uncertainty_budget: Vec<UncertaintyBudgetEntry>,
    pub diagnostics: Vec<CalculationDiagnostic>,
    pub formula_fingerprint: String,
    pub calculation_fingerprint: String,
    pub canonical_result_json: String,
    pub normalized_formula: String,
    pub normalized_ast: String,
}

impl MeasurementModelResult {
    /// The object the reference returns, keys in its literal's order.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        let text = |key: &str, value: &str| (key.to_owned(), JsValue::from(value));
        JsValue::object(vec![
            ("value".to_owned(), self.value.to_js()),
            (
                "combinedStandardUncertainty".to_owned(),
                self.combined_standard_uncertainty.to_js(),
            ),
            (
                "expandedUncertainty".to_owned(),
                self.expanded_uncertainty.to_js(),
            ),
            ("coverageFactor".to_owned(), self.coverage_factor.to_js()),
            (
                "coverageProbability".to_owned(),
                JsValue::Number(self.coverage_probability),
            ),
            (
                "effectiveDegreesOfFreedom".to_owned(),
                self.effective_degrees_of_freedom.to_js(),
            ),
            (
                "sensitivityCoefficients".to_owned(),
                JsValue::object_in_js_order(
                    self.sensitivity_coefficients
                        .iter()
                        .map(|(symbol, value)| (symbol.clone(), value.to_js()))
                        .collect(),
                ),
            ),
            (
                "uncertaintyBudget".to_owned(),
                JsValue::Array(
                    self.uncertainty_budget
                        .iter()
                        .map(UncertaintyBudgetEntry::to_js)
                        .collect(),
                ),
            ),
            (
                "diagnostics".to_owned(),
                JsValue::Array(
                    self.diagnostics
                        .iter()
                        .map(CalculationDiagnostic::to_js)
                        .collect(),
                ),
            ),
            text("formulaFingerprint", &self.formula_fingerprint),
            text("calculationFingerprint", &self.calculation_fingerprint),
            text("canonicalResultJson", &self.canonical_result_json),
            text("normalizedFormula", &self.normalized_formula),
            text("normalizedAst", &self.normalized_ast),
        ])
    }
}

// --- Helpers shared by the stages ------------------------------------------------

static UNDEFINED: JsValue = JsValue::Undefined;

/// `record[key]` among own properties: `undefined` when there is none. The
/// records read this way have passed `assertPlainRecord`, so no property is an
/// accessor.
fn field<'a>(record: &'a Record, key: &str) -> &'a JsValue {
    record.get(key).unwrap_or(&UNDEFINED)
}

/// Whether `??` takes its right side: `null` or `undefined`.
fn is_nullish(value: &JsValue) -> bool {
    matches!(value, JsValue::Undefined | JsValue::Null | JsValue::Hole)
}

/// A text, or `undefined` (dropped by canonical JSON) for none.
fn optional_text(value: Option<&str>) -> JsValue {
    value.map_or(JsValue::Undefined, JsValue::from)
}

/// `String(output)`: a number by `Number.prototype.toString`, a text as it is.
fn output_text(output: &NumericOutput) -> String {
    match output {
        NumericOutput::Number(number) => number_to_string(*number),
        NumericOutput::Text(text) => text.clone(),
    }
}

/// `Number(output)`.
fn output_number_value(output: &NumericOutput) -> f64 {
    match output {
        NumericOutput::Number(number) => *number,
        NumericOutput::Text(text) => parse_number(text),
    }
}

/// The metadata record of a quantity, in the key order JavaScript gives the
/// `Object.create(null)` object it is built in.
fn metadata_value(metadata: &Details) -> JsValue {
    JsValue::object_in_js_order(metadata.clone())
}

/// A number, or the text `"Infinity"` for one that is not finite (the
/// reference's `Number.isFinite(x) ? x : "Infinity"`).
fn finite_or_infinity(value: f64) -> JsValue {
    if value.is_finite() {
        JsValue::Number(value)
    } else {
        JsValue::from("Infinity")
    }
}

/// `numericLimits(options, label, requireNumberSafeForDouble)`.
fn numeric_limits(
    options: &NormalizedCalculationEngineOptions,
    label: &str,
    require_number_safe_for_double: bool,
) -> NumericValidationLimits {
    NumericValidationLimits {
        max_exponent_magnitude: options.max_exponent_magnitude,
        max_input_length: options.max_numeric_input_length,
        max_significant_digits: options.max_significant_digits,
        label: Some(label.to_owned()),
        allow_positive_infinity: false,
        require_number_safe_for_double,
    }
}

/// `numericInputToNumber(value, label, options, requireSafe)`.
fn numeric_input_to_number(
    value: &JsValue,
    label: &str,
    options: &NormalizedCalculationEngineOptions,
    require_safe: bool,
) -> Result<f64, EngineError> {
    safe_number_from_input(value, &numeric_limits(options, label, require_safe))
}

/// `new NumberBackend(options.decimalPrecision, …)` with the engine's limits.
fn number_backend(options: &NormalizedCalculationEngineOptions) -> NumberBackend {
    NumberBackend::new(
        js::usize_to_f64(options.decimal_precision),
        options.max_exponent_magnitude,
        options.max_numeric_input_length,
        options.max_significant_digits,
    )
}

/// `new DecimalBackend(options.decimalPrecision, …)` with the engine's limits.
fn decimal_backend(options: &NormalizedCalculationEngineOptions) -> DecimalBackend {
    DecimalBackend::new(
        js::usize_to_f64(options.decimal_precision),
        options.max_exponent_magnitude,
        options.max_numeric_input_length,
        options.max_significant_digits,
    )
}

/// `outputNumber(value, options)`: a number in number mode; in decimal mode
/// the double's shortest digits parsed exactly (one exact value built) and
/// printed at the engine's precision.
fn output_number(
    value: f64,
    options: &NormalizedCalculationEngineOptions,
) -> Result<NumericOutput, Failure> {
    match options.numeric_mode {
        NumericMode::Number => {
            let backend = number_backend(options);
            backend.to_output(&backend.from_number(value, "output")?)
        }
        NumericMode::Decimal => {
            let backend = decimal_backend(options);
            backend.to_output(&backend.from_number(value, "output")?)
        }
    }
}

/// `outputDegreesOfFreedom(value, options)`.
fn output_degrees_of_freedom(
    value: f64,
    options: &NormalizedCalculationEngineOptions,
) -> Result<OutputDegreesOfFreedom, Failure> {
    if value.is_finite() {
        Ok(OutputDegreesOfFreedom::Finite(output_number(
            value, options,
        )?))
    } else {
        Ok(OutputDegreesOfFreedom::Infinity)
    }
}

/// `numberText(value, options)`: `canonicalNumber` at the engine's precision
/// in number mode; in decimal mode the double's shortest digits parsed exactly
/// (one exact value built) and printed in positional notation.
fn number_text(
    value: f64,
    options: &NormalizedCalculationEngineOptions,
) -> Result<String, Failure> {
    match options.numeric_mode {
        NumericMode::Number => {
            let backend = number_backend(options);
            backend.to_canonical_string(&backend.from_number(value, "canonical result value")?)
        }
        NumericMode::Decimal => {
            let backend = decimal_backend(options);
            backend.to_canonical_string(&backend.from_number(value, "canonical result value")?)
        }
    }
}

/// A diagnostic with details.
fn diagnostic(
    code: &str,
    severity: DiagnosticSeverity,
    message: impl Into<String>,
    details: Details,
) -> CalculationDiagnostic {
    CalculationDiagnostic {
        code: code.to_owned(),
        severity,
        message: message.into(),
        details: Some(details),
    }
}

/// `covariance[i]?.[j] ?? 0`.
fn matrix_cell(matrix: &[Vec<f64>], i: usize, j: usize) -> f64 {
    matrix
        .get(i)
        .and_then(|row| row.get(j))
        .copied()
        .unwrap_or(0.0)
}

/// `values[index]!` of a list as long as the quantities (never missing; NaN
/// would be the reference's `undefined` in arithmetic).
fn at(values: &[f64], index: usize) -> f64 {
    values.get(index).copied().unwrap_or(f64::NAN)
}

// --- evaluateMeasurementModelInternal ----------------------------------------------

/// `resolveCorrelatedDegreesOfFreedomPolicy(record)`.
fn resolve_correlated_degrees_of_freedom_policy(
    record: &Record,
) -> Result<CorrelatedDegreesOfFreedomPolicy, EngineError> {
    if !record.has_own("correlatedDegreesOfFreedom") {
        return Ok(CorrelatedDegreesOfFreedomPolicy::Generalized);
    }
    let value = field(record, "correlatedDegreesOfFreedom");
    match value.as_str() {
        Some("generalized") => Ok(CorrelatedDegreesOfFreedomPolicy::Generalized),
        Some("diagonal") => Ok(CorrelatedDegreesOfFreedomPolicy::Diagonal),
        _ => Err(make_error(
            ErrorCode::InvalidInputShape,
            "correlatedDegreesOfFreedom must be \"generalized\" or \"diagonal\".",
            Some(details! {
                "path" => "correlatedDegreesOfFreedom",
                "value" => match value {
                    JsValue::String(text) => text.clone(),
                    other => value_kind(other).to_owned(),
                },
                "allowed" => JsValue::string_array(&CORRELATED_DOF_POLICIES),
            }),
        )),
    }
}

/// `coverageProbabilityFromInput(input)`: `input.coverageProbability ?? 0.95`.
fn coverage_probability_from_input(record: &Record) -> Result<f64, EngineError> {
    static DEFAULT_COVERAGE_PROBABILITY: JsValue = JsValue::Number(0.95);
    let given = field(record, "coverageProbability");
    let value = if is_nullish(given) {
        &DEFAULT_COVERAGE_PROBABILITY
    } else {
        given
    };
    if let JsValue::Number(probability) = value
        && probability.is_finite()
        && *probability > 0.0
        && *probability < 1.0
    {
        return Ok(*probability);
    }
    Err(make_error(
        ErrorCode::InvalidProbability,
        "Coverage probability must be finite, greater than 0, and less than 1.",
        Some(details! {
            "path" => "coverageProbability",
            "coverageProbability" => match value {
                JsValue::Number(number) => number_to_string(*number),
                other => value_kind(other).to_owned(),
            },
        }),
    ))
}

/// `resolveCompiledFormula(formula, symbols, options)`. A formula is text on
/// the wire (a compiled formula is an object of the caller's runtime, which
/// the wrapper keeps): it is compiled with the symbols as the allowed
/// variables. Anything else is refused as the reference refuses a value that
/// is not a `CompiledFormula` of the package.
fn resolve_compiled_formula(
    formula: &JsValue,
    symbols: &[String],
    options: &NormalizedCalculationEngineOptions,
) -> Result<CompiledFormula, Failure> {
    match formula {
        JsValue::String(text) => compile_formula_text(
            text,
            options,
            &CompileFormulaOptions {
                allowed_variables: Some(symbols.to_vec()),
            },
        ),
        other => Err(make_error(
            ErrorCode::InvalidInputShape,
            "Measurement model formula must be a string or a CompiledFormula created by this package.",
            Some(details! { "path" => "formula", "valueType" => value_kind(other) }),
        )
        .into()),
    }
}

/// `evaluateMeasurementModelInternal(input, options)`: the whole calculation
/// inside one arithmetic work budget (a budget already open is shared).
pub fn evaluate_measurement_model_internal(
    input: &JsValue,
    options: &NormalizedCalculationEngineOptions,
) -> Result<MeasurementModelResult, Failure> {
    with_arithmetic_budget(|| evaluate_measurement_model_within_budget(input, options))
}

/// The quantities checked and resolved, in the order of the sorted symbols.
struct ResolvedInput<'a> {
    record: &'a Record,
    symbols: Vec<String>,
    quantities: Vec<ResolvedQuantity>,
}

/// The root checks, the quantities record, the cap, and each quantity checked
/// and resolved in turn (`symbols.map(… resolveQuantity(… assertQuantityShape …))`).
fn resolve_input<'a>(
    input: &'a JsValue,
    options: &NormalizedCalculationEngineOptions,
) -> Result<ResolvedInput<'a>, Failure> {
    let record = assert_plain_record(
        input,
        "input",
        ErrorCode::InvalidInputShape,
        "Measurement model input must be a plain object.",
    )?;
    assert_no_dangerous_keys(record, "input", ErrorCode::InvalidInputShape)?;
    assert_allowed_keys(
        record,
        &MEASUREMENT_MODEL_INPUT_KEYS,
        "input",
        ErrorCode::UnsupportedInputField,
    )?;
    if record.has_own("allowNonSmoothWithExplicitSensitivities") {
        assert_boolean(
            field(record, "allowNonSmoothWithExplicitSensitivities"),
            "allowNonSmoothWithExplicitSensitivities",
            ErrorCode::InvalidInputShape,
        )?;
    }
    let quantities_record = assert_plain_record(
        field(record, "quantities"),
        "quantities",
        ErrorCode::InvalidInputShape,
        "Measurement model quantities must be a plain object.",
    )?;
    assert_no_dangerous_keys(
        quantities_record,
        "quantities",
        ErrorCode::InvalidInputShape,
    )?;
    assert_safe_identifier_record(quantities_record, options.max_identifier_length)?;
    let mut symbols: Vec<String> = quantities_record.keys().map(str::to_owned).collect();
    js::sort_strings(&mut symbols);
    if symbols.is_empty() {
        return Err(make_error(
            ErrorCode::InvalidInputShape,
            "Measurement model requires at least one quantity.",
            Some(details! { "path" => "quantities" }),
        )
        .into());
    }
    // A formula of maxAstNodes nodes has at most half that many leaves.
    let max_quantities = (options.max_ast_nodes / 2.0).ceil();
    let count = js::usize_to_f64(symbols.len());
    if count > max_quantities {
        return Err(make_error(
            ErrorCode::InvalidInputShape,
            "Measurement model declares more quantities than a formula within maxAstNodes can reference.",
            Some(details! {
                "path" => "quantities",
                "count" => count,
                "maxQuantities" => max_quantities,
            }),
        )
        .into());
    }
    let mut quantities = Vec::with_capacity(symbols.len());
    for symbol in &symbols {
        let shape = quantity::assert_quantity_shape(field(quantities_record, symbol), symbol)?;
        quantities.push(quantity::resolve_quantity(symbol, shape, options)?);
    }
    Ok(ResolvedInput {
        record,
        symbols,
        quantities,
    })
}

/// `estimateInputs(quantities)`: each symbol's estimate as the nominal
/// evaluation takes it.
fn estimate_inputs(quantities: &[ResolvedQuantity]) -> JsValue {
    JsValue::object(
        quantities
            .iter()
            .map(|quantity| (quantity.symbol.clone(), quantity.estimate_input.clone()))
            .collect(),
    )
}

/// The combined variance, the diagonal contributions and their sum, with
/// a negative variance within rounding of the scale absorbed.
fn combined_variance(
    quantities: &[ResolvedQuantity],
    sensitivities: &[f64],
    covariance: &[Vec<f64>],
    tolerance: f64,
) -> Result<(f64, Vec<f64>), EngineError> {
    let mut combined = 0.0;
    for (i, _) in quantities.iter().enumerate() {
        for (j, _) in quantities.iter().enumerate() {
            combined += at(sensitivities, i) * at(sensitivities, j) * matrix_cell(covariance, i, j);
        }
    }
    // Squares are written as products, as in the reference.
    let diagonal: Vec<f64> = quantities
        .iter()
        .enumerate()
        .map(|(index, quantity)| {
            let sensitivity = sensitivities.get(index).copied().unwrap_or(0.0);
            sensitivity
                * sensitivity
                * (quantity.standard_uncertainty * quantity.standard_uncertainty)
        })
        .collect();
    let variance_reference = diagonal.iter().fold(0.0, |sum, value| sum + value);
    if combined < 0.0
        && combined.abs() <= tolerance * js::math_max(variance_reference, js::MIN_VALUE)
    {
        combined = 0.0;
    }
    if !combined.is_finite() || combined < 0.0 {
        return Err(make_error(
            ErrorCode::InvalidCovarianceMatrix,
            "Combined variance is negative or non-finite; check covariance/correlation inputs.",
            Some(details! { "combinedVariance" => combined }),
        ));
    }
    Ok((combined, diagonal))
}

/// `rowContributionVariances`: c_i · Σ_j c_j · V_ij.
fn row_contribution_variances(
    quantities: &[ResolvedQuantity],
    sensitivities: &[f64],
    covariance: &[Vec<f64>],
) -> Vec<f64> {
    quantities
        .iter()
        .enumerate()
        .map(|(i, _)| {
            let mut row = 0.0;
            for (j, _) in quantities.iter().enumerate() {
                row += at(sensitivities, j) * matrix_cell(covariance, i, j);
            }
            at(sensitivities, i) * row
        })
        .collect()
}

/// The effective degrees of freedom by policy, with the diagnostic the policy
/// reports.
fn effective_degrees_of_freedom(
    quantities: &[ResolvedQuantity],
    sensitivities: &[f64],
    covariance: &[Vec<f64>],
    variance: (f64, &[f64]),
    policy: Option<CorrelatedDegreesOfFreedomPolicy>,
    diagnostics: &mut Vec<CalculationDiagnostic>,
) -> Result<f64, EngineError> {
    let (combined, diagonal) = variance;
    let degrees: Vec<f64> = quantities
        .iter()
        .map(|quantity| quantity.degrees_of_freedom)
        .collect();
    if policy == Some(CorrelatedDegreesOfFreedomPolicy::Generalized) {
        let scaled: Vec<f64> = quantities
            .iter()
            .enumerate()
            .map(|(index, quantity)| at(sensitivities, index) * quantity.standard_uncertainty)
            .collect();
        let correlation: Vec<Vec<f64>> = quantities
            .iter()
            .enumerate()
            .map(|(i, row_quantity)| {
                quantities
                    .iter()
                    .enumerate()
                    .map(|(j, column_quantity)| {
                        if i == j {
                            return 1.0;
                        }
                        let product = row_quantity.standard_uncertainty
                            * column_quantity.standard_uncertainty;
                        if product == 0.0 {
                            0.0
                        } else {
                            matrix_cell(covariance, i, j) / product
                        }
                    })
                    .collect()
            })
            .collect();
        let effective = generalized_welch_satterthwaite_degrees_of_freedom(
            combined,
            &scaled,
            &correlation,
            &degrees,
        )?;
        diagnostics.push(diagnostic(
            "EFFECTIVE_DEGREES_OF_FREEDOM_GENERALIZED",
            DiagnosticSeverity::Info,
            "Effective degrees of freedom computed with the Welch-Satterthwaite generalization for correlated input quantities (Castrup 2010/2020 Eq. 46; Willink 2007).",
            details! {
                "policy" => "generalized",
                "effectiveDegreesOfFreedom" => finite_or_infinity(effective),
            },
        ));
        return Ok(effective);
    }
    let effective = welch_satterthwaite_degrees_of_freedom(combined, diagonal, &degrees)?;
    if let Some(policy) = policy {
        diagnostics.push(diagnostic(
            "WELCH_SATTERTHWAITE_CORRELATION_LIMITATION",
            DiagnosticSeverity::Warning,
            "Effective degrees of freedom uses diagonal variance contributions only (correlatedDegreesOfFreedom: \"diagonal\"); correlated models may require laboratory-specific validation.",
            details! {
                "policy" => policy.as_str(),
                "effectiveDegreesOfFreedom" => finite_or_infinity(effective),
            },
        ));
    }
    Ok(effective)
}

fn evaluate_measurement_model_within_budget(
    input: &JsValue,
    options: &NormalizedCalculationEngineOptions,
) -> Result<MeasurementModelResult, Failure> {
    let ResolvedInput {
        record,
        symbols,
        quantities,
    } = resolve_input(input, options)?;
    let compiled = resolve_compiled_formula(field(record, "formula"), &symbols, options)?;
    let mut diagnostics = vec![diagnostic(
        "MEASUREMENT_MODEL_AUDIT_CONTEXT",
        DiagnosticSeverity::Info,
        "Measurement model audit context captured.",
        details! {
            "variables" => JsValue::string_array(compiled.variables()),
            "normalizedFormula" => compiled.normalized_formula(),
            "normalizedAst" => compiled.normalized_ast(),
        },
    )];

    let allow_non_smooth = matches!(
        field(record, "allowNonSmoothWithExplicitSensitivities"),
        JsValue::Bool(true)
    );
    smoothness::assert_gum_formula_smoothness(allow_non_smooth, &compiled, &quantities)?;
    smoothness::assert_smooth_domains(compiled.ast(), &quantities, options)?;
    let y_evaluation = compiled.evaluate_with(
        &estimate_inputs(&quantities),
        FormulaEvaluationOptions {
            reject_unused_inputs: Some(false),
        },
    )?;
    let sensitivities = sensitivity::resolve_sensitivity_coefficients(
        &compiled,
        &quantities,
        options,
        &mut diagnostics,
    )?;

    let symbol_to_index: BTreeMap<String, usize> = quantities
        .iter()
        .enumerate()
        .map(|(index, quantity)| (quantity.symbol.clone(), index))
        .collect();
    let relationships = relationships::covariance_from_relationships(
        &quantities,
        record,
        &symbol_to_index,
        options,
        &mut diagnostics,
    )?;
    let covariance = &relationships.covariance;

    let (combined_variance, diagonal_contributions) = combined_variance(
        &quantities,
        &sensitivities,
        covariance,
        options.covariance_matrix_tolerance,
    )?;
    let combined_standard_uncertainty = combined_variance.sqrt();
    second_order::assess_second_order_terms(
        &compiled,
        &quantities,
        combined_variance,
        options,
        &mut diagnostics,
    );
    let row_contributions = row_contribution_variances(&quantities, &sensitivities, covariance);

    let policy = resolve_correlated_degrees_of_freedom_policy(record)?;
    // Based on the parsed entries, not on the presence of the fields:
    // `correlations: []` declares no relationship.
    let has_declared_relationships = relationships.relationship_count > 0;
    let effective = effective_degrees_of_freedom(
        &quantities,
        &sensitivities,
        covariance,
        (combined_variance, &diagonal_contributions),
        has_declared_relationships.then_some(policy),
        &mut diagnostics,
    )?;

    let coverage_probability = coverage_probability_from_input(record)?;
    let coverage_factor_input = field(record, "coverageFactor");
    let coverage_factor = if coverage_factor_input.is_undefined() {
        coverage_factor_for_probability(coverage_probability, effective)?
    } else {
        numeric_input_to_number(coverage_factor_input, "coverageFactor", options, false)?
    };
    // `!Number.isFinite(k) || !(k > 0)`: past the first test k is not NaN.
    if !coverage_factor.is_finite() || coverage_factor <= 0.0 {
        return Err(make_error(
            ErrorCode::InvalidUncertainty,
            "Coverage factor must be positive and finite.",
            Some(details! { "coverageFactor" => coverage_factor }),
        )
        .into());
    }
    let expanded_uncertainty = coverage_factor * combined_standard_uncertainty;

    let mut sensitivity_coefficients = Vec::with_capacity(quantities.len());
    for (index, quantity) in quantities.iter().enumerate() {
        sensitivity_coefficients.push((
            quantity.symbol.clone(),
            output_number(at(&sensitivities, index), options)?,
        ));
    }
    let mut uncertainty_budget = Vec::with_capacity(quantities.len());
    for (index, quantity) in quantities.iter().enumerate() {
        let contribution_variance = at(&row_contributions, index);
        let contribution_percent = if combined_variance == 0.0 {
            0.0
        } else {
            (100.0 * contribution_variance) / combined_variance
        };
        uncertainty_budget.push(UncertaintyBudgetEntry {
            symbol: quantity.symbol.clone(),
            estimate: quantity.estimate_output.clone(),
            standard_uncertainty: output_number(quantity.standard_uncertainty, options)?,
            sensitivity_coefficient: output_number(at(&sensitivities, index), options)?,
            contribution_variance: output_number(contribution_variance, options)?,
            contribution_percent: output_number(contribution_percent, options)?,
            degrees_of_freedom: output_degrees_of_freedom(quantity.degrees_of_freedom, options)?,
            distribution: quantity.distribution,
            unit: quantity.unit.clone(),
            metadata: quantity.metadata.clone(),
        });
    }

    let canonical_calculation_input = canonical_calculation_input(
        &compiled,
        &quantities,
        &relationships,
        has_declared_relationships.then_some(policy),
        (coverage_probability, coverage_factor),
        options,
    );

    // `resultWithoutFingerprint`, its texts built in the literal's order (in
    // decimal mode each is an exact value charged to the budget).
    let combined_text = number_text(combined_standard_uncertainty, options)?;
    let expanded_text = number_text(expanded_uncertainty, options)?;
    let coverage_factor_text = number_text(coverage_factor, options)?;
    let effective_text = if effective.is_finite() {
        number_text(effective, options)?
    } else {
        "Infinity".to_owned()
    };
    let mut sensitivity_texts = Vec::with_capacity(quantities.len());
    for (index, quantity) in quantities.iter().enumerate() {
        sensitivity_texts.push((
            quantity.symbol.clone(),
            JsValue::from(number_text(at(&sensitivities, index), options)?),
        ));
    }
    let mut result_members = vec![
        (
            "value".to_owned(),
            JsValue::from(y_evaluation.value_text.as_str()),
        ),
        (
            "combinedStandardUncertainty".to_owned(),
            JsValue::from(combined_text),
        ),
        (
            "expandedUncertainty".to_owned(),
            JsValue::from(expanded_text),
        ),
        (
            "coverageFactor".to_owned(),
            JsValue::from(coverage_factor_text),
        ),
        (
            "coverageProbability".to_owned(),
            JsValue::Number(coverage_probability),
        ),
        (
            "effectiveDegreesOfFreedom".to_owned(),
            JsValue::from(effective_text),
        ),
        (
            "sensitivityCoefficients".to_owned(),
            JsValue::object(sensitivity_texts),
        ),
        (
            "uncertaintyBudget".to_owned(),
            JsValue::Array(
                uncertainty_budget
                    .iter()
                    .map(UncertaintyBudgetEntry::canonical)
                    .collect(),
            ),
        ),
        (
            "diagnostics".to_owned(),
            JsValue::Array(diagnostics.iter().map(diagnostic_canonical).collect()),
        ),
        (
            "formulaFingerprint".to_owned(),
            JsValue::from(compiled.formula_fingerprint()),
        ),
        (
            "normalizedAst".to_owned(),
            JsValue::from(compiled.normalized_ast()),
        ),
        (
            "normalizedFormula".to_owned(),
            JsValue::from(compiled.normalized_formula()),
        ),
    ];
    let calculation_fingerprint = fingerprint_text_str(
        &canonical_json(&JsValue::object(vec![
            ("input".to_owned(), canonical_calculation_input),
            ("result".to_owned(), JsValue::object(result_members.clone())),
        ]))?,
        "sha256",
    );
    result_members.push((
        "calculationFingerprint".to_owned(),
        JsValue::from(calculation_fingerprint.as_str()),
    ));
    let canonical_result_json = canonical_json(&JsValue::object(result_members))?;

    let result = MeasurementModelResult {
        value: y_evaluation.value,
        combined_standard_uncertainty: output_number(combined_standard_uncertainty, options)?,
        expanded_uncertainty: output_number(expanded_uncertainty, options)?,
        coverage_factor: output_number(coverage_factor, options)?,
        coverage_probability,
        effective_degrees_of_freedom: output_degrees_of_freedom(effective, options)?,
        sensitivity_coefficients,
        uncertainty_budget,
        diagnostics,
        formula_fingerprint: compiled.formula_fingerprint().to_owned(),
        calculation_fingerprint,
        canonical_result_json,
        normalized_formula: compiled.normalized_formula().to_owned(),
        normalized_ast: compiled.normalized_ast().to_owned(),
    };
    validate_measurement_result(&result)?;
    Ok(result)
}

/// `canonicalCalculationInput`: what the calculation fingerprint is taken
/// over besides the result. `undefined` members are dropped by canonical JSON.
fn canonical_calculation_input(
    compiled: &CompiledFormula,
    quantities: &[ResolvedQuantity],
    relationships: &relationships::CovarianceFromRelationships,
    policy: Option<CorrelatedDegreesOfFreedomPolicy>,
    coverage: (f64, f64),
    options: &NormalizedCalculationEngineOptions,
) -> JsValue {
    let (coverage_probability, coverage_factor) = coverage;
    let mut members = vec![
        ("kind".to_owned(), JsValue::from("measurementModel")),
        (
            "formulaFingerprint".to_owned(),
            JsValue::from(compiled.formula_fingerprint()),
        ),
        (
            "quantities".to_owned(),
            JsValue::Array(quantities.iter().map(quantity_canonical).collect()),
        ),
        (
            "correlations".to_owned(),
            relationships
                .canonical_correlations
                .clone()
                .unwrap_or(JsValue::Undefined),
        ),
        (
            "covariances".to_owned(),
            relationships
                .canonical_covariances
                .clone()
                .unwrap_or(JsValue::Undefined),
        ),
    ];
    if let Some(policy) = policy {
        members.push((
            "correlatedDegreesOfFreedom".to_owned(),
            JsValue::from(policy.as_str()),
        ));
    }
    let number = |key: &str, value: f64| (key.to_owned(), JsValue::Number(value));
    members.push((
        "options".to_owned(),
        JsValue::object(vec![
            (
                "numericMode".to_owned(),
                JsValue::from(options.numeric_mode.as_str()),
            ),
            (
                "angleMode".to_owned(),
                JsValue::from(options.angle_mode.as_str()),
            ),
            (
                "decimalPrecision".to_owned(),
                JsValue::from_usize(options.decimal_precision),
            ),
            number("maxExponentMagnitude", options.max_exponent_magnitude),
            number("maxNumericInputLength", options.max_numeric_input_length),
            number("maxSignificantDigits", options.max_significant_digits),
            number("coverageProbability", coverage_probability),
            number("coverageFactor", coverage_factor),
            (
                "engineVersion".to_owned(),
                JsValue::from(options.engine_version),
            ),
        ]),
    ));
    JsValue::object(members)
}

/// `quantityCanonical(quantity)`.
fn quantity_canonical(quantity: &ResolvedQuantity) -> JsValue {
    JsValue::object(vec![
        ("symbol".to_owned(), JsValue::from(quantity.symbol.as_str())),
        (
            "estimate".to_owned(),
            JsValue::from(quantity.estimate_canonical.as_str()),
        ),
        (
            "standardUncertainty".to_owned(),
            JsValue::Number(quantity.standard_uncertainty),
        ),
        (
            "degreesOfFreedom".to_owned(),
            finite_or_infinity(quantity.degrees_of_freedom),
        ),
        (
            "distribution".to_owned(),
            JsValue::from(quantity.distribution.as_str()),
        ),
        ("unit".to_owned(), optional_text(quantity.unit.as_deref())),
        (
            "sensitivityCoefficient".to_owned(),
            quantity
                .sensitivity_coefficient
                .map_or(JsValue::Undefined, JsValue::Number),
        ),
        (
            "metadata".to_owned(),
            quantity
                .metadata
                .as_ref()
                .map_or(JsValue::Undefined, metadata_value),
        ),
    ])
}

/// `diagnosticCanonical(diagnostic)`.
fn diagnostic_canonical(diagnostic: &CalculationDiagnostic) -> JsValue {
    JsValue::object(vec![
        ("code".to_owned(), JsValue::from(diagnostic.code.as_str())),
        (
            "severity".to_owned(),
            JsValue::from(diagnostic.severity.as_str()),
        ),
        (
            "message".to_owned(),
            JsValue::from(diagnostic.message.as_str()),
        ),
        (
            "details".to_owned(),
            diagnostic
                .details
                .as_ref()
                .map_or(JsValue::Undefined, |details| {
                    JsValue::object(details.clone())
                }),
        ),
    ])
}

/// `validateMeasurementResult(result)`: every numeric output reads as a
/// finite number.
fn validate_measurement_result(result: &MeasurementModelResult) -> Result<(), EngineError> {
    let effective = match &result.effective_degrees_of_freedom {
        OutputDegreesOfFreedom::Finite(output) => Some(output),
        OutputDegreesOfFreedom::Infinity => None,
    };
    let numbers: [(&str, Option<&NumericOutput>); 5] = [
        ("value", Some(&result.value)),
        (
            "combinedStandardUncertainty",
            Some(&result.combined_standard_uncertainty),
        ),
        ("expandedUncertainty", Some(&result.expanded_uncertainty)),
        ("coverageFactor", Some(&result.coverage_factor)),
        ("effectiveDegreesOfFreedom", effective),
    ];
    for (path, value) in numbers {
        let Some(value) = value else { continue };
        if !output_number_value(value).is_finite() {
            return Err(make_error(
                ErrorCode::NonFiniteResult,
                "Measurement result contains a non-finite numeric field.",
                Some(details! { "path" => path, "value" => output_text(value) }),
            ));
        }
    }
    for (symbol, value) in &result.sensitivity_coefficients {
        if !output_number_value(value).is_finite() {
            return Err(make_error(
                ErrorCode::NonFiniteResult,
                "Measurement result contains a non-finite sensitivity coefficient.",
                Some(details! { "symbol" => symbol, "value" => output_text(value) }),
            ));
        }
    }
    for entry in &result.uncertainty_budget {
        for (key, value) in [
            ("estimate", &entry.estimate),
            ("standardUncertainty", &entry.standard_uncertainty),
            ("sensitivityCoefficient", &entry.sensitivity_coefficient),
            ("contributionVariance", &entry.contribution_variance),
            ("contributionPercent", &entry.contribution_percent),
        ] {
            if !output_number_value(value).is_finite() {
                return Err(make_error(
                    ErrorCode::NonFiniteResult,
                    "Measurement budget contains a non-finite numeric field.",
                    Some(details! {
                        "symbol" => &entry.symbol,
                        "field" => key,
                        "value" => output_text(value),
                    }),
                ));
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests;
