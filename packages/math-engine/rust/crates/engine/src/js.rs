//! JavaScript semantics, written down (README rules 3 and 4).
//!
//! The reference runs on a JavaScript engine; whatever it relies on implicitly
//! (`Math.max` with NaN, `Math.round` on a tie, the length of a string, the
//! default sort) is made explicit here, as named functions with tests whose
//! expected values come from Node. This is the only module where `as` converts
//! between floats and integers.

#![allow(
    clippy::as_conversions,
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    clippy::cast_precision_loss,
    clippy::cast_possible_wrap,
    reason = "rule 3: the float/integer conversions of the engine live in this module, each with its range checked"
)]

use std::cmp::Ordering;

use crate::errors::Unmodelled;
use crate::numeric::number_text::{number_to_string, parse_number};
use crate::value::JsValue;

/// `Number.MIN_VALUE`: the smallest subnormal, 5e-324 (not `f64::MIN_POSITIVE`).
pub const MIN_VALUE: f64 = 5e-324;
/// `Number.EPSILON`: 2^-52.
pub const EPSILON: f64 = 2.220_446_049_250_313e-16;
/// `Number.MAX_SAFE_INTEGER`: 2^53 - 1.
pub const MAX_SAFE_INTEGER: f64 = 9_007_199_254_740_991.0;
/// `Number.MAX_VALUE`.
pub const MAX_VALUE: f64 = f64::MAX;

const TWO_32: f64 = 4_294_967_296.0;
const TWO_31: f64 = 2_147_483_648.0;
const TWO_63: f64 = 9_223_372_036_854_775_808.0;
const TWO_64: f64 = 18_446_744_073_709_551_616.0;

/// `Math.max(a, b)`: NaN when either is NaN; +0 is larger than -0.
#[must_use]
pub fn math_max(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        return f64::NAN;
    }
    if a == 0.0 && b == 0.0 {
        return if a.is_sign_negative() && b.is_sign_negative() {
            -0.0
        } else {
            0.0
        };
    }
    if a > b { a } else { b }
}

/// `Math.min(a, b)`: NaN when either is NaN; -0 is smaller than +0.
#[must_use]
pub fn math_min(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        return f64::NAN;
    }
    if a == 0.0 && b == 0.0 {
        return if a.is_sign_negative() || b.is_sign_negative() {
            -0.0
        } else {
            0.0
        };
    }
    if a < b { a } else { b }
}

/// `Math.max(...values)`: -Infinity for none.
#[must_use]
pub fn math_max_of(values: &[f64]) -> f64 {
    values.iter().fold(f64::NEG_INFINITY, |largest, &value| {
        math_max(largest, value)
    })
}

/// `Math.min(...values)`: Infinity for none.
#[must_use]
pub fn math_min_of(values: &[f64]) -> f64 {
    values
        .iter()
        .fold(f64::INFINITY, |smallest, &value| math_min(smallest, value))
}

/// `Math.round`: the nearest integer, a tie going up (toward +Infinity); -0
/// for arguments in [-0.5, -0]. Not `floor(x + 0.5)`, which is wrong for
/// 0.49999999999999994 and for odd integers above 2^52.
#[must_use]
pub fn math_round(x: f64) -> f64 {
    if !x.is_finite() || x == 0.0 {
        return x;
    }
    if (0.0..0.5).contains(&x) {
        return 0.0;
    }
    if (-0.5..0.0).contains(&x) {
        return -0.0;
    }
    let floor = x.floor();
    // x - floor(x) is exact: it is the fraction bits of x.
    if x - floor >= 0.5 { floor + 1.0 } else { floor }
}

/// `Math.trunc`.
#[must_use]
pub fn math_trunc(x: f64) -> f64 {
    x.trunc()
}

/// `Math.sign`.
#[must_use]
pub fn math_sign(x: f64) -> f64 {
    if x.is_nan() || x == 0.0 {
        x
    } else if x > 0.0 {
        1.0
    } else {
        -1.0
    }
}

/// The `%` operator on numbers: the remainder truncated toward zero, with the
/// sign of the dividend. `fmod` is exact (the result is always representable),
/// so every correct implementation agrees to the bit, and Rust's `%` on a
/// double is one on every target.
#[must_use]
pub fn remainder(dividend: f64, divisor: f64) -> f64 {
    dividend % divisor
}

/// `Number.isFinite`.
#[must_use]
pub fn is_finite(x: f64) -> bool {
    x.is_finite()
}

/// `Number.isInteger`.
#[must_use]
pub fn is_integer(x: f64) -> bool {
    x.is_finite() && x.trunc() == x
}

/// `Number.isSafeInteger`.
#[must_use]
pub fn is_safe_integer(x: f64) -> bool {
    is_integer(x) && x.abs() <= MAX_SAFE_INTEGER
}

/// `Object.is(x, -0)`.
#[must_use]
pub fn is_negative_zero(x: f64) -> bool {
    x == 0.0 && x.is_sign_negative()
}

/// `Object.is(a, b)` on numbers: NaN is NaN, +0 is not -0.
#[must_use]
pub fn same_value(a: f64, b: f64) -> bool {
    if a.is_nan() && b.is_nan() {
        return true;
    }
    a.to_bits() == b.to_bits()
}

/// ECMAScript `ToUint32`: the integer part modulo 2^32.
#[must_use]
pub fn to_uint32(x: f64) -> u32 {
    if !x.is_finite() || x == 0.0 {
        return 0;
    }
    let mut modulo = x.trunc() % TWO_32;
    if modulo < 0.0 {
        modulo += TWO_32;
    }
    // modulo is an integer in [0, 2^32), so the cast is exact.
    modulo as u32
}

/// ECMAScript `ToInt32`: what `x | 0`, `x << n` and `DataView.setInt32` do to a number.
#[must_use]
pub fn to_int32(x: f64) -> i32 {
    let unsigned = f64::from(to_uint32(x));
    let signed = if unsigned >= TWO_31 {
        unsigned - TWO_32
    } else {
        unsigned
    };
    signed as i32
}

/// A number that is an integer in `0..2^64`, as a `u64`; `None` otherwise.
#[must_use]
pub fn f64_to_u64_exact(x: f64) -> Option<u64> {
    if is_integer(x) && (0.0..TWO_64).contains(&x) {
        Some(x as u64)
    } else {
        None
    }
}

/// A number that is an integer in `-2^63..2^63`, as an `i64`; `None` otherwise.
#[must_use]
pub fn f64_to_i64_exact(x: f64) -> Option<i64> {
    if is_integer(x) && (-TWO_63..TWO_63).contains(&x) {
        Some(x as i64)
    } else {
        None
    }
}

/// A number that is an integer in the range of `usize`, as a `usize`.
#[must_use]
pub fn f64_to_usize_exact(x: f64) -> Option<usize> {
    f64_to_u64_exact(x).and_then(|value| usize::try_from(value).ok())
}

/// A number that is an integer in the range of `u32`, as a `u32`.
#[must_use]
pub fn f64_to_u32_exact(x: f64) -> Option<u32> {
    f64_to_u64_exact(x).and_then(|value| u32::try_from(value).ok())
}

/// A number that is an integer in the range of `i32`, as an `i32`.
#[must_use]
pub fn f64_to_i32_exact(x: f64) -> Option<i32> {
    f64_to_i64_exact(x).and_then(|value| i32::try_from(value).ok())
}

/// Rust's `x as i32`, which is what a C cast to `int` is where the C source
/// the engine ports leaves the range open: the integer part of `x`, saturating
/// at `i32::MIN` and `i32::MAX`, and 0 for NaN. Not `ToInt32`, which wraps.
#[must_use]
pub fn f64_to_i32_saturating(x: f64) -> i32 {
    x as i32
}

/// A count as a number. Exact below 2^53, which every length and index in the
/// engine is; above, rounded to nearest-even like `Number(bigint)`.
#[must_use]
pub fn usize_to_f64(n: usize) -> f64 {
    n as f64
}

/// A `u64` as a number, rounded to nearest-even like `Number(bigint)`.
#[must_use]
pub fn u64_to_f64(n: u64) -> f64 {
    n as f64
}

/// An `i64` as a number, rounded to nearest-even like `Number(bigint)`.
#[must_use]
pub fn i64_to_f64(n: i64) -> f64 {
    n as f64
}

/// 2^exponent as a number, built from its bit pattern: exact, a subnormal
/// below 2^-1022, 0 below 2^-1074 and Infinity above 2^1023.
#[must_use]
pub fn pow2(exponent: i32) -> f64 {
    if exponent > 1023 {
        f64::INFINITY
    } else if exponent >= -1022 {
        // The biased exponent is in [1, 2046].
        f64::from_bits(u64::try_from(exponent.saturating_add(1023)).unwrap_or(0) << 52)
    } else if exponent >= -1074 {
        // The single fraction bit 2^(exponent + 1074) of a subnormal.
        f64::from_bits(1u64 << u32::try_from(exponent.saturating_add(1074)).unwrap_or(0))
    } else {
        0.0
    }
}

// --- Strings (rule 4) -------------------------------------------------------

/// `string.length`: UTF-16 code units.
#[must_use]
pub fn utf16_len(text: &str) -> usize {
    text.encode_utf16().count()
}

/// `string.slice(start, end)` for `0 <= start`, `0 <= end`, in UTF-16 code
/// units, both clamped to the length. A surrogate pair the cut falls inside
/// would leave a lone surrogate, which a Rust string cannot hold: that half
/// becomes U+FFFD (DIVERGENCES.md).
#[must_use]
pub fn utf16_slice(text: &str, start: usize, end: usize) -> String {
    let mut out = String::new();
    let mut position = 0usize;
    for character in text.chars() {
        let width = character.len_utf16();
        let next = position.saturating_add(width);
        if position >= end {
            break;
        }
        if position >= start && next <= end {
            out.push(character);
        } else if next > start {
            // Only one of the two halves of a pair is inside [start, end).
            out.push('\u{FFFD}');
        }
        position = next;
    }
    out
}

/// `string.slice(start)` in UTF-16 code units.
#[must_use]
pub fn utf16_slice_from(text: &str, start: usize) -> String {
    utf16_slice(text, start, usize::MAX)
}

/// `string.indexOf(search)` in UTF-16 code units; `None` for -1.
#[must_use]
pub fn utf16_index_of(text: &str, search: &str) -> Option<usize> {
    text.find(search)
        .and_then(|byte_index| text.get(..byte_index))
        .map(utf16_len)
}

/// The relational comparison of two strings: by UTF-16 code units, which is
/// not Rust's order (by scalar value) for characters above U+FFFF.
#[must_use]
pub fn utf16_cmp(a: &str, b: &str) -> Ordering {
    a.encode_utf16().cmp(b.encode_utf16())
}

/// `array.sort()` on strings: the default comparator orders by UTF-16 code
/// units, and the sort is stable.
pub fn sort_strings<S: AsRef<str>>(values: &mut [S]) {
    values.sort_by(|a, b| utf16_cmp(a.as_ref(), b.as_ref()));
}

/// WhiteSpace or LineTerminator of ECMA-262, what `String.prototype.trim`
/// and `Number(text)` strip.
#[must_use]
pub fn is_js_whitespace(character: char) -> bool {
    matches!(
        character,
        '\u{0009}'
            | '\u{000A}'
            | '\u{000B}'
            | '\u{000C}'
            | '\u{000D}'
            | '\u{0020}'
            | '\u{00A0}'
            | '\u{1680}'
            | '\u{2000}'
            ..='\u{200A}'
                | '\u{2028}'
                | '\u{2029}'
                | '\u{202F}'
                | '\u{205F}'
                | '\u{3000}'
                | '\u{FEFF}'
    )
}

/// `string.trim()`.
#[must_use]
pub fn trim(text: &str) -> &str {
    text.trim_matches(is_js_whitespace)
}

/// Whether `key` is an array index (a canonical integer below 2^32 - 1). A
/// JavaScript object lists those keys first, in ascending order.
#[must_use]
pub fn is_array_index(key: &str) -> bool {
    if key == "0" {
        return true;
    }
    let mut chars = key.chars();
    match chars.next() {
        Some('1'..='9') => {}
        _ => return false,
    }
    if !chars.all(|character| character.is_ascii_digit()) {
        return false;
    }
    key.parse::<u64>().is_ok_and(|value| value < 4_294_967_295)
}

/// `OrdinaryOwnPropertyKeys` on string keys: array indices first, ascending,
/// then the other keys in insertion order. What `Object.keys` returns for an
/// object built from these entries in this order.
#[must_use]
pub fn ordinary_key_order<V>(entries: Vec<(String, V)>) -> Vec<(String, V)> {
    if !entries.iter().any(|(key, _)| is_array_index(key)) {
        return entries;
    }
    type Entries<V> = Vec<(String, V)>;
    let (mut indices, others): (Entries<V>, Entries<V>) = entries
        .into_iter()
        .partition(|(key, _)| is_array_index(key));
    indices.sort_by_key(|(key, _)| key.parse::<u64>().unwrap_or(u64::MAX));
    indices.extend(others);
    indices
}

// --- Conversions of values ---------------------------------------------------

/// `typeof value`. A hole reads as `undefined`; an accessor has no type of its
/// own (reading it runs the getter) and answers `"accessor"`, which no
/// JavaScript value does, so a caller sees it never matches.
#[must_use]
pub fn type_of(value: &JsValue) -> &'static str {
    match value {
        JsValue::Undefined | JsValue::Hole => "undefined",
        JsValue::Null | JsValue::Array(_) | JsValue::Object(_) | JsValue::Exotic { .. } => "object",
        JsValue::Bool(_) => "boolean",
        JsValue::Number(_) => "number",
        JsValue::String(_) => "string",
        JsValue::BigInt(_) => "bigint",
        JsValue::Symbol(_) => "symbol",
        JsValue::Function => "function",
        JsValue::Accessor => "accessor",
    }
}

/// `String(value)` and the template-literal `${value}`, for the values whose
/// conversion runs no caller code: primitives, arrays of them (joined with
/// commas, `null` and `undefined` as empty), and a plain object without an own
/// `toString` (`"[object Object]"`). A symbol throws a `TypeError` in a
/// template literal; a function prints its source; an exotic object its own
/// `toString`: those are unmodelled.
pub fn to_string(value: &JsValue) -> Result<String, Unmodelled> {
    to_string_for(value, false)
}

/// `String(value)` exactly, where a symbol is allowed: `String(Symbol("s"))`
/// is `"Symbol(s)"`, `String(Symbol())` and `String(Symbol(""))` are
/// `"Symbol()"` (`SymbolDescriptiveString`).
pub fn string_call(value: &JsValue) -> Result<String, Unmodelled> {
    to_string_for(value, true)
}

fn to_string_for(value: &JsValue, symbols_allowed: bool) -> Result<String, Unmodelled> {
    match value {
        JsValue::Undefined | JsValue::Hole => Ok("undefined".to_owned()),
        JsValue::Null => Ok("null".to_owned()),
        JsValue::Bool(flag) => Ok(if *flag { "true" } else { "false" }.to_owned()),
        JsValue::Number(number) => Ok(number_to_string(*number)),
        JsValue::String(text) => Ok(text.clone()),
        JsValue::BigInt(text) => Ok(text.clone()),
        JsValue::Symbol(description) if symbols_allowed => Ok(format!(
            "Symbol({})",
            description.as_deref().unwrap_or_default()
        )),
        JsValue::Symbol(_) => Err(Unmodelled::new(
            "a symbol converted to a string throws a TypeError",
        )),
        JsValue::Function => Err(Unmodelled::new(
            "a function converted to a string prints its source",
        )),
        JsValue::Array(elements) => {
            let mut out = String::new();
            for (index, element) in elements.iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                match element {
                    JsValue::Undefined | JsValue::Null | JsValue::Hole => {}
                    JsValue::Accessor => {
                        return Err(Unmodelled::new("an accessor element runs its getter"));
                    }
                    JsValue::Symbol(_) => {
                        return Err(Unmodelled::new(
                            "a symbol element converted to a string throws a TypeError",
                        ));
                    }
                    other => out.push_str(&to_string_for(other, false)?),
                }
            }
            Ok(out)
        }
        // `toString` is looked up, not iterated: an own non-enumerable
        // accessor of that name is found (and would run).
        JsValue::Object(record) => {
            if record.has_own("toString") {
                Err(Unmodelled::new("an object with its own toString runs it"))
            } else {
                Ok("[object Object]".to_owned())
            }
        }
        JsValue::Exotic { tag, .. } => Err(Unmodelled::new(format!(
            "an object of tag {tag} converted to a string runs its toString, which may be the caller's"
        ))),
        JsValue::Accessor => Err(Unmodelled::new("an accessor runs its getter")),
    }
}

/// `Number(value)` for primitives. A bigint is converted (`Number(10n)` is
/// 10); objects run caller code and symbols throw: unmodelled.
pub fn to_number(value: &JsValue) -> Result<f64, Unmodelled> {
    match value {
        JsValue::Undefined | JsValue::Hole => Ok(f64::NAN),
        JsValue::Null => Ok(0.0),
        JsValue::Bool(flag) => Ok(if *flag { 1.0 } else { 0.0 }),
        JsValue::Number(number) => Ok(*number),
        JsValue::String(text) => Ok(parse_number(text)),
        JsValue::BigInt(text) => Ok(parse_number(text)),
        _ => Err(Unmodelled::new(
            "Number() of an object or a symbol runs caller code or throws",
        )),
    }
}

#[cfg(test)]
#[allow(
    clippy::arithmetic_side_effects,
    clippy::float_cmp,
    reason = "test code: exact float comparison is the point, overflow cannot occur"
)]
mod tests {
    use super::*;

    fn bits(x: f64) -> u64 {
        x.to_bits()
    }

    // Each row: [x, Math.max(x, y), Math.min(x, y), Math.round(x), Math.trunc(x)]
    // for y fixed per row, printed with Object.is distinctions by:
    //   pnpm exec tsx -e 'for (const [x,y] of pairs) console.log(Math.max(x,y), ...)'
    // (scratch script /tmp/cf-rust-scratch/js-math.ts; values pasted here).
    #[test]
    fn math_max_min_follow_node() {
        assert!(math_max(f64::NAN, 1.0).is_nan());
        assert!(math_max(1.0, f64::NAN).is_nan());
        assert!(math_min(f64::NAN, 1.0).is_nan());
        assert_eq!(bits(math_max(0.0, -0.0)), bits(0.0));
        assert_eq!(bits(math_max(-0.0, 0.0)), bits(0.0));
        assert_eq!(bits(math_max(-0.0, -0.0)), bits(-0.0));
        assert_eq!(bits(math_min(0.0, -0.0)), bits(-0.0));
        assert_eq!(bits(math_min(-0.0, 0.0)), bits(-0.0));
        assert_eq!(bits(math_min(0.0, 0.0)), bits(0.0));
        assert_eq!(math_max(-1.0, -2.0), -1.0);
        assert_eq!(math_min(-1.0, -2.0), -2.0);
        assert_eq!(math_max_of(&[]), f64::NEG_INFINITY);
        assert_eq!(math_min_of(&[]), f64::INFINITY);
        assert!(math_max_of(&[1.0, f64::NAN, 3.0]).is_nan());
        assert_eq!(math_max_of(&[1.0, 5.0, 3.0]), 5.0);
        assert_eq!(math_min_of(&[1.0, -5.0, 3.0]), -5.0);
    }

    #[test]
    fn math_round_follows_node() {
        // Math.round in Node 26 for each x (bits compared, -0 included).
        let rows: &[(f64, f64)] = &[
            (0.5, 1.0),
            (-0.5, -0.0),
            (-0.4, -0.0),
            (0.4, 0.0),
            (1.5, 2.0),
            (2.5, 3.0),
            (-1.5, -1.0),
            (-2.5, -2.0),
            (-2.6, -3.0),
            (0.49999999999999994, 0.0),
            (-0.49999999999999994, -0.0),
            (4503599627370495.5, 4503599627370496.0),
            (4503599627370497.0, 4503599627370497.0),
            (-4503599627370495.5, -4503599627370495.0),
            (9007199254740993.0, 9007199254740992.0),
            (1e300, 1e300),
            (5e-324, 0.0),
            (-5e-324, -0.0),
            (-0.0, -0.0),
            (f64::INFINITY, f64::INFINITY),
            (f64::NEG_INFINITY, f64::NEG_INFINITY),
        ];
        for &(x, expected) in rows {
            assert_eq!(bits(math_round(x)), bits(expected), "Math.round({x})");
        }
        assert!(math_round(f64::NAN).is_nan());
    }

    #[test]
    fn trunc_sign_remainder_follow_node() {
        assert_eq!(bits(math_trunc(-0.5)), bits(-0.0));
        assert_eq!(bits(math_trunc(2.9)), bits(2.0));
        assert_eq!(bits(math_sign(-0.0)), bits(-0.0));
        assert_eq!(math_sign(-3.0), -1.0);
        // 5.5 % 2, -5.5 % 2, 5 % -3, -0 % 5, 1 % 0, 1 % Infinity, 0.3 % 0.1 in Node.
        assert_eq!(remainder(5.5, 2.0), 1.5);
        assert_eq!(remainder(-5.5, 2.0), -1.5);
        assert_eq!(remainder(5.0, -3.0), 2.0);
        assert_eq!(bits(remainder(-0.0, 5.0)), bits(-0.0));
        assert!(remainder(1.0, 0.0).is_nan());
        assert_eq!(remainder(1.0, f64::INFINITY), 1.0);
        assert_eq!(bits(remainder(0.3, 0.1)), bits(0.09999999999999998));
    }

    #[test]
    fn saturating_conversion_is_the_rust_cast() {
        assert_eq!(f64_to_i32_saturating(0.0), 0);
        assert_eq!(f64_to_i32_saturating(-0.0), 0);
        assert_eq!(f64_to_i32_saturating(2.9), 2);
        assert_eq!(f64_to_i32_saturating(-2.9), -2);
        assert_eq!(f64_to_i32_saturating(16777215.0), 16777215);
        assert_eq!(f64_to_i32_saturating(2147483647.0), i32::MAX);
        assert_eq!(f64_to_i32_saturating(2147483648.0), i32::MAX);
        assert_eq!(f64_to_i32_saturating(-2147483648.0), i32::MIN);
        assert_eq!(f64_to_i32_saturating(-2147483649.0), i32::MIN);
        assert_eq!(f64_to_i32_saturating(1e300), i32::MAX);
        assert_eq!(f64_to_i32_saturating(f64::NEG_INFINITY), i32::MIN);
        assert_eq!(f64_to_i32_saturating(f64::INFINITY), i32::MAX);
        assert_eq!(f64_to_i32_saturating(f64::NAN), 0);
    }

    #[test]
    fn constants_and_predicates_follow_node() {
        // Number.MIN_VALUE, Number.EPSILON, Number.MAX_SAFE_INTEGER in Node.
        assert_eq!(bits(MIN_VALUE), 1);
        assert_eq!(bits(EPSILON), 0x3cb0_0000_0000_0000);
        assert_eq!(MAX_SAFE_INTEGER, 9_007_199_254_740_991.0);
        assert!(is_safe_integer(9_007_199_254_740_991.0));
        assert!(!is_safe_integer(9_007_199_254_740_992.0));
        assert!(is_safe_integer(-0.0));
        assert!(!is_safe_integer(1.5));
        assert!(!is_safe_integer(f64::NAN));
        assert!(!is_safe_integer(f64::INFINITY));
        assert!(is_integer(1e300));
        assert!(!is_integer(f64::INFINITY));
    }

    #[test]
    fn int32_conversions_follow_node() {
        // x | 0 and x >>> 0 in Node for each x.
        let rows: &[(f64, i32, u32)] = &[
            (0.0, 0, 0),
            (-0.0, 0, 0),
            (1.9, 1, 1),
            (-1.9, -1, 4_294_967_295),
            (2_147_483_648.0, -2_147_483_648, 2_147_483_648),
            (4_294_967_296.0, 0, 0),
            (4_294_967_297.5, 1, 1),
            (-4_294_967_297.0, -1, 4_294_967_295),
            (1e20, 1_661_992_960, 1_661_992_960),
            (-1e20, -1_661_992_960, 2_632_974_336),
            (f64::NAN, 0, 0),
            (f64::INFINITY, 0, 0),
        ];
        for &(x, int32, uint32) in rows {
            assert_eq!(to_int32(x), int32, "{x} | 0");
            assert_eq!(to_uint32(x), uint32, "{x} >>> 0");
        }
    }

    #[test]
    fn exact_conversions_check_their_range() {
        assert_eq!(f64_to_usize_exact(3.0), Some(3));
        assert_eq!(f64_to_usize_exact(-0.0), Some(0));
        assert_eq!(f64_to_usize_exact(-1.0), None);
        assert_eq!(f64_to_usize_exact(1.5), None);
        assert_eq!(f64_to_usize_exact(f64::NAN), None);
        assert_eq!(f64_to_u64_exact(TWO_64), None);
        assert_eq!(f64_to_i64_exact(-TWO_63), Some(i64::MIN));
        assert_eq!(f64_to_i64_exact(TWO_63), None);
        assert_eq!(f64_to_i32_exact(2_147_483_648.0), None);
        assert_eq!(f64_to_i32_exact(-2_147_483_648.0), Some(i32::MIN));
        assert_eq!(f64_to_u32_exact(4_294_967_295.0), Some(u32::MAX));
        assert_eq!(
            bits(u64_to_f64(9_007_199_254_740_993)),
            bits(9_007_199_254_740_992.0)
        );
        assert_eq!(
            bits(i64_to_f64(-9_007_199_254_740_995)),
            bits(-9_007_199_254_740_996.0)
        );
        assert_eq!(pow2(0), 1.0);
        assert_eq!(bits(pow2(1023)), 0x7fe0_0000_0000_0000);
        assert_eq!(bits(pow2(-1023)), 0x0008_0000_0000_0000);
        assert_eq!(bits(pow2(-1074)), 1);
        assert_eq!(pow2(-1075), 0.0);
        assert_eq!(pow2(1024), f64::INFINITY);
        assert_eq!(pow2(-1022), f64::MIN_POSITIVE);
    }

    #[test]
    fn strings_count_utf16_units() {
        // "a😀b".length === 4; "a😀b".slice(0, 2) is "a\ud83d" (a lone surrogate);
        // ["b", "a", "\u{ff5e}", "😀", "A"].sort() is ["A","a","b","😀","～"] in Node.
        assert_eq!(utf16_len("a😀b"), 4);
        assert_eq!(utf16_len(""), 0);
        assert_eq!(utf16_slice("a😀b", 0, 3), "a😀");
        assert_eq!(utf16_slice("a😀b", 0, 2), "a\u{FFFD}");
        assert_eq!(utf16_slice("a😀b", 2, 4), "\u{FFFD}b");
        assert_eq!(utf16_slice("abc", 2, 1), "");
        assert_eq!(utf16_slice("abc", 1, 99), "bc");
        assert_eq!(utf16_slice_from("a😀b", 3), "b");
        assert_eq!(utf16_index_of("😀e1", "e"), Some(2));
        assert_eq!(utf16_index_of("abc", "e"), None);
        let mut values = vec!["b", "a", "\u{ff5e}", "😀", "A"];
        sort_strings(&mut values);
        assert_eq!(values, ["A", "a", "b", "😀", "\u{ff5e}"]);
        assert_eq!(utf16_cmp("\u{ff5e}", "😀"), Ordering::Greater);
    }

    #[test]
    fn trim_uses_the_ecmascript_whitespace_set() {
        // "\u180e1\u180e".trim().length === 3 and "\ufeff\u3000 1\u2029".trim() === "1" in Node.
        assert_eq!(trim("\u{FEFF}\u{3000} 1\u{2029}"), "1");
        assert_eq!(trim("\u{180E}1\u{180E}"), "\u{180E}1\u{180E}");
        assert_eq!(trim("\u{85}1"), "\u{85}1");
        assert_eq!(
            trim(" \t\n\u{0B}\u{0C}\r\u{A0}\u{1680}\u{2000}\u{200A}\u{2028}\u{202F}\u{205F}"),
            ""
        );
    }

    #[test]
    fn key_order_is_ordinary_own_property_keys() {
        // Object.keys(JSON.parse('{"b":1,"2":1,"a":1,"1":1,"01":1,"4294967295":1,"4294967294":1}'))
        // in Node: ["1","2","4294967294","b","a","01","4294967295"]
        let entries: Vec<(String, ())> = ["b", "2", "a", "1", "01", "4294967295", "4294967294"]
            .iter()
            .map(|key| ((*key).to_owned(), ()))
            .collect();
        let keys: Vec<String> = ordinary_key_order(entries)
            .into_iter()
            .map(|(key, ())| key)
            .collect();
        assert_eq!(keys, ["1", "2", "4294967294", "b", "a", "01", "4294967295"]);
    }

    #[test]
    fn string_conversion_follows_node() {
        // String(x) in Node for each x.
        assert_eq!(to_string(&JsValue::Undefined).unwrap(), "undefined");
        assert_eq!(to_string(&JsValue::Null).unwrap(), "null");
        assert_eq!(to_string(&JsValue::Number(-0.0)).unwrap(), "0");
        assert_eq!(to_string(&JsValue::Number(1e21)).unwrap(), "1e+21");
        assert_eq!(to_string(&JsValue::BigInt("123".into())).unwrap(), "123");
        let array = JsValue::Array(vec![
            JsValue::Number(1.0),
            JsValue::Null,
            JsValue::Undefined,
            JsValue::Array(vec![JsValue::from("a"), JsValue::Bool(true)]),
            JsValue::object(vec![]),
            JsValue::Hole,
        ]);
        assert_eq!(to_string(&array).unwrap(), "1,,,a,true,[object Object],");
        // String(Symbol()), String(Symbol("")), String(Symbol("s")), `${Symbol("s")}` in Node.
        assert!(to_string(&JsValue::Symbol(Some("s".into()))).is_err());
        assert_eq!(string_call(&JsValue::Symbol(None)).unwrap(), "Symbol()");
        assert_eq!(
            string_call(&JsValue::Symbol(Some(String::new()))).unwrap(),
            "Symbol()"
        );
        assert_eq!(
            string_call(&JsValue::Symbol(Some("s".into()))).unwrap(),
            "Symbol(s)"
        );
        assert!(to_string(&JsValue::object(vec![("toString".into(), JsValue::Null)])).is_err());
        let mut hidden = crate::value::Record::new();
        hidden.push_hidden_accessor("toString");
        assert!(to_string(&JsValue::Object(hidden)).is_err());
        assert_eq!(to_number(&JsValue::from(" 0x10 ")).unwrap(), 16.0);
        assert_eq!(to_number(&JsValue::Null).unwrap(), 0.0);
        assert!(to_number(&JsValue::Undefined).unwrap().is_nan());
    }
}
