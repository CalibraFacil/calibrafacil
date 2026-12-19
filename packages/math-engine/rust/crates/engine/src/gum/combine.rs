//! The combination of SPEC 4.3: u_c², u_c, the budget, ν_eff, k and U.
//!
//! # u_c² and the contributions
//!
//! With `V` the covariance matrix (variances on the diagonal, the
//! covariances of `relation.rs` off it) and `c` the sensitivities,
//! `u_c² = Σ_i Σ_j c_i c_j V_ij`. Writing `v_i = c_i² u_i²` and
//! `w_ij = c_i c_j u(x_i, x_j)` (both exact), the contribution of quantity i
//! is `c_i Σ_j c_j V_ij = v_i + Σ_{j≠i} w_ij`, and `u_c² = Σ_i
//! contribution_i`: the same rational, summed by rows. With correlations a
//! contribution can be negative; the shares `contribution_i / u_c²` still
//! sum to exactly 1, being exact quotients of terms that sum to `u_c²`.
//!
//! # ν_eff
//!
//! SPEC 4.3 writes the denominator of the generalized Welch–Satterthwaite
//! relation (Castrup 2010, Eq. 46) as four sums, the last of them triple:
//!
//! `D = Σ_i v_i²/ν_i + Σ_{i<j} w_ij² (1/ν_i + 1/ν_j + 1/(2ν_iν_j))
//!    + 2 Σ_{i<j} w_ij (v_i/ν_i + v_j/ν_j) + 2 Σ_i (1/ν_i) Σ_{j<k; j,k≠i} w_ij w_ik`.
//!
//! Expanding the square of a contribution, `contribution_i² = v_i² + 2 v_i
//! Σ_{j≠i} w_ij + Σ_{j≠i} w_ij² + 2 Σ_{j<k; j,k≠i} w_ij w_ik`, so dividing by
//! ν_i and summing over i gives, term by term, the first sum, the
//! `1/ν_i + 1/ν_j` part of the second, the third and the fourth. Hence
//!
//! `D = Σ_i contribution_i² / ν_i + ½ Σ_{i<j} w_ij² / (ν_i ν_j)`,
//!
//! the same rational with no triple sum. A term with ν = ∞ is zero and is
//! not computed. With every `w_ij = 0` the contributions are the `v_i` and
//! `D` is G.2b's `Σ v_i²/ν_i`. `D >= 0` always; `D = 0` (every ν infinite,
//! or every finite one attached to a zero contribution) gives ν_eff = ∞.
//! Otherwise ν_eff = `(u_c²)² / D` exactly, reported as RN34.
//!
//! # Cost
//!
//! With `N` quantities and `P` non-zero covariances: `O(N + P)` exact
//! operations (about three per quantity for v_i and the share, two per
//! covariance for w_ij and two for the row sums, three per covariance whose
//! two degrees of freedom are finite and two per quantity for `D`). Uniform
//! in N³ terms, it follows the number of non-zero `w_ij`.

use std::cmp::Ordering;

use crate::bigint::BigInt;
use crate::real::{self, Exact, RealError, Work};

use super::error::{At, Field, GumError, Site};
use super::relation::Covariances;
use super::source::Dof;

/// The coverage factor, from the statistics layer: the two-sided Student's
/// t quantile at coverage probability `p` and `nu` degrees of freedom, or the
/// normal quantile when `nu` is `None` (infinite), RN34.
pub trait Quantiles {
    fn coverage_factor(
        &self,
        p: &Exact,
        nu: Option<&Exact>,
        work: &mut Work,
    ) -> Result<Exact, RealError>;
}

/// The degrees of freedom the coverage factor is taken at (SPEC 4.3).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DofRule {
    /// The reported ν_eff truncated to the next lower integer; below 1 it
    /// is refused ([`GumError::DegreesOfFreedomBelowOne`]).
    Truncated,
    /// The reported ν_eff itself.
    Fractional,
}

/// How a model states its coverage: exactly one of the two (SPEC 4.3).
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Coverage {
    /// The coverage probability, strictly between 0 and 1, and the rule for
    /// the degrees of freedom.
    Probability(Exact, DofRule),
    /// The coverage factor the model fixes, above 0, used as given.
    Factor(Exact),
}

/// u_c², u_c, the contributions, the shares and ν_eff.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Combined {
    /// u_c², exact.
    pub combined_variance: Exact,
    /// `sqrt(u_c²)`: exact for a perfect square, RN34 otherwise.
    pub combined_standard_uncertainty: Exact,
    /// RN34 of ν_eff, or infinite.
    pub effective_degrees_of_freedom: Dof,
    /// ν_eff, exact, or infinite.
    pub effective_degrees_of_freedom_exact: Dof,
    /// `c_i Σ_j c_j u(x_i, x_j)`, exact.
    pub contributions: Vec<Exact>,
    /// `contribution_i / u_c²`, exact; `None` when u_c² = 0.
    pub shares: Vec<Option<Exact>>,
}

/// k, p and U.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Expanded {
    pub coverage_factor: Exact,
    /// Absent when the model fixes k.
    pub coverage_probability: Option<Exact>,
    /// The degrees of freedom k was taken at: the reported ν_eff, or its
    /// integer part under the truncated rule. Absent when the model fixes k.
    pub coverage_degrees_of_freedom: Option<Dof>,
    /// `RN34(k · u_c)`.
    pub expanded_uncertainty: Exact,
}

fn length(expected: usize, found: usize) -> Result<(), GumError> {
    if expected == found {
        Ok(())
    } else {
        Err(GumError::LengthMismatch { expected, found })
    }
}

fn add_to(slot: Option<&mut Exact>, w: &Exact, work: &mut Work) -> Result<(), GumError> {
    let slot = slot.ok_or(GumError::internal("a covariance beyond the quantities"))?;
    *slot = slot.add(w, work).at(Site::Combination)?;
    Ok(())
}

/// Combines the variances, degrees of freedom and covariances of the
/// quantities with their sensitivities.
pub fn combine(
    variances: &[Exact],
    dofs: &[Dof],
    sensitivities: &[Exact],
    covariances: &Covariances,
    work: &mut Work,
) -> Result<Combined, GumError> {
    let site = Site::Combination;
    let n = variances.len();
    length(n, dofs.len())?;
    length(n, sensitivities.len())?;
    length(n, covariances.quantities)?;
    // v_i = c_i² u_i².
    let mut contributions = Vec::with_capacity(n);
    for (c, v) in sensitivities.iter().zip(variances) {
        let term = if c.is_zero() || v.is_zero() {
            Exact::zero()
        } else {
            c.mul(c, work).at(site)?.mul(v, work).at(site)?
        };
        contributions.push(term);
    }
    // w_ij = c_i c_j u(x_i, x_j), added to both rows.
    let mut cross: Vec<(usize, usize, Exact)> = Vec::new();
    for cov in &covariances.entries {
        let ci = sensitivities
            .get(cov.first)
            .ok_or(GumError::internal("a covariance beyond the quantities"))?;
        let cj = sensitivities
            .get(cov.second)
            .ok_or(GumError::internal("a covariance beyond the quantities"))?;
        if ci.is_zero() || cj.is_zero() || cov.value.is_zero() {
            work.charge(1).at(site)?;
            continue;
        }
        let w = ci.mul(cj, work).at(site)?.mul(&cov.value, work).at(site)?;
        add_to(contributions.get_mut(cov.first), &w, work)?;
        add_to(contributions.get_mut(cov.second), &w, work)?;
        cross.push((cov.first, cov.second, w));
    }
    let mut combined_variance = Exact::zero();
    for contribution in &contributions {
        combined_variance = combined_variance.add(contribution, work).at(site)?;
    }
    if combined_variance.is_negative() {
        let quantity = contributions
            .iter()
            .position(Exact::is_negative)
            .ok_or(GumError::internal("a negative sum of non-negative terms"))?;
        return Err(GumError::NegativeCombinedVariance { quantity });
    }
    let combined_standard_uncertainty = super::source::root(&combined_variance, site, work)?;
    let (exact_nu, rounded_nu, shares) = if combined_variance.is_zero() {
        (Dof::Infinite, Dof::Infinite, vec![None; n])
    } else {
        let exact_nu =
            effective_degrees_of_freedom(&combined_variance, &contributions, &cross, dofs, work)?;
        let rounded_nu = match &exact_nu {
            Dof::Finite(x) => Dof::Finite(
                real::round_exact(x, work)
                    .at(site)?
                    .to_exact(work)
                    .at(site)?,
            ),
            Dof::Infinite => Dof::Infinite,
        };
        let mut shares = Vec::with_capacity(n);
        for contribution in &contributions {
            shares.push(Some(contribution.div(&combined_variance, work).at(site)?));
        }
        (exact_nu, rounded_nu, shares)
    };
    Ok(Combined {
        combined_variance,
        combined_standard_uncertainty,
        effective_degrees_of_freedom: rounded_nu,
        effective_degrees_of_freedom_exact: exact_nu,
        contributions,
        shares,
    })
}

/// `(u_c²)² / D`, `D = Σ_i contribution_i²/ν_i + ½ Σ_{i<j} w_ij²/(ν_i ν_j)`.
fn effective_degrees_of_freedom(
    combined_variance: &Exact,
    contributions: &[Exact],
    cross: &[(usize, usize, Exact)],
    dofs: &[Dof],
    work: &mut Work,
) -> Result<Dof, GumError> {
    let site = Site::Combination;
    let mut denominator = Exact::zero();
    for (contribution, dof) in contributions.iter().zip(dofs) {
        let Dof::Finite(nu) = dof else {
            work.charge(1).at(site)?;
            continue;
        };
        if contribution.is_zero() {
            continue;
        }
        let square = contribution.mul(contribution, work).at(site)?;
        denominator = denominator
            .add(&square.div(nu, work).at(site)?, work)
            .at(site)?;
    }
    let mut pairs = Exact::zero();
    for (i, j, w) in cross {
        let (Some(Dof::Finite(nu_i)), Some(Dof::Finite(nu_j))) = (dofs.get(*i), dofs.get(*j))
        else {
            work.charge(1).at(site)?;
            continue;
        };
        let square = w.mul(w, work).at(site)?;
        let term = square.div(&nu_i.mul(nu_j, work).at(site)?, work).at(site)?;
        pairs = pairs.add(&term, work).at(site)?;
    }
    if !pairs.is_zero() {
        let half = Exact::ratio(BigInt::one(), BigInt::from_u64(2), work).at(site)?;
        denominator = denominator
            .add(&pairs.mul(&half, work).at(site)?, work)
            .at(site)?;
    }
    if denominator.is_zero() {
        return Ok(Dof::Infinite);
    }
    let numerator = combined_variance.mul(combined_variance, work).at(site)?;
    Ok(Dof::Finite(numerator.div(&denominator, work).at(site)?))
}

/// The coverage factor (at the reported ν_eff) and `U = RN34(k · u_c)`.
pub fn expand(
    combined: &Combined,
    coverage: &Coverage,
    quantiles: &impl Quantiles,
    work: &mut Work,
) -> Result<Expanded, GumError> {
    let site = Site::Coverage;
    let (coverage_factor, coverage_probability, coverage_degrees_of_freedom) = match coverage {
        Coverage::Factor(k) => {
            if !k.is_positive() {
                return Err(GumError::NotPositive {
                    site,
                    field: Field::CoverageFactor,
                });
            }
            (k.clone(), None, None)
        }
        Coverage::Probability(p, rule) => {
            let inside =
                p.is_positive() && p.compare(&Exact::one(), work).at(site)? == Ordering::Less;
            if !inside {
                return Err(GumError::InvalidProbability);
            }
            let nu = coverage_dof(&combined.effective_degrees_of_freedom, *rule, work)?;
            (
                quantiles.coverage_factor(p, nu.finite(), work).at(site)?,
                Some(p.clone()),
                Some(nu),
            )
        }
    };
    let product = coverage_factor
        .mul(&combined.combined_standard_uncertainty, work)
        .at(site)?;
    let expanded_uncertainty = real::round_exact(&product, work)
        .at(site)?
        .to_exact(work)
        .at(site)?;
    Ok(Expanded {
        coverage_factor,
        coverage_probability,
        coverage_degrees_of_freedom,
        expanded_uncertainty,
    })
}

/// The degrees of freedom of the coverage factor under `rule`, from the
/// reported ν (RN34 of the exact ν_eff, or infinite).
///
/// The truncated rule is EA-4/02 M:2022 E2 c) ("If ν_eff is not an integer,
/// which will usually be the case, truncate ν_eff to the next lower
/// integer"), NIT-DICLA-021 E.2 c) and the second choice of GUM G.6.4. It
/// truncates the value the result reports, so that a reader who truncates
/// the printed ν_eff finds the same integer. Infinite stays infinite. Below
/// 1 there is no lower integer in any t table (EA-4/02 Table E.1 and GUM
/// Table G.2 start at 1, and a spreadsheet's `TINV` refuses ν < 1); taking 1
/// instead would understate k, since k grows as ν falls below 1, so the
/// rule refuses: [`GumError::DegreesOfFreedomBelowOne`].
pub fn coverage_dof(reported: &Dof, rule: DofRule, work: &mut Work) -> Result<Dof, GumError> {
    let site = Site::Coverage;
    match (rule, reported) {
        (DofRule::Fractional, _) | (DofRule::Truncated, Dof::Infinite) => Ok(reported.clone()),
        (DofRule::Truncated, Dof::Finite(nu)) => {
            let truncated = nu.floor(work).at(site)?;
            if truncated.compare(&Exact::one(), work).at(site)? == Ordering::Less {
                return Err(GumError::DegreesOfFreedomBelowOne {
                    degrees_of_freedom: nu.clone(),
                });
            }
            Ok(Dof::Finite(truncated))
        }
    }
}
