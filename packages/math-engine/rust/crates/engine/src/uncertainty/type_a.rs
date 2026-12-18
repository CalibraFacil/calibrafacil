//! Port of `src/uncertainty/type-a.ts`: the numeric-validation options both
//! helpers share, and the Type A uncertainty of repeated observations.
//!
//! [`type_a_from_repeated_observations`] runs inside the arithmetic work
//! budget as the reference does, and builds each exact value where the
//! reference builds one (README rule 9), so a call is accepted or refused by
//! the same count: the zero of each fold, `of(count)`, then one value per
//! `add`, `sub`, `mul` and `div`.

use crate::details;
use crate::errors::{EngineError, ErrorCode, Failure, make_error};
use crate::js;
use crate::numeric::backend::NumberBackend;
use crate::numeric::bigint::BigInt;
use crate::numeric::decimal::{DecimalParseOptions, DeterministicDecimal, with_arithmetic_budget};
use crate::numeric::types::NumericBackend;
use crate::validation::shape::{
    assert_allowed_keys, assert_dense_array, assert_no_dangerous_keys, assert_plain_record,
    value_kind,
};
use crate::value::{JsValue, Record};

/// `NUMERIC_VALIDATION_OPTION_KEYS`.
const NUMERIC_VALIDATION_OPTION_KEYS: [&str; 4] = [
    "decimalPrecision",
    "maxExponentMagnitude",
    "maxNumericInputLength",
    "maxSignificantDigits",
];

/// `NumericValidationOptionSubset`: the options a caller may give, each
/// `None` when not given.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct NumericValidationOptionSubset {
    pub decimal_precision: Option<f64>,
    pub max_exponent_magnitude: Option<f64>,
    pub max_numeric_input_length: Option<f64>,
    pub max_significant_digits: Option<f64>,
}

impl NumericValidationOptionSubset {
    /// The plain object the reference would be called with: the options given,
    /// in the order of the interface.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        let mut entries: Vec<(String, JsValue)> = Vec::new();
        for (key, value) in [
            ("decimalPrecision", self.decimal_precision),
            ("maxExponentMagnitude", self.max_exponent_magnitude),
            ("maxNumericInputLength", self.max_numeric_input_length),
            ("maxSignificantDigits", self.max_significant_digits),
        ] {
            if let Some(number) = value {
                entries.push((key.to_owned(), JsValue::Number(number)));
            }
        }
        JsValue::object(entries)
    }
}

/// `NormalizedNumericValidationOptionSubset`: every option, each a safe
/// integer within its range.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct NormalizedNumericValidationOptionSubset {
    pub decimal_precision: f64,
    pub max_exponent_magnitude: f64,
    pub max_numeric_input_length: f64,
    pub max_significant_digits: f64,
}

impl NormalizedNumericValidationOptionSubset {
    /// `new NumberBackend(decimalPrecision, maxExponentMagnitude,
    /// maxNumericInputLength, maxSignificantDigits)`.
    #[must_use]
    pub fn number_backend(&self) -> NumberBackend {
        NumberBackend::new(
            self.decimal_precision,
            self.max_exponent_magnitude,
            self.max_numeric_input_length,
            self.max_significant_digits,
        )
    }

    /// The `parseOptions` of `typeAWithinBudget`.
    #[must_use]
    pub fn decimal_parse_options(&self) -> DecimalParseOptions {
        DecimalParseOptions::new(
            self.max_exponent_magnitude,
            self.max_numeric_input_length,
            self.max_significant_digits,
        )
    }

    /// The object `normalizeNumericValidationOptions` returns.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        JsValue::object(vec![
            (
                "decimalPrecision".to_owned(),
                JsValue::Number(self.decimal_precision),
            ),
            (
                "maxExponentMagnitude".to_owned(),
                JsValue::Number(self.max_exponent_magnitude),
            ),
            (
                "maxNumericInputLength".to_owned(),
                JsValue::Number(self.max_numeric_input_length),
            ),
            (
                "maxSignificantDigits".to_owned(),
                JsValue::Number(self.max_significant_digits),
            ),
        ])
    }
}

/// `assertPositiveIntegerOption`: an option not given (absent or `undefined`)
/// passes; one given must be a safe integer in `1..=max`.
fn positive_integer_option(
    record: &Record,
    key: &str,
    max: f64,
) -> Result<Option<f64>, EngineError> {
    integer_option(record, key, 1.0, max)
}

/// The range check both option kinds share. A value that is not a number is
/// not a safe integer, and is quoted as it was given.
fn integer_option(
    record: &Record,
    key: &str,
    min: f64,
    max: f64,
) -> Result<Option<f64>, EngineError> {
    let value = match record.get(key) {
        None | Some(JsValue::Undefined) => return Ok(None),
        Some(value) => value,
    };
    if let JsValue::Number(number) = value
        && js::is_safe_integer(*number)
        && *number >= min
        && *number <= max
    {
        return Ok(Some(*number));
    }
    let message = if min < 1.0 {
        format!("{key} must be an integer between 0 and {}.", max_text(max))
    } else {
        format!("{key} must be an integer between 1 and {}.", max_text(max))
    };
    Err(make_error(
        ErrorCode::InvalidOptions,
        message,
        Some(vec![
            ("path".to_owned(), JsValue::from(format!("options.{key}"))),
            (key.to_owned(), value.clone()),
        ]),
    ))
}

/// The maximum as the template literal writes it (`21`, `10000`, `100000`).
fn max_text(max: f64) -> String {
    crate::numeric::number_text::number_to_string(max)
}

/// `normalizeNumericValidationOptions(options = {})`: `None` and `undefined`
/// both mean "no options".
pub fn normalize_numeric_validation_options(
    options: Option<&JsValue>,
) -> Result<NormalizedNumericValidationOptionSubset, EngineError> {
    let empty = Record::new();
    let record = match options {
        None | Some(JsValue::Undefined) => &empty,
        Some(value) => assert_plain_record(
            value,
            "options",
            ErrorCode::InvalidOptions,
            "Numeric validation options must be a plain object.",
        )?,
    };
    assert_no_dangerous_keys(record, "options", ErrorCode::InvalidOptions)?;
    assert_allowed_keys(
        record,
        &NUMERIC_VALIDATION_OPTION_KEYS,
        "options",
        ErrorCode::InvalidOptions,
    )?;

    let decimal_precision = positive_integer_option(record, "decimalPrecision", 21.0)?;
    let max_numeric_input_length =
        positive_integer_option(record, "maxNumericInputLength", 10000.0)?;
    let max_significant_digits = positive_integer_option(record, "maxSignificantDigits", 10000.0)?;
    let max_exponent_magnitude = integer_option(record, "maxExponentMagnitude", 0.0, 100000.0)?;

    Ok(NormalizedNumericValidationOptionSubset {
        decimal_precision: decimal_precision.unwrap_or(16.0),
        max_exponent_magnitude: max_exponent_magnitude.unwrap_or(12.0),
        max_numeric_input_length: max_numeric_input_length.unwrap_or(512.0),
        max_significant_digits: max_significant_digits.unwrap_or(128.0),
    })
}

/// `TypeAUncertaintyResult`.
#[derive(Clone, Debug, PartialEq)]
pub struct TypeAUncertaintyResult {
    /// Observations as doubles (rounded when an input carries more precision
    /// than a double).
    pub observations: Vec<f64>,
    /// Exact decimal text of each observation as parsed.
    pub canonical_observations: Vec<String>,
    pub count: usize,
    /// Arithmetic mean as a double (nearest to the exact rational mean).
    pub mean: f64,
    /// Exact rational mean rendered at `decimalPrecision` significant digits.
    pub canonical_mean: String,
    pub sample_standard_deviation: f64,
    pub standard_uncertainty: f64,
    pub degrees_of_freedom: f64,
}

impl TypeAUncertaintyResult {
    /// The result object, keys in the reference's order.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        JsValue::object(vec![
            (
                "observations".to_owned(),
                JsValue::Array(
                    self.observations
                        .iter()
                        .map(|x| JsValue::Number(*x))
                        .collect(),
                ),
            ),
            (
                "canonicalObservations".to_owned(),
                JsValue::string_array(&self.canonical_observations),
            ),
            ("count".to_owned(), JsValue::from_usize(self.count)),
            ("mean".to_owned(), JsValue::Number(self.mean)),
            (
                "canonicalMean".to_owned(),
                JsValue::from(self.canonical_mean.as_str()),
            ),
            (
                "sampleStandardDeviation".to_owned(),
                JsValue::Number(self.sample_standard_deviation),
            ),
            (
                "standardUncertainty".to_owned(),
                JsValue::Number(self.standard_uncertainty),
            ),
            (
                "degreesOfFreedom".to_owned(),
                JsValue::Number(self.degrees_of_freedom),
            ),
        ])
    }
}

/// `typeAFromRepeatedObservations(observations, options = {})`: on its own
/// arithmetic work budget, or the enclosing calculation's when there is one.
pub fn type_a_from_repeated_observations(
    observations: &JsValue,
    options: Option<&JsValue>,
) -> Result<TypeAUncertaintyResult, Failure> {
    with_arithmetic_budget(|| type_a_within_budget(observations, options))
}

/// [`type_a_from_repeated_observations`] with the options as the typed subset.
pub fn type_a_with_options(
    observations: &JsValue,
    options: &NumericValidationOptionSubset,
) -> Result<TypeAUncertaintyResult, Failure> {
    type_a_from_repeated_observations(observations, Some(&options.to_js()))
}

/// [`type_a_from_repeated_observations`] at the boundary: the result as the
/// value the reference returns.
pub fn type_a_from_repeated_observations_js(
    observations: &JsValue,
    options: Option<&JsValue>,
) -> Result<JsValue, Failure> {
    type_a_from_repeated_observations(observations, options).map(|result| result.to_js())
}

fn type_a_within_budget(
    observations: &JsValue,
    options: Option<&JsValue>,
) -> Result<TypeAUncertaintyResult, Failure> {
    let JsValue::Array(values) = observations else {
        return Err(make_error(
            ErrorCode::InvalidInputShape,
            "Type A observations must be an array.",
            Some(details! { "path" => "observations", "valueType" => value_kind(observations) }),
        )
        .into());
    };
    assert_dense_array(values, "observations", ErrorCode::InvalidInputShape)?;
    if values.len() < 2 {
        return Err(make_error(
            ErrorCode::InvalidUncertainty,
            "Type A uncertainty requires at least two observations.",
            Some(details! { "count" => JsValue::from_usize(values.len()) }),
        )
        .into());
    }
    let safe_options = normalize_numeric_validation_options(options)?;
    let backend = safe_options.number_backend();
    let numeric_observations = values
        .iter()
        .enumerate()
        .map(|(index, value)| backend.from_input(value, &observation_label(index)))
        .collect::<Result<Vec<f64>, Failure>>()?;
    let count = numeric_observations.len();
    let parse_options = safe_options.decimal_parse_options();

    let exact_observations = values
        .iter()
        .enumerate()
        .map(|(index, value)| {
            DeterministicDecimal::from(value, &observation_label(index), &parse_options)
        })
        .collect::<Result<Vec<DeterministicDecimal>, EngineError>>()?;
    let canonical_observations = exact_observations
        .iter()
        .map(DeterministicDecimal::to_exact_string)
        .collect::<Result<Vec<String>, EngineError>>()?;

    let mut sum = DeterministicDecimal::zero()?;
    for value in &exact_observations {
        sum = sum.add(value)?;
    }
    let exact_mean = sum.div(&DeterministicDecimal::of_integer(count_integer(count))?)?;

    let mut sum_of_squares = DeterministicDecimal::zero()?;
    for value in &exact_observations {
        let difference = value.sub(&exact_mean)?;
        sum_of_squares = sum_of_squares.add(&difference.mul(&difference)?)?;
    }
    let degrees_of_freedom_count = count.saturating_sub(1);
    let sample_standard_deviation = sum_of_squares
        .div(&DeterministicDecimal::of_integer(count_integer(
            degrees_of_freedom_count,
        ))?)?
        .sqrt_to_number()?;

    let mean = exact_mean.to_number()?;
    let canonical_mean = exact_mean.to_canonical_string(safe_options.decimal_precision)?;
    Ok(TypeAUncertaintyResult {
        observations: numeric_observations,
        canonical_observations,
        count,
        mean,
        canonical_mean,
        sample_standard_deviation,
        standard_uncertainty: sample_standard_deviation / js::usize_to_f64(count).sqrt(),
        degrees_of_freedom: js::usize_to_f64(degrees_of_freedom_count),
    })
}

/// `observation[${index}]`.
fn observation_label(index: usize) -> String {
    format!("observation[{index}]")
}

/// `BigInt(count)`.
fn count_integer(count: usize) -> BigInt {
    BigInt::from_u64(u64::try_from(count).unwrap_or(u64::MAX))
}

#[cfg(test)]
mod tests;
