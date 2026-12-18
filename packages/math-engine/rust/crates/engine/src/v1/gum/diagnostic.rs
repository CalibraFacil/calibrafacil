//! The diagnostics of this layer (PROTOCOL.md, section 7), as data.
//!
//! A diagnostic is a code, its severity (which the code determines) and its
//! parameters. No sentence is made here: the protocol layer writes the
//! parameters as text and renders a message from them.

use crate::v1::real::Exact;

/// The severity a code has.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Severity {
    /// A fact of how the result was obtained.
    Info,
    /// A condition under which the result needs a second look.
    Warning,
}

/// A diagnostic of the uncertainty layer.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Diagnostic {
    /// `DIAG_ZERO_COMBINED_UNCERTAINTY`: u_c = 0 (SPEC 4.3).
    ZeroCombinedUncertainty,
    /// `DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE`: the reported ν_eff
    /// (RN34) is below 1.
    EffectiveDegreesOfFreedomBelowOne { effective_degrees_of_freedom: Exact },
    /// `DIAG_COVARIANCE_TERMS_INCLUDED`: relationships were declared and
    /// entered u_c²; `count` is how many.
    CovarianceTermsIncluded { count: usize },
    /// `DIAG_DEGREES_OF_FREEDOM_CORRELATED`: ν_eff is the generalization of
    /// Welch–Satterthwaite to correlated inputs.
    DegreesOfFreedomCorrelated,
    /// `DIAG_COVERAGE_FACTOR_FIXED`: k is the model's own.
    CoverageFactorFixed { coverage_factor: Exact },
    /// `DIAG_TYPE_A_ESTIMATE_GIVEN`: a Type A quantity carries an estimate
    /// of its own instead of its mean.
    TypeAEstimateGiven { quantity: usize },
}

impl Diagnostic {
    /// The stable code.
    #[must_use]
    pub fn code(&self) -> &'static str {
        match self {
            Diagnostic::ZeroCombinedUncertainty => "DIAG_ZERO_COMBINED_UNCERTAINTY",
            Diagnostic::EffectiveDegreesOfFreedomBelowOne { .. } => {
                "DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE"
            }
            Diagnostic::CovarianceTermsIncluded { .. } => "DIAG_COVARIANCE_TERMS_INCLUDED",
            Diagnostic::DegreesOfFreedomCorrelated => "DIAG_DEGREES_OF_FREEDOM_CORRELATED",
            Diagnostic::CoverageFactorFixed { .. } => "DIAG_COVERAGE_FACTOR_FIXED",
            Diagnostic::TypeAEstimateGiven { .. } => "DIAG_TYPE_A_ESTIMATE_GIVEN",
        }
    }

    /// The severity of the code (PROTOCOL 7).
    #[must_use]
    pub fn severity(&self) -> Severity {
        match self {
            Diagnostic::ZeroCombinedUncertainty
            | Diagnostic::EffectiveDegreesOfFreedomBelowOne { .. } => Severity::Warning,
            Diagnostic::CovarianceTermsIncluded { .. }
            | Diagnostic::DegreesOfFreedomCorrelated
            | Diagnostic::CoverageFactorFixed { .. }
            | Diagnostic::TypeAEstimateGiven { .. } => Severity::Info,
        }
    }
}
