//! The measurement model's uncertainty, in two steps.
//!
//! The sensitivities come from the formula layer, which needs the estimates,
//! and the estimate of a Type A quantity is the mean this layer computes. So
//! [`prepare`] resolves the sources and the relationships (and refuses what
//! is invalid in them) before the formula is evaluated, and
//! [`Prepared::finish`] takes the sensitivities and makes the result.
//! [`evaluate`] is both, for a caller that has the sensitivities already.

use crate::v1::real::{Exact, Work};

use super::combine::{Combined, Coverage, Expanded, Quantiles, combine, expand};
use super::diagnostic::Diagnostic;
use super::error::{GumError, Site};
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

/// [`prepare`] then [`Prepared::finish`].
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
