//! Compensated summation (Neumaier's improvement of Kahan's), in a fixed order.
//!
//! The terms of the second-order variance have both signs (`f_i f_ijj` can be
//! negative) and can differ by many orders of magnitude, so a plain running
//! sum loses digits that the derivatives, evaluated without any subtraction of
//! nearby values, were careful to keep. The compensated sum has an error of
//! about one unit in the last place of the exact sum, whatever the number of
//! terms; the order of the terms is the order of the calls, so the result is a
//! deterministic function of them.
//!
//! ## Its bound
//!
//! Each step `s' = fl(s + t)` keeps its exact error `d = (s + t) - s'` (the
//! larger operand first, Fast2Sum, which is exact in binary64 barring an
//! overflow), so the exact sum of the terms is `s_n + sum_k d_k`. The
//! compensation `c` is the plain running sum of the `d_k`, whose error is the
//! sum of the errors of its own additions, and the total `fl(s_n + c)` adds
//! one more; each of those is found exactly (`bounded::addition_error`). With
//! the terms' own bounds `e_k`, the bound of the total is the sum of the
//! `e_k` and of those errors.

use super::bounded::{Bounded, addition_error};

#[derive(Clone, Copy, Debug, Default)]
pub(super) struct Sum {
    sum: f64,
    compensation: f64,
    bound: f64,
}

impl Sum {
    pub(super) fn add(&mut self, term: Bounded) {
        let value = term.value;
        let total = self.sum + value;
        let lost = if self.sum.abs() >= value.abs() {
            (self.sum - total) + value
        } else {
            (value - total) + self.sum
        };
        let compensation = self.compensation + lost;
        self.bound += term.bound + addition_error(self.compensation, lost, compensation);
        self.compensation = compensation;
        self.sum = total;
    }

    /// The sum and its bound; not finite if any term or partial sum
    /// overflowed.
    pub(super) fn total(&self) -> Bounded {
        let value = self.sum + self.compensation;
        Bounded {
            value,
            bound: self.bound + addition_error(self.sum, self.compensation, value),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recovers_a_small_term_between_large_ones() {
        let mut sum = Sum::default();
        sum.add(Bounded::exact(1.0e16));
        sum.add(Bounded::exact(1.0));
        sum.add(Bounded::exact(-1.0e16));
        assert_eq!(sum.total().value, 1.0);
    }

    #[test]
    fn an_overflow_is_visible_in_the_total() {
        let mut sum = Sum::default();
        sum.add(Bounded::exact(f64::MAX));
        sum.add(Bounded::exact(f64::MAX));
        assert!(!sum.total().value.is_finite());
    }

    #[test]
    fn many_small_terms_do_not_drift() {
        let mut sum = Sum::default();
        sum.add(Bounded::exact(1.0));
        for _ in 0..1_000_000 {
            sum.add(Bounded::exact(1.0e-16));
        }
        assert!((sum.total().value - (1.0 + 1.0e-10)).abs() < 1.0e-15);
    }
}
