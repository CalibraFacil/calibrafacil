//! The errors of the uncertainty layer (PROTOCOL.md, section 6).
//!
//! Each variant names the protocol code it becomes and carries what the
//! protocol layer needs to write its path and parameters: the quantity (or
//! term) by its index, the relationship (or correlation entry) by its index,
//! the field. Errors of the number layer pass through untouched, with the
//! place they happened.

use std::fmt;

use crate::real::{Exact, RealError};

/// The field of a source or of the model an error is about.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Field {
    /// `standardUncertainty` of a `standard` source.
    StandardUncertainty,
    /// `expandedUncertainty` of a `normal` source.
    ExpandedUncertainty,
    /// `coverageFactor` of a `normal` source.
    SourceCoverageFactor,
    /// `halfWidth` of a bound.
    HalfWidth,
    /// `divisor` of a `custom` source.
    Divisor,
    /// `degreesOfFreedom` of a quantity or a term.
    DegreesOfFreedom,
    /// `coverageFactor` of the model.
    CoverageFactor,
    /// `variance` of a `standard` or `typeA` source.
    Variance,
    /// `limitHalfWidth` of a curvilinear trapezoid.
    LimitHalfWidth,
    /// `averagedReadings` of a `typeA` source.
    AveragedReadings,
}

impl Field {
    /// The member's name in a request.
    #[must_use]
    pub fn name(self) -> &'static str {
        match self {
            Field::StandardUncertainty => "standardUncertainty",
            Field::ExpandedUncertainty => "expandedUncertainty",
            Field::SourceCoverageFactor | Field::CoverageFactor => "coverageFactor",
            Field::HalfWidth => "halfWidth",
            Field::Divisor => "divisor",
            Field::DegreesOfFreedom => "degreesOfFreedom",
            Field::Variance => "variance",
            Field::LimitHalfWidth => "limitHalfWidth",
            Field::AveragedReadings => "averagedReadings",
        }
    }
}

/// Where an error happened.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Site {
    /// The source of a stand-alone operation (`uncertainty.typeA`,
    /// `uncertainty.typeB`): the whole `input`.
    Source,
    /// The quantity (or the term of `statistics.welchSatterthwaite`) of this
    /// index.
    Quantity(usize),
    /// The relationship (or correlation entry) of this index.
    Relationship(usize),
    /// The decision that the matrix of correlations is positive semidefinite.
    Correlations,
    /// The combination: u_c², the contributions, ν_eff.
    Combination,
    /// The coverage factor and the expanded uncertainty.
    Coverage,
}

/// An error of the uncertainty layer.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum GumError {
    /// `ERR_NEGATIVE_VALUE`: an uncertainty or a half-width below zero.
    NegativeValue { site: Site, field: Field },
    /// `ERR_NOT_POSITIVE`: degrees of freedom, a coverage factor or a
    /// divisor that is not above zero.
    NotPositive { site: Site, field: Field },
    /// `ERR_TOO_FEW_ITEMS`: a Type A series of fewer than two observations.
    TooFewObservations { site: Site, found: usize },
    /// `ERR_MISSING_FIELD`: a quantity whose source is not Type A and that
    /// has no estimate.
    MissingEstimate { quantity: usize },
    /// `ERR_INVALID_PROBABILITY`: a coverage probability not strictly
    /// between 0 and 1.
    InvalidProbability,
    /// `ERR_UNKNOWN_SYMBOL`: a relationship names an index that is not a
    /// quantity.
    UnknownQuantity { relationship: usize, index: usize },
    /// `ERR_SELF_RELATIONSHIP`: both members of a pair are one quantity.
    SelfRelationship {
        relationship: usize,
        quantity: usize,
    },
    /// `ERR_DUPLICATE_RELATIONSHIP`: a pair given twice (`first < second`).
    DuplicateRelationship {
        relationship: usize,
        first: usize,
        second: usize,
    },
    /// `ERR_INVALID_CORRELATION`: a correlation outside [-1, 1].
    InvalidCorrelation { relationship: usize },
    /// `ERR_INVALID_COVARIANCE`: a covariance whose square exceeds the
    /// product of the variances, or that is not zero while one of them is
    /// (`first < second`).
    InvalidCovariance {
        relationship: usize,
        first: usize,
        second: usize,
    },
    /// `ERR_COVARIANCE_NOT_PSD`: the matrix of correlations has an
    /// eigenvalue below −10⁻³⁰. `quantity` is the first quantity, in index
    /// order, whose addition makes the leading block of the matrix not
    /// positive semidefinite (`psd.rs`).
    CovarianceNotPsd { quantity: usize },
    /// The truncated rule (SPEC 4.3) at degrees of freedom below 1: no
    /// integer of a t table is at most them. `degrees_of_freedom` is the
    /// value that was to be truncated (the reported ν_eff).
    DegreesOfFreedomBelowOne { degrees_of_freedom: Exact },
    /// `ERR_COVARIANCE_NOT_PSD` as well: the matrix of correlations passed,
    /// but the covariances (whose scales are rounded roots) give a negative
    /// u_c². `quantity` is the first quantity whose contribution is negative.
    NegativeCombinedVariance { quantity: usize },
    /// `ERR_INTERNAL`: the caller passed `found` sensitivities (or degrees of
    /// freedom) for `expected` quantities.
    LengthMismatch { expected: usize, found: usize },
    /// An error of the number layer (`ERR_WORK_EXCEEDED`, `ERR_VALUE_SIZE`,
    /// …), with where it happened.
    Real { site: Site, error: RealError },
    /// `ERR_INTERNAL`: an invariant of this module does not hold. Never
    /// expected; returned instead of a panic.
    Internal { what: &'static str },
}

impl GumError {
    /// The protocol code.
    #[must_use]
    pub fn code(&self) -> &'static str {
        match self {
            GumError::NegativeValue { .. } => "ERR_NEGATIVE_VALUE",
            GumError::NotPositive { .. } => "ERR_NOT_POSITIVE",
            GumError::TooFewObservations { .. } => "ERR_TOO_FEW_ITEMS",
            GumError::MissingEstimate { .. } => "ERR_MISSING_FIELD",
            GumError::InvalidProbability => "ERR_INVALID_PROBABILITY",
            GumError::UnknownQuantity { .. } => "ERR_UNKNOWN_SYMBOL",
            GumError::SelfRelationship { .. } => "ERR_SELF_RELATIONSHIP",
            GumError::DuplicateRelationship { .. } => "ERR_DUPLICATE_RELATIONSHIP",
            GumError::InvalidCorrelation { .. } => "ERR_INVALID_CORRELATION",
            GumError::InvalidCovariance { .. } => "ERR_INVALID_COVARIANCE",
            GumError::CovarianceNotPsd { .. } | GumError::NegativeCombinedVariance { .. } => {
                "ERR_COVARIANCE_NOT_PSD"
            }
            GumError::DegreesOfFreedomBelowOne { .. } => "ERR_DEGREES_OF_FREEDOM_BELOW_ONE",
            GumError::LengthMismatch { .. } | GumError::Internal { .. } => "ERR_INTERNAL",
            GumError::Real { error, .. } => error.code(),
        }
    }

    pub(super) fn internal(what: &'static str) -> GumError {
        GumError::Internal { what }
    }
}

impl fmt::Display for GumError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            GumError::Real { error, .. } => write!(f, "{error}"),
            GumError::Internal { what } => write!(f, "{}: {what}", self.code()),
            _ => f.write_str(self.code()),
        }
    }
}

/// Attaches a site to an error of the number layer.
pub(super) trait At<T> {
    fn at(self, site: Site) -> Result<T, GumError>;
}

impl<T> At<T> for Result<T, RealError> {
    fn at(self, site: Site) -> Result<T, GumError> {
        self.map_err(|error| GumError::Real { site, error })
    }
}
