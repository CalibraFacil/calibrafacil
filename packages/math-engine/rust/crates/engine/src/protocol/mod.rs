//! The 1.0 engine's request layer: typed requests, a strict JSON reader, the
//! error model, diagnostics as data, canonical JSON and the two fingerprints
//! (SPEC.md, sections 5, 8, 9 and 10). `PROTOCOL.md` beside `SPEC.md` is the
//! contract of the schemas, the codes and the fingerprints this module
//! implements.
//!
//! The calculation layer calls three things:
//!
//! * [`decode_request`]: request bytes to a typed [`Request`], or the first
//!   error in document order;
//! * [`Calculator`], which it implements: a typed request to an [`Evaluated`]
//!   result or a [`ProtocolError`];
//! * [`handle`] (or [`respond`] for a request already read), which runs the
//!   whole call and returns the response text, fingerprints included.
//!
//! No `unsafe`, no float, no dependency, no recursion on the depth of the
//! input, no global state.

pub mod canon;
pub mod decimal;
pub mod decode;
pub mod diagnostic;
pub mod encode;
pub mod error;
pub mod fingerprint;
pub mod handle;
pub mod limits;
pub mod path;
mod reader;
pub mod request;
pub mod response;
mod syntax_tree;

#[cfg(test)]
pub(crate) mod tests;

pub use canon::{Canon, CanonError, canonical_json, cmp_utf16, to_json};
pub use decimal::Spelling as DecimalSpelling;
pub use decimal::{Decimal, DecimalFault, Spelling, scientific_string};
pub use decode::{decode_request, decode_request_scanned};
pub use diagnostic::{Diagnostic, DiagnosticCode, Severity};
pub use encode::{Build, error_json, info_json, success_json};
pub use error::{ErrorCode, Layer, Outcome, Param, Params, ProtocolError, render_message};
pub use fingerprint::{
    Fingerprints, input_canonical_json, input_fingerprint, joint_input_canonical_json,
    result_canonical_json, result_fingerprint, seal, sha256_hex, steps_input_canonical_json,
    steps_input_fingerprint,
};
pub use handle::{Calculator, handle, internal_error, respond};
pub use limits::{CONTRACT_VERSION, FormulaLimits, Limit};
pub use path::{field_path, index_path};
pub use request::{
    Bound, Coverage, CoverageFactorRequest, Deviation, Dof, DofRule, DominantCoverageFactorRequest,
    DominantDistribution, FitModel, FitPoint, FitRequest, FitX, FormulaCheckRequest,
    FormulaEvaluateRequest, FormulaEvaluateStepsRequest, JointOptions, JointRequest, Measurand,
    MetaValue, ModelOptions, ModelRequest, MonteCarlo, NormalQuantileRequest, Operation, Quantity,
    QuantityMeta, Relationship, RelationshipKind, Request, Step, StudentTCdfRequest,
    StudentTQuantileRequest, TypeARequest, TypeBRequest, Uncertainty, UncertaintyKind,
    WelchSatterthwaiteRequest, WelchTerm,
};
pub use response::{
    BudgetEntry, CdfResult, CoverageFactorResult, DominantCoverageFactorResult, EstimateResult,
    Evaluated, FitAt, FitFitted, FitObservation, FitParameter, FitPrediction, FitResult, FitStated,
    FormulaCheckResult, FormulaEvaluateResult, FormulaEvaluateStepsResult, Interval,
    JointMonteCarloResult, JointResult, McCheck, MeasurandResult, ModelResult, MonteCarloResult,
    QuantileResult, ResultBody, SecondOrderResult, StepOutcome, SyntaxNode, SyntaxOperator,
    SyntaxTree, TypeAResult, TypeBResult, WelchSatterthwaiteResult,
};
