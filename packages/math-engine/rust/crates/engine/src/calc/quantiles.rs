//! The statistics layer as the formula layer and the uncertainty layer ask for
//! it: `student_t_inverse_2t` inside a formula, and the coverage factor of a
//! model. The statistics layer answers with the number layer's errors, which
//! name the statistic (`real::Function::StudentTInverse2t`,
//! `CoverageFactor`), so they pass through unchanged.

use crate::formula;
use crate::gum;
use crate::real::{Exact, RealError, Work};
use crate::stats;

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
        coverage_factor(p, nu, work).map(|evaluation| evaluation.value)
    }
}

/// The most coverage factors a batch keeps (each a few hundred bytes).
const MAX_CACHED_FACTORS: usize = 4096;

/// The coverage factor at `p` and `nu` (`stats::coverage_factor`),
/// computed in a work account of its own and charged its own cost to
/// `work`: a pure function of `(p, nu)` in its value and in its work, so a
/// factor already computed in the batch (`Work::coverage_factors`) is given
/// back and charged that same cost, and the bytes and the work of every
/// answer are what they would be alone (SPEC 10). The account starts with
/// what is left of `work`; a factor that spends it is `ERR_WORK_EXCEEDED`
/// as it would be in `work` itself.
pub fn coverage_factor(
    p: &Exact,
    nu: Option<&Exact>,
    work: &mut Work,
) -> Result<crate::real::Evaluation, RealError> {
    if let Some(found) = work
        .coverage_factors
        .iter()
        .find(|cached| cached.probability == *p && cached.degrees_of_freedom.as_ref() == nu)
    {
        let (value, units) = (found.value.clone(), found.units);
        work.charge(units)?;
        return Ok(value);
    }
    let mut own = Work::new(work.limit().saturating_sub(work.spent()));
    let outcome = stats::coverage_factor(p, nu, &mut own);
    work.charge(own.spent())?;
    let value = outcome?;
    if work.coverage_factors.len() < MAX_CACHED_FACTORS {
        work.coverage_factors.push(crate::real::CachedFactor {
            probability: p.clone(),
            degrees_of_freedom: nu.cloned(),
            value: value.clone(),
            units: own.spent(),
        });
    }
    Ok(value)
}
