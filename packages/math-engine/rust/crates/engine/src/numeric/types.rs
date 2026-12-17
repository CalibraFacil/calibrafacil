//! Port of `src/numeric/types.ts`: the interface both numeric backends
//! implement.

use crate::errors::Failure;
use crate::value::JsValue;

pub use super::NumericMode;

/// `NumericOutput`: a number in number mode, a text in decimal mode.
#[derive(Clone, Debug, PartialEq)]
pub enum NumericOutput {
    Number(f64),
    Text(String),
}

impl NumericOutput {
    /// The JavaScript value.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        match self {
            NumericOutput::Number(number) => JsValue::Number(*number),
            NumericOutput::Text(text) => JsValue::from(text.as_str()),
        }
    }
}

/// `NumericBackend<T>`: the arithmetic a formula is evaluated with.
///
/// Every method that can throw in the reference returns a [`Failure`]: a
/// `CalculationEngineError`, or what the wire cannot model (only the number
/// backend's text of a value at a precision that is not a number). The
/// labels the reference defaults (`label = "value"`) are passed explicitly.
/// The JavaScript argument of `fromInput` (`NumericInput`, unchecked) is a
/// [`JsValue`].
#[allow(
    clippy::wrong_self_convention,
    reason = "the reference's names: fromInput, fromNumber and fromNumberLiteral read a value with the backend's limits"
)]
pub trait NumericBackend {
    /// `T`: `f64` or `DeterministicDecimal`.
    type Value: Clone + std::fmt::Debug;

    fn mode(&self) -> NumericMode;
    fn decimal_precision(&self) -> f64;
    fn max_exponent_magnitude(&self) -> f64;
    fn max_numeric_input_length(&self) -> f64;
    fn max_significant_digits(&self) -> f64;

    fn zero(&self) -> Result<Self::Value, Failure>;
    fn one(&self) -> Result<Self::Value, Failure>;
    fn from_input(&self, value: &JsValue, label: &str) -> Result<Self::Value, Failure>;
    fn from_number_literal(&self, literal: &str) -> Result<Self::Value, Failure>;
    fn from_number(&self, value: f64, label: &str) -> Result<Self::Value, Failure>;
    fn to_number(&self, value: &Self::Value) -> Result<f64, Failure>;
    fn to_output(&self, value: &Self::Value) -> Result<NumericOutput, Failure>;
    fn to_canonical_string(&self, value: &Self::Value) -> Result<String, Failure>;
    /// The text of an input as it enters a fingerprint: every digit of it.
    fn to_input_text(&self, value: &Self::Value) -> Result<String, Failure>;
    fn is_zero(&self, value: &Self::Value) -> bool;
    fn abs(&self, value: &Self::Value) -> Result<Self::Value, Failure>;
    fn neg(&self, value: &Self::Value) -> Result<Self::Value, Failure>;
    fn add(&self, a: &Self::Value, b: &Self::Value) -> Result<Self::Value, Failure>;
    fn sub(&self, a: &Self::Value, b: &Self::Value) -> Result<Self::Value, Failure>;
    fn mul(&self, a: &Self::Value, b: &Self::Value) -> Result<Self::Value, Failure>;
    fn div(&self, a: &Self::Value, b: &Self::Value) -> Result<Self::Value, Failure>;
    fn pow(&self, a: &Self::Value, b: &Self::Value) -> Result<Self::Value, Failure>;
    fn sqrt(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
    fn sin(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
    fn cos(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
    fn tan(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
    fn asin(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
    fn acos(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
    fn atan(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
    fn log(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
    fn log10(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
    fn exp(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
    fn min(&self, values: &[Self::Value]) -> Result<Self::Value, Failure>;
    fn max(&self, values: &[Self::Value]) -> Result<Self::Value, Failure>;
    fn floor(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
    fn ceil(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
    fn round(&self, a: &Self::Value) -> Result<Self::Value, Failure>;
}
