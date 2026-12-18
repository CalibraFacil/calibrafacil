//! The exact value of SPEC 2.1: a rational number, held as a reduced
//! fraction.
//!
//! # Why not `DeterministicDecimal`
//!
//! `numeric/decimal.rs` reproduces 0.7.0: it charges a thread-local budget
//! per constructed value (so `max(x, x, …)` and every comparison were free),
//! takes its limits as `f64`, and fails with the reference's JavaScript-shaped
//! errors. The 1.0 contract changes all three, so this type is written fresh
//! and shares nothing with it but the big-integer facade. When the 1.0 engine
//! replaces 0.7.0, `DeterministicDecimal` goes with it.
//!
//! # Invariants
//!
//! The denominator is positive, the fraction is in lowest terms, and both
//! parts are below `2^MAX_EXACT_BITS` (SPEC 10). Zero is `0/1`, so there is
//! no negative zero, and two equal values have equal parts: the derived
//! equality is the value's.
//!
//! # Cost
//!
//! Each operation charges its [`Work`] before it starts, by a bound computed
//! from its operands' sizes alone (the table in `work.rs`), then runs the
//! facade directly. The sign and zero tests read one field and cost nothing:
//! they do not depend on the operands' sizes.

use std::cmp::Ordering;

use crate::numeric::bigint::BigInt;

use super::error::{Function, RealError};
use super::work::{Work, cost_div, cost_gcd, cost_linear, cost_mul, cost_pow};

/// A numerator or denominator has at most this many bits: it is below
/// `2^16384`.
pub const MAX_EXACT_BITS: usize = 1 << 14;

/// A rational number in lowest terms with a positive denominator.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct Exact {
    num: BigInt,
    den: BigInt,
}

/// The bound of a division by a divisor of unknown size: Knuth's division of
/// an n-limb dividend costs most, `(n/2 + 1) · n/2` rows, for a divisor of
/// half its size.
fn cost_div_any(bits: usize) -> u64 {
    cost_div(bits, bits / 2)
}

fn check_size(num: &BigInt, den: &BigInt) -> Result<(), RealError> {
    if num.bit_length() > MAX_EXACT_BITS || den.bit_length() > MAX_EXACT_BITS {
        return Err(RealError::ValueSize {
            max_bits: MAX_EXACT_BITS,
        });
    }
    Ok(())
}

/// Divides both by their gcd and makes the denominator positive. The caller
/// has charged for it.
fn reduce(num: BigInt, den: BigInt) -> Result<(BigInt, BigInt), RealError> {
    if num.is_zero() {
        return Ok((BigInt::zero(), BigInt::one()));
    }
    let divisor = num.gcd(&den);
    let divisor = if den.is_negative() {
        divisor.negated()
    } else {
        divisor
    };
    if divisor.is_one() {
        return Ok((num, den));
    }
    let num = num
        .div_rem(&divisor)
        .ok_or_else(|| RealError::internal("gcd of a fraction is zero"))?
        .0;
    let den = den
        .div_rem(&divisor)
        .ok_or_else(|| RealError::internal("gcd of a fraction is zero"))?
        .0;
    Ok((num, den))
}

impl Exact {
    /// Zero.
    #[must_use]
    pub fn zero() -> Exact {
        Exact {
            num: BigInt::zero(),
            den: BigInt::one(),
        }
    }

    /// One.
    #[must_use]
    pub fn one() -> Exact {
        Exact::from_i64(1)
    }

    /// A machine integer.
    #[must_use]
    pub fn from_i64(n: i64) -> Exact {
        Exact {
            num: BigInt::from_i64(n),
            den: BigInt::one(),
        }
    }

    /// An integer, within the size cap.
    pub fn integer(n: BigInt) -> Result<Exact, RealError> {
        let den = BigInt::one();
        check_size(&n, &den)?;
        Ok(Exact { num: n, den })
    }

    /// `num / den`, reduced. A zero denominator is a division by zero.
    pub fn ratio(num: BigInt, den: BigInt, work: &mut Work) -> Result<Exact, RealError> {
        if den.is_zero() {
            return Err(RealError::DivisionByZero {
                function: Function::Divide,
                arguments: Vec::new(),
            });
        }
        let (n, d) = (num.bit_length(), den.bit_length());
        work.charge(
            cost_gcd(n, d)
                .saturating_add(cost_div_any(n))
                .saturating_add(cost_div_any(d)),
        )?;
        let (num, den) = reduce(num, den)?;
        check_size(&num, &den)?;
        Ok(Exact { num, den })
    }

    /// Parts already in lowest terms with a positive denominator; only the
    /// size is checked. For callers that built them so (a power of reduced
    /// parts, a decimal whose factors of 2 and 5 were removed).
    pub(super) fn from_reduced(num: BigInt, den: BigInt) -> Result<Exact, RealError> {
        if !den.is_positive() {
            return Err(RealError::internal(
                "a reduced fraction with a denominator that is not positive",
            ));
        }
        check_size(&num, &den)?;
        Ok(Exact { num, den })
    }

    /// The numerator (carries the sign).
    #[must_use]
    pub fn numerator(&self) -> &BigInt {
        &self.num
    }

    /// The denominator (positive).
    #[must_use]
    pub fn denominator(&self) -> &BigInt {
        &self.den
    }

    #[must_use]
    pub fn is_zero(&self) -> bool {
        self.num.is_zero()
    }

    #[must_use]
    pub fn is_negative(&self) -> bool {
        self.num.is_negative()
    }

    #[must_use]
    pub fn is_positive(&self) -> bool {
        self.num.is_positive()
    }

    #[must_use]
    pub fn is_integer(&self) -> bool {
        self.den.is_one()
    }

    /// `-1`, `0` or `1`.
    #[must_use]
    pub fn signum(&self) -> i32 {
        if self.num.is_negative() {
            -1
        } else if self.num.is_zero() {
            0
        } else {
            1
        }
    }

    /// The larger of the two parts' bit lengths: the size a cost is computed from.
    #[must_use]
    pub fn bits(&self) -> usize {
        self.num.bit_length().max(self.den.bit_length())
    }

    pub fn neg(&self, work: &mut Work) -> Result<Exact, RealError> {
        work.charge(cost_linear(self.num.bit_length(), self.den.bit_length()))?;
        Ok(Exact {
            num: self.num.negated(),
            den: self.den.clone(),
        })
    }

    pub fn abs(&self, work: &mut Work) -> Result<Exact, RealError> {
        work.charge(cost_linear(self.num.bit_length(), self.den.bit_length()))?;
        Ok(Exact {
            num: self.num.abs(),
            den: self.den.clone(),
        })
    }

    /// The bound of `a/b ± c/d`: three products, a gcd and two divisions on
    /// parts of the sizes those products have.
    fn cost_add(&self, other: &Exact) -> u64 {
        let (a, b) = (self.num.bit_length(), self.den.bit_length());
        let (c, d) = (other.num.bit_length(), other.den.bit_length());
        let num_bits = a
            .saturating_add(d)
            .max(c.saturating_add(b))
            .saturating_add(1);
        let den_bits = b.saturating_add(d);
        cost_mul(a, d)
            .saturating_add(cost_mul(c, b))
            .saturating_add(cost_mul(b, d))
            .saturating_add(cost_linear(num_bits, den_bits))
            .saturating_add(cost_gcd(num_bits, den_bits))
            .saturating_add(cost_div_any(num_bits))
            .saturating_add(cost_div_any(den_bits))
    }

    fn add_or_sub(
        &self,
        other: &Exact,
        subtract: bool,
        work: &mut Work,
    ) -> Result<Exact, RealError> {
        work.charge(self.cost_add(other))?;
        let combine = |x: &BigInt, y: &BigInt| if subtract { x.sub(y) } else { x.add(y) };
        let (num, den) = if self.den == other.den {
            (combine(&self.num, &other.num), self.den.clone())
        } else {
            (
                combine(&self.num.mul(&other.den), &other.num.mul(&self.den)),
                self.den.mul(&other.den),
            )
        };
        let (num, den) = reduce(num, den)?;
        check_size(&num, &den)?;
        Ok(Exact { num, den })
    }

    pub fn add(&self, other: &Exact, work: &mut Work) -> Result<Exact, RealError> {
        self.add_or_sub(other, false, work)
    }

    pub fn sub(&self, other: &Exact, work: &mut Work) -> Result<Exact, RealError> {
        self.add_or_sub(other, true, work)
    }

    /// `(a/b)·(c/d)` with the cross gcds taken first, so that the parts
    /// multiplied are already coprime and the result needs no further
    /// reduction: `g1 = gcd(a, d)`, `g2 = gcd(c, b)`, result
    /// `(a/g1)(c/g2) / ((b/g2)(d/g1))`.
    fn product(
        a: &BigInt,
        b: &BigInt,
        c: &BigInt,
        d: &BigInt,
        work: &mut Work,
    ) -> Result<Exact, RealError> {
        let (ab, bb, cb, db) = (
            a.bit_length(),
            b.bit_length(),
            c.bit_length(),
            d.bit_length(),
        );
        work.charge(
            cost_gcd(ab, db)
                .saturating_add(cost_gcd(cb, bb))
                .saturating_add(cost_div_any(ab))
                .saturating_add(cost_div_any(bb))
                .saturating_add(cost_div_any(cb))
                .saturating_add(cost_div_any(db))
                .saturating_add(cost_mul(ab, cb))
                .saturating_add(cost_mul(bb, db)),
        )?;
        if a.is_zero() || c.is_zero() {
            return Ok(Exact::zero());
        }
        let quotient = |x: &BigInt, g: &BigInt| -> Result<BigInt, RealError> {
            Ok(x.div_rem(g)
                .ok_or_else(|| RealError::internal("gcd of non-zero parts is zero"))?
                .0)
        };
        let g1 = a.gcd(d);
        let g2 = c.gcd(b);
        let num = quotient(a, &g1)?.mul(&quotient(c, &g2)?);
        let den = quotient(b, &g2)?.mul(&quotient(d, &g1)?);
        let (num, den) = if den.is_negative() {
            (num.negated(), den.negated())
        } else {
            (num, den)
        };
        check_size(&num, &den)?;
        Ok(Exact { num, den })
    }

    pub fn mul(&self, other: &Exact, work: &mut Work) -> Result<Exact, RealError> {
        Exact::product(&self.num, &self.den, &other.num, &other.den, work)
    }

    pub fn div(&self, other: &Exact, work: &mut Work) -> Result<Exact, RealError> {
        if other.is_zero() {
            return Err(RealError::DivisionByZero {
                function: Function::Divide,
                arguments: vec![self.clone(), other.clone()],
            });
        }
        Exact::product(&self.num, &self.den, &other.den, &other.num, work)
    }

    /// The order of the two values: the signs first, then the cross products.
    pub fn compare(&self, other: &Exact, work: &mut Work) -> Result<Ordering, RealError> {
        let (a, b) = (self.num.bit_length(), self.den.bit_length());
        let (c, d) = (other.num.bit_length(), other.den.bit_length());
        work.charge(
            cost_mul(a, d)
                .saturating_add(cost_mul(c, b))
                .saturating_add(cost_linear(a.saturating_add(d), c.saturating_add(b))),
        )?;
        let by_sign = self.signum().cmp(&other.signum());
        if by_sign != Ordering::Equal || self.is_zero() {
            return Ok(by_sign);
        }
        if self.den == other.den {
            return Ok(self.num.compare(&other.num));
        }
        Ok(self.num.mul(&other.den).compare(&other.num.mul(&self.den)))
    }

    pub fn min(&self, other: &Exact, work: &mut Work) -> Result<Exact, RealError> {
        Ok(match self.compare(other, work)? {
            Ordering::Greater => other.clone(),
            Ordering::Less | Ordering::Equal => self.clone(),
        })
    }

    pub fn max(&self, other: &Exact, work: &mut Work) -> Result<Exact, RealError> {
        Ok(match self.compare(other, work)? {
            Ordering::Less => other.clone(),
            Ordering::Greater | Ordering::Equal => self.clone(),
        })
    }

    /// `floor(num / den)` as an integer.
    fn floor_integer(num: &BigInt, den: &BigInt) -> Result<BigInt, RealError> {
        let (quotient, remainder) = num
            .div_rem(den)
            .ok_or_else(|| RealError::internal("a zero denominator"))?;
        if remainder.is_negative() {
            return Ok(quotient.sub(&BigInt::one()));
        }
        Ok(quotient)
    }

    pub fn floor(&self, work: &mut Work) -> Result<Exact, RealError> {
        work.charge(cost_div(self.num.bit_length(), self.den.bit_length()))?;
        Exact::integer(Exact::floor_integer(&self.num, &self.den)?)
    }

    pub fn ceil(&self, work: &mut Work) -> Result<Exact, RealError> {
        work.charge(cost_div(self.num.bit_length(), self.den.bit_length()))?;
        let below = Exact::floor_integer(&self.num.negated(), &self.den)?;
        Exact::integer(below.negated())
    }

    /// `round(x) = floor(x + 1/2) = floor((2·num + den) / (2·den))` (SPEC 3).
    pub fn round(&self, work: &mut Work) -> Result<Exact, RealError> {
        let n = self.num.bit_length().saturating_add(2);
        let d = self.den.bit_length().saturating_add(1);
        work.charge(cost_linear(n, d).saturating_add(cost_div(n, d)))?;
        let twice_den = self.den.shl(1);
        let shifted = self.num.shl(1).add(&self.den);
        Exact::integer(Exact::floor_integer(&shifted, &twice_den)?)
    }

    /// `x ^ n` for an integer `n`, exact (SPEC 3): `0 ^ 0 = 1`, `0 ^ -n` is a
    /// division by zero. A result beyond the size cap is refused before it
    /// is computed when its size is certain from the operands', and after
    /// otherwise.
    pub fn pow_integer(&self, exponent: &BigInt, work: &mut Work) -> Result<Exact, RealError> {
        work.charge(cost_linear(exponent.bit_length(), 0))?;
        if exponent.is_zero() {
            return Ok(Exact::one());
        }
        if self.is_zero() {
            if exponent.is_negative() {
                return Err(RealError::DivisionByZero {
                    function: Function::Pow,
                    arguments: vec![self.clone(), Exact::integer(exponent.clone())?],
                });
            }
            return Ok(Exact::zero());
        }
        let odd = exponent.is_odd();
        if self.num.abs().is_one() && self.den.is_one() {
            return Ok(if self.is_negative() && odd {
                Exact::from_i64(-1)
            } else {
                Exact::one()
            });
        }
        let too_large = RealError::ValueSize {
            max_bits: MAX_EXACT_BITS,
        };
        // |num| >= 2 or den >= 2, so the result has at least |n| + 1 bits
        // in one part: an exponent above the cap is refused here, before
        // it is converted to a machine integer.
        let n = exponent
            .abs()
            .to_u64()
            .and_then(|n| usize::try_from(n).ok())
            .filter(|&n| n <= MAX_EXACT_BITS)
            .ok_or(too_large.clone())?;
        // bits(a^n) >= (bits(a) - 1)·n + 1.
        let lower = |bits: usize| bits.saturating_sub(1).saturating_mul(n).saturating_add(1);
        if lower(self.num.bit_length()) > MAX_EXACT_BITS
            || lower(self.den.bit_length()) > MAX_EXACT_BITS
        {
            return Err(too_large);
        }
        work.charge(
            cost_pow(self.num.bit_length(), n).saturating_add(cost_pow(self.den.bit_length(), n)),
        )?;
        let (num, den) = (self.num.pow(n), self.den.pow(n));
        // Powers of coprime parts are coprime: no reduction is needed.
        let (num, den) = if exponent.is_negative() {
            if num.is_negative() {
                (den.negated(), num.negated())
            } else {
                (den, num)
            }
        } else {
            (num, den)
        };
        check_size(&num, &den)?;
        Ok(Exact { num, den })
    }

    /// `x · 2^k`, exact.
    pub fn mul_pow2(&self, k: i64, work: &mut Work) -> Result<Exact, RealError> {
        let shift = usize::try_from(k.unsigned_abs()).unwrap_or(usize::MAX);
        if shift > MAX_EXACT_BITS.saturating_mul(2) {
            return Err(RealError::ValueSize {
                max_bits: MAX_EXACT_BITS,
            });
        }
        let two_k = BigInt::one().shl(shift);
        if k >= 0 {
            Exact::product(&self.num, &self.den, &two_k, &BigInt::one(), work)
        } else {
            Exact::product(&self.num, &self.den, &BigInt::one(), &two_k, work)
        }
    }
}
