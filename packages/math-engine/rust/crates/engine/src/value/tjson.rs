//! TJSON: JavaScript values in JSON, with a tagged object `{"$js": …}` for
//! what JSON cannot say (README, "Values (TJSON)").
//!
//! A plain object is read in the key order JavaScript gives it: array-index
//! keys first, ascending, then the others as written. That is the order
//! `Object.keys` returns for the object the reference was called with, so a
//! hand-written or fuzzed object is iterated as the reference would iterate
//! it; for a recorded one (written in `Object.keys` order) it changes nothing.

use std::collections::BTreeSet;

use super::JsValue;
use super::json::{self, Json};

/// Where a value sits: holes exist only in arrays, accessors only in arrays
/// and as property values.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Slot {
    Value,
    Element,
    Property,
}

/// Reads a TJSON value from its JSON tree.
pub fn decode(value: &Json) -> Result<JsValue, String> {
    decode_slot(value, Slot::Value)
}

/// Reads a TJSON value that is the whole of `text`.
pub fn decode_text(text: &str) -> Result<JsValue, String> {
    let tree = json::parse(text).map_err(|error| error.to_string())?;
    decode(&tree)
}

fn decode_slot(value: &Json, slot: Slot) -> Result<JsValue, String> {
    match value {
        Json::Null => Ok(JsValue::Null),
        Json::Bool(flag) => Ok(JsValue::Bool(*flag)),
        Json::Number(number) => Ok(JsValue::Number(*number)),
        Json::String(text) => Ok(JsValue::String(text.clone())),
        Json::Array(elements) => elements
            .iter()
            .map(|element| decode_slot(element, Slot::Element))
            .collect::<Result<Vec<_>, _>>()
            .map(JsValue::Array),
        Json::Object(members) => {
            if members.iter().any(|(key, _)| key == "$js") {
                decode_tagged(value, members, slot)
            } else {
                let entries = members
                    .iter()
                    .map(|(key, member)| Ok((key.clone(), decode_slot(member, Slot::Property)?)))
                    .collect::<Result<Vec<_>, String>>()?;
                Ok(JsValue::object_in_js_order(entries))
            }
        }
    }
}

fn only_keys(members: &[(String, Json)], allowed: &[&str]) -> Result<(), String> {
    match members
        .iter()
        .find(|(key, _)| !allowed.contains(&key.as_str()))
    {
        Some((key, _)) => Err(format!("unexpected key {key:?} in a tagged value")),
        None => Ok(()),
    }
}

fn is_bigint_text(text: &str) -> bool {
    let digits = text.strip_prefix('-').unwrap_or(text);
    let well_formed = match digits.as_bytes() {
        [b'0'] => true,
        [b'1'..=b'9', rest @ ..] => rest.iter().all(u8::is_ascii_digit),
        _ => false,
    };
    well_formed && text != "-0"
}

fn decode_tagged(value: &Json, members: &[(String, Json)], slot: Slot) -> Result<JsValue, String> {
    let tag = value
        .get("$js")
        .and_then(Json::as_str)
        .ok_or("\"$js\" must be a string")?;
    let simple = match tag {
        "-0" => Some(JsValue::Number(-0.0)),
        "NaN" => Some(JsValue::Number(f64::NAN)),
        "Infinity" => Some(JsValue::Number(f64::INFINITY)),
        "-Infinity" => Some(JsValue::Number(f64::NEG_INFINITY)),
        "undefined" => Some(JsValue::Undefined),
        "symbol" => Some(JsValue::Symbol),
        "function" => Some(JsValue::Function),
        "hole" if slot == Slot::Element => Some(JsValue::Hole),
        "accessor" if slot != Slot::Value => Some(JsValue::Accessor),
        "hole" => return Err("a hole outside an array".to_owned()),
        "accessor" => return Err("an accessor outside an array or object".to_owned()),
        _ => None,
    };
    if let Some(simple) = simple {
        only_keys(members, &["$js"])?;
        return Ok(simple);
    }
    match tag {
        "bigint" => {
            only_keys(members, &["$js", "text"])?;
            let text = value
                .get("text")
                .and_then(Json::as_str)
                .ok_or("a bigint needs its \"text\"")?;
            if !is_bigint_text(text) {
                return Err(format!("{text:?} is not the text of a bigint"));
            }
            Ok(JsValue::BigInt(text.to_owned()))
        }
        "object" => {
            only_keys(members, &["$js", "tag"])?;
            let exotic = value
                .get("tag")
                .and_then(Json::as_str)
                .ok_or("an object needs its \"tag\"")?;
            Ok(JsValue::Exotic {
                tag: exotic.to_owned(),
            })
        }
        "record" => {
            only_keys(members, &["$js", "entries"])?;
            let Some(Json::Array(pairs)) = value.get("entries") else {
                return Err("a record needs its \"entries\"".to_owned());
            };
            let mut seen = BTreeSet::new();
            let mut entries = Vec::with_capacity(pairs.len());
            for pair in pairs {
                let (key, member) = match pair {
                    Json::Array(items) => match items.as_slice() {
                        [Json::String(key), member] => (key, member),
                        _ => return Err("a record entry is [key, value]".to_owned()),
                    },
                    _ => return Err("a record entry is [key, value]".to_owned()),
                };
                if !seen.insert(key.as_str()) {
                    return Err(format!("duplicate record key {key:?}"));
                }
                entries.push((key.clone(), decode_slot(member, Slot::Property)?));
            }
            Ok(JsValue::object_in_js_order(entries))
        }
        other => Err(format!("unknown tag {other:?}")),
    }
}

fn tag(name: &str) -> Json {
    Json::Object(vec![("$js".to_owned(), Json::String(name.to_owned()))])
}

/// Writes a value as TJSON. A property whose value is `undefined` is written
/// (an error detail says "not given" that way).
#[must_use]
pub fn encode(value: &JsValue) -> Json {
    match value {
        JsValue::Undefined => tag("undefined"),
        JsValue::Null => Json::Null,
        JsValue::Bool(flag) => Json::Bool(*flag),
        JsValue::Number(number) => {
            if number.is_nan() {
                tag("NaN")
            } else if *number == f64::INFINITY {
                tag("Infinity")
            } else if *number == f64::NEG_INFINITY {
                tag("-Infinity")
            } else if *number == 0.0 && number.is_sign_negative() {
                tag("-0")
            } else {
                Json::Number(*number)
            }
        }
        JsValue::String(text) => Json::String(text.clone()),
        JsValue::BigInt(text) => Json::Object(vec![
            ("$js".to_owned(), Json::String("bigint".to_owned())),
            ("text".to_owned(), Json::String(text.clone())),
        ]),
        JsValue::Symbol => tag("symbol"),
        JsValue::Function => tag("function"),
        JsValue::Array(elements) => Json::Array(elements.iter().map(encode).collect()),
        JsValue::Object(entries) => {
            if entries.iter().any(|(key, _)| key == "$js") {
                Json::Object(vec![
                    ("$js".to_owned(), Json::String("record".to_owned())),
                    (
                        "entries".to_owned(),
                        Json::Array(
                            entries
                                .iter()
                                .map(|(key, member)| {
                                    Json::Array(vec![Json::String(key.clone()), encode(member)])
                                })
                                .collect(),
                        ),
                    ),
                ])
            } else {
                Json::Object(
                    entries
                        .iter()
                        .map(|(key, member)| (key.clone(), encode(member)))
                        .collect(),
                )
            }
        }
        JsValue::Exotic { tag: exotic } => Json::Object(vec![
            ("$js".to_owned(), Json::String("object".to_owned())),
            ("tag".to_owned(), Json::String(exotic.clone())),
        ]),
        JsValue::Accessor => tag("accessor"),
        JsValue::Hole => tag("hole"),
    }
}

/// A value as TJSON text.
#[must_use]
pub fn encode_to_string(value: &JsValue) -> String {
    json::to_text(&encode(value))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn round_trip(text: &str) -> String {
        encode_to_string(&decode_text(text).unwrap())
    }

    #[test]
    fn every_tag_round_trips() {
        for text in [
            r#"{"$js":"-0"}"#,
            r#"{"$js":"NaN"}"#,
            r#"{"$js":"Infinity"}"#,
            r#"{"$js":"-Infinity"}"#,
            r#"{"$js":"undefined"}"#,
            r#"{"$js":"symbol"}"#,
            r#"{"$js":"function"}"#,
            r#"{"$js":"bigint","text":"-123"}"#,
            r#"{"$js":"bigint","text":"0"}"#,
            r#"[1,{"$js":"hole"},{"$js":"accessor"}]"#,
            r#"{"a":{"$js":"accessor"},"b":{"$js":"undefined"}}"#,
            r#"{"$js":"record","entries":[["$js",1],["b",{"$js":"accessor"}]]}"#,
            r#"{"$js":"object","tag":"Date"}"#,
            r#"[1e+21,"x",null,true,{"k":[]}]"#,
        ] {
            assert_eq!(round_trip(text), text);
        }
    }

    #[test]
    fn keys_are_read_in_javascript_order() {
        // Object.keys of the object JSON.parse builds from this text, in Node: ["1","10","b","a"].
        assert_eq!(
            round_trip(r#"{"b":1,"10":2,"a":3,"1":4}"#),
            r#"{"1":4,"10":2,"b":1,"a":3}"#
        );
    }

    #[test]
    fn malformed_tags_are_refused() {
        for bad in [
            r#"{"$js":"hole"}"#,
            r#"{"$js":"accessor"}"#,
            r#"{"a":{"$js":"hole"}}"#,
            r#"{"$js":"-0","x":1}"#,
            r#"{"$js":"bigint","text":"01"}"#,
            r#"{"$js":"bigint","text":"-0"}"#,
            r#"{"$js":"bigint","text":"1.5"}"#,
            r#"{"$js":"bigint"}"#,
            r#"{"$js":"record","entries":[["a",1],["a",2]]}"#,
            r#"{"$js":"record","entries":[["a"]]}"#,
            r#"{"$js":"object"}"#,
            r#"{"$js":"nope"}"#,
            r#"{"$js":1}"#,
        ] {
            assert!(decode_text(bad).is_err(), "{bad} must be refused");
        }
    }
}
