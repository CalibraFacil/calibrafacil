//! The big integers of the engine: the JavaScript `BigInt` that
//! `src/numeric/decimal.ts` computes with.
//!
//! This is the one module that names the big-integer crate (`dashu-int`).
//! Everything else uses [`BigInt`] and its methods, so the crate can be
//! swapped by editing this file alone. The differential test beside it checks
//! every method against an independent implementation (`num-bigint`).
//!
//! # Why dashu
//!
//! Every exact value the engine builds is reduced by a gcd (`new
//! DeterministicDecimal(n, d)`), so the gcd is the hot path. Measured on this
//! machine (x86-64, release profile; wasm32 under Node 26.13.1), ns per
//! operation on random operands of the given size (divrem: a 2n-bit dividend
//! by an n-bit divisor), dashu-int 0.6.3 against num-bigint 0.4.8:
//!
//! | op        | bits  | dashu  | num-bigint | ratio | dashu wasm | num-bigint wasm | ratio |
//! | --------- | ----- | ------ | ---------- | ----- | ---------- | --------------- | ----- |
//! | gcd       | 64    | 65     | 1 160      | 17.9  | 110        | 3 487           | 31.6  |
//! | gcd       | 256   | 835    | 4 575      | 5.5   | 1 535      | 16 522          | 10.8  |
//! | gcd       | 1024  | 4 587  | 37 735     | 8.2   | 10 415     | 104 544         | 10.0  |
//! | gcd       | 4096  | 37 893 | 268 074    | 7.1   | 97 056     | 940 811         | 9.7   |
//! | gcd       | 16384 | 371 531| 2 986 826  | 8.0   | 803 690    | 12 091 415      | 15.0  |
//! | gcd       | 32768 | 1.08 ms| 10.8 ms    | 10.0  | 2.41 ms    | 46.9 ms         | 19.4  |
//! | mul       | 1024  | 433    | 497        | 1.15  | 2 161      | 1 810           | 0.84  |
//! | mul       | 16384 | 45 783 | 50 448     | 1.10  | 203 917    | 230 954         | 1.13  |
//! | divrem    | 1024  | 957    | 935        | 0.98  | 2 533      | 2 697           | 1.06  |
//! | divrem    | 16384 | 88 249 | 106 491    | 1.21  | 335 239    | 394 588         | 1.18  |
//! | to_string | 1024  | 3 487  | 2 867      | 0.82  | 8 129      | 12 122          | 1.49  |
//! | to_string | 16384 | 129 451| 146 165    | 1.13  | 419 011    | 465 538         | 1.11  |
//! | parse     | 1024  | 719    | 1 178      | 1.64  | 1 503      | 2 287           | 1.52  |
//! | parse     | 16384 | 63 643 | 60 772     | 0.95  | 247 662    | 178 889         | 0.72  |
//!
//! The other operations are within a factor of two either way; the gcd is 5
//! to 31 times faster. (The reference's own Euclid on V8 BigInts takes 44 ms
//! for a 16384-bit gcd.) num-bigint is the more mature crate, but a gap of an
//! order of magnitude on the one operation every construction pays decided
//! it, with num-bigint kept as the oracle of the differential test.
//!
//! # Panics
//!
//! dashu panics on a division by zero, a negative square root and a shift or
//! power too large to allocate. [`BigInt::div_rem`] and [`BigInt::sqrt_floor`]
//! refuse the first two (they return `None`); the sizes passed to
//! [`BigInt::shl`] and [`BigInt::pow`] are bounded by their callers.

#![allow(
    clippy::arithmetic_side_effects,
    reason = "big-integer arithmetic cannot overflow; division by zero and negative roots are refused before dashu is called"
)]

use std::cmp::Ordering;

use dashu_int::ops::{BitTest, DivRem, Gcd, SquareRoot, UnsignedAbs};
use dashu_int::{IBig, Sign, UBig};

/// An integer of any size: JavaScript's `BigInt`.
#[derive(Clone, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct BigInt(IBig);

impl BigInt {
    /// `0n`.
    #[must_use]
    pub fn zero() -> BigInt {
        BigInt(IBig::ZERO)
    }

    /// `1n`.
    #[must_use]
    pub fn one() -> BigInt {
        BigInt(IBig::ONE)
    }

    /// `BigInt(n)` of an integer.
    #[must_use]
    pub fn from_i64(n: i64) -> BigInt {
        BigInt(IBig::from(n))
    }

    /// `BigInt(n)` of a non-negative integer.
    #[must_use]
    pub fn from_u64(n: u64) -> BigInt {
        BigInt(IBig::from(n))
    }

    /// `BigInt(text)` for a text of the form `-?[0-9]+` (ASCII digits, an
    /// optional minus sign, nothing else); `None` for any other text. `"-0"`
    /// is zero and leading zeros are allowed, as in `BigInt("-007")`.
    #[must_use]
    pub fn parse_decimal(text: &str) -> Option<BigInt> {
        let (negative, digits) = match text.strip_prefix('-') {
            Some(rest) => (true, rest),
            None => (false, text),
        };
        // dashu's reader also takes `+` and `_` separators: the grammar is
        // checked here, so that only digits reach it.
        if digits.is_empty() || !digits.bytes().all(|byte| byte.is_ascii_digit()) {
            return None;
        }
        let magnitude = UBig::from_str_radix(digits, 10).ok()?;
        let sign = if negative {
            Sign::Negative
        } else {
            Sign::Positive
        };
        Some(BigInt(IBig::from_parts(sign, magnitude)))
    }

    /// `value.toString()`: decimal digits, a minus sign when negative.
    #[must_use]
    pub fn to_decimal_string(&self) -> String {
        self.0.to_string()
    }

    /// `value === 0n`.
    #[must_use]
    pub fn is_zero(&self) -> bool {
        self.0.is_zero()
    }

    /// `value === 1n`.
    #[must_use]
    pub fn is_one(&self) -> bool {
        self.0.is_one()
    }

    /// `value < 0n`.
    #[must_use]
    pub fn is_negative(&self) -> bool {
        self.0.sign() == Sign::Negative && !self.0.is_zero()
    }

    /// `value > 0n`.
    #[must_use]
    pub fn is_positive(&self) -> bool {
        self.0.sign() == Sign::Positive && !self.0.is_zero()
    }

    /// `(value & 1n) === 1n` on the magnitude: whether `value` is odd.
    #[must_use]
    pub fn is_odd(&self) -> bool {
        (&self.0).unsigned_abs().bit(0)
    }

    /// `value < 0n ? -value : value`.
    #[must_use]
    pub fn abs(&self) -> BigInt {
        BigInt(IBig::from((&self.0).unsigned_abs()))
    }

    /// `-value`.
    #[must_use]
    pub fn negated(&self) -> BigInt {
        BigInt(-&self.0)
    }

    /// `a + b`.
    #[must_use]
    pub fn add(&self, other: &BigInt) -> BigInt {
        BigInt(&self.0 + &other.0)
    }

    /// `a - b`.
    #[must_use]
    pub fn sub(&self, other: &BigInt) -> BigInt {
        BigInt(&self.0 - &other.0)
    }

    /// `a * b`.
    #[must_use]
    pub fn mul(&self, other: &BigInt) -> BigInt {
        BigInt(&self.0 * &other.0)
    }

    /// `[a / b, a % b]`: the quotient truncated toward zero and the remainder
    /// with the sign of the dividend. `None` when `b` is zero (where
    /// JavaScript throws a `RangeError`).
    #[must_use]
    pub fn div_rem(&self, divisor: &BigInt) -> Option<(BigInt, BigInt)> {
        if divisor.is_zero() {
            return None;
        }
        let (quotient, remainder) = (&self.0).div_rem(&divisor.0);
        Some((BigInt(quotient), BigInt(remainder)))
    }

    /// The greatest common divisor of the magnitudes, non-negative; zero only
    /// when both are zero.
    #[must_use]
    pub fn gcd(&self, other: &BigInt) -> BigInt {
        if self.is_zero() {
            return other.abs();
        }
        if other.is_zero() {
            return self.abs();
        }
        BigInt(IBig::from((&self.0).gcd(&other.0)))
    }

    /// `value ** BigInt(exponent)`. The caller bounds the exponent: the
    /// result takes about `exponent` times the bits of `value`.
    #[must_use]
    pub fn pow(&self, exponent: usize) -> BigInt {
        BigInt(self.0.pow(exponent))
    }

    /// `value << BigInt(bits)`. The caller bounds `bits`.
    #[must_use]
    pub fn shl(&self, bits: usize) -> BigInt {
        BigInt(&self.0 << bits)
    }

    /// `value >> BigInt(bits)`, rounding toward negative infinity as
    /// JavaScript does for a negative value.
    #[must_use]
    pub fn shr(&self, bits: usize) -> BigInt {
        BigInt(&self.0 >> bits)
    }

    /// The number of bits of the magnitude (`bitLength` of `decimal.ts`): 0
    /// for zero, `n` for `2^(n-1) <= |value| < 2^n`.
    #[must_use]
    pub fn bit_length(&self) -> usize {
        (&self.0).unsigned_abs().bit_len()
    }

    /// The number of trailing zero bits of the magnitude; `None` for zero.
    #[must_use]
    pub fn trailing_zeros(&self) -> Option<usize> {
        self.0.trailing_zeros()
    }

    /// `floor(sqrt(value))` for a non-negative value; `None` for a negative one.
    #[must_use]
    pub fn sqrt_floor(&self) -> Option<BigInt> {
        if self.is_negative() {
            return None;
        }
        Some(BigInt(IBig::from((&self.0).unsigned_abs().sqrt())))
    }

    /// The value as a `u64`, when it is one.
    #[must_use]
    pub fn to_u64(&self) -> Option<u64> {
        u64::try_from(&self.0).ok()
    }

    /// The ordering of `a` and `b` (`a < b`, `a === b`, `a > b`).
    #[must_use]
    pub fn compare(&self, other: &BigInt) -> Ordering {
        self.0.cmp(&other.0)
    }
}

#[cfg(test)]
mod tests;
