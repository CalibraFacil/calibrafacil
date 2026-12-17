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
/// `Array` (both) or as the value of an `Object` entry (`Accessor`).
#[derive(Clone, Debug)]
pub enum JsValue {
    Undefined,
    Null,
    Bool(bool),
    Number(f64),
    String(String),
    /// A bigint, by its decimal text (`"-12"`).
    BigInt(String),
    Symbol,
    Function,
    Array(Vec<JsValue>),
    /// A plain object (prototype `Object.prototype` or none), its own
    /// enumerable string keys in `Object.keys` order.
    Object(Vec<(String, JsValue)>),
    /// Any other object (`Date`, `Map`, a class instance, a boxed primitive),
    /// by `Object.prototype.toString.call(value).slice(8, -1)`.
    Exotic {
        tag: String,
    },
    Accessor,
    Hole,
}

impl JsValue {
    /// A number from a count or an index.
    #[must_use]
    pub fn from_usize(n: usize) -> JsValue {
        JsValue::Number(js::usize_to_f64(n))
    }

    /// A plain object from entries, in the key order JavaScript would give an
    /// object built from them (array-index keys first, ascending).
    #[must_use]
    pub fn object_in_js_order(entries: Vec<(String, JsValue)>) -> JsValue {
        JsValue::Object(js::ordinary_key_order(entries))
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

    /// `record[key]` on a plain object: the entry's value, `None` when absent.
    #[must_use]
    pub fn get(&self, key: &str) -> Option<&JsValue> {
        match self {
            JsValue::Object(entries) => entries
                .iter()
                .find(|(name, _)| name == key)
                .map(|(_, value)| value),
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
