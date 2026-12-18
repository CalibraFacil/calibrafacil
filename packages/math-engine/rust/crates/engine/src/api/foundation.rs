//! The foundation's ops: the audit functions and the numeric-text internals.

use super::{Call, OpError, OpResult};
use crate::audit::canonical_json::canonical_json;
use crate::audit::fingerprint::{fingerprint_canonical, fingerprint_text, stable_hash};
use crate::numeric::elementary;
use crate::numeric::number_text::canonical_round_trip_number;
use crate::numeric::validation::{
    NumericValidationLimits, number_input_text, round_trips_through_double, validate_numeric_string,
};
use crate::value::JsValue;

/// The foundation's [`super::AreaDispatch`].
pub fn dispatch(call: &Call<'_>) -> Option<OpResult> {
    let result = match call.op {
        "info" => info_op(call),
        "canonicalJson" => canonical_json(call.arg(0))
            .map(JsValue::from)
            .map_err(OpError::from),
        "fingerprintCanonical" => fingerprint_canonical(call.arg(0), call.optional_arg(1))
            .map(JsValue::from)
            .map_err(OpError::from),
        "fingerprintText" => fingerprint_text(call.arg(0), call.optional_arg(1))
            .map(JsValue::from)
            .map_err(OpError::from),
        "stableHash" => stable_hash(call.arg(0))
            .map(JsValue::from)
            .map_err(OpError::from),
        "internal.validateNumericString" => validate_numeric_string_op(call),
        "internal.numberInputText" => {
            number_arg(call, 0).map(|x| JsValue::from(number_input_text(x)))
        }
        "internal.roundTripsThroughDouble" => {
            string_arg(call, 0).map(|text| JsValue::Bool(round_trips_through_double(text)))
        }
        "internal.canonicalRoundTripNumber" => number_arg(call, 0)
            .and_then(|x| canonical_round_trip_number(x).map_err(OpError::from))
            .map(JsValue::from),
        "internal.elementary" => elementary_op(call),
        _ => return None,
    };
    Some(result)
}

/// `info`: what this build is. `engine` is the crate's version, `reference` the
/// reference's version it reproduces, `protocol` the wire protocol's, `ops` the
/// ops this build answers. It takes no arguments.
fn info_op(call: &Call<'_>) -> OpResult {
    if !call.args.is_empty() {
        return Err(protocol("info takes no arguments"));
    }
    Ok(JsValue::object(vec![
        (
            "engine".to_owned(),
            JsValue::from(env!("CARGO_PKG_VERSION")),
        ),
        (
            "reference".to_owned(),
            JsValue::from(crate::REFERENCE_ENGINE_VERSION),
        ),
        (
            "protocol".to_owned(),
            JsValue::Number(f64::from(super::ops::PROTOCOL_VERSION)),
        ),
        (
            "ops".to_owned(),
            JsValue::string_array(&super::ops::answered()),
        ),
    ]))
}

fn protocol(message: impl Into<String>) -> OpError {
    OpError::Protocol(message.into())
}

fn number_arg(call: &Call<'_>, index: usize) -> Result<f64, OpError> {
    call.arg(index)
        .as_number()
        .ok_or_else(|| protocol(format!("{}: argument {index} must be a number", call.op)))
}

fn string_arg<'a>(call: &'a Call<'_>, index: usize) -> Result<&'a str, OpError> {
    call.arg(index)
        .as_str()
        .ok_or_else(|| protocol(format!("{}: argument {index} must be a string", call.op)))
}

/// `NumericValidationLimits` from the wire: the three limits are numbers,
/// `label` a string (or absent), the two flags compared with `=== true`.
pub(crate) fn limits_from(value: &JsValue) -> Result<NumericValidationLimits, OpError> {
    let JsValue::Object(_) = value else {
        return Err(protocol("limits must be an object"));
    };
    let number = |key: &str| {
        value
            .get(key)
            .and_then(JsValue::as_number)
            .ok_or_else(|| protocol(format!("limits.{key} must be a number")))
    };
    let label = match value.get("label") {
        None | Some(JsValue::Undefined | JsValue::Null) => None,
        Some(JsValue::String(text)) => Some(text.clone()),
        Some(_) => return Err(protocol("limits.label must be a string")),
    };
    Ok(NumericValidationLimits {
        max_exponent_magnitude: number("maxExponentMagnitude")?,
        max_input_length: number("maxInputLength")?,
        max_significant_digits: number("maxSignificantDigits")?,
        label,
        allow_positive_infinity: matches!(
            value.get("allowPositiveInfinity"),
            Some(JsValue::Bool(true))
        ),
        require_number_safe_for_double: matches!(
            value.get("requireNumberSafeForDouble"),
            Some(JsValue::Bool(true))
        ),
    })
}

fn validate_numeric_string_op(call: &Call<'_>) -> OpResult {
    let limits = limits_from(call.arg(1))?;
    Ok(validate_numeric_string(call.arg(0), &limits)?.to_js())
}

fn elementary_op(call: &Call<'_>) -> OpResult {
    let name = string_arg(call, 0)?;
    let x = number_arg(call, 1)?;
    let f: fn(f64) -> f64 = match name {
        "exp" => elementary::exp,
        "log" => elementary::log,
        "log1p" => elementary::log1p,
        "log10" => elementary::log10,
        other => {
            return Err(protocol(format!(
                "internal.elementary: unknown function {other:?}"
            )));
        }
    };
    Ok(JsValue::Number(f(x)))
}
