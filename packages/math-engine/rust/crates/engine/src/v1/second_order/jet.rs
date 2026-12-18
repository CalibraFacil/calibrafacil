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

use crate::v1::second_order::error::Reason;

/// A Taylor polynomial of total degree 3 in two variables.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Jet {
    pub c00: f64,
    pub c10: f64,
    pub c01: f64,
    pub c20: f64,
    pub c11: f64,
    pub c02: f64,
    pub c30: f64,
    pub c21: f64,
    pub c12: f64,
    pub c03: f64,
}

impl Jet {
    /// The constant `value`.
    #[must_use]
    pub const fn constant(value: f64) -> Jet {
        Jet {
            c00: value,
            c10: 0.0,
            c01: 0.0,
            c20: 0.0,
            c11: 0.0,
            c02: 0.0,
            c30: 0.0,
            c21: 0.0,
            c12: 0.0,
            c03: 0.0,
        }
    }

    /// `value + scale s`: the variable `s` at the point `value`.
    #[must_use]
    pub const fn in_s(value: f64, scale: f64) -> Jet {
        Jet {
            c10: scale,
            ..Jet::constant(value)
        }
    }

    /// `value + scale t`.
    #[must_use]
    pub const fn in_t(value: f64, scale: f64) -> Jet {
        Jet {
            c01: scale,
            ..Jet::constant(value)
        }
    }

    /// Whether every coefficient is a finite number.
    #[must_use]
    pub fn is_finite(&self) -> bool {
        self.c00.is_finite()
            && self.c10.is_finite()
            && self.c01.is_finite()
            && self.c20.is_finite()
            && self.c11.is_finite()
            && self.c02.is_finite()
            && self.c30.is_finite()
            && self.c21.is_finite()
            && self.c12.is_finite()
            && self.c03.is_finite()
    }

    /// Whether every coefficient but the constant term is zero: a jet that
    /// does not vary.
    #[must_use]
    pub fn is_flat(&self) -> bool {
        self.c10 == 0.0
            && self.c01 == 0.0
            && self.c20 == 0.0
            && self.c11 == 0.0
            && self.c02 == 0.0
            && self.c30 == 0.0
            && self.c21 == 0.0
            && self.c12 == 0.0
            && self.c03 == 0.0
    }

    /// The jet without its constant term.
    #[must_use]
    pub const fn without_constant(self) -> Jet {
        Jet { c00: 0.0, ..self }
    }

    #[must_use]
    pub fn negate(self) -> Jet {
        Jet {
            c00: -self.c00,
            c10: -self.c10,
            c01: -self.c01,
            c20: -self.c20,
            c11: -self.c11,
            c02: -self.c02,
            c30: -self.c30,
            c21: -self.c21,
            c12: -self.c12,
            c03: -self.c03,
        }
    }

    #[must_use]
    pub fn plus(self, other: Jet) -> Jet {
        Jet {
            c00: self.c00 + other.c00,
            c10: self.c10 + other.c10,
            c01: self.c01 + other.c01,
            c20: self.c20 + other.c20,
            c11: self.c11 + other.c11,
            c02: self.c02 + other.c02,
            c30: self.c30 + other.c30,
            c21: self.c21 + other.c21,
            c12: self.c12 + other.c12,
            c03: self.c03 + other.c03,
        }
    }

    #[must_use]
    pub fn subtract(self, other: Jet) -> Jet {
        Jet {
            c00: self.c00 - other.c00,
            c10: self.c10 - other.c10,
            c01: self.c01 - other.c01,
            c20: self.c20 - other.c20,
            c11: self.c11 - other.c11,
            c02: self.c02 - other.c02,
            c30: self.c30 - other.c30,
            c21: self.c21 - other.c21,
            c12: self.c12 - other.c12,
            c03: self.c03 - other.c03,
        }
    }

    /// Every coefficient times `factor`.
    #[must_use]
    pub fn scale(self, factor: f64) -> Jet {
        Jet {
            c00: self.c00 * factor,
            c10: self.c10 * factor,
            c01: self.c01 * factor,
            c20: self.c20 * factor,
            c11: self.c11 * factor,
            c02: self.c02 * factor,
            c30: self.c30 * factor,
            c21: self.c21 * factor,
            c12: self.c12 * factor,
            c03: self.c03 * factor,
        }
    }

    /// Every coefficient divided by `divisor` (nonzero).
    #[must_use]
    pub fn divide_by(self, divisor: f64) -> Jet {
        Jet {
            c00: self.c00 / divisor,
            c10: self.c10 / divisor,
            c01: self.c01 / divisor,
            c20: self.c20 / divisor,
            c11: self.c11 / divisor,
            c02: self.c02 / divisor,
            c30: self.c30 / divisor,
            c21: self.c21 / divisor,
            c12: self.c12 / divisor,
            c03: self.c03 / divisor,
        }
    }

    /// The product, truncated at total degree 3.
    #[must_use]
    pub fn multiply(self, other: Jet) -> Jet {
        let p = self;
        let q = other;
        Jet {
            c00: p.c00 * q.c00,
            c10: p.c00 * q.c10 + p.c10 * q.c00,
            c01: p.c00 * q.c01 + p.c01 * q.c00,
            c20: p.c00 * q.c20 + p.c10 * q.c10 + p.c20 * q.c00,
            c11: p.c00 * q.c11 + p.c10 * q.c01 + p.c01 * q.c10 + p.c11 * q.c00,
            c02: p.c00 * q.c02 + p.c01 * q.c01 + p.c02 * q.c00,
            c30: p.c00 * q.c30 + p.c10 * q.c20 + p.c20 * q.c10 + p.c30 * q.c00,
            c21: p.c00 * q.c21
                + p.c10 * q.c11
                + p.c01 * q.c20
                + p.c20 * q.c01
                + p.c11 * q.c10
                + p.c21 * q.c00,
            c12: p.c00 * q.c12
                + p.c10 * q.c02
                + p.c01 * q.c11
                + p.c11 * q.c01
                + p.c02 * q.c10
                + p.c12 * q.c00,
            c03: p.c00 * q.c03 + p.c01 * q.c02 + p.c02 * q.c01 + p.c03 * q.c00,
        }
    }

    /// The quotient `self / divisor`, from `r q = p` order by order. Needs a
    /// nonzero constant term of the divisor; a zero one is [`Reason::Undefined`].
    pub fn divide(self, divisor: Jet) -> Result<Jet, Reason> {
        let p = self;
        let q = divisor;
        if q.c00 == 0.0 {
            return Err(Reason::Undefined);
        }
        let r00 = p.c00 / q.c00;
        let r10 = (p.c10 - q.c10 * r00) / q.c00;
        let r01 = (p.c01 - q.c01 * r00) / q.c00;
        let r20 = (p.c20 - q.c10 * r10 - q.c20 * r00) / q.c00;
        let r11 = (p.c11 - q.c10 * r01 - q.c01 * r10 - q.c11 * r00) / q.c00;
        let r02 = (p.c02 - q.c01 * r01 - q.c02 * r00) / q.c00;
        let r30 = (p.c30 - q.c10 * r20 - q.c20 * r10 - q.c30 * r00) / q.c00;
        let r21 =
            (p.c21 - q.c10 * r11 - q.c01 * r20 - q.c20 * r01 - q.c11 * r10 - q.c21 * r00) / q.c00;
        let r12 =
            (p.c12 - q.c10 * r02 - q.c01 * r11 - q.c02 * r10 - q.c11 * r01 - q.c12 * r00) / q.c00;
        let r03 = (p.c03 - q.c01 * r02 - q.c02 * r01 - q.c03 * r00) / q.c00;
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
    /// `e = self - self.c00`.
    #[must_use]
    pub fn compose(&self, table: &[f64; 4]) -> Jet {
        let [g0, g1, g2, g3] = *table;
        let e = self.without_constant();
        let e2 = e.square_of_nilpotent();
        let e3 = e2.times_nilpotent(&e);
        Jet {
            c00: g0,
            c10: g1 * e.c10,
            c01: g1 * e.c01,
            c20: g1 * e.c20 + g2 * e2.c20,
            c11: g1 * e.c11 + g2 * e2.c11,
            c02: g1 * e.c02 + g2 * e2.c02,
            c30: g1 * e.c30 + g2 * e2.c30 + g3 * e3.c30,
            c21: g1 * e.c21 + g2 * e2.c21 + g3 * e3.c21,
            c12: g1 * e.c12 + g2 * e2.c12 + g3 * e3.c12,
            c03: g1 * e.c03 + g2 * e2.c03 + g3 * e3.c03,
        }
    }

    /// `e * e` for a jet `e` with no constant term: no terms of degree below 2.
    fn square_of_nilpotent(self) -> Jet {
        let e = self;
        Jet {
            c20: e.c10 * e.c10,
            c11: 2.0 * (e.c10 * e.c01),
            c02: e.c01 * e.c01,
            c30: 2.0 * (e.c10 * e.c20),
            c21: 2.0 * (e.c10 * e.c11 + e.c01 * e.c20),
            c12: 2.0 * (e.c10 * e.c02 + e.c01 * e.c11),
            c03: 2.0 * (e.c01 * e.c02),
            ..Jet::default()
        }
    }

    /// `self * e` where `self` has no terms of degree below 2 and `e` has no
    /// constant term: only degree 3 survives.
    fn times_nilpotent(self, e: &Jet) -> Jet {
        let a = self;
        Jet {
            c30: a.c20 * e.c10,
            c21: a.c20 * e.c01 + a.c11 * e.c10,
            c12: a.c11 * e.c01 + a.c02 * e.c10,
            c03: a.c02 * e.c01,
            ..Jet::default()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::js;

    fn sample(seed: f64) -> Jet {
        Jet {
            c00: 1.5 + seed,
            c10: 0.25 * seed - 0.5,
            c01: 0.75 - 0.125 * seed,
            c20: 0.3 + seed * seed,
            c11: -0.7 * seed,
            c02: 0.45,
            c30: 0.1 * seed - 0.05,
            c21: 0.35,
            c12: -0.25 + seed,
            c03: 0.6,
        }
    }

    fn close(a: &Jet, b: &Jet, tolerance: f64) -> bool {
        let pairs = [
            (a.c00, b.c00),
            (a.c10, b.c10),
            (a.c01, b.c01),
            (a.c20, b.c20),
            (a.c11, b.c11),
            (a.c02, b.c02),
            (a.c30, b.c30),
            (a.c21, b.c21),
            (a.c12, b.c12),
            (a.c03, b.c03),
        ];
        pairs
            .iter()
            .all(|(x, y)| (x - y).abs() <= tolerance * (1.0 + js::math_max(x.abs(), y.abs())))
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
        let q = Jet::in_s(0.0, 1.0);
        assert_eq!(Jet::constant(1.0).divide(q), Err(Reason::Undefined));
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
            c00: 0.3,
            ..sample(1.0)
        };
        let e = p.without_constant();
        let value = crate::numeric::elementary::exp(0.3);
        let table = [value, value, value / 2.0, value / 6.0];
        let composed = p.compose(&table);
        let e2 = e.multiply(e);
        let e3 = e2.multiply(e);
        let expected = Jet::constant(value)
            .plus(e.scale(value))
            .plus(e2.scale(value / 2.0))
            .plus(e3.scale(value / 6.0));
        assert!(close(&composed, &expected, 1e-14));
    }

    #[test]
    fn the_variable_jets_have_their_scale_in_the_first_order_coefficient() {
        let x = Jet::in_s(2.0, 0.5);
        let y = Jet::in_t(3.0, 0.25);
        let product = x.multiply(y);
        assert_eq!(product.c00, 6.0);
        assert_eq!(product.c10, 1.5);
        assert_eq!(product.c01, 0.5);
        assert_eq!(product.c11, 0.125);
        assert_eq!(product.c20, 0.0);
    }
}
