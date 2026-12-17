//! Port of `src/numeric/decimal.ts`: `DeterministicDecimal`, the exact
//! rational every decimal-mode result is built on, and the arithmetic work
//! budget that bounds a calculation (README rule 9).
//!
//! A value is a reduced fraction with a positive denominator, both below
//! 2^16384. Every construction goes through [`DeterministicDecimal::of`]
//! (the reference's private constructor), which refuses a zero denominator,
//! charges the active budget, reduces and checks the magnitude, in that
//! order. Each method constructs exactly as many values as the reference's,
//! in the same order: the budget count depends on it.

use std::cell::Cell;
use std::cmp::Ordering;

use crate::details;
use crate::errors::{EngineError, ErrorCode, make_error};
use crate::js;
use crate::numeric::bigint::BigInt;
use crate::numeric::number_text::{number_to_string, parse_number};
use crate::numeric::validation::{
    NumericValidationLimits, assert_finite_result, number_input_text, validate_numeric_string,
};
use crate::value::JsValue;

// --- Parse options ------------------------------------------------------------

/// `DecimalParseOptions`: each limit `None` when not given (`undefined` or
/// `null`, which `??` replaces with the default).
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct DecimalParseOptions {
    pub max_exponent_magnitude: Option<f64>,
    pub max_input_length: Option<f64>,
    pub max_significant_digits: Option<f64>,
}

/// `DEFAULT_DECIMAL_PARSE_OPTIONS`.
const DEFAULT_MAX_EXPONENT_MAGNITUDE: f64 = 12.0;
const DEFAULT_MAX_INPUT_LENGTH: f64 = 512.0;
const DEFAULT_MAX_SIGNIFICANT_DIGITS: f64 = 128.0;

impl DecimalParseOptions {
    /// Every limit given.
    #[must_use]
    pub fn new(
        max_exponent_magnitude: f64,
        max_input_length: f64,
        max_significant_digits: f64,
    ) -> DecimalParseOptions {
        DecimalParseOptions {
            max_exponent_magnitude: Some(max_exponent_magnitude),
            max_input_length: Some(max_input_length),
            max_significant_digits: Some(max_significant_digits),
        }
    }

    /// `{ ...normalizeOptions(options), label }`: the limits
    /// `validateNumericString` is called with.
    fn validation_limits(&self, label: &str) -> NumericValidationLimits {
        NumericValidationLimits {
            max_exponent_magnitude: self
                .max_exponent_magnitude
                .unwrap_or(DEFAULT_MAX_EXPONENT_MAGNITUDE),
            max_input_length: self.max_input_length.unwrap_or(DEFAULT_MAX_INPUT_LENGTH),
            max_significant_digits: self
                .max_significant_digits
                .unwrap_or(DEFAULT_MAX_SIGNIFICANT_DIGITS),
            label: Some(label.to_owned()),
            allow_positive_infinity: false,
            require_number_safe_for_double: false,
        }
    }
}

// --- Magnitude cap --------------------------------------------------------------

/// `MAX_DECIMAL_BIT_LENGTH`: a numerator or denominator is below 2^16384.
pub const MAX_DECIMAL_BIT_LENGTH: usize = 1 << 14;

/// `assertWithinMagnitude`: |numerator| >= 2^16384 has more than 16384 bits.
fn assert_within_magnitude(numerator: &BigInt, denominator: &BigInt) -> Result<(), EngineError> {
    if numerator.bit_length() > MAX_DECIMAL_BIT_LENGTH
        || denominator.bit_length() > MAX_DECIMAL_BIT_LENGTH
    {
        return Err(make_error(
            ErrorCode::ResultMagnitudeExceeded,
            "Decimal result magnitude exceeds the maximum supported precision.",
            Some(details! {
                "maxBitLength" => js::usize_to_f64(MAX_DECIMAL_BIT_LENGTH),
                "suggestedRemediation" => "Reduce the magnitude or precision of the expression; chained exponentiation of large values is not supported in exact decimal mode.",
            }),
        ));
    }
    Ok(())
}

// --- The arithmetic work budget ---------------------------------------------------

/// `MAX_ARITHMETIC_WORK`: the units one public calculation may spend.
pub const MAX_ARITHMETIC_WORK: i64 = 1 << 19;
/// A value either of whose parts has more bits than this (|x| >= 2^256,
/// `UNIT_COST_BELOW`) costs more than one unit.
const UNIT_COST_BITS: usize = 256;
/// `WORK_UNIT_BITS_SQUARED`.
const WORK_UNIT_BITS_SQUARED: u64 = 1 << 16;

thread_local! {
    /// `activeBudget`: the units left in the calculation running on this
    /// thread, `None` outside any. Thread-local, so that calls on two threads
    /// (the test harness runs tests in parallel) never share one; the
    /// WebAssembly module has one thread.
    static ACTIVE_BUDGET: Cell<Option<i64>> = const { Cell::new(None) };
}

/// Clears the budget when the outermost scope ends, by return or unwinding
/// (the reference's `finally`).
struct BudgetScope;

impl Drop for BudgetScope {
    fn drop(&mut self) {
        ACTIVE_BUDGET.set(None);
    }
}

/// `withArithmeticBudget(run)`: runs one public calculation on a fresh work
/// budget. A calculation started inside another shares the outer budget, so
/// the bound holds for the whole call. Outside any scope nothing is charged.
pub fn with_arithmetic_budget<T>(run: impl FnOnce() -> T) -> T {
    if ACTIVE_BUDGET.get().is_some() {
        return run();
    }
    ACTIVE_BUDGET.set(Some(MAX_ARITHMETIC_WORK));
    let _scope = BudgetScope;
    run()
}

/// The units spent so far in the active budget (`MAX_ARITHMETIC_WORK -
/// remaining`; more than the maximum once it has been exceeded), `None`
/// outside any budget. Not in the reference: its count was read the same
/// way, from a copy of `decimal.ts` that exports it, to test this one.
#[must_use]
pub fn arithmetic_work_spent() -> Option<i64> {
    ACTIVE_BUDGET
        .get()
        .map(|remaining| MAX_ARITHMETIC_WORK.saturating_sub(remaining))
}

/// `chargeArithmeticWork`: one unit, plus `floor(bits² / 2^16)` when either
/// part has 257 bits or more, `bits` being the sum of the two bit lengths,
/// taken before the value is reduced. A no-op outside a budget.
fn charge_arithmetic_work(numerator: &BigInt, denominator: &BigInt) -> Result<(), EngineError> {
    let Some(remaining) = ACTIVE_BUDGET.get() else {
        return Ok(());
    };
    let numerator_bits = numerator.bit_length();
    let denominator_bits = denominator.bit_length();
    let mut cost: u64 = 1;
    if numerator_bits > UNIT_COST_BITS || denominator_bits > UNIT_COST_BITS {
        // bits stays far below 2^26 for any value the engine builds, so
        // bits² is exact in the reference's doubles, and its floor division
        // is this integer division.
        let bits =
            u64::try_from(numerator_bits.saturating_add(denominator_bits)).unwrap_or(u64::MAX);
        cost = cost.saturating_add(bits.saturating_mul(bits) / WORK_UNIT_BITS_SQUARED);
    }
    let remaining = remaining.saturating_sub(i64::try_from(cost).unwrap_or(i64::MAX));
    ACTIVE_BUDGET.set(Some(remaining));
    if remaining < 0 {
        return Err(make_error(
            ErrorCode::ArithmeticWorkExceeded,
            "The calculation needs more exact arithmetic than one evaluation is allowed.",
            Some(details! {
                "maxArithmeticWork" => js::i64_to_f64(MAX_ARITHMETIC_WORK),
                "suggestedRemediation" => "Reduce the number of terms, the number of digits of the inputs, or the depth of divisions and powers; split the model into intermediate results.",
            }),
        ));
    }
    Ok(())
}

// --- Integer helpers ----------------------------------------------------------------

/// `pow10(exponent)` for an exponent the caller has bounded.
fn pow10(exponent: usize) -> BigInt {
    BigInt::from_u64(10).pow(exponent)
}

/// The error `pow10` throws for an exponent that is not a non-negative safe
/// integer. Reached only by `toCanonicalString(NaN)`.
fn invalid_pow10_exponent(exponent: f64) -> EngineError {
    make_error(
        ErrorCode::InvalidNumericInput,
        "Invalid decimal exponent.",
        Some(details! { "exponent" => exponent }),
    )
}

/// `a / b` for a divisor known not to be zero (a gcd of a non-zero value, a
/// denominator, ten). The fallback is never taken.
fn quotient(dividend: &BigInt, divisor: &BigInt) -> BigInt {
    dividend
        .div_rem(divisor)
        .map_or_else(BigInt::zero, |(quotient, _)| quotient)
}

/// `[a / b, a % b]` for a divisor known not to be zero.
fn quotient_remainder(dividend: &BigInt, divisor: &BigInt) -> (BigInt, BigInt) {
    dividend
        .div_rem(divisor)
        .unwrap_or_else(|| (BigInt::zero(), dividend.clone()))
}

/// `value << shift` for a shift of either sign (a negative one shifts right),
/// as JavaScript's `<<` on a BigInt.
fn shift_left(value: &BigInt, shift: i64) -> BigInt {
    match usize::try_from(shift) {
        Ok(bits) => value.shl(bits),
        Err(_) => value.shr(usize::try_from(shift.unsigned_abs()).unwrap_or(usize::MAX)),
    }
}

/// A bit length as an `i64` (it is below 2^40).
fn bits_of(value: &BigInt) -> i64 {
    i64::try_from(value.bit_length()).unwrap_or(i64::MAX)
}

// --- Exact to double ----------------------------------------------------------------

/// `roundScaledToDouble`: the double nearest `(q + ε)·2^(-shift)`, ties to
/// even, where `q` has at least 55 bits and ε in [0, 1) is zero unless
/// `inexact`. Assembled from sign, exponent and fraction: no floating-point
/// operation takes part. ±Infinity above the double range, ±0 below half the
/// smallest subnormal.
fn round_scaled_to_double(q: &BigInt, inexact: bool, shift: i64, negative: bool) -> f64 {
    let q_bits = bits_of(q);
    // Exponent of the leading bit; below -1022 the double is subnormal and
    // keeps fewer bits.
    let leading_exponent = q_bits.saturating_sub(1).saturating_sub(shift);
    let mut drop = q_bits.saturating_sub(53);
    if leading_exponent < -1022 {
        drop = drop.saturating_add((-1022i64).saturating_sub(leading_exponent));
    }
    let mut mantissa = shift_left(q, drop.saturating_neg());
    let remainder = q.sub(&shift_left(&mantissa, drop));
    let half = shift_left(&BigInt::one(), drop.saturating_sub(1));
    let round_up = match remainder.compare(&half) {
        Ordering::Greater => true,
        Ordering::Equal => inexact || mantissa.is_odd(),
        Ordering::Less => false,
    };
    if round_up {
        mantissa = mantissa.add(&BigInt::one());
    }
    let mut exponent = drop.saturating_sub(shift);
    // At most 2^53 here: q's bits beyond the 53 kept were dropped.
    let mut mantissa = mantissa.to_u64().unwrap_or(0);
    if mantissa == 1u64 << 53 {
        mantissa = 1u64 << 52;
        exponent = exponent.saturating_add(1);
    }
    let mut biased_exponent: u64 = 0;
    if mantissa >= 1u64 << 52 {
        let biased = exponent.saturating_add(1075);
        if biased >= 2047 {
            return if negative {
                f64::NEG_INFINITY
            } else {
                f64::INFINITY
            };
        }
        // A normal double's leading bit is at 2^-1022 or above, so the
        // biased exponent is at least 1.
        biased_exponent = u64::try_from(biased).unwrap_or(0);
        mantissa = mantissa.saturating_sub(1u64 << 52);
    }
    let sign_bit = if negative { 1u64 << 63 } else { 0 };
    f64::from_bits(sign_bit | (biased_exponent << 52) | mantissa)
}

/// `ratioToDouble`: the double nearest `numerator / denominator`, ties to
/// even; non-finite outside the double range.
fn ratio_to_double(numerator: &BigInt, denominator: &BigInt) -> f64 {
    if numerator.is_zero() {
        return 0.0;
    }
    let negative = numerator.is_negative() != denominator.is_negative();
    let n = numerator.abs();
    let d = denominator.abs();
    // n/d is within a factor of two of 2^(bits(n) - bits(d)): this shift
    // gives the quotient 55 or 56 bits.
    let shift = 55i64.saturating_sub(bits_of(&n).saturating_sub(bits_of(&d)));
    let (scaled_numerator, scaled_denominator) = if shift >= 0 {
        (shift_left(&n, shift), d)
    } else {
        (n, shift_left(&d, shift.saturating_neg()))
    };
    let (q, remainder) = quotient_remainder(&scaled_numerator, &scaled_denominator);
    round_scaled_to_double(&q, !remainder.is_zero(), shift, negative)
}

/// `sqrtRatioToDouble`: the double nearest √(numerator/denominator) of a
/// positive rational, ties to even. `integerSquareRoot` (Newton from above)
/// is the floor of the square root, which is unique: the big-integer
/// library's square root gives the same integer.
fn sqrt_ratio_to_double(numerator: &BigInt, denominator: &BigInt) -> f64 {
    // `>> 1` on a small integer: floor division by two, as in JavaScript.
    let half_exponent = bits_of(numerator).saturating_sub(bits_of(denominator)) >> 1;
    let shift = 56i64.saturating_sub(half_exponent);
    let (scaled_numerator, scaled_denominator) = if shift >= 0 {
        (
            shift_left(numerator, shift.saturating_mul(2)),
            denominator.clone(),
        )
    } else {
        (
            numerator.clone(),
            shift_left(denominator, shift.saturating_mul(-2)),
        )
    };
    let (radicand, remainder) = quotient_remainder(&scaled_numerator, &scaled_denominator);
    let root = radicand.sqrt_floor().unwrap_or_else(BigInt::zero);
    let inexact = root.mul(&root) != radicand || !remainder.is_zero();
    round_scaled_to_double(&root, inexact, shift, false)
}

// --- Exact to text ----------------------------------------------------------------

/// `text.replace(/^0+(?=\d)/u, "")`: the leading zeros that a digit follows.
fn strip_leading_zeros_before_digit(text: &str) -> &str {
    let zeros = text
        .len()
        .saturating_sub(text.trim_start_matches('0').len());
    let rest = text.get(zeros..).unwrap_or_default();
    if rest.starts_with(|character: char| character.is_ascii_digit()) {
        rest
    } else {
        // The regex backtracks: every zero but the last, which the digit
        // lookahead needs, is removed when the last zero is the only digit
        // after them; with no zero, nothing is.
        text.get(zeros.saturating_sub(1)..).unwrap_or(text)
    }
}

/// The plain branch of `canonicalizeNumberString` (a text without `e`).
fn canonicalize_plain_number_string(text: &str) -> String {
    let (sign, body) = if let Some(rest) = text.strip_prefix('-') {
        ("-", rest)
    } else if let Some(rest) = text.strip_prefix('+') {
        ("", rest)
    } else {
        ("", text)
    };
    let body = if body.contains('.') {
        // `let [integerPart = "", fractionalPart = ""] = body.split(".")`.
        let mut pieces = body.split('.');
        let integer_raw = pieces.next().unwrap_or("");
        let fractional_raw = pieces.next().unwrap_or("");
        let integer_part = if integer_raw.is_empty() {
            "0"
        } else {
            strip_leading_zeros_before_digit(integer_raw)
        };
        let fractional_part = fractional_raw.trim_end_matches('0');
        if fractional_part.is_empty() {
            integer_part.to_owned()
        } else {
            format!("{integer_part}.{fractional_part}")
        }
    } else {
        strip_leading_zeros_before_digit(body).to_owned()
    };
    if body == "0" || body.is_empty() {
        return "0".to_owned();
    }
    format!("{sign}{body}")
}

/// `canonicalizeNumberString`. The engine only passes texts without an
/// exponent; the exponent branch is ported for completeness (its recursion
/// is one level deep: the coefficient has no `e` left).
fn canonicalize_number_string(text: &str) -> String {
    if text.contains(['e', 'E']) {
        let lower = text.to_lowercase();
        let mut pieces = lower.split('e');
        let coefficient_raw = pieces.next().unwrap_or("0");
        let exponent_raw = pieces.next().unwrap_or("0");
        let exponent = parse_number(exponent_raw);
        if !exponent.is_finite() {
            return lower;
        }
        let coefficient = canonicalize_plain_number_string(coefficient_raw);
        return format!("{coefficient}e{}", number_to_string(exponent));
    }
    canonicalize_plain_number_string(text)
}

/// `CANONICAL_EXACT_SCALE_LIMIT`.
const CANONICAL_EXACT_SCALE_LIMIT: usize = 120;

/// `finiteDecimalString`: the exact decimal expansion of a rational whose
/// denominator is `2^a·5^b` with `max(a, b) <= max_scale` (`None`: no
/// limit); `None` otherwise. The twos are counted as trailing zero bits,
/// which is the count of the reference's loop of halvings.
fn finite_decimal_string(
    numerator: &BigInt,
    denominator: &BigInt,
    max_scale: Option<usize>,
) -> Option<String> {
    let twos = denominator.trailing_zeros().unwrap_or(0);
    let mut work = denominator.shr(twos);
    let five = BigInt::from_u64(5);
    let mut fives = 0usize;
    while !work.is_zero() {
        let (next, remainder) = quotient_remainder(&work, &five);
        if !remainder.is_zero() {
            break;
        }
        work = next;
        fives = fives.saturating_add(1);
    }
    if !work.is_one() {
        return None;
    }
    let scale = twos.max(fives);
    if max_scale.is_some_and(|limit| scale > limit) {
        return None;
    }
    let sign = if numerator.is_negative() { "-" } else { "" };
    let multiplier = BigInt::from_u64(2)
        .pow(scale.saturating_sub(twos))
        .mul(&five.pow(scale.saturating_sub(fives)));
    let mut scaled = numerator.abs().mul(&multiplier).to_decimal_string();
    if scale == 0 {
        return Some(format!("{sign}{scaled}"));
    }
    if scaled.len() <= scale {
        scaled = format!(
            "{}{scaled}",
            "0".repeat(scale.saturating_sub(scaled.len()).saturating_add(1))
        );
    }
    let split_at = scaled.len().saturating_sub(scale);
    let integer_part = scaled.get(..split_at).unwrap_or_default();
    let fractional_part = scaled
        .get(split_at..)
        .unwrap_or_default()
        .trim_end_matches('0');
    Some(if fractional_part.is_empty() {
        format!("{sign}{integer_part}")
    } else {
        format!("{sign}{integer_part}.{fractional_part}")
    })
}

/// `rationalToPrecisionString` for a non-zero rational and `precision` the
/// clamped precision: an integer in 1..=21, or NaN (`Math.trunc` of a
/// precision that is not a number), for which the reference's `pow10(NaN)`
/// throws.
fn rational_to_precision_string(
    numerator: &BigInt,
    denominator: &BigInt,
    precision: f64,
) -> Result<String, EngineError> {
    // With a NaN precision, `scale = precision - 1 - exponent` is NaN,
    // `scale >= 0` false, and `denominator * pow10(-scale)` throws: nothing
    // before it is observable.
    let Some(precision) = js::f64_to_usize_exact(precision) else {
        return Err(invalid_pow10_exponent(f64::NAN));
    };
    let precision_i64 = i64::try_from(precision).unwrap_or(i64::MAX);
    let negative = numerator.is_negative();
    let n = numerator.abs();
    let numerator_digits = i64::try_from(n.to_decimal_string().len()).unwrap_or(i64::MAX);
    let denominator_digits =
        i64::try_from(denominator.to_decimal_string().len()).unwrap_or(i64::MAX);
    let mut exponent = numerator_digits.saturating_sub(denominator_digits);
    let power = |k: i64| pow10(usize::try_from(k.unsigned_abs()).unwrap_or(usize::MAX));
    let below_candidate_power = if exponent >= 0 {
        n.compare(&denominator.mul(&power(exponent))) == Ordering::Less
    } else {
        n.mul(&power(exponent)).compare(denominator) == Ordering::Less
    };
    if below_candidate_power {
        exponent = exponent.saturating_sub(1);
    }

    let scale = precision_i64.saturating_sub(1).saturating_sub(exponent);
    let (scaled_numerator, scaled_denominator) = if scale >= 0 {
        (n.mul(&power(scale)), denominator.clone())
    } else {
        (n, denominator.mul(&power(scale)))
    };
    let (mut rounded, remainder) = quotient_remainder(&scaled_numerator, &scaled_denominator);
    if remainder.shl(1).compare(&scaled_denominator) != Ordering::Less {
        rounded = rounded.add(&BigInt::one());
    }

    if rounded.compare(&pow10(precision)) != Ordering::Less {
        rounded = quotient(&rounded, &BigInt::from_u64(10));
        exponent = exponent.saturating_add(1);
    }

    let mut digits = rounded.to_decimal_string();
    if digits.len() < precision {
        digits = format!(
            "{}{digits}",
            "0".repeat(precision.saturating_sub(digits.len()))
        );
    }
    let digits = digits.trim_end_matches('0');
    let sign = if negative { "-" } else { "" };

    if exponent >= -6 && exponent < precision_i64 {
        let decimal_position = exponent.saturating_add(1);
        let digit_count = i64::try_from(digits.len()).unwrap_or(i64::MAX);
        if decimal_position <= 0 {
            let zeros = usize::try_from(decimal_position.unsigned_abs()).unwrap_or(0);
            return Ok(format!("{sign}0.{}{digits}", "0".repeat(zeros)));
        }
        if decimal_position >= digit_count {
            let zeros = usize::try_from(decimal_position.saturating_sub(digit_count)).unwrap_or(0);
            return Ok(format!("{sign}{digits}{}", "0".repeat(zeros)));
        }
        let split = usize::try_from(decimal_position).unwrap_or(0);
        return Ok(format!(
            "{sign}{}.{}",
            digits.get(..split).unwrap_or_default(),
            digits.get(split..).unwrap_or_default()
        ));
    }

    let coefficient = if digits.len() == 1 {
        digits.to_owned()
    } else {
        format!(
            "{}.{}",
            digits.get(..1).unwrap_or_default(),
            digits.get(1..).unwrap_or_default()
        )
    };
    Ok(format!("{sign}{coefficient}e{exponent}"))
}

/// `Math.max(1, Math.min(21, Math.trunc(precision)))`: an integer in
/// 1..=21, or NaN.
#[must_use]
pub fn clamp_precision(precision: f64) -> f64 {
    js::math_max(1.0, js::math_min(21.0, js::math_trunc(precision)))
}

// --- DeterministicDecimal ------------------------------------------------------------

/// `DeterministicDecimal`: a reduced fraction, denominator positive, both
/// parts below 2^16384.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DeterministicDecimal {
    numerator: BigInt,
    denominator: BigInt,
}

impl DeterministicDecimal {
    /// `DeterministicDecimal.of(numerator, denominator)`, the reference's
    /// constructor: a zero denominator is refused, the budget charged on the
    /// parts as given, the sign moved to the numerator, the fraction reduced
    /// and its magnitude checked.
    pub fn of(numerator: BigInt, denominator: BigInt) -> Result<DeterministicDecimal, EngineError> {
        if denominator.is_zero() {
            return Err(make_error(
                ErrorCode::DivisionByZero,
                "Decimal denominator cannot be zero.",
                None,
            ));
        }
        charge_arithmetic_work(&numerator, &denominator)?;
        let (n, d) = if denominator.is_negative() {
            (numerator.negated(), denominator.negated())
        } else {
            (numerator, denominator)
        };
        // d is not zero, so the gcd is at least one.
        let divisor = n.gcd(&d);
        let (n, d) = if divisor.is_one() {
            (n, d)
        } else {
            (quotient(&n, &divisor), quotient(&d, &divisor))
        };
        assert_within_magnitude(&n, &d)?;
        Ok(DeterministicDecimal {
            numerator: n,
            denominator: d,
        })
    }

    /// `DeterministicDecimal.of(numerator)`: an integer.
    pub fn of_integer(numerator: BigInt) -> Result<DeterministicDecimal, EngineError> {
        DeterministicDecimal::of(numerator, BigInt::one())
    }

    /// `DeterministicDecimal.zero()`: one construction.
    pub fn zero() -> Result<DeterministicDecimal, EngineError> {
        DeterministicDecimal::of_integer(BigInt::zero())
    }

    /// `DeterministicDecimal.one()`: one construction.
    pub fn one() -> Result<DeterministicDecimal, EngineError> {
        DeterministicDecimal::of_integer(BigInt::one())
    }

    /// The numerator (its sign is the value's).
    #[must_use]
    pub fn numerator(&self) -> &BigInt {
        &self.numerator
    }

    /// The denominator, positive.
    #[must_use]
    pub fn denominator(&self) -> &BigInt {
        &self.denominator
    }

    /// `DeterministicDecimal.from(value, label, options)`: a number by its
    /// plain text (after the finite check), anything else as `parse` takes it
    /// (a string, or a value `validateNumericString` refuses). The
    /// reference's default label is `"value"`.
    pub fn from(
        value: &JsValue,
        label: &str,
        options: &DecimalParseOptions,
    ) -> Result<DeterministicDecimal, EngineError> {
        if let JsValue::Number(number) = value {
            assert_finite_result(*number, label)?;
            return DeterministicDecimal::parse_str(&number_input_text(*number), label, options);
        }
        DeterministicDecimal::parse(value, label, options)
    }

    /// `DeterministicDecimal.fromNumberFunction(value, label, options)`: a
    /// computed double by its shortest text (`value.toString()`). The
    /// reference's default label is `"calculated value"`.
    pub fn from_number_function(
        value: f64,
        label: &str,
        options: &DecimalParseOptions,
    ) -> Result<DeterministicDecimal, EngineError> {
        assert_finite_result(value, label)?;
        DeterministicDecimal::parse_str(&number_to_string(value), label, options)
    }

    /// `DeterministicDecimal.parse(raw, label, options)` of a string.
    pub fn parse_str(
        raw: &str,
        label: &str,
        options: &DecimalParseOptions,
    ) -> Result<DeterministicDecimal, EngineError> {
        DeterministicDecimal::parse(&JsValue::from(raw), label, options)
    }

    /// `DeterministicDecimal.parse(raw, label, options)` of any value (the
    /// reference's argument is not checked before `validateNumericString`).
    /// The reference's default label is `"value"`.
    pub fn parse(
        raw: &JsValue,
        label: &str,
        options: &DecimalParseOptions,
    ) -> Result<DeterministicDecimal, EngineError> {
        let validated = validate_numeric_string(raw, &options.validation_limits(label))?;
        // The validated parts are those the reference splits `validated.raw`
        // into: the integer part ("0" when empty), the fraction digits, and
        // `Number(exponentRaw)`, a safe integer of at most eight characters.
        let exponent = js::f64_to_i64_exact(validated.exponent).unwrap_or(0);
        let joined = format!("{}{}", validated.integer_part, validated.fraction_part);
        let digits = joined.trim_start_matches('0');
        let unsigned_numerator =
            BigInt::parse_decimal(if digits.is_empty() { "0" } else { digits })
                .unwrap_or_else(BigInt::zero);
        let numerator = if validated.sign == "-" {
            unsigned_numerator.negated()
        } else {
            unsigned_numerator
        };
        let fractional_scale = i64::try_from(validated.fraction_part.len()).unwrap_or(i64::MAX);
        let scale = fractional_scale.saturating_sub(exponent);
        let power = pow10(usize::try_from(scale.unsigned_abs()).unwrap_or(usize::MAX));
        if scale >= 0 {
            return DeterministicDecimal::of(numerator, power);
        }
        DeterministicDecimal::of(numerator.mul(&power), BigInt::one())
    }

    /// `isZero()`.
    #[must_use]
    pub fn is_zero(&self) -> bool {
        self.numerator.is_zero()
    }

    /// `isInteger()`.
    #[must_use]
    pub fn is_integer(&self) -> bool {
        self.denominator.is_one()
    }

    /// `abs()`: one construction, even of a positive value.
    pub fn abs(&self) -> Result<DeterministicDecimal, EngineError> {
        DeterministicDecimal::of(self.numerator.abs(), self.denominator.clone())
    }

    /// `neg()`: one construction.
    pub fn neg(&self) -> Result<DeterministicDecimal, EngineError> {
        DeterministicDecimal::of(self.numerator.negated(), self.denominator.clone())
    }

    /// `add(other)`.
    pub fn add(&self, other: &DeterministicDecimal) -> Result<DeterministicDecimal, EngineError> {
        DeterministicDecimal::of(
            self.numerator
                .mul(&other.denominator)
                .add(&other.numerator.mul(&self.denominator)),
            self.denominator.mul(&other.denominator),
        )
    }

    /// `sub(other)`.
    pub fn sub(&self, other: &DeterministicDecimal) -> Result<DeterministicDecimal, EngineError> {
        DeterministicDecimal::of(
            self.numerator
                .mul(&other.denominator)
                .sub(&other.numerator.mul(&self.denominator)),
            self.denominator.mul(&other.denominator),
        )
    }

    /// `mul(other)`.
    pub fn mul(&self, other: &DeterministicDecimal) -> Result<DeterministicDecimal, EngineError> {
        DeterministicDecimal::of(
            self.numerator.mul(&other.numerator),
            self.denominator.mul(&other.denominator),
        )
    }

    /// `div(other)`.
    pub fn div(&self, other: &DeterministicDecimal) -> Result<DeterministicDecimal, EngineError> {
        if other.is_zero() {
            return Err(make_error(
                ErrorCode::DivisionByZero,
                "Division by zero is not allowed.",
                None,
            ));
        }
        DeterministicDecimal::of(
            self.numerator.mul(&other.denominator),
            self.denominator.mul(&other.numerator),
        )
    }

    /// `powInteger(exponent)`. The size check runs before any power is
    /// taken: `baseBits * Number(|exponent|) > 16384` in the reference's
    /// doubles is the same test on integers (the base has at least one bit,
    /// so an exponent above 16384 always fails it).
    pub fn pow_integer(&self, exponent: &BigInt) -> Result<DeterministicDecimal, EngineError> {
        if exponent.is_zero() {
            return DeterministicDecimal::one();
        }
        let positive_exponent = exponent.abs();
        let base_bits = u64::try_from(
            self.numerator
                .bit_length()
                .max(self.denominator.bit_length()),
        )
        .unwrap_or(u64::MAX);
        let limit = u64::try_from(MAX_DECIMAL_BIT_LENGTH).unwrap_or(u64::MAX);
        let fits = positive_exponent
            .to_u64()
            .filter(|&count| count <= limit && base_bits.saturating_mul(count) <= limit);
        let Some(count) = fits.and_then(|count| usize::try_from(count).ok()) else {
            return Err(make_error(
                ErrorCode::ResultMagnitudeExceeded,
                "Decimal power result magnitude exceeds the maximum supported precision.",
                Some(details! {
                    "maxBitLength" => js::usize_to_f64(MAX_DECIMAL_BIT_LENGTH),
                    "suggestedRemediation" => "Reduce the base magnitude or exponent; chained exponentiation of large values is not supported in exact decimal mode.",
                }),
            ));
        };
        let n = self.numerator.pow(count);
        let d = self.denominator.pow(count);
        if exponent.is_negative() {
            DeterministicDecimal::of(d, n)
        } else {
            DeterministicDecimal::of(n, d)
        }
    }

    /// `compare(other)`: `Less` is -1, `Equal` 0, `Greater` 1.
    #[must_use]
    pub fn compare(&self, other: &DeterministicDecimal) -> Ordering {
        let lhs = self.numerator.mul(&other.denominator);
        let rhs = other.numerator.mul(&self.denominator);
        lhs.compare(&rhs)
    }

    /// `floor()`: one construction.
    pub fn floor(&self) -> Result<DeterministicDecimal, EngineError> {
        let (mut q, remainder) = quotient_remainder(&self.numerator, &self.denominator);
        if self.numerator.is_negative() && !remainder.is_zero() {
            q = q.sub(&BigInt::one());
        }
        DeterministicDecimal::of_integer(q)
    }

    /// `ceil()`: one construction.
    pub fn ceil(&self) -> Result<DeterministicDecimal, EngineError> {
        let (mut q, remainder) = quotient_remainder(&self.numerator, &self.denominator);
        if self.numerator.is_positive() && !remainder.is_zero() {
            q = q.add(&BigInt::one());
        }
        DeterministicDecimal::of_integer(q)
    }

    /// `round()`: exact round-half-up, `this.add(of(1n, 2n)).floor()`, three
    /// constructions in that order.
    pub fn round(&self) -> Result<DeterministicDecimal, EngineError> {
        let half = DeterministicDecimal::of(BigInt::one(), BigInt::from_u64(2))?;
        self.add(&half)?.floor()
    }

    /// `toNumber()`: the nearest double, ties to even; an error outside the
    /// double range.
    pub fn to_number(&self) -> Result<f64, EngineError> {
        assert_finite_result(
            ratio_to_double(&self.numerator, &self.denominator),
            "decimal value",
        )
    }

    /// `sqrtToNumber()`: the double nearest the square root, taken on the
    /// exact value.
    pub fn sqrt_to_number(&self) -> Result<f64, EngineError> {
        if self.numerator.is_negative() {
            return Err(make_error(
                ErrorCode::InvalidNumericInput,
                "Square root of a negative decimal value is not defined.",
                Some(details! {
                    "numerator" => self.numerator.to_decimal_string(),
                    "denominator" => self.denominator.to_decimal_string(),
                }),
            ));
        }
        if self.numerator.is_zero() {
            return Ok(0.0);
        }
        assert_finite_result(
            sqrt_ratio_to_double(&self.numerator, &self.denominator),
            "decimal square root",
        )
    }

    /// `toExactString()`: every digit of a terminating value; an error for
    /// one that does not terminate.
    pub fn to_exact_string(&self) -> Result<String, EngineError> {
        if self.numerator.is_zero() {
            return Ok("0".to_owned());
        }
        match finite_decimal_string(&self.numerator, &self.denominator, None) {
            Some(exact) => Ok(canonicalize_number_string(&exact)),
            None => Err(make_error(
                ErrorCode::UnsafeNumericRange,
                "Value has no terminating decimal expansion and cannot be recorded exactly.",
                Some(details! {
                    "numerator" => self.numerator.to_decimal_string(),
                    "denominator" => self.denominator.to_decimal_string(),
                }),
            )),
        }
    }

    /// `toCanonicalString(precision)` (the reference's default precision is
    /// 16): the exact text when the value terminates within 120 fractional
    /// places, else the value rounded half-up to `precision` significant
    /// digits. A precision that is not a number gives the reference's error.
    pub fn to_canonical_string(&self, precision: f64) -> Result<String, EngineError> {
        self.to_canonical_string_by(|| Ok(precision))
    }

    /// `toCanonicalString` with the precision read only when the value needs
    /// rounding, which is when the reference reads it: a caller converting a
    /// JavaScript value to the precision (which may fail) does it then.
    pub fn to_canonical_string_by<E: From<EngineError>>(
        &self,
        precision: impl FnOnce() -> Result<f64, E>,
    ) -> Result<String, E> {
        if self.numerator.is_zero() {
            return Ok("0".to_owned());
        }
        if let Some(exact) = finite_decimal_string(
            &self.numerator,
            &self.denominator,
            Some(CANONICAL_EXACT_SCALE_LIMIT),
        ) {
            return Ok(canonicalize_number_string(&exact));
        }
        let clamped = clamp_precision(precision()?);
        Ok(rational_to_precision_string(
            &self.numerator,
            &self.denominator,
            clamped,
        )?)
    }
}

#[cfg(test)]
mod tests;
