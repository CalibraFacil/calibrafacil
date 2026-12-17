//! JavaScript values as the reference receives them, and their JSON forms.
//!
//! The reference's public functions take `unknown`: what they do with a
//! malformed value is part of their behaviour, so the port takes the value
//! itself. [`JsValue`] is that value, as far as the wire can carry it (README,
//! "Values (TJSON)"); [`json`] is a strict JSON text reader and writer and
//! [`tjson`] the mapping between the two.

pub mod json;
pub mod tjson;

use crate::js;

/// A JavaScript value, as the wire carries it.
///
/// `Hole` and `Accessor` are not values but slots: a missing array element
/// and an element or property with a getter. They appear only inside an
/// `Array` (both), as the value of a [`Record`] property or of an `Exotic`
/// entry (`Accessor`).
#[derive(Clone, Debug)]
pub enum JsValue {
    Undefined,
    Null,
    Bool(bool),
    Number(f64),
    String(String),
    /// A bigint, by its decimal text (`"-12"`).
    BigInt(String),
    /// A symbol, by its description: `Symbol("s")` is `Some("s")`, `Symbol()`
    /// is `None` (and `Symbol("")` is `Some("")`). `String(symbol)` is
    /// `"Symbol(" + (description ?? "") + ")"` ([`js::string_call`]).
    Symbol(Option<String>),
    Function,
    Array(Vec<JsValue>),
    /// A plain object (prototype `Object.prototype` or none).
    Object(Record),
    /// Any other object (`Date`, `Map`, a class instance, a boxed primitive),
    /// by `Object.prototype.toString.call(value).slice(8, -1)`, with its own
    /// enumerable string-keyed properties in `Object.keys` order (a value may
    /// be [`JsValue::Accessor`]). It is never a plain record; canonical JSON
    /// writes one whose tag is `Object` (a class instance) as a record of its
    /// entries.
    Exotic {
        tag: String,
        entries: Vec<(String, JsValue)>,
    },
    Accessor,
    Hole,
}

/// The own string-keyed properties of a plain object.
///
/// Two views, and no other way in, so that code iterating "the keys of a
/// record" cannot see a property the reference would not:
///
/// - [`Record::entries`] and [`Record::keys`] are `Object.keys` (and
///   `Object.entries`, without running a getter): the **enumerable**
///   properties. Every iteration the reference does with `Object.keys`,
///   `Object.entries` or `for…in` (allowed keys, dangerous keys, the
///   quantities of a model, the inputs of a formula, canonical JSON) uses
///   these.
/// - [`Record::own_properties`] is `Object.getOwnPropertyDescriptors` /
///   `Reflect.ownKeys` on string keys: every own property, enumerable or not,
///   flagged. Only `assertNoAccessorProperties` iterates this way.
///
/// Lookups by name see every own property, as JavaScript does:
/// [`Record::has_own`] is `Object.prototype.hasOwnProperty.call(record, key)`
/// and [`Record::get`] is `record[key]` among own properties (a
/// non-enumerable accessor reads as [`JsValue::Accessor`]: the read would run
/// its getter).
///
/// A property that is not enumerable is always an accessor: a plain object
/// with a non-enumerable data property is not on the wire (README). Both
/// kinds are kept in one list in `Reflect.ownKeys` order (array-index keys
/// first, ascending, then the others in creation order), which is the order
/// of `Object.keys` once the non-enumerable ones are left out.
#[derive(Clone, Debug, Default)]
pub struct Record {
    properties: Vec<Property>,
}

#[derive(Clone, Debug)]
struct Property {
    key: String,
    value: JsValue,
    enumerable: bool,
}

/// One own property of a [`Record`], as [`Record::own_properties`] yields it.
#[derive(Clone, Copy, Debug)]
pub struct OwnProperty<'a> {
    pub key: &'a str,
    /// [`JsValue::Accessor`] for an accessor (always, when not enumerable).
    pub value: &'a JsValue,
    pub enumerable: bool,
}

impl Record {
    /// An empty record.
    #[must_use]
    pub fn new() -> Record {
        Record::default()
    }

    /// A record of enumerable properties, in the order given.
    #[must_use]
    pub fn from_entries(entries: Vec<(String, JsValue)>) -> Record {
        Record {
            properties: entries
                .into_iter()
                .map(|(key, value)| Property {
                    key,
                    value,
                    enumerable: true,
                })
                .collect(),
        }
    }

    /// The same properties in the order JavaScript gives an object built
    /// from them in this order: array-index keys first, ascending.
    #[must_use]
    pub fn into_js_order(self) -> Record {
        let pairs: Vec<(String, (JsValue, bool))> = self
            .properties
            .into_iter()
            .map(|property| (property.key, (property.value, property.enumerable)))
            .collect();
        Record {
            properties: js::ordinary_key_order(pairs)
                .into_iter()
                .map(|(key, (value, enumerable))| Property {
                    key,
                    value,
                    enumerable,
                })
                .collect(),
        }
    }

    /// Adds an enumerable property (a data property, or an accessor when
    /// `value` is [`JsValue::Accessor`]) after the others.
    pub fn push(&mut self, key: impl Into<String>, value: JsValue) {
        self.properties.push(Property {
            key: key.into(),
            value,
            enumerable: true,
        });
    }

    /// Adds a non-enumerable accessor property after the others.
    pub fn push_hidden_accessor(&mut self, key: impl Into<String>) {
        self.properties.push(Property {
            key: key.into(),
            value: JsValue::Accessor,
            enumerable: false,
        });
    }

    /// `Object.entries(record)`, without running a getter: the enumerable
    /// properties in `Object.keys` order.
    pub fn entries(&self) -> impl DoubleEndedIterator<Item = (&str, &JsValue)> + '_ {
        self.properties
            .iter()
            .filter(|property| property.enumerable)
            .map(|property| (property.key.as_str(), &property.value))
    }

    /// `Object.keys(record)`.
    pub fn keys(&self) -> impl DoubleEndedIterator<Item = &str> + '_ {
        self.entries().map(|(key, _)| key)
    }

    /// `Object.keys(record).length`.
    #[must_use]
    pub fn len(&self) -> usize {
        self.entries().count()
    }

    /// `Object.keys(record).length === 0`. A record whose only properties
    /// are non-enumerable is empty in this sense.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.entries().next().is_none()
    }

    /// Every own string-keyed property, enumerable or not, in
    /// `Reflect.ownKeys` order (`Object.entries(Object.getOwnPropertyDescriptors(record))`).
    pub fn own_properties(&self) -> impl DoubleEndedIterator<Item = OwnProperty<'_>> + '_ {
        self.properties.iter().map(|property| OwnProperty {
            key: &property.key,
            value: &property.value,
            enumerable: property.enumerable,
        })
    }

    /// `Object.prototype.hasOwnProperty.call(record, key)`: true for a
    /// non-enumerable property too.
    #[must_use]
    pub fn has_own(&self, key: &str) -> bool {
        self.properties.iter().any(|property| property.key == key)
    }

    /// `record[key]` among own properties, `None` when there is none. A
    /// non-enumerable accessor is found too, as [`JsValue::Accessor`]: in the
    /// reference the read runs its getter.
    #[must_use]
    pub fn get(&self, key: &str) -> Option<&JsValue> {
        self.properties
            .iter()
            .find(|property| property.key == key)
            .map(|property| &property.value)
    }
}

impl From<Vec<(String, JsValue)>> for Record {
    fn from(entries: Vec<(String, JsValue)>) -> Record {
        Record::from_entries(entries)
    }
}

impl JsValue {
    /// A number from a count or an index.
    #[must_use]
    pub fn from_usize(n: usize) -> JsValue {
        JsValue::Number(js::usize_to_f64(n))
    }

    /// A plain object of enumerable data properties, in the order given (the
    /// order the reference's object literal writes them).
    #[must_use]
    pub fn object(entries: Vec<(String, JsValue)>) -> JsValue {
        JsValue::Object(Record::from_entries(entries))
    }

    /// A plain object from entries, in the key order JavaScript would give an
    /// object built from them (array-index keys first, ascending).
    #[must_use]
    pub fn object_in_js_order(entries: Vec<(String, JsValue)>) -> JsValue {
        JsValue::Object(Record::from_entries(entries).into_js_order())
    }

    /// An array of strings.
    #[must_use]
    pub fn string_array<S: AsRef<str>>(values: &[S]) -> JsValue {
        JsValue::Array(
            values
                .iter()
                .map(|value| JsValue::from(value.as_ref()))
                .collect(),
        )
    }

    /// `record[key]` on a plain object ([`Record::get`]), `None` when absent
    /// or when the value is not a plain object.
    #[must_use]
    pub fn get(&self, key: &str) -> Option<&JsValue> {
        match self {
            JsValue::Object(record) => record.get(key),
            _ => None,
        }
    }

    /// The record of a plain object.
    #[must_use]
    pub fn as_record(&self) -> Option<&Record> {
        match self {
            JsValue::Object(record) => Some(record),
            _ => None,
        }
    }

    /// The text of a string value.
    #[must_use]
    pub fn as_str(&self) -> Option<&str> {
        match self {
            JsValue::String(text) => Some(text),
            _ => None,
        }
    }

    /// The number of a number value.
    #[must_use]
    pub fn as_number(&self) -> Option<f64> {
        match self {
            JsValue::Number(number) => Some(*number),
            _ => None,
        }
    }

    /// `value === undefined` (a hole reads as undefined).
    #[must_use]
    pub fn is_undefined(&self) -> bool {
        matches!(self, JsValue::Undefined | JsValue::Hole)
    }
}

impl From<&str> for JsValue {
    fn from(text: &str) -> JsValue {
        JsValue::String(text.to_owned())
    }
}

impl From<String> for JsValue {
    fn from(text: String) -> JsValue {
        JsValue::String(text)
    }
}

impl From<&String> for JsValue {
    fn from(text: &String) -> JsValue {
        JsValue::String(text.clone())
    }
}

impl From<f64> for JsValue {
    fn from(number: f64) -> JsValue {
        JsValue::Number(number)
    }
}

impl From<bool> for JsValue {
    fn from(flag: bool) -> JsValue {
        JsValue::Bool(flag)
    }
}

impl From<&JsValue> for JsValue {
    fn from(value: &JsValue) -> JsValue {
        value.clone()
    }
}

impl From<Vec<JsValue>> for JsValue {
    fn from(elements: Vec<JsValue>) -> JsValue {
        JsValue::Array(elements)
    }
}

impl From<Record> for JsValue {
    fn from(record: Record) -> JsValue {
        JsValue::Object(record)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Object.keys, hasOwn, Reflect.ownKeys of
    /// `{ a: 1 }` + defineProperty(h, { get, enumerable: false }) + `5` hidden, in Node:
    /// keys ["a"], hasOwn(h) true, ownKeys ["5", "a", "h"].
    #[test]
    fn hidden_accessors_are_own_but_not_keys() {
        let mut record = Record::new();
        record.push("a", JsValue::Number(1.0));
        record.push_hidden_accessor("h");
        record.push_hidden_accessor("5");
        let record = record.into_js_order();
        assert_eq!(record.keys().collect::<Vec<_>>(), ["a"]);
        assert_eq!(record.len(), 1);
        assert!(!record.is_empty());
        assert!(record.has_own("h"));
        assert!(matches!(record.get("h"), Some(JsValue::Accessor)));
        assert!(record.get("zz").is_none());
        let own: Vec<(&str, bool)> = record
            .own_properties()
            .map(|property| (property.key, property.enumerable))
            .collect();
        assert_eq!(own, [("5", false), ("a", true), ("h", false)]);
        let mut hidden_only = Record::new();
        hidden_only.push_hidden_accessor("x");
        assert!(hidden_only.is_empty());
        assert_eq!(hidden_only.len(), 0);
    }
}
