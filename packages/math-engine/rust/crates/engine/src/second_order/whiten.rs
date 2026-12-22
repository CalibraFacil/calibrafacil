//! Correlated inputs as independent ones: the directions of a factor of
//! their covariance matrix (SPEC 6).
//!
//! ## Why
//!
//! The second-order formula of `mod.rs` is derived for independent inputs.
//! For normally distributed inputs with covariance matrix `V`, GUM
//! Amendment 1:2026 (note 1 to 4.1.4) points to equation (H.10) of the GUM
//! for the estimate, `y2 = y + (1/2) sum_ij f_ij V_ij`. Write `V = L L^T`
//! and `X = x + L z` with `z` standard normal and independent: `f(X) =
//! f(x + L z)` is a function of independent normal inputs, to which the
//! formula applies exactly, with the derivatives taken along the columns
//! `l_k` of `L` (`f'(x)[l_k]`, `f''(x)[l_k, l_m]`, `f'''(x)[l_k, l_m, l_m]`)
//! and every kurtosis 3. The result depends on `V` only, not on the factor:
//! in the original coordinates it is
//!
//! ```text
//! y2 - y       = (1/2) tr(H V)                                 (H.10)
//! u2^2 - u_c^2 = (1/2) tr(H V H V) + sum_abcd g_a V_ab T_bcd V_cd
//! ```
//!
//! (`g`, `H`, `T` the first, second and third derivatives), which is what
//! Isserlis' theorem gives for jointly normal inputs, and reduces to the
//! note to GUM 5.1.2 when `V` is diagonal. A correlated input whose own
//! distribution is not normal is taken as normal here (its joint fourth
//! moments with its partners are not stated); the calculation layer names
//! such inputs.
//!
//! ## The factor, with its bounds
//!
//! `L` is the Cholesky factor, computed in the bounded arithmetic of
//! `bounded.rs` from the covariances read as the doubles nearest to their
//! exact values (with those roundings as their bounds), so that every
//! entry of the computed factor carries a proved bound on its distance to
//! the exact Cholesky factor, and the passes carry those bounds into every
//! figure. A pivot whose interval reaches zero is taken as at least zero
//! (`Bounded::at_least_zero`, then `sqrt`, ½-Hölder): exact for a matrix
//! that is positive semidefinite, which the stated matrix is to within the
//! engine's tolerance (SPEC 4.1: no eigenvalue of the correlation matrix
//! below −10⁻³⁰). So that the factored matrix is exactly positive
//! semidefinite, each variance on the diagonal is read as `V_jj (1 + 2·10⁻³⁰)`,
//! the difference being in its bound: the figures are enclosures for that
//! matrix, which differs from the stated one by less than the tolerance it
//! was accepted within, 24 orders of magnitude below the 6 digits written.
//! A pivot that is exactly zero leaves its column zero when the entries
//! below are exactly zero too (two inputs fully correlated, with exact
//! covariances); a column divided by a pivot whose interval reaches zero has
//! unbounded entries, and the assessment is then not reported (three or more
//! inputs nearly or exactly dependent with rounded covariances).
//!
//! ## Cost
//!
//! The factor of a group of `m` inputs takes `m^3/6 + O(m^2)` bounded
//! operations; [`work`] charges `m^3` units (a unit being a node of a scalar
//! pass, about the cost of one bounded operation), before anything is done.

use super::NORMAL_KURTOSIS;
use super::bounded::Bounded;
use super::error::Fail;
use super::passes::Direction;
use super::program::Program;

/// The relative allowance on each variance of the factored matrix (module
/// documentation): twice the tolerance of the positive-semidefinite
/// decision.
const DIAGONAL_ALLOWANCE: f64 = 2.0e-30;

/// The work of factoring a group of `members` inputs.
#[must_use]
pub(super) fn work(members: usize) -> u64 {
    let m = u64::try_from(members).unwrap_or(u64::MAX);
    m.saturating_mul(m).saturating_mul(m)
}

/// The directions of a group: `positions` are the inputs (in increasing
/// order), `covariance` their covariance matrix row by row (`m × m`, each
/// entry the double nearest to the exact covariance with its bound).
pub(super) fn directions(
    program: &Program,
    positions: &[usize],
    covariance: &[Bounded],
) -> Result<Vec<Direction>, Fail> {
    let m = positions.len();
    if covariance.len() != m.saturating_mul(m) {
        return Err(Fail::Internal("a covariance matrix of the wrong size"));
    }
    let cell = |row: usize, column: usize| -> Result<Bounded, Fail> {
        covariance
            .get(row.saturating_mul(m).saturating_add(column))
            .copied()
            .ok_or(Fail::Internal("a covariance out of range"))
    };
    let mut factor = vec![Bounded::exact(0.0); m.saturating_mul(m)];
    let at = |row: usize, column: usize| row.saturating_mul(m).saturating_add(column);
    for j in 0..m {
        let diagonal = cell(j, j)?;
        let mut pivot = Bounded {
            value: diagonal.value,
            bound: diagonal.bound + DIAGONAL_ALLOWANCE * diagonal.value.abs(),
        };
        for k in 0..j {
            let entry = *factor.get(at(j, k)).ok_or(Fail::Internal("factor"))?;
            pivot = pivot.minus(entry.times(entry));
        }
        let root = if pivot.is_exact_zero() {
            Bounded::exact(0.0)
        } else {
            pivot.at_least_zero().sqrt()
        };
        *factor.get_mut(at(j, j)).ok_or(Fail::Internal("factor"))? = root;
        for i in j.saturating_add(1)..m {
            let mut numerator = cell(i, j)?;
            for k in 0..j {
                let left = *factor.get(at(i, k)).ok_or(Fail::Internal("factor"))?;
                let right = *factor.get(at(j, k)).ok_or(Fail::Internal("factor"))?;
                numerator = numerator.minus(left.times(right));
            }
            let entry = if numerator.is_exact_zero() {
                Bounded::exact(0.0)
            } else if root.is_exact_zero() {
                Bounded::unknown(0.0)
            } else {
                numerator.over(root)
            };
            *factor.get_mut(at(i, j)).ok_or(Fail::Internal("factor"))? = entry;
        }
    }
    let mut found = Vec::with_capacity(m);
    for k in 0..m {
        let mut entries = Vec::new();
        for i in k..m {
            let entry = *factor.get(at(i, k)).ok_or(Fail::Internal("factor"))?;
            if !entry.is_exact_zero() {
                let position = *positions.get(i).ok_or(Fail::Internal("position"))?;
                entries.push((position, entry));
            }
        }
        if entries.is_empty() {
            continue;
        }
        let support = program.support(entries.iter().map(|(position, _)| *position));
        found.push(Direction {
            entries,
            support,
            kurtosis: NORMAL_KURTOSIS,
        });
    }
    Ok(found)
}
