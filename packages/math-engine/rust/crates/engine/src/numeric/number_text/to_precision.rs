//! `Number.prototype.toPrecision(p)` (ECMA-262 21.1.3.5), computed on the
//! exact value of the double with big integers.
//!
//! The digits are `n`, an integer of `p` digits, and the exponent `e` such
//! that `n × 10^(e−p+1) − x` is as close to zero as possible; when two `n`
//! are as close, the spec takes the larger (a tie rounds away from zero:
//! (0.125).toPrecision(2) is "0.13", where `format!("{:.*e}")` rounds to
//! even). The layout is positional when `−6 <= e < p`, with an exponent
//! (`e+21`, `e-7`) otherwise. Its caller is `canonicalNumber` of
//! `src/numeric/backend.ts`.

use std::cmp::Ordering;

use super::number_to_string;
use crate::numeric::bigint::BigInt;

/// `x.toPrecision(precision)`. `None` is the `RangeError` the spec throws for
/// a precision outside 1..=100, after a non-finite `x` has been written as
/// `Number::toString` writes it (that check comes first in the spec).
#[must_use]
pub fn to_precision(x: f64, precision: u32) -> Option<String> {
    if !x.is_finite() {
        return Some(number_to_string(x));
    }
    if !(1..=100).contains(&precision) {
        return None;
    }
    let p = usize::try_from(precision).ok()?;
    let p_i64 = i64::from(precision);
    let mut out = String::new();
    let (digits, e) = if x == 0.0 {
        // -0 is not below 0: no sign.
        ("0".repeat(p), 0i64)
    } else {
        if x < 0.0 {
            out.push('-');
        }
        significant_digits(x.abs(), p)
    };
    if e < -6 || e >= p_i64 {
        out.push_str(digits.get(..1).unwrap_or_default());
        if p != 1 {
            out.push('.');
            out.push_str(digits.get(1..).unwrap_or_default());
        }
        out.push('e');
        out.push(if e > 0 { '+' } else { '-' });
        out.push_str(&e.unsigned_abs().to_string());
    } else if e == p_i64.saturating_sub(1) {
        out.push_str(&digits);
    } else if e >= 0 {
        let point = usize::try_from(e.saturating_add(1)).unwrap_or(0);
        out.push_str(digits.get(..point).unwrap_or_default());
        out.push('.');
        out.push_str(digits.get(point..).unwrap_or_default());
    } else {
        out.push_str("0.");
        let zeros = usize::try_from(e.saturating_add(1).unsigned_abs()).unwrap_or(0);
        out.push_str(&"0".repeat(zeros));
        out.push_str(&digits);
    }
    Some(out)
}

/// `x` (finite, positive) as `numerator / denominator`, both integers.
fn exact_ratio(x: f64) -> (BigInt, BigInt) {
    let bits = x.to_bits();
    let fraction = bits & ((1u64 << 52) - 1);
    let biased = bits >> 52;
    let (mantissa, exponent) = if biased == 0 {
        (fraction, -1074i64)
    } else {
        (
            fraction | (1u64 << 52),
            i64::try_from(biased).unwrap_or(0).saturating_sub(1075),
        )
    };
    let mantissa = BigInt::from_u64(mantissa);
    match usize::try_from(exponent) {
        Ok(shift) => (mantissa.shl(shift), BigInt::one()),
        Err(_) => (
            mantissa,
            BigInt::one().shl(usize::try_from(exponent.unsigned_abs()).unwrap_or(0)),
        ),
    }
}

fn pow10(exponent: u64) -> BigInt {
    BigInt::from_u64(10).pow(usize::try_from(exponent).unwrap_or(0))
}

/// `numerator / denominator` compared with `10^k`.
fn compare_with_power_of_ten(numerator: &BigInt, denominator: &BigInt, k: i64) -> Ordering {
    let power = pow10(k.unsigned_abs());
    if k >= 0 {
        numerator.compare(&denominator.mul(&power))
    } else {
        numerator.mul(&power).compare(denominator)
    }
}

/// The `p` digits `n` and the exponent `e` of a finite positive `x`.
fn significant_digits(x: f64, p: usize) -> (String, i64) {
    let (numerator, denominator) = exact_ratio(x);
    // x is in [2^(l-1), 2^(l+1)) with l the difference of the bit lengths;
    // log10(2) < 30103/100000, so e is this estimate or a little above or
    // below, which the two loops settle on integers. A double's decimal
    // exponent is within [-324, 308].
    let bits = |value: &BigInt| i64::try_from(value.bit_length()).unwrap_or(0);
    let l = bits(&numerator).saturating_sub(bits(&denominator));
    let mut e = l
        .saturating_sub(1)
        .saturating_mul(30_103)
        .div_euclid(100_000);
    while compare_with_power_of_ten(&numerator, &denominator, e) == Ordering::Less {
        e = e.saturating_sub(1);
    }
    while compare_with_power_of_ten(&numerator, &denominator, e.saturating_add(1)) != Ordering::Less
    {
        e = e.saturating_add(1);
    }
    let p_i64 = i64::try_from(p).unwrap_or(0);
    // n = round(x / 10^(e-p+1)), a tie going up.
    let scale = e.saturating_sub(p_i64).saturating_add(1);
    let power = pow10(scale.unsigned_abs());
    let (scaled_numerator, scaled_denominator) = if scale >= 0 {
        (numerator, denominator.mul(&power))
    } else {
        (numerator.mul(&power), denominator)
    };
    let (mut n, remainder) = scaled_numerator
        .div_rem(&scaled_denominator)
        .unwrap_or_else(|| (BigInt::zero(), BigInt::zero()));
    if remainder.shl(1).compare(&scaled_denominator) != Ordering::Less {
        n = n.add(&BigInt::one());
    }
    // Rounding up to 10^p is 10^(p-1) one place higher: the same value.
    let mut digits = n.to_decimal_string();
    if digits.len() > p {
        digits.truncate(p);
        e = e.saturating_add(1);
    }
    (digits, e)
}

#[cfg(test)]
mod tests;
