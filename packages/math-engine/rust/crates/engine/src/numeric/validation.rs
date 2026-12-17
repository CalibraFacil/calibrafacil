//! Port of `src/numeric/validation.ts`.
//!
//! The functions that take `unknown` or `NumericInput` in the reference take a
//! [`JsValue`] here, so a malformed input meets the same check in the same
//! order. Where the reference compares a length or a count with a limit
//! (`raw.length > limits.maxInputLength`), the comparison is between numbers,
//! as in JavaScript.

use crate::details;
use crate::errors::{Details, EngineError, ErrorCode, make_error, set_detail};
use crate::js;
use crate::numeric::number_text::{number_to_string, parse_number};
use crate::validation::shape::value_kind;
use crate::value::JsValue;

/// `NumericValidationLimits`.
#[derive(Clone, Debug)]
pub struct NumericValidationLimits {
    pub max_exponent_magnitude: f64,
    pub max_input_length: f64,
    pub max_significant_digits: f64,
    /// `label`: `None` is "not given", and reads as `"value"`.
    pub label: Option<String>,
    pub allow_positive_infinity: bool,
    pub require_number_safe_for_double: bool,
}

impl NumericValidationLimits {
    /// `limits.label ?? "value"`.
    #[must_use]
    pub fn label(&self) -> &str {
        self.label.as_deref().unwrap_or("value")
    }

    /// `{ ...limits, label }`.
    #[must_use]
    fn with_label(&self, label: &str) -> NumericValidationLimits {
        NumericValidationLimits {
            label: Some(label.to_owned()),
            ..self.clone()
        }
    }
}

/// `ValidatedNumericString`.
#[derive(Clone, Debug)]
pub struct ValidatedNumericString {
    pub raw: String,
    pub canonical_coefficient: String,
    /// `""` or `"-"`.
    pub sign: &'static str,
    pub integer_part: String,
    pub fraction_part: String,
    /// `Number(exponentRaw)`: `-0` for `"1e-0"`, as in the reference.
    pub exponent: f64,
    pub significant_digits: usize,
}

impl ValidatedNumericString {
    /// The object the reference returns, in its key order.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        JsValue::object(vec![
            ("raw".to_owned(), JsValue::from(&self.raw)),
            (
                "canonicalCoefficient".to_owned(),
                JsValue::from(&self.canonical_coefficient),
            ),
            ("sign".to_owned(), JsValue::from(self.sign)),
            ("integerPart".to_owned(), JsValue::from(&self.integer_part)),
            (
                "fractionPart".to_owned(),
                JsValue::from(&self.fraction_part),
            ),
            ("exponent".to_owned(), JsValue::Number(self.exponent)),
            (
                "significantDigits".to_owned(),
                JsValue::from_usize(self.significant_digits),
            ),
        ])
    }
}

const MAX_NUMBER_ABS_FOR_DOUBLE_OPERATIONS: f64 = 1e100;

/// `/^0+/u` removed.
fn strip_leading_zeros(text: &str) -> &str {
    text.trim_start_matches('0')
}

/// `/^[+-]?(?:(?:\d+(?:\.\d*)?)|(?:\.\d+))(?:[eE][+-]?\d+)?$/u` (`DECIMAL_PATTERN`).
fn matches_decimal_pattern(text: &str) -> bool {
    let unsigned = text.strip_prefix(['+', '-']).unwrap_or(text);
    let (coefficient, exponent) = match unsigned.find(['e', 'E']) {
        Some(index) => (
            unsigned.get(..index).unwrap_or_default(),
            unsigned.get(index..).and_then(|rest| rest.get(1..)),
        ),
        None => (unsigned, None),
    };
    let all_digits = |part: &str| part.bytes().all(|byte| byte.is_ascii_digit());
    let coefficient_ok = match coefficient.split_once('.') {
        Some((integer, fraction)) => {
            all_digits(integer)
                && all_digits(fraction)
                && (!integer.is_empty() || !fraction.is_empty())
        }
        None => !coefficient.is_empty() && all_digits(coefficient),
    };
    let exponent_ok = match exponent {
        None => true,
        Some(exponent) => {
            let digits = exponent.strip_prefix(['+', '-']).unwrap_or(exponent);
            !digits.is_empty() && all_digits(digits)
        }
    };
    coefficient_ok && exponent_ok
}

/// `decimalIdentity`: sign, significant digits and decimal exponent, however
/// the text was written ("0.10", "1e-1" and "0.1" all give "1e-1").
fn decimal_identity(text: &str) -> String {
    let negative = text.starts_with('-');
    let unsigned = if text.starts_with('-') || text.starts_with('+') {
        js::utf16_slice_from(text, 1)
    } else {
        text.to_owned()
    };
    let lower = unsigned.to_lowercase();
    // `const [coefficient = "0", exponentText = "0"] = lower.split("e")`: a
    // default applies only to a missing piece, never to an empty one.
    let mut pieces = lower.split('e');
    let coefficient = pieces.next().unwrap_or("0");
    let exponent_text = pieces.next().unwrap_or("0");
    let mut parts = coefficient.split('.');
    let integer_part = parts.next().unwrap_or("");
    let fraction_part = parts.next().unwrap_or("");
    let joined = format!("{integer_part}{fraction_part}");
    let mut digits = strip_leading_zeros(&joined);
    if digits.is_empty() {
        return "0".to_owned();
    }
    let mut trailing_zeros = 0.0f64;
    while let Some(shorter) = digits.strip_suffix('0') {
        digits = shorter;
        trailing_zeros += 1.0;
    }
    let exponent = parse_number(exponent_text) - js::usize_to_f64(js::utf16_len(fraction_part))
        + trailing_zeros;
    format!(
        "{}{}e{}",
        if negative { "-" } else { "" },
        digits,
        number_to_string(exponent)
    )
}

/// `roundTripsThroughDouble`: the text survives a `Number()` conversion unchanged.
#[must_use]
pub fn round_trips_through_double(text: &str) -> bool {
    let numeric = parse_number(text);
    numeric.is_finite() && decimal_identity(text) == decimal_identity(&number_to_string(numeric))
}

/// `describeRejectedInput`: a string (cut to 200 UTF-16 units and an
/// ellipsis), an object or function by its kind, anything else by `String()`.
#[must_use]
pub fn describe_rejected_input(raw: &JsValue) -> String {
    match raw {
        JsValue::String(text) => {
            if js::utf16_len(text) > 200 {
                format!("{}…", js::utf16_slice(text, 0, 200))
            } else {
                text.clone()
            }
        }
        JsValue::Null
        | JsValue::Array(_)
        | JsValue::Object(_)
        | JsValue::Exotic { .. }
        | JsValue::Function
        | JsValue::Accessor => value_kind(raw).to_owned(),
        // String() of a primitive runs no caller code; a symbol prints as
        // "Symbol(description)", the only place a rejected value is quoted.
        other => js::string_call(other).unwrap_or_default(),
    }
}

/// `codeForNumericInput`: the `INVALID_NUMERIC_INPUT` error, with `extra`
/// spread after the common details.
fn code_for_numeric_input(raw: &JsValue, label: &str, reason: &str, extra: Details) -> EngineError {
    let mut details = details! {
        "path" => label,
        "value" => describe_rejected_input(raw),
        "reason" => reason,
        "suggestedRemediation" => "Use a finite decimal literal within the configured size, significant-digit, and exponent limits.",
    };
    for (key, value) in extra {
        set_detail(&mut details, &key, value);
    }
    make_error(
        ErrorCode::InvalidNumericInput,
        format!("{label} must be a finite decimal numeric value."),
        Some(details),
    )
}

/// `numberInputText`: the decimal text of a number in plain positional
/// notation (the shortest round-tripping digits, never an exponent).
#[must_use]
pub fn number_input_text(value: f64) -> String {
    let text = number_to_string(value);
    let Some(exponent_index) = text.find('e') else {
        return text;
    };
    let negative = text.starts_with('-');
    let coefficient = text
        .get(usize::from(negative)..exponent_index)
        .unwrap_or_default();
    let exponent = parse_number(
        text.get(exponent_index.saturating_add(1)..)
            .unwrap_or_default(),
    );
    let (integer_part, fraction_part) = coefficient.split_once('.').unwrap_or((coefficient, ""));
    let digits = format!("{integer_part}{fraction_part}");
    // integerPart.length + exponent: a double's exponent is within ±324, the
    // lengths within 17, so these are small integers.
    let point = js::usize_to_f64(integer_part.len()) + exponent;
    let digit_count = js::usize_to_f64(digits.len());
    let plain = if point <= 0.0 {
        let zeros = js::f64_to_usize_exact(-point).unwrap_or(0);
        format!("0.{}{}", "0".repeat(zeros), digits)
    } else if point >= digit_count {
        let zeros = js::f64_to_usize_exact(point - digit_count).unwrap_or(0);
        format!("{}{}", digits, "0".repeat(zeros))
    } else {
        let split = js::f64_to_usize_exact(point).unwrap_or(0);
        format!(
            "{}.{}",
            digits.get(..split).unwrap_or_default(),
            digits.get(split..).unwrap_or_default()
        )
    };
    if negative { format!("-{plain}") } else { plain }
}

/// `assertFiniteNumberInput`.
pub fn assert_finite_number_input(
    value: f64,
    limits: &NumericValidationLimits,
) -> Result<f64, EngineError> {
    let label = limits.label();
    if !value.is_finite() {
        if value == f64::INFINITY && limits.allow_positive_infinity {
            return Ok(value);
        }
        return Err(code_for_numeric_input(
            &JsValue::Number(value),
            label,
            "non_finite",
            Details::new(),
        ));
    }
    if js::is_negative_zero(value) {
        return Ok(0.0);
    }
    validate_numeric_string_text(&number_input_text(value), &limits.with_label(label))?;
    Ok(value)
}

/// `validateNumericInput`: a number (by its plain text) or a string.
pub fn validate_numeric_input(
    value: &JsValue,
    limits: &NumericValidationLimits,
) -> Result<ValidatedNumericString, EngineError> {
    let label = limits.label();
    let labelled = limits.with_label(label);
    if let JsValue::Number(number) = value {
        if !number.is_finite() {
            assert_finite_number_input(*number, &labelled)?;
        }
        return validate_numeric_string_text(&number_input_text(*number), &labelled);
    }
    validate_numeric_string(value, &labelled)
}

/// `validateNumericString` on a string.
pub fn validate_numeric_string_text(
    raw: &str,
    limits: &NumericValidationLimits,
) -> Result<ValidatedNumericString, EngineError> {
    let label = limits.label();
    let raw_value = || JsValue::from(raw);
    let raw_length = js::utf16_len(raw);
    if raw_length == 0 {
        return Err(code_for_numeric_input(
            &raw_value(),
            label,
            "empty_string",
            Details::new(),
        ));
    }
    if js::usize_to_f64(raw_length) > limits.max_input_length {
        return Err(code_for_numeric_input(
            &raw_value(),
            label,
            "input_too_long",
            details! { "maxInputLength" => limits.max_input_length, "actualLength" => JsValue::from_usize(raw_length) },
        ));
    }
    let text = js::trim(raw);
    if text.is_empty() {
        return Err(code_for_numeric_input(
            &raw_value(),
            label,
            "blank_string",
            Details::new(),
        ));
    }
    if text.len() != raw.len() {
        return Err(code_for_numeric_input(
            &raw_value(),
            label,
            "surrounding_whitespace",
            Details::new(),
        ));
    }
    if text == "Infinity" && limits.allow_positive_infinity {
        return Ok(ValidatedNumericString {
            raw: text.to_owned(),
            canonical_coefficient: "Infinity".to_owned(),
            sign: "",
            integer_part: "Infinity".to_owned(),
            fraction_part: String::new(),
            exponent: 0.0,
            significant_digits: 8,
        });
    }
    if !matches_decimal_pattern(text) {
        return Err(code_for_numeric_input(
            &raw_value(),
            label,
            "invalid_decimal_syntax",
            Details::new(),
        ));
    }

    let sign = if text.starts_with('-') { "-" } else { "" };
    let unsigned = text.strip_prefix(['-', '+']).unwrap_or(text);
    // `Math.max(unsigned.indexOf("e"), unsigned.indexOf("E"))`: the pattern
    // allows one exponent marker at most.
    let exponent_index = unsigned.find(['e', 'E']);
    let coefficient = match exponent_index {
        Some(index) => unsigned.get(..index).unwrap_or_default(),
        None => unsigned,
    };
    let exponent_raw = match exponent_index {
        Some(index) => unsigned.get(index.saturating_add(1)..).unwrap_or_default(),
        None => "0",
    };

    if exponent_raw.len() > 8 {
        return Err(code_for_numeric_input(
            &raw_value(),
            label,
            "exponent_too_long",
            details! { "maxExponentMagnitude" => limits.max_exponent_magnitude },
        ));
    }
    let exponent = parse_number(exponent_raw);
    if !js::is_safe_integer(exponent) {
        return Err(code_for_numeric_input(
            &raw_value(),
            label,
            "unsafe_exponent",
            details! { "exponent" => exponent_raw },
        ));
    }
    if exponent.abs() > limits.max_exponent_magnitude {
        return Err(make_error(
            ErrorCode::ExponentTooLarge,
            format!("{label} exponent exceeds the configured limit."),
            Some(details! {
                "path" => label,
                "exponent" => exponent,
                "maxExponentMagnitude" => limits.max_exponent_magnitude,
                "suggestedRemediation" => "Reduce the exponent magnitude or increase maxExponentMagnitude after a validation review.",
            }),
        ));
    }

    let (integer_raw, fraction_raw) = coefficient.split_once('.').unwrap_or((coefficient, ""));
    let integer_part = if integer_raw.is_empty() {
        "0"
    } else {
        integer_raw
    };
    let fraction_part = fraction_raw;
    let joined = format!("{integer_part}{fraction_part}");
    let significant_text = strip_leading_zeros(&joined);
    let significant_digits = if significant_text.is_empty() {
        1
    } else {
        significant_text.len()
    };
    if js::usize_to_f64(significant_digits) > limits.max_significant_digits {
        return Err(code_for_numeric_input(
            &raw_value(),
            label,
            "too_many_significant_digits",
            details! {
                "significantDigits" => JsValue::from_usize(significant_digits),
                "maxSignificantDigits" => limits.max_significant_digits,
            },
        ));
    }

    if limits.require_number_safe_for_double {
        let numeric = parse_number(text);
        if !numeric.is_finite() {
            return Err(make_error(
                ErrorCode::NumericOverflow,
                format!("{label} cannot be represented as a finite JavaScript number."),
                Some(details! {
                    "path" => label,
                    "value" => text,
                    "suggestedRemediation" => "Provide explicit sensitivity coefficients or use a smaller nominal value for double-precision operations.",
                }),
            ));
        }
        if numeric.abs() > MAX_NUMBER_ABS_FOR_DOUBLE_OPERATIONS {
            return Err(make_error(
                ErrorCode::UnsafeNumericRange,
                format!(
                    "{label} is outside the safe range for deterministic double-precision differentiation."
                ),
                Some(details! {
                    "path" => label,
                    "value" => text,
                    "maxAbs" => MAX_NUMBER_ABS_FOR_DOUBLE_OPERATIONS,
                    "suggestedRemediation" => "Provide explicit sensitivity coefficients for variables with very large nominal values.",
                }),
            ));
        }
        if !round_trips_through_double(text) {
            return Err(make_error(
                ErrorCode::UnsafeNumericRange,
                format!("{label} loses decimal precision when converted to a JavaScript number."),
                Some(details! {
                    "path" => label,
                    "value" => text,
                    "roundedValue" => number_to_string(numeric),
                    "suggestedRemediation" => "Provide explicit sensitivity coefficients or use inputs that round-trip through double precision.",
                }),
            ));
        }
    }

    Ok(ValidatedNumericString {
        raw: text.to_owned(),
        canonical_coefficient: coefficient.to_owned(),
        sign,
        integer_part: integer_part.to_owned(),
        fraction_part: fraction_part.to_owned(),
        exponent,
        significant_digits,
    })
}

/// `validateNumericString(raw, limits)` with `raw` of any type: a non-string
/// is refused first, as `not_string_or_number`.
pub fn validate_numeric_string(
    raw: &JsValue,
    limits: &NumericValidationLimits,
) -> Result<ValidatedNumericString, EngineError> {
    match raw {
        JsValue::String(text) => validate_numeric_string_text(text, limits),
        other => Err(code_for_numeric_input(
            other,
            limits.label(),
            "not_string_or_number",
            Details::new(),
        )),
    }
}

/// `assertFiniteResult`.
pub fn assert_finite_result(value: f64, label: &str) -> Result<f64, EngineError> {
    if !value.is_finite() {
        return Err(make_error(
            ErrorCode::NonFiniteResult,
            format!("{label} produced a non-finite result."),
            Some(details! { "path" => label, "value" => number_to_string(value) }),
        ));
    }
    if js::is_negative_zero(value) {
        return Ok(0.0);
    }
    Ok(value)
}

/// `safeNumberFromInput`.
pub fn safe_number_from_input(
    value: &JsValue,
    limits: &NumericValidationLimits,
) -> Result<f64, EngineError> {
    let label = limits.label();
    let validation = validate_numeric_input(value, limits)?;
    if validation.raw == "Infinity" && limits.allow_positive_infinity {
        return Ok(f64::INFINITY);
    }
    let numeric = parse_number(&validation.raw);
    if !numeric.is_finite() {
        return Err(make_error(
            ErrorCode::NumericOverflow,
            format!("{label} cannot be represented as a finite JavaScript number."),
            Some(details! { "path" => label, "value" => validation.raw.as_str() }),
        ));
    }
    // `validation.raw.split(/e/iu)[0]` holds a digit 1-9.
    let coefficient = validation.raw.split(['e', 'E']).next().unwrap_or_default();
    if numeric == 0.0 && coefficient.bytes().any(|byte| matches!(byte, b'1'..=b'9')) {
        return Err(make_error(
            ErrorCode::UnsafeNumericRange,
            format!("{label} is too small to be represented as a JavaScript number."),
            Some(details! { "path" => label, "value" => validation.raw.as_str() }),
        ));
    }
    Ok(if js::is_negative_zero(numeric) {
        0.0
    } else {
        numeric
    })
}

#[cfg(test)]
mod tests;
