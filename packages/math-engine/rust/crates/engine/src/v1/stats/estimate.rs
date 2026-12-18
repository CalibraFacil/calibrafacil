//! Binary64 estimates of the tail, the density and the cost of each method,
//! used to choose the method (`tail.rs`), the guard bits of a cancellation and
//! the starting point of the quantile search.
//!
//! Nothing here decides a digit of a result: a wrong estimate costs time (a
//! slower method, a retry at a higher precision), never correctness, because
//! every method returns an enclosure of the same number. The arithmetic is
//! binary64 with the engine's own `elementary` functions, so the choices are
//! the same on every platform. Infinities and NaN are allowed to propagate;
//! a cost that is not a number is never chosen.

use crate::numeric::elementary;

use super::tail::{Frame, Side};
use super::util::{LN_2, Pos, ln_big, sqrt_f64};

const LN_PI: f64 = 1.144_729_885_849_400_2;
const LN_2PI: f64 = 1.837_877_066_409_345_5;

/// What is known about the tail at one `t`, in natural logarithms.
#[derive(Clone, Copy, Debug)]
pub(super) struct Estimate {
    /// `ln Q(t)`.
    pub ln_q: f64,
    /// `ln H(t)`, `H = ½ − Q`.
    pub ln_h: f64,
    pub ln_t: f64,
    /// `ln x`, `ln y` (Student only; 0 for the normal).
    pub ln_x: f64,
    pub ln_y: f64,
    /// `a·y`, the centre of the terms of series B (Student only).
    pub lambda: f64,
}

/// A method of `tail.rs`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Method {
    /// Method A (Student only).
    SeriesX,
    /// Method B, or the normal series.
    SeriesY,
    /// Method C or Laplace's fraction, from this level.
    Fraction(usize),
}

/// A method and the bits of cancellation it is expected to lose.
#[derive(Clone, Copy, Debug)]
pub(super) struct Choice {
    pub method: Method,
    pub guard: f64,
}

fn square(x: f64) -> f64 {
    x * x
}

fn log1p_exp(x: f64) -> f64 {
    if x > 0.0 {
        x + elementary::log1p(elementary::exp(-x))
    } else {
        elementary::log1p(elementary::exp(x))
    }
}

/// `ln R(a) = ln Γ(a + ½) − ln Γ(a)` from `ln a`, to a few digits: Stirling's
/// first terms above 16, and the shift `R(a) = R(a + 16)·Π (a + k)/(a + k + ½)`
/// below.
pub(super) fn ln_r(ln_a: f64) -> f64 {
    if ln_a > 2.772_588_722_239_781 {
        let a = elementary::exp(ln_a);
        if !a.is_finite() {
            return 0.5 * ln_a;
        }
        return 0.5 * ln_a - 1.0 / (8.0 * a) + 1.0 / (192.0 * a * a * a);
    }
    let a = elementary::exp(ln_a);
    let mut sum = ln_a - elementary::log(a + 0.5);
    let mut k = 1.0;
    while k < 16.0 {
        sum += elementary::log(a + k) - elementary::log(a + k + 0.5);
        k += 1.0;
    }
    sum + ln_r(elementary::log(a + 16.0))
}

/// The estimate for Student's t.
pub(super) fn student(nu: &Pos, t: &Pos, frame: &Frame) -> Estimate {
    let ln_nu = nu.ln();
    let ln_a = ln_nu - LN_2;
    let ln_t = t.ln();
    let ln_d = ln_big(&frame.d);
    // ln x and ln y from ln(Y/X) through log1p: as differences of ln X, ln Y
    // and ln D they lose everything when one of them is near zero (at ν =
    // 2^62 and t = 2, ln x = −8.7·10^−19 came out as +7·10^−15).
    let ratio = ln_big(&frame.y) - ln_big(&frame.x);
    let (ln_x, ln_y) = if ratio < 0.0 {
        let l = elementary::log1p(elementary::exp(ratio));
        (-l, ratio - l)
    } else {
        let l = elementary::log1p(elementary::exp(-ratio));
        (-ratio - l, -l)
    };
    let r = ln_r(ln_a);
    // (a + ½)·ln x = −(a + ½)·ln(1 + u), u = Y/X = t²/ν, from a·u = t²/2 and
    // ln(1 + u)/u: finite for any ν (with a = e^(ln a) it overflows above
    // ν ≈ 10^308, and ∞·0 made the estimate of ln Q −∞).
    // Where u >= 1 (t² >= ν, u possibly beyond binary64), ln(1 + u) =
    // ln u + ln(1 + 1/u) and its product by a + ½ through logarithms.
    let ln_u = ratio;
    let half_power = if ln_u < 0.0 {
        let u = elementary::exp(ln_u);
        let log1p_ratio = if u < 1.0e-8 {
            1.0 - u / 2.0
        } else {
            elementary::log1p(u) / u
        };
        -(elementary::exp(ln_a + ln_u) * log1p_ratio + 0.5 * (u * log1p_ratio))
    } else {
        let ln_one_plus = log1p_exp(ln_u);
        -(elementary::exp(ln_a + elementary::log(ln_one_plus)) + 0.5 * ln_one_plus)
    };
    let ln_f = half_power + r - 0.5 * (LN_PI + ln_nu);
    let ln_nu_t2 = ln_d - ln_big(&nu.den) - 2.0 * ln_big(&t.den);
    let ln_q_tail = ln_f + ln_nu_t2 - ln_t - log1p_exp(ln_nu);
    let ln_q = if ln_q_tail < -LN_2 { ln_q_tail } else { -LN_2 };
    let ln_f0 = r - 0.5 * (LN_PI + ln_nu);
    let ln_h = h_from(ln_q, ln_f0 + ln_t);
    Estimate {
        ln_q,
        ln_h,
        ln_t,
        ln_x,
        ln_y,
        lambda: elementary::exp(ln_a + ln_y),
    }
}

/// `ln H` from `ln Q`, bounded by `f(0)·t` (the density is largest at 0).
fn h_from(ln_q: f64, ln_bound: f64) -> f64 {
    let q = elementary::exp(ln_q);
    if q < 0.45 {
        let from_q = elementary::log(0.5 - q);
        if from_q < ln_bound { from_q } else { ln_bound }
    } else {
        ln_bound
    }
}

/// The estimate for the normal distribution: `Q ≈ 2φ(t)/(t + √(t² + 8/π))`.
pub(super) fn normal(t: &Pos) -> Estimate {
    let ln_t = t.ln();
    let tf = elementary::exp(ln_t);
    let ln_f = -0.5 * tf * tf - 0.5 * LN_2PI;
    let mills =
        elementary::log(2.0) - elementary::log(tf + sqrt_f64(tf * tf + 2.546_479_089_470_325_4));
    let ln_q_raw = ln_f + mills;
    let ln_q = if ln_q_raw < -LN_2 { ln_q_raw } else { -LN_2 };
    let ln_h = h_from(ln_q, -0.5 * LN_2PI + ln_t);
    Estimate {
        ln_q,
        ln_h,
        ln_t,
        ln_x: 0.0,
        ln_y: 0.0,
        lambda: 0.0,
    }
}

impl Estimate {
    /// The guard bits of series B for this side (the cancellation of
    /// `½ − H` when `Q` is asked for).
    pub fn guard_b(&self, side: Side) -> f64 {
        if side == Side::Upper {
            cancellation(self.ln_q)
        } else {
            0.0
        }
    }
}

/// The bits a subtraction from ½ loses: `log2(½/v)` from `ln v`, plus 4.
fn cancellation(ln_v: f64) -> f64 {
    let bits = (-LN_2 - ln_v) / LN_2 + 4.0;
    if bits > 0.0 { bits } else { 0.0 }
}

fn weighted(terms: f64, prec: f64, guard: f64) -> f64 {
    terms * square((prec + guard) / prec)
}

/// The level a continued fraction starts from: `(0.6·prec/t)² + 16`, an
/// empirical fit of the width of the normal fraction (the loop doubles it
/// when it is not enough).
fn fraction_level(prec: f64, ln_t: f64) -> f64 {
    let t = elementary::exp(ln_t);
    square(0.6 * prec / t) + 16.0
}

/// `a` is a usable cost (positive and finite) below `b` or `b` is not one.
fn better(a: f64, b: f64) -> bool {
    usable(a) && (!usable(b) || a < b)
}

fn usable(cost: f64) -> bool {
    cost.is_finite() && cost > 0.0
}

/// The method for Student's t. `n_max` is the deepest level method C can
/// start from (0: not available).
pub(super) fn choose_student(
    est: &Estimate,
    side: Side,
    prec: usize,
    small_x: bool,
    n_max: usize,
) -> Choice {
    let p = super::util::usize_f64(prec.max(1));
    let guard_a = if side == Side::Center {
        cancellation(est.ln_h)
    } else {
        0.0
    };
    let guard_b = if side == Side::Upper {
        cancellation(est.ln_q)
    } else {
        0.0
    };
    let cost_a = weighted((p + guard_a) / (-est.ln_x / LN_2), p, guard_a);
    let lambda = est.lambda;
    let terms_b = lambda
        + 3.0 * sqrt_f64(lambda * (p + guard_b) * LN_2)
        + (p + guard_b) / (-est.ln_y / LN_2)
        + 4.0;
    let cost_b = weighted(terms_b, p, guard_b);
    let mut best = if small_x || better(cost_a, cost_b) || (!usable(cost_b) && usable(cost_a)) {
        Choice {
            method: Method::SeriesX,
            guard: guard_a,
        }
    } else {
        Choice {
            method: Method::SeriesY,
            guard: guard_b,
        }
    };
    let best_cost = if best.method == Method::SeriesX {
        cost_a
    } else {
        cost_b
    };
    if n_max >= 4 {
        let level = fraction_level(p, est.ln_t);
        let guard_c = guard_a;
        let cost_c = weighted(4.0 * level, p, guard_c);
        let n = super::util::usize_of_f64(level);
        if n <= n_max && better(cost_c, best_cost) && !(small_x && cost_a < cost_c) {
            best = Choice {
                method: Method::Fraction(n),
                guard: guard_c,
            };
        }
    }
    best
}

/// The method for the normal distribution.
pub(super) fn choose_normal(
    est: &Estimate,
    side: Side,
    prec: usize,
    allow_fraction: bool,
) -> Choice {
    let p = super::util::usize_f64(prec.max(1));
    let t = elementary::exp(est.ln_t);
    let guard_s = if side == Side::Upper {
        cancellation(est.ln_q)
    } else {
        0.0
    };
    let cost_s = weighted(1.36 * t * t + p + guard_s + 8.0, p, guard_s);
    let series = Choice {
        method: Method::SeriesY,
        guard: guard_s,
    };
    if !allow_fraction || t < 0.5 {
        return series;
    }
    let guard_f = if side == Side::Center {
        cancellation(est.ln_h)
    } else {
        0.0
    };
    let level = fraction_level(p, est.ln_t);
    let cost_f = weighted(4.0 * level, p, guard_f);
    if better(cost_f, cost_s) {
        Choice {
            method: Method::Fraction(super::util::usize_of_f64(level)),
            guard: guard_f,
        }
    } else {
        series
    }
}
