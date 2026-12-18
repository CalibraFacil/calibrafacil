//! RN34 and the text of a number (SPEC.md, sections 2.2 and 2.3).
//!
//! `RN34(x)` is `x` rounded to 34 significant decimal digits, ties to even.
//! It is computed exactly, by integer arithmetic on the fraction: no
//! approximation is involved, so it is the reference for everything else in
//! this module. The text is the General Decimal Arithmetic
//! `to-scientific-string` of the rounded value with its trailing zeros
//! removed, which is what Python writes for
//! `str((Decimal(n) / Decimal(d)).normalize())` under a 34-digit
//! `ROUND_HALF_EVEN` context.

use crate::numeric::bigint::BigInt;

use super::error::RealError;
use super::exact::Exact;
use super::int;
use super::work::Work;

/// The digits of a rounded value.
pub const DIGITS: usize = 34;

/// A value rounded to [`DIGITS`] significant digits: `±coefficient ·
/// 10^exponent` with `10^33 <= coefficient < 10^34`, or zero (coefficient 0,
/// exponent 0, not negative). The representation is unique, so equality of
/// two `Decimal34` is equality of the values.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct Decimal34 {
    negative: bool,
    coefficient: BigInt,
    exponent: i64,
}

impl Decimal34 {
    /// Zero.
    #[must_use]
    pub fn zero() -> Decimal34 {
        Decimal34 {
            negative: false,
            coefficient: BigInt::zero(),
            exponent: 0,
        }
    }

    #[must_use]
    pub fn is_zero(&self) -> bool {
        self.coefficient.is_zero()
    }

    #[must_use]
    pub fn is_negative(&self) -> bool {
        self.negative
    }

    /// The 34-digit coefficient (zero for zero).
    #[must_use]
    pub fn coefficient(&self) -> &BigInt {
        &self.coefficient
    }

    /// The exponent of the 34-digit coefficient.
    #[must_use]
    pub fn exponent(&self) -> i64 {
        self.exponent
    }

    /// The exponent of the leading digit: `floor(log10 |x|)` of the rounded
    /// value, the "adjusted exponent" of the decimal specification. Zero for
    /// zero.
    #[must_use]
    pub fn adjusted_exponent(&self) -> i64 {
        if self.is_zero() {
            return 0;
        }
        self.exponent.saturating_add(33)
    }

    /// The exact value of the rounded number.
    pub fn to_exact(&self, work: &mut Work) -> Result<Exact, RealError> {
        if self.is_zero() {
            return Ok(Exact::zero());
        }
        let (coefficient, exponent) = (self.coefficient.clone(), self.exponent);
        let signed = if self.negative {
            coefficient.negated()
        } else {
            coefficient
        };
        let scale = usize::try_from(exponent.unsigned_abs())
            .map_err(|_| RealError::internal("a decimal exponent beyond usize"))?;
        let power = int::pow10(scale, work)?;
        if exponent >= 0 {
            Exact::integer(int::mul(&signed, &power, work)?)
        } else {
            Exact::ratio(signed, power, work)
        }
    }

    /// `±coefficient · 10^exponent` from a coefficient already of 34 digits
    /// (`10^33 <= coefficient < 10^34`); anything else is an internal error.
    pub(super) fn from_coefficient(
        negative: bool,
        coefficient: BigInt,
        exponent: i64,
        work: &mut Work,
    ) -> Result<Decimal34, RealError> {
        let top = ten_to_34(work)?;
        let bottom = int::pow10(DIGITS.saturating_sub(1), work)?;
        if coefficient.compare(&bottom).is_lt() || !coefficient.compare(&top).is_lt() {
            return Err(RealError::internal(
                "a coefficient that does not have 34 digits",
            ));
        }
        Ok(Decimal34 {
            negative,
            coefficient,
            exponent,
        })
    }

    /// The text of SPEC 2.3: `to-scientific-string` of the value with
    /// trailing zeros removed, except that an integer of at most 34 digits
    /// is written in full: `0`, `0.3`, `-12.5`, `20`, `100`, `1E+40`,
    /// `1.5E-7`, `0.000001`, `1E-7`.
    ///
    /// With the digits `d` (no trailing zero) and the exponent `q` of the
    /// last digit, the adjusted exponent is `a = q + len(d) - 1`. When `q >
    /// 0` and `a < 34` the value is an integer of `a + 1 <= 34` digits: `d`
    /// followed by `q` zeros. When `q <= 0` and `a >= -6` the number is
    /// written without an exponent; otherwise as `d[0]`, then `.` and the
    /// other digits if there are any, then `E`, the sign of `a` and its
    /// digits.
    pub fn to_text(&self, work: &mut Work) -> Result<String, RealError> {
        if self.is_zero() {
            return Ok("0".to_owned());
        }
        let digits = int::digits(&self.coefficient, work)?;
        let kept = digits.trim_end_matches('0');
        let removed = int::i64_of(digits.len().saturating_sub(kept.len()));
        let q = self.exponent.saturating_add(removed);
        let count = int::i64_of(kept.len());
        let adjusted = q.saturating_add(count).saturating_sub(1);
        let mut out = String::with_capacity(kept.len().saturating_add(12));
        if self.negative {
            out.push('-');
        }
        if q > 0 && adjusted < int::i64_of(DIGITS) {
            let zeros =
                int::usize_of(q).ok_or_else(|| RealError::internal("a negative count of zeros"))?;
            out.push_str(kept);
            out.extend(std::iter::repeat_n('0', zeros));
        } else if q <= 0 && adjusted >= -6 {
            // The point goes after `count + q` digits (q <= 0).
            let before = count.saturating_add(q);
            if q == 0 {
                out.push_str(kept);
            } else if before > 0 {
                let at =
                    int::usize_of(before).ok_or_else(|| RealError::internal("a negative split"))?;
                let (whole, fraction) = kept
                    .split_at_checked(at)
                    .ok_or_else(|| RealError::internal("a split beyond the digits"))?;
                out.push_str(whole);
                out.push('.');
                out.push_str(fraction);
            } else {
                out.push_str("0.");
                let zeros = int::usize_of(before.saturating_neg())
                    .ok_or_else(|| RealError::internal("a negative count of zeros"))?;
                out.extend(std::iter::repeat_n('0', zeros));
                out.push_str(kept);
            }
        } else {
            let (first, rest) = kept
                .split_at_checked(1)
                .ok_or_else(|| RealError::internal("a coefficient without digits"))?;
            out.push_str(first);
            if !rest.is_empty() {
                out.push('.');
                out.push_str(rest);
            }
            out.push('E');
            out.push(if adjusted >= 0 { '+' } else { '-' });
            out.push_str(&adjusted.unsigned_abs().to_string());
        }
        Ok(out)
    }
}

/// A decimal exponent no larger than `floor(log10 x)` for any `x > 2^t`:
/// `floor(t·78913/2^18)`, less one for `t < 0`. `78913/2^18 = 0.30102920…`
/// is below `log10 2 = 0.30102999…` by `8·10^−7`, so for `t >= 0` the
/// product is at most `t·log10 2`, and for `t < 0` it exceeds it by at most
/// `2^18·8·10^−7 < 0.21` over the `|t| <= 2^18` this module reaches, which
/// the subtracted one covers.
pub(super) fn log10_floor_guess(t: i64) -> i64 {
    let scaled = t
        .saturating_mul(78913)
        .checked_div_euclid(1 << 18)
        .unwrap_or(0);
    if t < 0 {
        scaled.saturating_sub(1)
    } else {
        scaled
    }
}

/// `10^34`, built from two machine words.
fn ten_to_34(work: &mut Work) -> Result<BigInt, RealError> {
    let half = BigInt::from_u64(100_000_000_000_000_000);
    int::mul(&half, &half, work)
}

/// RN34 of `num / den`, `den > 0`. The fraction need not be reduced.
///
/// 1. Guess the decimal exponent `E` of `|num|/den` from bit lengths, low:
///    with `t = bits(|num|) - bits(den)`, `|num|/den > 2^(t-1)`, so
///    [`log10_floor_guess`]`(t − 1)` is not above it; and as `|num|/den <
///    2^(t+1)`, it is at most 2 below it.
/// 2. `q = floor(|num| · 10^(33-E) / den)`, `r` the remainder. Since `E` is
///    not above the true exponent, `q >= 10^33`; `j = digits(q) - 34` is how
///    far the guess was low (at most 3; the loop's bound is 12).
/// 3. Drop the `j` excess digits: `q' = floor(q / 10^j)`, and the dropped
///    part is `((q mod 10^j)·den + r) / (10^j·den)` of a unit of `q'`;
///    twice it against one decides the rounding, a tie going to the even
///    `q'`. All of it is exact.
/// 4. A carry to `10^34` becomes `10^33` with the exponent one higher.
pub fn round_ratio(num: &BigInt, den: &BigInt, work: &mut Work) -> Result<Decimal34, RealError> {
    if !den.is_positive() {
        return Err(RealError::internal(
            "RN34 of a fraction with a denominator that is not positive",
        ));
    }
    if num.is_zero() {
        return Ok(Decimal34::zero());
    }
    let negative = num.is_negative();
    let magnitude = num.abs();
    let t = int::i64_of(magnitude.bit_length()).saturating_sub(int::i64_of(den.bit_length()));
    let guess = log10_floor_guess(t.saturating_sub(1));
    let scale = 33_i64.saturating_sub(guess);
    let power = int::pow10(
        usize::try_from(scale.unsigned_abs())
            .map_err(|_| RealError::internal("a decimal scale beyond usize"))?,
        work,
    )?;
    let (scaled_num, scaled_den) = if scale >= 0 {
        (int::mul(&magnitude, &power, work)?, den.clone())
    } else {
        (magnitude, int::mul(den, &power, work)?)
    };
    let (q, r) = int::div_rem(&scaled_num, &scaled_den, work)?;
    let ten = BigInt::from_u64(10);
    let top = ten_to_34(work)?;
    let mut limit = top.clone();
    let mut excess: usize = 0;
    let mut excess_power = BigInt::one();
    // At most 3 rounds (step 1); 12 is the bound written into the loop.
    for _ in 0..12 {
        if int::compare(&q, &limit, work)?.is_lt() {
            break;
        }
        limit = int::mul(&limit, &ten, work)?;
        excess_power = int::mul(&excess_power, &ten, work)?;
        excess = excess.saturating_add(1);
    }
    if !int::compare(&q, &limit, work)?.is_lt() {
        return Err(RealError::internal("RN34 exponent guess too low"));
    }
    let (mut coefficient, dropped) = int::div_rem(&q, &excess_power, work)?;
    // Twice the dropped part, against one unit: 2·(dropped·den' + r) vs 10^j·den'.
    let tail = int::add(&int::mul(&dropped, &scaled_den, work)?, &r, work)?;
    let twice_tail = int::shl(&tail, 1, work)?;
    let unit = int::mul(&excess_power, &scaled_den, work)?;
    let round_up = match int::compare(&twice_tail, &unit, work)? {
        std::cmp::Ordering::Greater => true,
        std::cmp::Ordering::Equal => coefficient.is_odd(),
        std::cmp::Ordering::Less => false,
    };
    let mut exponent = guess.saturating_add(int::i64_of(excess)).saturating_sub(33);
    if round_up {
        coefficient = coefficient.add(&BigInt::one());
        if coefficient == top {
            coefficient = int::pow10(DIGITS.saturating_sub(1), work)?;
            exponent = exponent.saturating_add(1);
        }
    }
    Ok(Decimal34 {
        negative,
        coefficient,
        exponent,
    })
}

/// RN34 of an exact value.
pub fn round_exact(x: &Exact, work: &mut Work) -> Result<Decimal34, RealError> {
    round_ratio(x.numerator(), x.denominator(), work)
}

/// The text of an exact value: RN34, then `to-scientific-string`.
pub fn to_text(x: &Exact, work: &mut Work) -> Result<String, RealError> {
    round_exact(x, work)?.to_text(work)
}

/// RN34 of `mantissa · 2^exponent`: what Ziv's loop rounds the ends of a
/// ball with.
pub fn round_dyadic(
    mantissa: &BigInt,
    exponent: i64,
    work: &mut Work,
) -> Result<Decimal34, RealError> {
    let shift = usize::try_from(exponent.unsigned_abs())
        .map_err(|_| RealError::internal("a binary exponent beyond usize"))?;
    if exponent >= 0 {
        let num = int::shl(mantissa, shift, work)?;
        round_ratio(&num, &BigInt::one(), work)
    } else {
        let den = int::shl(&BigInt::one(), shift, work)?;
        round_ratio(mantissa, &den, work)
    }
}
