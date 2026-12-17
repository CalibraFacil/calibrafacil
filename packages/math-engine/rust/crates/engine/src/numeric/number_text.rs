//! A number becomes text, and text a number, here and nowhere else (rule 5).
//!
//! - [`number_to_string`] is ECMAScript `Number::toString(x)` (radix 10): the
//!   shortest digits that read back as `x`, the closest of them to `x` when
//!   several are as short, laid out positionally for 1e-7 < |x| < 1e21 and with
//!   an exponent otherwise.
//! - [`parse_number`] is `Number(text)` (`StringToNumber`), correctly rounded.
//! - [`canonical_round_trip_number`], with its helpers, is that function of
//!   `src/numeric/backend.ts`, which the audit's canonical JSON writes numbers
//!   with. `canonicalNumber` (`toPrecision`) is the `wave-numeric` area's.
//!
//! The shortest digits come from `core::fmt`'s `{:e}` (Grisu with the Dragon4
//! fallback, which returns the shortest round-tripping digits closest to the
//! value): pure Rust, the same on every target. The sweep against Node in the
//! tests holds that its digits are the ones ECMAScript requires.

use crate::errors::EngineError;
use crate::js;
use crate::numeric::validation::assert_finite_result;

// The `toPrecision` of `Number.prototype` belongs to the `wave-numeric` area
// (next wave), in `number_text/to_precision.rs`, re-exported from here as
// `pub use to_precision::to_precision;` once written. ECMAScript rounds a tie
// in `toPrecision` up (to the larger n), where `format!("{:.*e}")` rounds it
// to even: (0.125).toPrecision(2) is "0.13".
mod to_precision;
pub use to_precision::to_precision;

/// `Number.prototype.toString()` with no radix.
#[must_use]
pub fn number_to_string(x: f64) -> String {
    if x.is_nan() {
        return "NaN".to_owned();
    }
    if x == 0.0 {
        return "0".to_owned();
    }
    if x.is_infinite() {
        return if x > 0.0 { "Infinity" } else { "-Infinity" }.to_owned();
    }
    let mut out = String::new();
    if x < 0.0 {
        out.push('-');
    }
    let (digits, point) = shortest_digits(x.abs());
    lay_out(&digits, point, &mut out);
    out
}

/// The shortest decimal digits `s` of a finite positive `x`, and `n` such
/// that `x` reads as `0.s × 10^n` (ECMAScript's k digits and n).
///
/// `core::fmt` returns the shortest digits closest to `x`, but when `x` lies
/// exactly halfway between two of them it takes the upper one, where
/// ECMAScript takes the even one (`Number::toString`, step 5: "if there are
/// two such possible values of n, choose the one that is even"): 2^-25 is
/// 2.98023223876953125e-8, which Node writes 2.9802322387695312e-8 and
/// `{:e}` 2.9802322387695313e-8. [`even_on_tie`] makes that choice.
fn shortest_digits(x: f64) -> (String, i32) {
    let text = format!("{x:e}");
    let (mantissa, exponent) = text.split_once('e').unwrap_or((text.as_str(), "0"));
    let digits: String = mantissa.chars().filter(char::is_ascii_digit).collect();
    // A double's decimal exponent is within [-324, 308].
    let exponent: i32 = exponent.parse().unwrap_or(0);
    let n = exponent.saturating_add(1);
    even_on_tie(x, digits, n)
}

/// `x` as `m · 2^e` with `m` odd (x finite and positive).
fn odd_mantissa(x: f64) -> (u64, i64) {
    let bits = x.to_bits();
    let fraction = bits & ((1u64 << 52) - 1);
    let biased = i64::try_from(bits >> 52).unwrap_or(0);
    let (mantissa, exponent) = if biased == 0 {
        (fraction, -1074i64)
    } else {
        (fraction | (1u64 << 52), biased.saturating_sub(1075))
    };
    let zeros = mantissa.trailing_zeros();
    (mantissa >> zeros, exponent.saturating_add(i64::from(zeros)))
}

/// Whether `x` is exactly `odd · 10^p / 2`, the midpoint of two decimals
/// one unit apart in the place of `10^p` (`odd` being the sum of the two).
fn is_midpoint(x: f64, odd: u64, p: i64) -> bool {
    let (mantissa, exponent) = odd_mantissa(x);
    let mantissa = u128::from(mantissa);
    let odd = u128::from(odd);
    let Ok(magnitude) = u32::try_from(p.unsigned_abs()) else {
        return false;
    };
    // 5^|p| beyond u128 cannot divide, or multiply into, a 64-bit odd number.
    let Some(power_of_five) = 5u128.checked_pow(magnitude) else {
        return false;
    };
    if p >= 0 {
        // x = odd · 5^p · 2^(p-1): mantissa = odd · 5^p, exponent = p - 1.
        exponent == p.saturating_sub(1) && odd.checked_mul(power_of_five) == Some(mantissa)
    } else {
        // x = odd / (2^(q+1) · 5^q), q = -p: mantissa · 5^q = odd, exponent = -(q + 1).
        exponent == p.saturating_sub(1) && mantissa.checked_mul(power_of_five) == Some(odd)
    }
}

/// When the shortest digits `digits` (with point position `n`) end in an odd
/// digit and `x` is exactly halfway between them and the neighbour with an
/// even last digit, the neighbour, if it also reads back as `x`.
fn even_on_tie(x: f64, digits: String, n: i32) -> (String, i32) {
    let Ok(value) = digits.parse::<u64>() else {
        return (digits, n);
    };
    if value % 2 == 0 {
        return (digits, n);
    }
    let k = i64::try_from(digits.len()).unwrap_or(0);
    let p = i64::from(n).saturating_sub(k);
    // value <= 10^17 - 1, so 2·value + 1 fits.
    let candidates = [
        (
            value.saturating_mul(2).saturating_sub(1),
            value.saturating_sub(1),
        ),
        (
            value.saturating_mul(2).saturating_add(1),
            value.saturating_add(1),
        ),
    ];
    for (odd, neighbour) in candidates {
        if neighbour == 0 || !is_midpoint(x, odd, p) {
            continue;
        }
        let mut text = neighbour.to_string();
        let mut point = n;
        if text.len() > digits.len() {
            // 99…9 + 1: one more digit before the point.
            point = point.saturating_add(1);
        }
        while text.len() > 1 && text.ends_with('0') {
            text.pop();
        }
        // The digits as an integer times a power of ten: 0.text × 10^point.
        let length = i32::try_from(text.len()).unwrap_or(0);
        let candidate = format!("{text}e{}", point.saturating_sub(length));
        if parse_number(&candidate).to_bits() == x.to_bits() {
            return (text, point);
        }
    }
    (digits, n)
}

fn push_zeros(out: &mut String, count: i32) {
    for _ in 0..count {
        out.push('0');
    }
}

/// Steps 6 to 10 of `Number::toString` (ECMA-262 6.1.6.1.20).
fn lay_out(digits: &str, n: i32, out: &mut String) {
    // k is at most 17.
    let k = i32::try_from(digits.len()).unwrap_or(i32::MAX);
    let n_index = usize::try_from(n).unwrap_or(0);
    if k <= n && n <= 21 {
        out.push_str(digits);
        push_zeros(out, n.saturating_sub(k));
    } else if 0 < n && n <= 21 {
        out.push_str(digits.get(..n_index).unwrap_or_default());
        out.push('.');
        out.push_str(digits.get(n_index..).unwrap_or_default());
    } else if -6 < n && n <= 0 {
        out.push_str("0.");
        push_zeros(out, n.saturating_neg());
        out.push_str(digits);
    } else {
        out.push_str(digits.get(..1).unwrap_or_default());
        if k > 1 {
            out.push('.');
            out.push_str(digits.get(1..).unwrap_or_default());
        }
        out.push('e');
        let exponent = n.saturating_sub(1);
        out.push(if exponent >= 0 { '+' } else { '-' });
        out.push_str(&exponent.unsigned_abs().to_string());
    }
}

/// `Number(text)`: ECMAScript `StringToNumber`, correctly rounded.
///
/// What it does with texts the engine itself never passes, all as `Number()`:
/// - surrounding whitespace (WhiteSpace and LineTerminator, `js::trim`) is
///   ignored, and an empty or all-whitespace text is 0;
/// - `Infinity`, `+Infinity`, `-Infinity` (exactly so spelled) are infinite;
///   `inf`, `NaN` and the like are NaN;
/// - `0x`, `0o`, `0b` (either case) introduce an unsigned integer in base 16,
///   8 or 2, rounded to nearest-even; with a sign, or without a digit, NaN;
/// - otherwise the text must be a decimal literal (`1`, `-1.`, `.5e-3`, no
///   separators), or it is NaN.
#[must_use]
pub fn parse_number(text: &str) -> f64 {
    let text = js::trim(text);
    if text.is_empty() {
        return 0.0;
    }
    match text {
        "Infinity" | "+Infinity" => return f64::INFINITY,
        "-Infinity" => return f64::NEG_INFINITY,
        _ => {}
    }
    let radix = [
        ("0x", 4),
        ("0X", 4),
        ("0o", 3),
        ("0O", 3),
        ("0b", 1),
        ("0B", 1),
    ]
    .iter()
    .find_map(|&(prefix, bits)| text.strip_prefix(prefix).map(|digits| (digits, bits)));
    if let Some((digits, bits_per_digit)) = radix {
        return parse_power_of_two_radix(digits, bits_per_digit);
    }
    if !is_decimal_literal(text) {
        return f64::NAN;
    }
    // The grammar is checked above; Rust's reader is correctly rounded for
    // decimal texts of any length.
    text.parse::<f64>().unwrap_or(f64::NAN)
}

/// `StrDecimalLiteral` without `Infinity`: `[+-]? (D+ (. D*)? | . D+) ([eE] [+-]? D+)?`,
/// the whole text (no surrounding whitespace).
#[must_use]
pub fn is_decimal_literal(text: &str) -> bool {
    let bytes = text.as_bytes();
    let mut position = 0usize;
    let peek = |at: usize| bytes.get(at).copied();
    if let Some(b'+' | b'-') = peek(position) {
        position = position.saturating_add(1);
    }
    let count_digits = |from: usize| {
        bytes
            .iter()
            .skip(from)
            .take_while(|byte| byte.is_ascii_digit())
            .count()
    };
    let integer_digits = count_digits(position);
    position = position.saturating_add(integer_digits);
    let mut fraction_digits = 0usize;
    if peek(position) == Some(b'.') {
        position = position.saturating_add(1);
        fraction_digits = count_digits(position);
        position = position.saturating_add(fraction_digits);
    }
    if integer_digits == 0 && fraction_digits == 0 {
        return false;
    }
    if let Some(b'e' | b'E') = peek(position) {
        position = position.saturating_add(1);
        if let Some(b'+' | b'-') = peek(position) {
            position = position.saturating_add(1);
        }
        let exponent_digits = count_digits(position);
        if exponent_digits == 0 {
            return false;
        }
        position = position.saturating_add(exponent_digits);
    }
    position == bytes.len()
}

/// An unsigned integer in base 2^`bits_per_digit`, rounded to nearest-even.
fn parse_power_of_two_radix(digits: &str, bits_per_digit: u32) -> f64 {
    if digits.is_empty() {
        return f64::NAN;
    }
    let radix = 1u32.checked_shl(bits_per_digit).unwrap_or(2);
    // The first 64 significant bits, the count of the bits after them, and
    // whether any of those is set.
    let mut kept = 0u64;
    let mut dropped = 0i32;
    let mut sticky = false;
    for character in digits.chars() {
        let Some(value) = character.to_digit(radix) else {
            return f64::NAN;
        };
        for bit_index in (0..bits_per_digit).rev() {
            let bit = (value >> bit_index) & 1;
            if kept.leading_zeros() > 0 {
                kept = (kept << 1) | u64::from(bit);
            } else {
                dropped = dropped.saturating_add(1);
                sticky |= bit == 1;
            }
        }
    }
    if kept == 0 {
        return 0.0;
    }
    let significant = 64u32.saturating_sub(kept.leading_zeros());
    if significant <= 53 {
        // Fewer than 64 bits were seen, so none was dropped: exact.
        return js::u64_to_f64(kept);
    }
    let shift = significant.saturating_sub(53);
    let mut top = kept >> shift;
    let rest = kept & (1u64 << shift).wrapping_sub(1);
    let half = 1u64 << shift.saturating_sub(1);
    if rest > half || (rest == half && (sticky || top & 1 == 1)) {
        // top is below 2^53, so top + 1 is at most 2^53: exact.
        top = top.saturating_add(1);
    }
    let scale = i32::try_from(shift)
        .unwrap_or(i32::MAX)
        .saturating_add(dropped);
    js::u64_to_f64(top) * js::pow2(scale)
}

/// Trailing zeros of a fractional part, and the point they leave behind
/// (`stripTrailingZeros` of `src/numeric/backend.ts`).
#[must_use]
pub fn strip_trailing_zeros(text: &str) -> String {
    if text.contains('.') {
        text.trim_end_matches('0')
            .strip_suffix('.')
            .unwrap_or(text.trim_end_matches('0'))
            .to_owned()
    } else {
        text.to_owned()
    }
}

/// The canonical form of a number text in exponent notation (`"1.50e+21"` is
/// `"1.5e21"`), `None` when the text has no exponent (`canonicalExponentText`
/// of `src/numeric/backend.ts`).
#[must_use]
pub fn canonical_exponent_text(text: &str) -> Option<String> {
    let (coefficient, exponent) = text.split_once('e')?;
    Some(format!(
        "{}e{}",
        strip_trailing_zeros(coefficient),
        number_to_string(parse_number(exponent))
    ))
}

/// `canonicalRoundTripNumber` of `src/numeric/backend.ts`: the shortest
/// round-tripping text of a finite number, with the exponent written without
/// its `+`, used for the audit fingerprints.
pub fn canonical_round_trip_number(value: f64) -> Result<String, EngineError> {
    let finite = assert_finite_result(value, "number")?;
    if js::is_negative_zero(finite) {
        return Ok("0".to_owned());
    }
    let text = number_to_string(finite).to_ascii_lowercase();
    if let Some(with_exponent) = canonical_exponent_text(&text) {
        return Ok(with_exponent);
    }
    let plain = strip_trailing_zeros(&text);
    Ok(if plain == "-0" { "0".to_owned() } else { plain })
}

#[cfg(test)]
#[allow(
    clippy::float_cmp,
    reason = "test code: exact float comparison is the point"
)]
mod tests {
    use super::*;

    /// `bits text` per line: the bit pattern of a double in hex and
    /// `String(x)` in Node 26.13.1. Produced by
    /// `/tmp/cf-rust-scratch/gen-number-text.mjs` (see the module test
    /// `hard_cases_match_node` below for what is in it).
    const HARD_CASES: &str = include_str!("number_text/hard_cases.txt");

    /// `text bits` per line: `Number(text)` in Node 26.13.1, by its bit
    /// pattern. Same generator.
    const PARSE_CASES: &str = include_str!("number_text/parse_cases.txt");

    #[test]
    fn hard_cases_match_node() {
        // Powers of ten 1e-323..1e308 and the doubles either side of each,
        // powers of two 2^-1074..2^1023 in steps of 3 and their neighbours,
        // the 1e-7/1e-6/1e21 notation thresholds with 20 doubles either side,
        // subnormals, integers about 2^53, and a few hundred random doubles.
        let mut count = 0usize;
        for line in HARD_CASES.lines() {
            let (bits, expected) = line.split_once(' ').unwrap();
            let x = f64::from_bits(u64::from_str_radix(bits, 16).unwrap());
            assert_eq!(number_to_string(x), expected, "bits {bits}");
            count += 1;
        }
        assert!(count >= 2000, "{count} hard cases");
    }

    #[test]
    fn parse_cases_match_node() {
        // Decimal texts at and about halfway points, with long digit strings,
        // underflow and overflow, whitespace, hexadecimal/octal/binary texts
        // longer than 53 bits, and texts Number() refuses.
        let mut count = 0usize;
        for line in PARSE_CASES.lines() {
            let (text, bits) = line.rsplit_once(' ').unwrap();
            let text = text
                .replace("\\n", "\n")
                .replace("\\t", "\t")
                .replace("\\s", " ");
            let parsed = parse_number(&text);
            if bits == "nan" {
                assert!(parsed.is_nan(), "Number({text:?}) is NaN");
            } else {
                assert_eq!(
                    format!("{:016x}", parsed.to_bits()),
                    bits,
                    "Number({text:?})"
                );
            }
            count += 1;
        }
        assert!(count >= 300, "{count} parse cases");
    }

    #[test]
    fn special_values() {
        assert_eq!(number_to_string(f64::NAN), "NaN");
        assert_eq!(number_to_string(-0.0), "0");
        assert_eq!(number_to_string(f64::INFINITY), "Infinity");
        assert_eq!(number_to_string(f64::NEG_INFINITY), "-Infinity");
        assert_eq!(number_to_string(1e21), "1e+21");
        assert_eq!(number_to_string(1e-7), "1e-7");
        assert_eq!(number_to_string(123e-20), "1.23e-18");
        assert_eq!(number_to_string(0.000001), "0.000001");
        assert_eq!(number_to_string(-1.5), "-1.5");
        assert_eq!(
            number_to_string(999_999_999_999_999_900_000.0),
            "999999999999999900000"
        );
        assert_eq!(parse_number(""), 0.0);
        assert_eq!(parse_number(" \n"), 0.0);
        assert_eq!(parse_number("Infinity"), f64::INFINITY);
        assert!(parse_number("infinity").is_nan());
        assert!(parse_number("-0x10").is_nan());
        assert!(parse_number("0x").is_nan());
        assert!(parse_number("1_000").is_nan());
        assert_eq!(parse_number("-0").to_bits(), (-0.0f64).to_bits());
    }

    /// The 200 000-double sweep: `bits text` lines from Node in the file named
    /// by `CALIBRA_NUMBER_TEXT_SWEEP` (`/tmp/cf-rust-scratch/sweep.txt` from
    /// `gen-number-text.mjs`). Not committed (8 MB); run with `--ignored`.
    #[test]
    #[ignore = "needs the sweep file generated with Node"]
    fn sweep_matches_node() {
        let path = std::env::var("CALIBRA_NUMBER_TEXT_SWEEP").unwrap();
        let text = std::fs::read_to_string(path).unwrap();
        let mut count = 0usize;
        let mut mismatches = Vec::new();
        for line in text.lines() {
            let (bits, expected) = line.split_once(' ').unwrap();
            let x = f64::from_bits(u64::from_str_radix(bits, 16).unwrap());
            let ours = number_to_string(x);
            if ours != expected {
                mismatches.push(format!("{bits}: node {expected} ours {ours}"));
            }
            if parse_number(expected).to_bits() != x.to_bits() && !x.is_nan() && x != 0.0 {
                mismatches.push(format!("{bits}: Number({expected}) does not read back"));
            }
            count += 1;
        }
        println!(
            "number_to_string sweep: {count} doubles, {} mismatches",
            mismatches.len()
        );
        assert!(
            mismatches.is_empty(),
            "{:?}",
            mismatches.iter().take(20).collect::<Vec<_>>()
        );
    }

    #[test]
    fn canonical_round_trip_number_follows_the_reference() {
        // canonicalRoundTripNumber(x) under tsx from src/numeric/backend.ts
        // (the first four are src/audit/math-engine-review-0.7.0.spec.ts).
        let rows: &[(f64, &str)] = &[
            (3.1264249298176414e-8, "3.1264249298176414e-8"),
            (9.352850077597034e-18, "9.352850077597034e-18"),
            (4.4251604027143375e284, "4.4251604027143375e284"),
            (-9.643915712060552e-234, "-9.643915712060552e-234"),
            (0.1 + 0.2, "0.30000000000000004"),
            (1e21, "1e21"),
            (-0.0, "0"),
            (100.0, "100"),
            (1e-7, "1e-7"),
            (5e-324, "5e-324"),
        ];
        for &(x, expected) in rows {
            assert_eq!(canonical_round_trip_number(x).unwrap(), expected);
        }
        let error = canonical_round_trip_number(f64::NAN).unwrap_err();
        assert_eq!(error.code.as_str(), "NON_FINITE_RESULT");
        assert_eq!(error.message, "number produced a non-finite result.");
        assert_eq!(strip_trailing_zeros("1.500"), "1.5");
        assert_eq!(strip_trailing_zeros("2.000"), "2");
        assert_eq!(strip_trailing_zeros("100"), "100");
        assert_eq!(
            canonical_exponent_text("1.50e+21").as_deref(),
            Some("1.5e21")
        );
        assert_eq!(canonical_exponent_text("1.50"), None);
    }
}
