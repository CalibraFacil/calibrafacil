//! The ops of the `wave-numeric` area (numeric/decimal.rs, numeric/backend.rs,
//! numeric/types.rs and toPrecision), mapped as `rust/conformance/dispatch.ts`
//! maps them. No arithmetic budget is active for an internal op.
//!
//! - `internal.canonicalNumber [x, precision]`:
//!   `new NumberBackend(precision, 12).toCanonicalString(x)`
//! - `internal.decimal.parse [raw, parseOptions?]`:
//!   `DeterministicDecimal.parse(raw, "value", parseOptions)`
//! - `internal.decimal.fromNumber [x, parseOptions?]`:
//!   `DeterministicDecimal.from(x, "value", parseOptions)`
//! - `internal.decimal.op [name, a, b?]`: `a` (and `b` for the binary ops) an
//!   exact value `{n, d}` built with `DeterministicDecimal.of(BigInt(n),
//!   BigInt(d))`, `b` the exponent's digits for `powInteger` and the
//!   precision for `toCanonicalString`.

use std::cmp::Ordering;

use super::{Call, OpError, OpResult};
use crate::errors::{ErrorCode, make_error};
use crate::js;
use crate::numeric::backend::canonical_number;
use crate::numeric::bigint::BigInt;
use crate::numeric::decimal::{DecimalParseOptions, DeterministicDecimal};
use crate::numeric::number_text::parse_number;
use crate::numeric::validation::assert_finite_result;
use crate::value::JsValue;

/// The `wave-numeric` area's [`super::AreaDispatch`]: `None` for an op it
/// does not answer.
pub fn dispatch(call: &Call<'_>) -> Option<OpResult> {
    let result = match call.op {
        "internal.canonicalNumber" => canonical_number_op(call),
        "internal.decimal.parse" => parse_op(call),
        "internal.decimal.fromNumber" => from_number_op(call),
        "internal.decimal.op" => decimal_op(call),
        _ => return None,
    };
    Some(result)
}

fn protocol(message: impl Into<String>) -> OpError {
    OpError::Protocol(message.into())
}

fn unmodelled(reason: &str) -> OpError {
    OpError::Unmodelled(reason.to_owned())
}

/// `Math.trunc(precision)` reads `ToNumber(precision)`. A primitive converts
/// without running code; an array or a plain object through its
/// `toString` when it has none of its own (`valueOf` gives the object back);
/// a bigint or a symbol throws a `TypeError`, and an object's own
/// `valueOf`/`toString` would run: those are unmodelled.
fn precision_number(value: &JsValue) -> Result<f64, OpError> {
    match value {
        JsValue::Undefined
        | JsValue::Null
        | JsValue::Bool(_)
        | JsValue::Number(_)
        | JsValue::String(_) => {
            js::to_number(value).map_err(|unmodelled| OpError::Unmodelled(unmodelled.reason))
        }
        JsValue::Array(_) => js::to_string(value)
            .map(|text| parse_number(&text))
            .map_err(|unmodelled| OpError::Unmodelled(unmodelled.reason)),
        JsValue::Object(record) if !record.has_own("valueOf") && !record.has_own("toString") => {
            Ok(f64::NAN)
        }
        _ => Err(unmodelled(
            "a precision that is a bigint, a symbol or an object with its own conversion throws or runs caller code",
        )),
    }
}

/// `new NumberBackend(precision, 12).toCanonicalString(x)`: `canonicalNumber(x,
/// precision)`, the default 16 when the precision is `undefined`. A value
/// that is not a number fails `Number.isFinite`, and the error quotes
/// `String(value)`.
fn canonical_number_op(call: &Call<'_>) -> OpResult {
    let value = call.arg(0);
    let x = match value {
        JsValue::Number(x) => *x,
        other => {
            let text = js::string_call(other)
                .map_err(|unmodelled| OpError::Unmodelled(unmodelled.reason))?;
            return Err(OpError::Engine(make_error(
                ErrorCode::NonFiniteResult,
                "number produced a non-finite result.",
                Some(crate::details! { "path" => "number", "value" => text }),
            )));
        }
    };
    assert_finite_result(x, "number")?;
    let precision = match call.arg(1) {
        JsValue::Undefined => 16.0,
        other => precision_number(other)?,
    };
    Ok(JsValue::from(canonical_number(x, precision)?))
}

/// `normalizeOptions(options)` reads three properties of the argument: a
/// missing argument is `{}`; `null` throws a `TypeError`; a primitive or an
/// object without the property reads `undefined`, and `??` gives the
/// default. A property that is not a number cannot be a limit on the wire.
fn parse_options(value: Option<&JsValue>) -> Result<DecimalParseOptions, OpError> {
    let lookup = |key: &str| -> Result<Option<f64>, OpError> {
        let property = match value {
            Some(JsValue::Object(record)) => record.get(key),
            Some(JsValue::Exotic { entries, .. }) => entries
                .iter()
                .find(|(name, _)| name == key)
                .map(|(_, value)| value),
            _ => None,
        };
        match property {
            None | Some(JsValue::Undefined | JsValue::Null) => Ok(None),
            Some(JsValue::Number(number)) => Ok(Some(*number)),
            Some(JsValue::Accessor) => Err(unmodelled(
                "a parse option that is an accessor runs its getter",
            )),
            Some(_) => Err(protocol(format!("parseOptions.{key} must be a number"))),
        }
    };
    if let Some(JsValue::Null) = value {
        return Err(unmodelled(
            "reading a parse option of null throws a TypeError",
        ));
    }
    Ok(DecimalParseOptions {
        max_exponent_magnitude: lookup("maxExponentMagnitude")?,
        max_input_length: lookup("maxInputLength")?,
        max_significant_digits: lookup("maxSignificantDigits")?,
    })
}

fn exact_to_wire(value: &DeterministicDecimal) -> JsValue {
    JsValue::object(vec![
        (
            "n".to_owned(),
            JsValue::from(value.numerator().to_decimal_string()),
        ),
        (
            "d".to_owned(),
            JsValue::from(value.denominator().to_decimal_string()),
        ),
    ])
}

/// `exactFromWire`: `{n, d}`, both texts of the form `-?[0-9]+`, through
/// `DeterministicDecimal.of(BigInt(n), BigInt(d))` (which can refuse it).
fn exact_from_wire(value: &JsValue, what: &str) -> Result<DeterministicDecimal, OpError> {
    let part = |key: &str| match value {
        JsValue::Object(record) => record
            .get(key)
            .and_then(JsValue::as_str)
            .and_then(BigInt::parse_decimal),
        _ => None,
    };
    let (Some(n), Some(d)) = (part("n"), part("d")) else {
        return Err(protocol(format!(
            "{what} is not an exact value {{n, d}} in decimal digits"
        )));
    };
    Ok(DeterministicDecimal::of(n, d)?)
}

fn parse_op(call: &Call<'_>) -> OpResult {
    let options = parse_options(call.optional_arg(1))?;
    let value = DeterministicDecimal::parse(call.arg(0), "value", &options)?;
    Ok(exact_to_wire(&value))
}

fn from_number_op(call: &Call<'_>) -> OpResult {
    // `from` checks a number before `parse` reads the options.
    if let JsValue::Number(x) = call.arg(0) {
        assert_finite_result(*x, "value")?;
    }
    let options = parse_options(call.optional_arg(1))?;
    let value = DeterministicDecimal::from(call.arg(0), "value", &options)?;
    Ok(exact_to_wire(&value))
}

fn ordering_number(ordering: Ordering) -> JsValue {
    JsValue::Number(match ordering {
        Ordering::Less => -1.0,
        Ordering::Equal => 0.0,
        Ordering::Greater => 1.0,
    })
}

fn decimal_op(call: &Call<'_>) -> OpResult {
    let Some(name) = call.arg(0).as_str() else {
        return Err(protocol("internal.decimal.op: the name is a string"));
    };
    let a = exact_from_wire(call.arg(1), "internal.decimal.op: a")?;
    let b = || exact_from_wire(call.arg(2), "b");
    let exact = |value: DeterministicDecimal| exact_to_wire(&value);
    Ok(match name {
        "add" => exact(a.add(&b()?)?),
        "sub" => exact(a.sub(&b()?)?),
        "mul" => exact(a.mul(&b()?)?),
        "div" => exact(a.div(&b()?)?),
        "compare" => ordering_number(a.compare(&b()?)),
        "powInteger" => {
            let exponent = call
                .arg(2)
                .as_str()
                .and_then(BigInt::parse_decimal)
                .ok_or_else(|| {
                    protocol("internal.decimal.op powInteger: b is an integer in decimal digits")
                })?;
            exact(a.pow_integer(&exponent)?)
        }
        "toCanonicalString" => {
            let text = match call.arg(2) {
                JsValue::Undefined => a.to_canonical_string(16.0)?,
                precision => a.to_canonical_string_by(|| precision_number(precision))?,
            };
            JsValue::from(text)
        }
        "floor" => exact(a.floor()?),
        "ceil" => exact(a.ceil()?),
        "round" => exact(a.round()?),
        "abs" => exact(a.abs()?),
        "neg" => exact(a.neg()?),
        "toNumber" => JsValue::Number(a.to_number()?),
        "sqrtToNumber" => JsValue::Number(a.sqrt_to_number()?),
        "toExactString" => JsValue::from(a.to_exact_string()?),
        "isInteger" => JsValue::Bool(a.is_integer()),
        "isZero" => JsValue::Bool(a.is_zero()),
        other => {
            return Err(protocol(format!(
                "internal.decimal.op: unknown name {other}"
            )));
        }
    })
}

#[cfg(test)]
mod tests {
    use crate::api::call;

    #[test]
    fn answers_the_four_ops() {
        assert_eq!(
            call(
                r#"{"op":"internal.decimal.op","args":["mul",{"n":"1","d":"3"},{"n":"3","d":"7"}]}"#
            ),
            r#"{"ok":true,"value":{"n":"1","d":"7"}}"#
        );
        assert_eq!(
            call(r#"{"op":"internal.decimal.parse","args":["0.30000000000000004"]}"#),
            r#"{"ok":true,"value":{"n":"7500000000000001","d":"25000000000000000"}}"#
        );
        assert_eq!(
            call(r#"{"op":"internal.canonicalNumber","args":[1.0000000000000006e+224,100]}"#),
            r#"{"ok":true,"value":"1.00000000000000058597e224"}"#
        );
        assert_eq!(
            call(r#"{"op":"internal.decimal.fromNumber","args":[0.5]}"#),
            r#"{"ok":true,"value":{"n":"1","d":"2"}}"#
        );
        assert!(
            call(r#"{"op":"internal.decimal.op","args":["nope",{"n":"1","d":"3"}]}"#)
                .starts_with(r#"{"protocolError":"#)
        );
        assert!(
            call(r#"{"op":"internal.decimal.op","args":["add",{"n":"1.5","d":"3"}]}"#)
                .starts_with(r#"{"protocolError":"#)
        );
        assert!(
            call(r#"{"op":"internal.decimal.parse","args":["1",null]}"#)
                .starts_with(r#"{"unmodelled":"#)
        );
    }

    #[test]
    fn a_precision_is_read_only_when_the_value_needs_rounding() {
        // (1/3).toCanonicalString(NaN) throws from pow10(NaN); (1/4) never reads it.
        assert_eq!(
            call(
                r#"{"op":"internal.decimal.op","args":["toCanonicalString",{"n":"1","d":"3"},{"$js":"NaN"}]}"#
            ),
            r#"{"ok":false,"error":{"code":"INVALID_NUMERIC_INPUT","message":"Invalid decimal exponent.","details":{"exponent":{"$js":"NaN"}}}}"#
        );
        assert_eq!(
            call(
                r#"{"op":"internal.decimal.op","args":["toCanonicalString",{"n":"1","d":"4"},{"$js":"bigint","text":"3"}]}"#
            ),
            r#"{"ok":true,"value":"0.25"}"#
        );
        assert!(
            call(r#"{"op":"internal.decimal.op","args":["toCanonicalString",{"n":"1","d":"3"},{"$js":"bigint","text":"3"}]}"#)
                .starts_with(r#"{"unmodelled":"#)
        );
    }
}
