//! Port of `src/numeric/backend.ts`: `NumberBackend` (doubles),
//! `DecimalBackend` (exact rationals) and `canonicalNumber`.
//! `canonicalRoundTripNumber` and its helpers are in `numeric::number_text`.
//!
//! Every function beyond `+ − × ÷ sqrt floor ceil` comes from
//! `crate::elementary` (README rule 1); `Math.min`, `Math.max` and
//! `Math.round` from `crate::js`.

use crate::details;
use crate::elementary;
use crate::errors::{EngineError, ErrorCode, Failure, Unmodelled, make_error};
use crate::js;
use crate::numeric::decimal::{DecimalParseOptions, DeterministicDecimal, clamp_precision};
use crate::numeric::number_text::{
    canonical_exponent_text, canonical_round_trip_number, strip_trailing_zeros, to_precision,
};
use crate::numeric::types::{NumericBackend, NumericMode, NumericOutput};
use crate::numeric::validation::{
    NumericValidationLimits, assert_finite_result, safe_number_from_input, validate_numeric_input,
};
use crate::value::JsValue;

/// `INTERNAL_MAX_EXPONENT_MAGNITUDE`: the exponent ceiling for re-parsing
/// doubles the engine computed (the whole double range, with margin).
const INTERNAL_MAX_EXPONENT_MAGNITUDE: f64 = 400.0;

/// The reference's default `maxNumericInputLength` and `maxSignificantDigits`
/// of both backends' constructors.
pub const DEFAULT_MAX_NUMERIC_INPUT_LENGTH: f64 = 512.0;
pub const DEFAULT_MAX_SIGNIFICANT_DIGITS: f64 = 128.0;

/// `canonicalNumber(value, precision)` (the reference's default precision is
/// 16): the value at `precision` significant digits (`toPrecision`, clamped
/// to 1..=21), trailing zeros and an exponent's `+` removed. A precision that
/// is not a number makes `toPrecision` throw a `RangeError`: unmodelled.
pub fn canonical_number(value: f64, precision: f64) -> Result<String, Failure> {
    let finite = assert_finite_result(value, "number")?;
    if js::is_negative_zero(finite) {
        return Ok("0".to_owned());
    }
    let unmodelled =
        || Unmodelled::new("toPrecision of a precision that is not a number throws a RangeError");
    let precision = js::f64_to_u32_exact(clamp_precision(precision)).ok_or_else(unmodelled)?;
    let text = to_precision(finite, precision)
        .ok_or_else(unmodelled)?
        .to_lowercase();
    if let Some(with_exponent) = canonical_exponent_text(&text) {
        return Ok(with_exponent);
    }
    let plain = strip_trailing_zeros(&text);
    Ok(if plain == "-0" { "0".to_owned() } else { plain })
}

/// `assertUnaryDomain(result, fn, input)` of the number backend.
fn assert_unary_domain(result: f64, function: &str, input: f64) -> Result<f64, EngineError> {
    if !result.is_finite() {
        return Err(unary_domain_error(function, JsValue::Number(input)));
    }
    assert_finite_result(result, &format!("{function} result"))
}

/// The error of a unary function whose result is not finite: `exp`
/// overflows, the others are outside their domain.
fn unary_domain_error(function: &str, input: JsValue) -> EngineError {
    let code = if function == "exp" {
        ErrorCode::NonFiniteResult
    } else {
        ErrorCode::DomainError
    };
    make_error(
        code,
        format!("Function {function} produced a non-finite result."),
        Some(details! { "function" => function, "input" => input }),
    )
}

fn exponent_too_large(exponent: f64) -> EngineError {
    make_error(
        ErrorCode::ExponentTooLarge,
        "Exponent magnitude exceeds the configured limit.",
        Some(details! { "exponent" => exponent }),
    )
}

fn empty_arguments(function: &str) -> EngineError {
    make_error(
        ErrorCode::InvalidFunctionArity,
        format!("{function} requires at least one argument."),
        None,
    )
}

// --- NumberBackend -----------------------------------------------------------------

/// `NumberBackend`: IEEE-754 doubles.
#[derive(Clone, Debug)]
pub struct NumberBackend {
    pub decimal_precision: f64,
    pub max_exponent_magnitude: f64,
    pub max_numeric_input_length: f64,
    pub max_significant_digits: f64,
}

impl NumberBackend {
    /// `new NumberBackend(decimalPrecision, maxExponentMagnitude,
    /// maxNumericInputLength, maxSignificantDigits)`.
    #[must_use]
    pub fn new(
        decimal_precision: f64,
        max_exponent_magnitude: f64,
        max_numeric_input_length: f64,
        max_significant_digits: f64,
    ) -> NumberBackend {
        NumberBackend {
            decimal_precision,
            max_exponent_magnitude,
            max_numeric_input_length,
            max_significant_digits,
        }
    }

    /// `new NumberBackend(decimalPrecision, maxExponentMagnitude)`: the
    /// default input limits.
    #[must_use]
    pub fn with_default_limits(
        decimal_precision: f64,
        max_exponent_magnitude: f64,
    ) -> NumberBackend {
        NumberBackend::new(
            decimal_precision,
            max_exponent_magnitude,
            DEFAULT_MAX_NUMERIC_INPUT_LENGTH,
            DEFAULT_MAX_SIGNIFICANT_DIGITS,
        )
    }

    fn checked(value: f64, label: &str) -> Result<f64, Failure> {
        Ok(assert_finite_result(value, label)?)
    }
}

impl NumericBackend for NumberBackend {
    type Value = f64;

    fn mode(&self) -> NumericMode {
        NumericMode::Number
    }
    fn decimal_precision(&self) -> f64 {
        self.decimal_precision
    }
    fn max_exponent_magnitude(&self) -> f64 {
        self.max_exponent_magnitude
    }
    fn max_numeric_input_length(&self) -> f64 {
        self.max_numeric_input_length
    }
    fn max_significant_digits(&self) -> f64 {
        self.max_significant_digits
    }

    fn zero(&self) -> Result<f64, Failure> {
        Ok(0.0)
    }
    fn one(&self) -> Result<f64, Failure> {
        Ok(1.0)
    }
    fn from_input(&self, value: &JsValue, label: &str) -> Result<f64, Failure> {
        let limits = NumericValidationLimits {
            max_exponent_magnitude: self.max_exponent_magnitude,
            max_input_length: self.max_numeric_input_length,
            max_significant_digits: self.max_significant_digits,
            label: Some(label.to_owned()),
            allow_positive_infinity: false,
            require_number_safe_for_double: false,
        };
        Ok(safe_number_from_input(value, &limits)?)
    }
    fn from_number_literal(&self, literal: &str) -> Result<f64, Failure> {
        self.from_input(&JsValue::from(literal), "number literal")
    }
    fn from_number(&self, value: f64, label: &str) -> Result<f64, Failure> {
        NumberBackend::checked(value, label)
    }
    fn to_number(&self, value: &f64) -> Result<f64, Failure> {
        NumberBackend::checked(*value, "value")
    }
    fn to_output(&self, value: &f64) -> Result<NumericOutput, Failure> {
        self.to_number(value).map(NumericOutput::Number)
    }
    fn to_canonical_string(&self, value: &f64) -> Result<String, Failure> {
        canonical_number(*value, self.decimal_precision)
    }
    fn to_input_text(&self, value: &f64) -> Result<String, Failure> {
        Ok(canonical_round_trip_number(*value)?)
    }
    fn is_zero(&self, value: &f64) -> bool {
        *value == 0.0
    }
    fn abs(&self, value: &f64) -> Result<f64, Failure> {
        Ok(value.abs())
    }
    fn neg(&self, value: &f64) -> Result<f64, Failure> {
        self.from_number(-*value, "value")
    }
    fn add(&self, a: &f64, b: &f64) -> Result<f64, Failure> {
        self.from_number(a + b, "sum")
    }
    fn sub(&self, a: &f64, b: &f64) -> Result<f64, Failure> {
        self.from_number(a - b, "difference")
    }
    fn mul(&self, a: &f64, b: &f64) -> Result<f64, Failure> {
        self.from_number(a * b, "product")
    }
    fn div(&self, a: &f64, b: &f64) -> Result<f64, Failure> {
        if *b == 0.0 {
            return Err(make_error(
                ErrorCode::DivisionByZero,
                "Division by zero is not allowed.",
                None,
            )
            .into());
        }
        self.from_number(a / b, "quotient")
    }
    fn pow(&self, a: &f64, b: &f64) -> Result<f64, Failure> {
        if b.abs() > self.max_exponent_magnitude {
            return Err(exponent_too_large(*b).into());
        }
        if *a == 0.0 && *b < 0.0 {
            return Err(make_error(
                ErrorCode::DivisionByZero,
                "Division by zero.",
                Some(details! { "operation" => "power", "exponent" => *b }),
            )
            .into());
        }
        self.from_number(elementary::pow(*a, *b), "power")
    }
    fn sqrt(&self, a: &f64) -> Result<f64, Failure> {
        Ok(assert_unary_domain(a.sqrt(), "sqrt", *a)?)
    }
    fn sin(&self, a: &f64) -> Result<f64, Failure> {
        Ok(assert_unary_domain(elementary::sin(*a), "sin", *a)?)
    }
    fn cos(&self, a: &f64) -> Result<f64, Failure> {
        Ok(assert_unary_domain(elementary::cos(*a), "cos", *a)?)
    }
    fn tan(&self, a: &f64) -> Result<f64, Failure> {
        Ok(assert_unary_domain(elementary::tan(*a), "tan", *a)?)
    }
    fn asin(&self, a: &f64) -> Result<f64, Failure> {
        Ok(assert_unary_domain(elementary::asin(*a), "asin", *a)?)
    }
    fn acos(&self, a: &f64) -> Result<f64, Failure> {
        Ok(assert_unary_domain(elementary::acos(*a), "acos", *a)?)
    }
    fn atan(&self, a: &f64) -> Result<f64, Failure> {
        Ok(assert_unary_domain(elementary::atan(*a), "atan", *a)?)
    }
    fn log(&self, a: &f64) -> Result<f64, Failure> {
        Ok(assert_unary_domain(elementary::log(*a), "log", *a)?)
    }
    fn log10(&self, a: &f64) -> Result<f64, Failure> {
        Ok(assert_unary_domain(elementary::log10(*a), "log10", *a)?)
    }
    fn exp(&self, a: &f64) -> Result<f64, Failure> {
        Ok(assert_unary_domain(elementary::exp(*a), "exp", *a)?)
    }
    fn min(&self, values: &[f64]) -> Result<f64, Failure> {
        if values.is_empty() {
            return Err(empty_arguments("min").into());
        }
        self.from_number(js::math_min_of(values), "minimum")
    }
    fn max(&self, values: &[f64]) -> Result<f64, Failure> {
        if values.is_empty() {
            return Err(empty_arguments("max").into());
        }
        self.from_number(js::math_max_of(values), "maximum")
    }
    fn floor(&self, a: &f64) -> Result<f64, Failure> {
        self.from_number(a.floor(), "floor")
    }
    fn ceil(&self, a: &f64) -> Result<f64, Failure> {
        self.from_number(a.ceil(), "ceil")
    }
    fn round(&self, a: &f64) -> Result<f64, Failure> {
        self.from_number(js::math_round(*a), "round")
    }
}

// --- DecimalBackend -----------------------------------------------------------------

/// `DecimalBackend`: exact rationals ([`DeterministicDecimal`]).
#[derive(Clone, Debug)]
pub struct DecimalBackend {
    pub decimal_precision: f64,
    pub max_exponent_magnitude: f64,
    pub max_numeric_input_length: f64,
    pub max_significant_digits: f64,
}

impl DecimalBackend {
    /// `new DecimalBackend(decimalPrecision, maxExponentMagnitude,
    /// maxNumericInputLength, maxSignificantDigits)`.
    #[must_use]
    pub fn new(
        decimal_precision: f64,
        max_exponent_magnitude: f64,
        max_numeric_input_length: f64,
        max_significant_digits: f64,
    ) -> DecimalBackend {
        DecimalBackend {
            decimal_precision,
            max_exponent_magnitude,
            max_numeric_input_length,
            max_significant_digits,
        }
    }

    /// `new DecimalBackend(decimalPrecision, maxExponentMagnitude)`: the
    /// default input limits.
    #[must_use]
    pub fn with_default_limits(
        decimal_precision: f64,
        max_exponent_magnitude: f64,
    ) -> DecimalBackend {
        DecimalBackend::new(
            decimal_precision,
            max_exponent_magnitude,
            DEFAULT_MAX_NUMERIC_INPUT_LENGTH,
            DEFAULT_MAX_SIGNIFICANT_DIGITS,
        )
    }

    /// `parseOptions()`: the user-facing limits.
    fn parse_options(&self) -> DecimalParseOptions {
        DecimalParseOptions::new(
            self.max_exponent_magnitude,
            self.max_numeric_input_length,
            self.max_significant_digits,
        )
    }

    /// `internalParseOptions()`: the limits for re-parsing a double the
    /// engine computed.
    fn internal_parse_options(&self) -> DecimalParseOptions {
        DecimalParseOptions::new(
            INTERNAL_MAX_EXPONENT_MAGNITUDE,
            js::math_max(self.max_numeric_input_length, 64.0),
            js::math_max_of(&[self.max_significant_digits, self.decimal_precision, 21.0]),
        )
    }

    /// `unaryDecimal(fn, input, operation, internalParseOptions())`.
    fn unary(
        &self,
        function: &str,
        input: &DeterministicDecimal,
        operation: fn(f64) -> f64,
    ) -> Result<DeterministicDecimal, Failure> {
        let numeric_input = input.to_number()?;
        let output = operation(numeric_input);
        if !output.is_finite() {
            return Err(unary_domain_error(
                function,
                JsValue::from(input.to_canonical_string(16.0)?),
            )
            .into());
        }
        Ok(DeterministicDecimal::from_number_function(
            output,
            &format!("{function} result"),
            &self.internal_parse_options(),
        )?)
    }

    /// `values.reduce((best, value) => keep(value.compare(best)) ? value : best)`.
    fn select(
        values: &[DeterministicDecimal],
        function: &str,
        keep: fn(std::cmp::Ordering) -> bool,
    ) -> Result<DeterministicDecimal, Failure> {
        let Some((first, rest)) = values.split_first() else {
            return Err(empty_arguments(function).into());
        };
        let mut best = first;
        for value in rest {
            if keep(value.compare(best)) {
                best = value;
            }
        }
        Ok(best.clone())
    }
}

impl NumericBackend for DecimalBackend {
    type Value = DeterministicDecimal;

    fn mode(&self) -> NumericMode {
        NumericMode::Decimal
    }
    fn decimal_precision(&self) -> f64 {
        self.decimal_precision
    }
    fn max_exponent_magnitude(&self) -> f64 {
        self.max_exponent_magnitude
    }
    fn max_numeric_input_length(&self) -> f64 {
        self.max_numeric_input_length
    }
    fn max_significant_digits(&self) -> f64 {
        self.max_significant_digits
    }

    fn zero(&self) -> Result<DeterministicDecimal, Failure> {
        Ok(DeterministicDecimal::zero()?)
    }
    fn one(&self) -> Result<DeterministicDecimal, Failure> {
        Ok(DeterministicDecimal::one()?)
    }
    fn from_input(&self, value: &JsValue, label: &str) -> Result<DeterministicDecimal, Failure> {
        let options = self.parse_options();
        let limits = NumericValidationLimits {
            max_exponent_magnitude: self.max_exponent_magnitude,
            max_input_length: self.max_numeric_input_length,
            max_significant_digits: self.max_significant_digits,
            label: Some(label.to_owned()),
            allow_positive_infinity: false,
            require_number_safe_for_double: false,
        };
        validate_numeric_input(value, &limits)?;
        Ok(DeterministicDecimal::from(value, label, &options)?)
    }
    fn from_number_literal(&self, literal: &str) -> Result<DeterministicDecimal, Failure> {
        Ok(DeterministicDecimal::parse_str(
            literal,
            "number literal",
            &self.parse_options(),
        )?)
    }
    fn from_number(&self, value: f64, label: &str) -> Result<DeterministicDecimal, Failure> {
        Ok(DeterministicDecimal::from_number_function(
            value,
            label,
            &self.internal_parse_options(),
        )?)
    }
    fn to_number(&self, value: &DeterministicDecimal) -> Result<f64, Failure> {
        Ok(value.to_number()?)
    }
    fn to_output(&self, value: &DeterministicDecimal) -> Result<NumericOutput, Failure> {
        self.to_canonical_string(value).map(NumericOutput::Text)
    }
    fn to_canonical_string(&self, value: &DeterministicDecimal) -> Result<String, Failure> {
        Ok(value.to_canonical_string(self.decimal_precision)?)
    }
    fn to_input_text(&self, value: &DeterministicDecimal) -> Result<String, Failure> {
        Ok(value.to_exact_string()?)
    }
    fn is_zero(&self, value: &DeterministicDecimal) -> bool {
        value.is_zero()
    }
    fn abs(&self, value: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        Ok(value.abs()?)
    }
    fn neg(&self, value: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        Ok(value.neg()?)
    }
    fn add(
        &self,
        a: &DeterministicDecimal,
        b: &DeterministicDecimal,
    ) -> Result<DeterministicDecimal, Failure> {
        Ok(a.add(b)?)
    }
    fn sub(
        &self,
        a: &DeterministicDecimal,
        b: &DeterministicDecimal,
    ) -> Result<DeterministicDecimal, Failure> {
        Ok(a.sub(b)?)
    }
    fn mul(
        &self,
        a: &DeterministicDecimal,
        b: &DeterministicDecimal,
    ) -> Result<DeterministicDecimal, Failure> {
        Ok(a.mul(b)?)
    }
    fn div(
        &self,
        a: &DeterministicDecimal,
        b: &DeterministicDecimal,
    ) -> Result<DeterministicDecimal, Failure> {
        Ok(a.div(b)?)
    }
    fn pow(
        &self,
        a: &DeterministicDecimal,
        b: &DeterministicDecimal,
    ) -> Result<DeterministicDecimal, Failure> {
        let exponent = b.to_number()?;
        if exponent.abs() > self.max_exponent_magnitude {
            return Err(exponent_too_large(exponent).into());
        }
        if b.is_integer() {
            return Ok(a.pow_integer(b.numerator())?);
        }
        Ok(DeterministicDecimal::from_number_function(
            elementary::pow(a.to_number()?, exponent),
            "power",
            &self.internal_parse_options(),
        )?)
    }
    fn sqrt(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        // The root is taken on the exact value, not on its double.
        if a.numerator().is_negative() {
            return Err(make_error(
                ErrorCode::DomainError,
                "Function sqrt produced a non-finite result.",
                Some(details! {
                    "function" => "sqrt",
                    "input" => a.to_canonical_string(16.0)?,
                }),
            )
            .into());
        }
        Ok(DeterministicDecimal::from_number_function(
            a.sqrt_to_number()?,
            "sqrt result",
            &self.internal_parse_options(),
        )?)
    }
    fn sin(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        self.unary("sin", a, elementary::sin)
    }
    fn cos(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        self.unary("cos", a, elementary::cos)
    }
    fn tan(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        self.unary("tan", a, elementary::tan)
    }
    fn asin(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        self.unary("asin", a, elementary::asin)
    }
    fn acos(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        self.unary("acos", a, elementary::acos)
    }
    fn atan(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        self.unary("atan", a, elementary::atan)
    }
    fn log(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        self.unary("log", a, elementary::log)
    }
    fn log10(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        self.unary("log10", a, elementary::log10)
    }
    fn exp(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        self.unary("exp", a, elementary::exp)
    }
    fn min(&self, values: &[DeterministicDecimal]) -> Result<DeterministicDecimal, Failure> {
        DecimalBackend::select(values, "min", std::cmp::Ordering::is_lt)
    }
    fn max(&self, values: &[DeterministicDecimal]) -> Result<DeterministicDecimal, Failure> {
        DecimalBackend::select(values, "max", std::cmp::Ordering::is_gt)
    }
    fn floor(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        Ok(a.floor()?)
    }
    fn ceil(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        Ok(a.ceil()?)
    }
    fn round(&self, a: &DeterministicDecimal) -> Result<DeterministicDecimal, Failure> {
        Ok(a.round()?)
    }
}

#[cfg(test)]
mod tests;
