//! Port of `src/engine/options.ts`.

use crate::errors::{EngineError, ErrorCode, make_error};
use crate::js;
use crate::numeric::NumericMode;
use crate::parser::options::FormulaLimits;
use crate::validation::shape::{
    assert_allowed_keys, assert_boolean, assert_no_dangerous_keys, assert_plain_record,
};
use crate::value::{JsValue, Record};

/// `ENGINE_VERSION`.
pub const ENGINE_VERSION: &str = "0.7.0";

/// `AngleMode`: only radians.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AngleMode {
    Radian,
}

impl AngleMode {
    /// `"radian"`.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            AngleMode::Radian => "radian",
        }
    }
}

/// `CalculationEngineOptions`: every field is optional, and `None` is
/// `undefined`.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct CalculationEngineOptions {
    pub numeric_mode: Option<NumericMode>,
    pub angle_mode: Option<AngleMode>,
    pub decimal_precision: Option<f64>,
    pub max_expression_length: Option<f64>,
    pub max_ast_depth: Option<f64>,
    pub max_ast_nodes: Option<f64>,
    pub max_identifier_length: Option<f64>,
    pub max_number_literal_length: Option<f64>,
    pub max_exponent_magnitude: Option<f64>,
    pub max_numeric_input_length: Option<f64>,
    pub max_significant_digits: Option<f64>,
    pub reject_unused_inputs: Option<bool>,
    pub numerical_derivative_relative_step: Option<f64>,
    pub covariance_matrix_tolerance: Option<f64>,
}

/// `METHOD_ENGINE_OPTIONS`: the canonical configuration for
/// certificate-producing method execution (cloud API routes, the local desktop
/// server and the web method preview all build their engine from it, so that
/// the numeric contract is in one place).
pub const METHOD_ENGINE_OPTIONS: CalculationEngineOptions = CalculationEngineOptions {
    numeric_mode: Some(NumericMode::Decimal),
    angle_mode: None,
    decimal_precision: None,
    max_expression_length: None,
    max_ast_depth: None,
    max_ast_nodes: None,
    max_identifier_length: None,
    max_number_literal_length: None,
    max_exponent_magnitude: Some(12.0),
    max_numeric_input_length: None,
    max_significant_digits: Some(24.0),
    reject_unused_inputs: Some(true),
    numerical_derivative_relative_step: None,
    covariance_matrix_tolerance: None,
};

impl CalculationEngineOptions {
    /// The options as the object a caller writes, the fields given and in the
    /// order of `ENGINE_OPTION_KEYS`.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        let mut entries: Vec<(String, JsValue)> = Vec::new();
        let mut put = |key: &str, value: Option<JsValue>| {
            if let Some(value) = value {
                entries.push((key.to_owned(), value));
            }
        };
        put(
            "numericMode",
            self.numeric_mode.map(|mode| JsValue::from(mode.as_str())),
        );
        put(
            "angleMode",
            self.angle_mode.map(|mode| JsValue::from(mode.as_str())),
        );
        put(
            "decimalPrecision",
            self.decimal_precision.map(JsValue::from),
        );
        put(
            "maxExpressionLength",
            self.max_expression_length.map(JsValue::from),
        );
        put("maxAstDepth", self.max_ast_depth.map(JsValue::from));
        put("maxAstNodes", self.max_ast_nodes.map(JsValue::from));
        put(
            "maxIdentifierLength",
            self.max_identifier_length.map(JsValue::from),
        );
        put(
            "maxNumberLiteralLength",
            self.max_number_literal_length.map(JsValue::from),
        );
        put(
            "maxExponentMagnitude",
            self.max_exponent_magnitude.map(JsValue::from),
        );
        put(
            "maxNumericInputLength",
            self.max_numeric_input_length.map(JsValue::from),
        );
        put(
            "maxSignificantDigits",
            self.max_significant_digits.map(JsValue::from),
        );
        put(
            "rejectUnusedInputs",
            self.reject_unused_inputs.map(JsValue::from),
        );
        put(
            "numericalDerivativeRelativeStep",
            self.numerical_derivative_relative_step.map(JsValue::from),
        );
        put(
            "covarianceMatrixTolerance",
            self.covariance_matrix_tolerance.map(JsValue::from),
        );
        JsValue::object(entries)
    }
}

/// `NormalizedCalculationEngineOptions`: every option, validated and defaulted.
///
/// The limits are the numbers the reference holds (integers within range, with
/// `maxExponentMagnitude` possibly `-0`, which it accepts).
#[derive(Clone, Debug, PartialEq)]
pub struct NormalizedCalculationEngineOptions {
    pub max_expression_length: f64,
    pub max_ast_depth: f64,
    pub max_ast_nodes: f64,
    pub max_identifier_length: f64,
    pub max_number_literal_length: f64,
    pub max_exponent_magnitude: f64,
    pub numeric_mode: NumericMode,
    pub angle_mode: AngleMode,
    pub decimal_precision: usize,
    pub max_numeric_input_length: f64,
    pub max_significant_digits: f64,
    pub reject_unused_inputs: bool,
    pub numerical_derivative_relative_step: f64,
    pub covariance_matrix_tolerance: f64,
    pub engine_version: &'static str,
    /// Whether the caller's `maxSignificantDigits` was not `undefined` (`null`
    /// counts): `mergeFormulaLimits` then puts the key among the limits, and
    /// the key keeps that place in the frozen result, ahead of `numericMode`.
    significant_digits_among_limits: bool,
}

impl NormalizedCalculationEngineOptions {
    /// The limits the parser, the tokenizer and the validator take
    /// (`maxSignificantDigits` is always given here).
    #[must_use]
    pub fn formula_limits(&self) -> FormulaLimits {
        FormulaLimits {
            max_expression_length: self.max_expression_length,
            max_ast_depth: self.max_ast_depth,
            max_ast_nodes: self.max_ast_nodes,
            max_identifier_length: self.max_identifier_length,
            max_number_literal_length: self.max_number_literal_length,
            max_exponent_magnitude: self.max_exponent_magnitude,
            max_significant_digits: Some(self.max_significant_digits),
        }
    }

    /// The frozen object the reference returns, in its key order.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        let mut entries: Vec<(String, JsValue)> = Vec::new();
        let mut put = |key: &str, value: JsValue| entries.push((key.to_owned(), value));
        put(
            "maxExpressionLength",
            JsValue::from(self.max_expression_length),
        );
        put("maxAstDepth", JsValue::from(self.max_ast_depth));
        put("maxAstNodes", JsValue::from(self.max_ast_nodes));
        put(
            "maxIdentifierLength",
            JsValue::from(self.max_identifier_length),
        );
        put(
            "maxNumberLiteralLength",
            JsValue::from(self.max_number_literal_length),
        );
        put(
            "maxExponentMagnitude",
            JsValue::from(self.max_exponent_magnitude),
        );
        if self.significant_digits_among_limits {
            put(
                "maxSignificantDigits",
                JsValue::from(self.max_significant_digits),
            );
        }
        put("numericMode", JsValue::from(self.numeric_mode.as_str()));
        put("angleMode", JsValue::from(self.angle_mode.as_str()));
        put(
            "decimalPrecision",
            JsValue::from_usize(self.decimal_precision),
        );
        put(
            "maxNumericInputLength",
            JsValue::from(self.max_numeric_input_length),
        );
        if !self.significant_digits_among_limits {
            put(
                "maxSignificantDigits",
                JsValue::from(self.max_significant_digits),
            );
        }
        put(
            "rejectUnusedInputs",
            JsValue::from(self.reject_unused_inputs),
        );
        put(
            "numericalDerivativeRelativeStep",
            JsValue::from(self.numerical_derivative_relative_step),
        );
        put(
            "covarianceMatrixTolerance",
            JsValue::from(self.covariance_matrix_tolerance),
        );
        put("engineVersion", JsValue::from(self.engine_version));
        JsValue::object(entries)
    }
}

/// `ENGINE_OPTION_KEYS`.
const ENGINE_OPTION_KEYS: [&str; 14] = [
    "numericMode",
    "angleMode",
    "decimalPrecision",
    "maxExpressionLength",
    "maxAstDepth",
    "maxAstNodes",
    "maxIdentifierLength",
    "maxNumberLiteralLength",
    "maxExponentMagnitude",
    "maxNumericInputLength",
    "maxSignificantDigits",
    "rejectUnusedInputs",
    "numericalDerivativeRelativeStep",
    "covarianceMatrixTolerance",
];

/// `options.key ?? fallback`: absent, `undefined` and `null` read alike.
fn given<'a>(record: &'a Record, key: &str) -> Option<&'a JsValue> {
    record
        .get(key)
        .filter(|value| !matches!(value, JsValue::Null) && !value.is_undefined())
}

fn invalid_options(message: String, key: &str, value: &JsValue) -> EngineError {
    make_error(
        ErrorCode::InvalidOptions,
        message,
        Some(vec![(key.to_owned(), value.clone())]),
    )
}

/// `assertPositiveInteger(value, name, max)`: returns the number.
fn assert_positive_integer(value: &JsValue, name: &str, max: u32) -> Result<f64, EngineError> {
    match value {
        JsValue::Number(number)
            if js::is_safe_integer(*number) && *number >= 1.0 && *number <= f64::from(max) =>
        {
            Ok(*number)
        }
        _ => Err(invalid_options(
            format!("{name} must be an integer between 1 and {max}."),
            name,
            value,
        )),
    }
}

fn positive_integer_option(
    record: &Record,
    name: &str,
    default: f64,
    max: u32,
) -> Result<f64, EngineError> {
    match given(record, name) {
        Some(value) => assert_positive_integer(value, name, max),
        None => assert_positive_integer(&JsValue::Number(default), name, max),
    }
}

/// `normalizeEngineOptions`. `options` is the argument as the caller passed
/// it: `None` or `undefined` for none.
pub fn normalize_engine_options(
    options: Option<&JsValue>,
) -> Result<NormalizedCalculationEngineOptions, EngineError> {
    let empty = JsValue::object(Vec::new());
    let options = match options {
        Some(value) if !value.is_undefined() => value,
        _ => &empty,
    };
    let record = assert_plain_record(
        options,
        "options",
        ErrorCode::InvalidOptions,
        "Calculation engine options must be a plain object.",
    )?;
    assert_no_dangerous_keys(record, "options", ErrorCode::InvalidOptions)?;
    assert_allowed_keys(
        record,
        &ENGINE_OPTION_KEYS,
        "options",
        ErrorCode::InvalidOptions,
    )?;

    let max_expression_length =
        positive_integer_option(record, "maxExpressionLength", 2000.0, 100_000)?;
    let max_ast_depth = positive_integer_option(record, "maxAstDepth", 256.0, 500)?;
    let max_ast_nodes = positive_integer_option(record, "maxAstNodes", 512.0, 100_000)?;
    let max_identifier_length = positive_integer_option(record, "maxIdentifierLength", 96.0, 1024)?;
    let max_number_literal_length =
        positive_integer_option(record, "maxNumberLiteralLength", 128.0, 10_000)?;
    let max_exponent_magnitude = match given(record, "maxExponentMagnitude") {
        None => 12.0,
        Some(JsValue::Number(number))
            if js::is_safe_integer(*number) && *number >= 0.0 && *number <= 100_000.0 =>
        {
            *number
        }
        Some(value) => {
            return Err(invalid_options(
                "maxExponentMagnitude must be an integer between 0 and 100000.".to_owned(),
                "maxExponentMagnitude",
                value,
            ));
        }
    };

    let numeric_mode = match given(record, "numericMode") {
        None => NumericMode::Decimal,
        Some(JsValue::String(mode)) if mode == "decimal" => NumericMode::Decimal,
        Some(JsValue::String(mode)) if mode == "number" => NumericMode::Number,
        Some(value) => {
            return Err(invalid_options(
                "numericMode must be decimal or number.".to_owned(),
                "numericMode",
                value,
            ));
        }
    };
    let angle_mode = match given(record, "angleMode") {
        None => AngleMode::Radian,
        Some(JsValue::String(mode)) if mode == "radian" => AngleMode::Radian,
        Some(value) => {
            return Err(invalid_options(
                "Only radian angle mode is currently supported.".to_owned(),
                "angleMode",
                value,
            ));
        }
    };
    let decimal_precision = positive_integer_option(record, "decimalPrecision", 16.0, 21)?;
    let max_numeric_input_length =
        positive_integer_option(record, "maxNumericInputLength", 512.0, 10_000)?;
    let max_significant_digits =
        positive_integer_option(record, "maxSignificantDigits", 128.0, 10_000)?;

    if record.has_own("rejectUnusedInputs")
        && let Some(value) = record.get("rejectUnusedInputs")
        && !value.is_undefined()
    {
        assert_boolean(value, "rejectUnusedInputs", ErrorCode::InvalidOptions)?;
    }

    let numerical_derivative_relative_step = match given(record, "numericalDerivativeRelativeStep")
    {
        None => 1e-6,
        Some(JsValue::Number(step)) if step.is_finite() && *step > 0.0 && *step <= 0.1 => *step,
        Some(value) => {
            return Err(invalid_options(
                "numericalDerivativeRelativeStep must be positive, finite, and <= 0.1.".to_owned(),
                "numericalDerivativeRelativeStep",
                value,
            ));
        }
    };
    let covariance_matrix_tolerance = match given(record, "covarianceMatrixTolerance") {
        None => 1e-12,
        Some(JsValue::Number(tolerance))
            if tolerance.is_finite() && *tolerance >= 0.0 && *tolerance <= 1e-3 =>
        {
            *tolerance
        }
        Some(value) => {
            return Err(invalid_options(
                "covarianceMatrixTolerance must be finite and between 0 and 1e-3.".to_owned(),
                "covarianceMatrixTolerance",
                value,
            ));
        }
    };

    Ok(NormalizedCalculationEngineOptions {
        max_expression_length,
        max_ast_depth,
        max_ast_nodes,
        max_identifier_length,
        max_number_literal_length,
        max_exponent_magnitude,
        numeric_mode,
        angle_mode,
        decimal_precision: js::f64_to_usize_exact(decimal_precision).unwrap_or_default(),
        max_numeric_input_length,
        max_significant_digits,
        reject_unused_inputs: matches!(record.get("rejectUnusedInputs"), Some(JsValue::Bool(true))),
        numerical_derivative_relative_step,
        covariance_matrix_tolerance,
        engine_version: ENGINE_VERSION,
        significant_digits_among_limits: record
            .get("maxSignificantDigits")
            .is_some_and(|value| !value.is_undefined()),
    })
}

#[cfg(test)]
mod tests;
