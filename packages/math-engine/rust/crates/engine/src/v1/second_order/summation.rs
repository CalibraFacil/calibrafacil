//! Compensated summation (Neumaier's improvement of Kahan's), in a fixed order.
//!
//! The terms of the second-order variance have both signs (`f_i f_ijj` can be
//! negative) and can differ by many orders of magnitude, so a plain running
//! sum loses digits that the derivatives, evaluated without any subtraction of
//! nearby values, were careful to keep. The compensated sum has an error of
//! about one unit in the last place of the exact sum, whatever the number of
//! terms; the order of the terms is the order of the calls, so the result is a
//! deterministic function of them.

#[derive(Clone, Copy, Debug, Default)]
pub(super) struct Sum {
    sum: f64,
    compensation: f64,
}

impl Sum {
    pub(super) fn add(&mut self, term: f64) {
        let total = self.sum + term;
        if self.sum.abs() >= term.abs() {
            self.compensation += (self.sum - total) + term;
        } else {
            self.compensation += (term - total) + self.sum;
        }
        self.sum = total;
    }

    /// The sum; not finite if any term or partial sum overflowed.
    pub(super) fn total(&self) -> f64 {
        self.sum + self.compensation
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recovers_a_small_term_between_large_ones() {
        let mut sum = Sum::default();
        sum.add(1.0e16);
        sum.add(1.0);
        sum.add(-1.0e16);
        assert_eq!(sum.total(), 1.0);
    }

    #[test]
    fn an_overflow_is_visible_in_the_total() {
        let mut sum = Sum::default();
        sum.add(f64::MAX);
        sum.add(f64::MAX);
        assert!(!sum.total().is_finite());
    }

    #[test]
    fn many_small_terms_do_not_drift() {
        let mut sum = Sum::default();
        sum.add(1.0);
        for _ in 0..1_000_000 {
            sum.add(1.0e-16);
        }
        assert!((sum.total() - (1.0 + 1.0e-10)).abs() < 1.0e-15);
    }
}
