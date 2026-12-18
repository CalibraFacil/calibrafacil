//! `assertQuantityShape`, `resolveQuantity` and their helpers.
//!
//! What the reference reads with `hasOwn` and what with `!== undefined` (or
//! `??`, which also takes `null`) is kept: an own `estimate: null` passes the
//! required-field check and then falls through `??` to the value or the Type A
//! mean; `halfWidth: null` counts as a Type B source and is refused by the
//! Type B helper's number check.

use super::{
    decimal_backend, field, is_nullish, number_backend, numeric_input_to_number, numeric_limits,
};
use crate::details;
use crate::engine::options::NormalizedCalculationEngineOptions;
use crate::errors::{Details, EngineError, ErrorCode, Failure, make_error, set_detail};
use crate::js;
use crate::numeric::NumericMode;
use crate::numeric::types::{NumericBackend, NumericOutput};
use crate::numeric::validation::validate_numeric_input;
use crate::uncertainty::type_a::type_a_from_repeated_observations;
use crate::uncertainty::type_b::{
    TypeBDistribution, assert_supported_type_b_distribution, type_b_standard_uncertainty,
};
use crate::validation::shape::{
    assert_dense_array, assert_no_dangerous_keys, assert_plain_record, assert_string,
    is_dangerous_key, value_kind,
};
use crate::value::{JsValue, Record};

/// `ResolvedQuantity`.
#[derive(Clone, Debug)]
pub struct ResolvedQuantity {
    pub symbol: String,
    /// What the nominal evaluation and every scope read the estimate from:
    /// the parsed double in number mode, the caller's value (or the Type A
    /// mean's text) in decimal mode.
    pub estimate_input: JsValue,
    pub estimate_output: NumericOutput,
    /// Every digit of the estimate, as it enters the fingerprint.
    pub estimate_canonical: String,
    pub standard_uncertainty: f64,
    pub degrees_of_freedom: f64,
    pub distribution: TypeBDistribution,
    pub unit: Option<String>,
    pub sensitivity_coefficient: Option<f64>,
    /// The audit metadata, `None` when there is none.
    pub metadata: Option<Details>,
}

/// `ALLOWED_QUANTITY_FIELDS`.
const ALLOWED_QUANTITY_FIELDS: [&str; 19] = [
    "estimate",
    "value",
    "unit",
    "standardUncertainty",
    "degreesOfFreedom",
    "distribution",
    "sensitivityCoefficient",
    "repeatedObservations",
    "typeB",
    "halfWidth",
    "lowerLimit",
    "upperLimit",
    "expandedUncertainty",
    "coverageFactor",
    "source",
    "certificateId",
    "calibrationDate",
    "notes",
    "metadata",
];

/// `TYPE_B_SOURCE_FIELDS`.
const TYPE_B_SOURCE_FIELDS: [&str; 7] = [
    "standardUncertainty",
    "halfWidth",
    "lowerLimit",
    "upperLimit",
    "expandedUncertainty",
    "coverageFactor",
    "divisor",
];

/// The quantity-level Type B fields of `quantityHasExternalTypeBSource`, in
/// the order the input is assembled from them.
const EXTERNAL_TYPE_B_FIELDS: [&str; 5] = [
    "halfWidth",
    "lowerLimit",
    "upperLimit",
    "expandedUncertainty",
    "coverageFactor",
];

/// The metadata strings of a quantity, in the reference's order.
const METADATA_STRING_FIELDS: [&str; 4] = ["source", "certificateId", "calibrationDate", "notes"];

/// `assertQuantityShape(value, symbol)`.
pub(super) fn assert_quantity_shape<'a>(
    value: &'a JsValue,
    symbol: &str,
) -> Result<&'a Record, EngineError> {
    let path = format!("quantities.{symbol}");
    let quantity = assert_plain_record(
        value,
        &path,
        ErrorCode::InvalidQuantity,
        "Each quantity must be a plain object.",
    )?;
    assert_no_dangerous_keys(quantity, &path, ErrorCode::InvalidQuantity)?;
    if let Some(key) = quantity
        .keys()
        .find(|key| !ALLOWED_QUANTITY_FIELDS.contains(key))
    {
        return Err(make_error(
            ErrorCode::InvalidQuantity,
            "Quantity contains an unsupported field.",
            Some(details! {
                "path" => format!("{path}.{key}"),
                "symbol" => symbol,
                "field" => key,
            }),
        ));
    }
    if quantity.has_own("unit") {
        assert_string(
            field(quantity, "unit"),
            &format!("{symbol}.unit"),
            ErrorCode::InvalidQuantity,
        )?;
    }
    for key in METADATA_STRING_FIELDS {
        if quantity.has_own(key) {
            assert_string(
                field(quantity, key),
                &format!("{symbol}.{key}"),
                ErrorCode::InvalidMetadata,
            )?;
        }
    }
    if quantity.has_own("metadata") {
        assert_plain_record(
            field(quantity, "metadata"),
            &format!("{symbol}.metadata"),
            ErrorCode::InvalidMetadata,
            "Quantity metadata must be a flat plain object.",
        )?;
    }
    if quantity.has_own("repeatedObservations") {
        let observations_path = format!("{path}.repeatedObservations");
        let observations = field(quantity, "repeatedObservations");
        let JsValue::Array(elements) = observations else {
            return Err(make_error(
                ErrorCode::InvalidQuantity,
                "repeatedObservations must be an array.",
                Some(details! {
                    "path" => observations_path,
                    "valueType" => value_kind(observations),
                }),
            ));
        };
        assert_dense_array(elements, &observations_path, ErrorCode::InvalidQuantity)?;
    }
    if quantity.has_own("typeB") {
        assert_plain_record(
            field(quantity, "typeB"),
            &format!("{symbol}.typeB"),
            ErrorCode::InvalidInputShape,
            "Quantity typeB must be a plain object.",
        )?;
    }
    // `value` is another name for `estimate`: both given is refused.
    if !field(quantity, "estimate").is_undefined() && !field(quantity, "value").is_undefined() {
        return Err(make_error(
            ErrorCode::InvalidQuantity,
            "Quantity estimate and value are the same field; give one of them.",
            Some(details! { "path" => format!("{path}.value"), "symbol" => symbol }),
        ));
    }
    if !quantity.has_own("estimate")
        && !quantity.has_own("value")
        && !quantity.has_own("repeatedObservations")
    {
        return Err(make_error(
            ErrorCode::InvalidQuantity,
            "Quantity estimate, value, or repeatedObservations is required.",
            Some(details! { "path" => format!("{path}.estimate"), "symbol" => symbol }),
        ));
    }
    Ok(quantity)
}

/// `quantityHasExternalTypeBSource(quantity)`: any quantity-level Type B
/// field that is not `undefined` (`null` counts).
fn quantity_has_external_type_b_source(quantity: &Record) -> bool {
    EXTERNAL_TYPE_B_FIELDS
        .iter()
        .any(|key| !field(quantity, key).is_undefined())
}

/// `typeBRecordHasSource(quantity.typeB)`: an own source field of the typeB
/// record. A `typeB` that is not `undefined` is a plain record by then
/// (`assertQuantityShape`).
fn type_b_record_has_source(type_b: &JsValue) -> bool {
    match type_b {
        JsValue::Object(record) => TYPE_B_SOURCE_FIELDS.iter().any(|key| record.has_own(key)),
        _ => false,
    }
}

/// `quantity.typeB?.distribution`.
fn type_b_distribution(quantity: &Record) -> &JsValue {
    match field(quantity, "typeB") {
        JsValue::Object(type_b) => field(type_b, "distribution"),
        _ => &super::UNDEFINED,
    }
}

/// `resolveDistribution(quantity, symbol)`.
fn resolve_distribution(quantity: &Record, symbol: &str) -> Result<TypeBDistribution, EngineError> {
    let outer_value = field(quantity, "distribution");
    let outer = if outer_value.is_undefined() {
        None
    } else {
        Some(assert_supported_type_b_distribution(
            outer_value,
            &format!("{symbol}.distribution"),
        )?)
    };
    let inner_value = type_b_distribution(quantity);
    let inner = if inner_value.is_undefined() {
        None
    } else {
        Some(assert_supported_type_b_distribution(
            inner_value,
            &format!("{symbol}.typeB.distribution"),
        )?)
    };
    if let (Some(outer), Some(inner)) = (outer, inner)
        && outer != inner
    {
        return Err(make_error(
            ErrorCode::InvalidTypeBConfiguration,
            "Quantity distribution and typeB.distribution must not conflict.",
            Some(details! {
                "path" => format!("{symbol}.distribution"),
                "distribution" => outer.as_str(),
                "typeBDistribution" => inner.as_str(),
            }),
        ));
    }
    Ok(outer.or(inner).unwrap_or(TypeBDistribution::Custom))
}

/// `numericValidationOptionsFromEngine(options)`, as the object the Type A
/// and Type B helpers are called with.
fn numeric_validation_options_from_engine(options: &NormalizedCalculationEngineOptions) -> JsValue {
    JsValue::object(vec![
        (
            "decimalPrecision".to_owned(),
            JsValue::from_usize(options.decimal_precision),
        ),
        (
            "maxExponentMagnitude".to_owned(),
            JsValue::Number(options.max_exponent_magnitude),
        ),
        (
            "maxNumericInputLength".to_owned(),
            JsValue::Number(options.max_numeric_input_length),
        ),
        (
            "maxSignificantDigits".to_owned(),
            JsValue::Number(options.max_significant_digits),
        ),
    ])
}

/// `canonicalizeEstimate(value, options, label)`: the input the scopes read,
/// the output, and the exact text. In number mode the input becomes the
/// parsed double; in decimal mode it stays the caller's value (one exact value
/// is built to render it).
fn canonicalize_estimate(
    value: &JsValue,
    options: &NormalizedCalculationEngineOptions,
    label: &str,
) -> Result<(JsValue, NumericOutput, String), Failure> {
    match options.numeric_mode {
        NumericMode::Number => {
            let backend = number_backend(options);
            let parsed = backend.from_input(value, label)?;
            let output = backend.to_output(&parsed)?;
            let canonical = backend.to_input_text(&parsed)?;
            Ok((JsValue::Number(parsed), output, canonical))
        }
        NumericMode::Decimal => {
            let backend = decimal_backend(options);
            let parsed = backend.from_input(value, label)?;
            let output = backend.to_output(&parsed)?;
            let canonical = backend.to_input_text(&parsed)?;
            Ok((value.clone(), output, canonical))
        }
    }
}

/// `assertFiniteNonNegative(value, label)`.
fn assert_finite_non_negative(value: f64, label: &str) -> Result<f64, EngineError> {
    if !value.is_finite() || value < 0.0 {
        return Err(make_error(
            ErrorCode::InvalidUncertainty,
            format!("{label} must be finite and non-negative."),
            Some(details! { "path" => label, "value" => value }),
        ));
    }
    Ok(value)
}

/// `parseDegreesOfFreedom(value, fallback, options, label)`: the value is
/// passed on unvalidated, so anything but `undefined`, `"Infinity"` and
/// `Infinity` meets the numeric-input checks.
fn parse_degrees_of_freedom(
    value: &JsValue,
    fallback: f64,
    options: &NormalizedCalculationEngineOptions,
    label: &str,
) -> Result<f64, EngineError> {
    if value.is_undefined() {
        return Ok(fallback);
    }
    match value {
        JsValue::String(text) if text == "Infinity" => return Ok(f64::INFINITY),
        JsValue::Number(number) if *number == f64::INFINITY => return Ok(f64::INFINITY),
        _ => {}
    }
    let parsed = numeric_input_to_number(value, label, options, false)?;
    if !parsed.is_finite() {
        return Ok(f64::INFINITY);
    }
    // `!(parsed > 0)`: parsed is finite, so this is `parsed <= 0`.
    if parsed <= 0.0 {
        return Err(make_error(
            ErrorCode::InvalidUncertainty,
            "Degrees of freedom must be positive or Infinity.",
            Some(details! { "path" => label, "value" => parsed }),
        ));
    }
    Ok(parsed)
}

/// `assertSafeMetadataPrimitive(value, path)`.
fn assert_safe_metadata_primitive(value: &JsValue, path: &str) -> Result<JsValue, EngineError> {
    match value {
        JsValue::Null | JsValue::String(_) | JsValue::Bool(_) => Ok(value.clone()),
        JsValue::Number(number) => {
            if !number.is_finite() {
                return Err(make_error(
                    ErrorCode::InvalidMetadata,
                    "Metadata numbers must be finite.",
                    Some(
                        details! { "path" => path, "value" => crate::numeric::number_text::number_to_string(*number) },
                    ),
                ));
            }
            Ok(JsValue::Number(if js::is_negative_zero(*number) {
                0.0
            } else {
                *number
            }))
        }
        other => Err(make_error(
            ErrorCode::InvalidMetadata,
            "Metadata values must be string, finite number, boolean, or null.",
            Some(details! {
                "path" => path,
                "valueType" => value_kind(other),
                "suggestedRemediation" => "Keep core audit metadata flat and JSON-serializable. Nested objects, arrays, functions, symbols, and undefined are not accepted.",
            }),
        )),
    }
}

/// `metadataForQuantity(quantity, symbol)`: the four strings, then the
/// metadata record's keys in sorted order (a key already there takes the new
/// value in its place). `None` when nothing was recorded.
fn metadata_for_quantity(quantity: &Record, symbol: &str) -> Result<Option<Details>, EngineError> {
    let mut metadata = Details::new();
    for key in METADATA_STRING_FIELDS {
        let value = field(quantity, key);
        if value.is_undefined() {
            continue;
        }
        let text = assert_string(
            value,
            &format!("{symbol}.{key}"),
            ErrorCode::InvalidMetadata,
        )?;
        set_detail(&mut metadata, key, JsValue::from(text));
    }
    let given = field(quantity, "metadata");
    if !given.is_undefined() {
        let path = format!("{symbol}.metadata");
        let record = assert_plain_record(
            given,
            &path,
            ErrorCode::InvalidMetadata,
            "Quantity metadata must be a flat plain object.",
        )?;
        assert_no_dangerous_keys(record, &path, ErrorCode::InvalidMetadata)?;
        let mut keys: Vec<&str> = record.keys().collect();
        js::sort_strings(&mut keys);
        for key in keys {
            let key_path = format!("{path}.{key}");
            if is_dangerous_key(key) {
                return Err(make_error(
                    ErrorCode::InvalidMetadata,
                    "Metadata contains an unsafe key.",
                    Some(details! { "path" => key_path, "key" => key }),
                ));
            }
            let value = assert_safe_metadata_primitive(field(record, key), &key_path)?;
            set_detail(&mut metadata, key, value);
        }
    }
    Ok(if metadata.is_empty() {
        None
    } else {
        Some(metadata)
    })
}

/// `quantity.estimate ?? quantity.value`, then `??` the Type A mean (its
/// exact text in decimal mode, its double in number mode): the first that is
/// neither `null` nor `undefined`.
fn given_estimate(quantity: &Record, type_a_mean: Option<JsValue>) -> Option<JsValue> {
    [field(quantity, "estimate"), field(quantity, "value")]
        .into_iter()
        .find(|value| !is_nullish(value))
        .cloned()
        .or(type_a_mean)
}

/// `resolveQuantity(symbol, quantity, options)`.
pub(super) fn resolve_quantity(
    symbol: &str,
    quantity: &Record,
    options: &NormalizedCalculationEngineOptions,
) -> Result<ResolvedQuantity, Failure> {
    let helper_options = numeric_validation_options_from_engine(options);
    let repeated = field(quantity, "repeatedObservations");
    let standard = field(quantity, "standardUncertainty");
    let type_b = field(quantity, "typeB");
    let external_source = quantity_has_external_type_b_source(quantity);
    let type_b_source = type_b_record_has_source(type_b);
    if !repeated.is_undefined() && (!standard.is_undefined() || external_source || type_b_source) {
        return Err(make_error(
            ErrorCode::InvalidUncertainty,
            "Repeated observations must not be combined with another uncertainty source on the same quantity.",
            Some(details! {
                "symbol" => symbol,
                "path" => format!("{symbol}.repeatedObservations"),
                "suggestedRemediation" => "Represent repeatability and other uncertainty sources as separate quantities in the measurement formula.",
            }),
        )
        .into());
    }
    let type_a = if repeated.is_undefined() {
        None
    } else {
        Some(type_a_from_repeated_observations(
            repeated,
            Some(&helper_options),
        )?)
    };

    // A Type A mean enters as its exact rational rendered at the engine's
    // precision in decimal mode, as its double in number mode.
    let type_a_mean = type_a.as_ref().map(|type_a| match options.numeric_mode {
        NumericMode::Decimal => JsValue::from(type_a.canonical_mean.as_str()),
        NumericMode::Number => JsValue::Number(type_a.mean),
    });
    let estimate_label = format!("{symbol}.estimate");
    let Some(estimate_value) = given_estimate(quantity, type_a_mean) else {
        return Err(make_error(
            ErrorCode::InvalidQuantity,
            "Quantity estimate is required and must be finite.",
            Some(details! { "symbol" => symbol, "path" => estimate_label }),
        )
        .into());
    };
    validate_numeric_input(
        &estimate_value,
        &numeric_limits(options, &estimate_label, false),
    )?;
    let (estimate_input, estimate_output, estimate_canonical) =
        canonicalize_estimate(&estimate_value, options, &estimate_label)?;

    let mut distribution = resolve_distribution(quantity, symbol)?;
    let standard_label = format!("{symbol}.standardUncertainty");
    let standard_uncertainty = if !standard.is_undefined() {
        if external_source || type_b_source {
            return Err(make_error(
                ErrorCode::InvalidTypeBConfiguration,
                "standardUncertainty must not be combined with Type B source fields on the same quantity.",
                Some(details! { "path" => standard_label, "symbol" => symbol }),
            )
            .into());
        }
        numeric_input_to_number(standard, &standard_label, options, false)?
    } else if let Some(type_a) = type_a
        .as_ref()
        .filter(|_| !external_source && !type_b_source)
    {
        if field(quantity, "distribution").is_undefined()
            && type_b_distribution(quantity).is_undefined()
        {
            distribution = TypeBDistribution::Normal;
        }
        type_a.standard_uncertainty
    } else if !type_b.is_undefined()
        || !field(quantity, "distribution").is_undefined()
        || external_source
    {
        if !type_b.is_undefined() && external_source && type_b_source {
            return Err(make_error(
                ErrorCode::InvalidTypeBConfiguration,
                "Do not split Type B source fields between quantity-level fields and quantity.typeB.",
                Some(details! { "path" => format!("{symbol}.typeB"), "symbol" => symbol }),
            )
            .into());
        }
        let type_b_result = type_b_standard_uncertainty(
            &type_b_input(quantity, distribution),
            Some(&helper_options),
        )?;
        distribution = type_b_result.distribution;
        type_b_result.standard_uncertainty
    } else {
        return Err(make_error(
            ErrorCode::InvalidUncertainty,
            "Quantity standard uncertainty is required.",
            Some(details! { "symbol" => symbol, "path" => standard_label }),
        )
        .into());
    };

    let standard_uncertainty = assert_finite_non_negative(standard_uncertainty, &standard_label)?;
    let degrees_of_freedom = parse_degrees_of_freedom(
        field(quantity, "degreesOfFreedom"),
        type_a
            .as_ref()
            .map_or(f64::INFINITY, |type_a| type_a.degrees_of_freedom),
        options,
        &format!("{symbol}.degreesOfFreedom"),
    )?;
    let sensitivity_value = field(quantity, "sensitivityCoefficient");
    let sensitivity_coefficient = if sensitivity_value.is_undefined() {
        None
    } else {
        Some(numeric_input_to_number(
            sensitivity_value,
            &format!("{symbol}.sensitivityCoefficient"),
            options,
            false,
        )?)
    };
    if let Some(coefficient) = sensitivity_coefficient
        && !coefficient.is_finite()
    {
        return Err(make_error(
            ErrorCode::InvalidInput,
            "Sensitivity coefficient must be finite.",
            Some(details! {
                "symbol" => symbol,
                "path" => format!("{symbol}.sensitivityCoefficient"),
            }),
        )
        .into());
    }

    let metadata = metadata_for_quantity(quantity, symbol)?;
    Ok(ResolvedQuantity {
        symbol: symbol.to_owned(),
        estimate_input,
        estimate_output,
        estimate_canonical,
        standard_uncertainty,
        degrees_of_freedom,
        distribution,
        unit: field(quantity, "unit").as_str().map(str::to_owned),
        sensitivity_coefficient,
        metadata,
    })
}

/// The Type B input, assembled as the reference spreads it:
/// `{ ...typeB, distribution, halfWidth?, lowerLimit?, upperLimit?,
/// expandedUncertainty?, coverageFactor? }`, a quantity-level field only when
/// it is not `undefined`. A key the typeB record already has keeps its place.
fn type_b_input(quantity: &Record, distribution: TypeBDistribution) -> JsValue {
    let mut entries: Vec<(String, JsValue)> = match field(quantity, "typeB") {
        JsValue::Object(type_b) => type_b
            .entries()
            .map(|(key, value)| (key.to_owned(), value.clone()))
            .collect(),
        _ => Vec::new(),
    };
    set_detail(
        &mut entries,
        "distribution",
        JsValue::from(distribution.as_str()),
    );
    for key in EXTERNAL_TYPE_B_FIELDS {
        let value = field(quantity, key);
        if !value.is_undefined() {
            set_detail(&mut entries, key, value.clone());
        }
    }
    JsValue::object_in_js_order(entries)
}
