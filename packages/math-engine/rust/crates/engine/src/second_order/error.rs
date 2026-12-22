//! What can go wrong in the second-order assessment, as data.
//!
//! There are two layers. A request the module cannot carry out at all (an
//! unknown symbol, a function that has no derivative on an included quantity,
//! a work limit exceeded) is a [`SecondOrderError`]. A model that is fine as a
//! request but cannot be assessed at these estimates (the formula is undefined
//! there, or a derivative does not fit in binary64) is not an error: the
//! assessment comes back with [`Reason`] and the caller reports
//! `DIAG_SECOND_ORDER_UNAVAILABLE`.

use std::fmt;

use crate::mc::McError;

/// Why the assessment could not be made at these estimates.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reason {
    /// The formula is undefined at the estimates in binary64: a division by
    /// zero, a logarithm of a non-positive number, an argument outside the
    /// domain of a function, a negative base with a fractional exponent.
    Undefined,
    /// A value or a derivative is not a finite binary64 number: an overflow,
    /// or a derivative that is infinite (`sqrt` at zero).
    Overflow,
    /// The bounds on the rounding errors of the figures are too wide for
    /// the assessment to support a judgement (SPEC section 6): the bound on
    /// `u2/u_c - 1` above [`crate::second_order::RATIO_BOUND_LIMIT`], the
    /// bound on `y2 - y` above
    /// [`crate::second_order::SHIFT_BOUND_FRACTION`] of the larger of
    /// `u_c` and `u2`, a bound that is not finite, or a sign of `u2^2` its
    /// bound leaves undecided.
    Precision,
}

impl Reason {
    /// The `reason` parameter of `DIAG_SECOND_ORDER_UNAVAILABLE`.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Reason::Undefined => "undefined",
            Reason::Overflow => "overflow",
            Reason::Precision => "precision",
        }
    }
}

/// A request the module cannot carry out.
#[derive(Clone, Debug, PartialEq)]
pub enum SecondOrderError {
    /// The formula tree could not be read (the error of the shared reader).
    Formula(McError),
    /// The formula uses a variable that no input defines.
    UnknownSymbol { name: String },
    /// Two inputs have the same symbol.
    DuplicateSymbol { name: String },
    /// An input outside its domain: a non-finite estimate, a negative or
    /// non-finite standard uncertainty, a kurtosis below one.
    InvalidInput {
        symbol: String,
        reason: &'static str,
    },
    /// Options outside their domain.
    InvalidOptions { reason: &'static str },
    /// More inputs than the module's ceiling.
    TooManyInputs { count: usize, maximum: usize },
    /// A formula with a shape the module cannot compile (wrong arity, more
    /// nodes than the ceiling).
    InvalidFormula { reason: &'static str },
    /// A literal of the formula is beyond the range of binary64: the model
    /// cannot be written in binary64 at all, which the caller reports as an
    /// assessment that is unavailable (`overflow`), never as an error of the
    /// request.
    LiteralOverflow,
    /// A function without a derivative has an included quantity among its
    /// arguments: the caller should have left that quantity out.
    NonSmooth { function: &'static str },
    /// The work the assessment needs exceeds the limit, so it was not started.
    WorkExceeded { needed: u64, limit: u64 },
    /// The certification of the elementary functions' calls spent the work
    /// budget of the request (`certify.rs`).
    BudgetSpent,
    /// A defect of the module itself; never reached by a valid request.
    Internal { what: &'static str },
}

impl fmt::Display for SecondOrderError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            SecondOrderError::Formula(error) => write!(formatter, "{error}"),
            SecondOrderError::UnknownSymbol { name } => {
                write!(formatter, "the formula uses {name}, which no input defines")
            }
            SecondOrderError::DuplicateSymbol { name } => {
                write!(formatter, "the symbol {name} is defined by two inputs")
            }
            SecondOrderError::InvalidInput { symbol, reason } => {
                write!(formatter, "invalid input {symbol}: {reason}")
            }
            SecondOrderError::InvalidOptions { reason } => {
                write!(formatter, "invalid options: {reason}")
            }
            SecondOrderError::TooManyInputs { count, maximum } => {
                write!(formatter, "{count} inputs, at most {maximum} are allowed")
            }
            SecondOrderError::InvalidFormula { reason } => {
                write!(formatter, "invalid formula: {reason}")
            }
            SecondOrderError::LiteralOverflow => {
                write!(
                    formatter,
                    "a number literal is beyond the range of binary64"
                )
            }
            SecondOrderError::NonSmooth { function } => write!(
                formatter,
                "{function} has no derivative and has an included quantity among its arguments"
            ),
            SecondOrderError::WorkExceeded { needed, limit } => {
                write!(
                    formatter,
                    "the assessment needs {needed} units of work, the limit is {limit}"
                )
            }
            SecondOrderError::BudgetSpent => write!(
                formatter,
                "certifying the elementary functions spent the work budget"
            ),
            SecondOrderError::Internal { what } => write!(formatter, "internal error: {what}"),
        }
    }
}

impl std::error::Error for SecondOrderError {}

impl From<McError> for SecondOrderError {
    fn from(error: McError) -> SecondOrderError {
        SecondOrderError::Formula(error)
    }
}

/// What stops a pass: the model cannot be assessed here, or a defect.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Fail {
    Unavailable(Reason),
    Internal(&'static str),
    /// The certification of an elementary function's call spent the work
    /// budget of the request (`certify.rs`).
    WorkSpent,
}

impl From<Reason> for Fail {
    fn from(reason: Reason) -> Fail {
        Fail::Unavailable(reason)
    }
}
