//! `statistics.welchSatterthwaite` (PROTOCOL 4.7): the combined variance
//! and ν_eff of signed terms `b_i = c_i·u_i` with optional correlations.
//!
//! It is the model's code, not a second implementation: term i becomes a
//! quantity of variance `b_i²` and sensitivity `sign(b_i)` (1 for a zero
//! term), and a correlation `r` a relationship of that kind. Then
//! `u(x_i, x_j) = r·sqrt(b_i² b_j²) = r·|b_i|·|b_j|` exactly (a perfect
//! square), `w_ij = sign(b_i) sign(b_j) r |b_i||b_j| = r b_i b_j`, `v_i =
//! b_i²`, and [`relate`] and [`combine`] do the rest, the positive
//! semidefinite decision over the non-zero terms included.

use crate::v1::real::{Exact, Work};

use super::combine::{Combined, combine};
use super::diagnostic::Diagnostic;
use super::error::{At, GumError, Site};
use super::model::combination_diagnostics;
use super::relation::{Relationship, RelationshipKind, relate};
use super::source::{Dof, check_dof};

/// A term: the signed `c_i·u_i` and its degrees of freedom.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Term {
    pub scaled_uncertainty: Exact,
    pub degrees_of_freedom: Dof,
}

/// A correlation between two terms (indices).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TermCorrelation {
    pub first: usize,
    pub second: usize,
    pub value: Exact,
}

/// The result.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WelchSatterthwaite {
    pub combined: Combined,
    pub diagnostics: Vec<Diagnostic>,
}

/// The combined variance and the effective degrees of freedom of the terms.
pub fn welch_satterthwaite(
    terms: &[Term],
    correlations: &[TermCorrelation],
    work: &mut Work,
) -> Result<WelchSatterthwaite, GumError> {
    let mut variances = Vec::with_capacity(terms.len());
    let mut signs = Vec::with_capacity(terms.len());
    let mut dofs = Vec::with_capacity(terms.len());
    for (i, term) in terms.iter().enumerate() {
        let site = Site::Quantity(i);
        check_dof(&term.degrees_of_freedom, site)?;
        let b = &term.scaled_uncertainty;
        variances.push(b.mul(b, work).at(site)?);
        signs.push(Exact::from_i64(if b.is_negative() { -1 } else { 1 }));
        dofs.push(term.degrees_of_freedom.clone());
    }
    let relationships: Vec<Relationship> = correlations
        .iter()
        .map(|c| Relationship {
            kind: RelationshipKind::Correlation,
            first: c.first,
            second: c.second,
            value: c.value.clone(),
        })
        .collect();
    let covariances = relate(&variances, &relationships, work)?;
    let combined = combine(&variances, &dofs, &signs, &covariances, work)?;
    let mut diagnostics = Vec::new();
    if covariances.declared > 0 {
        diagnostics.push(Diagnostic::CovarianceTermsIncluded {
            count: covariances.declared,
        });
    }
    diagnostics.extend(combination_diagnostics(
        &combined,
        covariances.declared,
        work,
    )?);
    Ok(WelchSatterthwaite {
        combined,
        diagnostics,
    })
}
