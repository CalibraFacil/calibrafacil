//! Port of `src/validation/shape.ts` over [`JsValue`].
//!
//! The checks run in the reference's order and iterate keys in its order
//! (`Object.keys`, which a [`JsValue::Object`] keeps), so the first offending
//! key is the same one.

use crate::details;
use crate::errors::{EngineError, ErrorCode, make_error};
use crate::js;
use crate::value::JsValue;

/// `DANGEROUS_KEYS`, in the reference's order.
pub const DANGEROUS_KEYS: [&str; 13] = [
    "__proto__",
    "prototype",
    "constructor",
    "toString",
    "toLocaleString",
    "valueOf",
    "hasOwnProperty",
    "isPrototypeOf",
    "propertyIsEnumerable",
    "__defineGetter__",
    "__defineSetter__",
    "__lookupGetter__",
    "__lookupSetter__",
];

/// The message `assertPlainRecord` uses when none is given.
pub const PLAIN_RECORD_MESSAGE: &str = "Input field must be a plain object.";

/// `valueKind`: `"null"`, `"array"`, or `typeof value`.
#[must_use]
pub fn value_kind(value: &JsValue) -> &'static str {
    match value {
        JsValue::Null => "null",
        JsValue::Array(_) => "array",
        other => js::type_of(other),
    }
}

/// `isPlainRecord`: a non-null, non-array object whose prototype is
/// `Object.prototype` or null.
#[must_use]
pub fn is_plain_record(value: &JsValue) -> bool {
    matches!(value, JsValue::Object(_))
}

/// `path.length === 0 ? key : `${path}.${key}``.
fn join_path(path: &str, key: &str) -> String {
    if path.is_empty() {
        key.to_owned()
    } else {
        format!("{path}.{key}")
    }
}

/// `assertPlainRecord(value, path, code, message)`: the entries of a plain
/// record with no accessor property.
pub fn assert_plain_record<'a>(
    value: &'a JsValue,
    path: &str,
    code: ErrorCode,
    message: &str,
) -> Result<&'a [(String, JsValue)], EngineError> {
    let JsValue::Object(entries) = value else {
        return Err(make_error(
            code,
            message,
            Some(details! { "path" => path, "valueType" => value_kind(value) }),
        ));
    };
    assert_no_accessor_properties(entries, path, code)?;
    Ok(entries)
}

/// `assertNoAccessorProperties`.
pub fn assert_no_accessor_properties(
    record: &[(String, JsValue)],
    path: &str,
    code: ErrorCode,
) -> Result<(), EngineError> {
    match record
        .iter()
        .find(|(_, value)| matches!(value, JsValue::Accessor))
    {
        Some((key, _)) => Err(make_error(
            code,
            "Accessor properties are not accepted in input objects.",
            Some(details! {
                "path" => join_path(path, key),
                "key" => key,
                "suggestedRemediation" => "Pass plain JSON-like data properties instead of getters or setters.",
            }),
        )),
        None => Ok(()),
    }
}

/// `assertDenseArray`: no hole, no accessor element.
pub fn assert_dense_array<'a>(
    value: &'a [JsValue],
    path: &str,
    code: ErrorCode,
) -> Result<&'a [JsValue], EngineError> {
    for (index, element) in value.iter().enumerate() {
        let message = match element {
            JsValue::Hole => "Sparse arrays are not accepted.",
            JsValue::Accessor => "Accessor array entries are not accepted.",
            _ => continue,
        };
        let suggested = if matches!(element, JsValue::Hole) {
            "Pass dense JSON-like arrays without holes."
        } else {
            "Pass dense JSON-like arrays with plain data entries."
        };
        return Err(make_error(
            code,
            message,
            Some(details! {
                "path" => format!("{path}[{index}]"),
                "index" => JsValue::from_usize(index),
                "suggestedRemediation" => suggested,
            }),
        ));
    }
    Ok(value)
}

/// `assertNoDangerousKeys`.
pub fn assert_no_dangerous_keys(
    record: &[(String, JsValue)],
    path: &str,
    code: ErrorCode,
) -> Result<(), EngineError> {
    match record.iter().find(|(key, _)| is_dangerous_key(key)) {
        Some((key, _)) => Err(make_error(
            code,
            "Object contains a reserved or unsafe key.",
            Some(details! {
                "path" => join_path(path, key),
                "key" => key,
                "suggestedRemediation" => "Use simple data keys that cannot affect prototypes or built-in object behavior.",
            }),
        )),
        None => Ok(()),
    }
}

/// `assertAllowedKeys`; `allowedFields` in the error is the allowed set
/// sorted by UTF-16 code units, as `[...allowedKeys].sort()`.
pub fn assert_allowed_keys(
    record: &[(String, JsValue)],
    allowed_keys: &[&str],
    path: &str,
    code: ErrorCode,
) -> Result<(), EngineError> {
    match record
        .iter()
        .find(|(key, _)| !allowed_keys.contains(&key.as_str()))
    {
        Some((key, _)) => {
            let mut allowed: Vec<&str> = allowed_keys.to_vec();
            js::sort_strings(&mut allowed);
            allowed.dedup();
            Err(make_error(
                code,
                "Object contains an unsupported field.",
                Some(details! {
                    "path" => join_path(path, key),
                    "field" => key,
                    "allowedFields" => JsValue::string_array(&allowed),
                }),
            ))
        }
        None => Ok(()),
    }
}

/// `assertString`.
pub fn assert_string<'a>(
    value: &'a JsValue,
    path: &str,
    code: ErrorCode,
) -> Result<&'a str, EngineError> {
    match value {
        JsValue::String(text) => Ok(text),
        other => Err(make_error(
            code,
            "Input field must be a string.",
            Some(details! { "path" => path, "valueType" => value_kind(other) }),
        )),
    }
}

/// `assertBoolean`.
pub fn assert_boolean(value: &JsValue, path: &str, code: ErrorCode) -> Result<bool, EngineError> {
    match value {
        JsValue::Bool(flag) => Ok(*flag),
        other => Err(make_error(
            code,
            "Input field must be a boolean.",
            Some(details! { "path" => path, "valueType" => value_kind(other) }),
        )),
    }
}

/// `hasOwn(record, key)`.
#[must_use]
pub fn has_own(record: &[(String, JsValue)], key: &str) -> bool {
    record.iter().any(|(name, _)| name == key)
}

/// `isDangerousKey(key)`.
#[must_use]
pub fn is_dangerous_key(key: &str) -> bool {
    DANGEROUS_KEYS.contains(&key)
}

#[cfg(test)]
mod tests;
