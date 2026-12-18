//! Binary64 numbers that carry a bound on their own error: the running error
//! analysis of the assessment (SPEC section 6).
//!
//! A [`Bounded`] is a computed double `v` and a non-negative double `e` such
//! that the number it stands for, `x` (what exact arithmetic would give at the
//! exact inputs, the exact literals of the formula and the exact functions),
//! satisfies `|x - v| <= e`. Every operation computes `v` exactly as the plain
//! binary64 code always did (same operations, same order: the bits of every
//! value are unchanged by the analysis) and `e` beside it by a rule derived
//! below. A bound of infinity means "nothing is known".
//!
//! ## The model of a rounding
//!
//! Round to nearest even, with gradual underflow: for any real `z` whose
//! rounding `fl(z)` is finite, `|z - fl(z)| <= u |fl(z)| + eta/2`, with
//! `u = 2^-53` and `eta = 2^-1074` (in the normal range the error is at most
//! half an ulp of the binade of `z`, which is at most `u |fl(z)|`; in the
//! subnormal range it is at most half of `eta`). [`rounding`] is that bound,
//! with `eta/2` raised to [`TINY`] (`8 eta`) to also cover the underflow of
//! the few products of non-negative numbers that compute each bound.
//!
//! ## The rules (`a = va ± ea`, `b = vb ± eb`, `r` the computed result)
//!
//! * `a ± b`: `|(a ± b) - (va ± vb)| <= ea + eb`, and the rounding of
//!   `va ± vb` adds its own error, which [`addition_error`] finds exactly
//!   (Knuth's TwoSum, exact for any finite sum in round to nearest, the
//!   subnormal range included): an exact sum adds nothing.
//! * `a b`: `a b - va vb = (a - va) vb + va (b - vb) + (a - va)(b - vb)`, so
//!   `|a b - va vb| <= |va| eb + |vb| ea + ea eb`; plus `rounding(r)`, or
//!   nothing when a factor is zero (the product is then exact).
//! * `a / b`: `a/b - va/vb = ((a - va) vb - va (b - vb)) / (b vb)` and
//!   `|b| >= |vb| - eb`, so, when `|vb| > eb`,
//!   `|a/b - va/vb| <= (ea + |va/vb| eb) / (|vb| - eb)`, with
//!   `|va/vb| <= |r| + rounding(r)`; plus `rounding(r)`. When `eb >= |vb|`
//!   the divisor may be zero and the bound is infinite.
//! * a sum of products `sum_i a_i b_i` evaluated left to right (the
//!   coefficients of a product of jets, of a composition): each term moves by
//!   at most `|va_i| eb_i + ea_i (|vb_i| + eb_i)` (the product rule above), and
//!   the recursive evaluation of `n` products and `n - 1` sums of the computed
//!   operands is within `gamma_n sum_i |va_i vb_i|` of their exact sum, with
//!   `gamma_n = n u / (1 - n u)` (Higham, *Accuracy and Stability of Numerical
//!   Algorithms*, 3.1), plus `eta/2` for each product that may underflow (one
//!   with no factor exactly zero). [`dot`] does it in one pass, with no
//!   rounding term per operation.
//! * `sqrt(a)` (IEEE, correctly rounded): for `a, va >= 0`,
//!   `|sqrt a - sqrt va| = |a - va| / (sqrt a + sqrt va) <= ea / sqrt va`, and
//!   also `<= sqrt |a - va| <= sqrt ea` (the square root is ½-Hölder); the
//!   smaller of the two, plus `rounding(r)`.
//! * a function `g` of the engine's own (`elementary`): by the mean value
//!   theorem `|g(a) - g(va)| <= ea sup |g'|` over `[va - ea, va + ea]`, with
//!   the supremum bounded for each function in its own rule; and the computed
//!   `g(va)` is within [`FUNCTION_ULPS`] units in its last place of the exact
//!   `g(va)`. The engine's functions are held by their tests to one unit in
//!   the last place of the correctly rounded result (`exp`, `log`, `sin`,
//!   `cos`, `tan`, `asin`, `acos`, `atan`, `pow`) or two (`log10`), so to 1.5
//!   and 2.5 units of the exact value (`numeric/elementary/tests.rs`,
//!   `accuracy.rs`, against mpmath); four is that with a margin, as tests on
//!   finite samples are not proofs. Four units in the last place of `r` are at
//!   most `2^-50 |r|` in the normal range and `4 eta` below it.
//!
//! ## The bounds are computed in binary64 too
//!
//! A bound is itself a double computed by rounding to nearest. Every rule
//! combines non-negative numbers by sums, products, quotients and square
//! roots, each of which rounds with a relative error of at most `u`; a bound
//! reached through `k` such operations (along the longest chain of the
//! dependencies that formed it) is then at least `(1 - u)^k` times the bound
//! exact arithmetic would give. The longest chain in an assessment is below
//! `MAX_NODES` (100 000) nodes times about 200 operations per node (the
//! quotient of two jets, a composition) plus the sums of at most 32 640 pairs,
//! so `k < 2.1 * 10^7` and `(1 - u)^-k < 1 + 2.4 * 10^-9`. Every bound that
//! leaves the analysis is multiplied by [`SAFETY`], `1 + 2^-20`, which is more
//! than that by a factor of 400. A bound that enters a subtraction (the
//! `|vb| - eb` of a quotient, the `va - ea` of a domain) enters multiplied by
//! [`SAFETY`] too, so the difference is never larger than the exact one, and
//! the quotient it divides never smaller. The underflow of a bound's products
//! is covered by [`TINY`] in every [`rounding`].

use std::f64::consts::LOG10_E;

use crate::js;
use crate::numeric::elementary;

/// The unit roundoff of binary64, `2^-53`.
pub(super) const UNIT: f64 = 1.110_223_024_625_156_5e-16;

/// The absolute allowance of a rounding below the normal range: eight times
/// the smallest subnormal number, `2^-1071` (half of one for the value, the
/// rest for the products that form the bound).
pub(super) const TINY: f64 = f64::from_bits(8);

/// Four units in the last place, relative: `2^-50`. The accuracy assumed of
/// the engine's elementary functions (see the module documentation).
pub(super) const FUNCTION_ULPS: f64 = 8.881_784_197_001_252e-16;

/// The factor every bound leaves the analysis with: `1 + 2^-20` (see the
/// module documentation).
pub(super) const SAFETY: f64 = 1.000_000_953_674_316_4;

/// The bound on the rounding of a result `r` (see the module documentation).
pub(super) fn rounding(result: f64) -> f64 {
    UNIT * result.abs() + TINY
}

/// `gamma_n = n u / (1 - n u)` for `n = 1..=6` (the longest sum of products
/// of a jet coefficient), each rounded up: `n u (1 + 2^-40)`, which exceeds
/// `n u / (1 - n u) = n u (1 + n u + ...)` since `n u < 2^-50`.
const GAMMA: [f64; 7] = [
    0.0,
    UNIT * (1.0 + 9.094_947_017_729_282e-13),
    2.0 * UNIT * (1.0 + 9.094_947_017_729_282e-13),
    3.0 * UNIT * (1.0 + 9.094_947_017_729_282e-13),
    4.0 * UNIT * (1.0 + 9.094_947_017_729_282e-13),
    5.0 * UNIT * (1.0 + 9.094_947_017_729_282e-13),
    6.0 * UNIT * (1.0 + 9.094_947_017_729_282e-13),
];

/// `a_0 b_0 + a_1 b_1 + ...`, evaluated left to right exactly as the plain
/// expression is (the value's bits are that expression's), with the bound of
/// a sum of products (see the module documentation). At most six terms. A
/// bound that cannot be formed (an infinite bound times an exact zero) is
/// infinite.
#[must_use]
pub(super) fn dot<const N: usize>(terms: [(Bounded, Bounded); N]) -> Bounded {
    let mut value = 0.0;
    let mut moved = 0.0;
    let mut size = 0.0;
    let mut underflow = 0.0;
    for (index, (a, b)) in terms.iter().enumerate() {
        let term = a.value * b.value;
        value = if index == 0 { term } else { value + term };
        let (size_a, size_b) = (a.value.abs(), b.value.abs());
        moved += size_a * b.bound + a.bound * (size_b + b.bound);
        size += size_a * size_b;
        if a.value != 0.0 && b.value != 0.0 {
            underflow += TINY;
        }
    }
    let gamma = GAMMA.get(N).copied().unwrap_or(f64::INFINITY);
    let bound = moved + gamma * size + underflow;
    Bounded {
        value,
        bound: if bound.is_nan() { f64::INFINITY } else { bound },
    }
}

/// The exact rounding error `|(a + b) - s|` of the sum `s = fl(a + b)` by
/// TwoSum (6 operations, no branch); infinite when `s` is not finite.
pub(super) fn addition_error(a: f64, b: f64, sum: f64) -> f64 {
    if !sum.is_finite() {
        return f64::INFINITY;
    }
    let virtual_b = sum - a;
    let virtual_a = sum - virtual_b;
    ((a - virtual_a) + (b - virtual_b)).abs()
}

/// The bound on the error of the engine's elementary function at its own
/// argument: four units in the last place of the result.
fn function_error(result: f64) -> f64 {
    FUNCTION_ULPS * result.abs() + TINY
}

/// Whether `value` is a power of two (of either sign) in the normal range:
/// multiplying by it, or dividing by it, is exact unless the result leaves
/// the normal range.
fn is_power_of_two(value: f64) -> bool {
    let bits = value.to_bits();
    let field = (bits >> 52) & 0x7ff;
    field != 0 && field != 0x7ff && bits & 0x000f_ffff_ffff_ffff == 0
}

/// The product of two non-negative bounds, with `0 * infinity = 0`: a factor
/// known to be exactly zero contributes nothing whatever the other is.
fn product(a: f64, b: f64) -> f64 {
    if a == 0.0 || b == 0.0 { 0.0 } else { a * b }
}

/// A computed double and a bound on its error.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Bounded {
    pub value: f64,
    pub bound: f64,
}

impl Bounded {
    /// A number known exactly.
    #[must_use]
    pub const fn exact(value: f64) -> Bounded {
        Bounded { value, bound: 0.0 }
    }

    /// The double nearest to a number (a decimal input, a literal, a constant
    /// like `log10 e`): within [`rounding`] of it.
    #[must_use]
    pub fn rounded(value: f64) -> Bounded {
        Bounded {
            value,
            bound: rounding(value),
        }
    }

    /// Nothing is known of this number but its computed value.
    #[must_use]
    pub const fn unknown(value: f64) -> Bounded {
        Bounded {
            value,
            bound: f64::INFINITY,
        }
    }

    /// The bound, multiplied by [`SAFETY`]: what a subtraction or a decision
    /// may use as an upper bound.
    pub(super) fn safe_bound(self) -> f64 {
        self.bound * SAFETY
    }

    #[must_use]
    pub fn negate(self) -> Bounded {
        Bounded {
            value: -self.value,
            bound: self.bound,
        }
    }

    #[must_use]
    pub fn plus(self, other: Bounded) -> Bounded {
        let value = self.value + other.value;
        Bounded {
            value,
            bound: self.bound + other.bound + addition_error(self.value, other.value, value),
        }
    }

    #[must_use]
    pub fn minus(self, other: Bounded) -> Bounded {
        let value = self.value - other.value;
        Bounded {
            value,
            bound: self.bound + other.bound + addition_error(self.value, -other.value, value),
        }
    }

    #[must_use]
    pub fn times(self, other: Bounded) -> Bounded {
        let value = self.value * other.value;
        let own = if self.value == 0.0 || other.value == 0.0 {
            0.0
        } else {
            rounding(value)
        };
        Bounded {
            value,
            bound: product(self.value.abs(), other.bound)
                + product(other.value.abs(), self.bound)
                + product(self.bound, other.bound)
                + own,
        }
    }

    /// The product with a number known exactly (`2.0`, `-0.5`, `3.0`). A
    /// power of two scales without rounding when the result is a normal
    /// number.
    #[must_use]
    pub fn times_exact(self, factor: f64) -> Bounded {
        let result = self.times(Bounded::exact(factor));
        if is_power_of_two(factor) && result.value.abs() >= f64::MIN_POSITIVE {
            Bounded {
                value: result.value,
                bound: product(self.bound, factor.abs()),
            }
        } else {
            result
        }
    }

    /// The quotient (see the module documentation). A computed divisor of
    /// zero gives the IEEE quotient (an infinity or a NaN) that the callers
    /// test for; its bound is infinite.
    #[must_use]
    pub fn over(self, divisor: Bounded) -> Bounded {
        let value = self.value / divisor.value;
        let margin = divisor.value.abs() - divisor.safe_bound();
        let own = if self.value == 0.0 {
            0.0
        } else {
            rounding(value)
        };
        let bound = if margin > 0.0 {
            (self.bound + product(value.abs() + rounding(value), divisor.bound)) / margin + own
        } else {
            f64::INFINITY
        };
        Bounded { value, bound }
    }

    /// The quotient by a number known exactly (`2.0`, `3.0`, `6.0`). A
    /// power of two scales without rounding when the result is a normal
    /// number.
    #[must_use]
    pub fn over_exact(self, divisor: f64) -> Bounded {
        let result = self.over(Bounded::exact(divisor));
        if is_power_of_two(divisor) && result.value.abs() >= f64::MIN_POSITIVE {
            Bounded {
                value: result.value,
                bound: self.bound / divisor.abs(),
            }
        } else {
            result
        }
    }

    /// The IEEE square root of a value that is not negative.
    #[must_use]
    pub fn sqrt(self) -> Bounded {
        let value = self.value.sqrt();
        let error = self.safe_bound();
        let propagated = if error == 0.0 {
            0.0
        } else if value > 0.0 {
            js::math_min(error.sqrt(), error / value)
        } else {
            error.sqrt()
        };
        Bounded {
            value,
            bound: propagated + rounding(value),
        }
    }

    /// `max(self, 0)`, which moves no number by more than it moves `self`.
    #[must_use]
    pub fn at_least_zero(self) -> Bounded {
        Bounded {
            value: js::math_max(self.value, 0.0),
            bound: self.bound,
        }
    }

    /// Whether the value and the bound are both exactly zero: the number is
    /// exactly zero.
    #[must_use]
    pub fn is_exact_zero(self) -> bool {
        self.value == 0.0 && self.bound == 0.0
    }
}

/// The result of a function of the engine, `value = g(argument.value)`, with
/// `slope` a bound on `|g'|` over `[argument.value - e, argument.value + e]`
/// (`e` the safe bound of the argument): the propagated error `slope e` plus
/// the function's own error.
fn function(value: f64, argument: Bounded, slope: f64) -> Bounded {
    Bounded {
        value,
        bound: product(slope, argument.safe_bound()) + function_error(value),
    }
}

/// How much `exp` can grow over a distance `e`: `exp(e)`, bounded by
/// `1 + 2e` for `e <= 1` (the chord of a convex function from 0 to 1 lies
/// below `1 + 2e`, since `exp 1 < 3`).
fn exp_growth(distance: f64) -> f64 {
    if distance <= 1.0 {
        1.0 + 2.0 * distance
    } else {
        elementary::exp(distance) * (1.0 + FUNCTION_ULPS) * SAFETY
    }
}

/// `exp`: `sup exp' = exp(va + e) <= exp(va) exp(e)`, and `exp(va)` is within
/// four units of the computed value.
pub(super) fn exp(argument: Bounded) -> Bounded {
    let value = elementary::exp(argument.value);
    let slope = (value.abs() * (1.0 + FUNCTION_ULPS) + TINY) * exp_growth(argument.safe_bound());
    function(value, argument, slope)
}

/// `ln` (argument above zero): `sup |ln'| = 1 / (va - e)`.
pub(super) fn log(argument: Bounded) -> Bounded {
    let value = elementary::log(argument.value);
    let low = argument.value - argument.safe_bound();
    let slope = if low > 0.0 { 1.0 / low } else { f64::INFINITY };
    function(value, argument, slope)
}

/// `log10` (argument above zero): the slope of `ln` times `log10 e`.
pub(super) fn log10(argument: Bounded) -> Bounded {
    let value = elementary::log10(argument.value);
    let low = argument.value - argument.safe_bound();
    let slope = if low > 0.0 {
        LOG10_E * SAFETY / low
    } else {
        f64::INFINITY
    };
    function(value, argument, slope)
}

/// `sin`: `|sin'| = |cos|`, which is 1-Lipschitz and at most one, so its
/// supremum is at most `min(1, |cos va| + e)`.
pub(super) fn sin(argument: Bounded) -> Bounded {
    let value = elementary::sin(argument.value);
    let cosine = elementary::cos(argument.value).abs() * (1.0 + FUNCTION_ULPS) + TINY;
    let slope = js::math_min(1.0, cosine + argument.safe_bound());
    function(value, argument, slope)
}

/// `cos`: as `sin` with the roles exchanged.
pub(super) fn cos(argument: Bounded) -> Bounded {
    let value = elementary::cos(argument.value);
    let sine = elementary::sin(argument.value).abs() * (1.0 + FUNCTION_ULPS) + TINY;
    let slope = js::math_min(1.0, sine + argument.safe_bound());
    function(value, argument, slope)
}

/// `tan`: `tan a - tan va = sin(a - va) / (cos a cos va)`, with
/// `|sin(a - va)| <= e` and `|cos a| >= |cos va| - e`; the slope is then
/// `1 / (c (c - e))` with `c` a lower bound on `|cos va|`, infinite when the
/// interval may hold a pole.
pub(super) fn tan(argument: Bounded) -> Bounded {
    let value = elementary::tan(argument.value);
    let cosine = elementary::cos(argument.value).abs() * (1.0 - FUNCTION_ULPS) - TINY;
    let error = argument.safe_bound();
    let low = cosine - error;
    let slope = if cosine > 0.0 && low > 0.0 {
        1.0 / (cosine * low)
    } else {
        f64::INFINITY
    };
    function(value, argument, slope)
}

/// The supremum of `1 / sqrt(1 - x^2)` over `|x| <= |va| + e`, the slope of
/// `asin` and `acos`; infinite when the interval reaches `±1`.
fn inverse_sine_slope(argument: Bounded) -> f64 {
    let reach = argument.value.abs() + argument.safe_bound();
    if reach >= 1.0 {
        return f64::INFINITY;
    }
    let room = (1.0 - reach) * (1.0 + reach) * (1.0 - 4.0 * UNIT);
    if room > 0.0 {
        1.0 / room.sqrt()
    } else {
        f64::INFINITY
    }
}

/// `asin` (argument in `[-1, 1]`).
pub(super) fn asin(argument: Bounded) -> Bounded {
    function(
        elementary::asin(argument.value),
        argument,
        inverse_sine_slope(argument),
    )
}

/// `acos` (argument in `[-1, 1]`).
pub(super) fn acos(argument: Bounded) -> Bounded {
    function(
        elementary::acos(argument.value),
        argument,
        inverse_sine_slope(argument),
    )
}

/// `atan`: `|atan'| = 1 / (1 + x^2) <= 1 / (1 + m^2)`, `m` the least `|x|` of
/// the interval.
pub(super) fn atan(argument: Bounded) -> Bounded {
    let value = elementary::atan(argument.value);
    let least = js::math_max(argument.value.abs() - argument.safe_bound(), 0.0);
    let slope = js::math_min(1.0, 1.0 / (1.0 + least * least));
    function(value, argument, slope)
}

/// `base ^ exponent` by the engine's `pow`, the computed `value`, with both
/// operands bounded.
///
/// For a base of either sign away from zero (`|vb| > e_b`), with
/// `L = y ln|x|`: `|x^y - vb^vy| = |vb^vy| |exp(L - L64) - 1|` and
/// `|exp(d) - 1| <= |d| exp|d|`, where
/// `|L - L64| <= |vy| e_x / (|vx| - e_x) + (|ln|vx|| + e_x / (|vx| - e_x)) e_y`
/// (the slope of `ln` and the size of `ln` over the interval). A negative
/// base is defined only for an integer exponent: the exact model being
/// defined, its exponent is then the computed integer as long as
/// `e_y < 1/2`, and the exponent's error is zero; otherwise nothing is known.
///
/// For a base within its bound of zero, and an exponent known to be
/// positive: `|x^y - vx^vy| <= |x|^y + |vx|^vy <= 2 (|vx| + e_x)^y` when the
/// exponent is exact, nothing otherwise. A base that is exactly zero gives
/// exactly zero for an exponent known to be positive. An exponent that is
/// exactly zero gives exactly one, whatever the base.
pub(super) fn power(value: f64, base: Bounded, exponent: Bounded) -> Bounded {
    if exponent.is_exact_zero() {
        return Bounded::exact(value);
    }
    let own = function_error(value);
    let base_error = base.safe_bound();
    let exponent_error = exponent.safe_bound();
    if base.value == 0.0 && base_error == 0.0 {
        let known = if exponent.value - exponent_error > 0.0 {
            0.0
        } else {
            f64::INFINITY
        };
        return Bounded {
            value,
            bound: known,
        };
    }
    let integer = exponent.value == exponent.value.floor();
    let exponent_error = if base.value < 0.0 {
        if integer && exponent_error < 0.5 {
            0.0
        } else {
            return Bounded::unknown(value);
        }
    } else {
        exponent_error
    };
    let size = base.value.abs();
    let margin = size - base_error;
    if margin > 0.0 {
        let log_slope = base_error / margin;
        let log_size = elementary::log(size).abs() * (1.0 + FUNCTION_ULPS) + TINY + log_slope;
        let spread = product(exponent.value.abs(), log_slope) + product(log_size, exponent_error);
        let magnitude = value.abs() * (1.0 + FUNCTION_ULPS) + TINY;
        let propagated = product(product(magnitude, spread), exp_growth(spread));
        return Bounded {
            value,
            bound: propagated + own,
        };
    }
    if exponent_error == 0.0 && exponent.value > 0.0 {
        let reach = elementary::pow(size + base_error, exponent.value) * (1.0 + FUNCTION_ULPS);
        return Bounded {
            value,
            bound: 2.0 * reach * SAFETY + own,
        };
    }
    Bounded::unknown(value)
}

/// A step function of the scalar run (`floor`, `ceil`, `round`, the
/// truncation of the degrees of freedom): all of them are monotone, so over
/// the argument's interval `[lo, hi]` the function stays within `[f(lo),
/// f(hi)]`, and its distance from the computed value is at most the larger of
/// `f(hi) - value` and `value - f(lo)` (zero when it takes one value over the
/// whole interval).
pub(super) fn step(value: f64, argument: Bounded, function: impl Fn(f64) -> f64) -> Bounded {
    let error = argument.safe_bound();
    if error == 0.0 {
        return Bounded::exact(value);
    }
    if !error.is_finite() {
        return Bounded::unknown(value);
    }
    let low = argument.value - error;
    let high = argument.value + error;
    let low = function(low - rounding(low));
    let high = function(high + rounding(high));
    if low == high {
        return Bounded::exact(value);
    }
    let reach = js::math_max(high - value, value - low);
    Bounded {
        value,
        bound: reach + rounding(reach),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_constants_are_the_powers_of_two_they_name() {
        assert_eq!(UNIT, js::pow2(-53));
        assert_eq!(FUNCTION_ULPS, js::pow2(-50));
        assert_eq!(SAFETY, 1.0 + js::pow2(-20));
        assert_eq!(TINY, 8.0 * f64::from_bits(1));
    }

    #[test]
    fn an_exact_zero_factor_hides_an_unknown_one() {
        let unknown = Bounded::unknown(3.0);
        let zero = Bounded::exact(0.0);
        assert_eq!(zero.times(unknown).bound, 0.0);
        assert!(!zero.times(unknown).bound.is_nan());
        assert!(unknown.times(Bounded::exact(2.0)).bound.is_infinite());
    }

    #[test]
    fn an_exact_sum_adds_no_error_and_an_inexact_one_its_own() {
        let exact = Bounded::exact(1.0).plus(Bounded::exact(2.0));
        assert_eq!(exact.bound, 0.0);
        let inexact = Bounded::exact(1.0).plus(Bounded::exact(js::pow2(-60)));
        assert_eq!(inexact.bound, js::pow2(-60));
        let cancelled = Bounded::exact(0.1).minus(Bounded::exact(0.1));
        assert!(cancelled.is_exact_zero());
        assert!(addition_error(f64::MAX, f64::MAX, f64::MAX + f64::MAX).is_infinite());
    }

    #[test]
    fn a_divisor_that_may_be_zero_has_no_bound() {
        let divisor = Bounded {
            value: 1.0,
            bound: 1.0,
        };
        assert!(Bounded::exact(1.0).over(divisor).bound.is_infinite());
        let divisor = Bounded {
            value: 1.0,
            bound: 0.5,
        };
        let quotient = Bounded::exact(1.0).over(divisor);
        assert!(quotient.bound >= 1.0 && quotient.bound.is_finite());
    }

    #[test]
    fn the_square_root_of_an_uncertain_zero_is_the_root_of_its_bound() {
        let root = Bounded {
            value: 0.0,
            bound: 1e-20,
        }
        .sqrt();
        assert!(root.bound >= 1e-10);
    }

    #[test]
    fn a_step_across_its_jump_is_off_by_the_jump() {
        let near = Bounded {
            value: 2.0,
            bound: 1e-15,
        };
        let floored = step(2.0, near, f64::floor);
        assert!(floored.bound >= 1.0 && floored.bound.is_finite());
        let away = Bounded {
            value: 2.5,
            bound: 1e-15,
        };
        assert_eq!(step(2.0, away, f64::floor).bound, 0.0);
    }

    #[test]
    fn the_function_bounds_hold_at_the_ends_of_the_interval() {
        type Row = (fn(Bounded) -> Bounded, fn(f64) -> f64, f64);
        let rows: [Row; 8] = [
            (exp, elementary::exp, 3.5),
            (log, elementary::log, 0.75),
            (log10, elementary::log10, 7.0),
            (sin, elementary::sin, 1.25),
            (cos, elementary::cos, 1.0e3),
            (tan, elementary::tan, 1.5),
            (asin, elementary::asin, 0.99),
            (atan, elementary::atan, -40.0),
        ];
        for (bounded, plain, at) in rows {
            for relative in [1e-12, 1e-6, 1e-3] {
                let error = at.abs() * relative;
                let result = bounded(Bounded {
                    value: at,
                    bound: error,
                });
                for end in [at - error, at + error] {
                    let moved = (plain(end) - result.value).abs();
                    assert!(
                        moved <= result.bound,
                        "{at} ± {error}: moved {moved:e}, bound {:e}",
                        result.bound
                    );
                }
            }
        }
    }
}
