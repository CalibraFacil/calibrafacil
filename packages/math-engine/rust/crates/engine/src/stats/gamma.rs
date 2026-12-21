//! `ln R(a)`, `R(a) = Γ(a + ½)/Γ(a)`, as a ball: the normalising constant of
//! Student's t, `1/B(a, ½) = R(a)/√π` with `a = ν/2`.
//!
//! # Method
//!
//! 1. **Shift.** For `a` below `z₀ = prec/2 + 16` (measured against `prec/8`,
//!    `prec/4` and `prec` with the tangent numbers stored: the cheapest at
//!    224 bits), with
//!    `N = ⌈z₀ − a⌉` and `z = a + N`: `Γ(z) = Γ(a)·Π_(k<N) (a + k)` and
//!    `Γ(z + ½) = Γ(a + ½)·Π_(k<N) (a + k + ½)`, so `R(a) = R(z)·Π_(k<N) (a +
//!    k)/(a + k + ½)`, an identity. Each factor is the exact rational `(ν +
//!    2k)/(ν + 2k + 1)`: the product's numerator and denominator are formed
//!    as integers and its logarithm taken by `kernel::ln_ratio` (absolute
//!    accuracy, no rounding before it); when those integers would exceed
//!    2^13 bits, the product is taken in balls by `Ball::mul_ratio` instead
//!    (radius analysis in `ball.rs`). The threshold decides only the cost:
//!    measured on the coverage factors of the 1.0.0 dossier's grid, the
//!    logarithm of a quotient of two integers of more than about 8 000 bits
//!    costs more than `N` products of balls (at `ν = 8.333…`, 2^15 bits
//!    took 149k units, the balls 86k).
//! 2. **Stirling.** For real `z > 0`, `ln Γ(z) = (z − ½) ln z − z + ½ ln 2π +
//!    Σ_(k=1..K) c_k z^(1−2k) + ρ_K(z)`, `c_k = B_2k/(2k(2k−1))`, and the
//!    remainder `ρ_K(z)` is bounded in magnitude by the first neglected term
//!    `|c_(K+1)| z^(−2K−1)` (and has its sign) for every `K >= 0` (DLMF 5.11.ii;
//!    Whittaker and Watson 12.33). The difference of two such expansions at
//!    `z + ½` and `z` is
//!
//!    `ln R(z) = ½ ln z + E(z) + Σ_(k=1..K) c_k ((z + ½)^(1−2k) − z^(1−2k)) ± 2|c_(K+1)| z^(−2K−1)`,
//!
//!    the last term bounding `|ρ_K(z + ½) − ρ_K(z)|`, with
//!    `E(z) = z ln(1 + 1/(2z)) − ½ = ½ Σ_(j>=2) (−1)^(j+1) w^(j−1)/j`,
//!    `w = 1/(2z) <= 1/32`: an alternating series of decreasing terms, so the
//!    part after a term is at most the next term, which is below the power
//!    `w^(j−1)` the loop holds. Writing `E` this way (rather than `z·ln(…) −
//!    ½`) keeps its absolute accuracy without guard bits for any `z`, however
//!    large: `ν = 10^300` costs what `ν = 1000` does.
//! 3. **Coefficients.** `c_k = (−1)^(k−1) T_k / ((2k − 1)·4^k·(4^k − 1))` with
//!    `T_k` the tangent numbers (`tan x = Σ T_k x^(2k−1)/(2k−1)!`), from
//!    `B_2k = (−1)^(k−1) 2k T_k / (4^k (4^k − 1))`. The `T_k` are integers,
//!    computed exactly by Brent and Harvey's algorithm (2011, "Fast
//!    computation of Bernoulli, tangent and secant numbers", algorithm
//!    TangentNumbers): `O(K²)` additions and products by small integers, no
//!    division. The tests check them against the Bernoulli numbers.
//!
//! With `z >= prec/2 + 16` the terms `|c_k| z^(1−2k) ≈ 2(2k−2)!/(2πz)^(2k)·z`
//! decrease until `k ≈ πz`, where they are near `e^(−2πz) < 2^(−4.5·prec)`,
//! so they reach `2^−prec` long before (about 20 terms at 200 bits); the loop
//! stops on the bound, not on a count. The tangent numbers up to `T_64` are
//! stored (`tangents.rs`); beyond, they are computed.

use crate::bigint::BigInt;
use crate::real::ball::Ball;
use crate::real::error::{Fail, Step};
use crate::real::kernel;
use crate::real::{RealError, Work, int};

use super::error::internal;
use super::tangents::TANGENTS;
use super::util::{big, ceil_ratio, index, is_small};

/// The largest `K` the Stirling sum may need: far above what any precision
/// below the Ziv cap (`2^16` bits, `K ≈ 2^16/12`) asks for.
const MAX_TERMS: usize = 8192;

/// The tangent numbers `T_1 … T_n` (`tangents[k − 1] = T_k`).
pub(super) fn tangent_numbers(n: usize, work: &mut Work) -> Result<Vec<BigInt>, RealError> {
    let mut t: Vec<BigInt> = Vec::with_capacity(n);
    if n == 0 {
        return Ok(t);
    }
    t.push(BigInt::one());
    for k in 2..=n {
        let previous = t.last().cloned().unwrap_or_else(BigInt::zero);
        t.push(int::mul(&previous, &big(k.saturating_sub(1)), work)?);
    }
    for k in 2..=n {
        for j in k..=n {
            // T_j ← (j − k)·T_(j−1) + (j − k + 2)·T_j, indices from 1.
            let below = t
                .get(j.saturating_sub(2))
                .cloned()
                .ok_or_else(|| internal("a tangent number index"))?;
            let here = t
                .get(j.saturating_sub(1))
                .cloned()
                .ok_or_else(|| internal("a tangent number index"))?;
            let a = int::mul(&below, &big(j.saturating_sub(k)), work)?;
            let b = int::mul(&here, &big(j.saturating_sub(k).saturating_add(2)), work)?;
            let value = int::add(&a, &b, work)?;
            let slot = t
                .get_mut(j.saturating_sub(1))
                .ok_or_else(|| internal("a tangent number index"))?;
            *slot = value;
        }
    }
    Ok(t)
}

/// The tangent numbers computed so far and the highest-precision `ln R(a)`,
/// for one `a`; one calculation's cache, never shared.
#[derive(Clone, Debug, Default)]
pub(super) struct GammaCache {
    tangents: Vec<BigInt>,
    ln_r: Option<Ball>,
}

impl GammaCache {
    /// `T_k`: from the stored table up to `T_64`, computed beyond.
    fn tangent(&mut self, k: usize, work: &mut Work) -> Result<BigInt, RealError> {
        if k == 0 || k > MAX_TERMS {
            return Err(internal("the Stirling series did not converge"));
        }
        while self.tangents.len() < k && self.tangents.len() < TANGENTS.len() {
            let limbs = TANGENTS
                .get(self.tangents.len())
                .ok_or_else(|| internal("a tangent number index"))?;
            let mut value = BigInt::zero();
            for limb in limbs.iter() {
                value = int::add(&int::shl(&value, 64, work)?, &BigInt::from_u64(*limb), work)?;
            }
            self.tangents.push(value);
        }
        if self.tangents.len() < k {
            let n = k.max(self.tangents.len().saturating_mul(2)).min(MAX_TERMS);
            self.tangents = tangent_numbers(n, work)?;
        }
        self.tangents
            .get(k.saturating_sub(1))
            .cloned()
            .ok_or_else(|| internal("a tangent number index"))
    }

    /// `ln R(ν/2)` with absolute error below a few units of `2^−prec`, for
    /// `ν = num/den > 0`.
    pub fn ln_r(&mut self, num: &BigInt, den: &BigInt, prec: usize, work: &mut Work) -> Step<Ball> {
        if let Some(ball) = &self.ln_r
            && ball.prec() >= prec
        {
            return Ok(ball.with_prec(prec, work)?);
        }
        let value = self.compute(num, den, prec, work)?;
        self.ln_r = Some(value.clone());
        Ok(value)
    }

    fn compute(&mut self, num: &BigInt, den: &BigInt, prec: usize, work: &mut Work) -> Step<Ball> {
        let inner = prec.saturating_add(16);
        let z0 = big(shift_target(prec));
        // a = num/(2 den); N = ⌈z0 − a⌉ when a < z0.
        let two_den = int::shl(den, 1, work)?;
        let scaled = int::mul(&z0, &two_den, work)?;
        let shift = if int::compare(num, &scaled, work)?.is_lt() {
            let gap = int::sub(&scaled, num, work)?;
            let (q, r) = int::div_rem(&gap, &two_den, work)?;
            let q = if r.is_zero() {
                q
            } else {
                int::add(&q, &BigInt::one(), work)?
            };
            q.to_u64()
                .and_then(|n| usize::try_from(n).ok())
                .ok_or_else(|| Fail::Error(internal("a gamma shift beyond usize")))?
        } else {
            0
        };
        // z = a + N = (num + 2N·den)/(2 den).
        let z_num = int::add(num, &int::mul(&big(shift), &two_den, work)?, work)?;
        let z_den = two_den.clone();
        let mut total = self.stirling(&z_num, &z_den, inner, work)?;
        if shift > 0 {
            total = total.add(&shift_product_ln(num, den, shift, inner, work)?, work)?;
        }
        Ok(total.with_prec(prec, work)?)
    }

    /// `ln R(z)` for `z = zn/zd >= 16`, at precision `prec` (absolute).
    fn stirling(&mut self, zn: &BigInt, zd: &BigInt, prec: usize, work: &mut Work) -> Step<Ball> {
        let half_ln_z = super::util::ln_ratio(zn, zd, prec, work)?
            .with_prec(prec, work)?
            .scale_down(1, work)?;
        // E(z) = ½ Σ_(j>=2) (−1)^(j+1) w^(j−1)/j, w = 1/(2z) = zd/(2 zn).
        let two_zn = int::shl(zn, 1, work)?;
        let w = Ball::ratio(zd, &two_zn, prec, work)?;
        let mut power = w.clone();
        let mut e_sum = Ball::from_parts(BigInt::zero(), BigInt::zero(), prec)?;
        let mut converged = false;
        for j in 2..=prec.saturating_add(16) {
            let term = power.div_int(&big(j), work)?;
            e_sum = if j & 1 == 0 {
                e_sum.sub(&term, work)?
            } else {
                e_sum.add(&term, work)?
            };
            if is_small(&power) {
                e_sum = e_sum.widen(&power.mag_upper(work)?, work)?;
                converged = true;
                break;
            }
            power = power.mul_ratio(zd, &two_zn, work)?;
        }
        if !converged {
            return Err(Fail::Error(internal("the series of E(z) did not converge")));
        }
        let e_term = e_sum.scale_down(1, work)?;
        // Σ c_k ((z + ½)^(1−2k) − z^(1−2k)). The powers are carried with a
        // relative accuracy of `rel` bits (`Scaled`): their fixed-point
        // values fall below one ulp long before the coefficients `c_k` stop
        // growing, and a fixed-point radius times `c_k` would never shrink.
        // Each term is formed at fixed point `prec + bits(c_k)`, where the
        // product by `c_k` brings it back to an absolute error of an ulp at
        // `prec`.
        let rel = prec.saturating_add(32);
        let inv_z = Scaled::new(Ball::ratio(zd, zn, rel, work)?, work)?;
        let z_half_num = int::add(&int::shl(zn, 1, work)?, zd, work)?;
        let inv_z_half = Scaled::new(
            Ball::ratio(&int::shl(zd, 1, work)?, &z_half_num, rel, work)?,
            work,
        )?;
        // The powers step by the exact squares `zd²/zn²` and `(2zd)²/(2zn +
        // zd)²` (`mul_ratio`: a radius `r` becomes at most `r + 2`, no
        // compounding factor).
        let zd2 = int::mul(zd, zd, work)?;
        let zn2 = int::mul(zn, zn, work)?;
        let two_zd = int::shl(zd, 1, work)?;
        let zd2_half = int::mul(&two_zd, &two_zd, work)?;
        let zn2_half = int::mul(&z_half_num, &z_half_num, work)?;
        let mut p = inv_z;
        let mut p_half = inv_z_half;
        let mut sum = Ball::from_parts(BigInt::zero(), BigInt::zero(), prec)?;
        for k in 1..MAX_TERMS {
            let t_k = self.tangent(k, work)?;
            let den_k = coefficient_denominator(k, work)?;
            let numerator = if k & 1 == 0 { t_k.negated() } else { t_k };
            let fixed = coefficient_precision(prec, &numerator, &den_k);
            let difference = p_half
                .fixed(fixed, work)?
                .sub(&p.fixed(fixed, work)?, work)?;
            let term = difference
                .mul_ratio(&numerator, &den_k, work)?
                .with_prec(prec, work)?;
            sum = sum.add(&term, work)?;
            p = p.mul_ratio(&zd2, &zn2, work)?;
            p_half = p_half.mul_ratio(&zd2_half, &zn2_half, work)?;
            // The bound below is only worth forming once the terms are within
            // 2^24 ulps: before that it cannot be small.
            if term.mag_upper(work)?.bit_length() > 24 {
                continue;
            }
            // |ρ_k(z + ½) − ρ_k(z)| <= 2|c_(k+1)| z^(−2k−1), and z^(−2k−1) is
            // in `p` now.
            let next = k.saturating_add(1);
            let twice = int::shl(&self.tangent(next, work)?, 1, work)?;
            let den_next = coefficient_denominator(next, work)?;
            let fixed = coefficient_precision(prec, &twice, &den_next);
            let bound = ceil_ratio(
                &p.fixed(fixed, work)?.mag_upper(work)?,
                &twice,
                &den_next,
                work,
            )?;
            // From ulps at `fixed` to ulps at `prec`, rounding up.
            let bound = int::add(
                &int::shr(&bound, fixed.saturating_sub(prec), work)?,
                &BigInt::one(),
                work,
            )?;
            if bound.bit_length() <= super::util::SMALL_BITS {
                sum = sum.widen(&bound, work)?;
                return Ok(half_ln_z.add(&e_term, work)?.add(&sum, work)?);
            }
        }
        Err(Fail::Error(internal(
            "the Stirling series did not converge",
        )))
    }
}

/// The largest integer `ν` whose normalising constant is taken in closed
/// form ([`closed_log_norm`]).
const CLOSED_FORM_MAX: u64 = 512;

/// `ln(R(a)/√π)` for an integer `ν = 2a <= 512`, exactly as the logarithm of a
/// rational (and of π): with `c_n = Π_(k=1..n) (2k − 1)/(2k) = (½)_n/n!`,
///
/// - `ν = 2n`: `Γ(n + ½)/(Γ(n)·√π) = (2n)!/(4^n n! (n − 1)!) = n·c_n`;
/// - `ν = 2n + 1`: `Γ(n + 1)/(Γ(n + ½)·√π) = 4^n (n!)²/((2n)!·π) = 1/(π·c_n)`.
///
/// `None` for any other `ν`. The integers of `c_n` have at most
/// `256·10` bits.
pub(super) fn closed_log_norm(
    num: &BigInt,
    den: &BigInt,
    prec: usize,
    work: &mut Work,
) -> Step<Option<Ball>> {
    let Some(nu) = num
        .to_u64()
        .filter(|&n| den.is_one() && (1..=CLOSED_FORM_MAX).contains(&n))
    else {
        return Ok(None);
    };
    let even = nu & 1 == 0;
    let n = nu.checked_div(2).unwrap_or(0);
    // c_n = top/bottom.
    let mut top = BigInt::one();
    let mut bottom = BigInt::one();
    for k in 1..=n {
        let twice = k.saturating_mul(2);
        top = int::mul(&top, &BigInt::from_u64(twice.saturating_sub(1)), work)?;
        bottom = int::mul(&bottom, &BigInt::from_u64(twice), work)?;
    }
    if even {
        let top = int::mul(&top, &BigInt::from_u64(n), work)?;
        return Ok(Some(
            super::util::ln_ratio(&top, &bottom, prec, work)?.with_prec(prec, work)?,
        ));
    }
    let ln_c = super::util::ln_ratio(&top, &bottom, prec, work)?.with_prec(prec, work)?;
    let ln_pi = kernel::ln_ball(
        &crate::real::consts::pi(prec.saturating_add(4), work)?,
        work,
    )?
    .with_prec(prec, work)?;
    Ok(Some(ln_c.add(&ln_pi, work)?.neg()))
}

/// The fixed point a term `c·p` is formed at: `prec` plus the bits by which
/// `|c| = |num|/den` can exceed one, plus 8.
fn coefficient_precision(prec: usize, num: &BigInt, den: &BigInt) -> usize {
    prec.saturating_add(num.bit_length().saturating_sub(den.bit_length()))
        .saturating_add(8)
}

/// A ball times a power of two, `ball·2^exp2`, kept with its midpoint at the
/// ball's full precision so that its relative accuracy does not decay as
/// the value shrinks. Renormalising multiplies the ball by `2^s` exactly
/// (`Ball::scale_up`) and takes `s` from the exponent: the value and the
/// containment are unchanged.
#[derive(Clone, Debug)]
struct Scaled {
    ball: Ball,
    exp2: i64,
}

impl Scaled {
    fn new(ball: Ball, work: &mut Work) -> Result<Scaled, RealError> {
        Scaled { ball, exp2: 0 }.normalized(work)
    }

    fn normalized(self, work: &mut Work) -> Result<Scaled, RealError> {
        let bits = self.ball.mid().bit_length();
        let prec = self.ball.prec();
        if bits >= prec || bits == 0 {
            return Ok(self);
        }
        let shift = prec.saturating_sub(bits);
        Ok(Scaled {
            ball: self.ball.scale_up(shift, work)?,
            exp2: self.exp2.saturating_sub(int::i64_of(shift)),
        })
    }

    /// Times the exact `a/b`, `0 < a/b <= 1`.
    fn mul_ratio(&self, a: &BigInt, b: &BigInt, work: &mut Work) -> Result<Scaled, RealError> {
        Scaled {
            ball: self.ball.mul_ratio(a, b, work)?,
            exp2: self.exp2,
        }
        .normalized(work)
    }

    /// The value as a fixed-point ball at precision `prec`.
    fn fixed(&self, prec: usize, work: &mut Work) -> Result<Ball, RealError> {
        super::util::to_fixed(
            &crate::real::ziv::Approx {
                ball: self.ball.clone(),
                exp2: self.exp2,
            },
            prec,
            work,
        )
    }
}

/// `z₀`, the argument the shift reaches (module documentation).
fn shift_target(prec: usize) -> usize {
    (prec / 2).saturating_add(16)
}

/// `(2k − 1)·4^k·(4^k − 1)`, the denominator of `c_k` with numerator `±T_k`.
fn coefficient_denominator(k: usize, work: &mut Work) -> Result<BigInt, RealError> {
    let four_k = int::shl(&BigInt::one(), k.saturating_mul(2), work)?;
    let minus_one = int::sub(&four_k, &BigInt::one(), work)?;
    let odd = index(2, k, 0)?.sub(&BigInt::one());
    int::mul(&int::mul(&odd, &four_k, work)?, &minus_one, work)
}

/// `ln Π_(k<N) (a + k)/(a + k + ½)` for `a = num/(2 den)`, at absolute
/// precision `prec`.
///
/// The product `P` is formed in balls at precision `inner`: each of the `N`
/// steps `X·(ν + 2k)/(ν + 2k + 1)` by `Ball::mul_ratio` turns a radius `r`
/// into at most `r + 2` (the factor is below one), so the radius ends below
/// `2N + 1` ulps. The value is at least the first factor `ν/(ν + 1)`
/// (`> 2^−(bits(den) − bits(num) + 2)`) times the rest, which is above
/// `1/√(N+1)`: a relative accuracy of `inner − 2·bits(N) − 4 − (bits(den) −
/// bits(num))` bits, which `inner` is chosen to make `prec + 8`. The
/// logarithm of a ball keeps that accuracy as an absolute one.
fn shift_product_ln(
    num: &BigInt,
    den: &BigInt,
    n: usize,
    prec: usize,
    work: &mut Work,
) -> Step<Ball> {
    let factor_bits = num
        .bit_length()
        .max(den.bit_length())
        .saturating_add(big(n).bit_length())
        .saturating_add(3);
    if factor_bits.saturating_mul(n) <= 1 << 13 {
        let mut top = BigInt::one();
        let mut bottom = BigInt::one();
        for k in 0..n {
            let even = int::add(num, &int::mul(&index(2, k, 0)?, den, work)?, work)?;
            let odd = int::add(&even, den, work)?;
            top = int::mul(&top, &even, work)?;
            bottom = int::mul(&bottom, &odd, work)?;
        }
        return Ok(super::util::ln_ratio(&top, &bottom, prec, work)?.with_prec(prec, work)?);
    }
    let n_bits = big(n).bit_length();
    let small_nu = den.bit_length().saturating_sub(num.bit_length());
    let inner = prec
        .saturating_add(12)
        .saturating_add(n_bits.saturating_mul(2))
        .saturating_add(small_nu);
    let mut product = Ball::one(inner, work)?;
    for k in 0..n {
        let even = int::add(num, &int::mul(&index(2, k, 0)?, den, work)?, work)?;
        let odd = int::add(&even, den, work)?;
        product = product.mul_ratio(&even, &odd, work)?;
    }
    Ok(kernel::ln_ball(&product, work)?.with_prec(prec, work)?)
}
