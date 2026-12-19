//! Enclosures of the tail of the normal and Student's t distributions at a
//! positive rational `t`: `Q(t) = P(T > t)`, `H(t) = P(0 < T <= t) = ½ − Q(t)`
//! and `1 − Q(t)`, each with a relative accuracy of about the precision asked.
//!
//! Everything below is evaluated in balls (`real::ball`), whose
//! operations keep the containment property; what each method has to
//! establish is its identity and the bound on the part of a series or a
//! continued fraction it does not compute. Those are derived beside each
//! method.
//!
//! # Notation
//!
//! `ν = vn/vd > 0`, `a = ν/2`, `t = tn/td > 0`, and with the common
//! denominator `D = vn·td² + vd·tn²`: `x = ν/(ν + t²) = X/D`, `y = t²/(ν + t²) =
//! Y/D`, `X = vn·td²`, `Y = vd·tn²`, `x + y = 1`. `R(a) = Γ(a + ½)/Γ(a)`
//! (`gamma.rs`), so that `1/B(a, ½) = R(a)/√π`. The density is
//! `f(t) = x^(a+½)·R(a)/√(πν)` (normal: `φ(t) = e^(−t²/2)/√(2π)`).
//!
//! # The methods (Student's t)
//!
//! - **A, the series in x** (DLMF 8.17.8 with the `₂F₁` of 15.2.1):
//!   `Q = ½ I_x(a, ½) = x^a R(a)/(2√π) · Σ_(n>=0) u_n/(a + n)`, `u_n = (½)_n/n!·x^n`.
//!   All terms are positive and `term_(n+1)/term_n = x·(n + ½)/(n + 1)·(a +
//!   n)/(a + n + 1) < x`, so the part after term `N` is at most
//!   `term_N·x/(1 − x) = term_N·X/Y`. Fast when `x` is small (`t² >> ν`).
//! - **B, the series in y** (the same identity for `I_y(½, a) = 1 − I_x(a, ½)`):
//!   `H = ½ I_y(½, a) = y^½ x^a R(a)/√π · Σ_(n>=0) w_n`, `w_0 = 1`,
//!   `w_(n+1) = w_n·r_n`, `r_n = y(a + ½ + n)/(3/2 + n)`. Terms positive; `r_n`
//!   tends to `y` monotonically (from above when `a > 1`, from below
//!   otherwise), so after term `N` every later ratio is at most `ρ = max(r_N,
//!   y)` and the rest is at most `w_N·ρ/(1 − ρ)`, used once `ρ < 1`. Its
//!   cost is about `a·y + √(a·y·prec) + prec` terms whatever `ν` is
//!   (`a·y < t²/2`), which is what makes `ν = 10^30` as cheap as `ν = 30`.
//!   `Q = ½ − H` loses the bits of `H`'s closeness to ½, which the precision
//!   is raised by (estimated; Ziv's loop raises it further when short).
//! - **C, a continued fraction from a three-term recurrence.** With
//!   `J_n(t) = ∫_t^∞ (s − t)^n/n! f(s) ds > 0` (finite for `n < ν`), `J_(−1) =
//!   f(t)`, `J_0 = Q(t)`, integration by parts of `(ν + s²) f'(s) = −(ν + 1)
//!   s f(s)` against `(s − t)^n/n!` gives, for `0 <= n < ν − 1`,
//!
//!   `(ν + t²) J_(n−1) = t(ν − 1 − 2n) J_n + (n + 1)(ν − 1 − n) J_(n+1)`.
//!
//!   (The boundary term at infinity vanishes because `s^(n+2) f(s) → 0` for
//!   `n < ν − 1`.) So `g_n = J_(n−1)/J_n > 0` satisfies `g_n = L_n + B_n/g_(n+1)`
//!   with `L_n = t(ν − 1 − 2n)/(ν + t²)` and `B_n = (n + 1)(ν − 1 − n)/(ν + t²)`,
//!   both positive for `n < (ν − 1)/2`; hence `g_n > L_n`, and `g_N <= L_N +
//!   B_N/L_(N+1)` when `N + 1 < (ν − 1)/2`. Starting from that interval at
//!   `N` and applying the maps backwards (each is decreasing in `g_(n+1)`, so
//!   the low end comes from the high one and the reverse) gives an interval
//!   holding the true `g_0 = f(t)/Q(t)`. Only positivity is used: no
//!   convergence theorem is needed for the enclosure, and the interval's
//!   width says how many levels were enough. As `ν → ∞` the recurrence is
//!   Laplace's continued fraction for the normal tail. It is the method for
//!   small tails at large `ν`, where B would cancel.
//!
//! # The methods (normal)
//!
//! - **The series:** `H = φ(t)·t·Σ_(n>=0) t^(2n)/(2n+1)!!`; positive terms with
//!   ratios `t²/(2n + 3)` that decrease, so the rest after a term whose next
//!   ratio is at most ½ is at most that term.
//! - **Laplace's continued fraction:** the repeated integrals `Hh_n(t) =
//!   ∫_t^∞ Hh_(n−1)` of the normal density (all positive, `Hh_(−1) =
//!   e^(−t²/2)`, `Hh_0 = √(2π) Q`) satisfy `Hh_(n−1) = t·Hh_n + (n + 1)·Hh_(n+1)`
//!   (DLMF 7.18.8 in this scaling, and the limit of the recurrence above), so
//!   `g_n = Hh_(n−1)/Hh_n = t + (n + 1)/g_(n+1)`, `g_n ∈ [t, t + (n + 1)/t]`, and
//!   `Q = φ(t)/g_0`, enclosed exactly as for C.
//!
//! # Which method
//!
//! A binary64 estimate of the costs (`estimate.rs`) picks the cheapest. The
//! choice changes the cost and never the result: every method returns an
//! enclosure of the same number. A continued fraction whose interval is not
//! narrow enough at the deepest level `ν` allows falls back to a series.
//!
//! # Tiny values
//!
//! A value certainly below `2^−17000` (far below the result range, `10^−4800
//! > 2^−15946`) is reported as [`Enclosure::Tiny`] without being evaluated:
//! the exponential of a logarithm below `−65536` is never formed.

use std::cmp::Ordering;

use crate::bigint::BigInt;
use crate::real::ball::Ball;
use crate::real::error::{Fail, Step};
use crate::real::ziv::Approx;
use crate::real::{RealError, Work, consts, int, kernel};

use super::error::internal;
use super::estimate::{self, Method};
use super::gamma::GammaCache;
use super::util::{Pos, big, ceil_ratio, index, is_small, lower_integer, to_fixed, upper_integer};

/// Values certainly below `2^−TINY_BITS` are [`Enclosure::Tiny`].
pub(super) const TINY_BITS: i64 = 17000;

/// The largest number of terms a series may take: far beyond any estimate,
/// a guard against a loop that the work budget would stop anyway.
const MAX_SERIES_TERMS: usize = 1 << 24;

/// Which quantity is asked for.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Side {
    /// `Q(t) = P(T > t)`.
    Upper,
    /// `H(t) = P(0 < T <= t) = ½ − Q(t)`.
    Center,
    /// `1 − Q(t) = P(T <= t)`.
    Lower,
}

/// An enclosure of the asked quantity.
#[derive(Clone, Debug)]
pub(super) enum Enclosure {
    Value(Approx),
    /// The quantity is certainly below `2^−TINY_BITS`.
    Tiny,
}

/// The distribution of one calculation, and its cached constants.
#[derive(Clone, Debug)]
pub(super) struct Dist {
    /// `None` for the normal distribution.
    nu: Option<Pos>,
    gamma: GammaCache,
    log_norm: Option<Ball>,
}

impl Dist {
    pub fn normal() -> Dist {
        Dist {
            nu: None,
            gamma: GammaCache::default(),
            log_norm: None,
        }
    }

    pub fn student(nu: Pos) -> Dist {
        Dist {
            nu: Some(nu),
            gamma: GammaCache::default(),
            log_norm: None,
        }
    }

    pub fn nu(&self) -> Option<&Pos> {
        self.nu.as_ref()
    }

    /// `ln R(a) − ½ ln π` (Student) or `−½ ln 2π` (normal), absolute
    /// precision `prec`; the logarithm of the density's constant factor with
    /// `√ν` left out.
    pub fn log_norm(&mut self, prec: usize, work: &mut Work) -> Step<Ball> {
        if let Some(ball) = &self.log_norm
            && ball.prec() >= prec
        {
            return Ok(ball.with_prec(prec, work)?);
        }
        // Computed once per calculation at no less than 208 bits, which
        // covers every precision a typical quantile search and a first Ziv
        // attempt ask for; a higher request recomputes it. The search's last
        // step asks for 160 bits plus its guard, and the series add 16 and
        // 8 more, so 193 bits are common: at 184 (1.0.0) the constant was
        // computed twice per coverage factor, each time 115k to 208k units
        // at a non-integer ν.
        let inner = prec.max(200).saturating_add(8);
        if let Some(nu) = &self.nu
            && let Some(value) = super::gamma::closed_log_norm(&nu.num, &nu.den, inner, work)?
        {
            self.log_norm = Some(value.clone());
            return Ok(value.with_prec(prec, work)?);
        }
        let ln_pi = kernel::ln_ball(&consts::pi(inner, work)?, work)?.with_prec(inner, work)?;
        let value = match &self.nu {
            None => ln_pi
                .add(&consts::ln2(inner, work)?, work)?
                .scale_down(1, work)?
                .neg(),
            Some(nu) => {
                let ln_r = self.gamma.ln_r(&nu.num, &nu.den, inner, work)?;
                ln_r.sub(&ln_pi.scale_down(1, work)?, work)?
            }
        };
        self.log_norm = Some(value.clone());
        Ok(value.with_prec(prec, work)?)
    }
}

/// The integers of one argument: `X`, `Y`, `D` (module documentation).
#[derive(Clone, Debug)]
pub(super) struct Frame {
    pub x: BigInt,
    pub y: BigInt,
    pub d: BigInt,
}

impl Frame {
    pub fn new(nu: &Pos, t: &Pos, work: &mut Work) -> Result<Frame, RealError> {
        let td2 = int::mul(&t.den, &t.den, work)?;
        let tn2 = int::mul(&t.num, &t.num, work)?;
        let x = int::mul(&nu.num, &td2, work)?;
        let y = int::mul(&nu.den, &tn2, work)?;
        let d = int::add(&x, &y, work)?;
        Ok(Frame { x, y, d })
    }
}

/// What a method encloses before it is turned into the side asked for.
enum Raw {
    /// `Q(t)`.
    Q(Option<Approx>),
    /// `H(t)`.
    H(Option<Approx>),
}

/// The quantity `side` at `t > 0`, with a relative accuracy of about `prec`
/// bits.
pub(super) fn evaluate(
    dist: &mut Dist,
    t: &Pos,
    side: Side,
    prec: usize,
    work: &mut Work,
) -> Step<Enclosure> {
    let (raw, fixed) = match dist.nu.clone() {
        None => normal(dist, t, side, prec, work)?,
        Some(nu) => student(dist, &nu, t, side, prec, work)?,
    };
    convert(raw, side, fixed, work)
}

/// `½` or `1` (as `2^shift`, shift −1 or 0) as a ball at `prec` whose radius
/// also covers any offset below `2^−TINY_BITS`.
fn near(shift_half: bool, prec: usize, work: &mut Work) -> Step<Ball> {
    let mid = super::util::pow2(
        if shift_half {
            prec.saturating_sub(1)
        } else {
            prec
        },
        work,
    )?;
    let tiny = usize::try_from(TINY_BITS).map_err(|_| internal("TINY_BITS"))?;
    let rad = if prec > tiny {
        int::add(
            &super::util::pow2(prec.saturating_sub(tiny), work)?,
            &BigInt::one(),
            work,
        )?
    } else {
        BigInt::one()
    };
    Ok(Ball::from_parts(mid, rad, prec)?)
}

/// From what a method enclosed to the side asked, at fixed-point precision
/// `fixed` when a subtraction or an addition is needed.
fn convert(raw: Raw, side: Side, fixed: usize, work: &mut Work) -> Step<Enclosure> {
    let value = |approx: Option<Approx>| approx.map(Enclosure::Value).unwrap_or(Enclosure::Tiny);
    let ball = match (raw, side) {
        (Raw::Q(q), Side::Upper) => return Ok(value(q)),
        (Raw::H(h), Side::Center) => return Ok(value(h)),
        (Raw::Q(None), Side::Lower) => near(false, fixed, work)?,
        (Raw::Q(None), Side::Center) | (Raw::H(None), Side::Upper | Side::Lower) => {
            near(true, fixed, work)?
        }
        (Raw::Q(Some(q)), Side::Lower) => {
            Ball::one(fixed, work)?.sub(&to_fixed(&q, fixed, work)?, work)?
        }
        (Raw::Q(Some(q)), Side::Center) => Ball::one(fixed, work)?
            .scale_down(1, work)?
            .sub(&to_fixed(&q, fixed, work)?, work)?,
        (Raw::H(Some(h)), Side::Upper) => Ball::one(fixed, work)?
            .scale_down(1, work)?
            .sub(&to_fixed(&h, fixed, work)?, work)?,
        (Raw::H(Some(h)), Side::Lower) => Ball::one(fixed, work)?
            .scale_down(1, work)?
            .add(&to_fixed(&h, fixed, work)?, work)?,
    };
    Ok(Enclosure::Value(Approx::new(ball)))
}

/// `e^L · S` for a positive ball `S`, or `None` when it is certainly below
/// `2^−TINY_BITS`.
///
/// For `L <= 0`, `e^L <= 2^L`; with `S < 2^s` the product is below
/// `2^(L + s)`. `exp_ball` takes `|L| < 2^16`; a ball reaching below
/// `−65000` that is not certainly tiny is too wide to use (`Imprecise`).
fn exp_times(l: &Ball, s: &Ball, work: &mut Work) -> Step<Option<Approx>> {
    let l_upper = upper_integer(l, work)?;
    let s_bits = int::i64_of(s.mag_upper(work)?.bit_length()).saturating_sub(int::i64_of(s.prec()));
    if l_upper <= 0 && l_upper.saturating_add(s_bits) < TINY_BITS.saturating_neg() {
        return Ok(None);
    }
    if lower_integer(l, work)? < -65_000 {
        return Err(Fail::Imprecise);
    }
    let (e, k) = kernel::exp_ball(l, work)?;
    let product = e.with_prec(s.prec(), work)?.mul(s, work)?;
    Ok(Some(Approx {
        ball: product,
        exp2: k,
    }))
}

/// The guard bits for a cancellation of about `bits` bits (an estimate,
/// clamped to `[0, 70 000]`).
fn guard_of(bits: f64) -> usize {
    super::util::usize_of_f64(bits).min(70_000)
}

// --- Student's t ----------------------------------------------------------------

fn student(
    dist: &mut Dist,
    nu: &Pos,
    t: &Pos,
    side: Side,
    prec: usize,
    work: &mut Work,
) -> Step<(Raw, usize)> {
    let frame = Frame::new(nu, t, work)?;
    let est = estimate::student(nu, t, &frame);
    if est.ln_q < -11_000.0 && certainly_tiny(dist, nu, t, &frame, work)? {
        let fixed = prec.saturating_add(16);
        return Ok((Raw::Q(None), fixed));
    }
    let small_x = int::compare(&int::shl(&frame.x, 1, work)?, &frame.d, work)?.is_le();
    let n_max = fraction_depth(nu, work)?;
    let choice = estimate::choose_student(&est, side, prec, small_x, n_max);
    if let Method::Fraction(n) = choice.method {
        let fixed = prec
            .saturating_add(16)
            .saturating_add(guard_of(choice.guard));
        if let Some(q) = fraction_t(dist, nu, t, &frame, n, n_max, prec, work)? {
            return Ok((Raw::Q(q), fixed));
        }
        let fallback = estimate::choose_student(&est, side, prec, small_x, 0);
        return series_t(dist, nu, t, &frame, fallback, est.guard_b(side), prec, work);
    }
    series_t(dist, nu, t, &frame, choice, est.guard_b(side), prec, work)
}

#[allow(
    clippy::too_many_arguments,
    reason = "the pieces of one evaluation, passed rather than recomputed"
)]
fn series_t(
    dist: &mut Dist,
    nu: &Pos,
    t: &Pos,
    frame: &Frame,
    choice: estimate::Choice,
    fallback_guard: f64,
    prec: usize,
    work: &mut Work,
) -> Step<(Raw, usize)> {
    // Whatever the estimates said, series A never runs where `1 − x =
    // y < 2^−30` (it would need more than 2^30·prec terms) and series B never
    // where `x < 2^−30`: exact comparisons, so a wrong binary64 estimate can
    // cost time but never the budget. The other series is then the fast one.
    let y_tiny = int::compare(&int::shl(&frame.y, 30, work)?, &frame.d, work)?.is_lt();
    let x_tiny = int::compare(&int::shl(&frame.x, 30, work)?, &frame.d, work)?.is_lt();
    let use_y = match choice.method {
        Method::SeriesY => !x_tiny,
        _ => y_tiny,
    };
    if use_y {
        // B for Q loses the bits of Q's smallness; the choice's guard covers
        // them when B was chosen, the estimate's when it was not.
        let guard = if choice.method == Method::SeriesY {
            choice.guard
        } else {
            fallback_guard
        };
        let inner = prec.saturating_add(16).saturating_add(guard_of(guard));
        return Ok((Raw::H(series_y(dist, nu, t, frame, inner, work)?), inner));
    }
    let inner = prec
        .saturating_add(16)
        .saturating_add(guard_of(choice.guard));
    Ok((Raw::Q(series_x(dist, nu, t, frame, inner, work)?), inner))
}

/// Whether `Q(t) < 2^−TINY_BITS` follows from the first level of method C:
/// for `ν > 1`, `g_0 > L_0 = t(ν − 1)/(ν + t²)` (the recurrence at `n = 0`,
/// valid for `ν > 1`, with `g_1 > 0`), so `Q = f/g_0 < f·(ν + t²)/(t(ν − 1)) =
/// f·D/(tn·td·(vn − vd))`. Checked on an upper bound of its logarithm, below
/// `−11 800 < −17 000·ln 2`. This is what keeps `t = 3·10^8` at `ν = 10^131`
/// (`Q ≈ e^(−4.5·10^16)`) from asking any series for a value.
fn certainly_tiny(
    dist: &mut Dist,
    nu: &Pos,
    t: &Pos,
    frame: &Frame,
    work: &mut Work,
) -> Step<bool> {
    if int::compare(&nu.num, &nu.den, work)?.is_le() {
        return Ok(false);
    }
    let prec = 64;
    let gap = int::sub(&nu.num, &nu.den, work)?;
    let below = int::mul(&int::mul(&t.num, &t.den, work)?, &gap, work)?;
    let ratio = super::util::ln_ratio(&frame.d, &below, prec, work)?.with_prec(prec, work)?;
    let bound = ln_density(dist, t, prec, work)?.add(&ratio, work)?;
    Ok(upper_integer(&bound, work)? < -11_800)
}

/// The deepest level C may start from: the largest `N` with `N + 1 < (ν −
/// 1)/2`, i.e. `vn − (2N + 3)·vd > 0`; zero when there is none.
fn fraction_depth(nu: &Pos, work: &mut Work) -> Result<usize, RealError> {
    // N < (ν − 3)/2: N_max = ⌈(vn − 3vd)/(2vd)⌉ − 1 when vn > 3vd.
    let three = int::mul(&nu.den, &BigInt::from_u64(3), work)?;
    if int::compare(&nu.num, &three, work)?.is_le() {
        return Ok(0);
    }
    let gap = int::sub(&nu.num, &three, work)?;
    let two_den = int::shl(&nu.den, 1, work)?;
    let (q, r) = int::div_rem(&gap, &two_den, work)?;
    let n = if r.is_zero() {
        int::sub(&q, &BigInt::one(), work)?
    } else {
        q
    };
    Ok(n.to_u64()
        .and_then(|n| usize::try_from(n).ok())
        .unwrap_or(usize::MAX)
        .min(1 << 20))
}

/// `a·ln x`, `x = X/D`, with an absolute error of a few units of `2^−prec`.
///
/// When `u = t²/ν = Y/X <= ¼`: `a·ln x = −a·ln(1 + u) = −(t²/2)·Σ_(j>=1)
/// (−u)^(j−1)/j` (from `a·u = t²/2`), an alternating series of decreasing
/// terms whose rest after the term with the power `u^(j−1)` is at most
/// `u^j/(j+1) <= u^j`, the power the loop holds next. Its relative accuracy
/// becomes the product's, so `bits(t²)` guard bits make it absolute; no
/// guard grows with `ν`. Otherwise `ln x` from `ln_ratio`, with `bits(a)`
/// guard bits for the product by `a`.
fn a_ln_x(nu: &Pos, t: &Pos, frame: &Frame, prec: usize, work: &mut Work) -> Step<Ball> {
    let four_y = int::shl(&frame.y, 2, work)?;
    if int::compare(&four_y, &frame.x, work)?.is_le() {
        let t_bits = t.num.bit_length().saturating_sub(t.den.bit_length());
        let inner = prec
            .saturating_add(8)
            .saturating_add(t_bits.saturating_mul(2));
        let mut power = Ball::one(inner, work)?;
        let mut sum = Ball::from_parts(BigInt::zero(), BigInt::zero(), inner)?;
        let mut converged = false;
        for j in 1..=inner.saturating_add(16) {
            let term = power.div_int(&big(j), work)?;
            sum = if j & 1 == 1 {
                sum.add(&term, work)?
            } else {
                sum.sub(&term, work)?
            };
            power = power.mul_ratio(&frame.y, &frame.x, work)?;
            if is_small(&power) {
                sum = sum.widen(&power.mag_upper(work)?, work)?;
                converged = true;
                break;
            }
        }
        if !converged {
            return Err(Fail::Error(internal(
                "the series of ln(1 + u) did not converge",
            )));
        }
        let tn2 = int::mul(&t.num, &t.num, work)?;
        let td2 = int::shl(&int::mul(&t.den, &t.den, work)?, 1, work)?;
        return Ok(sum
            .mul_ratio(&tn2, &td2, work)?
            .neg()
            .with_prec(prec, work)?);
    }
    let guard = nu
        .num
        .bit_length()
        .saturating_sub(nu.den.bit_length())
        .saturating_add(4);
    let inner = prec.saturating_add(guard);
    let ln_x = super::util::ln_ratio(&frame.x, &frame.d, inner, work)?.with_prec(inner, work)?;
    let two_den = int::shl(&nu.den, 1, work)?;
    Ok(ln_x
        .mul_ratio(&nu.num, &two_den, work)?
        .with_prec(prec, work)?)
}

/// Method A: `Q`.
fn series_x(
    dist: &mut Dist,
    nu: &Pos,
    t: &Pos,
    frame: &Frame,
    prec: usize,
    work: &mut Work,
) -> Step<Option<Approx>> {
    let l = a_ln_x(nu, t, frame, prec, work)?
        .add(&dist.log_norm(prec, work)?, work)?
        .sub(&consts::ln2(prec, work)?, work)?;
    // The sum Σ u_n/(a + n) >= 1/a: bits(a) more bits keep its relative
    // accuracy in fixed point.
    let guard = nu
        .num
        .bit_length()
        .saturating_sub(nu.den.bit_length())
        .saturating_add(2);
    let inner = prec.saturating_add(guard);
    let two_den = int::shl(&nu.den, 1, work)?;
    let mut u = Ball::one(inner, work)?;
    let mut sum = Ball::from_parts(BigInt::zero(), BigInt::zero(), inner)?;
    let tail_bits =
        int::i64_of(frame.x.bit_length()).saturating_sub(int::i64_of(frame.y.bit_length()));
    // a + n = (vn + 2n·vd)/(2vd); u_(n+1) = u_n·X(2n+1)/(D(2n+2)): the
    // integers advance by one addition each.
    let step_den = int::shl(&nu.den, 1, work)?;
    let step_x = int::shl(&frame.x, 1, work)?;
    let step_d = int::shl(&frame.d, 1, work)?;
    let mut denominator = nu.num.clone();
    let mut x_odd = frame.x.clone();
    let mut d_even = step_d.clone();
    for _ in 0..MAX_SERIES_TERMS {
        // term = u_n / (a + n) = u_n · 2vd / (vn + 2n·vd).
        let term = u.mul_ratio(&two_den, &denominator, work)?;
        sum = sum.add(&term, work)?;
        // The rest is at most term·X/Y (X/Y < 2^tail_bits); stop when that
        // is below 128 ulps.
        let upper = term.mag_upper(work)?;
        if int::i64_of(upper.bit_length()).saturating_add(tail_bits) <= 7 {
            let tail = ceil_ratio(&upper, &frame.x, &frame.y, work)?;
            sum = sum.widen(&tail, work)?;
            return exp_times(&l, &sum, work);
        }
        // u_(n+1) = u_n·x·(2n+1)/(2n+2), one exact ratio: a product by a
        // ball `x` would let its radius bound (`Ball::mul`, up to twice the
        // exact one) compound over the terms.
        u = u.mul_ratio(&x_odd, &d_even, work)?;
        denominator = int::add(&denominator, &step_den, work)?;
        x_odd = int::add(&x_odd, &step_x, work)?;
        d_even = int::add(&d_even, &step_d, work)?;
    }
    Err(Fail::Error(internal("the series in x did not converge")))
}

/// Method B: `H`.
fn series_y(
    dist: &mut Dist,
    nu: &Pos,
    t: &Pos,
    frame: &Frame,
    prec: usize,
    work: &mut Work,
) -> Step<Option<Approx>> {
    let half_ln_y = super::util::ln_ratio(&frame.y, &frame.d, prec, work)?
        .with_prec(prec, work)?
        .scale_down(1, work)?;
    let m = half_ln_y
        .add(&a_ln_x(nu, t, frame, prec, work)?, work)?
        .add(&dist.log_norm(prec, work)?, work)?;
    let mut w = Ball::one(prec, work)?;
    let mut sum = Ball::from_parts(BigInt::zero(), BigInt::zero(), prec)?;
    // r_n = y(2a + 1 + 2n)/(3 + 2n) = up_n/down_n with
    // up_n = Y·(vn + (1+2n)·vd) and down_n = D·(3 + 2n)·vd: both arithmetic
    // progressions in n, advanced by one addition each.
    let step_up = int::shl(&int::mul(&frame.y, &nu.den, work)?, 1, work)?;
    let step_down = int::shl(&int::mul(&frame.d, &nu.den, work)?, 1, work)?;
    let mut up = int::mul(&frame.y, &int::add(&nu.num, &nu.den, work)?, work)?;
    let mut down = int::mul(
        &frame.d,
        &int::mul(&nu.den, &BigInt::from_u64(3), work)?,
        work,
    )?;
    for _ in 0..MAX_SERIES_TERMS {
        sum = sum.add(&w, work)?;
        if is_small(&w) {
            // ρ = max(r_n, y); the rest is at most w·ρ/(1 − ρ).
            let r_is_larger = int::compare(
                &int::mul(&up, &frame.d, work)?,
                &int::mul(&frame.y, &down, work)?,
                work,
            )? == Ordering::Greater;
            let (rho_num, rho_den) = if r_is_larger {
                (up.clone(), down.clone())
            } else {
                (frame.y.clone(), frame.d.clone())
            };
            let gap = int::sub(&rho_den, &rho_num, work)?;
            if gap.is_positive() {
                let tail = ceil_ratio(&w.mag_upper(work)?, &rho_num, &gap, work)?;
                if tail.bit_length() <= super::util::SMALL_BITS.saturating_add(1) {
                    sum = sum.widen(&tail, work)?;
                    return exp_times(&m, &sum, work);
                }
            }
        }
        w = w.mul_ratio(&up, &down, work)?;
        up = int::add(&up, &step_up, work)?;
        down = int::add(&down, &step_down, work)?;
    }
    Err(Fail::Error(internal("the series in y did not converge")))
}

/// Method C: `Q`, or `None` when the interval at the deepest level allowed
/// is not narrow enough.
#[allow(
    clippy::too_many_arguments,
    reason = "the pieces of one evaluation, passed rather than recomputed"
)]
fn fraction_t(
    dist: &mut Dist,
    nu: &Pos,
    t: &Pos,
    frame: &Frame,
    start: usize,
    n_max: usize,
    prec: usize,
    work: &mut Work,
) -> Step<Option<Option<Approx>>> {
    let mut n = start.min(n_max);
    loop {
        let inner = prec
            .saturating_add(16)
            .saturating_add(big(n).bit_length().saturating_mul(2));
        if let Some(g0) = fraction_interval_t(nu, t, frame, n, inner, work)?
            && g0.rel_bits() >= int::i64_of(prec.saturating_add(8))
        {
            {
                // f = exp(a ln x + ½ ln(x/ν) + log_norm); x/ν = vd·td²/D.
                let td2 = int::mul(&t.den, &t.den, work)?;
                let half_ln =
                    super::util::ln_ratio(&int::mul(&nu.den, &td2, work)?, &frame.d, inner, work)?
                        .with_prec(inner, work)?
                        .scale_down(1, work)?;
                let l = a_ln_x(nu, t, frame, inner, work)?
                    .add(&half_ln, work)?
                    .add(&dist.log_norm(inner, work)?, work)?;
                let inverse = Ball::one(inner, work)?.div(&g0, work)?;
                return Ok(Some(exp_times(&l, &inverse, work)?));
            }
        }
        if n >= n_max {
            return Ok(None);
        }
        n = n.saturating_mul(2).min(n_max);
    }
}

/// A positive rational `num/den`.
type Ratio = (BigInt, BigInt);

/// `⌊num·2^shift/den⌋` and `⌈num·2^shift/den⌉` for `num >= 0`, `den > 0`.
fn floor_ceil(
    num: &BigInt,
    den: &BigInt,
    shift: usize,
    work: &mut Work,
) -> Result<(BigInt, BigInt), RealError> {
    let (q, r) = int::div_rem(&int::shl(num, shift, work)?, den, work)?;
    let ceil = if r.is_zero() {
        q.clone()
    } else {
        int::add(&q, &BigInt::one(), work)?
    };
    Ok((q, ceil))
}

/// The enclosure of `g_0` for `g_k = L_k + B_k/g_(k+1)` from `g_n ∈ [L_n, L_n +
/// B_n/L_(n+1)]` (module documentation, methods C and Laplace), every `L_k`,
/// `B_k` a positive rational; `None` when an end reaches zero.
///
/// The two ends are integers in units of `2^−p` rounded outwards at every
/// step: the low end `lo_k = ⌊L_k⌋ + ⌊B_k·2^2p / hi_(k+1)⌋` (the map is
/// decreasing, so the low end comes from the high one, and dividing by an
/// upper bound of `g_(k+1)` gives a lower bound of `B_k/g_(k+1)`) and the high
/// end `hi_k = ⌈L_k⌉ + ⌈B_k·2^2p / lo_(k+1)⌉`. Each step adds at most two
/// units to the width beyond what the maps themselves do to it; a ball's
/// radius bound (`Ball::div`) would instead multiply it by up to eight per
/// level, which the levels where `B_k > g²` amplify.
fn fraction_interval(
    n: usize,
    prec: usize,
    l: &dyn Fn(usize, &mut Work) -> Result<Ratio, RealError>,
    b: &dyn Fn(usize, &mut Work) -> Result<Ratio, RealError>,
    work: &mut Work,
) -> Result<Option<Ball>, RealError> {
    let twice = prec.saturating_mul(2);
    let (l_num, l_den) = l(n, work)?;
    let (l_next_num, l_next_den) = l(n.saturating_add(1), work)?;
    let (b_num, b_den) = b(n, work)?;
    let (mut lo, l_ceil) = floor_ceil(&l_num, &l_den, prec, work)?;
    let (l_next, _) = floor_ceil(&l_next_num, &l_next_den, prec, work)?;
    if !l_next.is_positive() {
        return Ok(None);
    }
    let (_, quotient) = floor_ceil(&b_num, &int::mul(&b_den, &l_next, work)?, twice, work)?;
    let mut hi = int::add(&l_ceil, &quotient, work)?;
    for k in (0..n).rev() {
        if !lo.is_positive() {
            return Ok(None);
        }
        let (l_num, l_den) = l(k, work)?;
        let (b_num, b_den) = b(k, work)?;
        let (l_floor, l_ceil) = floor_ceil(&l_num, &l_den, prec, work)?;
        let (low_part, _) = floor_ceil(&b_num, &int::mul(&b_den, &hi, work)?, twice, work)?;
        let (_, high_part) = floor_ceil(&b_num, &int::mul(&b_den, &lo, work)?, twice, work)?;
        lo = int::add(&l_floor, &low_part, work)?;
        hi = int::add(&l_ceil, &high_part, work)?;
    }
    let mid = int::shr(&int::add(&lo, &hi, work)?, 1, work)?;
    let rad = int::sub(&hi, &mid, work)?;
    Ok(Some(Ball::from_parts(mid, rad, prec)?))
}

/// `g_0` for Student's t from level `n` (method C).
fn fraction_interval_t(
    nu: &Pos,
    t: &Pos,
    frame: &Frame,
    n: usize,
    prec: usize,
    work: &mut Work,
) -> Result<Option<Ball>, RealError> {
    // L_k = tn·td·(vn − (1+2k)vd)/D ; B_k = (k+1)(vn − (1+k)vd)·td²/D.
    let tt = int::mul(&t.num, &t.den, work)?;
    let td2 = int::mul(&t.den, &t.den, work)?;
    let l = |k: usize, work: &mut Work| -> Result<Ratio, RealError> {
        let c = int::sub(&nu.num, &int::mul(&index(2, k, 1)?, &nu.den, work)?, work)?;
        Ok((int::mul(&tt, &c, work)?, frame.d.clone()))
    };
    let b = |k: usize, work: &mut Work| -> Result<Ratio, RealError> {
        let next = big(k.saturating_add(1));
        let c = int::sub(&nu.num, &int::mul(&next, &nu.den, work)?, work)?;
        Ok((
            int::mul(&int::mul(&next, &c, work)?, &td2, work)?,
            frame.d.clone(),
        ))
    };
    fraction_interval(n, prec, &l, &b, work)
}

// --- the normal distribution ------------------------------------------------------

fn normal(
    dist: &mut Dist,
    t: &Pos,
    side: Side,
    prec: usize,
    work: &mut Work,
) -> Step<(Raw, usize)> {
    let est = estimate::normal(t);
    let choice = estimate::choose_normal(&est, side, prec, true);
    let inner = prec
        .saturating_add(16)
        .saturating_add(guard_of(choice.guard));
    if let Method::Fraction(n) = choice.method {
        if let Some(q) = fraction_normal(dist, t, n, prec, work)? {
            return Ok((Raw::Q(q), inner));
        }
        let fallback = estimate::choose_normal(&est, side, prec, false);
        let inner = prec
            .saturating_add(16)
            .saturating_add(guard_of(fallback.guard));
        return Ok((Raw::H(series_normal(dist, t, inner, work)?), inner));
    }
    Ok((Raw::H(series_normal(dist, t, inner, work)?), inner))
}

/// `−t²/2 + log_norm`, the logarithm of `φ(t)`.
fn ln_phi(dist: &mut Dist, t: &Pos, prec: usize, work: &mut Work) -> Step<Ball> {
    let tn2 = int::mul(&t.num, &t.num, work)?;
    let td2 = int::shl(&int::mul(&t.den, &t.den, work)?, 1, work)?;
    let half_square = Ball::ratio(&tn2, &td2, prec, work)?;
    Ok(dist.log_norm(prec, work)?.sub(&half_square, work)?)
}

/// The normal series: `H`.
fn series_normal(dist: &mut Dist, t: &Pos, prec: usize, work: &mut Work) -> Step<Option<Approx>> {
    // H = φ(t)·t·S', S' = Σ t^(2n)/(2n+1)!! >= 1: with `t` taken out of the
    // sum (into the logarithm), the fixed-point sum keeps its relative
    // accuracy however small `t` is, with no guard bits.
    let ln_t = super::util::ln_ratio(&t.num, &t.den, prec, work)?.with_prec(prec, work)?;
    let l = ln_phi(dist, t, prec, work)?.add(&ln_t, work)?;
    let tn2 = int::mul(&t.num, &t.num, work)?;
    let td2 = int::mul(&t.den, &t.den, work)?;
    let mut term = Ball::one(prec, work)?;
    let mut sum = Ball::from_parts(BigInt::zero(), BigInt::zero(), prec)?;
    for n in 0..MAX_SERIES_TERMS {
        sum = sum.add(&term, work)?;
        let odd = index(2, n, 3)?;
        let next_den = int::mul(&td2, &odd, work)?;
        // The next ratio t²/(2n + 3) <= ½, and the later ones are smaller:
        // the rest is at most the term just added.
        let half_or_less = int::compare(&int::shl(&tn2, 1, work)?, &next_den, work)?.is_le();
        if half_or_less && is_small(&term) {
            sum = sum.widen(&term.mag_upper(work)?, work)?;
            return exp_times(&l, &sum, work);
        }
        term = term.mul_ratio(&tn2, &next_den, work)?;
    }
    Err(Fail::Error(internal("the normal series did not converge")))
}

/// Laplace's continued fraction: `Q`, or `None` when level `n` (doubled up to
/// `2^20`) does not narrow the interval enough.
fn fraction_normal(
    dist: &mut Dist,
    t: &Pos,
    start: usize,
    prec: usize,
    work: &mut Work,
) -> Step<Option<Option<Approx>>> {
    let mut n = start;
    loop {
        let inner = prec
            .saturating_add(16)
            .saturating_add(big(n).bit_length().saturating_mul(2));
        let l = |_: usize, _: &mut Work| -> Result<Ratio, RealError> {
            Ok((t.num.clone(), t.den.clone()))
        };
        let b = |k: usize, _: &mut Work| -> Result<Ratio, RealError> {
            Ok((big(k.saturating_add(1)), BigInt::one()))
        };
        let Some(g0) = fraction_interval(n, inner, &l, &b, work)? else {
            return Ok(None);
        };
        if g0.rel_bits() >= int::i64_of(prec.saturating_add(8)) {
            let l = ln_phi(dist, t, inner, work)?;
            let inverse = Ball::one(inner, work)?.div(&g0, work)?;
            return Ok(Some(exp_times(&l, &inverse, work)?));
        }
        if n >= 1 << 20 {
            return Ok(None);
        }
        n = n.saturating_mul(2);
    }
}

// --- the density, for the quantile search -------------------------------------------

/// `ln f(t)`, absolute precision `prec`.
pub(super) fn ln_density(dist: &mut Dist, t: &Pos, prec: usize, work: &mut Work) -> Step<Ball> {
    match dist.nu.clone() {
        None => ln_phi(dist, t, prec, work),
        Some(nu) => {
            let frame = Frame::new(&nu, t, work)?;
            let td2 = int::mul(&t.den, &t.den, work)?;
            let half_ln =
                super::util::ln_ratio(&int::mul(&nu.den, &td2, work)?, &frame.d, prec, work)?
                    .with_prec(prec, work)?
                    .scale_down(1, work)?;
            Ok(a_ln_x(&nu, t, &frame, prec, work)?
                .add(&half_ln, work)?
                .add(&dist.log_norm(prec, work)?, work)?)
        }
    }
}
