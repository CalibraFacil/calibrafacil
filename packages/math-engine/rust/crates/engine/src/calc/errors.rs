//! Every error of every layer as the one error of PROTOCOL.md section 6: a
//! code, the path of the request field it is about, and the parameters of the
//! table.
//!
//! # Paths
//!
//! | error | path |
//! | --- | --- |
//! | reading a formula, evaluating it (its value) | `input.formula` (`input.steps[i].formula` for a step) |
//! | `ERR_UNKNOWN_IDENTIFIER` | the formula |
//! | `ERR_UNUSED_QUANTITY` | the quantity (`input.quantities.x`; for `formula.evaluate`, `input.values.x`) |
//! | `ERR_DERIVATIVE_UNDEFINED`, `ERR_NON_DIFFERENTIABLE_MODEL` | the quantity |
//! | a source (its variance, its half-width, its Type A summary) | the quantity, or the field of the source when one is named (`…uncertainty.limits` for the half-width of two limits) |
//! | `ERR_INVALID_COVARIANCE` | the relationship, `input.relationships[i]` |
//! | `ERR_COVARIANCE_NOT_PSD` | `input.relationships` (`input.correlations` for `statistics.welchSatterthwaite`) |
//! | the combination (u_c², the contributions, ν_eff) | `input` |
//! | the coverage factor and U | `input.coverageProbability`, or `input.coverageFactor` when the model fixes k; a coverage factor out of the range of SPEC 2.2 (ν_eff too small) at `input` |
//! | a statistics operation | the input it is computed from (`input.coverageProbability`, `input.cumulativeProbability`, `input.t`) |
//! | `ERR_WORK_EXCEEDED`, `ERR_ROUNDING_UNDECIDED`, `ERR_RESULT_RANGE` | where the calculation was when it happened, by the rows above |
//!
//! `ERR_INTERNAL` is only what a layer reports as a broken invariant of its
//! own (or this layer's); every other error has its code.

use crate::formula::{EvalError, FormulaError};
use crate::gum::{Diagnostic as GumDiagnostic, Field, GumError, Site};
use crate::protocol::{
    Diagnostic, DiagnosticCode, ErrorCode, Params, ProtocolError, field_path, index_path,
    internal_error,
};
use crate::real::{Exact, RealError, Work};

/// The work the two convolution figures of the dominant-contribution
/// diagnostic may take (SPEC 5): 2^28 units, about a quarter of a second
/// natively. The rectangular and triangular cases take a few million; the
/// U-shaped one about 6·10^7 at a rest of a twentieth of the dominant part
/// or more, and more as the rest shrinks (`stats::convolution`).
const DOMINANT_WORK_LIMIT: u64 = 1 << 28;

/// The code whose text a layer gives, or `ERR_INTERNAL` for a code the
/// protocol does not have.
fn code_of(text: &str) -> Option<ErrorCode> {
    ErrorCode::from_text(text)
}

fn params_of(pairs: Vec<(&'static str, String)>) -> Params {
    pairs
        .into_iter()
        .fold(Params::new(), |params, (name, value)| {
            params.text(name, value)
        })
}

/// The text of a value named in an error, under a budget of its own: an error
/// found when the request's budget is spent still names its argument. A value
/// is below 2^16384 in both parts, so this is bounded.
fn argument_text(value: &Exact) -> String {
    let mut work = Work::new(u64::MAX);
    crate::real::to_text(value, &mut work).unwrap_or_else(|_| "?".to_owned())
}

/// An error of the number layer, about the field at `path`.
pub fn real_error(error: &RealError, path: &str) -> ProtocolError {
    match error {
        RealError::Domain {
            function,
            arguments,
        } => ProtocolError::new(
            ErrorCode::Domain,
            path,
            Params::new().text("function", function.name()).text(
                "argument",
                arguments.first().map(argument_text).unwrap_or_default(),
            ),
        ),
        RealError::DivisionByZero { .. } => {
            ProtocolError::new(ErrorCode::DivisionByZero, path, Params::new())
        }
        RealError::RoundingUndecided { function, .. } => ProtocolError::new(
            ErrorCode::RoundingUndecided,
            path,
            Params::new().text("function", function.name()),
        ),
        RealError::ResultRange { .. } | RealError::ValueSize { .. } => {
            ProtocolError::new(ErrorCode::ResultRange, path, Params::new())
        }
        RealError::WorkExceeded { .. } => {
            ProtocolError::new(ErrorCode::WorkExceeded, path, Params::new())
        }
        RealError::NumberSyntax { .. } | RealError::NumberLimit { .. } => {
            internal_error("calc.numberText")
        }
        RealError::Internal { what } => internal_error(what),
    }
}

/// A formula that is not read: its own code, at `path`.
pub fn formula_error(error: &FormulaError, path: &str) -> ProtocolError {
    match error {
        FormulaError::Internal { site } => internal_error(site),
        other => match code_of(other.code()) {
            Some(code) => ProtocolError::new(code, path, params_of(other.params())),
            None => internal_error("calc.formulaCode"),
        },
    }
}

/// An error of evaluating or differentiating a formula. `formula_path` is the
/// formula's field; `quantity_path` gives the field of a quantity by its
/// symbol.
pub fn eval_error(
    error: &EvalError,
    formula_path: &str,
    quantity_path: &dyn Fn(&str) -> String,
) -> ProtocolError {
    match error {
        EvalError::DerivativeUndefined { quantity, .. }
        | EvalError::NonDifferentiable { quantity, .. } => match code_of(error.code()) {
            Some(code) => {
                ProtocolError::new(code, quantity_path(quantity), params_of(error.params()))
            }
            None => internal_error("calc.evalCode"),
        },
        EvalError::Real(inner) => real_error(inner, formula_path),
        other => match code_of(other.code()) {
            Some(code) => ProtocolError::new(code, formula_path, params_of(other.params())),
            None => internal_error("calc.evalCode"),
        },
    }
}

/// Where the fields of the uncertainty layer's sites are in the request.
#[derive(Clone, Copy, Debug)]
pub enum Base<'a> {
    /// `model.evaluate`: `input.quantities.<symbol>`, the relationships, the
    /// coverage (`true` when the model fixes k).
    Model {
        symbols: &'a [String],
        fixed_factor: bool,
        /// The index in the request of each relationship the uncertainty
        /// layer was given (a joint evaluation gives each measurand those
        /// between its own quantities).
        relationships: &'a [usize],
    },
    /// `uncertainty.typeA` and `uncertainty.typeB`: the source is `input`.
    Source,
    /// `statistics.welchSatterthwaite`: `input.terms.<symbol>`, `input.correlations`.
    Terms { symbols: &'a [String] },
}

impl Base<'_> {
    fn symbol(&self, index: usize) -> String {
        match self {
            Base::Model { symbols, .. } | Base::Terms { symbols } => {
                symbols.get(index).cloned().unwrap_or_default()
            }
            Base::Source => String::new(),
        }
    }

    fn quantity(&self, index: usize) -> String {
        match self {
            Base::Model { symbols, .. } => field_path(
                "input.quantities",
                symbols.get(index).map_or("", String::as_str),
            ),
            Base::Terms { symbols } => {
                field_path("input.terms", symbols.get(index).map_or("", String::as_str))
            }
            Base::Source => "input".to_owned(),
        }
    }

    /// The object the fields of a source are in.
    fn source(&self, site: Site) -> String {
        match (self, site) {
            (Base::Model { .. }, Site::Quantity(index)) => {
                field_path(&self.quantity(index), "uncertainty")
            }
            _ => "input".to_owned(),
        }
    }

    fn relationships(&self) -> &'static str {
        match self {
            Base::Terms { .. } => "input.correlations",
            _ => "input.relationships",
        }
    }

    fn coverage(&self) -> &'static str {
        match self {
            Base::Model {
                fixed_factor: true, ..
            } => "input.coverageFactor",
            _ => "input.coverageProbability",
        }
    }

    /// The path of a site.
    pub fn site(&self, site: Site) -> String {
        match site {
            Site::Source => "input".to_owned(),
            Site::Quantity(index) => self.quantity(index),
            Site::Relationship(index) => {
                let index = match self {
                    Base::Model { relationships, .. } => {
                        relationships.get(index).copied().unwrap_or(index)
                    }
                    _ => index,
                };
                index_path(self.relationships(), index)
            }
            Site::Correlations => self.relationships().to_owned(),
            Site::Combination => "input".to_owned(),
            Site::Coverage => self.coverage().to_owned(),
        }
    }

    fn field(&self, site: Site, field: Field) -> String {
        match (field, site) {
            (Field::CoverageFactor, _) => "input.coverageFactor".to_owned(),
            (Field::DegreesOfFreedom, Site::Quantity(index)) => {
                field_path(&self.quantity(index), "degreesOfFreedom")
            }
            (Field::DegreesOfFreedom, _) => "input.degreesOfFreedom".to_owned(),
            (other, _) => field_path(&self.source(site), other.name()),
        }
    }
}

/// An error of the uncertainty layer.
pub fn gum_error(error: &GumError, base: Base<'_>) -> ProtocolError {
    match error {
        GumError::NegativeValue { site, field } => ProtocolError::new(
            ErrorCode::NegativeValue,
            base.field(*site, *field),
            Params::new(),
        ),
        GumError::NotPositive { site, field } => ProtocolError::new(
            ErrorCode::NotPositive,
            base.field(*site, *field),
            Params::new(),
        ),
        GumError::TooFewObservations { site, .. } => ProtocolError::new(
            ErrorCode::TooFewItems,
            field_path(&base.source(*site), "observations"),
            Params::new().text("minimum", "2"),
        ),
        GumError::MissingEstimate { quantity } => ProtocolError::new(
            ErrorCode::MissingField,
            field_path(&base.quantity(*quantity), "estimate"),
            Params::new().text("field", "estimate"),
        ),
        GumError::InvalidProbability => ProtocolError::new(
            ErrorCode::InvalidProbability,
            "input.coverageProbability",
            Params::new(),
        ),
        GumError::SelfRelationship {
            relationship,
            quantity,
        } => ProtocolError::new(
            ErrorCode::SelfRelationship,
            index_path(base.relationships(), *relationship),
            Params::new().text("symbol", base.symbol(*quantity)),
        ),
        GumError::DuplicateRelationship {
            relationship,
            first,
            second,
        } => ProtocolError::new(
            ErrorCode::DuplicateRelationship,
            index_path(base.relationships(), *relationship),
            Params::new()
                .text("first", base.symbol(*first))
                .text("second", base.symbol(*second)),
        ),
        GumError::InvalidCorrelation { relationship } => ProtocolError::new(
            ErrorCode::InvalidCorrelation,
            field_path(&index_path(base.relationships(), *relationship), "value"),
            Params::new(),
        ),
        GumError::InvalidCovariance {
            relationship,
            first,
            second,
        } => ProtocolError::new(
            ErrorCode::InvalidCovariance,
            index_path(base.relationships(), *relationship),
            Params::new()
                .text("first", base.symbol(*first))
                .text("second", base.symbol(*second)),
        ),
        GumError::CovarianceNotPsd { quantity }
        | GumError::NegativeCombinedVariance { quantity } => ProtocolError::new(
            ErrorCode::CovarianceNotPsd,
            base.relationships(),
            Params::new().text("symbol", base.symbol(*quantity)),
        ),
        GumError::DegreesOfFreedomBelowOne { .. } => {
            internal_error("calc.degreesOfFreedomBelowOne")
        }
        GumError::UnknownQuantity { .. } => internal_error("calc.relationshipIndex"),
        GumError::LengthMismatch { .. } => internal_error("calc.budgetLength"),
        GumError::Internal { what } => internal_error(what),
        GumError::Real { site, error } => {
            let path = base.site(*site);
            let mapped = real_error(error, &path);
            // A coverage factor out of the range of SPEC 2.2 (a ν_eff so
            // small that no interval can be stated, SPEC 4.3) is about the
            // model as a whole: at `input`.
            if *site == Site::Coverage && mapped.code == ErrorCode::ResultRange {
                ProtocolError::new(ErrorCode::ResultRange, "input", mapped.params)
            } else {
                mapped
            }
        }
    }
}

/// `ERR_DEGREES_OF_FREEDOM_BELOW_ONE` at the rule (SPEC 4.3), with the
/// degrees of freedom that were to be truncated; their text needs the
/// calculation's budget, which [`gum_error`] has not.
pub fn below_one(degrees_of_freedom: &Exact, work: &mut Work) -> ProtocolError {
    match crate::real::to_text(degrees_of_freedom, work) {
        Ok(text) => ProtocolError::new(
            ErrorCode::DegreesOfFreedomBelowOne,
            "input.degreesOfFreedomRule",
            Params::new().text("degreesOfFreedom", text),
        ),
        Err(error) => real_error(&error, "input"),
    }
}

/// A diagnostic of the uncertainty layer as the protocol's.
pub fn gum_diagnostic(
    diagnostic: &GumDiagnostic,
    symbols: &[String],
    work: &mut Work,
) -> Result<Diagnostic, RealError> {
    Ok(match diagnostic {
        GumDiagnostic::ZeroCombinedUncertainty => {
            Diagnostic::new(DiagnosticCode::ZeroCombinedUncertainty, Params::new())
        }
        GumDiagnostic::EffectiveDegreesOfFreedomBelowOne {
            effective_degrees_of_freedom,
        } => Diagnostic::new(
            DiagnosticCode::EffectiveDegreesOfFreedomBelowOne,
            Params::new().text(
                "effectiveDegreesOfFreedom",
                crate::real::to_text(effective_degrees_of_freedom, work)?,
            ),
        ),
        GumDiagnostic::CovarianceTermsIncluded { count } => Diagnostic::new(
            DiagnosticCode::CovarianceTermsIncluded,
            Params::new().int("count", *count),
        ),
        GumDiagnostic::DegreesOfFreedomCorrelated => {
            Diagnostic::new(DiagnosticCode::DegreesOfFreedomCorrelated, Params::new())
        }
        GumDiagnostic::CoverageFactorFixed { coverage_factor } => Diagnostic::new(
            DiagnosticCode::CoverageFactorFixed,
            Params::new().text(
                "coverageFactor",
                crate::real::to_text(coverage_factor, work)?,
            ),
        ),
        GumDiagnostic::DominantNonNormal {
            quantity,
            distribution,
            share,
            ratio_squared,
            coverage_probability,
        } => {
            let shape = match *distribution {
                "rectangular" => crate::stats::Shape::Rectangular,
                "triangular" => crate::stats::Shape::Triangular,
                _ => crate::stats::Shape::UShaped,
            };
            let ratio = crate::real::sqrt(ratio_squared, work)?.value;
            let mut params = Params::new()
                .text(
                    "quantity",
                    symbols.get(*quantity).cloned().unwrap_or_default(),
                )
                .text("distribution", *distribution)
                .text("share", crate::real::to_text(share, work)?)
                .text("ratio", crate::real::to_text(&ratio, work)?);
            if let Some(p) = coverage_probability {
                let k = crate::stats::bounded_coverage_factor(shape, p, work)?.value;
                params = params.text("coverageFactor", crate::real::to_text(&k, work)?);
                // The convolution's factor and the coverage of the
                // distribution's own factor, at the ratio as written, so that
                // `statistics.dominantCoverageFactor` at the written ratio
                // gives these very figures (SPEC 5). Computed under a limit of
                // their own and charged to the request; where that limit is
                // spent (a U-shaped contribution far above the rest, whose
                // quadrature needs many nodes) or a digit is undecided, the
                // two are absent.
                let mut own_work = Work::new(DOMINANT_WORK_LIMIT);
                let figures =
                    crate::stats::convolution_coverage_factor(shape, p, &ratio, &mut own_work)
                        .and_then(|convolution| {
                            let coverage = crate::stats::convolution_coverage(
                                shape,
                                &k,
                                &ratio,
                                &mut own_work,
                            )?;
                            Ok((convolution.value, coverage.value))
                        });
                work.charge(own_work.spent().min(DOMINANT_WORK_LIMIT))?;
                if let Ok((convolution, coverage)) = figures {
                    params = params
                        .text(
                            "convolutionCoverageFactor",
                            crate::real::to_text(&convolution, work)?,
                        )
                        .text(
                            "distributionFactorCoverage",
                            crate::real::to_text(&coverage, work)?,
                        );
                }
            }
            Diagnostic::new(DiagnosticCode::DominantNonNormalContribution, params)
        }
        GumDiagnostic::TypeAEstimateGiven { quantity } => Diagnostic::new(
            DiagnosticCode::TypeAEstimateGiven,
            Params::new().text(
                "quantity",
                symbols.get(*quantity).cloned().unwrap_or_default(),
            ),
        ),
    })
}
