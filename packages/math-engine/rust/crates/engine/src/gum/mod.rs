//! Port of `src/gum/`: the statistics (`statistics.ts`) and the
//! positive-semidefiniteness test of a correlation matrix (`psd.ts`).
//!
//! The typed entries the rest of the engine calls are re-exported here.

#[cfg(feature = "wave-model")]
pub mod measurement;
pub mod psd;
pub mod statistics;

pub use psd::{CorrelationMatrixDefect, correlation_matrix_defect};
pub use statistics::{
    coverage_factor_for_probability, generalized_welch_satterthwaite_degrees_of_freedom,
    student_t_quantile, welch_satterthwaite_degrees_of_freedom,
};
