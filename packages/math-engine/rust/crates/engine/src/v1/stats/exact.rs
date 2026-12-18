//! The rational values of Student's t: for an even integer `ν = 2m` the
//! distribution function is algebraic in `t`,
//!
//! `H(t) = ½ I_y(½, m) = ½·(t/s)·Σ_(k<m) (½)_k/k!·(ν/s²)^k`, `s = √(ν + t²)`
//!
//! (the finite form of `I_y(½, m) = √y Σ_(k<m) (½)_k/k! (1 − y)^k`, DLMF
//! 8.17.5 with `b = m` an integer, and `y = t²/s²`), so `H(t)` is rational
//! exactly when `ν + t²` is the square of a rational (for `t ≠ 0`, `t/s`
//! irrational and the sum a positive rational make an irrational product).
//! Then it is computed here with exact fractions. This is what makes a CDF
//! like `P(T <= 7/4) = 8/9` at `ν = 2` exact, and what decides a quantile that
//! falls exactly on a rounding boundary, which no enclosure can.
//!
//! For `ν = 1`, `P(T <= t) = ½ + atan(t)/π` is rational only at `t ∈ {0, ±1}`
//! (Niven's theorem: `atan(t)/π` rational with `t` rational needs `t ∈ {0,
//! ±1}`); those are taken out in `mod.rs`. For other `ν` this module claims
//! nothing (see the module documentation of `mod.rs`).

use crate::numeric::bigint::BigInt;
use crate::v1::real::{Exact, RealError, Work, int};

use super::util::{Pos, big, index};

/// The largest `m = ν/2` evaluated exactly: the value's parts grow by
/// `bits(s²) + 2` per term, so a larger `m` exceeds the size of an exact value
/// (2^16384) for any `s`.
const MAX_HALF_NU: usize = 4096;

/// `H(t)` exactly when `ν` is an even integer, `ν + t²` is a rational square
/// and the value fits an exact value; `None` otherwise.
pub(super) fn exact_h(nu: &Pos, t: &Pos, work: &mut Work) -> Result<Option<Exact>, RealError> {
    if !nu.den.is_one() || nu.num.is_odd() {
        return Ok(None);
    }
    let Some(m) = int::shr(&nu.num, 1, work)?
        .to_u64()
        .and_then(|m| usize::try_from(m).ok())
        .filter(|&m| (1..=MAX_HALF_NU).contains(&m))
    else {
        return Ok(None);
    };
    // ν + t² = (vn·td² + tn²)/td²: a rational square exactly when the
    // numerator is a perfect square (td² is one).
    let td2 = int::mul(&t.den, &t.den, work)?;
    let tn2 = int::mul(&t.num, &t.num, work)?;
    let n = int::add(&int::mul(&nu.num, &td2, work)?, &tn2, work)?;
    let s = int::sqrt_floor(&n, work)?;
    if int::mul(&s, &s, work)? != n {
        return Ok(None);
    }
    let s2 = int::mul(&s, &s, work)?;
    let per_term = s2.bit_length().saturating_add(2);
    if per_term.saturating_mul(m) > crate::v1::real::MAX_EXACT_BITS {
        return Ok(None);
    }
    match sum(nu, t, &s, &s2, &td2, m, work) {
        Ok(value) => Ok(Some(value)),
        Err(RealError::ValueSize { .. }) => Ok(None),
        Err(error) => Err(error),
    }
}

/// `½·(tn/S)·Σ_(k<m) c_k z^k`, `z = A/S²`, `A = vn·td²`, `c_k = C(2k, k)/4^k`
/// (with `t/s = (tn/td)/(S/td) = tn/S`), in integers: with `C = 4S²`,
/// `c_k z^k = C(2k, k)·A^k·C^(m−1−k) / C^(m−1)`, so the sum is `N/C^(m−1)` with
/// `N = Σ_k C(2k, k)·A^k·C^(m−1−k)` by Horner's rule from the top, and the
/// value `tn·N/(2S·C^(m−1))` is reduced once. (A sum of exact fractions,
/// each reduced by a gcd, costs a hundred times more at `m = 309`.)
fn sum(
    nu: &Pos,
    t: &Pos,
    s: &BigInt,
    s2: &BigInt,
    td2: &BigInt,
    m: usize,
    work: &mut Work,
) -> Result<Exact, RealError> {
    // C(2k, k) for k < m: C(2k + 2, k + 1) = C(2k, k)·2(2k + 1)/(k + 1), exact.
    let mut central = Vec::with_capacity(m);
    let mut b = BigInt::one();
    for k in 0..m {
        central.push(b.clone());
        b = int::div(
            &int::mul(&b, &index(4, k, 2)?, work)?,
            &big(k.saturating_add(1)),
            work,
        )?;
    }
    let a = int::mul(&nu.num, td2, work)?;
    let c = int::shl(s2, 2, work)?;
    // N = Σ b_k A^k C^(m−1−k): acc ← acc·A + b_k·C^(m−1−k), from k = m − 1 down.
    let mut acc = BigInt::zero();
    let mut c_power = BigInt::one();
    for coefficient in central.iter().rev() {
        acc = int::add(
            &int::mul(&acc, &a, work)?,
            &int::mul(coefficient, &c_power, work)?,
            work,
        )?;
        c_power = int::mul(&c_power, &c, work)?;
    }
    // c_power is now C^m; the denominator needs C^(m−1).
    let c_top = int::div(&c_power, &c, work)?;
    let numerator = int::mul(&t.num, &acc, work)?;
    let denominator = int::mul(&int::shl(s, 1, work)?, &c_top, work)?;
    Exact::ratio(numerator, denominator, work)
}
