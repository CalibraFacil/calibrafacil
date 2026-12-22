//! The 1.0 engine: Monte Carlo in binary64 (SPEC.md, section 7), the method of
//! JCGM 101:2008 (GUM Supplement 1).
//!
//! ```text
//! philox        Philox4x32-10; draw d of input j in trial i is a pure function of (seed, i, j, d)
//! normal        the normal quantile, Wichura's AS 241 (PPND16)
//! distribution  the input distributions and their deviates; the multivariate Gaussian
//! program       the formula compiled to a flat binary64 program
//! model         a program and its samplers; one trial as a pure function
//! summary       mean, standard deviation, median, moments, coverage intervals (7.5 to 7.7)
//! procedure     the fixed and the adaptive procedure (7.2, 7.9) and the report
//! validation    the numerical tolerance (7.9.2) and the validation of clause 8
//! probability   the coverage probability as an exact rational
//! cost          the work of a run: trials times the weighted instructions and deviates of one
//! ```
//!
//! Nothing here reads a clock, an environment or an entropy source, and the
//! floating-point functions are the engine's own (`crate::binary64`),
//! so a run is the same on every platform: the same seed gives the same report
//! bit for bit, natively and compiled to WebAssembly.
//!
//! ## Using it
//!
//! ```text
//! let model = McModel::new(&formula_tree, &inputs)?;        // inputs: Vec<InputSpec>
//! let options = McOptions::adaptive(seed, Probability::from_decimal_f64(0.95)?);
//! let report = model.run(&options)?;                        // McReport
//! ```
//!
//! The formula tree is anything that implements [`FormulaTree`] (the shared
//! trait of `tree`: the 1.0 formula layer's `Formula` implements it, and
//! so does the engine's `FormulaAstNode`, through [`OwnedNode`]). The position
//! of an entry of `inputs` is the stream index `j` of the generator.
//!
//! ## Files that are not code
//!
//! * `normal/ppnd16_reference.py` and `.bin`: 100 000 quantiles of the normal
//!   distribution from mpmath (the test of AS 241);
//! * `philox/reference.py`: Philox in Python integers (the pinned draws);
//! * `examples_reference.py`: analytic and exact reference values for the
//!   worked examples of JCGM 101 clause 9 (scipy, mpmath);
//! * `thresholds.py`: the Kolmogorov-Smirnov and Anderson-Darling thresholds
//!   of the distribution tests;
//! * `probe/`: a program that runs the module natively and as `wasm32-wasip1`
//!   and compares the bits, with throughput timing.
//!
//! The worked examples run 10^6 trials and more: `cargo test --release` runs
//! the module's tests in seconds, the default profile in a minute or two.

pub mod cost;
mod distribution;
mod error;
mod model;
mod normal;
mod philox;
mod probability;
mod procedure;
mod program;
pub mod student;
mod summary;
mod validation;

pub use distribution::{Distribution, InputSpec};
pub use error::{FailureKind, McError, TrialFailure};
pub use model::{McModel, Workspace};
pub use normal::standard_normal_quantile;
pub use philox::{
    ROUNDS as PHILOX_ROUNDS, Stream, draw_bits, key_of_seed, philox4x32, uniform_at,
    uniform_of_bits,
};
pub use probability::Probability;
pub use procedure::{
    AdaptiveOptions, AdaptiveOutcome, DEFAULT_MINIMUM_BATCHES, DomainPolicy, FailureTally,
    FirstFailure, JointOutcome, MAX_JOINT_VALUES, MAX_TRIALS, MIN_BATCH_TRIALS, McOptions,
    McReport, Procedure, ProcedureOutcome, StabilizationEndpoints, StandardErrors, ToleranceBasis,
    run_fixed_joint,
};
pub use program::{BinaryOp, Fault, FormulaTree, Function, NodeView, Number, OwnedNode, Program};
pub use summary::Interval;
pub use validation::{
    GumInterval, IntervalKind, Validation, ValidationReport, ValidationRequest, Verdict,
    numerical_tolerance, order_statistic_standard_error, validate_gum_interval,
    validate_with_errors,
};

#[cfg(test)]
mod test_support;
#[cfg(test)]
mod tests;
