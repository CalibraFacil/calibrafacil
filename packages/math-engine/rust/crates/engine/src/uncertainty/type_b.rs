//! Port of `src/uncertainty/type-b.ts`: the standard uncertainty of a Type B
//! source from its distribution and one documented way of stating it.
//!
//! The branches run in the reference's order, and so do the checks inside
//! them: which error a malformed input gets depends on it (README rule 8).

use std::cmp::Ordering;

use crate::details;
use crate::errors::{Details, EngineError, ErrorCode, Failure, make_error};
use crate::js;
use crate::numeric::backend::NumberBackend;
use crate::numeric::types::NumericBackend;
use crate::uncertainty::type_a::normalize_numeric_validation_options;
use crate::validation::shape::{assert_plain_record, value_kind};
use crate::value::{JsValue, Record};

/// `TypeBDistribution`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TypeBDistribution {
    Normal,
    Rectangular,
    Uniform,
    Triangular,
    UShaped,
    Arcsine,
    Custom,
}

/// `SUPPORTED_TYPE_B_DISTRIBUTIONS`, in the reference's order.
const SUPPORTED_TYPE_B_DISTRIBUTIONS: [TypeBDistribution; 7] = [
    TypeBDistribution::Normal,
    TypeBDistribution::Rectangular,
    TypeBDistribution::Uniform,
    TypeBDistribution::Triangular,
    TypeBDistribution::UShaped,
    TypeBDistribution::Arcsine,
    TypeBDistribution::Custom,
];

impl TypeBDistribution {
    /// The name the reference uses: `"u-shaped"` for [`TypeBDistribution::UShaped`].
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            TypeBDistribution::Normal => "normal",
            TypeBDistribution::Rectangular => "rectangular",
            TypeBDistribution::Uniform => "uniform",
            TypeBDistribution::Triangular => "triangular",
            TypeBDistribution::UShaped => "u-shaped",
            TypeBDistribution::Arcsine => "arcsine",
            TypeBDistribution::Custom => "custom",
        }
    }

    /// The distribution named `name`, when the reference supports it.
    #[must_use]
    pub fn from_name(name: &str) -> Option<TypeBDistribution> {
        SUPPORTED_TYPE_B_DISTRIBUTIONS
            .into_iter()
            .find(|distribution| distribution.as_str() == name)
    }

    /// `divisorForDistribution`: the fixed divisors are computed with `sqrt`
    /// (correctly rounded, so the same in every runtime).
    #[must_use]
    pub fn fixed_divisor(self) -> f64 {
        match self {
            TypeBDistribution::Rectangular | TypeBDistribution::Uniform => 3.0f64.sqrt(),
            TypeBDistribution::Triangular => 6.0f64.sqrt(),
            TypeBDistribution::UShaped | TypeBDistribution::Arcsine => 2.0f64.sqrt(),
            TypeBDistribution::Normal | TypeBDistribution::Custom => 1.0,
        }
    }
}

/// `TypeBUncertaintyResult["source"]`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TypeBSource {
    StandardUncertainty,
    HalfWidth,
    Limits,
    ExpandedUncertainty,
}

impl TypeBSource {
    /// The name the reference uses (`"standardUncertainty"`, `"halfWidth"`,
    /// `"limits"`, `"expandedUncertainty"`).
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            TypeBSource::StandardUncertainty => "standardUncertainty",
            TypeBSource::HalfWidth => "halfWidth",
            TypeBSource::Limits => "limits",
            TypeBSource::ExpandedUncertainty => "expandedUncertainty",
        }
    }
}

/// `TypeBUncertaintyResult`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct TypeBUncertaintyResult {
    pub distribution: TypeBDistribution,
    pub standard_uncertainty: f64,
    pub divisor: f64,
    pub source: TypeBSource,
}

impl TypeBUncertaintyResult {
    /// The result object, keys in the reference's order.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        JsValue::object(vec![
            (
                "distribution".to_owned(),
                JsValue::from(self.distribution.as_str()),
            ),
            (
                "standardUncertainty".to_owned(),
                JsValue::Number(self.standard_uncertainty),
            ),
            ("divisor".to_owned(), JsValue::Number(self.divisor)),
            ("source".to_owned(), JsValue::from(self.source.as_str())),
        ])
    }
}

/// `ALLOWED_TYPE_B_FIELDS`.
const ALLOWED_TYPE_B_FIELDS: [&str; 8] = [
    "distribution",
    "standardUncertainty",
    "halfWidth",
    "lowerLimit",
    "upperLimit",
    "expandedUncertainty",
    "coverageFactor",
    "divisor",
];

static UNDEFINED: JsValue = JsValue::Undefined;

/// `record[key]`: `undefined` when the record has no such own property.
fn field<'a>(record: &'a Record, key: &str) -> &'a JsValue {
    record.get(key).unwrap_or(&UNDEFINED)
}

/// `finiteNonNegative`.
fn finite_non_negative(value: f64, label: &str) -> Result<f64, EngineError> {
    if !value.is_finite() || value < 0.0 {
        return Err(make_error(
            ErrorCode::InvalidUncertainty,
            format!("{label} must be finite and non-negative."),
            Some(details! { "path" => label, "value" => value }),
        ));
    }
    Ok(value)
}

/// `finitePositive`: `!(value > 0)` is also true of NaN.
fn finite_positive(value: f64, label: &str) -> Result<f64, EngineError> {
    if !value.is_finite() || value.partial_cmp(&0.0) != Some(Ordering::Greater) {
        return Err(make_error(
            ErrorCode::InvalidUncertainty,
            format!("{label} must be finite and positive."),
            Some(details! { "path" => label, "value" => value }),
        ));
    }
    Ok(value)
}

/// `backendFromOptions`.
fn backend_from_options(options: Option<&JsValue>) -> Result<NumberBackend, EngineError> {
    Ok(normalize_numeric_validation_options(options)?.number_backend())
}

/// `assertSupportedTypeBDistribution(value, path = "distribution")`, the path
/// quoted as the caller gave it.
fn assert_supported_with_path(
    value: &JsValue,
    path: &JsValue,
) -> Result<TypeBDistribution, EngineError> {
    if let JsValue::String(name) = value
        && let Some(distribution) = TypeBDistribution::from_name(name)
    {
        return Ok(distribution);
    }
    let mut supported: Vec<&str> = SUPPORTED_TYPE_B_DISTRIBUTIONS
        .iter()
        .map(|distribution| distribution.as_str())
        .collect();
    js::sort_strings(&mut supported);
    let quoted = match value {
        JsValue::String(text) => JsValue::from(text.as_str()),
        other => JsValue::from(value_kind(other)),
    };
    Err(make_error(
        ErrorCode::InvalidDistribution,
        "Type B distribution is not supported by this package.",
        Some(vec![
            ("path".to_owned(), path.clone()),
            ("value".to_owned(), quoted),
            (
                "supportedDistributions".to_owned(),
                JsValue::string_array(&supported),
            ),
        ]),
    ))
}

/// `assertSupportedTypeBDistribution(value, path)`.
pub fn assert_supported_type_b_distribution(
    value: &JsValue,
    path: &str,
) -> Result<TypeBDistribution, EngineError> {
    assert_supported_with_path(value, &JsValue::from(path))
}

/// `assertSupportedTypeBDistribution(value, path)` at the boundary: `path`
/// as the caller passed it (`None` or `undefined` is the default
/// `"distribution"`), the result the distribution's name.
pub fn assert_supported_type_b_distribution_js(
    value: &JsValue,
    path: Option<&JsValue>,
) -> Result<JsValue, EngineError> {
    let default = JsValue::from("distribution");
    let path = match path {
        None | Some(JsValue::Undefined) => &default,
        Some(other) => other,
    };
    assert_supported_with_path(value, path).map(|distribution| JsValue::from(distribution.as_str()))
}

/// `validateTypeBShape`.
fn validate_type_b_shape(input: &JsValue) -> Result<&Record, EngineError> {
    let record = assert_plain_record(
        input,
        "typeB",
        ErrorCode::InvalidInputShape,
        "Type B uncertainty input must be a plain object.",
    )?;
    if let Some(key) = record
        .keys()
        .find(|key| !ALLOWED_TYPE_B_FIELDS.contains(key))
    {
        return Err(make_error(
            ErrorCode::InvalidTypeBConfiguration,
            "Type B uncertainty input contains an unsupported field.",
            Some(details! { "path" => format!("typeB.{key}"), "field" => key }),
        ));
    }
    Ok(record)
}

/// `failAmbiguous`: the remediation first, then the details given.
fn fail_ambiguous(message: &str, details: Details) -> Failure {
    let mut all: Details = details! {
        "suggestedRemediation" => "Provide exactly one documented Type B uncertainty source for the selected distribution.",
    };
    for (key, value) in details {
        crate::errors::set_detail(&mut all, &key, value);
    }
    make_error(ErrorCode::InvalidTypeBConfiguration, message, Some(all)).into()
}

/// `{ distribution }`.
fn distribution_detail(distribution: TypeBDistribution) -> Details {
    details! { "distribution" => distribution.as_str() }
}

/// `typeBStandardUncertainty(input, options = {})`.
pub fn type_b_standard_uncertainty(
    input: &JsValue,
    options: Option<&JsValue>,
) -> Result<TypeBUncertaintyResult, Failure> {
    let record = validate_type_b_shape(input)?;
    let backend = backend_from_options(options)?;
    let distribution = assert_supported_with_path(
        field(record, "distribution"),
        &JsValue::from("distribution"),
    )?;

    let has_standard = record.has_own("standardUncertainty");
    let has_half_width = record.has_own("halfWidth");
    let has_lower = record.has_own("lowerLimit");
    let has_upper = record.has_own("upperLimit");
    let has_expanded = record.has_own("expandedUncertainty");
    let has_coverage = record.has_own("coverageFactor");
    let has_divisor = record.has_own("divisor");
    let has_limits = has_lower || has_upper;

    if has_standard {
        if has_half_width || has_limits || has_expanded || has_coverage || has_divisor {
            return Err(fail_ambiguous(
                "standardUncertainty must not be combined with other Type B source fields.",
                distribution_detail(distribution),
            ));
        }
        let standard_uncertainty = finite_non_negative(
            backend.from_input(field(record, "standardUncertainty"), "standardUncertainty")?,
            "standardUncertainty",
        )?;
        return Ok(TypeBUncertaintyResult {
            distribution,
            standard_uncertainty,
            divisor: 1.0,
            source: TypeBSource::StandardUncertainty,
        });
    }

    if distribution == TypeBDistribution::Normal {
        if has_half_width || has_limits || has_divisor {
            return Err(fail_ambiguous(
                "Normal Type B uncertainty does not accept halfWidth, limits, or divisor without an explicit documented conversion.",
                distribution_detail(distribution),
            ));
        }
        if !has_expanded || !has_coverage {
            return Err(fail_ambiguous(
                "Normal Type B uncertainty requires either standardUncertainty or both expandedUncertainty and coverageFactor.",
                distribution_detail(distribution),
            ));
        }
        let expanded_uncertainty = finite_non_negative(
            backend.from_input(field(record, "expandedUncertainty"), "expandedUncertainty")?,
            "expandedUncertainty",
        )?;
        let coverage_factor = finite_positive(
            backend.from_input(field(record, "coverageFactor"), "coverageFactor")?,
            "coverageFactor",
        )?;
        return Ok(TypeBUncertaintyResult {
            distribution,
            standard_uncertainty: expanded_uncertainty / coverage_factor,
            divisor: coverage_factor,
            source: TypeBSource::ExpandedUncertainty,
        });
    }

    if has_expanded || has_coverage {
        return Err(fail_ambiguous(
            "expandedUncertainty and coverageFactor are currently supported only for normal Type B configuration.",
            distribution_detail(distribution),
        ));
    }

    let half_width = resolve_half_width(record, &backend)?;
    let source = if has_half_width {
        TypeBSource::HalfWidth
    } else {
        TypeBSource::Limits
    };
    if distribution == TypeBDistribution::Custom {
        if !has_divisor {
            return Err(fail_ambiguous(
                "Custom Type B uncertainty requires standardUncertainty or an explicit divisor with halfWidth/limits.",
                distribution_detail(distribution),
            ));
        }
        let divisor = finite_positive(
            backend.from_input(field(record, "divisor"), "divisor")?,
            "divisor",
        )?;
        return Ok(TypeBUncertaintyResult {
            distribution,
            standard_uncertainty: half_width / divisor,
            divisor,
            source,
        });
    }

    if has_divisor {
        return Err(fail_ambiguous(
            "divisor is accepted only for custom Type B configuration.",
            distribution_detail(distribution),
        ));
    }
    let divisor = distribution.fixed_divisor();
    Ok(TypeBUncertaintyResult {
        distribution,
        standard_uncertainty: half_width / divisor,
        divisor,
        source,
    })
}

/// `typeBStandardUncertainty` at the boundary: the result as the value the
/// reference returns.
pub fn type_b_standard_uncertainty_js(
    input: &JsValue,
    options: Option<&JsValue>,
) -> Result<JsValue, Failure> {
    type_b_standard_uncertainty(input, options).map(|result| result.to_js())
}

/// `resolveHalfWidth`.
fn resolve_half_width(record: &Record, backend: &NumberBackend) -> Result<f64, Failure> {
    let has_half_width = record.has_own("halfWidth");
    let has_lower = record.has_own("lowerLimit");
    let has_upper = record.has_own("upperLimit");
    if has_half_width && (has_lower || has_upper) {
        return Err(fail_ambiguous(
            "halfWidth and limits must not be combined in one Type B configuration.",
            details! {
                "hasHalfWidth" => has_half_width,
                "hasLower" => has_lower,
                "hasUpper" => has_upper,
            },
        ));
    }
    if has_half_width {
        return Ok(finite_non_negative(
            backend.from_input(field(record, "halfWidth"), "halfWidth")?,
            "halfWidth",
        )?);
    }
    if has_lower != has_upper {
        return Err(fail_ambiguous(
            "lowerLimit and upperLimit must be provided together.",
            details! { "hasLower" => has_lower, "hasUpper" => has_upper },
        ));
    }
    if has_lower && has_upper {
        let lower = backend.from_input(field(record, "lowerLimit"), "lowerLimit")?;
        let upper = backend.from_input(field(record, "upperLimit"), "upperLimit")?;
        if !matches!(
            upper.partial_cmp(&lower),
            Some(Ordering::Greater | Ordering::Equal)
        ) {
            return Err(make_error(
                ErrorCode::InvalidUncertainty,
                "upperLimit must be greater than or equal to lowerLimit.",
                Some(details! { "lowerLimit" => lower, "upperLimit" => upper }),
            )
            .into());
        }
        return Ok((upper - lower) / 2.0);
    }
    Err(fail_ambiguous(
        "Type B uncertainty requires standardUncertainty, halfWidth, limits, or an expanded-normal configuration.",
        details! { "distribution" => field(record, "distribution") },
    ))
}

#[cfg(test)]
mod tests;
