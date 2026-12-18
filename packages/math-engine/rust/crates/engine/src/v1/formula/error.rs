//! The errors of the formula layer, with what PROTOCOL.md section 6 needs to
//! write them: a stable code and string parameters.

use std::fmt;

use crate::v1::real::RealError;

use super::limits::Limit;
use crate::v1::tree::{Arity, Function};

/// A formula that is refused when it is read.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum FormulaError {
    /// `ERR_FORMULA_SYNTAX`. `position` is in UTF-16 code units from 0;
    /// `found` is the text of the token found there (one character for a
    /// character that starts no token), or the empty string at the end of the
    /// formula.
    Syntax { position: usize, found: String },
    /// `ERR_FORMULA_LIMIT`: `limit` is exceeded; `maximum` is its value.
    Limit { limit: Limit, maximum: u32 },
    /// `ERR_UNKNOWN_FUNCTION`: an identifier followed by `(` that names no
    /// function of SPEC section 3. `position` is the identifier's.
    UnknownFunction { function: String, position: usize },
    /// `ERR_WRONG_ARITY`: parameters `function`, `minimum`, `maximum` (absent
    /// for `min` and `max`, which have none) and `found`. `position` is the
    /// function name's.
    WrongArity {
        function: Function,
        expected: Arity,
        found: usize,
        position: usize,
    },
    /// `ERR_RESULT_RANGE`: a literal within every limit whose exact value
    /// needs a numerator or denominator of `2^16384` or more (possible only
    /// with limits raised towards their ceilings: `1e-4931` with 512 digits).
    LiteralRange { position: usize },
    /// `ERR_WORK_EXCEEDED`: the calculation's work budget ran out while the
    /// literal at `position` was read (SPEC 10: reading a literal is charged).
    WorkExceeded { position: usize },
    /// `ERR_INTERNAL`: a check this module's own code should make impossible
    /// failed. Never expected; returned instead of a panic.
    Internal { site: &'static str },
}

impl FormulaError {
    /// The stable code.
    #[must_use]
    pub fn code(&self) -> &'static str {
        match self {
            FormulaError::Syntax { .. } => "ERR_FORMULA_SYNTAX",
            FormulaError::Limit { .. } => "ERR_FORMULA_LIMIT",
            FormulaError::UnknownFunction { .. } => "ERR_UNKNOWN_FUNCTION",
            FormulaError::WrongArity { .. } => "ERR_WRONG_ARITY",
            FormulaError::LiteralRange { .. } => "ERR_RESULT_RANGE",
            FormulaError::WorkExceeded { .. } => "ERR_WORK_EXCEEDED",
            FormulaError::Internal { .. } => "ERR_INTERNAL",
        }
    }

    /// The parameters of PROTOCOL.md section 6, in that table's order.
    #[must_use]
    pub fn params(&self) -> Vec<(&'static str, String)> {
        match self {
            FormulaError::Syntax { position, found } => {
                vec![("position", position.to_string()), ("found", found.clone())]
            }
            FormulaError::Limit { limit, maximum } => vec![
                ("limit", limit.name().to_owned()),
                ("maximum", maximum.to_string()),
            ],
            FormulaError::UnknownFunction { function, .. } => {
                vec![("function", function.clone())]
            }
            FormulaError::WrongArity {
                function,
                expected,
                found,
                ..
            } => {
                let mut params = vec![
                    ("function", function.name().to_owned()),
                    ("minimum", expected.minimum().to_string()),
                ];
                if let Some(maximum) = expected.maximum() {
                    params.push(("maximum", maximum.to_string()));
                }
                params.push(("found", found.to_string()));
                params
            }
            FormulaError::LiteralRange { .. } | FormulaError::WorkExceeded { .. } => Vec::new(),
            FormulaError::Internal { site } => vec![("site", (*site).to_owned())],
        }
    }
}

impl fmt::Display for FormulaError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.code())?;
        for (name, value) in self.params() {
            write!(f, " {name}={value:?}")?;
        }
        Ok(())
    }
}

/// An evaluation or a differentiation that fails.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum EvalError {
    /// `ERR_UNKNOWN_IDENTIFIER`: a symbol of the formula has no value. When
    /// several have none, the one written first.
    UnknownIdentifier { identifier: String },
    /// `ERR_DOMAIN`: `function` (its formula name; `pow` for `^`) is not
    /// defined at `argument`, written by SPEC 2.3 (RN34, then the text). For
    /// `x ^ y` the argument is the base.
    Domain {
        function: &'static str,
        argument: String,
    },
    /// `ERR_DIVISION_BY_ZERO`: `x / 0`, `0 ^ -n`, `0 ^ y` for `y < 0`.
    DivisionByZero,
    /// `ERR_DERIVATIVE_UNDEFINED`: a rule of SPEC 4.2's table divides by zero
    /// (`sqrt` at 0, `asin` and `acos` at ±1, a power at a zero base where
    /// the table says undefined). `function` is the formula's (`pow` for
    /// `^`); `quantity` the first wanted symbol, by name, whose derivative
    /// the rule cannot give.
    DerivativeUndefined {
        function: &'static str,
        quantity: String,
    },
    /// `ERR_NON_DIFFERENTIABLE_MODEL`: a wanted quantity sits inside the
    /// arguments of a function of SPEC 4.2's last paragraph.
    NonDifferentiable {
        function: Function,
        quantity: String,
    },
    /// The number layer's own: `ERR_WORK_EXCEEDED`,
    /// `ERR_ROUNDING_UNDECIDED`, `ERR_RESULT_RANGE`, `ERR_INTERNAL` (with
    /// their codes as the number layer writes them, except that a value
    /// outside the size limit is always `ERR_RESULT_RANGE`).
    Real(RealError),
}

impl EvalError {
    /// The stable code.
    #[must_use]
    pub fn code(&self) -> &'static str {
        match self {
            EvalError::UnknownIdentifier { .. } => "ERR_UNKNOWN_IDENTIFIER",
            EvalError::Domain { .. } => "ERR_DOMAIN",
            EvalError::DivisionByZero => "ERR_DIVISION_BY_ZERO",
            EvalError::DerivativeUndefined { .. } => "ERR_DERIVATIVE_UNDEFINED",
            EvalError::NonDifferentiable { .. } => "ERR_NON_DIFFERENTIABLE_MODEL",
            // PROTOCOL.md's name for a value outside the size limit, whatever
            // the number layer's spelling of it.
            EvalError::Real(error) => match error.code() {
                "ERR_VALUE_SIZE" => "ERR_RESULT_RANGE",
                code => code,
            },
        }
    }

    /// The parameters of PROTOCOL.md section 6.
    #[must_use]
    pub fn params(&self) -> Vec<(&'static str, String)> {
        match self {
            EvalError::UnknownIdentifier { identifier } => {
                vec![("identifier", identifier.clone())]
            }
            EvalError::Domain { function, argument } => vec![
                ("function", (*function).to_owned()),
                ("argument", argument.clone()),
            ],
            EvalError::NonDifferentiable { function, quantity } => vec![
                ("function", function.name().to_owned()),
                ("quantity", quantity.clone()),
            ],
            EvalError::DerivativeUndefined { function, quantity } => vec![
                ("function", (*function).to_owned()),
                ("quantity", quantity.clone()),
            ],
            EvalError::Real(RealError::RoundingUndecided { function, .. }) => {
                vec![("function", function.name().to_owned())]
            }
            EvalError::DivisionByZero | EvalError::Real(_) => Vec::new(),
        }
    }
}

impl fmt::Display for EvalError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.code())?;
        for (name, value) in self.params() {
            write!(f, " {name}={value:?}")?;
        }
        Ok(())
    }
}
