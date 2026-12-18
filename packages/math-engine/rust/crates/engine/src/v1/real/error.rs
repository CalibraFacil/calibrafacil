//! The errors of exact and rounded arithmetic (SPEC.md, sections 2, 3 and 10).
//!
//! Each error carries what a caller needs to say which value was refused and
//! why: the function and its arguments, or the limit that was reached. The
//! wire encoding (code, path, params) belongs to the protocol layer; the codes
//! here are the stable names it writes.

use std::fmt;

use super::exact::Exact;

/// A function of SPEC 2.2, or one of the exact operations that can fail.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Function {
    Sqrt,
    Exp,
    Log,
    Log10,
    Sin,
    Cos,
    Tan,
    Asin,
    Acos,
    Atan,
    /// `x ^ y`, with `y` an integer (exact) or not (rounded).
    Pow,
    Pi,
    /// `a / b`.
    Divide,
    /// `Φ(x)` (`v1::stats`).
    NormalCdf,
    /// `Φ⁻¹(p)` (`v1::stats`).
    NormalQuantile,
    /// `P(T <= t)`, Student's t (`v1::stats`).
    StudentTCdf,
    /// The one-sided Student's t quantile (`v1::stats`).
    StudentTQuantile,
    /// The two-sided coverage factor (`v1::stats`).
    CoverageFactor,
    /// `TINV(α, ν)` (`v1::stats`).
    StudentTInverse2t,
}

impl Function {
    /// The name the formula language uses for it.
    #[must_use]
    pub fn name(self) -> &'static str {
        match self {
            Function::Sqrt => "sqrt",
            Function::Exp => "exp",
            Function::Log => "log",
            Function::Log10 => "log10",
            Function::Sin => "sin",
            Function::Cos => "cos",
            Function::Tan => "tan",
            Function::Asin => "asin",
            Function::Acos => "acos",
            Function::Atan => "atan",
            Function::Pow => "pow",
            Function::Pi => "pi",
            Function::Divide => "divide",
            Function::NormalCdf => "normal_cdf",
            Function::NormalQuantile => "normal_quantile",
            Function::StudentTCdf => "student_t_cdf",
            Function::StudentTQuantile => "student_t_quantile",
            Function::CoverageFactor => "coverage_factor",
            Function::StudentTInverse2t => "student_t_inverse_2t",
        }
    }
}

/// Which limit of a number text was exceeded (SPEC 3).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NumberLimit {
    /// The text is longer than `max_length` bytes.
    Length,
    /// The coefficient has more than `max_digits` digits.
    Digits,
    /// The written exponent's magnitude is above `max_exponent`.
    Exponent,
}

/// An error of the real-number layer.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum RealError {
    /// `ERR_DOMAIN`: the function is not defined at the argument (`log(0)`,
    /// `sqrt(-1)`, `asin(2)`, `(-8) ^ (1/3)`).
    Domain {
        function: Function,
        arguments: Vec<Exact>,
    },
    /// `ERR_DIVISION_BY_ZERO`: `a / 0`, `0 ^ -n`, `0 ^ -y`.
    DivisionByZero {
        function: Function,
        arguments: Vec<Exact>,
    },
    /// `ERR_ROUNDING_UNDECIDED`: Ziv's loop reached its precision cap
    /// without the error bound excluding every rounding boundary.
    RoundingUndecided {
        function: Function,
        arguments: Vec<Exact>,
        precision_bits: usize,
    },
    /// `ERR_RESULT_RANGE`: the rounded result's adjusted decimal exponent
    /// is outside `[RESULT_EXPONENT_MIN, RESULT_EXPONENT_MAX]`.
    ResultRange {
        function: Function,
        arguments: Vec<Exact>,
    },
    /// `ERR_RESULT_RANGE` as well: an exact value's numerator or denominator
    /// would reach `2^MAX_EXACT_BITS` (SPEC 10), or an intermediate integer
    /// `MAX_INTERNAL_BITS`. Kept apart from `ResultRange` because it names
    /// no function.
    ValueSize { max_bits: usize },
    /// `ERR_WORK_EXCEEDED`: the calculation's work budget is spent.
    WorkExceeded { limit: u64 },
    /// `ERR_INVALID_NUMBER` (reason `syntax`): the text is not a number of
    /// the grammar; `at` is the byte offset of the first character that does
    /// not fit.
    NumberSyntax { at: usize },
    /// `ERR_INVALID_NUMBER` (reason `too_long` or `exponent`; the digit
    /// limit has no reason of its own in PROTOCOL.md): the text is a number,
    /// beyond a limit of SPEC 3.
    NumberLimit { limit: NumberLimit, max: u64 },
    /// `ERR_INTERNAL`: an invariant of this module does not hold. Never
    /// expected; returned instead of a panic.
    Internal { what: &'static str },
}

impl RealError {
    /// The stable code.
    #[must_use]
    pub fn code(&self) -> &'static str {
        match self {
            RealError::Domain { .. } => "ERR_DOMAIN",
            RealError::DivisionByZero { .. } => "ERR_DIVISION_BY_ZERO",
            RealError::RoundingUndecided { .. } => "ERR_ROUNDING_UNDECIDED",
            RealError::ResultRange { .. } => "ERR_RESULT_RANGE",
            RealError::ValueSize { .. } => "ERR_RESULT_RANGE",
            RealError::WorkExceeded { .. } => "ERR_WORK_EXCEEDED",
            RealError::NumberSyntax { .. } | RealError::NumberLimit { .. } => "ERR_INVALID_NUMBER",
            RealError::Internal { .. } => "ERR_INTERNAL",
        }
    }

    pub(super) fn internal(what: &'static str) -> RealError {
        RealError::Internal { what }
    }
}

impl fmt::Display for RealError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            RealError::Domain { function, .. }
            | RealError::DivisionByZero { function, .. }
            | RealError::RoundingUndecided { function, .. }
            | RealError::ResultRange { function, .. } => {
                write!(f, "{} in {}", self.code(), function.name())
            }
            RealError::Internal { what } => write!(f, "{}: {what}", self.code()),
            _ => f.write_str(self.code()),
        }
    }
}

/// The outcome of one step of a rounded evaluation: the step either worked,
/// failed for good, or could not be carried out at the precision it was
/// given (a ball that contains zero where a divisor or a logarithm's
/// argument must not). Only Ziv's loop sees `Imprecise`: it retries at a
/// higher precision.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Fail {
    Imprecise,
    Error(RealError),
}

impl From<RealError> for Fail {
    fn from(error: RealError) -> Fail {
        Fail::Error(error)
    }
}

/// A step of a rounded evaluation.
pub type Step<T> = Result<T, Fail>;
