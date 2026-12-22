//! Diagnostics as data (SPEC.md, section 5): a stable code, a severity and
//! parameters. The sentence a person reads is rendered by the caller; the
//! engine's own rendering here is a convenience and is never hashed.

use super::error::{Param, Params};

/// How much a diagnostic asks of the reader.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Severity {
    /// A fact of how the result was obtained.
    Info,
    /// A condition under which the result needs a second look.
    Warning,
}

impl Severity {
    /// `"info"` or `"warning"`.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Severity::Info => "info",
            Severity::Warning => "warning",
        }
    }
}

macro_rules! diagnostic_codes {
    ($($variant:ident, $text:literal, $severity:ident;)*) => {
        /// Every diagnostic code of the 1.0 engine. The severity belongs to the code.
        #[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
        pub enum DiagnosticCode {
            $($variant,)*
        }

        impl DiagnosticCode {
            /// Every code, in the order of the table in `PROTOCOL.md`.
            pub const ALL: &'static [DiagnosticCode] = &[$(DiagnosticCode::$variant,)*];

            /// The code as it is written in a response: `DIAG_…`.
            #[must_use]
            pub const fn as_str(self) -> &'static str {
                match self {
                    $(DiagnosticCode::$variant => $text,)*
                }
            }

            /// The severity of the code.
            #[must_use]
            pub const fn severity(self) -> Severity {
                match self {
                    $(DiagnosticCode::$variant => Severity::$severity,)*
                }
            }

            /// The code whose text is `text`.
            #[must_use]
            pub fn from_text(text: &str) -> Option<DiagnosticCode> {
                match text {
                    $($text => Some(DiagnosticCode::$variant),)*
                    _ => None,
                }
            }
        }
    };
}

diagnostic_codes! {
    ZeroCombinedUncertainty, "DIAG_ZERO_COMBINED_UNCERTAINTY", Warning;
    EffectiveDegreesOfFreedomBelowOne, "DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE", Warning;
    ExplicitSensitivity, "DIAG_EXPLICIT_SENSITIVITY", Info;
    NonSmoothModel, "DIAG_NON_SMOOTH_MODEL", Warning;
    CovarianceTermsIncluded, "DIAG_COVARIANCE_TERMS_INCLUDED", Info;
    DegreesOfFreedomCorrelated, "DIAG_DEGREES_OF_FREEDOM_CORRELATED", Info;
    CoverageFactorFixed, "DIAG_COVERAGE_FACTOR_FIXED", Info;
    TypeAEstimateGiven, "DIAG_TYPE_A_ESTIMATE_GIVEN", Info;
    DominantNonNormalContribution, "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION", Warning;
    SecondOrderSignificant, "DIAG_SECOND_ORDER_SIGNIFICANT", Warning;
    SecondOrderNearDomainEdge, "DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE", Warning;
    SecondOrderCorrelatedInputs, "DIAG_SECOND_ORDER_CORRELATED_INPUTS", Info;
    SecondOrderKurtosisAssumed, "DIAG_SECOND_ORDER_KURTOSIS_ASSUMED", Info;
    SecondOrderUnavailable, "DIAG_SECOND_ORDER_UNAVAILABLE", Info;
    SecondOrderQuantitiesLeftOut, "DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT", Info;
    SecondOrderVarianceNegative, "DIAG_SECOND_ORDER_VARIANCE_NEGATIVE", Warning;
    SecondOrderRatioUndefined, "DIAG_SECOND_ORDER_RATIO_UNDEFINED", Info;
    MonteCarloNotValidated, "DIAG_MONTE_CARLO_NOT_VALIDATED", Warning;
    MonteCarloValidationInconclusive, "DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE", Warning;
    MonteCarloNotStabilized, "DIAG_MONTE_CARLO_NOT_STABILIZED", Warning;
    MonteCarloMomentsUndefined, "DIAG_MONTE_CARLO_MOMENTS_UNDEFINED", Info;
    MonteCarloUndefinedDraws, "DIAG_MONTE_CARLO_UNDEFINED_DRAWS", Warning;
    MonteCarloUnavailable, "DIAG_MONTE_CARLO_UNAVAILABLE", Warning;
    MonteCarloNormalMarginals, "DIAG_MONTE_CARLO_NORMAL_MARGINALS", Warning;
    FitSharedDegreesOfFreedom, "DIAG_FIT_SHARED_DEGREES_OF_FREEDOM", Warning;
    FitQuantitiesOmitted, "DIAG_FIT_QUANTITIES_OMITTED", Info;
}

/// One diagnostic of a result.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Diagnostic {
    pub code: DiagnosticCode,
    pub params: Params,
}

impl Diagnostic {
    /// A diagnostic with the parameters its code defines.
    #[must_use]
    pub fn new(code: DiagnosticCode, params: Params) -> Diagnostic {
        Diagnostic { code, params }
    }

    /// The severity of the code.
    #[must_use]
    pub fn severity(&self) -> Severity {
        self.code.severity()
    }

    /// An English rendering of the diagnostic, for a log. A caller that shows
    /// a person a sentence renders it from the code and the parameters.
    #[must_use]
    pub fn render(&self) -> String {
        let mut out = self.code.as_str().to_owned();
        for (name, value) in self.params.entries() {
            out.push(' ');
            out.push_str(name);
            out.push('=');
            match value {
                Param::Text(text) => out.push_str(text),
                Param::List(items) => out.push_str(&items.join(",")),
                Param::Flag(flag) => out.push_str(if *flag { "true" } else { "false" }),
            }
        }
        out
    }
}
