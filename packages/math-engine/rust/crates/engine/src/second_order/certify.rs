//! How well the engine's binary64 elementary functions computed what the
//! assessment used, proved per call against the exact layer.
//!
//! The running error analysis (`bounded.rs`) is rigorous for `+ − × ÷` and
//! `sqrt`, which IEEE 754 rounds correctly. For the elementary functions of
//! `crate::binary64` (fdlibm's algorithms) no such rule exists: up to 1.2.0
//! the analysis took each as accurate to four units in its last place, an
//! assumption its tests supported (20 million arguments per function against
//! `libm`, 1.5 units measured) and did not prove. From 1.3.0 the error of each
//! call is certified instead: the function's exact value at the exact binary64
//! argument is computed by the exact layer (`crate::real`, correctly rounded
//! to 34 digits by Ziv's strategy, so within `10⁻³³·|v|` of the true value
//! `v`; an exact case is the value itself), and the distance from the computed
//! double to it, plus that, is a proved bound on the call's error:
//!
//! ```text
//! |computed − g(x)| ≤ |computed − RN34(g(x))| + |RN34(g(x)) − g(x)|
//!                   ≤ |computed − RN34(g(x))| + 10⁻³³·|RN34(g(x))|.
//! ```
//!
//! The distance is computed exactly and rounded up to a double. A call the
//! exact layer cannot evaluate (an argument outside its domain, a value beyond
//! its range, the precision cap of Ziv's loop) has an infinite bound: nothing
//! is known of it, and the figures it reaches are not reported. A call whose
//! certification spends the request's work budget fails the assessment
//! ([`Fail::WorkSpent`]).
//!
//! The binary64 values are not changed by this: the same functions compute
//! the same bits; only the bounds beside them are now proved. Certificates are
//! kept by function and argument, so a value the assessment uses twice (the
//! sine at a node and in its table) is certified once.
//!
//! The Student t quantile of `student_t_inverse_2t` is certified the same way
//! at its two arguments; where the probability carries a bound it is
//! enclosed by monotonicity (the quantile falls as the probability rises), by
//! certifying the computed value against the quantile at both ends of the
//! probability's interval (`program.rs`).

use std::collections::BTreeMap;

use crate::calc::convert::{exact_of_f64, nearest_f64};
use crate::real::{self, Exact, RealError, Work};

use super::error::Fail;

/// The functions whose binary64 calls are certified.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Certified {
    Exp,
    Log,
    Log10,
    Sin,
    Cos,
    Tan,
    Asin,
    Acos,
    Atan,
    /// `x ^ y`, both arguments.
    Pow,
    /// `student_t_inverse_2t(α, ν)`, both arguments.
    StudentT,
}

/// A source of bounds on the error of a binary64 call.
pub trait Certify {
    /// A bound on `|computed − g(arguments)|`, `g` the exact function and the
    /// arguments the exact values of the doubles given (the second is read
    /// only by the functions of two arguments); infinite when nothing is
    /// known.
    ///
    /// # Errors
    /// [`Fail::WorkSpent`] when the work of the certification is not left.
    fn error(
        &mut self,
        function: Certified,
        arguments: [f64; 2],
        computed: f64,
    ) -> Result<f64, Fail>;
}

/// The bounds of a caller that reads only the values (the binary64 check of
/// a Monte Carlo run, `super::first_order`): every bound is infinite, at no
/// cost.
#[derive(Clone, Copy, Debug, Default)]
pub struct Uncertified;

impl Certify for Uncertified {
    fn error(&mut self, _: Certified, _: [f64; 2], _: f64) -> Result<f64, Fail> {
        Ok(f64::INFINITY)
    }
}

/// The bounds proved by the exact layer (module documentation), charged to
/// the work budget it is given.
#[derive(Debug)]
pub struct ExactCertificates<'w> {
    work: &'w mut Work,
    proved: BTreeMap<(Certified, u64, u64, u64), f64>,
}

impl<'w> ExactCertificates<'w> {
    /// Certificates charged to `work`.
    pub fn new(work: &'w mut Work) -> ExactCertificates<'w> {
        ExactCertificates {
            work,
            proved: BTreeMap::new(),
        }
    }

    /// How many distinct calls were certified.
    #[must_use]
    pub fn count(&self) -> usize {
        self.proved.len()
    }

    fn prove(
        &mut self,
        function: Certified,
        arguments: [f64; 2],
        computed: f64,
    ) -> Result<f64, RealError> {
        let work = &mut *self.work;
        let [first, second] = arguments;
        if !first.is_finite() || !computed.is_finite() {
            return Ok(f64::INFINITY);
        }
        let x = exact_of_f64(first, work)?;
        let evaluation = match function {
            Certified::Exp => real::exp(&x, work),
            Certified::Log => real::log(&x, work),
            Certified::Log10 => real::log10(&x, work),
            Certified::Sin => real::sin(&x, work),
            Certified::Cos => real::cos(&x, work),
            Certified::Tan => real::tan(&x, work),
            Certified::Asin => real::asin(&x, work),
            Certified::Acos => real::acos(&x, work),
            Certified::Atan => real::atan(&x, work),
            Certified::Pow | Certified::StudentT => {
                if !second.is_finite() {
                    return Ok(f64::INFINITY);
                }
                let y = exact_of_f64(second, work)?;
                if function == Certified::Pow {
                    power(&x, &y, work)
                } else {
                    crate::stats::student_t_inverse_2t(&x, &y, work)
                }
            }
        }?;
        let rounding = if evaluation.exact {
            Exact::zero()
        } else {
            let ulps = Exact::ratio(
                crate::bigint::BigInt::from_u64(1),
                real::int::pow10(33, work)?,
                work,
            )?;
            evaluation.value.abs(work)?.mul(&ulps, work)?
        };
        let distance = exact_of_f64(computed, work)?
            .sub(&evaluation.value, work)?
            .abs(work)?
            .add(&rounding, work)?;
        let nearest = nearest_f64(&distance);
        if !nearest.is_finite() {
            return Ok(f64::INFINITY);
        }
        let below = exact_of_f64(nearest, work)?
            .compare(&distance, work)?
            .is_lt();
        Ok(if below {
            f64::from_bits(nearest.to_bits().saturating_add(1))
        } else {
            nearest
        })
    }
}

/// `x ^ y` as the engine's binary64 `pow` defines it at a binary64 pair: an
/// integer exponent is exact (a negative base included), any other one the
/// correctly rounded power of a positive base.
fn power(x: &Exact, y: &Exact, work: &mut Work) -> Result<real::Evaluation, RealError> {
    if y.is_integer() {
        let value = x.pow_integer(y.numerator(), work)?;
        return Ok(real::Evaluation {
            value,
            exact: true,
            attempts: 0,
            precision: 0,
        });
    }
    real::pow(x, y, work)
}

impl Certify for ExactCertificates<'_> {
    fn error(
        &mut self,
        function: Certified,
        arguments: [f64; 2],
        computed: f64,
    ) -> Result<f64, Fail> {
        let second = match function {
            Certified::Pow | Certified::StudentT => arguments[1].to_bits(),
            _ => 0,
        };
        let key = (function, arguments[0].to_bits(), second, computed.to_bits());
        if let Some(&bound) = self.proved.get(&key) {
            return Ok(bound);
        }
        let bound = match self.prove(function, arguments, computed) {
            Ok(bound) => bound,
            Err(RealError::WorkExceeded { .. }) => return Err(Fail::WorkSpent),
            Err(_) => f64::INFINITY,
        };
        self.proved.insert(key, bound);
        Ok(bound)
    }
}
