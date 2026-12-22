//! The coverage of a dominant bounded contribution together with the rest of
//! the budget, and the coverage factor that is true for it (SPEC 5).
//!
//! # The model
//!
//! `Y = Y_1 + Y_R`: `Y_1` the dominant contribution, rectangular, triangular
//! or U-shaped about 0 with standard uncertainty `u_1`, and `Y_R` the rest, a
//! normal variable of standard uncertainty `u_R = ρ·u_1`, independent of
//! `Y_1`. `u_c² = u_1² + u_R²`. The coverage of `y ± k·u_c` is
//! `P(k) = P(|Y| <= k·u_c)`, and the factor is the `k` with `P(k) = p`.
//!
//! Why the rest is normal: it is the sum of the other contributions, none of
//! which dominates it, which the Central Limit Theorem makes about normal
//! (GUM G.2.2, G.6.6); EA-4/02 M:2022 S9.14 neglects it altogether (its
//! distribution is "essentially identical with the distribution resulting
//! from the known dominant contribution"), and the review of the product's
//! certificates integrated the same model. A rest that holds a Type A term
//! from few readings is better described by a scaled Student t of its
//! effective degrees of freedom; that model has closed forms too (the
//! integral of the t distribution function is `t·F_ν(t) + (ν + t²)·f_ν(t)/(ν −
//! 1)` for `ν > 1`, the rectangular case, and the triangular case needs a
//! second integral, which involves `F_(ν−2)`), and is not built here: the
//! factor below is for a normal rest, and says so.
//!
//! # The distribution function of the convolution
//!
//! With `a` the dominant contribution's half-width and `σ = u_R`, the
//! symmetry of `Y_1` gives `P(U) = 2·C(U) − 1`, `C(U) = P(Y <= U) =
//! E[Φ((U − Y_1)/σ)]`. Write `G(z) = z·Φ(z) + φ(z)` (`G' = Φ`) and `G₂(z) =
//! ((z² + 1)·Φ(z) + z·φ(z))/2` (`G₂' = G`), both vanishing at `−∞`. A density
//! made of steps or ramps integrates against `Φ` in closed form, since
//! `∫_c^∞ Φ((U − x)/σ) dx = σ·G((U − c)/σ)` and `∫_c^∞ (x − c)·Φ((U − x)/σ) dx
//! = σ²·G₂((U − c)/σ)` (substitute `z = (U − x)/σ`):
//!
//! | `Y_1` | density on `[−a, a]` | `C(U)` |
//! | --- | --- | --- |
//! | rectangular | `(1/2a)·(H(x + a) − H(x − a))` | `(σ/2a)·[G((U + a)/σ) − G((U − a)/σ)]` |
//! | triangular | `(1/a²)·((x + a)⁺ − 2x⁺ + (x − a)⁺)` | `(σ²/a²)·[G₂((U + a)/σ) − 2G₂(U/σ) + G₂((U − a)/σ)]` |
//! | U-shaped | `1/(π√(a² − x²))` | `(1/2π)·∫_0^(2π) Φ((U − a·cos θ)/σ) dθ` |
//!
//! (`H` the unit step.) The U-shaped (arcsine) density has no such form: its
//! `C` is the mean of a periodic entire function of `θ`, computed by the
//! trapezoidal rule with a proved bound (below).
//!
//! Both `G` and `G₂` are evaluated without cancellation against a large
//! argument by their tails: with `Q = 1 − Φ`, `R(w) = φ(w) − w·Q(w)` and
//! `Q₂(w) = ((w² + 1)·Q(w) − w·φ(w))/2`, all positive for `w >= 0`, `G(z) =
//! z⁺ + R(|z|)`, and `G₂(z) = (z² + 1)/2 − Q₂(z)` for `z >= 0`, `Q₂(−z)` for
//! `z < 0` (each by `Φ(−w) = Q(w)`).
//!
//! # Enclosures at an irrational point
//!
//! The arguments are irrational (`a = √3·u_1`, `√6·u_1`, `√2·u_1`, and `u_c`
//! is a root). Units are taken with `a = 1`: `σ² = ρ²/c` and `u_c² = (1 +
//! ρ²)/c`, `c = 3, 6, 2`, two square roots of exact rationals. A function
//! `F` of a ball `z = [m − r, m + r]` (fixed point) is evaluated at the
//! midpoint `m`, a dyadic rational, by the rigorous enclosures of `tail.rs`,
//! and the ball is widened by `r·L`, `L` a bound on `|F'|` over the ball:
//! `L = ½` for `Φ` (`φ <= 1/√(2π)`), `1` for `G` (`G' = Φ`), and `|m| + r + 1`
//! for `G₂` (`G₂' = G <= z⁺ + φ(0)`). Where `|m|²` is at least `1.3864·(p +
//! 8)` (with `2·ln 2 < 1.3864`), `φ(|m|) <= e^(−m²/2) <= 2^−(p+8)`, and `Q`,
//! `R` and `Q₂` are at most `φ` there (`Q(w) <= φ(w)/w`, `Q₂(w) <= R(w)/w`,
//! `w >= 1`): all four are the ball `[0, 2^−p]` without an evaluation.
//!
//! # The trapezoidal rule, proved (U-shaped)
//!
//! `f(θ) = Φ((U − cos θ)/σ)` (`a = 1`) is entire and `2π`-periodic. For such
//! a function bounded by `M` in the strip `|Im θ| < s`, the `N`-point
//! trapezoidal rule `I_N` of `I = ∫_0^(2π) f` satisfies `|I_N − I| <= 4πM/(e^(sN)
//! − 1)` (Trefethen and Weideman, SIAM Review 56 (2014) 385, Theorem 3.2),
//! so the mean `C(U)` is within `2M/(e^(sN) − 1)` of `I_N/2π`. The bound `M`:
//! at `θ = x + iy`, `z = u + iv` with `u = (U − cos x·cosh y)/σ` and `v =
//! sin x·sinh y/σ`, and `|Φ(u + iv)| <= Φ(u) + |∫_0^v φ(u + it) dt| <= 1 + |v|·
//! e^((v² − u²)/2)/√(2π)` (`|φ(u + it)| = e^((t² − u²)/2)/√(2π)`). Over every
//! `x`, `σ²(v² − u²)` is a concave quadratic in `cos x` whose maximum is
//! `sinh² y·(1 − U²/cosh 2y)` (at `cos x = U·cosh y/cosh 2y`), and it and `|v|
//! <= sinh y/σ` grow with `|y|`; so with `V = sinh s/σ` and `H = sinh² s·(1 −
//! U²/cosh 2s)/σ²`, `M <= 1 + V·e^(H⁺/2)/2 <= 2·max(1, V)·e^(H⁺/2)`. Then
//! `2M/(e^(sN) − 1) <= 4M·e^(−sN)` once `sN >= ln 2`, and it is at most
//! `2^−(p+8)` when `s·N >= (p + 11)·ln 2 + ln⁺ V + H⁺/2`, which the code
//! secures with `ln 2 < 7/10`, `ln V <= (7/10)·bits(⌈V⌉)` and the upper ends
//! of balls of `V` and `H`. `s` is chosen in binary64 to make `N` small (the
//! choice changes the cost, never the bound, which is computed for the `s`
//! chosen); `N` grows about as `√(a/σ)` when `U` is near the end of the
//! support (`p` near 1) and as `a/σ` when it is well inside it (a small `p`).
//! The nodes are symmetric (`f(2π − θ) = f(θ)`), so `N/2 + 1` of them are
//! evaluated, each first at 64 bits to see whether `Φ` there is within
//! `2^−(p+8)` of 0 or 1, which most nodes are when `σ` is small.
//!
//! # The factor: correct rounding by bracketing
//!
//! `P(k)` is continuous and strictly increasing in `k`, from 0 to 1, so the
//! `k*` with `P(k*) = p` is unique and lies in `(0, 1/√(1 − p)]` (Chebyshev's
//! inequality: `P(k) >= 1 − 1/k²`). A candidate `c` is `RN34(k*)` when the
//! enclosures of `P` at the two rounding boundaries around `c` lie on either
//! side of `p` (as `quantile.rs`); each boundary is evaluated under Ziv's
//! precision schedule up to the cap, `ERR_ROUNDING_UNDECIDED` beyond it.
//! The candidate comes from a search whose result decides nothing: a
//! regula falsi (Illinois) on enclosures at 64 bits in the bracket above,
//! then secant steps at the final precision.
//!
//! Exact cases: at `ρ = 0` the convolution is the dominant distribution
//! itself and the factor is `bounded.rs`'s, whose exact cases that file
//! proves. For `ρ > 0` no rational `k*` is known; a `k*` that were a
//! rounding boundary would reach the cap and be refused, never misrounded.
//!
//! # Cost
//!
//! Every operation on a ball is charged to the work budget. The rectangular
//! and triangular cases cost a few normal distribution functions per
//! evaluation of `P` (about 2·10^5 units at 200 bits); the U-shaped case
//! costs one per node near the end of the support: measured in
//! `stats/tests/convolution.rs`.

use std::cmp::Ordering;

use crate::bigint::BigInt;
use crate::binary64;
use crate::real::ball::Ball;
use crate::real::error::{Fail, Step};
use crate::real::rn34;
use crate::real::ziv::{self, Approx, START_BITS};
use crate::real::{Evaluation, Exact, Function, RealError, Work, consts, int, kernel};

use super::bounded::{Shape, bounded_coverage_factor};
use super::error::internal;
use super::quantile::Candidate;
use super::tail::{self, Dist, Enclosure, Side};
use super::util::{Pos, ball_f64, pow2, to_fixed, upper_integer};

/// The largest number of trapezoidal nodes an evaluation may take (a guard
/// beside the work budget, which stops a dear evaluation well before it).
const MAX_NODES: usize = 1 << 22;

/// The steps of the low-precision search and of the secant steps after it.
const MAX_SEARCH_STEPS: usize = 200;
const MAX_SECANT_STEPS: usize = 12;

/// The candidate moves at most this often.
const MAX_MOVES: usize = 16;

/// The precision of the search's first level.
const LOW_BITS: usize = 64;

/// The dominant contribution's shape and the ratio of the rest to it, in
/// units where the half-width is one.
#[derive(Clone, Debug)]
struct Frame {
    shape: Shape,
    /// `c` with `u_1² = a²/c`: 3, 6 or 2.
    c: u64,
    /// `ρ² = u_R²/u_1²`, exact.
    rho_squared: Exact,
    /// Guard bits for the cancellations a small `σ` (or a large one)
    /// causes: twice its binary order, and the node count's.
    guard: usize,
}

impl Frame {
    fn new(shape: Shape, ratio: &Exact, work: &mut Work) -> Result<Frame, RealError> {
        let c = match shape {
            Shape::Rectangular => 3,
            Shape::Triangular => 6,
            Shape::UShaped => 2,
        };
        let rho_squared = ratio.mul(ratio, work)?;
        let order = rho_squared
            .numerator()
            .bit_length()
            .abs_diff(rho_squared.denominator().bit_length());
        Ok(Frame {
            shape,
            c,
            rho_squared,
            guard: order.saturating_mul(2).saturating_add(32),
        })
    }

    /// `σ = ρ/√c` and `u_c = √((1 + ρ²)/c)` at fixed point `prec`.
    fn scales(&self, prec: usize, work: &mut Work) -> Step<(Ball, Ball)> {
        let c = BigInt::from_u64(self.c);
        let (rn, rd) = (self.rho_squared.numerator(), self.rho_squared.denominator());
        let sigma = Ball::ratio(rn, &int::mul(rd, &c, work)?, prec, work)?.sqrt(work)?;
        let total = int::add(rn, rd, work)?;
        let uc = Ball::ratio(&total, &int::mul(rd, &c, work)?, prec, work)?.sqrt(work)?;
        Ok((sigma, uc))
    }
}

// --- Q, φ and the integrals of Φ at a dyadic point ------------------------------------

/// The tails at `w = m·2^−p >= 0` as fixed-point balls at `p`.
struct Tails {
    q: Ball,
    phi: Ball,
}

/// `|m|² >= 1.3864·(p + 8)·2^2p`: every tail at `|m|·2^−p` is below
/// `2^−(p+8)` (module documentation).
fn beyond_tails(m: &BigInt, p: usize, work: &mut Work) -> Result<bool, RealError> {
    let square = int::mul(&int::mul(m, m, work)?, &BigInt::from_u64(10_000), work)?;
    let bound = int::shl(
        &int::mul(
            &BigInt::from_u64(13_864),
            &int::of_usize(p.saturating_add(8)),
            work,
        )?,
        p.saturating_mul(2),
        work,
    )?;
    Ok(int::compare(&square, &bound, work)?.is_ge())
}

/// The ball `[0, 2^−p]`... as `(0, 1)` at `p`: a value in `[0, 2^−(p+8)]`.
fn negligible(p: usize) -> Result<Ball, RealError> {
    Ball::from_parts(BigInt::zero(), BigInt::one(), p)
}

/// `Q(w)` and `φ(w)` at `w = m·2^−p`, `m >= 0`.
fn tails(dist: &mut Dist, m: &BigInt, p: usize, work: &mut Work) -> Step<Tails> {
    if beyond_tails(m, p, work)? {
        return Ok(Tails {
            q: negligible(p)?,
            phi: negligible(p)?,
        });
    }
    let inner = p.saturating_add(8);
    if m.is_zero() {
        let ln = dist.log_norm(inner, work)?;
        let (y, k) = kernel::exp_ball(&ln, work)?;
        return Ok(Tails {
            q: Ball::one(p, work)?.scale_down(1, work)?,
            phi: to_fixed(&Approx { ball: y, exp2: k }, p, work)?,
        });
    }
    let w = Pos::new(m.clone(), pow2(p, work)?)?;
    // Q is about e^(−w²/2): its relative precision need only reach the
    // absolute 2^−(p+8) (an estimate: a short one is widened, not wrong).
    let w_f = binary64::exp(w.ln());
    let small = super::util::usize_of_f64(0.5 * w_f * w_f * core::f64::consts::LOG2_E);
    let relative = inner.saturating_sub(small).max(32);
    let q = match tail::evaluate(dist, &w, Side::Upper, relative, work)? {
        Enclosure::Value(approx) => to_fixed(&approx, p, work)?,
        Enclosure::Tiny => negligible(p)?,
    };
    let ln_f = tail::ln_density(dist, &w, inner, work)?;
    let (y, k) = kernel::exp_ball(&ln_f, work)?;
    let phi = to_fixed(&Approx { ball: y, exp2: k }, p, work)?;
    Ok(Tails { q, phi })
}

/// The point `m·2^−p` as an exact ball.
fn point(m: &BigInt, p: usize) -> Result<Ball, RealError> {
    Ball::from_parts(m.clone(), BigInt::zero(), p)
}

/// `Φ(z)` for a ball `z`, widened by `r/2 + 1`.
fn phi_cdf(dist: &mut Dist, z: &Ball, work: &mut Work) -> Step<Ball> {
    let p = z.prec();
    let m = z.mid();
    let value = if m.is_zero() {
        Ball::one(p, work)?.scale_down(1, work)?
    } else {
        let t = tails(dist, &m.abs(), p, work)?;
        if m.is_positive() {
            Ball::one(p, work)?.sub(&t.q, work)?
        } else {
            t.q
        }
    };
    let spread = int::add(&int::shr(z.rad(), 1, work)?, &BigInt::one(), work)?;
    Ok(value.widen(&spread, work)?)
}

/// `G(z) = z⁺ + R(|z|)` for a ball `z`, widened by `r` (`|G'| <= 1`).
fn g_one(dist: &mut Dist, z: &Ball, work: &mut Work) -> Step<Ball> {
    let p = z.prec();
    let m = z.mid();
    let w = m.abs();
    let t = tails(dist, &w, p, work)?;
    let r_tail = t
        .phi
        .sub(&t.q.mul_ratio(&w, &pow2(p, work)?, work)?, work)?;
    let value = if m.is_positive() {
        point(m, p)?.add(&r_tail, work)?
    } else {
        r_tail
    };
    Ok(value.widen(z.rad(), work)?)
}

/// `G₂(z)` for a ball `z`, widened by `r·(|m|/2^p + r/2^p + 1)`, rounded up.
fn g_two(dist: &mut Dist, z: &Ball, work: &mut Work) -> Step<Ball> {
    let p = z.prec();
    let m = z.mid();
    let w = m.abs();
    let t = tails(dist, &w, p, work)?;
    let scale = pow2(p, work)?;
    let w_ball = point(&w, p)?;
    let w_square = w_ball.mul(&w_ball, work)?;
    let one = Ball::one(p, work)?;
    // Q₂(w) = ((w² + 1)·Q(w) − w·φ(w))/2.
    let q_two = w_square
        .add(&one, work)?
        .mul(&t.q, work)?
        .sub(&t.phi.mul_ratio(&w, &scale, work)?, work)?
        .scale_down(1, work)?;
    let value = if m.is_positive() {
        w_square
            .add(&one, work)?
            .scale_down(1, work)?
            .sub(&q_two, work)?
    } else {
        q_two
    };
    let reach = int::add(&w, z.rad(), work)?;
    let lipschitz = int::add(&int::shr(&reach, p, work)?, &BigInt::from_u64(2), work)?;
    Ok(value.widen(&int::mul(z.rad(), &lipschitz, work)?, work)?)
}

// --- P(k) ---------------------------------------------------------------------------

/// `P(|Y| <= U)` at the ball `U`, fixed point `p` (the frame's `σ` and the
/// half-width 1).
fn coverage_at(frame: &Frame, sigma: &Ball, u: &Ball, p: usize, work: &mut Work) -> Step<Ball> {
    let mut dist = Dist::normal();
    let one = Ball::one(p, work)?;
    let upper = u.add(&one, work)?.div(sigma, work)?;
    let lower = u.sub(&one, work)?.div(sigma, work)?;
    match frame.shape {
        Shape::Rectangular => {
            // 2C − 1 = σ·[G(A) − G(B)] − 1.
            let difference =
                g_one(&mut dist, &upper, work)?.sub(&g_one(&mut dist, &lower, work)?, work)?;
            Ok(difference.mul(sigma, work)?.sub(&one, work)?)
        }
        Shape::Triangular => {
            // 2C − 1 = 2σ²·[G₂(A) − 2·G₂(U/σ) + G₂(B)] − 1.
            let middle = u.div(sigma, work)?;
            let second = g_two(&mut dist, &upper, work)?
                .sub(
                    &g_two(&mut dist, &middle, work)?.mul_int(&BigInt::from_u64(2), work)?,
                    work,
                )?
                .add(&g_two(&mut dist, &lower, work)?, work)?;
            let sigma_squared = sigma.mul(sigma, work)?;
            Ok(second
                .mul(&sigma_squared, work)?
                .mul_int(&BigInt::from_u64(2), work)?
                .sub(&one, work)?)
        }
        Shape::UShaped => {
            let mean = arcsine_mean(&mut dist, sigma, u, p, work)?;
            Ok(mean.mul_int(&BigInt::from_u64(2), work)?.sub(&one, work)?)
        }
    }
}

/// `cos(π·j/n)` for `0 <= j <= n` at fixed point `p`, through an angle of at
/// most `π/4` (`kernel::sin_cos` takes `|r| <= 1`).
fn cos_pi_fraction(j: usize, n: usize, p: usize, work: &mut Work) -> Step<Ball> {
    let (j, negative) = if j.saturating_mul(2) > n {
        (n.saturating_sub(j), true)
    } else {
        (j, false)
    };
    let pi = consts::pi(p, work)?;
    let value = if j.saturating_mul(4) <= n {
        let angle = pi.mul_ratio(&int::of_usize(j), &int::of_usize(n), work)?;
        kernel::sin_cos(&angle, work)?.1
    } else {
        // cos x = sin(π/2 − x), π/2 − x = π·(n − 2j)/(2n) <= π/4.
        let angle = pi.mul_ratio(
            &int::of_usize(n.saturating_sub(j.saturating_mul(2))),
            &int::of_usize(n.saturating_mul(2)),
            work,
        )?;
        kernel::sin_cos(&angle, work)?.0
    };
    Ok(if negative { value.neg() } else { value })
}

/// The half count of nodes, `N/2`, for which the trapezoidal rule's error is
/// at most `2^−(p+8)` (module documentation).
fn node_half_count(sigma: &Ball, u: &Ball, p: usize, work: &mut Work) -> Step<usize> {
    let sigma_f = ball_f64(sigma);
    let u_f = ball_f64(u);
    let target = p.saturating_add(11);
    // The choice of s, in binary64: s = i/256.
    let mut chosen: usize = 128;
    let mut fewest = f64::INFINITY;
    if sigma_f.is_finite() && sigma_f > 0.0 && u_f.is_finite() {
        for i in 1..=512_usize {
            let s = binary64::usize_to_f64(i) / 256.0;
            let e = binary64::exp(s);
            let sinh = 0.5 * (e - 1.0 / e);
            let cosh2 = 0.5 * (e * e + 1.0 / (e * e));
            let v = sinh / sigma_f;
            let h = sinh * sinh * (1.0 - u_f * u_f / cosh2) / (sigma_f * sigma_f);
            let ln_v = if v > 1.0 { binary64::log(v) } else { 0.0 };
            let nodes =
                (0.7 * binary64::usize_to_f64(target) + ln_v + 0.5 * binary64::max(h, 0.0)) / s;
            if nodes.is_finite() && nodes < fewest {
                fewest = nodes;
                chosen = i;
            }
        }
    }
    // The bound for that s, rigorously: balls at p bits.
    let s = Ball::ratio(&int::of_usize(chosen), &BigInt::from_u64(256), p, work)?;
    let (exp, k) = kernel::exp_ball(&s, work)?;
    let e = to_fixed(&Approx { ball: exp, exp2: k }, p, work)?;
    let one = Ball::one(p, work)?;
    let inverse = one.div(&e, work)?;
    let sinh = e.sub(&inverse, work)?.scale_down(1, work)?;
    let e_two = e.mul(&e, work)?;
    let cosh_two = e_two
        .add(&one.div(&e_two, work)?, work)?
        .scale_down(1, work)?;
    let v = sinh.div(sigma, work)?;
    let u_square = u.mul(u, work)?;
    let h = sinh
        .mul(&sinh, work)?
        .mul(&one.sub(&u_square.div(&cosh_two, work)?, work)?, work)?
        .div(&sigma.mul(sigma, work)?, work)?;
    let v_up = upper_integer(&v, work)?;
    let h_up = upper_integer(&h, work)?.max(0);
    let v_bits: u64 = if v_up <= 1 {
        0
    } else {
        u64::try_from(BigInt::from_i64(v_up).bit_length()).unwrap_or(u64::MAX)
    };
    // N >= 256·(7·(target + bits) + 5·H)/(10·i), even.
    let numerator = int::mul(
        &BigInt::from_u64(256),
        &int::add(
            &int::mul(
                &BigInt::from_u64(7),
                &BigInt::from_u64(
                    u64::try_from(target)
                        .unwrap_or(u64::MAX)
                        .saturating_add(v_bits),
                ),
                work,
            )?,
            &int::mul(&BigInt::from_u64(5), &BigInt::from_i64(h_up), work)?,
            work,
        )?,
        work,
    )?;
    let denominator = int::mul(&BigInt::from_u64(10), &int::of_usize(chosen), work)?;
    let (q, r) = int::div_rem(&numerator, &denominator, work)?;
    let nodes = if r.is_zero() {
        q
    } else {
        int::add(&q, &BigInt::one(), work)?
    };
    let half = nodes
        .to_u64()
        .and_then(|n| usize::try_from(n).ok())
        .map(|n| n.div_ceil(2).max(2))
        .ok_or(Fail::Error(RealError::WorkExceeded { limit: 0 }))?;
    if half > MAX_NODES {
        return Err(Fail::Error(RealError::WorkExceeded {
            limit: work.limit(),
        }));
    }
    Ok(half)
}

/// The mean of `Φ((U − cos θ)/σ)` over a period: the trapezoidal rule with
/// `N = 2n` nodes and its error bound added to the radius.
fn arcsine_mean(dist: &mut Dist, sigma: &Ball, u: &Ball, p: usize, work: &mut Work) -> Step<Ball> {
    let n = node_half_count(sigma, u, p, work)?;
    let low = LOW_BITS.min(p);
    let sigma_low = sigma.with_prec(low, work)?;
    let u_low = u.with_prec(low, work)?;
    let mut sum = Ball::from_parts(BigInt::zero(), BigInt::zero(), p)?;
    let one = Ball::one(p, work)?;
    for j in 0..=n {
        // A node at 64 bits first: Φ there within 2^−(p+8) of 0 or 1 needs
        // no more.
        let z_low = u_low
            .sub(&cos_pi_fraction(j, n, low, work)?, work)?
            .div(&sigma_low, work)?;
        let near = int::sub(&z_low.mid().abs(), z_low.rad(), work)?;
        let value = if near.is_positive() && beyond_at(&near, low, p, work)? {
            // |z| >= near·2^−64 with |z|² >= 1.3864·(p + 8): Φ(z) is within
            // 2^−(p+8) of 1 (z > 0) or of 0 (z < 0), one ulp at p.
            let end = if z_low.mid().is_positive() {
                one.clone()
            } else {
                Ball::from_parts(BigInt::zero(), BigInt::zero(), p)?
            };
            end.widen(&BigInt::one(), work)?
        } else {
            let z = u
                .sub(&cos_pi_fraction(j, n, p, work)?, work)?
                .div(sigma, work)?;
            phi_cdf(dist, &z, work)?
        };
        let weight = if j == 0 || j == n { 1 } else { 2 };
        sum = sum.add(&value.mul_int(&BigInt::from_u64(weight), work)?, work)?;
    }
    let total = int::of_usize(n.saturating_mul(2));
    Ok(sum.div_int(&total, work)?.widen(&BigInt::one(), work)?)
}

/// Whether `w = m·2^−low` (a lower bound of `|z|`) is beyond the tails of
/// precision `p`: `w² >= 1.3864·(p + 8)`.
fn beyond_at(m: &BigInt, low: usize, p: usize, work: &mut Work) -> Result<bool, RealError> {
    let square = int::mul(&int::mul(m, m, work)?, &BigInt::from_u64(10_000), work)?;
    let bound = int::shl(
        &int::mul(
            &BigInt::from_u64(13_864),
            &int::of_usize(p.saturating_add(8)),
            work,
        )?,
        low.saturating_mul(2),
        work,
    )?;
    Ok(int::compare(&square, &bound, work)?.is_ge())
}

/// `P(k)` as a fixed-point ball at `p` bits (`ρ > 0`).
fn coverage_ball(frame: &Frame, k: &Exact, p: usize, work: &mut Work) -> Step<Ball> {
    let (sigma, uc) = frame.scales(p, work)?;
    let u = uc.mul_ratio(k.numerator(), k.denominator(), work)?;
    coverage_at(frame, &sigma, &u, p, work)
}

/// The coverage of the dominant distribution alone at `k` (`ρ = 0`): with
/// `x = k·u_1/a = k/√c`, `x` for the rectangular one, `1 − (1 − x)²` for the
/// triangular one and `(2/π)·asin x` for the U-shaped one, `1` for `x >= 1`.
fn own_coverage_ball(shape: Shape, k: &Exact, p: usize, work: &mut Work) -> Step<Ball> {
    let c = match shape {
        Shape::Rectangular => 3,
        Shape::Triangular => 6,
        Shape::UShaped => 2,
    };
    let k2 = int::mul(k.numerator(), k.numerator(), work)?;
    let d2 = int::mul(k.denominator(), k.denominator(), work)?;
    let x = Ball::ratio(&k2, &int::mul(&d2, &BigInt::from_u64(c), work)?, p, work)?.sqrt(work)?;
    let one = Ball::one(p, work)?;
    Ok(match shape {
        Shape::Rectangular => x,
        Shape::Triangular => {
            let gap = one.sub(&x, work)?;
            one.sub(&gap.mul(&gap, work)?, work)?
        }
        Shape::UShaped => {
            // asin x = atan(x/√(1 − x²)) = π/2 − atan(√(1 − x²)/x), the second
            // where x/√(1 − x²) > 5/4 (x² > 25/41), so that atan's argument is
            // at most 5/4 (`kernel::atan_small`).
            let rest = Ball::ratio(
                &int::sub(&int::mul(&d2, &BigInt::from_u64(c), work)?, &k2, work)?,
                &int::mul(&d2, &BigInt::from_u64(c), work)?,
                p,
                work,
            )?
            .sqrt(work)?;
            let steep = int::compare(
                &int::mul(&k2, &BigInt::from_u64(41), work)?,
                &int::mul(
                    &int::mul(&d2, &BigInt::from_u64(c), work)?,
                    &BigInt::from_u64(25),
                    work,
                )?,
                work,
            )?
            .is_gt();
            let pi = consts::pi(p, work)?;
            let angle = if steep {
                pi.scale_down(1, work)?
                    .sub(&kernel::atan_small(&rest.div(&x, work)?, work)?, work)?
            } else {
                kernel::atan_small(&x.div(&rest, work)?, work)?
            };
            angle.mul_int(&BigInt::from_u64(2), work)?.div(&pi, work)?
        }
    })
}

/// `k >= a/u_1 = √c`: the dominant distribution alone covers everything.
fn covers_all(shape: Shape, k: &Exact, work: &mut Work) -> Result<bool, RealError> {
    let c = match shape {
        Shape::Rectangular => 3,
        Shape::Triangular => 6,
        Shape::UShaped => 2,
    };
    let square = k.mul(k, work)?;
    Ok(square.compare(&Exact::from_i64(c), work)?.is_ge())
}

// --- the operations ------------------------------------------------------------------

fn check_ratio(ratio: &Exact, p: &Exact, function: Function) -> Result<(), RealError> {
    if ratio.is_negative() {
        return Err(RealError::Domain {
            function,
            arguments: vec![p.clone(), ratio.clone()],
        });
    }
    Ok(())
}

/// The coverage probability of `y ± k·u_c` under the convolution of the
/// dominant `shape` with a normal rest of `u_R = ratio·u_1`, RN34; `k > 0`.
pub fn convolution_coverage(
    shape: Shape,
    k: &Exact,
    ratio: &Exact,
    work: &mut Work,
) -> Result<Evaluation, RealError> {
    let function = Function::CoverageFactor;
    if !k.is_positive() {
        return Err(RealError::Domain {
            function,
            arguments: vec![k.clone(), ratio.clone()],
        });
    }
    check_ratio(ratio, k, function)?;
    let exact_one = Evaluation {
        value: Exact::one(),
        exact: true,
        attempts: 0,
        precision: 0,
    };
    let frame = Frame::new(shape, ratio, work)?;
    if ratio.is_zero() && covers_all(shape, k, work)? {
        return Ok(exact_one);
    }
    let bits = k
        .numerator()
        .bit_length()
        .saturating_add(k.denominator().bit_length())
        .saturating_add(ratio.numerator().bit_length())
        .saturating_add(ratio.denominator().bit_length());
    let cap = ziv::precision_cap(START_BITS, bits);
    let zero_ratio = ratio.is_zero();
    let decided = ziv::ziv(
        work,
        function,
        &[k, ratio],
        START_BITS,
        cap,
        |work, precision| {
            let p = precision.saturating_add(frame.guard);
            let ball = if zero_ratio {
                own_coverage_ball(shape, k, p, work)?
            } else {
                coverage_ball(&frame, k, p, work)?
            };
            Ok(Approx::new(ball))
        },
    )?;
    Ok(Evaluation {
        value: decided.value.to_exact(work)?,
        exact: false,
        attempts: decided.attempts,
        precision: decided.precision,
    })
}

/// The `k` for which `y ± k·u_c` covers `p` under the convolution of the
/// dominant `shape` with a normal rest of `u_R = ratio·u_1`, RN34.
pub fn convolution_coverage_factor(
    shape: Shape,
    p: &Exact,
    ratio: &Exact,
    work: &mut Work,
) -> Result<Evaluation, RealError> {
    let function = Function::CoverageFactor;
    if !p.is_positive() || p.compare(&Exact::one(), work)?.is_ge() {
        return Err(RealError::Domain {
            function,
            arguments: vec![p.clone(), ratio.clone()],
        });
    }
    check_ratio(ratio, p, function)?;
    if ratio.is_zero() {
        return bounded_coverage_factor(shape, p, work);
    }
    let frame = Frame::new(shape, ratio, work)?;
    let bits = p
        .numerator()
        .bit_length()
        .saturating_add(p.denominator().bit_length())
        .saturating_add(ratio.numerator().bit_length())
        .saturating_add(ratio.denominator().bit_length());
    let cap = ziv::precision_cap(START_BITS, bits);
    let undecided = |precision_bits| RealError::RoundingUndecided {
        function,
        arguments: vec![p.clone(), ratio.clone()],
        precision_bits,
    };
    let estimate = search(&frame, p, work)?;
    let rounded = rn34::round_exact(&estimate, work)?;
    let mut c = Candidate::of(&rounded);
    let mut attempts: u32 = 0;
    let mut precision: usize = 0;
    for _ in 0..MAX_MOVES {
        let b_hi = c.upper_boundary(work)?;
        let hi = side_at(&frame, p, &b_hi, cap, work)?;
        let Some((hi_order, hi_attempts, hi_precision)) = hi else {
            return Err(undecided(cap));
        };
        attempts = attempts.max(hi_attempts);
        precision = precision.max(hi_precision);
        if hi_order == Ordering::Less {
            // P(b_hi) < p: k* lies above the upper boundary.
            c = c.up(work)?;
            continue;
        }
        let b_lo = c.lower_boundary(work)?;
        let Some((lo_order, lo_attempts, lo_precision)) = side_at(&frame, p, &b_lo, cap, work)?
        else {
            return Err(undecided(cap));
        };
        attempts = attempts.max(lo_attempts);
        precision = precision.max(lo_precision);
        if lo_order == Ordering::Greater {
            c = c.down(work)?;
            continue;
        }
        return Ok(Evaluation {
            value: c.value(work)?,
            exact: false,
            attempts,
            precision,
        });
    }
    Err(internal("the convolution's coverage factor did not settle"))
}

/// `P(b)` against `p`, decided by enclosures under Ziv's schedule: `None`
/// when the cap is reached (a tie, or a value too close to see).
fn side_at(
    frame: &Frame,
    p: &Exact,
    b: &Pos,
    cap: usize,
    work: &mut Work,
) -> Result<Option<(Ordering, u32, usize)>, RealError> {
    let b = Exact::ratio(b.num.clone(), b.den.clone(), work)?;
    let mut precision = START_BITS.min(cap);
    let mut attempts: u32 = 0;
    loop {
        attempts = attempts.saturating_add(1);
        let rel_bits = match coverage_ball(frame, &b, precision.saturating_add(frame.guard), work) {
            Ok(ball) => {
                if let Some(order) = against(&ball, p, work)? {
                    return Ok(Some((order, attempts, precision)));
                }
                ball.rel_bits()
            }
            Err(Fail::Imprecise) => 0,
            Err(Fail::Error(error)) => return Err(error),
        };
        if precision >= cap || attempts >= ziv::MAX_ATTEMPTS {
            return Ok(None);
        }
        precision = super::rounding::grow(precision, rel_bits).min(cap);
    }
}

/// A ball against an exact `p`: `Some` when every value is on one side.
fn against(ball: &Ball, p: &Exact, work: &mut Work) -> Result<Option<Ordering>, RealError> {
    let (low, high) = ball.ends(work)?;
    let scale = pow2(ball.prec(), work)?;
    let pn = int::mul(p.numerator(), &scale, work)?;
    let low_side = int::compare(&int::mul(&low, p.denominator(), work)?, &pn, work)?;
    if low_side == Ordering::Greater {
        return Ok(Some(Ordering::Greater));
    }
    let high_side = int::compare(&int::mul(&high, p.denominator(), work)?, &pn, work)?;
    if high_side == Ordering::Less {
        return Ok(Some(Ordering::Less));
    }
    Ok(None)
}

/// `P(k) − p` as a ball at `bits` (fixed point), and its midpoint in
/// binary64.
fn residual(frame: &Frame, p: &Exact, k: &Exact, bits: usize, work: &mut Work) -> Step<Ball> {
    let prec = bits.saturating_add(frame.guard);
    let ball = coverage_ball(frame, k, prec, work)?;
    let target = Ball::exact(p, prec, work)?;
    Ok(ball.sub(&target, work)?)
}

/// A dyadic rational near `x` (binary64), as an exact value.
fn exact_of(x: f64, work: &mut Work) -> Result<Exact, RealError> {
    let Some((m, e)) = super::util::dyadic_of(x) else {
        return Ok(Exact::zero());
    };
    Exact::integer(m)?.mul_pow2(e, work)
}

/// The distribution's own factor in binary64: where the search starts.
fn own_factor_f64(shape: Shape, p: f64) -> f64 {
    match shape {
        Shape::Rectangular => p * super::util::sqrt_f64(3.0),
        Shape::Triangular => super::util::sqrt_f64(6.0) * (1.0 - super::util::sqrt_f64(1.0 - p)),
        Shape::UShaped => {
            super::util::sqrt_f64(2.0) * binary64::sin(core::f64::consts::FRAC_PI_2 * p)
        }
    }
}

/// The secant step from `(x0, f0)` and `(x1, f1)`, exactly, truncated to
/// `bits` significant bits; `None` when `f0 = f1`.
fn secant(
    x0: &Exact,
    f0: &Exact,
    x1: &Exact,
    f1: &Exact,
    bits: usize,
    work: &mut Work,
) -> Result<Option<Exact>, RealError> {
    let slope_den = f1.sub(f0, work)?;
    if slope_den.is_zero() {
        return Ok(None);
    }
    let step = f1.mul(&x1.sub(x0, work)?, work)?.div(&slope_den, work)?;
    Ok(Some(truncate(&x1.sub(&step, work)?, bits, work)?))
}

/// The midpoint of a residual ball, exactly.
fn midpoint(ball: &Ball, work: &mut Work) -> Result<Exact, RealError> {
    Exact::ratio(ball.mid().clone(), pow2(ball.prec(), work)?, work)
}

/// The candidate's search (module documentation): secant steps on 64-bit
/// enclosures from the distribution's own factor, kept inside the bracket
/// `(0, ⌈1/√(1 − p)⌉]` (by halving it when a step would leave it), then
/// secant steps at 128 bits from the last two points. Its result only has
/// to land near `k*`.
fn search(frame: &Frame, p: &Exact, work: &mut Work) -> Result<Exact, RealError> {
    // The bracket: P(0) − p = −p, and P(m) >= 1 − 1/m² >= p at the integer
    // m = ⌈1/√(1 − p)⌉ + 1.
    let q = Exact::one().sub(p, work)?;
    let inverse = Exact::one().div(&q, work)?;
    let root = int::sqrt_floor(&inverse.ceil(work)?.numerator().clone(), work)?;
    let mut lo = Exact::zero();
    let mut hi = Exact::integer(int::add(&root, &BigInt::one(), work)?)?;
    let p_f = probability_f64(p);
    let start = own_factor_f64(frame.shape, p_f);
    let rho_f = binary64::exp(
        super::util::ln_big(frame.rho_squared.numerator())
            - super::util::ln_big(frame.rho_squared.denominator()),
    );
    let mut points: Vec<(Exact, Exact)> = Vec::with_capacity(2);
    let mut next = exact_of(start, work)?;
    let mut second = Some(exact_of(
        start * (1.0 + 0.25 * binary64::min(rho_f, 1.0) + 1.0e-6),
        work,
    )?);
    for _ in 0..MAX_SEARCH_STEPS {
        // Inside the bracket, else its midpoint.
        if next.compare(&lo, work)?.is_le() || next.compare(&hi, work)?.is_ge() {
            next = lo.add(&hi, work)?.div(&Exact::from_i64(2), work)?;
        }
        let f = match residual(frame, p, &next, LOW_BITS, work) {
            Ok(ball) => ball,
            Err(Fail::Imprecise) => break,
            Err(Fail::Error(error)) => return Err(error),
        };
        let undecided = f.contains_zero(work)?;
        if !undecided {
            if f.is_positive(work)? {
                hi = next.clone();
            } else {
                lo = next.clone();
            }
        }
        let value = midpoint(&f, work)?;
        if points.len() == 2 {
            points.remove(0);
        }
        points.push((next.clone(), value));
        if undecided {
            break;
        }
        let candidate = match (second.take(), points.as_slice()) {
            (Some(x), _) => Some(x),
            (None, [(x0, f0), (x1, f1)]) => secant(x0, f0, x1, f1, LOW_BITS, work)?,
            _ => None,
        };
        let Some(candidate) = candidate else {
            break;
        };
        let moved = candidate.sub(&next, work)?.abs(work)?;
        next = candidate;
        if moved
            .compare(&next.abs(work)?.mul_pow2(-50, work)?, work)?
            .is_le()
        {
            break;
        }
    }
    // Secant steps at 128 bits from the last two points (or the last and a
    // point beside it).
    let fine = 128_usize;
    let (mut x0, mut x1) = match points.as_slice() {
        [(a, _), (b, _)] => (a.clone(), b.clone()),
        _ => {
            let beside = next.mul(
                &Exact::ratio(
                    BigInt::from_u64((1 << 40) + 1),
                    BigInt::from_u64(1 << 40),
                    work,
                )?,
                work,
            )?;
            (next.clone(), beside)
        }
    };
    let mut f0 = match residual(frame, p, &x0, fine, work) {
        Ok(ball) => midpoint(&ball, work)?,
        Err(Fail::Imprecise) => return Ok(x1),
        Err(Fail::Error(error)) => return Err(error),
    };
    for _ in 0..MAX_SECANT_STEPS {
        let f1 = match residual(frame, p, &x1, fine, work) {
            Ok(ball) => midpoint(&ball, work)?,
            Err(Fail::Imprecise) => return Ok(x1),
            Err(Fail::Error(error)) => return Err(error),
        };
        let Some(x2) = secant(&x0, &f0, &x1, &f1, fine.saturating_add(32), work)? else {
            return Ok(x1);
        };
        let moved = x2.sub(&x1, work)?.abs(work)?;
        x0 = x1;
        f0 = f1;
        x1 = x2;
        // Done when the step is below 2^−118 of k: the candidate is then
        // within a unit of the 34th digit, which the boundaries decide.
        if moved
            .compare(&x1.abs(work)?.mul_pow2(-118, work)?, work)?
            .is_le()
        {
            break;
        }
    }
    Ok(x1)
}

/// `x` to about `bits` significant bits (a dyadic), for the iterates.
fn truncate(x: &Exact, bits: usize, work: &mut Work) -> Result<Exact, RealError> {
    if x.is_zero() {
        return Ok(Exact::zero());
    }
    let (n, d) = (x.numerator(), x.denominator());
    let shift = i64::try_from(bits)
        .unwrap_or(0)
        .saturating_sub(int::i64_of(n.bit_length()))
        .saturating_add(int::i64_of(d.bit_length()));
    let scaled = x.mul_pow2(shift, work)?;
    let floor = scaled.floor(work)?;
    floor.mul_pow2(shift.saturating_neg(), work)
}

/// An exact probability in binary64 (for the search only).
fn probability_f64(p: &Exact) -> f64 {
    binary64::exp(super::util::ln_big(p.numerator()) - super::util::ln_big(p.denominator()))
}

/// [`node_half_count`], for the test that holds it to the bound it secures.
#[cfg(test)]
pub(super) fn node_half_count_of(sigma: &Ball, u: &Ball, p: usize, work: &mut Work) -> Step<usize> {
    node_half_count(sigma, u, p, work)
}
