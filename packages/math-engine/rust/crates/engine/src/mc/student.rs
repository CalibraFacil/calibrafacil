//! The two-tailed inverse of Student's t distribution in binary64: the `t >= 0`
//! with `P(|T_nu| > t) = alpha`, accurate over the whole domain.
//!
//! The Monte Carlo layer needs `student_t_inverse_2t(alpha, nu)` for any
//! `alpha` in `(0, 1)`, down to the subnormals, and any integer `nu >= 1`, up
//! to `f64::MAX`. Taking `1 - alpha / 2` and inverting the one-tailed quantile
//! cancels for small `alpha` (at `alpha = 1e-15` and `nu = 1` it is off by 10 %,
//! at `alpha <= 1.1e-16` it has nothing left), so this function works on the
//! tail probability itself and never forms `1 - alpha / 2`.
//!
//! # Methods
//!
//! | region | method |
//! | --- | --- |
//! | `nu = 1` | closed form `cot(pi alpha / 2)`; `2/(pi alpha) (1 - x^2/3 - x^4/45)` with `x = pi alpha / 2` below `alpha = 1e-4`, the constant `2/pi` in two doubles |
//! | `nu = 2` | closed form `(1 - alpha) sqrt(2 / (2 - alpha)) / sqrt(alpha)` |
//! | `nu >= 1000` and `nu >= 150 z^2` | Cornish-Fisher in `1/nu` (Abramowitz and Stegun 26.7.5), four terms, `z` the normal quantile of the same two-tailed probability |
//! | otherwise | safeguarded Newton iteration on `ln t` against the log of the probability |
//!
//! `z` comes from Wichura's AS 241 (as in the sibling `normal` module), but
//! evaluated from `ln(alpha / 2)`, so a subnormal `alpha`, whose half is not a
//! double, is exact. The Cornish-Fisher series stops after `nu^-4`: its
//! neglected term is about `1e-4 (z^2/nu)^5 z` for large `z` and about
//! `0.05/nu^5` for small `z`; at the two thresholds (scanned on the boundary
//! for every `alpha`) the error is 3e-15 relative at most.
//!
//! ## The Newton region
//!
//! With `a = nu/2`, `w = t^2/nu` and `x = 1/(1 + w)`, the two-tailed
//! probability is the regularised incomplete beta function
//! `P(|T| > t) = I_x(a, 1/2)` and `P(|T| <= t) = I_{1-x}(1/2, a)`. Both are
//! evaluated in logs, from the continued fraction (modified Lentz) on the side
//! where it converges quickly (`w > 3 / (nu + 2)` for the tail, else the
//! central part), the other one as `ln(1 - p)` from it. The prefactor is
//!
//! ```text
//! ln tail    = K - ln a + ln h(a, 1/2, x)
//! ln central = K + ln 2 + ln h(1/2, a, 1 - x)
//! K          = (1/2) ln w - (a + 1/2) ln(1 + w) - ln B(a, 1/2)
//! ```
//!
//! with `-ln B(a, 1/2) = ln Gamma(a + 1/2) - ln Gamma(a) - (1/2) ln pi` and
//! the difference of the two log-gammas from the recurrence up to `a = 12` and
//! then its asymptotic series (the Bernoulli polynomials at 1/2), so it has no
//! cancellation. `K` is also `ln(t f(t))` for the density `f`, which gives the
//! Newton step on `s = ln t` its slope, `2 t f / p`, without another function.
//!
//! The iteration solves for the tail when `alpha <= 1/2` and for the central
//! probability `1 - alpha` (exact there) above it, so that the unknown is
//! never a difference of two numbers close to one. It keeps a bracket
//! `(lo, hi)` and replaces any Newton step that leaves it, or is not finite,
//! by a geometric bisection. A step below `1e-9` in `ln t` is the last one:
//! Newton's error after it is the square of the step times a curvature of at
//! most a few thousand, far below a double's resolution.
//!
//! ## Limits
//!
//! * `nu = 1` and `alpha < 3.5e-309` is a `t` above `f64::MAX` (it is
//!   `2/(pi alpha)`); the function returns `Some(f64::INFINITY)`, the value
//!   rounded to nearest. No other `nu` reaches it: `t` is about
//!   `alpha^(-1/nu)`.
//! * Every loop is bounded by a constant: the continued fraction by
//!   [`MAX_FRACTION_TERMS`], the iteration by [`MAX_ITERATIONS`], the
//!   log-gamma shift by [`MAX_SHIFTS`].
//! * Accuracy against the exact layer (`stats`, RN34 of the quantile at
//!   the exact value of the double `alpha`), measured by the tests: on the
//!   grid of 255 points (`grid_against_the_exact_layer`, part of the suite)
//!   and on 12 475 points from `alpha = 5e-324` to `1 - 1e-12` and `nu = 1`
//!   to `1e300` (`dense_against_the_exact_layer`, ignored; 2026-12-18):
//!   `nu = 1` and `nu = 2` 2.2e-16, the series 4.9e-16, the iteration
//!   4.7e-14. The iteration's worst cases are `nu = 3` to `5` in the far tail
//!   (`alpha < 1e-200`): a log near 744 has an error of one ulp, 1e-13, and
//!   the slope of `ln alpha` in `ln t` there is `nu`. Both tests hold every
//!   method to 1e-13.
//! * Deterministic: only the engine's own `exp`, `log`, `log1p`, `tan`, IEEE
//!   arithmetic and `sqrt`, so the same bits on every platform.

use crate::binary64::{exp, log, log1p, max, min, tan};

/// `ln 2`.
const LN_2: f64 = std::f64::consts::LN_2;
/// `pi / 2`.
const FRAC_PI_2: f64 = std::f64::consts::FRAC_PI_2;
/// `2/pi` as the sum of two doubles: the double nearest to it, and the rest.
const TWO_OVER_PI_HIGH: f64 = std::f64::consts::FRAC_2_PI;
const TWO_OVER_PI_LOW: f64 = -3.935_735_335_036_497e-17;
/// `ln(pi) / 2`.
const HALF_LN_PI: f64 = 0.572_364_942_924_700_1;

/// Below this `alpha` the Cauchy quantile is written as its series in `x = pi alpha / 2`.
const CAUCHY_SERIES_ALPHA: f64 = 1e-4;

/// The smallest `nu` for which the Cornish-Fisher series is used, whatever `z`
/// (at `z = 0` its neglected term is `0.05/nu^5`).
const CORNISH_FISHER_MIN_NU: f64 = 1000.0;
/// The Cornish-Fisher series is used from `nu >= CORNISH_FISHER_RATIO z^2`.
const CORNISH_FISHER_RATIO: f64 = 150.0;
/// The starting value of the iteration is the Cornish-Fisher one from here.
const START_MIN_NU: f64 = 10.0;
const START_RATIO: f64 = 3.0;

/// At or above this `alpha` (`|p - 1/2| <= 0.425` for `p = alpha / 2`) the
/// normal quantile is AS 241's central rational function.
const NORMAL_CENTRAL_ALPHA: f64 = 0.15;
const SPLIT_2: f64 = 5.0;
const CONST_1: f64 = 0.180625;
const CONST_2: f64 = 1.6;

const A: [f64; 8] = [
    3.3871328727963665,
    133.14166789178438,
    1971.5909503065513,
    13731.69376550946,
    45921.95393154987,
    67265.7709270087,
    33430.57558358813,
    2509.0809287301227,
];
const B: [f64; 8] = [
    1.0,
    42.31333070160091,
    687.1870074920579,
    5394.196021424751,
    21213.794301586597,
    39307.89580009271,
    28729.085735721943,
    5226.495278852854,
];
const C: [f64; 8] = [
    1.4234371107496835,
    4.630337846156546,
    5.769497221460691,
    3.6478483247632045,
    1.2704582524523684,
    0.2417807251774506,
    0.022723844989269184,
    0.0007745450142783414,
];
const D: [f64; 8] = [
    1.0,
    2.053191626637759,
    1.6763848301838038,
    0.6897673349851,
    0.14810397642748008,
    0.015198666563616457,
    0.0005475938084995345,
    1.0507500716444169e-9,
];
const E: [f64; 8] = [
    6.657904643501103,
    5.463784911164114,
    1.7848265399172913,
    0.29656057182850487,
    0.026532189526576124,
    0.0012426609473880784,
    2.7115555687434876e-5,
    2.0103343992922881e-7,
];
const F: [f64; 8] = [
    1.0,
    0.599832206555888,
    0.1369298809227358,
    0.014875361290850615,
    0.0007868691311456133,
    1.8463183175100548e-5,
    1.421511758316446e-7,
    2.0442631033899397e-15,
];

/// The most terms of the continued fraction. It converges in a few tens of
/// terms for a small `nu` and in `O(sqrt(nu))` near its switch point; the
/// tests measure the largest count the region reaches.
pub const MAX_FRACTION_TERMS: u32 = 20_000;
/// The most steps of the Newton iteration, bisections included.
pub const MAX_ITERATIONS: u32 = 100;
/// The most steps of the recurrence of the log-gamma difference (from
/// `a = 1/2` to 12 takes 12).
pub const MAX_SHIFTS: u32 = 16;

/// The continued fraction stops when a factor is within this of 1.
const FRACTION_TOLERANCE: f64 = 4.5e-16;
/// Smaller than this, a denominator of the Lentz recurrence is replaced by it.
const FRACTION_TINY: f64 = 1e-300;
/// A step of the iteration, in `ln t`, below this is the last one.
const FINAL_STEP: f64 = 1e-9;
/// A step is limited to this many units of `ln t`.
const MAX_STEP: f64 = 40.0;
/// Past this `t / sqrt(nu)` its square overflows toward infinity: `ln(1 + w)` is `ln w`.
const HUGE_RATIO: f64 = 1e100;
/// `a` from which the log-gamma difference is its asymptotic series.
const SERIES_FROM: f64 = 12.0;
/// The bracket is closed when `hi <= lo (1 + this)`.
const BRACKET_CLOSED: f64 = 4.5e-16;

/// The work one call did: the terms of the continued fraction (each a few
/// tens of operations) and the steps of the iteration (each an evaluation of
/// the logarithms and exponentials of one point besides its fraction), both
/// summed over the call. A pure function of `(alpha, nu)`, so a Monte Carlo
/// run can count it against its work limit deterministically (SPEC 7;
/// `mc::cost::student_extra`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Spent {
    pub terms: u64,
    pub iterations: u64,
}

/// How a request is answered.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Method {
    Cauchy,
    TwoDegrees,
    CornishFisher,
    Newton,
}

/// The `t >= 0` with `P(|T_nu| > t) = alpha` for Student's t with `nu` degrees
/// of freedom.
///
/// `alpha` is in `(0, 1)`, subnormal values included. `degrees_of_freedom` is
/// an integer-valued double in `[1, f64::MAX]` (the caller truncates it; a
/// fractional value is evaluated for that real `nu`). Anything else, NaN and
/// the infinities included, is `None`. On the domain the answer is always a
/// number: the only non-finite one is `+inf` for `nu = 1` and `alpha` below
/// `3.5e-309`, where the quantile is above `f64::MAX`.
///
/// The relative error is below `1e-13` over the whole domain (see the tests).
#[must_use]
pub fn two_tailed_inverse(alpha: f64, degrees_of_freedom: f64) -> Option<f64> {
    two_tailed_inverse_counted(alpha, degrees_of_freedom, &mut Spent::default())
}

/// [`two_tailed_inverse`], adding to `spent` the work it did.
pub fn two_tailed_inverse_counted(
    alpha: f64,
    degrees_of_freedom: f64,
    spent: &mut Spent,
) -> Option<f64> {
    let nu = degrees_of_freedom;
    if !(alpha > 0.0 && alpha < 1.0 && (1.0..=f64::MAX).contains(&nu)) {
        return None;
    }
    let (method, z) = select(alpha, nu);
    Some(match method {
        Method::Cauchy => cauchy(alpha),
        Method::TwoDegrees => two_degrees(alpha),
        Method::CornishFisher => cornish_fisher(z, nu),
        Method::Newton => newton(alpha, nu, z, spent),
    })
}

/// The method for a request inside the domain, and the normal quantile `z` of
/// the same two-tailed probability (0 where it is not needed).
fn select(alpha: f64, nu: f64) -> (Method, f64) {
    if nu == 1.0 {
        return (Method::Cauchy, 0.0);
    }
    if nu == 2.0 {
        return (Method::TwoDegrees, 0.0);
    }
    let z = normal_two_tailed(alpha);
    if nu >= CORNISH_FISHER_MIN_NU && nu >= CORNISH_FISHER_RATIO * z * z {
        (Method::CornishFisher, z)
    } else {
        (Method::Newton, z)
    }
}

/// The polynomial `c[0] + c[1] r + ... + c[7] r^7`, Horner from the top.
fn horner(coefficients: &[f64; 8], r: f64) -> f64 {
    coefficients
        .iter()
        .rev()
        .fold(0.0, |accumulator, &coefficient| {
            accumulator * r + coefficient
        })
}

/// The `z > 0` with `P(|Z| > z) = alpha` for a standard normal `Z`, by AS 241
/// (PPND16, relative error about 1e-15). Below `alpha = 0.15` it is evaluated
/// from `ln(alpha / 2)`, so that a subnormal `alpha` is exact.
fn normal_two_tailed(alpha: f64) -> f64 {
    if alpha >= NORMAL_CENTRAL_ALPHA {
        let q = (1.0 - alpha) / 2.0;
        let r = CONST_1 - q * q;
        return q * horner(&A, r) / horner(&B, r);
    }
    let mut r = (-(log(alpha) - LN_2)).sqrt();
    if r <= SPLIT_2 {
        r -= CONST_2;
        horner(&C, r) / horner(&D, r)
    } else {
        r -= SPLIT_2;
        horner(&E, r) / horner(&F, r)
    }
}

/// `nu = 1`: `t = cot(pi alpha / 2)`.
fn cauchy(alpha: f64) -> f64 {
    if alpha < CAUCHY_SERIES_ALPHA {
        let x = FRAC_PI_2 * alpha;
        let x2 = x * x;
        let correction = 1.0 - x2 * (1.0 / 3.0 + x2 * (1.0 / 45.0));
        return (TWO_OVER_PI_HIGH / alpha + TWO_OVER_PI_LOW / alpha) * correction;
    }
    if alpha > 0.5 {
        tan(FRAC_PI_2 * (1.0 - alpha))
    } else {
        1.0 / tan(FRAC_PI_2 * alpha)
    }
}

/// `nu = 2`: `P(|T| > t) = 1 - t / sqrt(2 + t^2)`, so
/// `t = (1 - alpha) sqrt(2 / (alpha (2 - alpha)))`, written so that neither
/// `alpha (2 - alpha)` nor the quotient under the root leaves the range.
fn two_degrees(alpha: f64) -> f64 {
    (1.0 - alpha) * (2.0 / (2.0 - alpha)).sqrt() / alpha.sqrt()
}

/// The Cornish-Fisher expansion of the quantile in `1/nu` (Abramowitz and
/// Stegun 26.7.5), through `nu^-4`.
fn cornish_fisher(z: f64, nu: f64) -> f64 {
    let z2 = z * z;
    let g1 = z * (z2 + 1.0) / 4.0;
    let g2 = z * (z2 * (5.0 * z2 + 16.0) + 3.0) / 96.0;
    let g3 = z * (z2 * (z2 * (3.0 * z2 + 19.0) + 17.0) - 15.0) / 384.0;
    let g4 = z * (z2 * (z2 * (z2 * (79.0 * z2 + 776.0) + 1482.0) - 1920.0) - 945.0) / 92160.0;
    let u = 1.0 / nu;
    z + u * (g1 + u * (g2 + u * (g3 + u * g4)))
}

/// `ln Gamma(s + 1/2) - ln Gamma(s)` for `s >= 12`: `(1/2) ln s` and the series
/// `sum -(2 - 2^(1-2k)) B_2k / (2k (2k - 1) s^(2k-1))`, `k = 1..7`.
fn ln_gamma_ratio_large(s: f64) -> f64 {
    let u = 1.0 / s;
    let u2 = u * u;
    let series = u
        * (-1.0 / 8.0
            + u2 * (1.0 / 192.0
                + u2 * (-1.0 / 640.0
                    + u2 * (17.0 / 14336.0
                        + u2 * (-31.0 / 18432.0
                            + u2 * (691.0 / 180224.0 - u2 * (5461.0 / 425984.0)))))));
    0.5 * log(s) + series
}

/// `ln Gamma(a + 1/2) - ln Gamma(a)` for `a >= 1/2`. The recurrence
/// `R(a) = R(a + 1) a / (a + 1/2)` moves `a` up to the series.
fn ln_gamma_ratio(a: f64) -> f64 {
    let mut shifted = a;
    let mut sum = 0.0;
    for _ in 0..MAX_SHIFTS {
        if shifted >= SERIES_FROM {
            break;
        }
        sum += log1p(0.5 / shifted);
        shifted += 1.0;
    }
    ln_gamma_ratio_large(shifted) - sum
}

/// The continued fraction `h` of the incomplete beta function (modified
/// Lentz): `I_x(a, b) = x^a (1 - x)^b / (a B(a, b)) h`.
fn continued_fraction(a: f64, b: f64, x: f64, spent: &mut Spent) -> f64 {
    let sum_ab = a + b;
    let a_plus = a + 1.0;
    let a_minus = a - 1.0;
    let mut c = 1.0;
    let mut d = 1.0 - sum_ab * x / a_plus;
    if d.abs() < FRACTION_TINY {
        d = FRACTION_TINY;
    }
    d = 1.0 / d;
    let mut h = d;
    let mut m = 1.0;
    for term in 0..MAX_FRACTION_TERMS {
        counters::fraction_term(term);
        spent.terms = spent.terms.saturating_add(1);
        let m2 = 2.0 * m;
        let even = m * (b - m) * x / ((a_minus + m2) * (a + m2));
        d = 1.0 + even * d;
        if d.abs() < FRACTION_TINY {
            d = FRACTION_TINY;
        }
        c = 1.0 + even / c;
        if c.abs() < FRACTION_TINY {
            c = FRACTION_TINY;
        }
        d = 1.0 / d;
        h *= d * c;
        let odd = -(a + m) * (sum_ab + m) * x / ((a + m2) * (a_plus + m2));
        d = 1.0 + odd * d;
        if d.abs() < FRACTION_TINY {
            d = FRACTION_TINY;
        }
        c = 1.0 + odd / c;
        if c.abs() < FRACTION_TINY {
            c = FRACTION_TINY;
        }
        d = 1.0 / d;
        let factor = d * c;
        h *= factor;
        if (factor - 1.0).abs() < FRACTION_TOLERANCE {
            break;
        }
        m += 1.0;
    }
    h
}

/// Which probability the iteration solves for.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Target {
    /// `P(|T| > t) = alpha`.
    Tail,
    /// `P(|T| <= t) = 1 - alpha`.
    Central,
}

/// The constants of one `nu` for the iteration.
#[derive(Clone, Copy, Debug)]
struct Model {
    nu: f64,
    a: f64,
    sqrt_nu: f64,
    ln_a: f64,
    /// `-ln B(a, 1/2)`.
    c0: f64,
    /// The `w` above which the tail is the side of the continued fraction.
    switch: f64,
}

/// The logs of the two probabilities at one `t`, and `K = ln(t f(t))`.
#[derive(Clone, Copy, Debug)]
struct Point {
    ln_tail: f64,
    ln_central: f64,
    k: f64,
}

impl Model {
    fn new(nu: f64) -> Model {
        let a = nu * 0.5;
        Model {
            nu,
            a,
            sqrt_nu: nu.sqrt(),
            ln_a: log(a),
            c0: ln_gamma_ratio(a) - HALF_LN_PI,
            switch: 3.0 / (nu + 2.0),
        }
    }

    fn point(&self, t: f64, spent: &mut Spent) -> Point {
        let q = t / self.sqrt_nu;
        let ln_w = 2.0 * log(q);
        let (w, ln_1p_w) = if q > HUGE_RATIO {
            (f64::INFINITY, ln_w)
        } else {
            let w = q * q;
            (w, log1p(w))
        };
        let k = 0.5 * ln_w - (self.a + 0.5) * ln_1p_w + self.c0;
        if w > self.switch {
            let x = 1.0 / (1.0 + w);
            let h = continued_fraction(self.a, 0.5, x, spent);
            let ln_tail = k - self.ln_a + log(h);
            Point {
                ln_tail,
                ln_central: log1p(-exp(ln_tail)),
                k,
            }
        } else {
            let y = w / (1.0 + w);
            let h = continued_fraction(0.5, self.a, y, spent);
            let ln_central = k + LN_2 + log(h);
            Point {
                ln_tail: log1p(-exp(ln_central)),
                ln_central,
                k,
            }
        }
    }

    /// The residual `r` in logs, positive when `t` is too small, and the slope
    /// `-dr/d(ln t) > 0`.
    fn residual(&self, t: f64, target: Target, ln_target: f64, spent: &mut Spent) -> (f64, f64) {
        let point = self.point(t, spent);
        let (r, ln_p) = match target {
            Target::Tail => (point.ln_tail - ln_target, point.ln_tail),
            Target::Central => (ln_target - point.ln_central, point.ln_central),
        };
        (r, exp(LN_2 + point.k - ln_p))
    }

    /// The far-tail start `t` with `alpha = 2 nu^(nu/2) t^-nu / (nu B)`.
    fn far_tail_start(&self, alpha: f64) -> f64 {
        let ln_t = (LN_2 + (self.a - 1.0) * log(self.nu) + self.c0 - log(alpha)) / self.nu;
        exp(ln_t)
    }

    /// The small-`t` start `t = c sqrt(nu) B / 2` for the central probability `c`.
    fn small_start(&self, central: f64) -> f64 {
        0.5 * central * self.sqrt_nu * exp(-self.c0)
    }
}

/// `P(|T| > t)` for `t > 0`, from the same logs the iteration solves on: the
/// tests' reference distribution function of Student's t (the samplers of
/// `distribution` share none of this code).
#[cfg(test)]
pub(crate) fn two_tailed_probability(t: f64, nu: f64) -> f64 {
    let mut spent = Spent::default();
    exp(Model::new(nu).point(t, &mut spent).ln_tail)
}

/// The geometric middle of a bracket, or a step outward where one end is open.
fn fallback(lo: f64, hi: f64, t: f64) -> f64 {
    if lo > 0.0 && hi.is_finite() {
        lo.sqrt() * hi.sqrt()
    } else if hi.is_finite() {
        hi * 0.125
    } else if lo > 0.0 {
        lo * 8.0
    } else {
        t
    }
}

/// The Newton region: `nu` not 1 or 2, and too small for the series.
fn newton(alpha: f64, nu: f64, z: f64, spent: &mut Spent) -> f64 {
    let model = Model::new(nu);
    let (target, ln_target) = if alpha <= 0.5 {
        (Target::Tail, log(alpha))
    } else {
        (Target::Central, log(1.0 - alpha))
    };
    let guess = if nu >= START_MIN_NU && nu >= START_RATIO * z * z {
        cornish_fisher(z, nu)
    } else {
        match target {
            Target::Tail => model.far_tail_start(alpha),
            Target::Central => model.small_start(1.0 - alpha),
        }
    };
    let mut t = if guess.is_finite() && guess > 0.0 {
        guess
    } else {
        1.0
    };
    let mut lo = 0.0_f64;
    let mut hi = f64::INFINITY;
    for _ in 0..MAX_ITERATIONS {
        counters::iteration();
        spent.iterations = spent.iterations.saturating_add(1);
        let (residual, slope) = model.residual(t, target, ln_target, spent);
        if residual == 0.0 {
            return t;
        }
        if residual > 0.0 {
            lo = t;
        } else if residual < 0.0 {
            hi = t;
        }
        if lo > 0.0 && hi.is_finite() && hi <= lo * (1.0 + BRACKET_CLOSED) {
            return t;
        }
        let usable = residual.is_finite() && slope.is_finite() && slope > 0.0;
        let step = if usable {
            min(max(residual / slope, -MAX_STEP), MAX_STEP)
        } else {
            f64::NAN
        };
        let candidate = t * exp(step);
        let within = candidate.is_finite() && candidate >= lo && candidate <= hi;
        if usable && within && step.abs() < FINAL_STEP {
            return candidate;
        }
        let strictly = candidate.is_finite() && candidate > lo && candidate < hi;
        t = if usable && strictly {
            candidate
        } else {
            fallback(lo, hi, t)
        };
    }
    t
}

/// What the tests measure of a call: the most terms the continued fraction
/// took and the number of steps of the iteration. Nothing in a build without
/// tests.
#[cfg(test)]
mod counters {
    use std::cell::Cell;

    thread_local! {
        static TERMS: Cell<u32> = const { Cell::new(0) };
        static ITERATIONS: Cell<u32> = const { Cell::new(0) };
    }

    pub(super) fn fraction_term(index: u32) {
        TERMS.with(|cell| cell.set(cell.get().max(index.saturating_add(1))));
    }

    pub(super) fn iteration() {
        ITERATIONS.with(|cell| cell.set(cell.get().saturating_add(1)));
    }

    pub(super) fn reset() {
        TERMS.with(|cell| cell.set(0));
        ITERATIONS.with(|cell| cell.set(0));
    }

    pub(super) fn read() -> (u32, u32) {
        (TERMS.with(Cell::get), ITERATIONS.with(Cell::get))
    }
}

#[cfg(not(test))]
mod counters {
    pub(super) fn fraction_term(_index: u32) {}

    pub(super) fn iteration() {}
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::calc::{exact_of_f64, nearest_f64};
    use crate::real::{self, Work};
    use crate::stats;

    const GRID_ALPHAS: [f64; 15] = [
        5e-324,
        1e-300,
        1e-100,
        1e-30,
        1e-15,
        1e-8,
        1e-3,
        0.01,
        0.05,
        0.1,
        0.3,
        0.5,
        0.9,
        0.99,
        1.0 - 1e-10,
    ];
    const GRID_NUS: [f64; 17] = [
        1.0, 2.0, 3.0, 4.0, 5.0, 7.0, 10.0, 30.0, 100.0, 1000.0, 1e4, 1e5, 1e6, 1e8, 1e12, 1e20,
        1e300,
    ];

    /// `(alpha, nu, t)` with `t` from the exact layer (`stats::student_t_inverse_2t`,
    /// RN34 at the exact value of the double `alpha`), written to 34 digits.
    const PINNED: [(f64, f64, &str); 18] = [
        (1e-300, 1.0, "6.366197723675813271224217136211411e299"),
        (0.05, 1.0, "12.70620473617470393777667755634995"),
        (0.9999999999, 1.0, "1.570796456763167462262390218949455e-10"),
        (1e-30, 2.0, "999999999999999.9583317896962062599"),
        (0.3, 2.0, "1.38620656016734407592378238033232"),
        (5e-324, 3.0, "7.642381199658388697433214280053124e107"),
        (1e-15, 3.0, "130163.8089114957709678167965561529"),
        (0.05, 5.0, "2.570581835636315468952014967026814"),
        (5e-324, 7.0, "3.408553207932035972550142162218823e46"),
        (0.5, 10.0, "0.6998120613124316273440687660527011"),
        (0.9, 10.0, "0.1288901892932737591073243724132642"),
        (1e-3, 30.0, "3.645958635042021808379252225707908"),
        (1e-100, 100.0, "96.9917902890390460368808126578648"),
        (5e-324, 1000.0, "58.31604474929552886581901182558644"),
        (0.05, 1000.0, "1.962339080826408461179084567056373"),
        (5e-324, 1e4, "39.95647919179695062653594768910832"),
        (1e-15, 1e6, "8.026990184630838748776961445342263"),
        (5e-324, 1e300, "38.48540833556734221837156456849418"),
    ];

    fn exact_value(alpha: f64, nu: f64) -> (f64, String) {
        let mut work = Work::new(u64::MAX);
        let alpha_exact = exact_of_f64(alpha, &mut work).unwrap();
        let nu_exact = exact_of_f64(nu, &mut work).unwrap();
        let evaluation = stats::student_t_inverse_2t(&alpha_exact, &nu_exact, &mut work).unwrap();
        let text = real::to_text(&evaluation.value, &mut Work::new(u64::MAX)).unwrap();
        (nearest_f64(&evaluation.value), text)
    }

    fn relative_error(got: f64, reference: f64) -> f64 {
        if got == reference {
            0.0
        } else {
            (got - reference).abs() / reference.abs()
        }
    }

    #[test]
    fn grid_against_the_exact_layer() {
        let mut worst = [
            (Method::Cauchy, 0.0_f64),
            (Method::TwoDegrees, 0.0),
            (Method::CornishFisher, 0.0),
            (Method::Newton, 0.0),
        ];
        let (mut most_terms, mut most_iterations) = (0, 0);
        for &nu in &GRID_NUS {
            for &alpha in &GRID_ALPHAS {
                counters::reset();
                let got = two_tailed_inverse(alpha, nu).unwrap();
                let (terms, iterations) = counters::read();
                most_terms = most_terms.max(terms);
                most_iterations = most_iterations.max(iterations);
                let method = select(alpha, nu).0;
                let (reference, text) = exact_value(alpha, nu);
                let error = relative_error(got, reference);
                println!(
                    "alpha={alpha:e} nu={nu:e} {method:?} got={got:e} exact={text} err={error:.2e} terms={terms} iterations={iterations}"
                );
                for entry in &mut worst {
                    if entry.0 == method && error > entry.1 {
                        entry.1 = error;
                    }
                }
            }
        }
        println!("worst relative error per region: {worst:?}");
        println!("most terms {most_terms}, most iterations {most_iterations}");
        for (method, error) in worst {
            assert!(error <= 1e-13, "{method:?}: {error:e}");
        }
    }

    /// A dense sweep against the exact layer: 120 tails from the smallest
    /// subnormal to `1 - 1e-12` (geometric below one half, `1 - d` above)
    /// times 104 degrees of freedom (1 to 64, then geometric to 1e300), 12 480
    /// points. Run with `--ignored dense_against_the_exact_layer --nocapture`;
    /// it prints the worst relative error of each method, the basis of the
    /// accuracy the module documentation and PROTOCOL 5 state.
    #[test]
    #[ignore = "12 480 exact quantiles: a minute in release"]
    fn dense_against_the_exact_layer() {
        let mut alphas = Vec::new();
        for k in 0..100_u32 {
            // 2^(-1074 + k * 1073 / 99): from the smallest subnormal to 1/2.
            let exponent = -1074.0 + f64::from(k) * 1073.0 / 99.0;
            let alpha = exp(exponent * std::f64::consts::LN_2);
            if alpha > 0.0 && alpha < 1.0 {
                alphas.push(alpha);
            }
        }
        for k in 1..=20_u32 {
            alphas.push(1.0 - exp(-f64::from(k) * 1.4));
        }
        let mut nus: Vec<f64> = (1..=64_u32).map(f64::from).collect();
        for k in 1..=40_u32 {
            let nu = exp(min(
                log(64.0) + f64::from(k) * (690.0 - log(64.0)) / 40.0,
                690.0,
            ))
            .floor();
            if nu.is_finite() {
                nus.push(nu);
            }
        }
        let mut worst = [
            (Method::Cauchy, 0.0_f64, 0.0_f64, 0.0_f64),
            (Method::TwoDegrees, 0.0, 0.0, 0.0),
            (Method::CornishFisher, 0.0, 0.0, 0.0),
            (Method::Newton, 0.0, 0.0, 0.0),
        ];
        let mut points = 0_u32;
        for &nu in &nus {
            for &alpha in &alphas {
                let got = two_tailed_inverse(alpha, nu).unwrap();
                let (reference, _) = exact_value(alpha, nu);
                if !(reference.is_finite() && got.is_finite()) {
                    assert_eq!(got, reference, "alpha={alpha:e} nu={nu:e}");
                    continue;
                }
                points += 1;
                let error = relative_error(got, reference);
                let method = select(alpha, nu).0;
                for entry in &mut worst {
                    if entry.0 == method && error > entry.1 {
                        *entry = (method, error, alpha, nu);
                    }
                }
            }
        }
        println!("{points} points; worst relative error per method (error, alpha, nu): {worst:?}");
        for (method, error, alpha, nu) in worst {
            assert!(
                error <= 1e-13,
                "{method:?}: {error:e} at alpha={alpha:e} nu={nu:e}"
            );
        }
    }

    #[test]
    fn pinned_values_from_the_exact_layer() {
        for (alpha, nu, text) in PINNED {
            let reference: f64 = text.parse().unwrap();
            let got = two_tailed_inverse(alpha, nu).unwrap();
            let error = relative_error(got, reference);
            assert!(
                error <= 1e-13,
                "alpha={alpha:e} nu={nu:e}: {got:e} against {text}: {error:e}"
            );
        }
    }

    #[test]
    fn the_regions_are_the_ones_documented() {
        assert_eq!(select(0.05, 1.0).0, Method::Cauchy);
        assert_eq!(select(0.05, 2.0).0, Method::TwoDegrees);
        assert_eq!(select(0.05, 3.0).0, Method::Newton);
        assert_eq!(select(0.05, 999.0).0, Method::Newton);
        assert_eq!(select(0.05, 1000.0).0, Method::CornishFisher);
        assert_eq!(select(1e-300, 1e5).0, Method::Newton);
        assert_eq!(select(1e-300, 1e6).0, Method::CornishFisher);
        assert_eq!(select(5e-324, f64::MAX).0, Method::CornishFisher);
    }

    #[test]
    fn outside_the_domain_is_none() {
        for alpha in [
            0.0,
            -0.0,
            -1e-300,
            -0.5,
            1.0,
            1.5,
            f64::NAN,
            f64::INFINITY,
            f64::NEG_INFINITY,
        ] {
            assert_eq!(two_tailed_inverse(alpha, 5.0), None, "alpha {alpha}");
        }
        for nu in [
            0.0,
            -1.0,
            0.5,
            0.999_999_999_999,
            f64::NAN,
            f64::INFINITY,
            f64::NEG_INFINITY,
        ] {
            assert_eq!(two_tailed_inverse(0.05, nu), None, "nu {nu}");
        }
        assert!(two_tailed_inverse(f64::MIN_POSITIVE, 1.0).is_some());
        assert!(two_tailed_inverse(1.0 - f64::EPSILON / 2.0, 1.0).is_some());
        assert!(two_tailed_inverse(0.05, f64::MAX).is_some());
    }

    /// `alpha` from the smallest subnormal up to one half, geometrically, then
    /// `1 - d` for `d` from one half down to `1e-12`.
    fn sweep() -> Vec<f64> {
        let mut alphas = Vec::new();
        let mut alpha = 5e-324_f64;
        while alpha < 0.5 {
            alphas.push(alpha);
            // Among the smallest subnormals a factor of 1.25 rounds back to
            // the same number (1.25 units in the last place is 1 unit), and
            // the loop would never end: double there instead.
            let next = alpha * 1.25;
            alpha = if next > alpha { next } else { alpha * 2.0 };
        }
        let mut d = 0.5_f64;
        while d > 1e-12 {
            alphas.push(1.0 - d);
            d *= 0.9;
        }
        alphas
    }

    #[test]
    fn decreasing_in_alpha_finite_and_positive_with_bounded_loops() {
        let alphas = sweep();
        let (mut most_terms, mut most_iterations) = (0, 0);
        for nu in [
            1.0,
            2.0,
            3.0,
            5.0,
            10.0,
            30.0,
            100.0,
            999.0,
            1000.0,
            1e5,
            1e12,
            f64::MAX,
        ] {
            let mut previous = f64::INFINITY;
            for &alpha in &alphas {
                counters::reset();
                let t = two_tailed_inverse(alpha, nu).unwrap();
                let (terms, iterations) = counters::read();
                most_terms = most_terms.max(terms);
                most_iterations = most_iterations.max(iterations);
                let overflows = nu == 1.0 && alpha < 3.5e-309;
                if overflows {
                    assert_eq!(t, f64::INFINITY, "alpha={alpha:e}");
                } else {
                    assert!(t.is_finite() && t > 0.0, "alpha={alpha:e} nu={nu:e}: {t:e}");
                }
                assert!(
                    t <= previous,
                    "alpha={alpha:e} nu={nu:e}: {t:e} after {previous:e}"
                );
                previous = t;
            }
        }
        assert!(most_terms <= 100, "{most_terms}");
        assert!(most_iterations <= 12, "{most_iterations}");
    }

    #[test]
    fn decreasing_in_nu_through_fractional_values() {
        for alpha in [1e-200, 1e-8, 0.05, 0.5, 0.95] {
            let mut previous = f64::INFINITY;
            for nu in [1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 10.5, 999.5, 1000.0, 1e7] {
                let t = two_tailed_inverse(alpha, nu).unwrap();
                if alpha < 0.5 {
                    assert!(
                        t < previous,
                        "alpha={alpha:e} nu={nu}: {t:e} after {previous:e}"
                    );
                }
                previous = t;
            }
        }
    }

    #[test]
    fn the_cauchy_quantile_overflows_to_infinity_and_not_before() {
        assert_eq!(two_tailed_inverse(5e-324, 1.0), Some(f64::INFINITY));
        assert_eq!(two_tailed_inverse(3.4e-309, 1.0), Some(f64::INFINITY));
        let t = two_tailed_inverse(3.6e-309, 1.0).unwrap();
        assert!(t.is_finite() && t > 1.7e308, "{t:e}");
    }

    #[test]
    fn the_log_gamma_difference() {
        let sqrt_pi_ln_half = HALF_LN_PI;
        let cases = [
            (0.5, -sqrt_pi_ln_half),
            (1.0, sqrt_pi_ln_half - LN_2),
            (1.5, LN_2 - sqrt_pi_ln_half),
        ];
        for (a, expected) in cases {
            let got = ln_gamma_ratio(a);
            assert!(
                (got - expected).abs() <= 4e-16,
                "a={a}: {got} against {expected}"
            );
        }
        for a in [12.0, 12.5, 20.0, 100.0, 1e4] {
            let step = ln_gamma_ratio(a) - ln_gamma_ratio(a + 1.0);
            let expected = -log1p(0.5 / a);
            assert!(
                (step - expected).abs() <= 2e-16,
                "a={a}: {step:e} against {expected:e}"
            );
        }
        for a in [0.5, 3.0, 7.5, 11.5] {
            let step = ln_gamma_ratio(a) - ln_gamma_ratio(a + 1.0);
            let expected = -log1p(0.5 / a);
            assert!(
                (step - expected).abs() <= 2e-15,
                "a={a}: {step:e} against {expected:e}"
            );
        }
    }

    #[test]
    fn the_normal_quantile_in_logs() {
        let cases = [
            (0.05, 1.959_963_984_540_054_2),
            (1e-8, 5.730_728_868_236_29),
            (1e-300, 37.065_787_880_772_13),
            (5e-324, 38.485_408_335_567_34),
        ];
        for (alpha, expected) in cases {
            let got = normal_two_tailed(alpha);
            assert!(
                (got - expected).abs() <= 2e-15 * expected,
                "alpha={alpha:e}: {got} against {expected}"
            );
        }
    }
}
