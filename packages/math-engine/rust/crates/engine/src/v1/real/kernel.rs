//! The elementary functions on balls: argument reduction, series with a
//! proven bound on the part not summed, and reconstruction.
//!
//! Every function here returns a ball that contains the true value of the
//! function at every point of its argument's ball (the containment property
//! of `ball.rs`), so the only facts each derivation below has to establish
//! are the identities used and the bound on a series' tail; the rounding of
//! every step is already inside the balls.
//!
//! A series stops at the first term (or power) whose midpoint is below 64
//! ulps, and widens its sum by the bound on the rest, `mag_upper` of the last
//! term's ball, which holds whatever that ball's radius is: no tail bound
//! depends on the radii staying small. They do stay small in practice (a
//! term's radius is the previous one times a factor at most 1, from the
//! product with an argument of magnitude below 1 and the division by an
//! index at least 1, plus at most 4 ulps of rounding), so a geometrically
//! shrinking true term makes its midpoint reach that size; were it not to,
//! the loops are bounded by `p + 16` iterations at precision `p` and fail
//! with an internal error past it, never with a wrong ball.
//!
//! # Reductions that follow the precision
//!
//! A series of fixed reduction needs a number of terms proportional to the
//! precision `p`, each a product of `p` bits: its cost grows like `p·M(p)`,
//! which at the 40 000 bits of the hardest arguments is the whole budget. So
//! every reduction here grows with `p`, as `exp`'s squarings already did:
//! `sin`/`cos` divide their argument by `2^h` with `h ≈ sqrt(p)/2` and double
//! back; `ln` and `atan` above a few hundred bits are computed from a value
//! at half the precision by one correction step (`ln x = y + ln(x·e^−y)`,
//! `atan y = θ + atan((y·cos θ − sin θ)/(cos θ + y·sin θ))`), whose series
//! then needs one or two terms. The cost of each is then a few `sqrt(p)`
//! products of `p` bits.

use crate::numeric::bigint::BigInt;

use super::ball::Ball;
use super::consts;
use super::error::{Fail, RealError, Step};
use super::exact::Exact;
use super::int;
use super::work::Work;

/// A series stops once its last term's midpoint has at most this many bits
/// (is below 64 ulps).
const SMALL_BITS: usize = 6;

/// The halvings of `atan`'s argument before its series, at the precisions
/// where the series is summed directly.
const ATAN_HALVINGS: usize = 3;

/// Above this precision `ln` and `atan` are computed by a correction step
/// from a value at about half the precision (measured: below it the direct
/// series is as fast).
const REFINE_ABOVE: usize = 640;

/// Below this precision `sin` and `cos` are summed without halving the
/// argument (measured: the halvings and doublings cost more than the terms
/// they save).
const TRIG_HALVE_ABOVE: usize = 400;

/// The precisions of a correction ladder for `p`: `p`, then each about half
/// the previous plus 32, down to the first at or below [`REFINE_ABOVE`];
/// returned lowest first. At most 64 rungs (the halving reaches the floor in
/// `log2(p)` of them).
fn ladder(prec: usize) -> Vec<usize> {
    let mut rungs = vec![prec];
    let mut current = prec;
    for _ in 0..64 {
        if current <= REFINE_ABOVE {
            break;
        }
        current = (current / 2).saturating_add(32);
        rungs.push(current);
    }
    rungs.reverse();
    rungs
}

/// The exact dyadic number the midpoint of `ball` stands for, as a ball of
/// radius zero at precision `prec` (at least the ball's): a starting value
/// for a correction step, which need not be close to anything for the step
/// to be rigorous.
fn midpoint_at(ball: &Ball, prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let point = Ball::from_parts(ball.mid().clone(), BigInt::zero(), ball.prec())?;
    if prec >= ball.prec() {
        point.with_prec(prec, work)
    } else {
        Ok(point)
    }
}

fn is_small(ball: &Ball) -> bool {
    ball.mid().bit_length() <= SMALL_BITS
}

fn series_limit(prec: usize) -> usize {
    prec.saturating_add(16)
}

fn not_converged() -> Fail {
    Fail::Error(RealError::internal("a series did not converge"))
}

/// `2^bits` as an integer.
fn pow2(bits: usize, work: &mut Work) -> Result<BigInt, RealError> {
    int::shl(&BigInt::one(), bits, work)
}

/// Whether every value of `ball` has magnitude at most `2^e` (`e` may be
/// negative): `|m| + r <= 2^(p+e)`.
fn at_most_pow2(ball: &Ball, e: i64, work: &mut Work) -> Result<bool, RealError> {
    let shift = int::i64_of(ball.prec()).saturating_add(e);
    let Some(shift) = int::usize_of(shift) else {
        return Ok(ball.mag_upper(work)?.is_zero());
    };
    Ok(int::compare(&ball.mag_upper(work)?, &pow2(shift, work)?, work)?.is_le())
}

/// `n` for a loop index, as a big integer.
fn index(n: usize) -> BigInt {
    int::of_usize(n)
}

/// `a · b` for loop indices, as a big integer.
fn index_product(a: usize, b: usize) -> Result<BigInt, RealError> {
    let product = a
        .checked_mul(b)
        .ok_or_else(|| RealError::internal("a series index product overflows"))?;
    Ok(index(product))
}

/// The squarings after the reduction of `exp`: the series needs about
/// `p/(s + log2 j)` terms of one product and one small division each, the
/// reconstruction `s` squarings; `s ≈ sqrt(p) + 2` balances the two at large
/// precisions (measured against `sqrt(p)/2` and `2·sqrt(p)`), and the
/// earlier `sqrt(p)/2 + 6` was measured faster at the precisions of 34
/// digits.
fn exp_squarings(prec: usize) -> usize {
    if prec <= REFINE_ABOVE {
        return (prec.isqrt() / 2).saturating_add(6);
    }
    prec.isqrt().saturating_add(2)
}

/// `exp(X)` for a ball with `|X| < 2^16`, as a ball `Y` and an integer `k`
/// with `exp(X) ∈ Y·2^k`. `Y` is near 1 and its relative accuracy is about
/// the argument's absolute accuracy.
///
/// 1. `k ≈ X / ln 2`, the integer nearest a 40-bit quotient. Its exactness
///    does not matter: what the next steps need is `|R| < 1`, which is
///    checked on the ball, not assumed.
/// 2. `R = X − k·ln 2`, so `exp(X) = 2^k·exp(R)`; then `R' = R / 2^s`, and
///    `exp(R) = exp(R')^(2^s)`. With `|R| < 1`, `|R'| < 2^−s <= 1/2`.
/// 3. `exp(R') = Σ R'^j / j!`. Successive terms have the ratio
///    `|R'|/(j+1) <= 1/4` from `j = 1` on, so the part after term `j` is at
///    most `|t_j|·(1/4)/(1 − 1/4) <= |t_j|`, bounded by `mag_upper` of the
///    ball holding `t_j`.
/// 4. Square `s` times. Each squaring about doubles the relative radius,
///    which the working precision `p + bits(k) + s + 12` absorbs.
pub fn exp_ball(x: &Ball, work: &mut Work) -> Step<(Ball, i64)> {
    if !at_most_pow2(x, 16, work)? {
        return Err(Fail::Error(RealError::internal(
            "exp of an argument of 2^16 or more",
        )));
    }
    let coarse = 40;
    let quotient = x
        .with_prec(coarse, work)?
        .div(&consts::ln2(coarse, work)?, work)?;
    let k = quotient.nearest_integer(work)?;
    let prec = x.prec();
    let squarings = exp_squarings(prec);
    let inner = prec
        .saturating_add(k.bit_length())
        .saturating_add(squarings)
        .saturating_add(12);
    let reduced = x
        .with_prec(inner, work)?
        .sub(&consts::k_ln2(&k, inner, work)?, work)?;
    if !at_most_pow2(&reduced, 0, work)? {
        return Err(Fail::Imprecise);
    }
    let r = reduced.scale_down(squarings, work)?;
    let mut sum = Ball::one(inner, work)?;
    let mut term = sum.clone();
    let mut done = false;
    for j in 1..=series_limit(inner) {
        term = term.mul(&r, work)?.div_int(&index(j), work)?;
        sum = sum.add(&term, work)?;
        if is_small(&term) {
            sum = sum.widen(&term.mag_upper(work)?, work)?;
            done = true;
            break;
        }
    }
    if !done {
        return Err(not_converged());
    }
    for _ in 0..squarings {
        sum = sum.mul(&sum, work)?;
    }
    let k = int::to_i64(&k).ok_or_else(|| RealError::internal("an exp reduction beyond i64"))?;
    Ok((sum, k))
}

/// `atanh(Z) = Σ Z^(2i+1)/(2i+1)` for `|Z| <= 1/4`. After the term with the
/// power `P_i = Z^(2i+1)`, the rest is at most
/// `|P_i|·Σ_(k>=1) Z^2k <= |P_i|·(1/16)/(1 − 1/16) <= |P_i|`.
fn atanh_series(z: &Ball, work: &mut Work) -> Step<Ball> {
    if !at_most_pow2(z, -2, work)? {
        return Err(Fail::Imprecise);
    }
    let z2 = z.mul(z, work)?;
    let mut power = z.clone();
    let mut sum = z.clone();
    for i in 1..=series_limit(z.prec()) {
        power = power.mul(&z2, work)?;
        let odd = i
            .checked_mul(2)
            .and_then(|n| n.checked_add(1))
            .ok_or_else(not_converged)?;
        sum = sum.add(&power.div_int(&index(odd), work)?, work)?;
        if is_small(&power) {
            return Ok(sum.widen(&power.mag_upper(work)?, work)?);
        }
    }
    Err(not_converged())
}

/// `ln(num/den)` for positive integers, at absolute precision of about
/// `prec` bits.
///
/// 1. `x = 2^k·m` with `m = P/Q ∈ [1/√2, √2]`: `k` from the bit lengths puts
///    `m` in `(1/2, 2)`, then one comparison of `P²` with `2Q²` (exact)
///    halves or doubles it.
/// 2. `ln m = 2·atanh(z)` with `z = (P − Q)/(P + Q)`, `|z| <= (√2 − 1)/(√2 + 1)
///    < 0.172`, a ball of the exact fraction.
/// 3. `ln x = 2·atanh(z) + k·ln 2`.
///
/// The absolute error is a few ulps at `prec + 8 + bits(prec)`. Near 1 (`k =
/// 0`, `z` small) the value is about `2z`; the caller raises `prec` by
/// `−log2|x − 1|` to keep its relative accuracy.
pub fn ln_ratio(num: &BigInt, den: &BigInt, prec: usize, work: &mut Work) -> Step<Ball> {
    if prec <= REFINE_ABOVE {
        return ln_ratio_direct(num, den, prec, work);
    }
    if !num.is_positive() || !den.is_positive() {
        return Err(Fail::Error(RealError::internal(
            "ln of a fraction that is not positive",
        )));
    }
    // The power of two first: `x = 2^j·m` with `j = bits(num) − bits(den)`,
    // so that `m = num'/den' ∈ (1/2, 2)` and the correction steps below work
    // on numbers near 1 whatever the size of `x` (see `ln_correct`).
    let j = int::i64_of(num.bit_length()).saturating_sub(int::i64_of(den.bit_length()));
    let shift = usize::try_from(j.unsigned_abs())
        .map_err(|_| RealError::internal("a shift beyond usize"))?;
    let (m_num, m_den) = if j >= 0 {
        (num.clone(), int::shl(den, shift, work)?)
    } else {
        (int::shl(num, shift, work)?, den.clone())
    };
    let inner = prec
        .saturating_add(8)
        .saturating_add(int::of_usize(prec).bit_length());
    let rungs = ladder(inner);
    let lowest = rungs.first().copied().unwrap_or(inner);
    let mut value = ln_ratio_direct(&m_num, &m_den, lowest, work)?;
    for &rung in rungs.iter().skip(1) {
        value = ln_correct(
            &value,
            rung,
            |scale, work| scale.mul_ratio(&m_num, &m_den, work),
            work,
        )?;
    }
    // The precision the direct series returns, so that callers see one shape.
    let value = value.with_prec(inner, work)?;
    if j == 0 {
        return Ok(value);
    }
    Ok(value.add(&consts::k_ln2(&BigInt::from_i64(j), inner, work)?, work)?)
}

/// One correction step of `ln`: from any `y` (the midpoint of `previous`, an
/// exact dyadic number), `ln x = y + ln(w)` with `w = x·e^−y`, exactly; with
/// `y` within `2^−q` of `ln x`, `|w − 1| < 2^(1−q)` and `ln w = 2·atanh((w −
/// 1)/(w + 1))` needs about `p/(2q)` terms. `e^−y` is a ball from
/// [`exp_ball`] (`E·2^k`); `times_x` multiplies a ball by `x` (an exact
/// fraction or a ball), and the product is scaled by `2^k`, exactly upward
/// or with at most two ulps downward. Every step is a ball operation, so the
/// result contains `ln x` whatever `y` was; a `y` too far for `|z| <= 1/4` is
/// `Imprecise`.
///
/// The callers pass an `x` in `[1/2, 2)` (its power of two taken out first),
/// and this is what makes the step work at every size: `y` is then within
/// `(−0.7, 0.7)`, `e^−y = E·2^k` with `k ∈ {−1, 0, 1}` and `E ∈ [1/2, 2)`, and
/// the product `E·x` lies in `[1/4, 4)`, so its fixed-point midpoint keeps
/// `prec − 2` significant bits. With an `x` of `2^−2271` instead, `E ≈ 1` and
/// `k = 2271`: the product `E·x` is below one ulp at any precision under
/// 2 271 bits, so its ball holds zero and the step was `Imprecise` at every
/// precision (the defect this ordering fixes).
fn ln_correct(
    previous: &Ball,
    prec: usize,
    mut times_x: impl FnMut(&Ball, &mut Work) -> Result<Ball, RealError>,
    work: &mut Work,
) -> Step<Ball> {
    let y = midpoint_at(previous, prec.saturating_add(8), work)?;
    let (scale, k) = exp_ball(&y.neg(), work)?;
    let product = times_x(&scale, work)?;
    let shift = usize::try_from(k.unsigned_abs())
        .map_err(|_| RealError::internal("an exp exponent beyond usize"))?;
    let w = if k >= 0 {
        product.scale_up(shift, work)?
    } else {
        product.scale_down(shift, work)?
    };
    let one = Ball::one(w.prec(), work)?;
    let z = w.sub(&one, work)?.div(&w.add(&one, work)?, work)?;
    let correction = atanh_series(&z, work)?.mul_int(&BigInt::from_u64(2), work)?;
    Ok(y.with_prec(correction.prec(), work)?
        .add(&correction, work)?)
}

/// [`ln_ratio`] by its direct series: the reduction to `[1/√2, √2]` and
/// `atanh`, about `p/5` terms.
fn ln_ratio_direct(num: &BigInt, den: &BigInt, prec: usize, work: &mut Work) -> Step<Ball> {
    if !num.is_positive() || !den.is_positive() {
        return Err(Fail::Error(RealError::internal(
            "ln of a fraction that is not positive",
        )));
    }
    let mut k = int::i64_of(num.bit_length()).saturating_sub(int::i64_of(den.bit_length()));
    let shift = usize::try_from(k.unsigned_abs())
        .map_err(|_| RealError::internal("a shift beyond usize"))?;
    let (mut p, mut q) = if k >= 0 {
        (num.clone(), int::shl(den, shift, work)?)
    } else {
        (int::shl(num, shift, work)?, den.clone())
    };
    let p2 = int::mul(&p, &p, work)?;
    let q2 = int::mul(&q, &q, work)?;
    if int::compare(&p2, &int::shl(&q2, 1, work)?, work)?.is_gt() {
        q = int::shl(&q, 1, work)?;
        k = k.saturating_add(1);
    } else if int::compare(&int::shl(&p2, 1, work)?, &q2, work)?.is_lt() {
        p = int::shl(&p, 1, work)?;
        k = k.saturating_sub(1);
    }
    let inner = prec
        .saturating_add(8)
        .saturating_add(int::of_usize(prec).bit_length());
    let z = Ball::ratio(
        &int::sub(&p, &q, work)?,
        &int::add(&p, &q, work)?,
        inner,
        work,
    )?;
    let twice = atanh_series(&z, work)?.mul_int(&BigInt::from_u64(2), work)?;
    if k == 0 {
        return Ok(twice);
    }
    Ok(twice.add(&consts::k_ln2(&BigInt::from_i64(k), inner, work)?, work)?)
}

/// `ln(X)` for a ball of positive values, at the ball's precision.
///
/// `X = 2^k·M` with `k` from the midpoint's bit length, so `M` is near
/// `[1, 2)`, halved once more if above `√2`; then `ln M = 2·atanh((M −
/// 1)/(M + 1))` and `ln X = ln M + k·ln 2`. Scaling a ball by `2^−k` keeps its
/// relative accuracy, which is what `ln M`'s absolute accuracy is.
pub fn ln_ball(x: &Ball, work: &mut Work) -> Step<Ball> {
    if !x.is_positive(work)? {
        return Err(Fail::Imprecise);
    }
    let prec = x.prec();
    if prec <= REFINE_ABOVE {
        return ln_ball_direct(x, work);
    }
    // The power of two first, as in `ln_ratio`: `X = 2^j·M` with `j` from
    // the midpoint's bit length, so that `M` is near `[1, 2)`. Scaling by
    // `2^−j` keeps the ball's relative accuracy (exact upward, one rounding
    // downward), which is what `ln M`'s absolute accuracy is.
    let j = int::i64_of(x.mid().bit_length())
        .saturating_sub(1)
        .saturating_sub(int::i64_of(prec));
    let shift = usize::try_from(j.unsigned_abs())
        .map_err(|_| RealError::internal("a shift beyond usize"))?;
    let m = if j >= 0 {
        x.scale_down(shift, work)?
    } else {
        x.scale_up(shift, work)?
    };
    let rungs = ladder(prec);
    let lowest = rungs.first().copied().unwrap_or(prec);
    let mut value = ln_ball_direct(&m.with_prec(lowest, work)?, work)?;
    for &rung in rungs.iter().skip(1) {
        value = ln_correct(
            &value,
            rung,
            |scale, work| {
                let at = scale.prec();
                scale.mul(&m.with_prec(at, work)?, work)
            },
            work,
        )?;
    }
    let value = value.with_prec(prec, work)?;
    if j == 0 {
        return Ok(value);
    }
    Ok(value.add(&consts::k_ln2(&BigInt::from_i64(j), prec, work)?, work)?)
}

/// [`ln_ball`] by its direct series.
fn ln_ball_direct(x: &Ball, work: &mut Work) -> Step<Ball> {
    let prec = x.prec();
    let mut k = int::i64_of(x.mid().bit_length())
        .saturating_sub(1)
        .saturating_sub(int::i64_of(prec));
    let shift = usize::try_from(k.unsigned_abs())
        .map_err(|_| RealError::internal("a shift beyond usize"))?;
    let mut m = if k >= 0 {
        x.scale_down(shift, work)?
    } else {
        x.scale_up(shift, work)?
    };
    let root_two = int::sqrt_floor(&pow2(prec.saturating_mul(2).saturating_add(1), work)?, work)?;
    if int::compare(m.mid(), &root_two, work)?.is_gt() {
        m = m.scale_down(1, work)?;
        k = k.saturating_add(1);
    }
    let one = Ball::one(prec, work)?;
    let z = m.sub(&one, work)?.div(&m.add(&one, work)?, work)?;
    let twice = atanh_series(&z, work)?.mul_int(&BigInt::from_u64(2), work)?;
    if k == 0 {
        return Ok(twice);
    }
    Ok(twice.add(&consts::k_ln2(&BigInt::from_i64(k), prec, work)?, work)?)
}

/// `sin(R)` or `cos(R)` for `|R| <= 1`, by Taylor's series. The terms
/// alternate and decrease in magnitude (their ratio is `R²/((2j)(2j±1)) <
/// 1`), so the part after a term is at most the next term, which is at most
/// that term, bounded by `mag_upper` of its ball.
pub fn sin_cos_small(r: &Ball, cosine: bool, work: &mut Work) -> Step<Ball> {
    if r.prec() <= TRIG_HALVE_ABOVE {
        return sin_cos_series(r, cosine, work);
    }
    let (sin, cos) = sin_cos(r, work)?;
    Ok(if cosine { cos } else { sin })
}

/// [`sin_cos`] returns its pair at the argument's precision.
fn at_prec(pair: (Ball, Ball), prec: usize, work: &mut Work) -> Step<(Ball, Ball)> {
    Ok((pair.0.with_prec(prec, work)?, pair.1.with_prec(prec, work)?))
}

/// The halvings of `sin_cos`'s argument: about `sqrt(p)/2`, which balances
/// the series (about `p/(2h)` terms) against `h` doublings of two products
/// (measured), and none at low precision.
fn trig_halvings(prec: usize) -> usize {
    if prec <= TRIG_HALVE_ABOVE {
        return 0;
    }
    prec.isqrt() / 2
}

/// `sin(R)` and `cos(R)` for `|R| <= 1`.
///
/// `R' = R/2^h`; `sin R'` by its series (`|R'| <= 2^−h`, so each term gains
/// `2h` bits) and `cos R' = sqrt(1 − sin² R')`, the positive root since
/// `|R'| < π/2` (one square root, where a second series would cost as many
/// products as the first); then `h` doublings, `sin 2a = 2·sin a·cos a`
/// and `cos 2a = 1 − 2·sin² a`, both identities for every real `a`. All in
/// balls, so the result contains the true pair. Each doubling multiplies the
/// absolute radius by at most `2 + 4|sin a|` (the derivatives of the two
/// formulas), and `Σ |sin a_i| <= 2|R|` over the doublings (the angles
/// double up to `R`), so the radius grows by at most `2^h·e^(4|R|) <
/// 2^(h+6)`: the series run at `p + h + 8` bits.
pub fn sin_cos(r: &Ball, work: &mut Work) -> Step<(Ball, Ball)> {
    if !at_most_pow2(r, 0, work)? {
        return Err(Fail::Imprecise);
    }
    let halvings = trig_halvings(r.prec());
    if halvings == 0 {
        return Ok((
            sin_cos_series(r, false, work)?,
            sin_cos_series(r, true, work)?,
        ));
    }
    let inner = r.prec().saturating_add(halvings).saturating_add(8);
    let small = r.with_prec(inner, work)?.scale_down(halvings, work)?;
    let mut sin = sin_cos_series(&small, false, work)?;
    let one = Ball::one(sin.prec(), work)?;
    let mut cos = one.sub(&sin.mul(&sin, work)?, work)?.sqrt(work)?;
    let two = BigInt::from_u64(2);
    for _ in 0..halvings {
        let one = Ball::one(cos.prec(), work)?;
        let doubled_sin = sin.mul(&cos, work)?.mul_int(&two, work)?;
        let doubled_cos = one.sub(&sin.mul(&sin, work)?.mul_int(&two, work)?, work)?;
        sin = doubled_sin;
        cos = doubled_cos;
    }
    at_prec((sin, cos), r.prec(), work)
}

/// `sin(R)` or `cos(R)` for `|R| <= 1` by Taylor's series alone.
fn sin_cos_series(r: &Ball, cosine: bool, work: &mut Work) -> Step<Ball> {
    if !at_most_pow2(r, 0, work)? {
        return Err(Fail::Imprecise);
    }
    let prec = r.prec();
    let r2 = r.mul(r, work)?;
    let (mut term, mut sum) = if cosine {
        let one = Ball::one(prec, work)?;
        (one.clone(), one)
    } else {
        (r.clone(), r.clone())
    };
    for j in 1..=series_limit(prec) {
        let twice = j.checked_mul(2).ok_or_else(not_converged)?;
        let divisor = if cosine {
            index_product(twice.saturating_sub(1), twice)?
        } else {
            index_product(twice, twice.saturating_add(1))?
        };
        term = term.mul(&r2, work)?.div_int(&divisor, work)?.neg();
        sum = sum.add(&term, work)?;
        if is_small(&term) {
            return Ok(sum.widen(&term.mag_upper(work)?, work)?);
        }
    }
    Err(not_converged())
}

/// `x − k·π/2` for an exact `x`, and `k mod 4`.
///
/// For `|x| <= 3/4` (decided exactly) `k = 0`. Otherwise `k` is the integer
/// nearest a quotient `x/(π/2)` computed with 32 bits beyond the integer
/// part `i` of `x`: π at `i + 32` bits has a relative radius below
/// `2^−(i+30)`, so the quotient (below `2^i`) is known to about `2^−30`
/// and its nearest integer is within one of the nearest integer of the true
/// `x/(π/2)`. As for `exp`, what matters is that the reduced ball lies in
/// `[−1, 1]`, which is checked, not assumed.
///
/// The reduction's error: `R = X − k·π/2` with `X` the ball of `x` at
/// precision `p` (radius at most one ulp) and `k·π/2` from
/// [`consts::k_half_pi`], which takes π at `p + bits(k) + 3` bits (radius at
/// most `ρ` ulps of that precision: `ρ = 1` for the stored limbs and `ρ <= 3` for the
/// series lowered to it), so that `k·π` has a radius of at most `|k|·ρ·2^−(p+bits(k)+3)
/// <= ρ/8` ulps at `p`; halving and lowering to `p` add at most 4 more. `R`'s
/// radius is therefore at most `ρ/8 + 5` ulps whatever the size of `x`: the
/// absolute accuracy of the reduced argument does not degrade with `|x|`,
/// and only its relative accuracy near a multiple of π/2 does, which Ziv's
/// loop repairs by raising `p`. The price is π to `bits(x) + p` bits, at
/// most `16 384 + 65 536 + 11`: within [`consts::PI_STORED_PREC`] (83 184
/// bits), so it always comes from the stored limbs.
pub fn reduce_half_pi(x: &Exact, prec: usize, work: &mut Work) -> Step<(Ball, u8)> {
    let num = x.numerator().abs();
    let small = int::compare(
        &int::mul(&num, &BigInt::from_u64(4), work)?,
        &int::mul(x.denominator(), &BigInt::from_u64(3), work)?,
        work,
    )?
    .is_le();
    if small {
        return Ok((Ball::exact(x, prec, work)?, 0));
    }
    let integer_bits = num
        .bit_length()
        .saturating_sub(x.denominator().bit_length())
        .saturating_add(1);
    let coarse = integer_bits.saturating_add(32);
    let half_pi = consts::pi(coarse, work)?.scale_down(1, work)?;
    let k = Ball::exact(x, coarse, work)?
        .div(&half_pi, work)?
        .nearest_integer(work)?;
    let reduced = Ball::exact(x, prec, work)?.sub(&consts::k_half_pi(&k, prec, work)?, work)?;
    if !at_most_pow2(&reduced, 0, work)? {
        return Err(Fail::Imprecise);
    }
    let four = BigInt::from_u64(4);
    let quadrant = int::sub(
        &k,
        &int::mul(&int::div_floor(&k, &four, work)?, &four, work)?,
        work,
    )?;
    let quadrant = quadrant
        .to_u64()
        .and_then(|q| u8::try_from(q).ok())
        .ok_or_else(|| RealError::internal("a quadrant outside 0..4"))?;
    Ok((reduced, quadrant))
}

/// `atan(Y)` for `|Y| <= 5/4`.
///
/// 1. Three halvings, `y ← y / (1 + sqrt(1 + y²))`, each of which halves
///    the angle (`atan y = 2·atan(y/(1 + sqrt(1 + y²)))` for every real `y`),
///    take `|y|` below `tan(atan(5/4)/8) < 1/8`; this is checked on the ball.
/// 2. `atan y = Σ (−1)^i y^(2i+1)/(2i+1)`: alternating, decreasing for
///    `|y| < 1`, so the rest after the power `P_i` is at most
///    `|P_(i+1)|/(2i+3) <= |P_i|`.
/// 3. Times `2^3`, exactly.
pub fn atan_small(y: &Ball, work: &mut Work) -> Step<Ball> {
    let prec = y.prec();
    if prec <= REFINE_ABOVE {
        return atan_direct(y, work);
    }
    let rungs = ladder(prec);
    let lowest = rungs.first().copied().unwrap_or(prec);
    let mut value = atan_direct(&y.with_prec(lowest, work)?, work)?;
    for &rung in rungs.iter().skip(1) {
        value = atan_correct(&value, &y.with_prec(rung, work)?, work)?;
    }
    Ok(value.with_prec(prec, work)?)
}

/// One correction step of `atan`: from any `θ` (the midpoint of `previous`,
/// exact) with `|θ| <= 1`, `atan y = θ + atan(δ)`, `δ = (y·cos θ − sin θ) /
/// (cos θ + y·sin θ)`. This is the addition formula of `tan` (`tan(θ + φ) =
/// y` for `tan φ = (y − tan θ)/(1 + y·tan θ)`, multiplied through by `cos θ >
/// 0`), and `θ + atan δ` is `atan y` itself, not another branch, as long as
/// it stays in `(−π/2, π/2)`: `|θ| <= 1` and `|atan δ| <= |δ| <= 1/8` (checked
/// by [`atan_series`]) keep it below 1.2. With `θ` within `2^−q` of `atan y`,
/// `|δ| < 2^(1−q)` and the series needs about `p/(2q)` terms. The
/// denominator is `cos θ·(1 + y·tan θ)`, about `cos θ·(1 + y²) > 0.38` when
/// `θ` is near `atan y`; a ball of it that holds zero (a `θ` far off) is
/// `Imprecise`, so nothing rests on that estimate.
fn atan_correct(previous: &Ball, y: &Ball, work: &mut Work) -> Step<Ball> {
    let prec = y.prec();
    let theta = midpoint_at(previous, prec, work)?;
    if !at_most_pow2(&theta, 0, work)? {
        return Err(Fail::Imprecise);
    }
    let (sin, cos) = sin_cos(&theta, work)?;
    let at = sin.prec().max(prec);
    let (sin, cos, y) = (
        sin.with_prec(at, work)?,
        cos.with_prec(at, work)?,
        y.with_prec(at, work)?,
    );
    let numerator = y.mul(&cos, work)?.sub(&sin, work)?;
    let denominator = cos.add(&y.mul(&sin, work)?, work)?;
    let delta = numerator.div(&denominator, work)?;
    let correction = atan_series(&delta, work)?;
    Ok(theta.with_prec(at, work)?.add(&correction, work)?)
}

/// [`atan_small`] by three halvings and the series.
fn atan_direct(y: &Ball, work: &mut Work) -> Step<Ball> {
    let prec = y.prec();
    let one = Ball::one(prec, work)?;
    let mut y = y.clone();
    for _ in 0..ATAN_HALVINGS {
        let root = one.add(&y.mul(&y, work)?, work)?.sqrt(work)?;
        y = y.div(&one.add(&root, work)?, work)?;
    }
    Ok(atan_series(&y, work)?.scale_up(ATAN_HALVINGS, work)?)
}

/// `atan y = Σ (−1)^i y^(2i+1)/(2i+1)` for `|y| <= 1/8` (checked):
/// alternating, decreasing, so the rest after the power `P_i` is at most
/// `|P_(i+1)|/(2i+3) <= |P_i|`.
fn atan_series(y: &Ball, work: &mut Work) -> Step<Ball> {
    let prec = y.prec();
    if !at_most_pow2(y, -3, work)? {
        return Err(Fail::Imprecise);
    }
    let y = y.clone();
    let y2 = y.mul(&y, work)?;
    let mut power = y.clone();
    let mut sum = y;
    for i in 1..=series_limit(prec) {
        power = power.mul(&y2, work)?;
        let odd = i
            .checked_mul(2)
            .and_then(|n| n.checked_add(1))
            .ok_or_else(not_converged)?;
        let term = power.div_int(&index(odd), work)?;
        sum = if i & 1 == 1 {
            sum.sub(&term, work)?
        } else {
            sum.add(&term, work)?
        };
        if is_small(&power) {
            return Ok(sum.widen(&power.mag_upper(work)?, work)?);
        }
    }
    Err(not_converged())
}

/// `atan(T)` for any ball: `atan_small` when `|mid| <= 1`, else
/// `atan T = sign(T)·π/2 − atan(1/T)`.
pub fn atan_ball(t: &Ball, work: &mut Work) -> Step<Ball> {
    let prec = t.prec();
    if int::compare(&t.mid().abs(), &pow2(prec, work)?, work)?.is_le() {
        return atan_small(t, work);
    }
    let one = Ball::one(prec, work)?;
    let inverse = atan_small(&one.div(t, work)?, work)?;
    let half_pi = consts::pi(prec, work)?.scale_down(1, work)?;
    let signed = if t.mid().is_negative() {
        half_pi.neg()
    } else {
        half_pi
    };
    Ok(signed.sub(&inverse, work)?)
}
