//! Port of `src/audit/canonical-json.ts`.
//!
//! Keys sorted by UTF-16 code units (`Array.prototype.sort`), members whose
//! value is `undefined` dropped, numbers by `canonicalRoundTripNumber`,
//! strings as `JSON.stringify` writes them. The recursion follows the value,
//! whose depth the wire bounds (`value::json::MAX_DEPTH`).

use crate::details;
use crate::errors::{EngineError, ErrorCode, Failure, Unmodelled, make_error};
use crate::js;
use crate::numeric::number_text::{canonical_round_trip_number, number_to_string};
use crate::value::JsValue;
use crate::value::json::quote;

/// `canonicalJson(value)`.
pub fn canonical_json(value: &JsValue) -> Result<String, Failure> {
    let mut out = String::new();
    write_canonical_json(value, &mut out)?;
    Ok(out)
}

fn invalid(message: &str, details: crate::errors::Details) -> EngineError {
    make_error(ErrorCode::InvalidInput, message, Some(details))
}

fn write_canonical_json(value: &JsValue, out: &mut String) -> Result<(), Failure> {
    match value {
        JsValue::Null => out.push_str("null"),
        JsValue::Bool(flag) => out.push_str(if *flag { "true" } else { "false" }),
        JsValue::String(text) => quote(text, out),
        JsValue::Number(number) => {
            if !number.is_finite() {
                return Err(make_error(
                    ErrorCode::NonFiniteNumber,
                    "Canonical JSON cannot serialize non-finite numbers.",
                    Some(details! { "value" => number_to_string(*number) }),
                )
                .into());
            }
            out.push_str(&canonical_round_trip_number(*number)?);
        }
        JsValue::Array(elements) => {
            // A sparse array has no value to write for its holes.
            out.push('[');
            for (index, element) in elements.iter().enumerate() {
                match element {
                    JsValue::Hole => {
                        return Err(invalid(
                            "Canonical JSON cannot serialize a sparse array.",
                            details! { "index" => JsValue::from_usize(index) },
                        )
                        .into());
                    }
                    JsValue::Accessor => {
                        return Err(Unmodelled::new(
                            "canonicalJson reads an accessor element, running its getter",
                        )
                        .into());
                    }
                    _ => {}
                }
                if index > 0 {
                    out.push(',');
                }
                write_canonical_json(element, out)?;
            }
            out.push(']');
        }
        JsValue::Object(entries) => {
            // `Object.keys(record).filter((key) => record[key] !== undefined).sort()`:
            // the filter reads every value, so an accessor runs its getter.
            if entries
                .iter()
                .any(|(_, member)| matches!(member, JsValue::Accessor))
            {
                return Err(Unmodelled::new(
                    "canonicalJson reads an accessor property, running its getter",
                )
                .into());
            }
            let mut members: Vec<&(String, JsValue)> = entries
                .iter()
                .filter(|(_, member)| !member.is_undefined())
                .collect();
            members.sort_by(|a, b| js::utf16_cmp(&a.0, &b.0));
            out.push('{');
            for (index, (key, member)) in members.into_iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                quote(key, out);
                out.push(':');
                write_canonical_json(member, out)?;
            }
            out.push('}');
        }
        // Map, Set, Date, a boxed primitive: `Object.prototype.toString` is
        // not "[object Object]".
        JsValue::Exotic { tag } => {
            return Err(invalid(
                "Value cannot be represented as canonical JSON.",
                details! { "valueType" => tag },
            )
            .into());
        }
        JsValue::Undefined
        | JsValue::BigInt(_)
        | JsValue::Symbol
        | JsValue::Function
        | JsValue::Hole => {
            return Err(invalid(
                "Value cannot be represented as canonical JSON.",
                details! { "valueType" => js::type_of(value) },
            )
            .into());
        }
        JsValue::Accessor => {
            return Err(
                Unmodelled::new("canonicalJson reads an accessor, running its getter").into(),
            );
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::value::tjson::{decode_text, encode_to_string};

    fn run(tjson: &str) -> String {
        match canonical_json(&decode_text(tjson).unwrap()) {
            Ok(text) => text,
            Err(Failure::Engine(error)) => {
                format!("error {}", encode_to_string(&error.to_structured()))
            }
            Err(Failure::Unmodelled(unmodelled)) => format!("unmodelled {}", unmodelled.reason),
        }
    }

    /// Each row: the argument (TJSON) and what `canonicalJson` returned, or
    /// `error` and the thrown error's `toJSON()`, under tsx from
    /// `src/audit/canonical-json.ts` (Node 26.13.1).
    #[test]
    fn matches_the_reference() {
        let rows: &[(&str, &str)] = &[
            (
                r#"{"b":1,"a":[1e+21,0.1,{"$js":"-0"}]}"#,
                r#"{"a":[1e21,0.1,0],"b":1}"#,
            ),
            (r#"{"z":{"$js":"undefined"},"y":null}"#, r#"{"y":null}"#),
            (
                r#"{"é":1,"e":2,"😀":3,"～":4,"Z":5,"10":6,"9":7}"#,
                r#"{"10":6,"9":7,"Z":5,"e":2,"é":1,"😀":3,"～":4}"#,
            ),
            (r#""a\"\\\n\u0001😀""#, r#""a\"\\\n\u0001😀""#),
            (
                r#"[1.5e-7,123456789012345680000,-1e-7,5e-324]"#,
                r#"[1.5e-7,123456789012345680000,-1e-7,5e-324]"#,
            ),
            (r#"[true,false,null,[],{}]"#, r#"[true,false,null,[],{}]"#),
            (
                r#"{"$js":"NaN"}"#,
                r#"error {"code":"ERR_NON_FINITE_NUMBER","message":"Canonical JSON cannot serialize non-finite numbers.","details":{"value":"NaN"}}"#,
            ),
            (
                r#"[{"$js":"-Infinity"}]"#,
                r#"error {"code":"ERR_NON_FINITE_NUMBER","message":"Canonical JSON cannot serialize non-finite numbers.","details":{"value":"-Infinity"}}"#,
            ),
            (
                r#"[1,{"$js":"hole"},2]"#,
                r#"error {"code":"ERR_INVALID_INPUT","message":"Canonical JSON cannot serialize a sparse array.","details":{"index":1}}"#,
            ),
            (
                r#"{"$js":"object","tag":"Date"}"#,
                r#"error {"code":"ERR_INVALID_INPUT","message":"Value cannot be represented as canonical JSON.","details":{"valueType":"Date"}}"#,
            ),
            (
                r#"{"a":{"$js":"object","tag":"Map"}}"#,
                r#"error {"code":"ERR_INVALID_INPUT","message":"Value cannot be represented as canonical JSON.","details":{"valueType":"Map"}}"#,
            ),
            (
                r#"{"$js":"undefined"}"#,
                r#"error {"code":"ERR_INVALID_INPUT","message":"Value cannot be represented as canonical JSON.","details":{"valueType":"undefined"}}"#,
            ),
            (
                r#"[{"$js":"undefined"}]"#,
                r#"error {"code":"ERR_INVALID_INPUT","message":"Value cannot be represented as canonical JSON.","details":{"valueType":"undefined"}}"#,
            ),
            (
                r#"{"$js":"bigint","text":"5"}"#,
                r#"error {"code":"ERR_INVALID_INPUT","message":"Value cannot be represented as canonical JSON.","details":{"valueType":"bigint"}}"#,
            ),
            (
                r#"{"$js":"function"}"#,
                r#"error {"code":"ERR_INVALID_INPUT","message":"Value cannot be represented as canonical JSON.","details":{"valueType":"function"}}"#,
            ),
            (
                r#"{"$js":"symbol"}"#,
                r#"error {"code":"ERR_INVALID_INPUT","message":"Value cannot be represented as canonical JSON.","details":{"valueType":"symbol"}}"#,
            ),
            (
                r#"{"$js":"record","entries":[["$js",1],["a",2]]}"#,
                r#"{"$js":1,"a":2}"#,
            ),
        ];
        for (input, expected) in rows {
            assert_eq!(run(input), *expected, "canonicalJson({input})");
        }
    }

    #[test]
    fn accessors_are_unmodelled() {
        assert!(run(r#"{"a":{"$js":"accessor"}}"#).starts_with("unmodelled"));
        assert!(run(r#"[{"$js":"accessor"}]"#).starts_with("unmodelled"));
    }
}
