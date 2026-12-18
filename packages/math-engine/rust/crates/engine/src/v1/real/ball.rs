//! Balls on big-integer fixed point: the rigorous arithmetic the rounded
//! functions are evaluated in.
//!
//! # What a ball means
//!
//! A [`Ball`] `(m, r, p)` (midpoint `m`, radius `r >= 0`, both integers, and
//! a precision `p` in bits) stands for the closed interval
//! `[(m − r)·2^−p, (m + r)·2^−p]`. Its one invariant, which every operation
//! below preserves, is the *containment property*: if each operand's ball
//! contains the true value of that operand, the result's ball contains the
//! true value of the result. A ball built from an exact value contains it by
//! construction; so, by induction over a computation, the final ball contains
//! the true value of the function, whatever rounding happened on the way.
//! Ziv's loop (`ziv.rs`) only accepts a rounding that holds for both ends of
//! that ball.
//!
//! Units below are `ulp = 2^−p`. `X`, `Y` are the true values, written
//! `X = (m_x + δ_x)·ulp` with `|δ_x| <= r_x`. Integer division truncates toward
//! zero and a right shift rounds toward −∞; either way the computed midpoint
//! is within *less than one* ulp of the exact quotient it approximates. Each
//! derivation ends with the radius the operation returns; `⌊·⌋` is what the
//! code computes, and `⌊a⌋ + 1 > a` is the step that turns a real bound into
//! an integer one.
//!
//! Every operation charges its integer steps to the [`Work`] budget.
//!
//! # Small radii
//!
//! Radii are almost always a few ulps, so the sums, products by a
//! midpoint's size and quotients that bound them are done on `u128` when both
//! radii fit in a `u64`, with every step checked (an overflow takes the
//! big-integer path instead). A product `|m|·r / 2^p` is then bounded through
//! `|m| < 2^bits(m)`: by `up(r, bits(m) − p)`, where `up(r, e)` is `r·2^e`
//! for `e >= 0` and `⌊r/2^−e⌋ + 1` for `e < 0`, an integer at least `r·2^e`.
//! The bound is at most twice the exact one: one bit of radius, which the
//! guard bits absorb. Each such step is charged one unit.

use std::cmp::Ordering;

use crate::numeric::bigint::BigInt;

use super::error::{Fail, RealError, Step};
use super::exact::Exact;
use super::int;
use super::work::Work;

/// A rigorous enclosure of a real number on fixed point.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Ball {
    mid: BigInt,
    rad: BigInt,
    prec: usize,
}

/// `up(r, e)`: an integer at least `r·2^e` (`e` may be negative), on `u128`;
/// `None` on overflow.
fn up(r: u128, e: i64) -> Option<u128> {
    if e >= 0 {
        let shift = u32::try_from(e).ok()?;
        if shift >= 128 || r.leading_zeros() <= shift {
            return if r == 0 { Some(0) } else { None };
        }
        r.checked_shl(shift)
    } else {
        let shift = u32::try_from(e.unsigned_abs()).ok()?;
        let floor = if shift >= 128 {
            0
        } else {
            r.checked_shr(shift)?
        };
        floor.checked_add(1)
    }
}

/// The radius as a `u128` when it fits in a `u64` (so that sums and
/// products of two of them cannot overflow a `u128`).
fn small(r: &BigInt) -> Option<u128> {
    r.to_u64().map(u128::from)
}

/// A `u128` radius back as an integer; `None` if it does not fit a `u64`.
fn radius_of(r: u128) -> Option<BigInt> {
    u64::try_from(r).ok().map(BigInt::from_u64)
}

fn same_prec(a: &Ball, b: &Ball) -> Result<usize, RealError> {
    if a.prec != b.prec {
        return Err(RealError::internal(
            "balls of different precisions combined",
        ));
    }
    Ok(a.prec)
}

/// `1` when there is no bound (both radii were zero, so the operation's only
/// error is the truncation of the midpoint), else `⌊bound⌋ + 2`: see each
/// derivation.
fn radius_after_truncation(
    work: &mut Work,
    floor_of_bound: Option<BigInt>,
) -> Result<BigInt, RealError> {
    match floor_of_bound {
        None => Ok(BigInt::one()),
        Some(floor) => int::add(&floor, &BigInt::from_u64(2), work),
    }
}

impl Ball {
    /// A ball from its parts. `rad` must not be negative.
    pub fn from_parts(mid: BigInt, rad: BigInt, prec: usize) -> Result<Ball, RealError> {
        if rad.is_negative() {
            return Err(RealError::internal("a ball with a negative radius"));
        }
        Ok(Ball { mid, rad, prec })
    }

    #[must_use]
    pub fn mid(&self) -> &BigInt {
        &self.mid
    }

    #[must_use]
    pub fn rad(&self) -> &BigInt {
        &self.rad
    }

    #[must_use]
    pub fn prec(&self) -> usize {
        self.prec
    }

    /// The integer `n`, exactly: `m = n·2^p`, `r = 0`.
    pub fn integer(n: &BigInt, prec: usize, work: &mut Work) -> Result<Ball, RealError> {
        Ok(Ball {
            mid: int::shl(n, prec, work)?,
            rad: BigInt::zero(),
            prec,
        })
    }

    /// One.
    pub fn one(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
        Ball::integer(&BigInt::one(), prec, work)
    }

    /// `num / den`, `den > 0`: `m = trunc(num·2^p / den)`, within less than
    /// one ulp of the value, so `r = 1`, or `r = 0` when the division is exact.
    pub fn ratio(
        num: &BigInt,
        den: &BigInt,
        prec: usize,
        work: &mut Work,
    ) -> Result<Ball, RealError> {
        if !den.is_positive() {
            return Err(RealError::internal(
                "a ball of a fraction with a denominator that is not positive",
            ));
        }
        let scaled = int::shl(num, prec, work)?;
        let (mid, remainder) = int::div_rem(&scaled, den, work)?;
        let rad = if remainder.is_zero() {
            BigInt::zero()
        } else {
            BigInt::one()
        };
        Ok(Ball { mid, rad, prec })
    }

    /// An exact value.
    pub fn exact(x: &Exact, prec: usize, work: &mut Work) -> Result<Ball, RealError> {
        Ball::ratio(x.numerator(), x.denominator(), prec, work)
    }

    /// `sqrt(n)` of a non-negative integer: `m = ⌊sqrt(n·2^2p)⌋ = ⌊sqrt(n)·2^p⌋`,
    /// within one ulp: `r = 1`.
    pub fn sqrt_integer(n: &BigInt, prec: usize, work: &mut Work) -> Result<Ball, RealError> {
        let scaled = int::shl(n, prec.saturating_mul(2), work)?;
        Ok(Ball {
            mid: int::sqrt_floor(&scaled, work)?,
            rad: BigInt::one(),
            prec,
        })
    }

    /// Widens the ball by `extra` ulps: for a bound the caller proved (a
    /// series' tail).
    pub fn widen(&self, extra: &BigInt, work: &mut Work) -> Result<Ball, RealError> {
        Ok(Ball {
            mid: self.mid.clone(),
            rad: int::add(&self.rad, &extra.abs(), work)?,
            prec: self.prec,
        })
    }

    /// `|m| + r`: no value of the ball exceeds it in magnitude (in ulps).
    pub fn mag_upper(&self, work: &mut Work) -> Result<BigInt, RealError> {
        int::add(&self.mid.abs(), &self.rad, work)
    }

    /// `max(|m| − r, 0)`: no value of the ball is below it in magnitude.
    pub fn mag_lower(&self, work: &mut Work) -> Result<BigInt, RealError> {
        let lower = int::sub(&self.mid.abs(), &self.rad, work)?;
        Ok(if lower.is_negative() {
            BigInt::zero()
        } else {
            lower
        })
    }

    /// Every value of the ball is positive: `m − r > 0`.
    pub fn is_positive(&self, work: &mut Work) -> Result<bool, RealError> {
        Ok(int::compare(&self.mid, &self.rad, work)? == Ordering::Greater)
    }

    /// Every value of the ball is negative: `m + r < 0`.
    pub fn is_negative(&self, work: &mut Work) -> Result<bool, RealError> {
        Ok(int::compare(&self.mid.negated(), &self.rad, work)? == Ordering::Greater)
    }

    /// The ball contains zero: neither of the above.
    pub fn contains_zero(&self, work: &mut Work) -> Result<bool, RealError> {
        Ok(!self.is_positive(work)? && !self.is_negative(work)?)
    }

    /// The bits the radius leaves exact, `bits(|m|) − bits(r)`: about the
    /// number of correct leading bits of the midpoint. Large when `r = 0`.
    #[must_use]
    pub fn rel_bits(&self) -> i64 {
        if self.rad.is_zero() {
            return i64::MAX / 2;
        }
        int::i64_of(self.mid.bit_length()).saturating_sub(int::i64_of(self.rad.bit_length()))
    }

    /// The integer nearest the midpoint's value, ties up: `⌊(m + 2^(p−1)) / 2^p⌋`.
    pub fn nearest_integer(&self, work: &mut Work) -> Result<BigInt, RealError> {
        if self.prec == 0 {
            return Ok(self.mid.clone());
        }
        let half = int::shl(&BigInt::one(), self.prec.saturating_sub(1), work)?;
        int::shr(&int::add(&self.mid, &half, work)?, self.prec, work)
    }

    /// `X + Y`: `m = m_x + m_y`, `r = r_x + r_y`. Exact: no rounding.
    pub fn add(&self, other: &Ball, work: &mut Work) -> Result<Ball, RealError> {
        let prec = same_prec(self, other)?;
        Ok(Ball {
            mid: int::add(&self.mid, &other.mid, work)?,
            rad: Ball::sum_of_radii(self, other, work)?,
            prec,
        })
    }

    /// `r_x + r_y`, on `u128` when both are small.
    fn sum_of_radii(a: &Ball, b: &Ball, work: &mut Work) -> Result<BigInt, RealError> {
        if let (Some(x), Some(y)) = (small(&a.rad), small(&b.rad))
            && let Some(sum) = x.checked_add(y).and_then(radius_of)
        {
            work.charge(1)?;
            return Ok(sum);
        }
        int::add(&a.rad, &b.rad, work)
    }

    /// `X − Y`: as for the sum.
    pub fn sub(&self, other: &Ball, work: &mut Work) -> Result<Ball, RealError> {
        let prec = same_prec(self, other)?;
        Ok(Ball {
            mid: int::sub(&self.mid, &other.mid, work)?,
            rad: Ball::sum_of_radii(self, other, work)?,
            prec,
        })
    }

    /// `−X`, exact.
    #[must_use]
    pub fn neg(&self) -> Ball {
        Ball {
            mid: self.mid.negated(),
            rad: self.rad.clone(),
            prec: self.prec,
        }
    }

    /// `X·Y`.
    ///
    /// In ulps, `X·Y/ulp = (m_x + δ_x)(m_y + δ_y)/2^p`, which differs from
    /// `m_x·m_y/2^p` by at most `E/2^p`, `E = |m_x|·r_y + |m_y|·r_x + r_x·r_y`.
    /// The midpoint `m = ⌊m_x·m_y / 2^p⌋` is within one more ulp of
    /// `m_x·m_y/2^p`. So `|X·Y/ulp − m| < E/2^p + 1 <= ⌊E/2^p⌋ + 2`:
    /// `r = ⌊E/2^p⌋ + 2`, or `r = 1` when both radii are zero (`E = 0`).
    pub fn mul(&self, other: &Ball, work: &mut Work) -> Result<Ball, RealError> {
        let prec = same_prec(self, other)?;
        let product = int::mul(&self.mid, &other.mid, work)?;
        let mid = int::shr(&product, prec, work)?;
        if let Some(rad) = self.mul_radius_small(other) {
            work.charge(1)?;
            return Ok(Ball { mid, rad, prec });
        }
        let bound = if self.rad.is_zero() && other.rad.is_zero() {
            None
        } else {
            let a = int::mul(&self.mid.abs(), &other.rad, work)?;
            let b = int::mul(&other.mid.abs(), &self.rad, work)?;
            let c = int::mul(&self.rad, &other.rad, work)?;
            let e = int::add(&int::add(&a, &b, work)?, &c, work)?;
            Some(int::shr(&e, prec, work)?)
        };
        Ok(Ball {
            mid,
            rad: radius_after_truncation(work, bound)?,
            prec,
        })
    }

    /// The radius of [`Ball::mul`] on `u128`: each of the three terms of
    /// `E/2^p` bounded by `up` (`|m_x|·r_y/2^p <= up(r_y, bits(m_x) − p)`, and
    /// `r_x·r_y/2^p <= up(r_x·r_y, −p)`), each at least its term, plus one ulp
    /// for the truncation: `r = t_1 + t_2 + t_3 + 1 > E/2^p + 1`.
    fn mul_radius_small(&self, other: &Ball) -> Option<BigInt> {
        let (rx, ry) = (small(&self.rad)?, small(&other.rad)?);
        if rx == 0 && ry == 0 {
            return Some(BigInt::one());
        }
        let p = int::i64_of(self.prec);
        let t1 = up(ry, int::i64_of(self.mid.bit_length()).saturating_sub(p))?;
        let t2 = up(rx, int::i64_of(other.mid.bit_length()).saturating_sub(p))?;
        let t3 = up(rx.checked_mul(ry)?, p.saturating_neg())?;
        radius_of(t1.checked_add(t2)?.checked_add(t3)?.checked_add(1)?)
    }

    /// `X·k` for an integer `k`: `m = m_x·k`, `r = r_x·|k|`. Exact.
    pub fn mul_int(&self, k: &BigInt, work: &mut Work) -> Result<Ball, RealError> {
        Ok(Ball {
            mid: int::mul(&self.mid, k, work)?,
            rad: int::mul(&self.rad, &k.abs(), work)?,
            prec: self.prec,
        })
    }

    /// `X / k` for a non-zero integer `k`.
    ///
    /// `X/(k·ulp) = (m_x + δ_x)/k` is within `r_x/|k|` of `m_x/k`, and
    /// `m = trunc(m_x/k)` within less than one ulp of that: `|X/(k·ulp) − m|
    /// < r_x/|k| + 1 <= ⌊r_x/|k|⌋ + 2`. `r = ⌊r_x/|k|⌋ + 2`, or `1` when
    /// `r_x = 0`.
    pub fn div_int(&self, k: &BigInt, work: &mut Work) -> Result<Ball, RealError> {
        if k.is_zero() {
            return Err(RealError::internal("a ball divided by the integer zero"));
        }
        let mid = match k.abs().to_u64() {
            Some(word) => int::div_word(&self.mid, word, k.is_negative(), work)?,
            None => int::div(&self.mid, k, work)?,
        };
        if let (Some(r), Some(divisor)) = (small(&self.rad), k.abs().to_u64()) {
            work.charge(1)?;
            let rad = if r == 0 {
                Some(1)
            } else {
                r.checked_div(u128::from(divisor))
                    .and_then(|q| q.checked_add(2))
            };
            if let Some(rad) = rad.and_then(radius_of) {
                return Ok(Ball {
                    mid,
                    rad,
                    prec: self.prec,
                });
            }
        }
        let bound = if self.rad.is_zero() {
            None
        } else {
            Some(int::div(&self.rad, &k.abs(), work)?)
        };
        Ok(Ball {
            mid,
            rad: radius_after_truncation(work, bound)?,
            prec: self.prec,
        })
    }

    /// `X · a/b` for integers `a` and `b > 0`.
    ///
    /// As for [`Ball::div_int`] with `m = trunc(m_x·a/b)`: the radius
    /// contributes `r_x·|a|/b`, the truncation less than one ulp.
    /// `r = ⌊r_x·|a|/b⌋ + 2`, or `1` when `r_x = 0`.
    pub fn mul_ratio(&self, a: &BigInt, b: &BigInt, work: &mut Work) -> Result<Ball, RealError> {
        if !b.is_positive() {
            return Err(RealError::internal(
                "a ball multiplied by a fraction with a denominator that is not positive",
            ));
        }
        let mid = int::div(&int::mul(&self.mid, a, work)?, b, work)?;
        let bound = if self.rad.is_zero() {
            None
        } else {
            Some(int::div(&int::mul(&self.rad, &a.abs(), work)?, b, work)?)
        };
        Ok(Ball {
            mid,
            rad: radius_after_truncation(work, bound)?,
            prec: self.prec,
        })
    }

    /// `X / Y`, for a `Y` whose ball excludes zero (`|m_y| > r_y`); otherwise
    /// the quotient is unbounded at this precision and the step is
    /// [`Fail::Imprecise`].
    ///
    /// In ulps the quotient is `2^p·(m_x + δ_x)/(m_y + δ_y)`, and
    ///
    /// `|(m_x + δ_x)/(m_y + δ_y) − m_x/m_y| = |δ_x·m_y − m_x·δ_y| / (|m_y|·|m_y + δ_y|)
    ///   <= (r_x·|m_y| + |m_x|·r_y) / (|m_y|·(|m_y| − r_y))`.
    ///
    /// With `E = (r_x·|m_y| + |m_x|·r_y)·2^p` and `D = |m_y|·(|m_y| − r_y) > 0`,
    /// and `m = trunc(m_x·2^p / m_y)` within less than one ulp of
    /// `2^p·m_x/m_y`: `r = ⌊E/D⌋ + 2`, or `1` when both radii are zero.
    pub fn div(&self, other: &Ball, work: &mut Work) -> Step<Ball> {
        let prec = same_prec(self, other)?;
        let divisor = other.mid.abs();
        let margin = int::sub(&divisor, &other.rad, work)?;
        if !margin.is_positive() {
            return Err(Fail::Imprecise);
        }
        let scaled = int::shl(&self.mid, prec, work)?;
        let mid = int::div(&scaled, &other.mid, work)?;
        if let Some(rad) = self.div_radius_small(other) {
            work.charge(1)?;
            return Ok(Ball { mid, rad, prec });
        }
        let bound = if self.rad.is_zero() && other.rad.is_zero() {
            None
        } else {
            let a = int::mul(&self.rad, &divisor, work)?;
            let b = int::mul(&self.mid.abs(), &other.rad, work)?;
            let e = int::shl(&int::add(&a, &b, work)?, prec, work)?;
            let d = int::mul(&divisor, &margin, work)?;
            Some(int::div(&e, &d, work)?)
        };
        Ok(Ball {
            mid,
            rad: radius_after_truncation(work, bound)?,
            prec,
        })
    }

    /// `sqrt(X)`, for a ball of positive values (`m_x − r_x > 0`); otherwise
    /// [`Fail::Imprecise`].
    ///
    /// In ulps the root is `sqrt((m_x + δ_x)·2^p)`. Its distance to
    /// `sqrt(m_x·2^p)` is `|δ_x|·2^p / (sqrt((m_x+δ_x)·2^p) + sqrt(m_x·2^p))
    /// <= r_x·2^p / (2·L)` with `L = ⌊sqrt((m_x − r_x)·2^p)⌋`, which is at most
    /// either root (and must be at least 1, else `Imprecise`). The midpoint
    /// `m = ⌊sqrt(m_x·2^p)⌋` is within less than one ulp of `sqrt(m_x·2^p)`.
    /// `r = ⌊r_x·2^p / (2L)⌋ + 2`, or `1` when `r_x = 0`.
    pub fn sqrt(&self, work: &mut Work) -> Step<Ball> {
        if !self.is_positive(work)? {
            return Err(Fail::Imprecise);
        }
        let prec = self.prec;
        let mid = int::sqrt_floor(&int::shl(&self.mid, prec, work)?, work)?;
        if let Some(rad) = self.sqrt_radius_small(work)? {
            return Ok(Ball { mid, rad, prec });
        }
        let bound = if self.rad.is_zero() {
            None
        } else {
            let low = int::sub(&self.mid, &self.rad, work)?;
            let root_low = int::sqrt_floor(&int::shl(&low, prec, work)?, work)?;
            if root_low.is_zero() {
                return Err(Fail::Imprecise);
            }
            let e = int::shl(&self.rad, prec, work)?;
            Some(int::div(&e, &int::shl(&root_low, 1, work)?, work)?)
        };
        Ok(Ball {
            mid,
            rad: radius_after_truncation(work, bound)?,
            prec,
        })
    }

    /// The radius of [`Ball::sqrt`] without a second square root: with
    /// `low = m_x − r_x` and `b = bits(low) + p`, `low·2^p >= 2^(b−1)`, so
    /// `L = ⌊sqrt(low·2^p)⌋ >= 2^⌊(b−1)/2⌋`, and `r_x·2^p/(2L) <= r_x·2^(p − 1 −
    /// ⌊(b−1)/2⌋)`, bounded by `up`; one more ulp for the truncation.
    fn sqrt_radius_small(&self, work: &mut Work) -> Result<Option<BigInt>, RealError> {
        let Some(r) = small(&self.rad) else {
            return Ok(None);
        };
        if r == 0 {
            return Ok(Some(BigInt::one()));
        }
        work.charge(1)?;
        let low = int::sub(&self.mid, &self.rad, work)?;
        let b = int::i64_of(low.bit_length()).saturating_add(int::i64_of(self.prec));
        let half = b.saturating_sub(1).checked_div_euclid(2).unwrap_or(0);
        let e = int::i64_of(self.prec)
            .saturating_sub(1)
            .saturating_sub(half);
        Ok(up(r, e)
            .and_then(|bound| bound.checked_add(1))
            .and_then(radius_of))
    }

    /// The radius of [`Ball::div`] on `u128`, when the divisor's radius is at
    /// most a quarter of its midpoint (`bits(r_y) <= bits(m_y) − 3`). Then
    /// `|m_y| >= 2^(bits(m_y)−1)` and `|m_y| − r_y >= 2^(bits(m_y)−2)`, and the
    /// two terms of `E/D` are bounded:
    /// `r_x·2^p/(|m_y| − r_y) <= up(r_x, p − bits(m_y) + 2)` and
    /// `|m_x|·r_y·2^p/(|m_y|·(|m_y| − r_y)) <= up(r_y, bits(m_x) + p − 2·bits(m_y) + 3)`;
    /// one more ulp for the truncation.
    fn div_radius_small(&self, other: &Ball) -> Option<BigInt> {
        let (rx, ry) = (small(&self.rad)?, small(&other.rad)?);
        if rx == 0 && ry == 0 {
            return Some(BigInt::one());
        }
        let by = int::i64_of(other.mid.bit_length());
        let bry = i64::from(u128::BITS.saturating_sub(ry.leading_zeros()));
        if bry > by.saturating_sub(3) {
            return None;
        }
        let p = int::i64_of(self.prec);
        let bx = int::i64_of(self.mid.bit_length());
        let t1 = up(rx, p.saturating_sub(by).saturating_add(2))?;
        let t2 = up(
            ry,
            bx.saturating_add(p)
                .saturating_sub(by.saturating_mul(2))
                .saturating_add(3),
        )?;
        radius_of(t1.checked_add(t2)?.checked_add(1)?)
    }

    /// `X / 2^s` at the same precision.
    ///
    /// `m = ⌊m_x / 2^s⌋` is within less than one ulp of `m_x/2^s`, the radius
    /// contributes `r_x/2^s < ⌊r_x/2^s⌋ + 1`: `r = ⌊r_x/2^s⌋ + 2`, or `1` when
    /// `r_x = 0`.
    pub fn scale_down(&self, s: usize, work: &mut Work) -> Result<Ball, RealError> {
        if s == 0 {
            return Ok(self.clone());
        }
        let mid = int::shr(&self.mid, s, work)?;
        if let Some(r) = small(&self.rad) {
            work.charge(1)?;
            let shift = u32::try_from(s).unwrap_or(u32::MAX);
            let rad = if r == 0 {
                Some(1)
            } else {
                r.checked_shr(shift).unwrap_or(0).checked_add(2)
            };
            if let Some(rad) = rad.and_then(radius_of) {
                return Ok(Ball {
                    mid,
                    rad,
                    prec: self.prec,
                });
            }
        }
        let bound = if self.rad.is_zero() {
            None
        } else {
            Some(int::shr(&self.rad, s, work)?)
        };
        Ok(Ball {
            mid,
            rad: radius_after_truncation(work, bound)?,
            prec: self.prec,
        })
    }

    /// `X · 2^s` at the same precision: both parts shifted. Exact.
    pub fn scale_up(&self, s: usize, work: &mut Work) -> Result<Ball, RealError> {
        Ok(Ball {
            mid: int::shl(&self.mid, s, work)?,
            rad: int::shl(&self.rad, s, work)?,
            prec: self.prec,
        })
    }

    /// The same value at precision `q`. Raising the precision shifts both
    /// parts left and is exact. Lowering it by `d` bits is
    /// [`Ball::scale_down`] by `d` with the precision relabelled, and has
    /// the same radius: `⌊r/2^d⌋ + 2`, or `1`.
    pub fn with_prec(&self, q: usize, work: &mut Work) -> Result<Ball, RealError> {
        match q.cmp(&self.prec) {
            Ordering::Equal => Ok(self.clone()),
            Ordering::Greater => {
                let d = q.saturating_sub(self.prec);
                let up = self.scale_up(d, work)?;
                Ok(Ball { prec: q, ..up })
            }
            Ordering::Less => {
                let d = self.prec.saturating_sub(q);
                let down = self.scale_down(d, work)?;
                Ok(Ball { prec: q, ..down })
            }
        }
    }

    /// The ball's two ends, `m − r` and `m + r`, in ulps.
    pub fn ends(&self, work: &mut Work) -> Result<(BigInt, BigInt), RealError> {
        Ok((
            int::sub(&self.mid, &self.rad, work)?,
            int::add(&self.mid, &self.rad, work)?,
        ))
    }
}
