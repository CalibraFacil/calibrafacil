//! Number text. A literal's canonical text is SPEC 2.3 *without* rounding
//! (PROTOCOL.md section 8), which the number layer does not write (its
//! `to_text` rounds to 34 digits first), so it is written here from the
//! literal's digits; every other number (the argument of an error) is
//! written by the number layer's `to_text`.

use crate::v1::real::{Exact, Work, to_text};

/// The text of `±digits × 10^exponent` by SPEC 2.3 without rounding.
/// `digits` has no leading and no trailing zero; empty is zero. An integer of
/// at most 34 digits is written in full; anything else is the General Decimal
/// Arithmetic to-scientific-string (plain when the exponent is not positive
/// and the leading digit is at or after `10^-6`, scientific otherwise, with
/// an explicit exponent sign).
#[must_use]
pub fn decimal_text(negative: bool, digits: &str, exponent: i64) -> String {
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

/// The text of an argument in an error: the number layer's text of SPEC 2.3
/// (`real::to_text`, RN34 then the text) under a budget of its own, so that an error found at the end of the budget still names its
/// argument. A value is below `2^16384` in both parts, so this is bounded.
#[must_use]
pub fn argument_text(x: &Exact) -> String {
    let mut work = Work::new(u64::MAX);
    to_text(x, &mut work).unwrap_or_else(|_| "?".to_owned())
}
