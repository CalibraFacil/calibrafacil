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
//!
//! ## Bounds
//!
//! The argument comes with a bound on its error (the value of the node in the
//! run at the estimates, `bounded.rs`), and each coefficient leaves with a
//! bound on its distance from the exact coefficient at the exact argument.
//! The function value `g0` takes the rule of its function in `bounded.rs`
//! (the slope over the argument's interval and the call's certified error,
//! `certify.rs`);
//! the coefficients above it are written with the operations of [`Bounded`]
//! starting from the bounded argument (`1/a`, `t t`, `(1 - a)(1 + a)`, ...),
//! in the order of the plain expressions, so the argument's error and every
//! rounding are carried by the rules of a sum, a product, a quotient and a
//! square root. A constant that is not exact in binary64 (`log10 e`) enters
//! as rounded.

use std::f64::consts::LOG10_E;

use super::bounded::{self, Bounded};
use super::certify::Certify;
use super::error::{Fail, Reason};
use crate::binary64;

/// A table of four Taylor coefficients, each with its bound.
pub(super) type Table = [Bounded; 4];

fn finite(table: Table) -> Result<Table, Fail> {
    if table
        .iter()
        .all(|coefficient| coefficient.value.is_finite())
    {
        Ok(table)
    } else {
        Err(Reason::Overflow.into())
    }
}

const ONE: Bounded = Bounded::exact(1.0);

/// `exp`: every derivative is `exp a`.
pub(super) fn exp(a: Bounded, certify: &mut dyn Certify) -> Result<Table, Fail> {
    exp_scaled(bounded::exp(a, certify)?)
}

/// The table of `value * exp(h)`.
pub(super) fn exp_scaled(value: Bounded) -> Result<Table, Fail> {
    finite([value, value, value.times_exact(0.5), value.over_exact(6.0)])
}

/// `ln`: needs `a > 0`.
pub(super) fn log(a: Bounded, certify: &mut dyn Certify) -> Result<Table, Fail> {
    if a.value <= 0.0 {
        return Err(Reason::Undefined.into());
    }
    let g1 = ONE.over(a);
    let squared = g1.times(g1);
    finite([
        bounded::log(a, certify)?,
        g1,
        squared.times_exact(-0.5),
        squared.times(g1).over_exact(3.0),
    ])
}

/// `log10`: the `ln` coefficients times `log10(e)`, with `g0` from the
/// engine's `log10` itself.
pub(super) fn log10(a: Bounded, certify: &mut dyn Certify) -> Result<Table, Fail> {
    let [_, l1, l2, l3] = log(a, certify)?;
    let factor = Bounded::rounded(LOG10_E);
    finite([
        bounded::log10(a, certify)?,
        l1.times(factor),
        l2.times(factor),
        l3.times(factor),
    ])
}

/// `sqrt`: needs `a >= 0`; at zero the derivative is infinite.
pub(super) fn sqrt(a: Bounded) -> Result<Table, Fail> {
    if a.value < 0.0 {
        return Err(Reason::Undefined.into());
    }
    let r = a.sqrt();
    let g1 = Bounded::exact(0.5).over(r);
    let g2 = g1.negate().over(a.times_exact(4.0));
    let g3 = g2.negate().over(a.times_exact(2.0));
    finite([r, g1, g2, g3])
}

/// `sin`.
pub(super) fn sin(a: Bounded, certify: &mut dyn Certify) -> Result<Table, Fail> {
    let s = bounded::sin(a, certify)?;
    let c = bounded::cos(a, certify)?;
    finite([s, c, s.times_exact(-0.5), c.negate().over_exact(6.0)])
}

/// `cos`.
pub(super) fn cos(a: Bounded, certify: &mut dyn Certify) -> Result<Table, Fail> {
    let s = bounded::sin(a, certify)?;
    let c = bounded::cos(a, certify)?;
    finite([c, s.negate(), c.times_exact(-0.5), s.over_exact(6.0)])
}

/// `tan`.
pub(super) fn tan(a: Bounded, certify: &mut dyn Certify) -> Result<Table, Fail> {
    let t = bounded::tan(a, certify)?;
    let d = ONE.plus(t.times(t));
    let g3 = d
        .times(ONE.plus(t.times(t).times_exact(3.0)))
        .over_exact(3.0);
    finite([t, d, t.times(d), g3])
}

/// The coefficients of `asin` above `g0`: `(1/r, a/(2 r^3), (1 + 2 a^2)/(6 r^5))`.
fn inverse_sine_tail(a: Bounded) -> Result<(Bounded, Bounded, Bounded), Fail> {
    if a.value.abs() > 1.0 {
        return Err(Reason::Undefined.into());
    }
    let w = ONE.minus(a).times(ONE.plus(a));
    if w.value <= 0.0 {
        return Err(Reason::Overflow.into());
    }
    let g1 = ONE.over(w.sqrt());
    let g2 = a.times_exact(0.5).times(g1).over(w);
    let g3 = ONE
        .plus(a.times(a).times_exact(2.0))
        .times(g1)
        .over(w.times_exact(6.0).times(w));
    Ok((g1, g2, g3))
}

/// `asin`: needs `|a| <= 1`; the derivative is infinite at `+-1`.
pub(super) fn asin(a: Bounded, certify: &mut dyn Certify) -> Result<Table, Fail> {
    let (g1, g2, g3) = inverse_sine_tail(a)?;
    finite([bounded::asin(a, certify)?, g1, g2, g3])
}

/// `acos`.
pub(super) fn acos(a: Bounded, certify: &mut dyn Certify) -> Result<Table, Fail> {
    let (g1, g2, g3) = inverse_sine_tail(a)?;
    finite([
        bounded::acos(a, certify)?,
        g1.negate(),
        g2.negate(),
        g3.negate(),
    ])
}

/// `2^512`: from here on `a^2` overflows binary64.
const ATAN_FAR: f64 = 1.340_780_792_994_259_7e154;

/// `2^-1022`, the smallest normal number: for `|a| >= 2^512`, `|atan'| <
/// 1/a^2`, `|atan''| / 2 < 1/|a|^3` and `|atan'''| / 6 < 1/a^4` are all below
/// it.
const ATAN_FAR_BOUND: f64 = 2.225_073_858_507_201_4e-308;

/// `atan`. For `|a|` so large that `a^2` overflows, the derivatives are
/// below the smallest normal number and are written as zero, with that as
/// their bound (when the argument's whole interval is that far out; else
/// nothing is known of them).
pub(super) fn atan(a: Bounded, certify: &mut dyn Certify) -> Result<Table, Fail> {
    let squared = a.times(a);
    if !squared.value.is_finite() {
        let far = a.value.abs() - a.safe_bound() >= ATAN_FAR;
        let tail = Bounded {
            value: 0.0,
            bound: if far { ATAN_FAR_BOUND } else { f64::INFINITY },
        };
        return finite([bounded::atan(a, certify)?, tail, tail, tail]);
    }
    let d = ONE.plus(squared);
    let g1 = ONE.over(d);
    let g2 = a.times(g1).times(g1).negate();
    let g3 = squared
        .times_exact(3.0)
        .minus(ONE)
        .times(g1)
        .times(g1)
        .times(g1)
        .over_exact(3.0);
    finite([bounded::atan(a, certify)?, g1, g2, g3])
}

/// `a^k` raised to a power that is not a function of the inputs, for
/// `k = alpha - j` (see the module documentation).
fn power_term(a: Bounded, exponent: Bounded, certify: &mut dyn Certify) -> Result<Bounded, Fail> {
    if a.value == 0.0 {
        return if exponent.value > 0.0 {
            bounded::power(0.0, a, exponent, certify)
        } else if exponent.value == 0.0 {
            bounded::power(1.0, a, exponent, certify)
        } else {
            Err(Reason::Overflow.into())
        };
    }
    let value = binary64::pow(a.value, exponent.value);
    if value.is_nan() {
        Err(Reason::Undefined.into())
    } else if value.is_finite() {
        bounded::power(value, a, exponent, certify)
    } else {
        Err(Reason::Overflow.into())
    }
}

/// `x^alpha` at `a`, `alpha` constant.
pub(super) fn power(a: Bounded, alpha: Bounded, certify: &mut dyn Certify) -> Result<Table, Fail> {
    let less_one = alpha.minus(ONE);
    let binomials = [
        ONE,
        alpha,
        alpha.times(less_one).over_exact(2.0),
        alpha
            .times(less_one)
            .times(alpha.minus(Bounded::exact(2.0)))
            .over_exact(6.0),
    ];
    let mut table = [Bounded::default(); 4];
    for ((slot, binomial), order) in table.iter_mut().zip(binomials).zip(0_u8..) {
        if !binomial.value.is_finite() {
            return Err(Reason::Overflow.into());
        }
        let exponent = alpha.minus(Bounded::exact(f64::from(order)));
        *slot = if binomial.is_exact_zero() {
            Bounded::exact(0.0)
        } else if binomial.value == 0.0 {
            // A binomial computed as zero that may not be zero: the term is
            // zero in value, and its bound is the binomial's bound times the
            // size of the power where that exists.
            match power_term(a, exponent, certify) {
                Ok(term) => Bounded {
                    value: 0.0,
                    bound: binomial.times(term).bound,
                },
                Err(Fail::WorkSpent) => return Err(Fail::WorkSpent),
                Err(_) => Bounded::unknown(0.0),
            }
        } else {
            binomial.times(power_term(a, exponent, certify)?)
        };
    }
    finite(table)
}
