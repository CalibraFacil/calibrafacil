//! What can go wrong in the Monte Carlo module, as data.
//!
//! A trial that leaves the model's domain is not an error of the run: it is a
//! [`TrialFailure`], counted by the procedure. An [`McError`] is a request the
//! module cannot carry out (a bad input, a model that is undefined where the
//! inputs put it under the strict policy, a memory ceiling).

use std::fmt;

/// Why one evaluation of the model stopped.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FailureKind {
    /// A divisor was zero (`x / 0`, `0 ^ -n`).
    DivisionByZero,
    /// A function was given an argument outside its domain: `sqrt` of a
    /// negative number, `log` of a non-positive one, `asin` outside [-1, 1],
    /// a negative base with a fractional exponent, `student_t_inverse_2t`
    /// outside its arguments' range.
    Domain,
    /// A finite operation produced a result that binary64 cannot hold (an
    /// overflow to infinity), or a draw overflowed.
    NonFinite,
}

impl FailureKind {
    /// A stable name, for reports.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            FailureKind::DivisionByZero => "division_by_zero",
            FailureKind::Domain => "domain",
            FailureKind::NonFinite => "non_finite",
        }
    }
}

/// The first operation of a trial that failed, and how.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TrialFailure {
    pub kind: FailureKind,
    /// The operation or function: `"/"`, `"sqrt"`, `"log"`, `"draw"`, ...
    pub site: &'static str,
}

/// A request the module cannot carry out.
#[derive(Clone, Debug, PartialEq)]
pub enum McError {
    /// The formula uses a variable that no input quantity defines.
    UnknownSymbol { name: String },
    /// Two input quantities have the same symbol.
    DuplicateSymbol { name: String },
    /// A formula node the module cannot compile (a function with the wrong
    /// number of arguments, a number literal that is not a finite number, a
    /// formula beyond the node limit).
    InvalidFormula { reason: &'static str },
    /// An input distribution with parameters outside its domain.
    InvalidDistribution {
        symbol: String,
        reason: &'static str,
    },
    /// A covariance matrix that is not square, not symmetric or not positive
    /// semidefinite.
    InvalidCovariance { reason: &'static str },
    /// Options outside their domain.
    InvalidOptions { reason: &'static str },
    /// The model was undefined for some of the draws and the policy is
    /// [`crate::v1::mc::DomainPolicy::Refuse`]: no statistics are produced,
    /// because what was computed is not the distribution of the output the
    /// inputs imply.
    ModelUndefined {
        evaluated: u64,
        failed: u64,
        first: TrialFailure,
    },
    /// Every trial failed.
    NoValidTrials { evaluated: u64 },
    /// Too few valid trials for the requested coverage probability (fewer
    /// than `q + 1` values, with q = pM rounded as 7.7.2 says).
    TooFewTrials { valid: u64, needed: u64 },
    /// The sample does not fit in memory.
    OutOfMemory { trials: u64 },
    /// A defect of the module itself; never reached by a valid program.
    Internal { what: &'static str },
}

impl fmt::Display for McError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            McError::UnknownSymbol { name } => {
                write!(formatter, "the formula uses {name}, which no input defines")
            }
            McError::DuplicateSymbol { name } => {
                write!(formatter, "the symbol {name} is defined by two inputs")
            }
            McError::InvalidFormula { reason } => write!(formatter, "invalid formula: {reason}"),
            McError::InvalidDistribution { symbol, reason } => {
                write!(formatter, "invalid distribution for {symbol}: {reason}")
            }
            McError::InvalidCovariance { reason } => {
                write!(formatter, "invalid covariance matrix: {reason}")
            }
            McError::InvalidOptions { reason } => write!(formatter, "invalid options: {reason}"),
            McError::ModelUndefined {
                evaluated,
                failed,
                first,
            } => write!(
                formatter,
                "the model is undefined for {failed} of {evaluated} draws (first: {} at {})",
                first.kind.as_str(),
                first.site
            ),
            McError::NoValidTrials { evaluated } => {
                write!(
                    formatter,
                    "the model is undefined for all {evaluated} draws"
                )
            }
            McError::TooFewTrials { valid, needed } => write!(
                formatter,
                "{valid} valid trials, at least {needed} are needed for the coverage probability"
            ),
            McError::OutOfMemory { trials } => {
                write!(formatter, "no memory for {trials} model values")
            }
            McError::Internal { what } => write!(formatter, "internal error: {what}"),
        }
    }
}

impl std::error::Error for McError {}
