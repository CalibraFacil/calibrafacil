//! The Taylor coefficients of each elementary function at a point.
//!
//! `g(a + h) = g0 + g1 h + g2 h^2 + g3 h^3 + O(h^4)`: a table `[g0, g1, g2, g3]`
//! is all `Jet::compose` needs to take `g` of a polynomial. The tables depend
//! on the argument's constant term alone, not on the pass, so the program
//! computes each once per node and every pass reuses it: the transcendental
//! functions (`exp`, `sin`, `pow`, ...) are evaluated once per node of the
//! formula, never once per pass.
//!
//! Each table is derived from the differential equation the function
//! satisfies, which is where its "recurrence" comes from: if `y = g(x)`
//! satisfies `y' = F(x, y)`, the derivatives follow by differentiating `F`
//! along the solution, and the coefficients are `y^(k) / k!`.
//!
//! | function | equation | `g0, g1, g2, g3` |
//! | --- | --- | --- |
//! | `exp` | `y' = y` | `E, E, E/2, E/6` with `E = exp a` |
//! | `log` | `y' = 1/x` | `ln a, 1/a, -1/(2a^2), 1/(3a^3)` |
//! | `log10` | `log / ln 10` | the `log` coefficients times `1/ln 10` (not `g0`) |
//! | `sqrt` | `2 y y' = 1` | `r, 1/(2r), -1/(8 a r), 1/(16 a^2 r)`, `r = sqrt a` |
//! | `x^k` | `x y' = k y` | `binom(k, j) a^(k-j)`, `j = 0..3` |
//! | `sin` | `y' = z, z' = -y` | `s, c, -s/2, -c/6` |
//! | `cos` | `y' = -z, z' = y` | `c, -s, -c/2, s/6` |
//! | `tan` | `y' = 1 + y^2` | `t, D, t D, D (1 + 3 t^2) / 3`, `D = 1 + t^2` |
//! | `asin` | `y' = (1 - x^2)^(-1/2)` | `asin a, 1/r, a/(2 r^3), (1 + 2 a^2)/(6 r^5)`, `r^2 = 1 - a^2` |
//! | `acos` | `-asin` | `acos a`, then the `asin` coefficients negated |
//! | `atan` | `y' = 1/(1 + x^2)` | `atan a, 1/D, -a/D^2, (3 a^2 - 1)/(3 D^3)`, `D = 1 + a^2` |
//!
//! The third derivatives behind the entries: `tan''' = 2 (1 + t^2)(1 + 3 t^2)`
//! (differentiate `y'' = 2 y y'` once more: `2 y'^2 + 2 y y''`); `asin''' =
//! (1 + 2 x^2) (1 - x^2)^(-5/2)`; `atan''' = (6 x^2 - 2) / (1 + x^2)^3`.
//!
//! A real power `x^alpha` with `x > 0` and an exponent that does not depend on
//! the inputs uses the binomial coefficients `binom(alpha, j)` (the product
//! `alpha (alpha - 1) ... (alpha - j + 1) / j!`), which vanish for
//! `j > alpha` when `alpha` is a non-negative integer: `x^2` at zero is
//! `[0, 0, 1, 0]`, `x^0` is `[1, 0, 0, 0]`, with no `0 * infinity` anywhere.
//! A power with an exponent that depends on the inputs is `exp(v ln u)`, a
//! product and two compositions (see `program.rs`); its `exp` factor is
//! `exp_scaled`, the table of `E exp(h)` with `E = u^v` taken from the
//! correctly rounded power rather than from `exp(v ln u)`.
//!
//! A coefficient that is not a finite binary64 number is [`Reason::Overflow`]
//! (the derivative is infinite, as for `sqrt` at zero, or does not fit); an
//! argument outside the domain is [`Reason::Undefined`].

use std::f64::consts::LOG10_E;

use crate::numeric::elementary;

use super::error::Reason;

fn finite(table: [f64; 4]) -> Result<[f64; 4], Reason> {
    let [g0, g1, g2, g3] = table;
    if g0.is_finite() && g1.is_finite() && g2.is_finite() && g3.is_finite() {
        Ok(table)
    } else {
        Err(Reason::Overflow)
    }
}

/// `exp`: every derivative is `exp a`.
pub(super) fn exp(a: f64) -> Result<[f64; 4], Reason> {
    exp_scaled(elementary::exp(a))
}

/// The table of `value * exp(h)`.
pub(super) fn exp_scaled(value: f64) -> Result<[f64; 4], Reason> {
    finite([value, value, value * 0.5, value / 6.0])
}

/// `ln`: needs `a > 0`.
pub(super) fn log(a: f64) -> Result<[f64; 4], Reason> {
    if a <= 0.0 {
        return Err(Reason::Undefined);
    }
    let g1 = 1.0 / a;
    let squared = g1 * g1;
    finite([elementary::log(a), g1, -0.5 * squared, (squared * g1) / 3.0])
}

/// `log10`: the `ln` coefficients times `log10(e)`, with `g0` from the
/// engine's `log10` itself.
pub(super) fn log10(a: f64) -> Result<[f64; 4], Reason> {
    let [_, l1, l2, l3] = log(a)?;
    finite([
        elementary::log10(a),
        l1 * LOG10_E,
        l2 * LOG10_E,
        l3 * LOG10_E,
    ])
}

/// `sqrt`: needs `a >= 0`; at zero the derivative is infinite.
pub(super) fn sqrt(a: f64) -> Result<[f64; 4], Reason> {
    if a < 0.0 {
        return Err(Reason::Undefined);
    }
    let r = a.sqrt();
    let g1 = 0.5 / r;
    let g2 = -g1 / (4.0 * a);
    let g3 = -g2 / (2.0 * a);
    finite([r, g1, g2, g3])
}

/// `sin`.
pub(super) fn sin(a: f64) -> Result<[f64; 4], Reason> {
    let s = elementary::sin(a);
    let c = elementary::cos(a);
    finite([s, c, -0.5 * s, -c / 6.0])
}

/// `cos`.
pub(super) fn cos(a: f64) -> Result<[f64; 4], Reason> {
    let s = elementary::sin(a);
    let c = elementary::cos(a);
    finite([c, -s, -0.5 * c, s / 6.0])
}

/// `tan`.
pub(super) fn tan(a: f64) -> Result<[f64; 4], Reason> {
    let t = elementary::tan(a);
    let d = 1.0 + t * t;
    finite([t, d, t * d, (d * (1.0 + 3.0 * (t * t))) / 3.0])
}

/// The coefficients of `asin` above `g0`: `(1/r, a/(2 r^3), (1 + 2 a^2)/(6 r^5))`.
fn inverse_sine_tail(a: f64) -> Result<(f64, f64, f64), Reason> {
    if a.abs() > 1.0 {
        return Err(Reason::Undefined);
    }
    let w = (1.0 - a) * (1.0 + a);
    if w <= 0.0 {
        return Err(Reason::Overflow);
    }
    let g1 = 1.0 / w.sqrt();
    let g2 = (0.5 * a * g1) / w;
    let g3 = ((1.0 + 2.0 * (a * a)) * g1) / (6.0 * w * w);
    Ok((g1, g2, g3))
}

/// `asin`: needs `|a| <= 1`; the derivative is infinite at `+-1`.
pub(super) fn asin(a: f64) -> Result<[f64; 4], Reason> {
    let (g1, g2, g3) = inverse_sine_tail(a)?;
    finite([elementary::asin(a), g1, g2, g3])
}

/// `acos`.
pub(super) fn acos(a: f64) -> Result<[f64; 4], Reason> {
    let (g1, g2, g3) = inverse_sine_tail(a)?;
    finite([elementary::acos(a), -g1, -g2, -g3])
}

/// `atan`. For `|a|` so large that `a^2` overflows, the derivatives are
/// below the smallest binary64 number and are zero.
pub(super) fn atan(a: f64) -> Result<[f64; 4], Reason> {
    let squared = a * a;
    if !squared.is_finite() {
        return finite([elementary::atan(a), 0.0, 0.0, 0.0]);
    }
    let d = 1.0 + squared;
    let g1 = 1.0 / d;
    let g2 = -((a * g1) * g1);
    let g3 = (((3.0 * squared - 1.0) * g1) * g1 * g1) / 3.0;
    finite([elementary::atan(a), g1, g2, g3])
}

/// `a^k` raised to a power that is not a function of the inputs, for
/// `k = alpha - j` (see the module documentation).
fn power_term(a: f64, exponent: f64) -> Result<f64, Reason> {
    if a == 0.0 {
        return if exponent > 0.0 {
            Ok(0.0)
        } else if exponent == 0.0 {
            Ok(1.0)
        } else {
            Err(Reason::Overflow)
        };
    }
    let value = elementary::pow(a, exponent);
    if value.is_nan() {
        Err(Reason::Undefined)
    } else if value.is_finite() {
        Ok(value)
    } else {
        Err(Reason::Overflow)
    }
}

/// `x^alpha` at `a`, `alpha` constant.
pub(super) fn power(a: f64, alpha: f64) -> Result<[f64; 4], Reason> {
    let binomials = [
        1.0,
        alpha,
        alpha * (alpha - 1.0) / 2.0,
        alpha * (alpha - 1.0) * (alpha - 2.0) / 6.0,
    ];
    let mut table = [0.0; 4];
    for ((slot, binomial), order) in table.iter_mut().zip(binomials).zip(0_u8..) {
        if !binomial.is_finite() {
            return Err(Reason::Overflow);
        }
        *slot = if binomial == 0.0 {
            0.0
        } else {
            let term = power_term(a, alpha - f64::from(order))?;
            binomial * term
        };
    }
    finite(table)
}
