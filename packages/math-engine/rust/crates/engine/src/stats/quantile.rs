//! The quantile: the `t* > 0` at which a tail reaches an exact probability,
//! rounded to 34 digits by bracketing.
//!
//! # What decides the digits
//!
//! The quantity solved for is `G(t) = γ` with `G = Q` (the upper tail,
//! decreasing in `t`) or `G = H = ½ − Q` (increasing), and `γ` an exact
//! rational. Because `G` is strictly monotone, for a candidate `c` (a
//! 34-digit decimal) with rounding boundaries `b_lo < c < b_hi` (the
//! midpoints to its neighbours, `b_lo` a tenth closer below a power of ten):
//!
//! - `t* > b_lo` exactly when `G(b_lo)` is on `γ`'s far side (`Q(b_lo) > α`,
//!   `H(b_lo) < β`), and `t* < b_hi` when `G(b_hi)` is on the near side;
//! - so if an enclosure of `G(b_lo)` and one of `G(b_hi)` each lie entirely on
//!   the right side of `γ` (an exact comparison of integers), `RN34(t*) = c`,
//!   whatever produced `c`.
//!
//! The enclosures come from `tail.rs` under Ziv's precision schedule and cap
//! (`rounding.rs`); reaching the cap is `ERR_ROUNDING_UNDECIDED`. If a test
//! shows `t*` beyond a boundary, the candidate moves to that neighbour and
//! is tested again. `t*` equal to a boundary is possible only when `G(b) =
//! γ` exactly; for an even integer `ν` with `ν + b²` a rational square that
//! equality is decided exactly (`exact.rs`) and the tie goes to the even
//! coefficient; anywhere else an enclosure cannot see it and the cap is
//! reached (an error, never a guess).
//!
//! # Where `c` comes from
//!
//! A binary64 starting point (`initial_ln_t`), then Halley's method on
//! `ln G` against `ln t` with enclosures at 64 bits, then one or two steps at
//! about 160 bits plus the bits the slope needs, safeguarded by a bracket
//! that halves in `ln t` whenever a step would leave it. None of this is
//! trusted: it only has to land next to `t*` for the bracketing to be cheap.
//!
//! The starting point is the binary64 inverse the Monte Carlo layer has
//! wherever it applies (`binary64_start`: AS 241 for the normal
//! distribution, `mc::student::two_tailed_inverse` for `ν >= 1`, both within
//! `10^−13` of `t*`), so that one Halley step at 64 bits (from `10^−13` to
//! below the 64-bit level's own resolution) is all the low level takes before
//! the last one; elsewhere (`ν < 1`, a probability binary64 cannot hold) it
//! is an asymptotic estimate, a few 64-bit steps from `t*`.
//!
//! # Where the boundary enclosures come from
//!
//! First from the search's last evaluation (`bound_from_last`): the density
//! is decreasing on `t > 0`, so `G` at a boundary within a few units of the
//! 34th digit of the last point is enclosed by that point's value and two
//! densities, which costs two 64-bit logarithms instead of two full
//! evaluations. When that enclosure does not decide (the quantile within
//! about `10^−60` of the boundary, relatively) or there is a tie to see, `G`
//! at the boundary is evaluated itself under Ziv's schedule.

use std::cmp::Ordering;

use crate::bigint::BigInt;
use crate::binary64;
use crate::real::ball::Ball;
use crate::real::error::{Fail, Step};
use crate::real::rn34;
use crate::real::ziv::Approx;
use crate::real::ziv::{RESULT_EXPONENT_MAX, RESULT_EXPONENT_MIN};
use crate::real::{Exact, RealError, Work, int, kernel};

use super::error::internal;
use super::estimate;
use super::exact;
use super::rounding::{self, End, grow};
use super::tail::{self, Dist, Enclosure, Side};
use super::util::{LN_2, Pos, ball_f64, dyadic_of, ln_ball_mid, ln_big, sqrt_f64, usize_of_f64};

/// `ln(10^4801)`: beyond it (or below its negative) a quantile is certainly
/// outside the result range once checked against the boundary itself.
const LN_RANGE: f64 = 11_054.6;

/// Newton steps, all precisions together.
const MAX_STEPS: usize = 300;

/// The candidate moves at most this often.
const MAX_MOVES: usize = 16;

/// What the search solves: `G(t) = num/den` with `G` the tail of `side`
/// (`Upper` or `Center`).
#[derive(Clone, Debug)]
pub(super) struct Target {
    pub side: Side,
    pub num: BigInt,
    pub den: BigInt,
}

/// A decided quantile `coef·10^exp`.
#[derive(Clone, Debug)]
pub(super) struct Solved {
    pub value: Exact,
    pub exact: bool,
    pub attempts: u32,
    pub precision: usize,
}

/// A 34-digit candidate.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct Candidate {
    coef: BigInt,
    exp: i64,
}

fn ten_pow(n: usize, work: &mut Work) -> Result<BigInt, RealError> {
    int::pow10(n, work)
}

impl Candidate {
    /// A positive rounded value as a candidate.
    pub(super) fn of(rounded: &rn34::Decimal34) -> Candidate {
        Candidate {
            coef: rounded.coefficient().clone(),
            exp: rounded.exponent(),
        }
    }

    pub(super) fn up(&self, work: &mut Work) -> Result<Candidate, RealError> {
        let coef = int::add(&self.coef, &BigInt::one(), work)?;
        if coef == ten_pow(34, work)? {
            return Ok(Candidate {
                coef: ten_pow(33, work)?,
                exp: self.exp.saturating_add(1),
            });
        }
        Ok(Candidate {
            coef,
            exp: self.exp,
        })
    }

    pub(super) fn down(&self, work: &mut Work) -> Result<Candidate, RealError> {
        if self.coef == ten_pow(33, work)? {
            return Ok(Candidate {
                coef: int::sub(&ten_pow(34, work)?, &BigInt::one(), work)?,
                exp: self.exp.saturating_sub(1),
            });
        }
        Ok(Candidate {
            coef: int::sub(&self.coef, &BigInt::one(), work)?,
            exp: self.exp,
        })
    }

    /// `m·10^e / 2` as a positive rational.
    fn half(m: &BigInt, e: i64, work: &mut Work) -> Result<Pos, RealError> {
        let scale =
            usize::try_from(e.unsigned_abs()).map_err(|_| internal("a decimal exponent"))?;
        let power = ten_pow(scale, work)?;
        if e >= 0 {
            Pos::new(int::mul(m, &power, work)?, BigInt::from_u64(2))
        } else {
            Pos::new(m.clone(), int::shl(&power, 1, work)?)
        }
    }

    /// The boundary above: `(2c + 1)·10^e / 2`.
    pub(super) fn upper_boundary(&self, work: &mut Work) -> Result<Pos, RealError> {
        let m = int::add(&int::shl(&self.coef, 1, work)?, &BigInt::one(), work)?;
        Candidate::half(&m, self.exp, work)
    }

    /// The boundary below: `(2c − 1)·10^e / 2`, or `(2·10^34 − 1)·10^(e−1)/2`
    /// for `c = 10^33`.
    pub(super) fn lower_boundary(&self, work: &mut Work) -> Result<Pos, RealError> {
        if self.coef == ten_pow(33, work)? {
            let m = int::sub(
                &int::shl(&ten_pow(34, work)?, 1, work)?,
                &BigInt::one(),
                work,
            )?;
            return Candidate::half(&m, self.exp.saturating_sub(1), work);
        }
        let m = int::sub(&int::shl(&self.coef, 1, work)?, &BigInt::one(), work)?;
        Candidate::half(&m, self.exp, work)
    }

    pub(super) fn value(&self, work: &mut Work) -> Result<Exact, RealError> {
        let scale =
            usize::try_from(self.exp.unsigned_abs()).map_err(|_| internal("a decimal exponent"))?;
        let power = ten_pow(scale, work)?;
        if self.exp >= 0 {
            Exact::integer(int::mul(&self.coef, &power, work)?)
        } else {
            Exact::ratio(self.coef.clone(), power, work)
        }
    }

    fn pos(&self, work: &mut Work) -> Result<Pos, RealError> {
        let value = self.value(work)?;
        Pos::new(value.numerator().clone(), value.denominator().clone())
    }
}

/// The largest boundary inside the range, `(10^34 − ½)·10^4767`, and the
/// smallest, `(10^34 − ½)·10^−4834`: a quantile above the first or below the
/// second rounds outside `[10^−4800, 10^4801)`.
fn range_boundary(high: bool, work: &mut Work) -> Result<Pos, RealError> {
    let m = int::sub(
        &int::shl(&ten_pow(34, work)?, 1, work)?,
        &BigInt::one(),
        work,
    )?;
    Candidate::half(&m, if high { 4767 } else { -4834 }, work)
}

/// Where `t*` is relative to `b`, and what deciding it took.
struct Position {
    order: Ordering,
    attempts: u32,
    precision: usize,
}

/// `t*` against `b`: the comparison of `G(b)` with `γ` turned by `G`'s
/// direction.
fn locate(
    dist: &mut Dist,
    target: &Target,
    b: &Pos,
    start: usize,
    cap: usize,
    work: &mut Work,
) -> Result<Position, End> {
    let g_vs_gamma = compare_at(dist, target, b, start, cap, work)?;
    let order = match target.side {
        Side::Center => g_vs_gamma.order.reverse(),
        _ => g_vs_gamma.order,
    };
    Ok(Position {
        order,
        ..g_vs_gamma
    })
}

/// `G(b)` against `γ`, exactly where `exact.rs` applies, else by enclosures
/// under Ziv's schedule.
fn compare_at(
    dist: &mut Dist,
    target: &Target,
    b: &Pos,
    start: usize,
    cap: usize,
    work: &mut Work,
) -> Result<Position, End> {
    if let Some(nu) = dist.nu().cloned()
        && let Some(h) = exact::exact_h(&nu, b, work)?
    {
        let g = match target.side {
            Side::Center => h,
            _ => Exact::ratio(BigInt::one(), BigInt::from_u64(2), work)?.sub(&h, work)?,
        };
        let gamma = Exact::ratio(target.num.clone(), target.den.clone(), work)?;
        return Ok(Position {
            order: g.compare(&gamma, work)?,
            attempts: 0,
            precision: 0,
        });
    }
    let mut precision = start.min(cap);
    let mut attempts: u32 = 0;
    loop {
        attempts = attempts.saturating_add(1);
        let rel_bits = match tail::evaluate(dist, b, target.side, precision, work) {
            Ok(Enclosure::Tiny) => {
                // G(b) < 2^−17000 < γ (γ >= 2^−16385: an exact probability).
                return Ok(Position {
                    order: Ordering::Less,
                    attempts,
                    precision,
                });
            }
            Ok(Enclosure::Value(approx)) => {
                if let Some(order) = rounding::compare(&approx, &target.num, &target.den, work)? {
                    return Ok(Position {
                        order,
                        attempts,
                        precision,
                    });
                }
                approx.ball.rel_bits()
            }
            Err(Fail::Imprecise) => 0,
            Err(Fail::Error(error)) => return Err(End::Real(error)),
        };
        if precision >= cap {
            return Err(End::Undecided(cap));
        }
        precision = grow(precision, rel_bits).min(cap);
    }
}

// --- starting points ------------------------------------------------------------

/// The upper normal quantile for `ln α`, `α <= ½` (Abramowitz and Stegun
/// 26.2.23, error below 4.5·10^−4, used only as a start).
fn normal_guess(ln_alpha: f64) -> f64 {
    let s = sqrt_f64(-2.0 * ln_alpha);
    let num = 2.515_517 + 0.802_853 * s + 0.010_328 * s * s;
    let den = 1.0 + 1.432_788 * s + 0.189_269 * s * s + 0.001_308 * s * s * s;
    let z = s - num / den;
    if z > 1.0e-3 { z } else { 1.0e-3 }
}

/// `ln(½ − e^v)` for `e^v < ½`.
fn ln_half_minus(v: f64) -> f64 {
    binary64::log(0.5 - binary64::exp(v))
}

/// The smallest probability `binary64_start` takes: far inside the normal
/// range, so that `γ` and `2γ` are doubles with their full precision.
const START_MIN_PROBABILITY: f64 = 1.0e-300;

/// The smallest `β` (the central target) `binary64_start` takes: `1 − 2β` is
/// then a double within `2^−53` of the exact one, `2^−33` of `2β`, which is
/// still a far better start than the estimate below.
const START_MIN_CENTRAL: f64 = 1.0e-6;

/// `ln t*` from the binary64 inverses of the Monte Carlo layer (module
/// documentation), or `None` where they do not apply: `ν` below 1 or beyond
/// binary64, a probability below [`START_MIN_PROBABILITY`] or (central)
/// [`START_MIN_CENTRAL`]. Its binary64 work, at most
/// `mc::student::MAX_ITERATIONS` iterations of at most
/// `mc::student::MAX_FRACTION_TERMS` terms, is charged as it was counted,
/// 16 units a term or an iteration.
fn binary64_start(dist: &Dist, target: &Target, work: &mut Work) -> Result<Option<f64>, End> {
    let gamma = binary64::exp(ln_big(&target.num) - ln_big(&target.den));
    let (alpha, central) = match target.side {
        Side::Center if (START_MIN_CENTRAL..0.5).contains(&gamma) => (1.0 - 2.0 * gamma, true),
        Side::Upper if (START_MIN_PROBABILITY..=0.25).contains(&gamma) => (2.0 * gamma, false),
        _ => return Ok(None),
    };
    let t = match dist.nu() {
        None if central => crate::mc::standard_normal_quantile(0.5 + gamma),
        None => -crate::mc::standard_normal_quantile(gamma),
        Some(nu) => {
            let nu = binary64::exp(nu.ln());
            if !(1.0..=f64::MAX).contains(&nu) {
                return Ok(None);
            }
            let mut spent = crate::mc::student::Spent::default();
            let t = crate::mc::student::two_tailed_inverse_counted(alpha, nu, &mut spent);
            let units = spent
                .terms
                .saturating_add(spent.iterations)
                .saturating_mul(16);
            work.charge(units).map_err(End::Real)?;
            match t {
                Some(t) => t,
                None => return Ok(None),
            }
        }
    };
    Ok((t.is_finite() && t > 0.0).then(|| binary64::log(t)))
}

/// The starting `ln t` (binary64): [`binary64_start`] where it applies, else
/// an asymptotic estimate.
fn initial_ln_t(dist: &Dist, target: &Target, work: &mut Work) -> Result<f64, End> {
    if let Some(start) = binary64_start(dist, target, work)? {
        return Ok(start);
    }
    Ok(estimated_ln_t(dist, target))
}

/// The starting `ln t` from asymptotic forms (binary64).
fn estimated_ln_t(dist: &Dist, target: &Target) -> f64 {
    let ln_gamma = ln_big(&target.num) - ln_big(&target.den);
    let (ln_alpha, ln_beta) = match target.side {
        Side::Center => (ln_half_minus(ln_gamma), ln_gamma),
        _ => (ln_gamma, ln_half_minus(ln_gamma)),
    };
    let central = target.side == Side::Center && ln_beta < -2.3;
    match dist.nu() {
        None => {
            if central {
                ln_beta + 0.918_938_533_204_672_7
            } else {
                binary64::log(normal_guess(ln_alpha))
            }
        }
        Some(nu) => {
            let ln_nu = nu.ln();
            let ln_a = ln_nu - LN_2;
            let r = estimate::ln_r(ln_a);
            if central {
                // t ≈ β/f(0), f(0) = R(a)/√(πν).
                return ln_beta - r + 0.5 * (1.144_729_885_849_400_2 + ln_nu);
            }
            let nu_f = binary64::exp(ln_nu);
            let z = normal_guess(ln_alpha);
            if nu_f >= 1.0 && z * z < nu_f {
                let z3 = z * z * z;
                let t = z
                    + (z3 + z) / (4.0 * nu_f)
                    + (5.0 * z3 * z * z + 16.0 * z3 + 3.0 * z) / (96.0 * nu_f * nu_f);
                return binary64::log(t);
            }
            // Q ≈ ν^a t^−ν/(2a·B(a, ½)), ln B = ½ ln π − ln R(a).
            let a = binary64::exp(ln_a);
            let ln_b = 0.5 * 1.144_729_885_849_400_2 - r;
            (a * ln_nu - binary64::log(2.0 * a) - ln_b - ln_alpha) / nu_f
        }
    }
}

// --- Newton ---------------------------------------------------------------------

/// `t = m·2^e`.
#[derive(Clone, Debug)]
struct Dyadic {
    m: BigInt,
    e: i64,
}

impl Dyadic {
    fn pos(&self, work: &mut Work) -> Result<Pos, RealError> {
        let shift =
            usize::try_from(self.e.unsigned_abs()).map_err(|_| internal("a binary exponent"))?;
        if self.e >= 0 {
            Pos::new(int::shl(&self.m, shift, work)?, BigInt::one())
        } else {
            Pos::new(self.m.clone(), int::shl(&BigInt::one(), shift, work)?)
        }
    }

    fn ln(&self) -> f64 {
        ln_big(&self.m) + super::util::i64_f64(self.e) * LN_2
    }

    /// `e^v` for a binary64 `v`, rounded to about 60 bits (by an enclosure of
    /// `exp`; only its midpoint is kept).
    fn exp_of(v: f64, work: &mut Work) -> Result<Dyadic, RealError> {
        let clamped = v.clamp_finite();
        let (m, e) = dyadic_of(clamped.abs()).unwrap_or((BigInt::zero(), 0));
        let m = if clamped < 0.0 { m.negated() } else { m };
        let prec: usize = 96;
        let shift = int::i64_of(prec).saturating_add(e);
        let mid = if shift >= 0 {
            int::shl(&m, usize::try_from(shift).unwrap_or(0), work)?
        } else {
            int::shr(&m, usize::try_from(shift.unsigned_abs()).unwrap_or(0), work)?
        };
        let ball = Ball::from_parts(mid, BigInt::zero(), prec)?;
        let (y, k) = kernel::exp_ball(&ball, work).map_err(|f| match f {
            Fail::Error(e) => e,
            Fail::Imprecise => internal("exp of a starting point"),
        })?;
        Ok(Dyadic {
            m: y.mid().clone(),
            e: k.saturating_sub(int::i64_of(y.prec())),
        })
    }

    /// Keeps the top `bits` bits.
    fn truncate(self, bits: usize, work: &mut Work) -> Result<Dyadic, RealError> {
        let length = self.m.bit_length();
        if length <= bits {
            return Ok(self);
        }
        let drop = length.saturating_sub(bits);
        Ok(Dyadic {
            m: int::shr(&self.m, drop, work)?,
            e: self.e.saturating_add(int::i64_of(drop)),
        })
    }
}

trait ClampFinite {
    fn clamp_finite(self) -> f64;
}

impl ClampFinite for f64 {
    /// Into `[−LN_RANGE − 50, LN_RANGE + 50]`, NaN to 0.
    fn clamp_finite(self) -> f64 {
        let limit = LN_RANGE + 50.0;
        if self.is_nan() {
            0.0
        } else if self > limit {
            limit
        } else if self < -limit {
            -limit
        } else {
            self
        }
    }
}

/// The search's bracket in `ln t`.
#[derive(Clone, Copy, Debug, Default)]
struct Bracket {
    lo: Option<f64>,
    hi: Option<f64>,
}

impl Bracket {
    /// Inside, give or take the binary64 rounding of `ln t` (`10^−10`
    /// relative): a converged step lands on an end to that accuracy, and
    /// halving the bracket there would undo it.
    fn inside(&self, v: f64) -> bool {
        let slack = 1.0e-10 * (1.0 + v.abs());
        self.lo.is_none_or(|lo| v > lo - slack) && self.hi.is_none_or(|hi| v < hi + slack)
    }

    /// A point strictly inside, near `v`: the midpoint when both ends are
    /// known, else a step of 4 beyond the known end.
    fn repair(&self, v: f64) -> f64 {
        if self.inside(v) {
            return v;
        }
        match (self.lo, self.hi) {
            (Some(lo), Some(hi)) => 0.5 * (lo + hi),
            (Some(lo), None) => lo + 4.0,
            (None, Some(hi)) => hi - 4.0,
            (None, None) => v,
        }
    }
}

/// The last evaluation of the search: the point, the enclosure of `G` there,
/// and the enclosure of `ln f` there (64 bits), which the boundary tests
/// reuse.
struct Last {
    t: Dyadic,
    g: Approx,
    ln_f: Ball,
}

/// `r = 1 − γ/G` at precision `w`, from an enclosure of `G > 0`: the
/// residual, without a logarithm (`ln(G/γ) = −ln(1 − r)`).
///
/// With `G = m·2^(e − p)`: `γ/G = (γ·2^−e)/(m·2^−p)`, the ball of the exact
/// `γ·2^−e` at precision `p` divided by `G`'s ball (`Ball::div`).
fn residual(g: &Approx, target: &Target, w: usize, work: &mut Work) -> Step<Ball> {
    let p = g.ball.prec();
    let shift =
        usize::try_from(g.exp2.unsigned_abs()).map_err(|_| internal("a binary exponent"))?;
    let (num, den) = if g.exp2 >= 0 {
        (target.num.clone(), int::shl(&target.den, shift, work)?)
    } else {
        (int::shl(&target.num, shift, work)?, target.den.clone())
    };
    let gamma = Ball::ratio(&num, &den, p, work)?;
    let quotient = gamma.div(&g.ball, work)?;
    Ok(Ball::one(p, work)?
        .sub(&quotient, work)?
        .with_prec(w, work)?)
}

/// `t·f'(t)/f(t)` in binary64: `−(ν + 1)/(1 + ν/t²)`, or `−t²` for the
/// normal distribution (the density's elasticity, for Halley's correction).
fn density_elasticity(dist: &Dist, ln_t: f64) -> f64 {
    match dist.nu() {
        None => -binary64::exp(2.0 * ln_t),
        Some(nu) => {
            let ln_nu = nu.ln();
            let ln_nu1 = if ln_nu > 0.0 {
                ln_nu + binary64::log1p(binary64::exp(-ln_nu))
            } else {
                binary64::log1p(binary64::exp(ln_nu))
            };
            // ln(1 + ν/t²) without overflow: above ν ≈ 10^308 the direct form
            // gave ∞ and an elasticity of 0 instead of −t².
            let ln_ratio = ln_nu - 2.0 * ln_t;
            let ln_one_plus = if ln_ratio > 0.0 {
                ln_ratio + binary64::log1p(binary64::exp(-ln_ratio))
            } else {
                binary64::log1p(binary64::exp(ln_ratio))
            };
            -binary64::exp(ln_nu1 - ln_one_plus)
        }
    }
}

/// Halley's method on `h(s) = ln G(e^s) − ln γ`, `s = ln t`, to about
/// `160` bits plus the slope's guard; the result need not be right, only
/// close (module documentation).
///
/// With `e = t·f/G` and `g = t·f'/f`, `h' = −σe` and `h'' = −σe(1 + g + σe)`
/// (`σ = 1` for `Q`, `−1` for `H`), so Newton's step `Δ_N = σh/e` becomes
/// Halley's `Δ_N/(1 + Δ_N(1 + g + σe)/2)`: cubic convergence, so one step at
/// the last precision takes the error from that of 64 bits to below it. The
/// residual `h = −ln(1 − r)` comes from `r = 1 − γ/G` ([`residual`]); every
/// factor of the step other than `r` is binary64, which costs nothing in the
/// order of convergence (each enters with a relative error far below the
/// step's own size). The 64-bit level runs until its step would land at its
/// own precision (predicted error `κ|Δ|³ <= 2^−56`), then the search jumps
/// to the last level.
fn newton(
    dist: &mut Dist,
    target: &Target,
    start: f64,
    cap: usize,
    work: &mut Work,
) -> Result<(Dyadic, Option<Last>), End> {
    let mut t = Dyadic::exp_of(start, work)?;
    let mut bracket = Bracket::default();
    let mut w: usize = 64;
    let mut final_bits: usize = 160;
    let mut range_checked = (false, false);
    let sign = if target.side == Side::Center {
        -1.0
    } else {
        1.0
    };
    for _ in 0..MAX_STEPS {
        let ln_t = t.ln();
        // The range: check each end once, when the iterate reaches it.
        for high in [true, false] {
            let beyond = if high {
                ln_t > LN_RANGE
            } else {
                ln_t < -LN_RANGE
            };
            let done = if high {
                range_checked.0
            } else {
                range_checked.1
            };
            if beyond && !done {
                let b = range_boundary(high, work)?;
                let position = locate(dist, target, &b, 144, cap, work)?;
                let outside = if high {
                    position.order == Ordering::Greater
                } else {
                    position.order == Ordering::Less
                };
                if outside || position.order == Ordering::Equal {
                    return Err(End::Range);
                }
                let edge = if high { LN_RANGE } else { -LN_RANGE };
                if high {
                    bracket.hi = Some(edge);
                    range_checked.0 = true;
                } else {
                    bracket.lo = Some(edge);
                    range_checked.1 = true;
                }
            }
        }
        if !bracket.inside(ln_t) {
            t = Dyadic::exp_of(bracket.repair(ln_t), work)?;
            continue;
        }
        let pos = t.pos(work)?;
        let enclosure = match tail::evaluate(dist, &pos, target.side, w, work) {
            Ok(e) => e,
            Err(Fail::Imprecise) => {
                w = w.saturating_mul(2).min(cap);
                continue;
            }
            Err(Fail::Error(e)) => return Err(End::Real(e)),
        };
        let Enclosure::Value(g) = enclosure else {
            // G(t) below 2^−17000 < γ: Upper means t > t*, Center t < t*.
            if target.side == Side::Center {
                bracket.lo = Some(ln_t);
            } else {
                bracket.hi = Some(ln_t);
            }
            // Halve the bracket when it has both ends, else step away by at
            // least 8 (doubling with the distance).
            let step = if 0.5 * ln_t.abs() > 8.0 {
                0.5 * ln_t.abs()
            } else {
                8.0
            };
            let away = ln_t + sign * -step;
            let next = match (bracket.lo, bracket.hi) {
                (Some(lo), Some(hi)) => 0.5 * (lo + hi),
                _ => bracket.repair(away),
            };
            t = Dyadic::exp_of(next, work)?;
            continue;
        };
        let r = match residual(&g, target, w, work) {
            Ok(r) => r,
            Err(Fail::Imprecise) => {
                w = w.saturating_mul(2).min(cap);
                continue;
            }
            Err(Fail::Error(e)) => return Err(End::Real(e)),
        };
        let r_f = ball_f64(&r);
        let r_zero = r.contains_zero(work)?;
        if !r_zero {
            // r > 0 is G > γ: for Q (decreasing) t* lies above t.
            if sign * r_f > 0.0 {
                bracket.lo = Some(ln_t);
            } else {
                bracket.hi = Some(ln_t);
            }
        }
        // The density: at 64 bits while the steps are large, at the last
        // level's precision for the last step (whose slope must be exact to
        // far more than binary64, see `slope`). The boundary tests reuse it.
        let density_bits = if w >= final_bits { w } else { 64 };
        let ln_f = match tail::ln_density(dist, &pos, density_bits, work) {
            Ok(b) => b,
            Err(Fail::Imprecise) => Ball::from_parts(BigInt::zero(), BigInt::zero(), 64)?,
            Err(Fail::Error(e)) => return Err(End::Real(e)),
        };
        let ln_f_value = ball_f64(&ln_f);
        let ln_f_value = if ln_f_value.is_finite() {
            ln_f_value
        } else {
            0.0
        };
        let ln_e = ln_t + ln_f_value - ln_ball_mid(&g.ball, g.exp2);
        let rho = binary64::exp((-ln_e).clamp_finite());
        let elasticity = binary64::exp(ln_e.clamp_finite());
        // The slope's guard: `ρ = G/(t f)` multiplies the residual's error.
        let guard = usize_of_f64(-ln_e / LN_2);
        final_bits = 160usize.saturating_add(guard.min(4096));
        // h = −ln(1 − r) = r·(1 + ε_φ), ε_φ = r/2 + r²/3 + … (from log1p when
        // r is not small).
        // Far from γ (r near one, or very negative) `−ln(1 − r)` in binary64
        // is ∞ or poor: ln G − ln γ from the logarithms instead (only the
        // far steps use it; near γ, r is small and exact to its bits).
        let h = if r_f.abs() < 0.5 {
            -binary64::log1p(-r_f)
        } else {
            ln_ball_mid(&g.ball, g.exp2) - (ln_big(&target.num) - ln_big(&target.den))
        };
        let eps_phi = if r_f.abs() < 1.0e-3 {
            r_f / 2.0 + r_f * r_f / 3.0 + r_f * r_f * r_f / 4.0
        } else if r_f == 0.0 {
            0.0
        } else {
            h / r_f - 1.0
        };
        let newton_step = sign * h * rho;
        let curvature = 1.0 + density_elasticity(dist, ln_t) + sign * elasticity;
        let half_curvature = newton_step * curvature / 2.0;
        let eps_halley = if half_curvature.abs() < 0.5 {
            -half_curvature / (1.0 + half_curvature)
        } else {
            0.0
        };
        let delta = newton_step * (1.0 + eps_halley);
        let kappa = 1.0 + curvature * curvature;
        let predicted = kappa * delta.abs() * delta.abs() * delta.abs();
        let evaluated = t.clone();
        // The step is in s = ln t: t·e^Δ = t·(1 + Δ·(e^Δ − 1)/Δ), the factor
        // (e^Δ − 1)/Δ = 1 + Δ/2 + Δ²/6 + Δ³/24 + … in binary64 (it enters
        // with an error far below Δ⁴).
        if delta.abs() < 1.0e-3 {
            // The step's corrections, each `1 + ε` with `ε = O(Δ)`: kept as
            // `ε` (exact to binary64's relative accuracy) and added to one
            // exactly, because rounded into a factor near one they would lose
            // `Δ·2^−53`, which a single last step of `Δ ≈ 2^−55` cannot.
            let eps_exp = delta / 2.0 + delta * delta / 6.0 + delta * delta * delta / 24.0;
            let corrections = eps_phi
                + eps_halley
                + eps_exp
                + eps_phi * eps_halley
                + eps_phi * eps_exp
                + eps_halley * eps_exp;
            let slope_dyadic = match slope(&g, &t, &ln_f, work) {
                Ok(Some(rho_exact)) => rho_exact,
                Ok(None) | Err(Fail::Imprecise) => {
                    let (m, e) = dyadic_of(rho).unwrap_or((BigInt::one(), 0));
                    Dyadic { m, e }
                }
                Err(Fail::Error(e)) => return Err(End::Real(e)),
            };
            t = exact_step(&t, &r, sign, &slope_dyadic, corrections, w, work)?;
        } else {
            t = Dyadic::exp_of(bracket.repair(ln_t + delta), work)?;
        }
        let level_done = r_zero || predicted < pow2_f64(w, 8);
        if level_done && w >= final_bits {
            return Ok((
                t,
                Some(Last {
                    t: evaluated,
                    g,
                    ln_f,
                }),
            ));
        }
        if level_done {
            w = final_bits;
        }
    }
    Err(End::Real(internal("the quantile search did not converge")))
}

/// `2^−(w − slack)` in binary64.
fn pow2_f64(w: usize, slack: usize) -> f64 {
    let bits = w.saturating_sub(slack);
    binary64::exp(-super::util::usize_f64(bits) * LN_2)
}

/// `ρ = G/(t·f)` from the enclosures of `G` and `ln f` at `t`, as a dyadic
/// (the midpoint of a ball at the precision of `G`'s): the slope of the last
/// step. Its relative error is that of the enclosures (about `2^−w`), where a
/// binary64 `ρ` would carry `10^−16` (or `10^−12`, through logarithms of
/// magnitude 5 000) into the step and so into the 34th digit. `None` when
/// `ln f` is beyond `exp_ball`'s range.
fn slope(g: &Approx, t: &Dyadic, ln_f: &Ball, work: &mut Work) -> Step<Option<Dyadic>> {
    if super::util::lower_integer(ln_f, work)? < -65_000
        || super::util::upper_integer(ln_f, work)? > 65_000
    {
        return Ok(None);
    }
    let p = g.ball.prec();
    let (y, k) = kernel::exp_ball(&ln_f.with_prec(p, work)?, work)?;
    // t = (m/2^b)·2^(e + b) with m/2^b in [½, 1): as a ball at `p` bits, so
    // that the quotient keeps them all (an integer factor `m` of 224 bits
    // would push the quotient's value below 2^−200 and leave its fixed
    // point 40 bits).
    let b = t.m.bit_length();
    let scaled_m = Ball::ratio(&t.m, &super::util::pow2(b, work)?, p, work)?;
    let tf = y.with_prec(p, work)?.mul(&scaled_m, work)?;
    let rho = g.ball.div(&tf, work)?;
    // ρ = (G_ball/tf_ball)·2^(g.exp2 − (t.e + b) − k), the quotient's value
    // being mid·2^(−p).
    let e = g
        .exp2
        .saturating_sub(t.e)
        .saturating_sub(int::i64_of(b))
        .saturating_sub(k)
        .saturating_sub(int::i64_of(p));
    if !rho.mid().is_positive() {
        return Ok(None);
    }
    Ok(Some(Dyadic {
        m: rho.mid().clone(),
        e,
    }))
}

/// `t·(1 + Δ)` exactly, `Δ = sign·D·ρ·(1 + ε)` with `D` the residual's
/// midpoint and `ρ` the slope (dyadics) and `ε = O(Δ)` a binary64 (module
/// documentation of [`newton`]); `1 + ε` is formed exactly.
fn exact_step(
    t: &Dyadic,
    d: &Ball,
    sign: f64,
    rho: &Dyadic,
    epsilon: f64,
    w: usize,
    work: &mut Work,
) -> Result<Dyadic, RealError> {
    // 1 + ε = C·2^−s exactly, ε = em·2^ee: s = max(0, −ee) (an integer C).
    let (cm, ce) = match dyadic_of(epsilon.abs()) {
        Some((em, ee)) => {
            let s = usize::try_from(ee.min(0).unsigned_abs())
                .map_err(|_| internal("a binary exponent"))?;
            let em = if epsilon < 0.0 { em.negated() } else { em };
            let shifted = int::shl(&em, usize::try_from(ee.max(0)).unwrap_or(0), work)?;
            (
                int::add(&int::shl(&BigInt::one(), s, work)?, &shifted, work)?,
                int::i64_of(s).saturating_neg(),
            )
        }
        None => (BigInt::one(), 0),
    };
    if !cm.is_positive() {
        return Ok(t.clone());
    }
    // Δ = D_mid·ρ_m·C·2^(ρ_e + c_e − p_D).
    let mut product = int::mul(&int::mul(d.mid(), &rho.m, work)?, &cm, work)?;
    if sign < 0.0 {
        product = product.negated();
    }
    let delta_e = rho
        .e
        .saturating_add(ce)
        .saturating_sub(int::i64_of(d.prec()));
    // t·Δ = m·product·2^(e + delta_e); t = m·2^e = m·2^(−delta_e)·2^(e + delta_e).
    let td = int::mul(&t.m, &product, work)?;
    let (left, right, e) = if delta_e <= 0 {
        let shift =
            usize::try_from(delta_e.unsigned_abs()).map_err(|_| internal("a binary exponent"))?;
        (
            int::shl(&t.m, shift, work)?,
            td,
            t.e.saturating_add(delta_e),
        )
    } else {
        let shift = usize::try_from(delta_e).map_err(|_| internal("a binary exponent"))?;
        (t.m.clone(), int::shl(&td, shift, work)?, t.e)
    };
    let m = int::add(&left, &right, work)?;
    if !m.is_positive() {
        return Err(internal("a Newton step to a non-positive t"));
    }
    Dyadic { m, e }.truncate(w.saturating_add(64), work)
}

// --- the boundary tests ------------------------------------------------------------

/// `t*` against the boundary `b`, from the search's last evaluation when it
/// decides it: `None` when it does not.
///
/// The density is decreasing on `t > 0` (`f'/f = −(ν + 1)t/(ν + t²)`, or `−t`
/// for the normal distribution), so between the last point `t_N` and `b`
/// it lies between `f(t_N)` and `f(b)`, and with `δ = b − t_N`:
///
/// `G(b) = G(t_N) − σ·δ·f(ξ)`, `f(ξ)` between `f(t_N)` and `f(b)`
///
/// (`σ = 1` for `Q`, `−1` for `H = ½ − Q`). The enclosures of `G(t_N)` (the
/// last evaluation, at the search's last precision) and of the two densities
/// (64 bits, through `exp` of their logarithms) give an enclosure of `G(b)`:
/// `δ·f(ξ)` lies in the hull of `δ·f(t_N)` and `δ·f(b)`. It is compared with
/// `γ` exactly, as the full evaluation at `b` would be. The approximation is
/// second order (`|δ|·|f(t_N) − f(b)|` against the margin `|b − t*|·f`), so
/// it decides every case but those where `t*` is extremely close to `b`;
/// those, and a tie, fall back to evaluating `G(b)` itself ([`locate`]).
fn bound_from_last(
    dist: &mut Dist,
    target: &Target,
    last: &Last,
    b: &Pos,
    work: &mut Work,
) -> Step<Option<Ordering>> {
    // δ = b − t_N as dn/dd, dd > 0.
    let shift =
        usize::try_from(last.t.e.unsigned_abs()).map_err(|_| internal("a binary exponent"))?;
    let (dn, dd) = if last.t.e >= 0 {
        let t_n = int::shl(&last.t.m, shift, work)?;
        (
            int::sub(&b.num, &int::mul(&t_n, &b.den, work)?, work)?,
            b.den.clone(),
        )
    } else {
        let den = int::shl(&b.den, shift, work)?;
        (
            int::sub(
                &int::shl(&b.num, shift, work)?,
                &int::mul(&last.t.m, &b.den, work)?,
                work,
            )?,
            den,
        )
    };
    let ln_f_b = tail::ln_density(dist, b, 64, work)?;
    let q = last.g.ball.prec();
    let scale = int::i64_of(q).saturating_sub(last.g.exp2);
    let fixed = usize::try_from(scale).map_err(|_| Fail::Imprecise)?;
    let mut parts = Vec::with_capacity(2);
    for ln_f in [&last.ln_f, &ln_f_b] {
        if super::util::lower_integer(ln_f, work)? < -65_000 {
            return Ok(None);
        }
        let (y, k) = kernel::exp_ball(ln_f, work)?;
        // δ·f is about 2^−114 of f: formed in f's own fixed point (64 bits)
        // it would fall below an ulp, so f is first carried to the target's
        // precision (exact: `with_prec` upwards only shifts).
        let product = y
            .with_prec(fixed.saturating_add(64).max(y.prec()), work)?
            .mul_ratio(&dn, &dd, work)?;
        parts.push(super::util::to_fixed(
            &Approx {
                ball: product,
                exp2: k,
            },
            fixed,
            work,
        )?);
    }
    let (Some(first), Some(second)) = (parts.first(), parts.get(1)) else {
        return Err(Fail::Error(internal("the boundary test's densities")));
    };
    let span = super::util::hull(first, second, work)?;
    let g_n = super::util::to_fixed(&last.g, fixed, work)?;
    let g_b = if target.side == Side::Center {
        g_n.add(&span, work)?
    } else {
        g_n.sub(&span, work)?
    };
    let Some(order) = rounding::compare(&Approx::new(g_b), &target.num, &target.den, work)? else {
        return Ok(None);
    };
    Ok(Some(match target.side {
        Side::Center => order.reverse(),
        _ => order,
    }))
}

/// `t*` against `b`: from the last evaluation when that decides, else by
/// evaluating `G(b)` ([`locate`]).
fn position_of(
    dist: &mut Dist,
    target: &Target,
    last: Option<&Last>,
    b: &Pos,
    cap: usize,
    work: &mut Work,
) -> Result<Position, End> {
    if let Some(last) = last {
        match bound_from_last(dist, target, last, b, work) {
            Ok(Some(order)) => {
                return Ok(Position {
                    order,
                    attempts: 1,
                    precision: last.g.ball.prec(),
                });
            }
            Ok(None) | Err(Fail::Imprecise) => {}
            Err(Fail::Error(e)) => return Err(End::Real(e)),
        }
    }
    locate(dist, target, b, 144, cap, work)
}

// --- the whole search -------------------------------------------------------------

/// The quantile `t* > 0` of `target`, RN34; `cap` is the precision cap of the
/// boundary tests.
pub(super) fn solve(
    dist: &mut Dist,
    target: &Target,
    cap: usize,
    work: &mut Work,
) -> Result<Solved, End> {
    if !target.num.is_positive() || !target.den.is_positive() {
        return Err(End::Real(internal(
            "a quantile of a probability that is not positive",
        )));
    }
    let start = initial_ln_t(dist, target, work)?.clamp_finite();
    let (t, last) = newton(dist, target, start, cap, work)?;
    let rounded = rn34::round_dyadic(&t.m, t.e, work)?;
    let mut c = Candidate {
        coef: rounded.coefficient().clone(),
        exp: rounded.exponent(),
    };
    let mut attempts: u32 = 0;
    let mut precision: usize = 0;
    for _ in 0..MAX_MOVES {
        let b_hi = c.upper_boundary(work)?;
        let hi = position_of(dist, target, last.as_ref(), &b_hi, cap, work)?;
        attempts = attempts.max(hi.attempts);
        precision = precision.max(hi.precision);
        if hi.order == Ordering::Greater {
            c = c.up(work)?;
            continue;
        }
        let b_lo = c.lower_boundary(work)?;
        let lo = position_of(dist, target, last.as_ref(), &b_lo, cap, work)?;
        attempts = attempts.max(lo.attempts);
        precision = precision.max(lo.precision);
        if lo.order == Ordering::Less {
            c = c.down(work)?;
            continue;
        }
        let odd = c.coef.is_odd();
        if hi.order == Ordering::Equal && odd {
            c = c.up(work)?;
        } else if lo.order == Ordering::Equal && odd {
            c = c.down(work)?;
        }
        let adjusted = c.exp.saturating_add(33);
        if !(RESULT_EXPONENT_MIN..=RESULT_EXPONENT_MAX).contains(&adjusted) {
            return Err(End::Range);
        }
        let exact = is_exact(dist, target, &c, work)?;
        return Ok(Solved {
            value: c.value(work)?,
            exact,
            attempts,
            precision,
        });
    }
    Err(End::Real(internal("the quantile candidate did not settle")))
}

/// Whether `G(c) = γ` exactly (only decidable through `exact.rs`).
fn is_exact(
    dist: &Dist,
    target: &Target,
    c: &Candidate,
    work: &mut Work,
) -> Result<bool, RealError> {
    let Some(nu) = dist.nu() else {
        return Ok(false);
    };
    let pos = c.pos(work)?;
    let Some(h) = exact::exact_h(nu, &pos, work)? else {
        return Ok(false);
    };
    let g = match target.side {
        Side::Center => h,
        _ => Exact::ratio(BigInt::one(), BigInt::from_u64(2), work)?.sub(&h, work)?,
    };
    let gamma = Exact::ratio(target.num.clone(), target.den.clone(), work)?;
    Ok(g.compare(&gamma, work)? == Ordering::Equal)
}
