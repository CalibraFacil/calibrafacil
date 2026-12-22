//! The measurement model's uncertainty, in two steps.
//!
//! The sensitivities come from the formula layer, which needs the estimates,
//! and the estimate of a Type A quantity is the mean this layer computes. So
//! [`prepare`] resolves the sources and the relationships (and refuses what
//! is invalid in them) before the formula is evaluated, and
//! [`Prepared::finish`] takes the sensitivities and makes the result.
//! [`evaluate`] is both, for a caller that has the sensitivities already.

use crate::bigint::BigInt;
use crate::real::{Exact, Work};

use super::combine::{Combined, Coverage, Expanded, Quantiles, combine, expand};
use super::diagnostic::Diagnostic;
use super::error::{At, GumError, Site};
use super::relation::{Covariances, Relationship, relate};
use super::source::{Dof, Resolved, Source, resolve_source};

/// A quantity of the model, as far as its uncertainty goes.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Quantity {
    /// The estimate; required except for a Type A source, whose estimate is
    /// its mean unless one is given.
    pub estimate: Option<Exact>,
    pub source: Source,
    /// `None`: the source's default.
    pub degrees_of_freedom: Option<Dof>,
}

/// A quantity with its source resolved.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ResolvedQuantity {
    pub estimate: Exact,
    pub kind: &'static str,
    pub resolved: Resolved,
}

/// The quantities and relationships, resolved and validated.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Prepared {
    pub quantities: Vec<ResolvedQuantity>,
    pub covariances: Covariances,
    /// `DIAG_TYPE_A_ESTIMATE_GIVEN` and `DIAG_COVARIANCE_TERMS_INCLUDED`.
    pub diagnostics: Vec<Diagnostic>,
}

/// One line of the budget (PROTOCOL 5).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BudgetEntry {
    pub estimate: Exact,
    pub variance: Exact,
    pub standard_uncertainty: Exact,
    pub degrees_of_freedom: Dof,
    pub sensitivity: Exact,
    pub contribution: Exact,
    /// `None` when u_c² = 0.
    pub share: Option<Exact>,
}

/// The GUM result of SPEC 4.3, without `y`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct GumResult {
    pub combined: Combined,
    pub expanded: Expanded,
    /// One per quantity, in the quantities' order.
    pub budget: Vec<BudgetEntry>,
    pub diagnostics: Vec<Diagnostic>,
}

/// Resolves every source (in order) and then the relationships.
pub fn prepare(
    quantities: &[Quantity],
    relationships: &[Relationship],
    work: &mut Work,
) -> Result<Prepared, GumError> {
    let mut resolved = Vec::with_capacity(quantities.len());
    let mut diagnostics = Vec::new();
    for (index, quantity) in quantities.iter().enumerate() {
        let site = Site::Quantity(index);
        let source = resolve_source(
            &quantity.source,
            quantity.degrees_of_freedom.as_ref(),
            site,
            work,
        )?;
        let estimate = match (&quantity.estimate, &source.type_a) {
            (Some(given), summary) => {
                if summary.is_some() {
                    diagnostics.push(Diagnostic::TypeAEstimateGiven { quantity: index });
                }
                given.clone()
            }
            (None, Some(summary)) => summary.mean.clone(),
            (None, None) => return Err(GumError::MissingEstimate { quantity: index }),
        };
        resolved.push(ResolvedQuantity {
            estimate,
            kind: quantity.source.kind(),
            resolved: source,
        });
    }
    let variances: Vec<Exact> = resolved
        .iter()
        .map(|q| q.resolved.variance.clone())
        .collect();
    let covariances = relate(&variances, relationships, work)?;
    if covariances.declared > 0 {
        diagnostics.push(Diagnostic::CovarianceTermsIncluded {
            count: covariances.declared,
        });
    }
    Ok(Prepared {
        quantities: resolved,
        covariances,
        diagnostics,
    })
}

impl Prepared {
    /// The estimates, in order: what the formula is evaluated at.
    #[must_use]
    pub fn estimates(&self) -> Vec<Exact> {
        self.quantities.iter().map(|q| q.estimate.clone()).collect()
    }

    /// The result, given a sensitivity per quantity.
    pub fn finish(
        &self,
        sensitivities: &[Exact],
        coverage: &Coverage,
        quantiles: &impl Quantiles,
        work: &mut Work,
    ) -> Result<GumResult, GumError> {
        let variances: Vec<Exact> = self
            .quantities
            .iter()
            .map(|q| q.resolved.variance.clone())
            .collect();
        let dofs: Vec<Dof> = self
            .quantities
            .iter()
            .map(|q| q.resolved.degrees_of_freedom.clone())
            .collect();
        let combined = combine(&variances, &dofs, sensitivities, &self.covariances, work)?;
        let expanded = expand(&combined, coverage, quantiles, work)?;
        let mut diagnostics = self.diagnostics.clone();
        diagnostics.extend(combination_diagnostics(
            &combined,
            self.covariances.declared,
            work,
        )?);
        if let Coverage::Factor(k) = coverage {
            diagnostics.push(Diagnostic::CoverageFactorFixed {
                coverage_factor: k.clone(),
            });
        }
        if let Some(dominant) =
            self.dominant(&combined, &variances, sensitivities, coverage, work)?
        {
            diagnostics.push(dominant);
        }
        let mut budget = Vec::with_capacity(self.quantities.len());
        for (i, quantity) in self.quantities.iter().enumerate() {
            let missing = || GumError::internal("a budget line without its quantity");
            budget.push(BudgetEntry {
                estimate: quantity.estimate.clone(),
                variance: quantity.resolved.variance.clone(),
                standard_uncertainty: quantity.resolved.standard_uncertainty.clone(),
                degrees_of_freedom: quantity.resolved.degrees_of_freedom.clone(),
                sensitivity: sensitivities.get(i).cloned().ok_or_else(missing)?,
                contribution: combined.contributions.get(i).cloned().ok_or_else(missing)?,
                share: combined.shares.get(i).cloned().ok_or_else(missing)?,
            });
        }
        Ok(GumResult {
            combined,
            expanded,
            budget,
            diagnostics,
        })
    }
}

impl Prepared {
    /// `DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION`, for a model with u_c > 0.
    ///
    /// # The condition, from the sources
    ///
    /// EA-4/02 M:2022 S9.14: with `u_1(y)` the contribution of the dominant
    /// term and `u_R(y)² = Σ_(i>=2) u_i(y)²` that of the others, "as long as
    /// the ratio of the total uncertainty contribution `u_R(y)` of the
    /// non-dominant terms to the uncertainty contribution `u_1(y)` of the
    /// dominant term is not larger than 0,3", "the distribution of values
    /// that could reasonably be attributed to the measurand is essentially
    /// identical with the distribution resulting from the known dominant
    /// contribution", and k follows from that distribution (S9.6; S9.8, k =
    /// 1,65 for a rectangular one at 95 %). EURAMET cg-18 v4.0 B4 states the
    /// same condition, `u_R <= 0,3·u_1`, for "one Type B uncertainty
    /// component … whose distribution is not normal but, e.g., rectangular
    /// or triangular", with k = 1,65, 1,90 and 1,41 for the rectangular,
    /// triangular and U-shaped ones; GUM G.6.5 names the case (a dominant
    /// rectangular component) as one where the t-based k of G.6.4 "may lead
    /// to an unacceptable result" and must be "dealt with on an individual
    /// basis".
    ///
    /// # Read for correlated terms
    ///
    /// S9.14's argument is a convolution: Y = Y_1 + Y_R with Y_R independent
    /// of the dominant term Y_1 = c_1 X_1, so that Y has about Y_1's shape
    /// when u_R ≤ 0,3·u_1. When X_1 is correlated with other inputs, the rest
    /// R = Σ_(j≠1) c_j X_j is not independent of Y_1, and its spread is not
    /// what blurs Y_1's shape. Write R as its linear regression on Y_1 and a
    /// remainder uncorrelated with it: R = β·Y_1 + R⊥, with β = Cov(Y_1,
    /// R)/v_1 and v_1 = c_1² u_1². Then
    ///
    /// ```text
    /// Y = (1 + β)·Y_1 + R⊥,   (1 + β)·v_1 = v_1 + Cov(Y_1, R) = c_1 Σ_j c_j u(x_1, x_j) = g_1,
    /// ```
    ///
    /// g_1 being quantity 1's contribution of the budget (SPEC 4.3). So the
    /// dominant term, with its correlated partners' share folded in, is Y_1
    /// scaled by g_1/v_1 (the same shape, a scaled copy), of variance
    /// u_1'² = g_1²/v_1, and the rest is R⊥, of variance u_R'² = u_c² −
    /// g_1²/v_1 (u_c² = Var Y, and the two parts are uncorrelated). The
    /// criterion is S9.14's on these: u_R'² ≤ (3/10)²·u_1'². The quantity
    /// tested is the one whose u_1'² = g_i²/v_i is the largest (the input
    /// that explains the most of Var Y: g_i²/(v_i u_c²) is the squared
    /// correlation of Y with X_i). With no relationship g_i = v_i, so u_1'²
    /// is v_i, the quantity is the one of the largest contribution and u_R'²
    /// is the sum of the others: S9.14 to the letter. The reading takes the
    /// uncorrelated remainder as independent, which is what any
    /// first-order (covariance-only) statement of the inputs does; the
    /// declared relationships say nothing more of the joint distribution.
    /// u_R'² below zero (the positive-semidefinite tolerance of SPEC 4.1
    /// allows a tiny negative one) is taken as zero.
    ///
    /// The diagnostic is reported when the source of that quantity is
    /// rectangular, triangular or U-shaped (a custom divisor states no shape,
    /// and a normal, standard or Type A source is the case G.6.4 is for). The
    /// engine does not change k: the diagnostic reports the quantity, its
    /// share g_1/u_c², `u_R'²/u_1'²` and the distribution, and the caller
    /// states (from the calculation layer) the coverage factor that
    /// distribution has at the model's probability; the method decides, or
    /// runs Monte Carlo (SPEC 7).
    fn dominant(
        &self,
        combined: &Combined,
        variances: &[Exact],
        sensitivities: &[Exact],
        coverage: &Coverage,
        work: &mut Work,
    ) -> Result<Option<Diagnostic>, GumError> {
        let site = Site::Combination;
        let total = &combined.combined_variance;
        if !total.is_positive() {
            return Ok(None);
        }
        let correlated = self.covariances.declared > 0;
        let mut largest: Option<(usize, Exact)> = None;
        for (index, contribution) in combined.contributions.iter().enumerate() {
            let explained = if correlated {
                let (Some(variance), Some(sensitivity)) =
                    (variances.get(index), sensitivities.get(index))
                else {
                    return Err(GumError::internal("a contribution without its quantity"));
                };
                let own = sensitivity
                    .mul(sensitivity, work)
                    .and_then(|square| square.mul(variance, work))
                    .at(site)?;
                if !own.is_positive() {
                    continue;
                }
                contribution
                    .mul(contribution, work)
                    .and_then(|square| square.div(&own, work))
                    .at(site)?
            } else {
                contribution.clone()
            };
            let larger = match &largest {
                None => true,
                Some((_, best)) => explained.compare(best, work).at(site)?.is_gt(),
            };
            if larger {
                largest = Some((index, explained));
            }
        }
        let Some((index, dominant)) = largest else {
            return Ok(None);
        };
        let distribution = match self.quantities.get(index).map(|q| q.kind) {
            Some(kind @ ("rectangular" | "triangular" | "uShaped")) => kind,
            _ => return Ok(None),
        };
        if !dominant.is_positive() {
            return Ok(None);
        }
        let mut rest = total.sub(&dominant, work).at(site)?;
        if rest.is_negative() {
            rest = Exact::zero();
        }
        let limit = dominant
            .mul(
                &Exact::ratio(BigInt::from_u64(9), BigInt::from_u64(100), work).at(site)?,
                work,
            )
            .at(site)?;
        if rest.compare(&limit, work).at(site)?.is_gt() {
            return Ok(None);
        }
        let contribution = combined
            .contributions
            .get(index)
            .ok_or_else(|| GumError::internal("a contribution without its quantity"))?;
        Ok(Some(Diagnostic::DominantNonNormal {
            quantity: index,
            distribution,
            share: contribution.div(total, work).at(site)?,
            ratio_squared: rest.div(&dominant, work).at(site)?,
            coverage_probability: match coverage {
                Coverage::Probability(p, _) => Some(p.clone()),
                Coverage::Factor(_) => None,
            },
        }))
    }
}

/// `DIAG_ZERO_COMBINED_UNCERTAINTY`, `DIAG_DEGREES_OF_FREEDOM_CORRELATED`
/// (relationships declared and ν_eff computed by the relation, that is u_c
/// not zero) and `DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE` (the reported
/// ν_eff below 1).
pub(super) fn combination_diagnostics(
    combined: &Combined,
    declared: usize,
    work: &mut Work,
) -> Result<Vec<Diagnostic>, GumError> {
    let mut out = Vec::new();
    if combined.combined_variance.is_zero() {
        out.push(Diagnostic::ZeroCombinedUncertainty);
        return Ok(out);
    }
    if declared > 0 {
        out.push(Diagnostic::DegreesOfFreedomCorrelated);
    }
    if let Dof::Finite(nu) = &combined.effective_degrees_of_freedom {
        let below = nu
            .compare(&Exact::one(), work)
            .map_err(|error| GumError::Real {
                site: Site::Combination,
                error,
            })?
            .is_lt();
        if below {
            out.push(Diagnostic::EffectiveDegreesOfFreedomBelowOne {
                effective_degrees_of_freedom: nu.clone(),
            });
        }
    }
    Ok(out)
}

/// [`prepare`] then [`Prepared::finish`] (the tests' entry).
#[cfg(test)]
pub fn evaluate(
    quantities: &[Quantity],
    relationships: &[Relationship],
    sensitivities: &[Exact],
    coverage: &Coverage,
    quantiles: &impl Quantiles,
    work: &mut Work,
) -> Result<GumResult, GumError> {
    prepare(quantities, relationships, work)?.finish(sensitivities, coverage, quantiles, work)
}
