//! Truncated Taylor polynomials in two variables, and their arithmetic.
//!
//! A [`Jet`] is the Taylor polynomial of a function of two real variables
//! `(s, t)` around the origin, truncated at total degree 3:
//!
//! ```text
//! p(s, t) = c00 + c10 s + c01 t + c20 s^2 + c11 s t + c02 t^2
//!         + c30 s^3 + c21 s^2 t + c12 s t^2 + c03 t^3
//! ```
//!
//! The coefficients are Taylor coefficients, not derivatives:
//! `c_ab = (1 / (a! b!)) d^(a+b) p / ds^a dt^b` at the origin. Truncation
//! respects the ring structure (the terms of degree above 3 of a product never
//! feed back into a coefficient of degree 3 or less), so the sum, the product,
//! the quotient and the composition with a function whose Taylor coefficients
//! are known are all *exact* operations on the jets: the only errors are the
//! roundings of the binary64 operations that evaluate each coefficient. There
//! is no step size and no difference of nearby values anywhere.
//!
//! The assessment sets `s` to the scaled deviation of one input,
//! `X_i = x_i + u_i s`, and `t` to that of another, `X_j = x_j + u_j t`, so
//! that the coefficients of the result are the derivatives times the
//! standard uncertainties (see the module documentation in `mod.rs`).
//!
//! ## Operations
//!
//! With `p`, `q` jets and `r` the result:
//!
//! * sum, difference, negation: coefficient by coefficient;
//! * product: the Cauchy product `r_ab = sum p_{a'b'} q_{a-a',b-b'}`, written
//!   out for the ten coefficients, left to right;
//! * quotient `r = p / q` with `q00 != 0`: from `r q = p`, order by order,
//!   `r_ab = (p_ab - sum_{(a',b') != (0,0)} q_{a'b'} r_{a-a',b-b'}) / q00`;
//!   this is the Taylor recurrence of the division (the recurrence of the
//!   reciprocal is the case `p = 1`);
//! * composition `g(p)` with `g` known by its Taylor coefficients
//!   `g0..g3` at `p00` (see `coefficients.rs`): with `e = p - p00`, which has
//!   no constant term and so `e^4 = 0` in the truncation,
//!   `g(p) = g0 + g1 e + g2 e^2 + g3 e^3`. The squares and cubes of `e` are
//!   written out for the nilpotent case (fewer products than a general one).
//!
//! Every function of the formula grammar is a composition (or a quotient or a
//! product), so one set of rules serves them all; what is particular to each
//! function is only its four Taylor coefficients at a point.
//!
//! ## Bounds
//!
//! Every coefficient is a [`Bounded`]: its value and a bound on its error
//! (`bounded.rs`). Each operation above is written with the operations of
//! [`Bounded`], in the order the plain binary64 expression evaluates (a sum
//! `a b + c d + e f` is `((a b) + (c d)) + (e f)`), so the values are the bits
//! the plain arithmetic gives, and each coefficient's bound follows from the
//! bounds of the coefficients that form it by the rules of a sum and a
//! product: the analysis of the Cauchy product, of the recurrence of the
//! quotient and of the composition is those rules applied to the expressions
//! as written. The Taylor coefficients of a function come with their own
//! bounds (`coefficients.rs`), which include the error of the point they are
//! taken at.

use super::bounded::{Bounded, dot};
use crate::v1::second_order::error::Reason;

/// A Taylor polynomial of total degree 3 in two variables, every coefficient
/// with a bound on its error.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Jet {
    pub c00: Bounded,
    pub c10: Bounded,
    pub c01: Bounded,
    pub c20: Bounded,
    pub c11: Bounded,
    pub c02: Bounded,
    pub c30: Bounded,
    pub c21: Bounded,
    pub c12: Bounded,
    pub c03: Bounded,
}

const ZERO: Bounded = Bounded::exact(0.0);

impl Jet {
    /// The constant `value`.
    #[must_use]
    pub const fn constant(value: Bounded) -> Jet {
        Jet {
            c00: value,
            c10: ZERO,
            c01: ZERO,
            c20: ZERO,
            c11: ZERO,
            c02: ZERO,
            c30: ZERO,
            c21: ZERO,
            c12: ZERO,
            c03: ZERO,
        }
    }

    /// `value + scale s`: the variable `s` at the point `value`.
    #[must_use]
    pub const fn in_s(value: Bounded, scale: Bounded) -> Jet {
        Jet {
            c10: scale,
            ..Jet::constant(value)
        }
    }

    /// `value + scale t`.
    #[must_use]
    pub const fn in_t(value: Bounded, scale: Bounded) -> Jet {
        Jet {
            c01: scale,
            ..Jet::constant(value)
        }
    }

    fn coefficients(&self) -> [Bounded; 10] {
        [
            self.c00, self.c10, self.c01, self.c20, self.c11, self.c02, self.c30, self.c21,
            self.c12, self.c03,
        ]
    }

    fn map(self, f: impl Fn(Bounded) -> Bounded) -> Jet {
        Jet {
            c00: f(self.c00),
            c10: f(self.c10),
            c01: f(self.c01),
            c20: f(self.c20),
            c11: f(self.c11),
            c02: f(self.c02),
            c30: f(self.c30),
            c21: f(self.c21),
            c12: f(self.c12),
            c03: f(self.c03),
        }
    }

    fn zip(self, other: Jet, f: impl Fn(Bounded, Bounded) -> Bounded) -> Jet {
        Jet {
            c00: f(self.c00, other.c00),
            c10: f(self.c10, other.c10),
            c01: f(self.c01, other.c01),
            c20: f(self.c20, other.c20),
            c11: f(self.c11, other.c11),
            c02: f(self.c02, other.c02),
            c30: f(self.c30, other.c30),
            c21: f(self.c21, other.c21),
            c12: f(self.c12, other.c12),
            c03: f(self.c03, other.c03),
        }
    }

    /// Whether every coefficient's value is a finite number (a bound may be
    /// infinite: nothing is then known of that coefficient).
    #[must_use]
    pub fn is_finite(&self) -> bool {
        self.coefficients()
            .iter()
            .all(|coefficient| coefficient.value.is_finite())
    }

    /// Whether every coefficient but the constant term is known to be exactly
    /// zero: a jet that does not vary. A coefficient computed as zero with a
    /// bound that is not zero may vary, and does not count.
    #[must_use]
    pub fn is_flat(&self) -> bool {
        self.coefficients()
            .iter()
            .skip(1)
            .all(|coefficient| coefficient.is_exact_zero())
    }

    /// The jet without its constant term.
    #[must_use]
    pub const fn without_constant(self) -> Jet {
        Jet { c00: ZERO, ..self }
    }

    #[must_use]
    pub fn negate(self) -> Jet {
        self.map(Bounded::negate)
    }

    #[must_use]
    pub fn plus(self, other: Jet) -> Jet {
        self.zip(other, Bounded::plus)
    }

    #[must_use]
    pub fn subtract(self, other: Jet) -> Jet {
        self.zip(other, Bounded::minus)
    }

    /// Every coefficient times `factor`: a product of one term each
    /// ([`dot`]); a factor that is exactly zero gives the exact zero jet.
    #[must_use]
    pub fn scale(self, factor: Bounded) -> Jet {
        if factor.is_exact_zero() {
            return self.map(|coefficient| Bounded::exact(coefficient.value * factor.value));
        }
        self.map(|coefficient| dot([(coefficient, factor)]))
    }

    /// Every coefficient divided by `divisor` (nonzero).
    #[must_use]
    pub fn divide_by(self, divisor: Bounded) -> Jet {
        self.map(|coefficient| coefficient.over(divisor))
    }

    /// The product, truncated at total degree 3: every coefficient a sum of
    /// products ([`dot`]).
    #[must_use]
    pub fn multiply(self, other: Jet) -> Jet {
        let p = self;
        let q = other;
        Jet {
            c00: dot([(p.c00, q.c00)]),
            c10: dot([(p.c00, q.c10), (p.c10, q.c00)]),
            c01: dot([(p.c00, q.c01), (p.c01, q.c00)]),
            c20: dot([(p.c00, q.c20), (p.c10, q.c10), (p.c20, q.c00)]),
            c11: dot([
                (p.c00, q.c11),
                (p.c10, q.c01),
                (p.c01, q.c10),
                (p.c11, q.c00),
            ]),
            c02: dot([(p.c00, q.c02), (p.c01, q.c01), (p.c02, q.c00)]),
            c30: dot([
                (p.c00, q.c30),
                (p.c10, q.c20),
                (p.c20, q.c10),
                (p.c30, q.c00),
            ]),
            c21: dot([
                (p.c00, q.c21),
                (p.c10, q.c11),
                (p.c01, q.c20),
                (p.c20, q.c01),
                (p.c11, q.c10),
                (p.c21, q.c00),
            ]),
            c12: dot([
                (p.c00, q.c12),
                (p.c10, q.c02),
                (p.c01, q.c11),
                (p.c11, q.c01),
                (p.c02, q.c10),
                (p.c12, q.c00),
            ]),
            c03: dot([
                (p.c00, q.c03),
                (p.c01, q.c02),
                (p.c02, q.c01),
                (p.c03, q.c00),
            ]),
        }
    }

    /// The quotient `self / divisor`, from `r q = p` order by order. Needs a
    /// nonzero constant term of the divisor; a zero one is [`Reason::Undefined`].
    pub fn divide(self, divisor: Jet) -> Result<Jet, Reason> {
        let p = self;
        let q = divisor;
        if q.c00.value == 0.0 {
            return Err(Reason::Undefined);
        }
        let d = q.c00;
        let r00 = p.c00.over(d);
        let r10 = p.c10.minus(q.c10.times(r00)).over(d);
        let r01 = p.c01.minus(q.c01.times(r00)).over(d);
        let r20 = p
            .c20
            .minus(q.c10.times(r10))
            .minus(q.c20.times(r00))
            .over(d);
        let r11 = p
            .c11
            .minus(q.c10.times(r01))
            .minus(q.c01.times(r10))
            .minus(q.c11.times(r00))
            .over(d);
        let r02 = p
            .c02
            .minus(q.c01.times(r01))
            .minus(q.c02.times(r00))
            .over(d);
        let r30 = p
            .c30
            .minus(q.c10.times(r20))
            .minus(q.c20.times(r10))
            .minus(q.c30.times(r00))
            .over(d);
        let r21 = p
            .c21
            .minus(q.c10.times(r11))
            .minus(q.c01.times(r20))
            .minus(q.c20.times(r01))
            .minus(q.c11.times(r10))
            .minus(q.c21.times(r00))
            .over(d);
        let r12 = p
            .c12
            .minus(q.c10.times(r02))
            .minus(q.c01.times(r11))
            .minus(q.c02.times(r10))
            .minus(q.c11.times(r01))
            .minus(q.c12.times(r00))
            .over(d);
        let r03 = p
            .c03
            .minus(q.c01.times(r02))
            .minus(q.c02.times(r01))
            .minus(q.c03.times(r00))
            .over(d);
        Ok(Jet {
            c00: r00,
            c10: r10,
            c01: r01,
            c20: r20,
            c11: r11,
            c02: r02,
            c30: r30,
            c21: r21,
            c12: r12,
            c03: r03,
        })
    }

    /// `g(self)` for the function whose Taylor coefficients at `self.c00` are
    /// `table = [g0, g1, g2, g3]`: `g0 + g1 e + g2 e^2 + g3 e^3` with
    /// `e = self - self.c00`. The table's bounds hold for the exact function
    /// at the exact point, so the constant term of `self` enters through them.
    #[must_use]
    pub fn compose(&self, table: &[Bounded; 4]) -> Jet {
        let [g0, g1, g2, g3] = *table;
        let e = self.without_constant();
        let e2 = e.square_of_nilpotent();
        let e3 = e2.times_nilpotent(&e);
        Jet {
            c00: g0,
            c10: dot([(g1, e.c10)]),
            c01: dot([(g1, e.c01)]),
            c20: dot([(g1, e.c20), (g2, e2.c20)]),
            c11: dot([(g1, e.c11), (g2, e2.c11)]),
            c02: dot([(g1, e.c02), (g2, e2.c02)]),
            c30: dot([(g1, e.c30), (g2, e2.c30), (g3, e3.c30)]),
            c21: dot([(g1, e.c21), (g2, e2.c21), (g3, e3.c21)]),
            c12: dot([(g1, e.c12), (g2, e2.c12), (g3, e3.c12)]),
            c03: dot([(g1, e.c03), (g2, e2.c03), (g3, e3.c03)]),
        }
    }

    /// `e * e` for a jet `e` with no constant term: no terms of degree below 2.
    fn square_of_nilpotent(self) -> Jet {
        let e = self;
        Jet {
            c20: dot([(e.c10, e.c10)]),
            c11: dot([(e.c10, e.c01)]).times_exact(2.0),
            c02: dot([(e.c01, e.c01)]),
            c30: dot([(e.c10, e.c20)]).times_exact(2.0),
            c21: dot([(e.c10, e.c11), (e.c01, e.c20)]).times_exact(2.0),
            c12: dot([(e.c10, e.c02), (e.c01, e.c11)]).times_exact(2.0),
            c03: dot([(e.c01, e.c02)]).times_exact(2.0),
            ..Jet::default()
        }
    }

    /// `self * e` where `self` has no terms of degree below 2 and `e` has no
    /// constant term: only degree 3 survives.
    fn times_nilpotent(self, e: &Jet) -> Jet {
        let a = self;
        Jet {
            c30: dot([(a.c20, e.c10)]),
            c21: dot([(a.c20, e.c01), (a.c11, e.c10)]),
            c12: dot([(a.c11, e.c01), (a.c02, e.c10)]),
            c03: dot([(a.c02, e.c01)]),
            ..Jet::default()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::js;

    fn b(value: f64) -> Bounded {
        Bounded::exact(value)
    }

    fn sample(seed: f64) -> Jet {
        Jet {
            c00: b(1.5 + seed),
            c10: b(0.25 * seed - 0.5),
            c01: b(0.75 - 0.125 * seed),
            c20: b(0.3 + seed * seed),
            c11: b(-0.7 * seed),
            c02: b(0.45),
            c30: b(0.1 * seed - 0.05),
            c21: b(0.35),
            c12: b(-0.25 + seed),
            c03: b(0.6),
        }
    }

    fn close(a: &Jet, b: &Jet, tolerance: f64) -> bool {
        a.coefficients().iter().zip(b.coefficients()).all(|(x, y)| {
            let (x, y) = (x.value, y.value);
            (x - y).abs() <= tolerance * (1.0 + js::math_max(x.abs(), y.abs()))
        })
    }

    #[test]
    fn quotient_times_divisor_is_the_dividend() {
        for seed in [0.5, 1.0, 2.0, 3.5, -0.25] {
            let p = sample(seed);
            let q = sample(seed + 1.25);
            let r = p.divide(q).unwrap();
            assert!(close(&r.multiply(q), &p, 1e-13), "seed {seed}");
        }
    }

    #[test]
    fn division_by_a_zero_constant_term_is_undefined() {
        let q = Jet::in_s(b(0.0), b(1.0));
        assert_eq!(Jet::constant(b(1.0)).divide(q), Err(Reason::Undefined));
    }

    #[test]
    fn product_is_commutative_and_associative_up_to_rounding() {
        let a = sample(0.5);
        let b = sample(1.5);
        let c = sample(-0.5);
        assert!(close(&a.multiply(b), &b.multiply(a), 1e-15));
        assert!(close(
            &a.multiply(b).multiply(c),
            &a.multiply(b.multiply(c)),
            1e-13
        ));
    }

    #[test]
    fn nilpotent_square_and_cube_agree_with_the_general_product() {
        for seed in [0.5, 2.0, -1.0] {
            let e = sample(seed).without_constant();
            let square = e.multiply(e);
            assert!(close(&e.square_of_nilpotent(), &square, 1e-15));
            let cube = square.multiply(e);
            assert!(close(&square.times_nilpotent(&e), &cube, 1e-15));
        }
    }

    #[test]
    fn composition_with_the_exponential_is_the_series_of_the_exponential() {
        let p = Jet {
            c00: b(0.3),
            ..sample(1.0)
        };
        let e = p.without_constant();
        let value = crate::numeric::elementary::exp(0.3);
        let table = [b(value), b(value), b(value / 2.0), b(value / 6.0)];
        let composed = p.compose(&table);
        let e2 = e.multiply(e);
        let e3 = e2.multiply(e);
        let expected = Jet::constant(b(value))
            .plus(e.scale(b(value)))
            .plus(e2.scale(b(value / 2.0)))
            .plus(e3.scale(b(value / 6.0)));
        assert!(close(&composed, &expected, 1e-14));
    }

    #[test]
    fn the_variable_jets_have_their_scale_in_the_first_order_coefficient() {
        let x = Jet::in_s(b(2.0), b(0.5));
        let y = Jet::in_t(b(3.0), b(0.25));
        let product = x.multiply(y);
        assert_eq!(product.c00.value, 6.0);
        assert_eq!(product.c10.value, 1.5);
        assert_eq!(product.c01.value, 0.5);
        assert_eq!(product.c11.value, 0.125);
        assert_eq!(product.c20.value, 0.0);
    }
}
