//! The uncertainty of the 1.0 engine (SPEC.md 4.1, 4.3, 5 and 10): from
//! the sources of the input quantities to the budget, on exact rationals and
//! the number layer's correctly rounded values only.
//!
//! # Layers
//!
//! - [`source`]: each source to its exact variance, its standard
//!   uncertainty and its degrees of freedom; the Type A summary
//!   (`uncertainty.typeA`) and the Type B one (`uncertainty.typeB`).
//! - [`relation`]: correlations and covariances to covariances, their
//!   bounds, and the matrix of correlations handed to [`psd`].
//! - [`psd`]: the decision that the matrix of correlations is positive
//!   semidefinite to within 10⁻³⁰, exactly or by enclosures refined until
//!   they decide, per connected component.
//! - [`combine`]: u_c², u_c, the contributions and shares, ν_eff (G.2b and
//!   its generalization to correlated inputs, in `O(N + P)`), k through
//!   [`Quantiles`], and U.
//! - [`model`]: the two steps of a model (sources and relationships before
//!   the formula is evaluated, the rest after), and the budget.
//! - [`welch`]: `statistics.welchSatterthwaite`, on the same code.
//! - [`error`], [`diagnostic`]: refusals and diagnostics, as data.
//!
//! Nothing here uses a float, a global, a thread-local, `unsafe`, or a
//! dependency beyond the standard library and `real`. Every loop is
//! bounded by the sizes of its input and charged to the [`Work`] budget of
//! the calculation.
//!
//! # Work (units of `real::work`; the default budget is 2^30 ≈ 1.07·10⁹)
//!
//! Measured by `tests/hostile.rs` on mixed sources (2 to 7 digits, Type A
//! series of 10, sensitivities of up to 6 digits), sources to budget:
//!
//! | model | units |
//! | --- | --- |
//! | 5 quantities, no relationship | 7.3·10⁴ |
//! | 256 quantities, no relationship | 4.2·10⁶ |
//! | 20 quantities, every pair related (r = 1, 0.5, 0.123456789) | 3.4·10⁶ to 4.3·10⁶ |
//! | 256 quantities, every pair related (32 640 relationships) | 9.0·10⁸ to 9.7·10⁸ |
//! | Type A, 10 000 observations of 17 digits | 7.3·10⁶ |
//!
//! For 256 quantities related in every pair the three parts are of one
//! size: the covariances (one correctly rounded `sqrt(u_i² u_j²)` per pair,
//! about 2.6·10⁸), the positive-semidefinite decision (4.0·10⁸ to 4.4·10⁸)
//! and the combination (about 2.5·10⁸). It passes, at 85 % to 90 % of the
//! budget; what the budget refuses is a dense component the enclosures
//! cannot decide (`psd.rs`: exactly singular, 128 quantities and more).
//!
//! [`Work`]: crate::real::Work

pub mod combine;
pub mod diagnostic;
pub mod error;
pub mod model;
pub mod psd;
pub mod relation;
pub mod source;
pub mod welch;

#[cfg(test)]
mod tests;

pub use combine::{
    Combined, Coverage, DofRule, Expanded, Quantiles, combine, coverage_dof, expand,
};
pub use diagnostic::{Diagnostic, Severity};
pub use error::{Field, GumError, Site};
pub use model::{BudgetEntry, GumResult, Prepared, Quantity, ResolvedQuantity, evaluate, prepare};
pub use psd::{Route, Verdict};
pub use relation::{Covariance, Covariances, Relationship, RelationshipKind, relate};
pub use source::{
    Bound, Dof, Resolved, Source, TypeASummary, TypeBSource, TypeBSummary, resolve_source,
};
pub use welch::{Term, TermCorrelation, WelchSatterthwaite, welch_satterthwaite};

use crate::real::{Exact, Work};

/// `uncertainty.typeA`.
pub fn type_a(observations: &[Exact], work: &mut Work) -> Result<TypeASummary, GumError> {
    source::type_a(observations, Site::Source, work)
}

/// `uncertainty.typeB`.
pub fn type_b(source: &TypeBSource, work: &mut Work) -> Result<TypeBSummary, GumError> {
    source::type_b(source, Site::Source, work)
}
