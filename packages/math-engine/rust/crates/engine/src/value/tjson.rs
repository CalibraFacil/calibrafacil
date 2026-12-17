//! TJSON: JavaScript values in JSON, with a tagged object `{"$js": …}` for
//! what JSON cannot say (README, "Values (TJSON)").
//!
//! A plain object is read in the key order JavaScript gives it: array-index
//! keys first, ascending, then the others as written. That is the order
//! `Object.keys` returns for the object the reference was called with, so a
//! hand-written or fuzzed object is iterated as the reference would iterate
//! it; for a recorded one (written in `Object.keys` order) it changes nothing.
//!
//! A non-enumerable accessor property, `{"$js":"accessor","enumerable":false}`,
//! takes its place among the others as written (after the same reordering):
//! the wire order of all of a plain object's properties is read as its
//! `Reflect.ownKeys` order, of which `Object.keys` is the enumerable part.

use std::collections::BTreeSet;

use super::json::{self, Json};
use super::{JsValue, Record};
use crate::js;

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
                decode_record(members.iter().map(|(key, member)| (key, member)))
                    .map(JsValue::Object)
            }
        }
    }
}

/// Whether a property value is `{"$js":"accessor","enumerable":false}`, a
/// non-enumerable accessor; `enumerable` is written only as `false`.
fn is_hidden_accessor(member: &Json) -> Result<bool, String> {
    let Json::Object(members) = member else {
        return Ok(false);
    };
    if member.get("$js").and_then(Json::as_str) != Some("accessor")
        || member.get("enumerable").is_none()
    {
        return Ok(false);
    }
    only_keys(members, &["$js", "enumerable"])?;
    match member.get("enumerable") {
        Some(Json::Bool(false)) => Ok(true),
        _ => Err("an accessor's \"enumerable\" is written only as false".to_owned()),
    }
}

/// The properties of a plain object, in the order JavaScript gives an object
/// built from them in this order (array-index keys first): `Reflect.ownKeys`
/// order, of which `Object.keys` is the enumerable part.
fn decode_record<'a>(
    members: impl Iterator<Item = (&'a String, &'a Json)>,
) -> Result<Record, String> {
    let mut record = Record::new();
    for (key, member) in members {
        if is_hidden_accessor(member)? {
            record.push_hidden_accessor(key.clone());
        } else {
            record.push(key.clone(), decode_slot(member, Slot::Property)?);
        }
    }
    Ok(record.into_js_order())
}

/// `"entries": [["key", value], …]`: pairs with distinct string keys.
fn entry_pairs(value: &Json) -> Result<Vec<(&String, &Json)>, String> {
    let Some(Json::Array(pairs)) = value.get("entries") else {
        return Err("\"entries\" must be an array".to_owned());
    };
    let mut seen = BTreeSet::new();
    let mut out = Vec::with_capacity(pairs.len());
    for pair in pairs {
        let (key, member) = match pair {
            Json::Array(items) => match items.as_slice() {
                [Json::String(key), member] => (key, member),
                _ => return Err("an entry is [key, value]".to_owned()),
            },
            _ => return Err("an entry is [key, value]".to_owned()),
        };
        if !seen.insert(key.as_str()) {
            return Err(format!("duplicate entry key {key:?}"));
        }
        out.push((key, member));
    }
    Ok(out)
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
        "symbol" => {
            only_keys(members, &["$js", "description"])?;
            match value.get("description") {
                None => Ok(JsValue::Symbol(None)),
                Some(Json::String(description)) => Ok(JsValue::Symbol(Some(description.clone()))),
                Some(_) => Err("a symbol's \"description\" is a string".to_owned()),
            }
        }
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
            only_keys(members, &["$js", "tag", "entries"])?;
            let exotic = value
                .get("tag")
                .and_then(Json::as_str)
                .ok_or("an object needs its \"tag\"")?;
            let mut entries = Vec::new();
            if value.get("entries").is_some() {
                let pairs = entry_pairs(value)?;
                if pairs.is_empty() {
                    return Err(
                        "an object's \"entries\" are written only when there are some".to_owned(),
                    );
                }
                for (key, member) in pairs {
                    // Own enumerable properties only: a hidden accessor of
                    // an exotic object is not on the wire.
                    if is_hidden_accessor(member)? {
                        return Err("an object's entries are its enumerable properties".to_owned());
                    }
                    entries.push((key.clone(), decode_slot(member, Slot::Property)?));
                }
            }
            Ok(JsValue::Exotic {
                tag: exotic.to_owned(),
                entries: js::ordinary_key_order(entries),
            })
        }
        "record" => {
            only_keys(members, &["$js", "entries"])?;
            if value.get("entries").is_none() {
                return Err("a record needs its \"entries\"".to_owned());
            }
            decode_record(entry_pairs(value)?.into_iter()).map(JsValue::Object)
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
        JsValue::Symbol(None) => tag("symbol"),
        JsValue::Symbol(Some(description)) => Json::Object(vec![
            ("$js".to_owned(), Json::String("symbol".to_owned())),
            ("description".to_owned(), Json::String(description.clone())),
        ]),
        JsValue::Function => tag("function"),
        JsValue::Array(elements) => Json::Array(elements.iter().map(encode).collect()),
        JsValue::Object(record) => {
            // Every own property in `Reflect.ownKeys` order, a hidden
            // accessor as `{"$js":"accessor","enumerable":false}`.
            let members: Vec<(String, Json)> = record
                .own_properties()
                .map(|own| {
                    let member = if own.enumerable {
                        encode(own.value)
                    } else {
                        hidden_accessor_tag()
                    };
                    (own.key.to_owned(), member)
                })
                .collect();
            if record.own_properties().any(|own| own.key == "$js") {
                Json::Object(vec![
                    ("$js".to_owned(), Json::String("record".to_owned())),
                    ("entries".to_owned(), entries_json(members)),
                ])
            } else {
                Json::Object(members)
            }
        }
        JsValue::Exotic {
            tag: exotic,
            entries,
        } => {
            let mut members = vec![
                ("$js".to_owned(), Json::String("object".to_owned())),
                ("tag".to_owned(), Json::String(exotic.clone())),
            ];
            if !entries.is_empty() {
                members.push((
                    "entries".to_owned(),
                    entries_json(
                        entries
                            .iter()
                            .map(|(key, member)| (key.clone(), encode(member)))
                            .collect(),
                    ),
                ));
            }
            Json::Object(members)
        }
        JsValue::Accessor => tag("accessor"),
        JsValue::Hole => tag("hole"),
    }
}

fn hidden_accessor_tag() -> Json {
    Json::Object(vec![
        ("$js".to_owned(), Json::String("accessor".to_owned())),
        ("enumerable".to_owned(), Json::Bool(false)),
    ])
}

fn entries_json(members: Vec<(String, Json)>) -> Json {
    Json::Array(
        members
            .into_iter()
            .map(|(key, member)| Json::Array(vec![Json::String(key), member]))
            .collect(),
    )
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
            r#"{"$js":"symbol","description":"s"}"#,
            r#"{"$js":"symbol","description":""}"#,
            r#"{"$js":"object","tag":"Object","entries":[["x",1],["g",{"$js":"accessor"}]]}"#,
            r#"{"a":1,"h":{"$js":"accessor","enumerable":false},"b":{"$js":"accessor"}}"#,
            r#"{"$js":"record","entries":[["$js",1],["h",{"$js":"accessor","enumerable":false}]]}"#,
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

    /// Hidden accessors keep their place among the other properties: the
    /// wire order is `Reflect.ownKeys` order (array-index keys first).
    #[test]
    fn hidden_accessors_take_their_place_in_own_key_order() {
        let value = decode_text(r#"{"b":1,"h":{"$js":"accessor","enumerable":false},"3":{"$js":"accessor","enumerable":false},"a":2}"#).unwrap();
        let JsValue::Object(record) = &value else {
            panic!("a plain object")
        };
        assert_eq!(record.keys().collect::<Vec<_>>(), ["b", "a"]);
        let own: Vec<&str> = record.own_properties().map(|own| own.key).collect();
        assert_eq!(own, ["3", "b", "h", "a"]);
        assert_eq!(
            encode_to_string(&value),
            r#"{"3":{"$js":"accessor","enumerable":false},"b":1,"h":{"$js":"accessor","enumerable":false},"a":2}"#
        );
        let exotic =
            decode_text(r#"{"$js":"object","tag":"Object","entries":[["b",1],["2",2]]}"#).unwrap();
        assert_eq!(
            encode_to_string(&exotic),
            r#"{"$js":"object","tag":"Object","entries":[["2",2],["b",1]]}"#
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
            r#"{"$js":"symbol","description":1}"#,
            r#"{"$js":"symbol","x":"s"}"#,
            r#"{"$js":"object","tag":"Object","entries":[]}"#,
            r#"{"$js":"object","tag":"Object","entries":[["x",1],["x",2]]}"#,
            r#"{"$js":"object","tag":"Object","entries":[["h",{"$js":"accessor","enumerable":false}]]}"#,
            r#"{"$js":"object","tag":"Object","entries":{"x":1}}"#,
            r#"{"a":{"$js":"accessor","enumerable":true}}"#,
            r#"{"a":{"$js":"accessor","enumerable":false,"x":1}}"#,
            r#"[{"$js":"accessor","enumerable":false}]"#,
            r#"{"$js":"accessor","enumerable":false}"#,
        ] {
            assert!(decode_text(bad).is_err(), "{bad} must be refused");
        }
    }
}
