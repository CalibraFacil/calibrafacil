//! The statistics layer as the formula layer and the uncertainty layer ask for
//! it: `student_t_inverse_2t` inside a formula, and the coverage factor of a
//! model. The statistics layer answers with the number layer's errors, which
//! name the statistic (`real::Function::StudentTInverse2t`,
//! `CoverageFactor`), so they pass through unchanged.

use crate::v1::formula;
use crate::v1::gum;
use crate::v1::real::{Exact, RealError, Work};
use crate::v1::stats;

/// The quantiles of the statistics layer.
#[derive(Clone, Copy, Debug, Default)]
pub struct Statistics;

impl formula::Quantiles for Statistics {
    fn student_t_inverse_2t(
        &self,
        alpha: &Exact,
        nu: &Exact,
        work: &mut Work,
    ) -> Result<Exact, RealError> {
        stats::student_t_inverse_2t(alpha, nu, work).map(|evaluation| evaluation.value)
    }
}

impl gum::Quantiles for Statistics {
    fn coverage_factor(
        &self,
        p: &Exact,
        nu: Option<&Exact>,
        work: &mut Work,
    ) -> Result<Exact, RealError> {
        stats::coverage_factor(p, nu, work).map(|evaluation| evaluation.value)
    }
}
