//! [`BigInt`]: a sign and a magnitude, with the methods the engine calls.

use std::cmp::Ordering;

use std::num::NonZero;

use super::limb::{Limb, Wide, mul_add, wide};
use super::magnitude::Magnitude;
use super::{gcd, natural, radix};

/// An integer of any size.
///
/// The magnitude is normalised (no leading zero limb; at most two limbs held
/// in place) and zero is never negative, so that equal values have one
/// representation and the derived equality and hash are the value's.
/// [`BigInt::with_magnitude`] is the one constructor and enforces the sign;
/// [`Magnitude`]'s constructors enforce the rest.
#[derive(Clone, Debug, Default, PartialEq, Eq, Hash)]
pub struct BigInt {
    negative: bool,
    magnitude: Magnitude,
}

impl BigInt {
    /// The value `±magnitude`.
    fn with_magnitude(negative: bool, magnitude: Magnitude) -> BigInt {
        BigInt {
            negative: negative && !magnitude.is_zero(),
            magnitude,
        }
    }

    /// The value `±limbs`, the limbs normalised.
    fn from_parts(negative: bool, limbs: Vec<Limb>) -> BigInt {
        BigInt::with_magnitude(negative, Magnitude::from_vec(limbs))
    }

    /// The value `±value`.
    fn from_wide(negative: bool, value: Wide) -> BigInt {
        BigInt::with_magnitude(negative, Magnitude::from_wide(value))
    }

    /// A non-negative value.
    fn natural(limbs: Vec<Limb>) -> BigInt {
        BigInt::from_parts(false, limbs)
    }

    /// The limbs of the magnitude.
    fn limbs(&self) -> &[Limb] {
        self.magnitude.as_slice()
    }

    /// `0n`.
    #[must_use]
    pub fn zero() -> BigInt {
        BigInt::from_wide(false, 0)
    }

    /// `1n`.
    #[must_use]
    pub fn one() -> BigInt {
        BigInt::from_wide(false, 1)
    }

    /// `BigInt(n)` of an integer.
    #[must_use]
    pub fn from_i64(n: i64) -> BigInt {
        #[cfg(not(any(calibra_limb = "8", calibra_limb = "16")))]
        {
            BigInt::from_wide(n < 0, Wide::from(n.unsigned_abs()))
        }
        #[cfg(any(calibra_limb = "8", calibra_limb = "16"))]
        {
            BigInt::from_parts(n < 0, narrow::limbs_of_u64(n.unsigned_abs()))
        }
    }

    /// `BigInt(n)` of a non-negative integer.
    #[must_use]
    pub fn from_u64(n: u64) -> BigInt {
        #[cfg(not(any(calibra_limb = "8", calibra_limb = "16")))]
        {
            BigInt::from_wide(false, Wide::from(n))
        }
        #[cfg(any(calibra_limb = "8", calibra_limb = "16"))]
        {
            BigInt::from_parts(false, narrow::limbs_of_u64(n))
        }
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
        if digits.is_empty() || !digits.bytes().all(|byte| byte.is_ascii_digit()) {
            return None;
        }
        Some(BigInt::from_parts(
            negative,
            radix::parse(digits.as_bytes()),
        ))
    }

    /// `value.toString()`: decimal digits, a minus sign when negative.
    #[must_use]
    pub fn to_decimal_string(&self) -> String {
        let digits = radix::print(self.limbs());
        if self.negative {
            format!("-{digits}")
        } else {
            digits
        }
    }

    /// `value === 0n`.
    #[must_use]
    pub fn is_zero(&self) -> bool {
        self.magnitude.is_zero()
    }

    /// `value === 1n`.
    #[must_use]
    pub fn is_one(&self) -> bool {
        !self.negative && self.limbs() == [1]
    }

    /// `value < 0n`.
    #[must_use]
    pub fn is_negative(&self) -> bool {
        self.negative
    }

    /// `value > 0n`.
    #[must_use]
    pub fn is_positive(&self) -> bool {
        !self.negative && !self.magnitude.is_zero()
    }

    /// `(value & 1n) === 1n` on the magnitude: whether `value` is odd.
    #[must_use]
    pub fn is_odd(&self) -> bool {
        natural::is_odd(self.limbs())
    }

    /// `value < 0n ? -value : value`.
    #[must_use]
    pub fn abs(&self) -> BigInt {
        BigInt::with_magnitude(false, self.magnitude.clone())
    }

    /// `-value`.
    #[must_use]
    pub fn negated(&self) -> BigInt {
        BigInt::with_magnitude(!self.negative, self.magnitude.clone())
    }

    /// `a + b`.
    #[must_use]
    pub fn add(&self, other: &BigInt) -> BigInt {
        self.signed_sum(other, other.negative)
    }

    /// `a - b`.
    #[must_use]
    pub fn sub(&self, other: &BigInt) -> BigInt {
        self.signed_sum(other, !other.negative)
    }

    /// `a + (±|b|)`, the sign of `b` given.
    fn signed_sum(&self, other: &BigInt, b_negative: bool) -> BigInt {
        let a_negative = self.negative;
        if let (Some(a), Some(b)) = (self.magnitude.to_wide(), other.magnitude.to_wide()) {
            if a_negative != b_negative {
                return if a >= b {
                    BigInt::from_wide(a_negative, a.wrapping_sub(b))
                } else {
                    BigInt::from_wide(b_negative, b.wrapping_sub(a))
                };
            }
            if let Some(sum) = a.checked_add(b) {
                return BigInt::from_wide(a_negative, sum);
            }
        }
        let (a, b) = (self.limbs(), other.limbs());
        if a_negative == b_negative {
            return BigInt::from_parts(a_negative, natural::add(a, b));
        }
        match natural::compare(a, b) {
            Ordering::Less => BigInt::from_parts(b_negative, natural::sub(b, a)),
            Ordering::Equal => BigInt::zero(),
            Ordering::Greater => BigInt::from_parts(a_negative, natural::sub(a, b)),
        }
    }

    /// `a * b`.
    #[must_use]
    pub fn mul(&self, other: &BigInt) -> BigInt {
        let negative = self.negative != other.negative;
        if let ([a], [b]) = (self.limbs(), other.limbs()) {
            let (low, high) = mul_add(*a, *b, 0, 0);
            return BigInt::from_wide(negative, wide(high, low));
        }
        BigInt::from_parts(negative, natural::mul(self.limbs(), other.limbs()))
    }

    /// `[a / b, a % b]`: the quotient truncated toward zero and the remainder
    /// with the sign of the dividend. `None` when `b` is zero.
    #[must_use]
    pub fn div_rem(&self, divisor: &BigInt) -> Option<(BigInt, BigInt)> {
        let quotient_negative = self.negative != divisor.negative;
        if let (Some(a), Some(b)) = (self.magnitude.to_wide(), divisor.magnitude.to_wide()) {
            let b = NonZero::new(b)?;
            let (quotient, remainder) = match (Limb::try_from(a), Limb::try_from(b.get())) {
                (Ok(a), Ok(b)) => {
                    let b = NonZero::new(b)?;
                    (Wide::from(a / b), Wide::from(a % b))
                }
                _ => (a / b, a % b),
            };
            return Some((
                BigInt::from_wide(quotient_negative, quotient),
                BigInt::from_wide(self.negative, remainder),
            ));
        }
        let (quotient, remainder) = natural::div_rem(self.limbs(), divisor.limbs())?;
        Some((
            BigInt::from_parts(quotient_negative, quotient),
            BigInt::from_parts(self.negative, remainder),
        ))
    }

    /// The non-negative integer whose base-2^64 digits are `digits`, most
    /// significant first (leading zero digits allowed): one copy, where
    /// building it digit by digit with shifts and additions is quadratic.
    #[must_use]
    pub fn from_u64_digits_be(digits: &[u64]) -> BigInt {
        #[cfg(not(any(calibra_limb = "8", calibra_limb = "16")))]
        {
            BigInt::natural(digits.iter().rev().copied().collect())
        }
        #[cfg(any(calibra_limb = "8", calibra_limb = "16"))]
        {
            BigInt::natural(narrow::limbs_of_u64_digits_be(digits))
        }
    }

    /// `[a / d, |a % d|]` for a machine word `d`: the quotient truncated
    /// toward zero, as [`BigInt::div_rem`] gives it, and the magnitude of the
    /// remainder as a word. `None` when `d` is zero. One pass of 2-by-1
    /// divisions, and no integer built for the divisor or the remainder.
    #[must_use]
    pub fn div_rem_u64(&self, divisor: u64) -> Option<(BigInt, u64)> {
        #[cfg(any(calibra_limb = "8", calibra_limb = "16"))]
        {
            let (quotient, remainder) = self.div_rem(&BigInt::from_u64(divisor))?;
            Some((quotient, remainder.abs().to_u64()?))
        }
        #[cfg(not(any(calibra_limb = "8", calibra_limb = "16")))]
        {
            let d = NonZero::new(divisor)?;
            if let Some(a) = self.magnitude.to_wide() {
                let wide = NonZero::new(Wide::from(d.get()))?;
                let remainder = Limb::try_from(a % wide).ok()?;
                return Some((BigInt::from_wide(self.negative, a / wide), remainder));
            }
            let (quotient, remainder) = natural::div_rem_limb(self.limbs(), d.get())?;
            Some((BigInt::from_parts(self.negative, quotient), remainder))
        }
    }

    /// The greatest common divisor of the magnitudes, non-negative; zero only
    /// when both are zero.
    #[must_use]
    pub fn gcd(&self, other: &BigInt) -> BigInt {
        if let (Some(a), Some(b)) = (self.magnitude.to_wide(), other.magnitude.to_wide()) {
            return BigInt::from_wide(false, gcd::gcd_small(a, b));
        }
        BigInt::natural(gcd::gcd(self.limbs(), other.limbs()))
    }

    /// `value ** BigInt(exponent)`. The caller bounds the exponent: the
    /// result takes about `exponent` times the bits of `value`.
    #[must_use]
    pub fn pow(&self, exponent: usize) -> BigInt {
        BigInt::from_parts(
            self.negative && exponent % 2 == 1,
            natural::pow(self.limbs(), exponent),
        )
    }

    /// `value << BigInt(bits)`. The caller bounds `bits`.
    #[must_use]
    pub fn shl(&self, bits: usize) -> BigInt {
        BigInt::from_parts(self.negative, natural::shl(self.limbs(), bits))
    }

    /// `value >> bits`: the floor of `value / 2^bits`, rounding a negative
    /// value toward negative infinity.
    #[must_use]
    pub fn shr(&self, bits: usize) -> BigInt {
        let shifted = natural::shr(self.limbs(), bits);
        // −m >> k is −ceil(m / 2^k): one more than the truncated magnitude
        // when a set bit is shifted out.
        let inexact = self.negative
            && natural::trailing_zeros(self.limbs()).is_some_and(|zeros| zeros < bits);
        if inexact {
            BigInt::from_parts(true, natural::increment(&shifted))
        } else {
            BigInt::from_parts(self.negative, shifted)
        }
    }

    /// The number of bits of the magnitude: 0
    /// for zero, `n` for `2^(n-1) <= |value| < 2^n`.
    #[must_use]
    pub fn bit_length(&self) -> usize {
        natural::bit_length(self.limbs())
    }

    /// The number of trailing zero bits of the magnitude; `None` for zero.
    #[must_use]
    pub fn trailing_zeros(&self) -> Option<usize> {
        natural::trailing_zeros(self.limbs())
    }

    /// `floor(sqrt(value))` for a non-negative value; `None` for a negative one.
    #[must_use]
    pub fn sqrt_floor(&self) -> Option<BigInt> {
        if self.negative {
            return None;
        }
        Some(BigInt::natural(natural::sqrt_floor(self.limbs())))
    }

    /// The value as a `u64`, when it is one.
    #[must_use]
    pub fn to_u64(&self) -> Option<u64> {
        if self.negative {
            return None;
        }
        #[cfg(any(calibra_limb = "8", calibra_limb = "16"))]
        {
            narrow::u64_of_limbs(self.limbs())
        }
        #[cfg(not(any(calibra_limb = "8", calibra_limb = "16")))]
        {
            self.magnitude
                .to_wide()
                .and_then(|value| u64::try_from(value).ok())
        }
    }

    /// The ordering of `a` and `b` (`a < b`, `a === b`, `a > b`).
    #[must_use]
    pub fn compare(&self, other: &BigInt) -> Ordering {
        match (self.negative, other.negative) {
            (false, true) => Ordering::Greater,
            (true, false) => Ordering::Less,
            (false, false) => natural::compare(self.limbs(), other.limbs()),
            (true, true) => natural::compare(other.limbs(), self.limbs()),
        }
    }

    /// The little-endian limbs of the magnitude, for the tests.
    #[cfg(test)]
    pub(super) fn magnitude_limbs(&self) -> &[Limb] {
        self.limbs()
    }

    /// Whether a magnitude of at most two limbs is held in place, and only
    /// such a magnitude, for the tests.
    #[cfg(test)]
    pub(super) fn has_canonical_form(&self) -> bool {
        match &self.magnitude {
            Magnitude::Small { length, limbs } => {
                usize::from(*length) == self.limbs().len()
                    && limbs
                        .iter()
                        .skip(usize::from(*length))
                        .all(|limb| *limb == 0)
            }
            Magnitude::Large(limbs) => limbs.len() > 2,
        }
    }

    /// `±limbs`, which need not be normalised, for the tests.
    #[cfg(test)]
    pub(super) fn from_limbs(negative: bool, limbs: Vec<Limb>) -> BigInt {
        BigInt::from_parts(negative, limbs)
    }
}

impl PartialOrd for BigInt {
    fn partial_cmp(&self, other: &BigInt) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl Ord for BigInt {
    fn cmp(&self, other: &BigInt) -> Ordering {
        self.compare(other)
    }
}

/// The machine-word conversions at a limb narrower than 64 bits (a test
/// build, `bigint/limb.rs`): a word is several limbs.
#[cfg(any(calibra_limb = "8", calibra_limb = "16"))]
mod narrow {
    use super::super::limb::{LIMB_BITS, Limb};

    /// The limbs of `n`, least significant first, without leading zeros.
    pub(super) fn limbs_of_u64(mut n: u64) -> Vec<Limb> {
        let mut limbs = Vec::new();
        while n != 0 {
            limbs.push(Limb::try_from(n & u64::from(Limb::MAX)).unwrap_or(0));
            n = n.checked_shr(LIMB_BITS).unwrap_or(0);
        }
        limbs
    }

    /// The limbs of base-2^64 digits, most significant first.
    pub(super) fn limbs_of_u64_digits_be(digits: &[u64]) -> Vec<Limb> {
        let per = usize::try_from(u64::BITS / LIMB_BITS).unwrap_or(1);
        let mut limbs = Vec::with_capacity(digits.len().saturating_mul(per));
        for digit in digits.iter().rev() {
            let mut part = limbs_of_u64(*digit);
            part.resize(per, 0);
            limbs.extend(part);
        }
        limbs
    }

    /// The value of the limbs, when it is a `u64`.
    pub(super) fn u64_of_limbs(limbs: &[Limb]) -> Option<u64> {
        let mut value: u64 = 0;
        for (index, limb) in limbs.iter().enumerate() {
            let shift = u32::try_from(index).ok()?.checked_mul(LIMB_BITS)?;
            if *limb != 0 && shift >= u64::BITS {
                return None;
            }
            value |= u64::from(*limb).checked_shl(shift).unwrap_or(0);
        }
        Some(value)
    }
}
