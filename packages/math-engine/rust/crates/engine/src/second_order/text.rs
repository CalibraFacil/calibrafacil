//! A binary64 number as decimal text with a stated number of significant
//! digits, by the engine's text rule (SPEC section 2.3).
//!
//! ## The rounding is exact
//!
//! A double is a binary fraction `m * 2^e` with `m < 2^53`, so its decimal
//! expansion is finite, and it is computed in full with integers: for `e >= 0`
//! the integer `m * 2^e`, for `e < 0` the integer `m * 5^(-e)` times
//! `10^e` (since `m / 2^k = m * 5^k / 10^k`). The integer is held as a small
//! big integer of base-10^9 limbs (at most about 770 decimal digits, for
//! `5e-324`) built by multiplying by small factors; its decimal digits are
//! then read off, the first `digits` kept, and the rest decide the rounding:
//! more than half of the last kept unit rounds up, less rounds down, and an
//! exact half, which is possible only when the digits that follow are
//! exactly `5000...`, rounds to the even last digit (the rule of RN34 in
//! SPEC section 2.2, which the 6 digits of section 6 do not restate). Nothing
//! is rounded twice and no shortest-digits conversion is involved, so
//! `1.0000005`, which is not representable and lies a hair below or above the
//! half-way point as its double says, rounds by what the double is, not by
//! what was typed.
//!
//! ## The text
//!
//! The digits are written as `c * 10^e` with `c` an integer not divisible by
//! ten (trailing zeros are moved into `e`), by the to-scientific-string
//! conversion of the General Decimal Arithmetic specification: plain notation
//! when `e <= 0` and the adjusted exponent `e + (digits of c) - 1` is at least
//! `-6`, scientific (`1.5E-7`, `1E+40`) otherwise; except that an integer
//! (`e >= 0`) of at most 34 digits is written out in full (`20`, not `2E+1`).
//! Zero, of either sign, is `0`.

const LIMB: u64 = 1_000_000_000;

/// The most digits of an integer written out in full (SPEC section 2.3).
pub const PLAIN_INTEGER_DIGITS: usize = 34;

/// The number of significant digits of the second-order results (SPEC
/// section 6).
pub const SIGNIFICANT_DIGITS: usize = 6;

/// A non-negative integer, little-endian limbs of base 10^9.
struct Big {
    limbs: Vec<u64>,
}

impl Big {
    fn from_u64(mut value: u64) -> Big {
        let mut limbs = Vec::new();
        while value > 0 {
            limbs.push(value % LIMB);
            value /= LIMB;
        }
        Big { limbs }
    }

    fn multiply_small(&mut self, factor: u64) {
        let mut carry = 0_u64;
        for limb in &mut self.limbs {
            let product = limb.saturating_mul(factor).saturating_add(carry);
            *limb = product % LIMB;
            carry = product / LIMB;
        }
        while carry > 0 {
            self.limbs.push(carry % LIMB);
            carry /= LIMB;
        }
    }

    fn digits(&self) -> Vec<u8> {
        let mut digits = Vec::with_capacity(self.limbs.len().saturating_mul(9));
        for (position, limb) in self.limbs.iter().rev().enumerate() {
            let mut group = [0_u8; 9];
            let mut rest = *limb;
            for slot in group.iter_mut().rev() {
                *slot = u8::try_from(rest % 10).unwrap_or(0);
                rest /= 10;
            }
            if position == 0 {
                let skip = group.iter().take_while(|digit| **digit == 0).count();
                digits.extend(group.iter().skip(skip));
            } else {
                digits.extend(group);
            }
        }
        digits
    }
}

/// The exact decimal expansion of a positive finite double: its digits (no
/// leading zero) and the power of ten they are to be multiplied by.
fn exact_digits(value: f64) -> Option<(Vec<u8>, i64)> {
    let bits = value.to_bits();
    let exponent_field = i64::try_from((bits >> 52) & 0x7ff).ok()?;
    let fraction = bits & 0x000f_ffff_ffff_ffff;
    let (mantissa, exponent) = if exponent_field == 0 {
        (fraction, -1074_i64)
    } else {
        (
            fraction | 0x0010_0000_0000_0000,
            exponent_field.checked_sub(1075)?,
        )
    };
    let mut big = Big::from_u64(mantissa);
    let power_of_ten = if exponent >= 0 {
        let mut remaining = exponent;
        while remaining > 0 {
            let step = remaining.min(31);
            big.multiply_small(1_u64.checked_shl(u32::try_from(step).ok()?)?);
            remaining = remaining.checked_sub(step)?;
        }
        0
    } else {
        let mut remaining = exponent.checked_neg()?;
        while remaining > 0 {
            let step = remaining.min(13);
            big.multiply_small(5_u64.checked_pow(u32::try_from(step).ok()?)?);
            remaining = remaining.checked_sub(step)?;
        }
        exponent
    };
    Some((big.digits(), power_of_ten))
}

/// Increments the decimal number `digits` by one; returns whether it carried
/// out of the top.
fn increment(digits: &mut [u8]) -> bool {
    for digit in digits.iter_mut().rev() {
        if *digit == 9 {
            *digit = 0;
        } else {
            *digit = digit.saturating_add(1);
            return false;
        }
    }
    true
}

/// `digits` rounded to `count` significant digits, half to even: the digits
/// (`count` of them, or fewer if the number has fewer) and the power of ten
/// they are multiplied by, given that `all` is multiplied by `power`.
fn round_digits(all: &[u8], power: i64, count: usize) -> Option<(Vec<u8>, i64)> {
    if all.len() <= count {
        return Some((all.to_vec(), power));
    }
    let mut kept: Vec<u8> = all.iter().copied().take(count).collect();
    let rest: Vec<u8> = all.iter().copied().skip(count).collect();
    let dropped = i64::try_from(rest.len()).ok()?;
    let mut power = power.checked_add(dropped)?;
    let first = rest.first().copied().unwrap_or(0);
    let tail_is_zero = rest.iter().skip(1).all(|digit| *digit == 0);
    let last_is_odd = kept.last().is_some_and(|digit| digit % 2 == 1);
    let round_up = match first.cmp(&5) {
        std::cmp::Ordering::Greater => true,
        std::cmp::Ordering::Less => false,
        std::cmp::Ordering::Equal => !tail_is_zero || last_is_odd,
    };
    if round_up && increment(&mut kept) {
        kept.insert(0, 1);
        kept.pop();
        power = power.checked_add(1)?;
    }
    Some((kept, power))
}

fn digit_char(digit: u8) -> char {
    char::from_digit(u32::from(digit), 10).unwrap_or('0')
}

/// `c * 10^e` by to-scientific-string, with the plain integers of the engine.
fn to_text(negative: bool, coefficient: &[u8], exponent: i64) -> Option<String> {
    let count = i64::try_from(coefficient.len()).ok()?;
    let adjusted = exponent.checked_add(count)?.checked_sub(1)?;
    let mut text = String::new();
    if negative {
        text.push('-');
    }
    let plain_integer = exponent >= 0
        && exponent
            .checked_add(count)
            .is_some_and(|total| total <= i64::try_from(PLAIN_INTEGER_DIGITS).unwrap_or(34));
    if plain_integer {
        text.extend(coefficient.iter().map(|digit| digit_char(*digit)));
        for _ in 0..exponent {
            text.push('0');
        }
    } else if exponent <= 0 && adjusted >= -6 {
        let fraction_digits = exponent.checked_neg()?;
        let integer_digits = count.checked_sub(fraction_digits)?;
        if integer_digits > 0 {
            let split = usize::try_from(integer_digits).ok()?;
            text.extend(
                coefficient
                    .iter()
                    .take(split)
                    .map(|digit| digit_char(*digit)),
            );
            text.push('.');
            text.extend(
                coefficient
                    .iter()
                    .skip(split)
                    .map(|digit| digit_char(*digit)),
            );
        } else {
            text.push_str("0.");
            for _ in 0..integer_digits.checked_neg()? {
                text.push('0');
            }
            text.extend(coefficient.iter().map(|digit| digit_char(*digit)));
        }
    } else {
        let first = coefficient.first().copied()?;
        text.push(digit_char(first));
        if coefficient.len() > 1 {
            text.push('.');
            text.extend(coefficient.iter().skip(1).map(|digit| digit_char(*digit)));
        }
        text.push('E');
        text.push(if adjusted >= 0 { '+' } else { '-' });
        text.push_str(&adjusted.unsigned_abs().to_string());
    }
    Some(text)
}

/// `value` rounded to `digits` significant digits (half to even, on the
/// exact binary value) and written by the engine's text rule. `None` for a
/// NaN, an infinity, or `digits == 0`.
#[must_use]
pub fn significant_text(value: f64, digits: usize) -> Option<String> {
    if !value.is_finite() || digits == 0 {
        return None;
    }
    if value == 0.0 {
        return Some("0".to_owned());
    }
    let (all, power) = exact_digits(value.abs())?;
    let (mut coefficient, mut exponent) = round_digits(&all, power, digits)?;
    while coefficient.len() > 1 && coefficient.last() == Some(&0) {
        coefficient.pop();
        exponent = exponent.checked_add(1)?;
    }
    to_text(value.is_sign_negative(), &coefficient, exponent)
}

/// `value` to the 6 significant digits of SPEC section 6.
#[must_use]
pub fn six_significant_digits(value: f64) -> Option<String> {
    significant_text(value, SIGNIFICANT_DIGITS)
}

/// The exponent `k` of the least power of ten at or above `bound`
/// (`10^(k-1) < bound <= 10^k`), found exactly from the bound's decimal
/// expansion; `None` for zero, a negative number, a NaN or an infinity.
#[must_use]
pub fn quantum_at_or_above(bound: f64) -> Option<i64> {
    if !(bound.is_finite() && bound > 0.0) {
        return None;
    }
    let (digits, power) = exact_digits(bound)?;
    let count = i64::try_from(digits.len()).ok()?;
    let leading = power.checked_add(count)?.checked_sub(1)?;
    let power_of_ten = digits.first() == Some(&1) && digits.iter().skip(1).all(|d| *d == 0);
    if power_of_ten {
        Some(leading)
    } else {
        leading.checked_add(1)
    }
}

/// A figure of the second-order assessment as written (SPEC section 6): to
/// at most `digits` significant digits and no finer than the power of ten at
/// or above its `bound`; `0` when its magnitude does not exceed the bound; to
/// `digits` digits alone when the bound is zero. `None` for a value or a
/// bound that is not finite, a negative bound, or `digits == 0`.
#[must_use]
pub fn bounded_text(value: f64, bound: f64, digits: usize) -> Option<String> {
    if !value.is_finite() || !bound.is_finite() || bound < 0.0 || digits == 0 {
        return None;
    }
    if bound == 0.0 {
        return significant_text(value, digits);
    }
    if value.abs() <= bound {
        return Some("0".to_owned());
    }
    resolution_text(value, quantum_at_or_above(bound)?, digits)
}

/// `value` rounded first to a multiple of `10^quantum` (half to even, on the
/// exact binary value), then to at most `digits` significant digits, and
/// written by the engine's text rule; a value that rounds to zero is `0`
/// (SPEC section 6: no figure of the assessment is written finer than its
/// bound, [`bounded_text`]). `None` for a NaN, an infinity, or `digits == 0`.
#[must_use]
pub fn resolution_text(value: f64, quantum: i64, digits: usize) -> Option<String> {
    if !value.is_finite() || digits == 0 {
        return None;
    }
    if value == 0.0 {
        return Some("0".to_owned());
    }
    let (all, power) = exact_digits(value.abs())?;
    let (coefficient, exponent) = if power >= quantum {
        (all, power)
    } else {
        // Digits finer than the quantum are dropped: `keep` digits remain.
        let finer = quantum.checked_sub(power)?;
        let length = i64::try_from(all.len()).ok()?;
        let keep = length.checked_sub(finer)?;
        if keep < 0 {
            // Below a tenth of the quantum: less than half of it.
            return Some("0".to_owned());
        }
        if keep == 0 {
            // Between a tenth of the quantum and the quantum: one quantum
            // above a half, none below it, the even one (none) at a half.
            let first = all.first().copied().unwrap_or(0);
            let above_half = first > 5 || (first == 5 && all.iter().skip(1).any(|d| *d != 0));
            if !above_half {
                return Some("0".to_owned());
            }
            (vec![1], quantum)
        } else {
            round_digits(&all, power, usize::try_from(keep).ok()?)?
        }
    };
    let (mut coefficient, mut exponent) = round_digits(&coefficient, exponent, digits)?;
    while coefficient.len() > 1 && coefficient.last() == Some(&0) {
        coefficient.pop();
        exponent = exponent.checked_add(1)?;
    }
    if coefficient.iter().all(|digit| *digit == 0) {
        return Some("0".to_owned());
    }
    to_text(value.is_sign_negative(), &coefficient, exponent)
}
