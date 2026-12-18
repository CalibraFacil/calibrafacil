//! Number text to an exact value (SPEC.md, sections 2.1 and 3).
//!
//! Two grammars, both read digit by digit into integers, with no float
//! anywhere:
//!
//! - a JSON number token (RFC 8259): `-? (0 | [1-9][0-9]*) (. [0-9]+)? ([eE] [+-]? [0-9]+)?`;
//! - decimal text, the string form of a number in a request: the same
//!   grammar with leading zeros allowed in the integer part (`"007"`,
//!   `"-0.50"`). No `+` sign, no bare `.5` or `5.`, no spaces, no `Infinity`
//!   or `NaN`: anything else is refused, never reinterpreted.
//!
//! The value is `±coefficient · 10^(exponent − fraction digits)`, exact.
//! `-0` and `-0.0` are zero: there is no negative zero.
//!
//! The limits of SPEC 3 are parameters: the length of the text in bytes, the
//! digits of the coefficient (integer and fraction digits after any leading
//! zeros: `0.00120` has 3, `1000` has 4), and the magnitude of the exponent
//! as written. They are checked in that order, the length before anything is
//! read. A value they let through may still exceed the size cap of exact
//! values (`ERR_RESULT_RANGE`).

use crate::numeric::bigint::BigInt;

use super::error::{NumberLimit, RealError};
use super::exact::{Exact, MAX_EXACT_BITS};
use super::int;
use super::work::Work;

/// The limits a number text is read under.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct NumberLimits {
    /// The most bytes the text may have.
    pub max_length: usize,
    /// The most coefficient digits, leading zeros not counted.
    pub max_digits: usize,
    /// The largest magnitude of the written exponent.
    pub max_exponent: u64,
}

impl NumberLimits {
    /// A proposal for the protocol's defaults: room for any constant a
    /// laboratory writes (`6.02214076e23`, `1.380649E-23`) and for 128-digit
    /// literals, far inside the size cap.
    pub const DEFAULT: NumberLimits = NumberLimits {
        max_length: 512,
        max_digits: 128,
        max_exponent: 1000,
    };
}

impl Default for NumberLimits {
    fn default() -> NumberLimits {
        NumberLimits::DEFAULT
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Grammar {
    Json,
    DecimalText,
}

/// The parts of a number text, as byte ranges of it.
struct Parts<'a> {
    negative: bool,
    integer: &'a str,
    fraction: &'a str,
    exponent_negative: bool,
    exponent: &'a str,
}

fn syntax(at: usize) -> RealError {
    RealError::NumberSyntax { at }
}

/// The number of leading ASCII digits of `text`.
fn digit_run(text: &str) -> usize {
    text.bytes().take_while(u8::is_ascii_digit).count()
}

/// Splits `text` by the grammar; the error is the offset of the first byte
/// that does not fit.
fn split(text: &str, grammar: Grammar) -> Result<Parts<'_>, RealError> {
    let mut at = 0_usize;
    let mut rest = text;
    let negative = rest.starts_with('-');
    if negative {
        rest = rest.get(1..).ok_or_else(|| syntax(at))?;
        at = at.saturating_add(1);
    }
    let run = digit_run(rest);
    if run == 0 {
        return Err(syntax(at));
    }
    let (integer, after) = rest.split_at_checked(run).ok_or_else(|| syntax(at))?;
    if grammar == Grammar::Json && run > 1 && integer.starts_with('0') {
        return Err(syntax(at.saturating_add(1)));
    }
    at = at.saturating_add(run);
    rest = after;
    let mut fraction = "";
    if let Some(after_point) = rest.strip_prefix('.') {
        at = at.saturating_add(1);
        let run = digit_run(after_point);
        if run == 0 {
            return Err(syntax(at));
        }
        let (digits, after) = after_point
            .split_at_checked(run)
            .ok_or_else(|| syntax(at))?;
        fraction = digits;
        at = at.saturating_add(run);
        rest = after;
    }
    let mut exponent = "";
    let mut exponent_negative = false;
    if let Some(after_e) = rest.strip_prefix(['e', 'E']) {
        at = at.saturating_add(1);
        let mut digits_part = after_e;
        if let Some(unsigned) = after_e.strip_prefix('-') {
            exponent_negative = true;
            digits_part = unsigned;
            at = at.saturating_add(1);
        } else if let Some(unsigned) = after_e.strip_prefix('+') {
            digits_part = unsigned;
            at = at.saturating_add(1);
        }
        let run = digit_run(digits_part);
        if run == 0 {
            return Err(syntax(at));
        }
        let (digits, after) = digits_part
            .split_at_checked(run)
            .ok_or_else(|| syntax(at))?;
        exponent = digits;
        at = at.saturating_add(run);
        rest = after;
    }
    if !rest.is_empty() {
        return Err(syntax(at));
    }
    Ok(Parts {
        negative,
        integer,
        fraction,
        exponent_negative,
        exponent,
    })
}

/// The written exponent, refused above `max` before it can overflow.
fn read_exponent(digits: &str, max: u64) -> Result<u64, RealError> {
    let refused = RealError::NumberLimit {
        limit: NumberLimit::Exponent,
        max,
    };
    let mut value: u64 = 0;
    for byte in digits.trim_start_matches('0').bytes() {
        let digit = u64::from(byte.wrapping_sub(b'0'));
        value = value
            .checked_mul(10)
            .and_then(|v| v.checked_add(digit))
            .ok_or(refused.clone())?;
        if value > max {
            return Err(refused);
        }
    }
    Ok(value)
}

fn parse(
    text: &str,
    limits: &NumberLimits,
    grammar: Grammar,
    work: &mut Work,
) -> Result<Exact, RealError> {
    if text.len() > limits.max_length {
        return Err(RealError::NumberLimit {
            limit: NumberLimit::Length,
            max: u64::try_from(limits.max_length).unwrap_or(u64::MAX),
        });
    }
    let parts = split(text, grammar)?;
    let mut coefficient =
        String::with_capacity(parts.integer.len().saturating_add(parts.fraction.len()));
    coefficient.push_str(parts.integer);
    coefficient.push_str(parts.fraction);
    let significant = coefficient.trim_start_matches('0');
    if significant.len() > limits.max_digits {
        return Err(RealError::NumberLimit {
            limit: NumberLimit::Digits,
            max: u64::try_from(limits.max_digits).unwrap_or(u64::MAX),
        });
    }
    let exponent = read_exponent(parts.exponent, limits.max_exponent)?;
    if significant.is_empty() {
        return Ok(Exact::zero());
    }
    let written =
        i64::try_from(exponent).map_err(|_| RealError::internal("an exponent beyond i64"))?;
    let written = if parts.exponent_negative {
        written.saturating_neg()
    } else {
        written
    };
    let scale = written.saturating_sub(int::i64_of(parts.fraction.len()));
    // The value is at least 10^(digits - 1 + scale); from 10^4933 on, above
    // 2^16384, the numerator cannot fit, and no power is computed for it.
    let leading = int::i64_of(significant.len().saturating_sub(1)).saturating_add(scale);
    if leading >= 4933 {
        return Err(RealError::ValueSize {
            max_bits: MAX_EXACT_BITS,
        });
    }
    let magnitude = int::parse_digits(significant, work)?;
    let signed = if parts.negative {
        magnitude.negated()
    } else {
        magnitude
    };
    let power = int::pow10_cached(
        usize::try_from(scale.unsigned_abs())
            .map_err(|_| RealError::internal("a scale beyond usize"))?,
        work,
    )?;
    if scale >= 0 {
        Exact::integer(int::mul(&signed, &power, work)?)
    } else {
        Exact::ratio(signed, power, work)
    }
}

/// A JSON number token (RFC 8259) as the exact decimal it writes.
pub fn parse_json_number(
    text: &str,
    limits: &NumberLimits,
    work: &mut Work,
) -> Result<Exact, RealError> {
    parse(text, limits, Grammar::Json, work)
}

/// Decimal text (`"0.1"`, `"-12.50"`, `"1.5e-7"`, `"007"`) as the exact
/// decimal it writes.
pub fn parse_decimal(
    text: &str,
    limits: &NumberLimits,
    work: &mut Work,
) -> Result<Exact, RealError> {
    parse(text, limits, Grammar::DecimalText, work)
}

/// An integer of decimal digits with an optional minus sign, for tests and
/// tables (`"-123"`).
pub fn parse_integer(text: &str) -> Option<BigInt> {
    BigInt::parse_decimal(text)
}
