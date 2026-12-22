//! An exact decimal as the request wrote it (SPEC.md, section 2.1).
//!
//! A number of a request is never converted to a float. It is read as the
//! digits that were written and kept as `±digits × 10^exponent` with the
//! digits stripped of leading and trailing zeros, so that `"0.50"`, `0.5` and
//! `"5e-1"` are the same value with the same representation. Whether the value
//! came as a JSON number or as a string of decimal text is kept beside it.
//!
//! The text accepted is the number grammar of RFC 8259, section 6, for a JSON
//! number and for a string alike: an optional minus sign, digits without a
//! leading zero, an optional fraction, an optional exponent. A plus sign, a
//! leading zero, a bare point, `NaN`, `Infinity` and a decimal comma are not
//! numbers here.

use std::cmp::Ordering;

use super::limits::{MAX_DECIMAL_EXPONENT, MAX_NUMBER_TOKEN_BYTES, MIN_LAST_DIGIT_EXPONENT};
use crate::bigint::BigInt;

/// How a number was written in the request.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Spelling {
    /// A JSON number.
    Number,
    /// A JSON string holding decimal text.
    Text,
}

/// Why a text is not an acceptable decimal.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DecimalFault {
    /// The text is not the number grammar.
    Syntax,
    /// The text is longer than [`MAX_NUMBER_TOKEN_BYTES`].
    TooLong,
    /// The decimal exponent of the leading digit is above
    /// [`MAX_DECIMAL_EXPONENT`]: the value is too large to be held exactly.
    Exponent,
    /// The decimal exponent of the last non-zero digit is below
    /// [`MIN_LAST_DIGIT_EXPONENT`]: the value's denominator is too large to be
    /// held exactly.
    LastDigitExponent,
}

/// The parts of a number token, as slices of the text it was scanned from.
#[derive(Clone, Copy, Debug)]
pub(super) struct NumberParts<'t> {
    pub negative: bool,
    pub integer: &'t [u8],
    pub fraction: &'t [u8],
    pub exponent_negative: bool,
    pub exponent: &'t [u8],
}

fn digits_from(text: &[u8], start: usize) -> usize {
    text.get(start..)
        .unwrap_or_default()
        .iter()
        .take_while(|byte| byte.is_ascii_digit())
        .count()
}

/// Scans the number grammar at the start of `text`: the parts and the number
/// of bytes consumed. The scan stops where the grammar does, so a token followed
/// by anything is not an error here.
pub(super) fn scan_number(text: &[u8]) -> Option<(NumberParts<'_>, usize)> {
    let mut at = 0usize;
    let negative = text.first() == Some(&b'-');
    if negative {
        at = 1;
    }
    let integer_start = at;
    match text.get(at) {
        Some(b'0') => at = at.checked_add(1)?,
        Some(b'1'..=b'9') => at = at.checked_add(digits_from(text, at))?,
        _ => return None,
    }
    let integer = text.get(integer_start..at)?;
    let mut fraction: &[u8] = &[];
    if text.get(at) == Some(&b'.') {
        let start = at.checked_add(1)?;
        let count = digits_from(text, start);
        if count == 0 {
            return None;
        }
        at = start.checked_add(count)?;
        fraction = text.get(start..at)?;
    }
    let mut exponent: &[u8] = &[];
    let mut exponent_negative = false;
    if matches!(text.get(at), Some(b'e' | b'E')) {
        let mut start = at.checked_add(1)?;
        match text.get(start) {
            Some(b'+') => start = start.checked_add(1)?,
            Some(b'-') => {
                exponent_negative = true;
                start = start.checked_add(1)?;
            }
            _ => {}
        }
        let count = digits_from(text, start);
        if count == 0 {
            return None;
        }
        at = start.checked_add(count)?;
        exponent = text.get(start..at)?;
    }
    Some((
        NumberParts {
            negative,
            integer,
            fraction,
            exponent_negative,
            exponent,
        },
        at,
    ))
}

/// The most digits kept inside the value, without an allocation. A number a
/// laboratory writes has at most 17.
const INLINE_DIGITS: usize = 22;

#[derive(Clone, Debug, PartialEq, Eq)]
enum Digits {
    Inline {
        length: u8,
        bytes: [u8; INLINE_DIGITS],
    },
    Heap(Box<str>),
}

impl Digits {
    fn from_ascii(mut source: impl Iterator<Item = u8>, count: usize) -> Digits {
        if count <= INLINE_DIGITS {
            let mut bytes = [0u8; INLINE_DIGITS];
            for slot in &mut bytes {
                match source.next() {
                    Some(byte) => *slot = byte,
                    None => break,
                }
            }
            Digits::Inline {
                length: u8::try_from(count).unwrap_or(0),
                bytes,
            }
        } else {
            let mut text = String::with_capacity(count);
            for byte in source.take(count) {
                text.push(char::from(byte));
            }
            Digits::Heap(text.into_boxed_str())
        }
    }

    fn as_str(&self) -> &str {
        match self {
            Digits::Inline { length, bytes } => bytes
                .get(..usize::from(*length))
                .and_then(|used| std::str::from_utf8(used).ok())
                .unwrap_or_default(),
            Digits::Heap(text) => text,
        }
    }
}

/// An exact decimal value, as the request wrote it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Decimal {
    negative: bool,
    spelling: Spelling,
    exponent: i32,
    digits: Digits,
}

impl Decimal {
    /// Zero, which has no sign.
    #[must_use]
    pub fn zero(spelling: Spelling) -> Decimal {
        Decimal {
            negative: false,
            spelling,
            exponent: 0,
            digits: Digits::Inline {
                length: 0,
                bytes: [0u8; INLINE_DIGITS],
            },
        }
    }

    pub(super) fn from_parts(
        parts: &NumberParts<'_>,
        spelling: Spelling,
    ) -> Result<Decimal, DecimalFault> {
        let integer = parts.integer;
        let fraction = parts.fraction;
        let total = integer.len().saturating_add(fraction.len());
        let all = || integer.iter().chain(fraction.iter());
        let Some(first) = all().position(|byte| *byte != b'0') else {
            return Ok(Decimal::zero(spelling));
        };
        let trailing = all().rev().position(|byte| *byte != b'0').unwrap_or(0);
        let kept = total.saturating_sub(first).saturating_sub(trailing);
        let digits = Digits::from_ascii(all().skip(first).take(kept).copied(), kept);
        let mut magnitude: i64 = 0;
        for byte in parts.exponent {
            let digit = i64::from(byte.wrapping_sub(b'0'));
            magnitude = magnitude
                .saturating_mul(10)
                .saturating_add(digit)
                .min(1_000_000_000);
        }
        let written = if parts.exponent_negative {
            magnitude.saturating_neg()
        } else {
            magnitude
        };
        let fraction_len = i64::try_from(fraction.len()).map_err(|_| DecimalFault::Exponent)?;
        let trailing = i64::try_from(trailing).map_err(|_| DecimalFault::Exponent)?;
        let kept = i64::try_from(kept).map_err(|_| DecimalFault::Exponent)?;
        let exponent = written
            .saturating_sub(fraction_len)
            .saturating_add(trailing);
        let leading = exponent.saturating_add(kept).saturating_sub(1);
        if leading > MAX_DECIMAL_EXPONENT {
            return Err(DecimalFault::Exponent);
        }
        // `exponent` is the exponent of the last non-zero digit (the trailing
        // zeros are stripped): the denominator of the exact value is at most
        // 10^-exponent.
        if exponent < MIN_LAST_DIGIT_EXPONENT {
            return Err(DecimalFault::LastDigitExponent);
        }
        Ok(Decimal {
            negative: parts.negative,
            spelling,
            exponent: i32::try_from(exponent).map_err(|_| DecimalFault::Exponent)?,
            digits,
        })
    }

    /// Reads decimal text: the whole of `text` is one number.
    pub fn from_text(text: &str) -> Result<Decimal, DecimalFault> {
        Decimal::from_text_spelled(text, Spelling::Text)
    }

    pub(super) fn from_text_spelled(
        text: &str,
        spelling: Spelling,
    ) -> Result<Decimal, DecimalFault> {
        if text.len() > MAX_NUMBER_TOKEN_BYTES {
            return Err(DecimalFault::TooLong);
        }
        match scan_number(text.as_bytes()) {
            Some((parts, used)) if used == text.len() => Decimal::from_parts(&parts, spelling),
            _ => Err(DecimalFault::Syntax),
        }
    }

    /// Whether the value is zero.
    #[must_use]
    pub fn is_zero(&self) -> bool {
        self.digits().is_empty()
    }

    /// Whether the value is below zero.
    #[must_use]
    pub fn is_negative(&self) -> bool {
        self.negative
    }

    /// Whether the value is above zero.
    #[must_use]
    pub fn is_positive(&self) -> bool {
        !self.negative && !self.is_zero()
    }

    /// The significant digits, without leading or trailing zeros; empty for zero.
    #[must_use]
    pub fn digits(&self) -> &str {
        self.digits.as_str()
    }

    /// The exponent `e` of the value `±digits × 10^e`; 0 for zero.
    #[must_use]
    pub fn exponent(&self) -> i32 {
        self.exponent
    }

    /// How the request wrote the number.
    #[must_use]
    pub fn spelling(&self) -> Spelling {
        self.spelling
    }

    /// The exponent of the leading digit: the value is `d.ddd × 10^e`; 0 for zero.
    #[must_use]
    pub fn leading_exponent(&self) -> i64 {
        if self.is_zero() {
            return 0;
        }
        let length = i64::try_from(self.digits().len()).unwrap_or(i64::MAX);
        i64::from(self.exponent)
            .saturating_add(length)
            .saturating_sub(1)
    }

    fn sign(&self) -> i8 {
        if self.is_zero() {
            0
        } else if self.negative {
            -1
        } else {
            1
        }
    }

    /// The order of the two values (not of their spellings).
    #[must_use]
    pub fn cmp_value(&self, other: &Decimal) -> Ordering {
        let by_sign = self.sign().cmp(&other.sign());
        if by_sign != Ordering::Equal || self.sign() == 0 {
            return by_sign;
        }
        let magnitude = self
            .leading_exponent()
            .cmp(&other.leading_exponent())
            .then_with(|| self.digits().cmp(other.digits()));
        if self.negative {
            magnitude.reverse()
        } else {
            magnitude
        }
    }

    /// Whether the two are the same number, however they were written.
    #[must_use]
    pub fn same_value(&self, other: &Decimal) -> bool {
        self.cmp_value(other) == Ordering::Equal
    }

    /// Whether the value is strictly between 0 and 1.
    #[must_use]
    pub fn is_open_probability(&self) -> bool {
        self.is_positive() && self.leading_exponent() < 0
    }

    /// Whether the absolute value is at most 1.
    #[must_use]
    pub fn abs_at_most_one(&self) -> bool {
        self.is_zero()
            || self.leading_exponent() < 0
            || (self.leading_exponent() == 0 && self.digits() == "1")
    }

    /// The value as a whole number, when it is one and fits a `u64`.
    #[must_use]
    pub fn to_u64(&self) -> Option<u64> {
        if self.negative {
            return None;
        }
        if self.is_zero() {
            return Some(0);
        }
        if self.exponent < 0 {
            return None;
        }
        let mut value: u64 = 0;
        for byte in self.digits().bytes() {
            value = value
                .checked_mul(10)?
                .checked_add(u64::from(byte.wrapping_sub(b'0')))?;
        }
        for _ in 0..self.exponent {
            value = value.checked_mul(10)?;
        }
        Some(value)
    }

    /// `(upper − lower) / 2`, exactly: the half-width that two limits give
    /// (SPEC.md, sections 4.1 and 9). The digits are aligned at the smaller
    /// exponent, added or subtracted digit by digit, and halved as `5x / 10`,
    /// so nothing is rounded however far apart the exponents are; the result
    /// has at most two digits more than the span of the two exponents and
    /// their digits.
    #[must_use]
    pub fn half_difference(upper: &Decimal, lower: &Decimal) -> Decimal {
        let difference = signed_sum(upper, lower, true);
        let negative = difference.negative;
        let exponent = difference.exponent.saturating_sub(1);
        let mut digits = difference.digits;
        let mut carry = 0u8;
        for digit in digits.iter_mut().rev() {
            let product = digit.saturating_mul(5).saturating_add(carry);
            *digit = product % 10;
            carry = product / 10;
        }
        if carry > 0 {
            digits.insert(0, carry);
        }
        Decimal::from_digit_values(negative, &digits, exponent, upper.spelling)
    }

    /// The square root of the value when it is a rational number, which for a
    /// decimal is again a decimal; `None` for a negative value or one whose
    /// root is irrational.
    ///
    /// A decimal `c × 10^e` has a rational root exactly when it is `m² ×
    /// 10^(2f)` for an integer `m`: with `e` even, when `c` is a perfect square
    /// (`m = √c`, `f = e/2`); with `e` odd, when `10·c` is (`f = (e − 1)/2`).
    /// The root of a rational `p/q` in lowest terms is rational only when `p`
    /// and `q` are squares, and `q = 2^a·5^b` makes `√q` a power of 2 and 5
    /// again, so no other decimal has a rational root. Cost: one integer
    /// square root of at most 513 digits (a number token has at most 512).
    #[must_use]
    pub fn exact_root(&self) -> Option<Decimal> {
        if self.negative {
            return None;
        }
        if self.is_zero() {
            return Some(Decimal::zero(self.spelling));
        }
        let exponent = i64::from(self.exponent);
        let (text, half) = if exponent.rem_euclid(2) == 0 {
            (self.digits().to_owned(), exponent / 2)
        } else {
            (
                format!("{}0", self.digits()),
                (exponent.checked_sub(1)?) / 2,
            )
        };
        let square = BigInt::parse_decimal(&text)?;
        let root = square.sqrt_floor()?;
        if root.mul(&root).compare(&square) != Ordering::Equal {
            return None;
        }
        let values: Vec<u8> = root
            .to_decimal_string()
            .bytes()
            .map(|byte| byte.saturating_sub(b'0'))
            .collect();
        Some(Decimal::from_digit_values(
            false,
            &values,
            half,
            self.spelling,
        ))
    }

    /// `±digits × 10^exponent` from digit values (0 to 9, most significant
    /// first), stripped of leading and trailing zeros.
    fn from_digit_values(
        negative: bool,
        values: &[u8],
        exponent: i64,
        spelling: Spelling,
    ) -> Decimal {
        let Some(first) = values.iter().position(|digit| *digit != 0) else {
            return Decimal::zero(spelling);
        };
        let trailing = values
            .iter()
            .rev()
            .position(|digit| *digit != 0)
            .unwrap_or(0);
        let kept = values.len().saturating_sub(first).saturating_sub(trailing);
        let digits = Digits::from_ascii(
            values
                .iter()
                .skip(first)
                .take(kept)
                .map(|digit| digit.saturating_add(b'0')),
            kept,
        );
        let trailing = i64::try_from(trailing).unwrap_or(i64::MAX);
        let exponent = exponent.saturating_add(trailing);
        Decimal {
            negative,
            spelling,
            exponent: i32::try_from(exponent).unwrap_or(if exponent < 0 {
                i32::MIN
            } else {
                i32::MAX
            }),
            digits,
        }
    }

    /// The canonical text of the value, by SPEC.md section 2.3 without the
    /// rounding: an integer of at most 34 digits in full, else the General
    /// Decimal Arithmetic to-scientific-string of `c × 10^e` with `c` not
    /// divisible by ten; zero is `0`. `"0.50"`, `0.5` and `"5e-1"` are `0.5`;
    /// one hundred is `100`, `1e40` is `1E+40`. Equal values have equal text.
    #[must_use]
    pub fn to_canonical_text(&self) -> String {
        scientific_string(self.negative, self.digits(), i64::from(self.exponent))
    }
}

/// The text of `±digits × 10^exponent` by SPEC.md, section 2.3, without
/// rounding: `digits` has no leading zero and no trailing zero. An integer of
/// at most 34 digits is written in full; anything else is the General Decimal
/// Arithmetic to-scientific-string.
#[must_use]
pub fn scientific_string(negative: bool, digits: &str, exponent: i64) -> String {
    if digits.is_empty() {
        return "0".to_owned();
    }
    let length = i64::try_from(digits.len()).unwrap_or(i64::MAX);
    let leading = exponent.saturating_add(length).saturating_sub(1);
    let mut out = String::with_capacity(digits.len().saturating_add(8));
    if negative {
        out.push('-');
    }
    if exponent > 0 && length.saturating_add(exponent) <= 34 {
        out.push_str(digits);
        for _ in 0..exponent {
            out.push('0');
        }
    } else if exponent <= 0 && leading >= -6 {
        if exponent == 0 {
            out.push_str(digits);
        } else {
            let point = length.saturating_add(exponent);
            if point > 0 {
                let split = usize::try_from(point).unwrap_or(0);
                out.push_str(digits.get(..split).unwrap_or_default());
                out.push('.');
                out.push_str(digits.get(split..).unwrap_or_default());
            } else {
                out.push_str("0.");
                for _ in 0..point.unsigned_abs() {
                    out.push('0');
                }
                out.push_str(digits);
            }
        }
    } else {
        out.push_str(digits.get(..1).unwrap_or_default());
        if digits.len() > 1 {
            out.push('.');
            out.push_str(digits.get(1..).unwrap_or_default());
        }
        out.push('E');
        out.push(if leading >= 0 { '+' } else { '-' });
        out.push_str(&leading.unsigned_abs().to_string());
    }
    out
}

/// A signed sum in digit values (0 to 9, most significant first), before it
/// is stripped of zeros.
struct DigitSum {
    negative: bool,
    digits: Vec<u8>,
    exponent: i64,
}

/// The digit values of `value` scaled to `exponent` (at most its own): its
/// digits followed by as many zeros as the exponents differ by.
fn aligned(value: &Decimal, exponent: i64, width: usize) -> Vec<u8> {
    let mut digits: Vec<u8> = Vec::with_capacity(width);
    let shift = i64::from(value.exponent).saturating_sub(exponent);
    let leading = width
        .saturating_sub(value.digits().len())
        .saturating_sub(usize::try_from(shift).unwrap_or(0));
    digits.resize(leading, 0);
    digits.extend(value.digits().bytes().map(|byte| byte.wrapping_sub(b'0')));
    digits.resize(width, 0);
    digits
}

/// `left + right`, or `left − right` when `subtract` is set, exactly.
fn signed_sum(left: &Decimal, right: &Decimal, subtract: bool) -> DigitSum {
    let right_negative = right.negative != subtract && !right.is_zero();
    let left_negative = left.negative && !left.is_zero();
    let exponent = if left.is_zero() {
        i64::from(right.exponent)
    } else if right.is_zero() {
        i64::from(left.exponent)
    } else {
        i64::from(left.exponent.min(right.exponent))
    };
    let span = |value: &Decimal| {
        if value.is_zero() {
            0
        } else {
            let shift = i64::from(value.exponent).saturating_sub(exponent);
            value
                .digits()
                .len()
                .saturating_add(usize::try_from(shift).unwrap_or(0))
        }
    };
    let width = span(left).max(span(right)).saturating_add(1);
    let a = aligned(left, exponent, width);
    let b = aligned(right, exponent, width);
    if left_negative == right_negative {
        let mut digits = vec![0u8; width];
        let mut carry = 0u8;
        for ((slot, x), y) in digits.iter_mut().zip(&a).zip(&b).rev() {
            let sum = x.saturating_add(*y).saturating_add(carry);
            *slot = sum % 10;
            carry = sum / 10;
        }
        return DigitSum {
            negative: left_negative,
            digits,
            exponent,
        };
    }
    let (larger, smaller, negative) = if a >= b {
        (&a, &b, left_negative)
    } else {
        (&b, &a, right_negative)
    };
    let mut digits = vec![0u8; width];
    let mut borrow = 0u8;
    for ((slot, x), y) in digits.iter_mut().zip(larger).zip(smaller).rev() {
        let take = y.saturating_add(borrow);
        if *x >= take {
            *slot = x.saturating_sub(take);
            borrow = 0;
        } else {
            *slot = x.saturating_add(10).saturating_sub(take);
            borrow = 1;
        }
    }
    DigitSum {
        negative,
        digits,
        exponent,
    }
}
