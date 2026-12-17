//! Port of `src/errors/codes.ts` and `src/errors/errors.ts`.
//!
//! Every failure of the engine is an [`EngineError`] carrying the reference's
//! code, message and details (README rule 6). The details are an ordered record:
//! their key order is the order the reference's object literal writes them in.

use crate::value::JsValue;

macro_rules! error_codes {
    ($($variant:ident => $key:literal, $code:literal;)*) => {
        /// `ERROR_CODES` of `src/errors/codes.ts`: the variant is the key, `as_str` the code.
        #[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
        pub enum ErrorCode {
            $($variant,)*
        }

        impl ErrorCode {
            /// Every code, in the order of `ERROR_CODES`.
            pub const ALL: &'static [ErrorCode] = &[$(ErrorCode::$variant,)*];

            /// The code string, e.g. `"ERR_DIVISION_BY_ZERO"`.
            #[must_use]
            pub const fn as_str(self) -> &'static str {
                match self {
                    $(ErrorCode::$variant => $code,)*
                }
            }

            /// The key of `ERROR_CODES`, e.g. `"DIVISION_BY_ZERO"`.
            #[must_use]
            pub const fn key(self) -> &'static str {
                match self {
                    $(ErrorCode::$variant => $key,)*
                }
            }

            /// The code whose string is `code`.
            #[must_use]
            pub fn from_code(code: &str) -> Option<ErrorCode> {
                match code {
                    $($code => Some(ErrorCode::$variant),)*
                    _ => None,
                }
            }
        }
    };
}

error_codes! {
    ExpressionTooLong => "EXPRESSION_TOO_LONG", "ERR_EXPRESSION_TOO_LONG";
    InvalidToken => "INVALID_TOKEN", "ERR_INVALID_TOKEN";
    InvalidIdentifier => "INVALID_IDENTIFIER", "ERR_INVALID_IDENTIFIER";
    ReservedIdentifier => "RESERVED_IDENTIFIER", "ERR_RESERVED_IDENTIFIER";
    IdentifierTooLong => "IDENTIFIER_TOO_LONG", "ERR_IDENTIFIER_TOO_LONG";
    NumberLiteralTooLong => "NUMBER_LITERAL_TOO_LONG", "ERR_NUMBER_LITERAL_TOO_LONG";
    InvalidNumericInput => "INVALID_NUMERIC_INPUT", "INVALID_NUMERIC_INPUT";
    NonFiniteNumber => "NON_FINITE_NUMBER", "ERR_NON_FINITE_NUMBER";
    NonFiniteResult => "NON_FINITE_RESULT", "NON_FINITE_RESULT";
    NumericOverflow => "NUMERIC_OVERFLOW", "NUMERIC_OVERFLOW";
    UnsafeNumericRange => "UNSAFE_NUMERIC_RANGE", "UNSAFE_NUMERIC_RANGE";
    ParseError => "PARSE_ERROR", "ERR_PARSE_ERROR";
    UnsupportedSyntax => "UNSUPPORTED_SYNTAX", "ERR_UNSUPPORTED_SYNTAX";
    UnknownIdentifier => "UNKNOWN_IDENTIFIER", "ERR_UNKNOWN_IDENTIFIER";
    UnknownFunction => "UNKNOWN_FUNCTION", "ERR_UNKNOWN_FUNCTION";
    InvalidFunctionArity => "INVALID_FUNCTION_ARITY", "ERR_INVALID_FUNCTION_ARITY";
    AstTooDeep => "AST_TOO_DEEP", "ERR_AST_TOO_DEEP";
    AstTooLarge => "AST_TOO_LARGE", "ERR_AST_TOO_LARGE";
    ExponentTooLarge => "EXPONENT_TOO_LARGE", "ERR_EXPONENT_TOO_LARGE";
    ResultMagnitudeExceeded => "RESULT_MAGNITUDE_EXCEEDED", "ERR_RESULT_MAGNITUDE_EXCEEDED";
    ArithmeticWorkExceeded => "ARITHMETIC_WORK_EXCEEDED", "ERR_ARITHMETIC_WORK_EXCEEDED";
    DivisionByZero => "DIVISION_BY_ZERO", "ERR_DIVISION_BY_ZERO";
    DomainError => "DOMAIN_ERROR", "DOMAIN_ERROR";
    MissingInput => "MISSING_INPUT", "ERR_MISSING_INPUT";
    InvalidInput => "INVALID_INPUT", "ERR_INVALID_INPUT";
    InvalidInputShape => "INVALID_INPUT_SHAPE", "INVALID_INPUT_SHAPE";
    UnsupportedInputField => "UNSUPPORTED_INPUT_FIELD", "UNSUPPORTED_INPUT_FIELD";
    InvalidQuantity => "INVALID_QUANTITY", "INVALID_QUANTITY";
    InvalidFormulaInputs => "INVALID_FORMULA_INPUTS", "INVALID_FORMULA_INPUTS";
    InvalidMetadata => "INVALID_METADATA", "INVALID_METADATA";
    InvalidUncertainty => "INVALID_UNCERTAINTY", "ERR_INVALID_UNCERTAINTY";
    InvalidDistribution => "INVALID_DISTRIBUTION", "INVALID_DISTRIBUTION";
    InvalidTypeBConfiguration => "INVALID_TYPE_B_CONFIGURATION", "INVALID_TYPE_B_CONFIGURATION";
    InvalidCorrelation => "INVALID_CORRELATION", "ERR_INVALID_CORRELATION";
    InvalidCoverageProbability => "INVALID_COVERAGE_PROBABILITY", "ERR_INVALID_COVERAGE_PROBABILITY";
    InvalidProbability => "INVALID_PROBABILITY", "INVALID_PROBABILITY";
    InvalidDegreesOfFreedom => "INVALID_DEGREES_OF_FREEDOM", "INVALID_DEGREES_OF_FREEDOM";
    InvalidStatisticInput => "INVALID_STATISTIC_INPUT", "INVALID_STATISTIC_INPUT";
    InvalidCovarianceMatrix => "INVALID_COVARIANCE_MATRIX", "INVALID_COVARIANCE_MATRIX";
    DuplicateRelationship => "DUPLICATE_RELATIONSHIP", "DUPLICATE_RELATIONSHIP";
    InvalidRelationship => "INVALID_RELATIONSHIP", "INVALID_RELATIONSHIP";
    UnknownRelationshipSymbol => "UNKNOWN_RELATIONSHIP_SYMBOL", "UNKNOWN_RELATIONSHIP_SYMBOL";
    ConflictingRelationshipFields => "CONFLICTING_RELATIONSHIP_FIELDS", "CONFLICTING_RELATIONSHIP_FIELDS";
    NonDifferentiableModel => "NON_DIFFERENTIABLE_MODEL", "NON_DIFFERENTIABLE_MODEL";
    IncompatibleCompiledFormula => "INCOMPATIBLE_COMPILED_FORMULA", "INCOMPATIBLE_COMPILED_FORMULA";
    InvalidOptions => "INVALID_OPTIONS", "ERR_INVALID_OPTIONS";
}

/// The `details` record of a `CalculationEngineError`, in the reference's key order.
pub type Details = Vec<(String, JsValue)>;

/// Builds a [`Details`] record in the order written:
/// `details! { "path" => label, "index" => JsValue::from_usize(index) }`.
#[macro_export]
macro_rules! details {
    () => { $crate::errors::Details::new() };
    ($($key:literal => $value:expr),+ $(,)?) => {
        vec![$((::std::string::String::from($key), $crate::value::JsValue::from($value))),+]
    };
}

/// Sets `key` in `details` as an object spread does: a key already there keeps
/// its position and takes the new value; a new key goes last.
pub fn set_detail(details: &mut Details, key: &str, value: JsValue) {
    match details.iter_mut().find(|(existing, _)| existing == key) {
        Some(entry) => entry.1 = value,
        None => details.push((key.to_owned(), value)),
    }
}

/// `CalculationEngineError`: a code, a message and optional details.
#[derive(Clone, Debug)]
pub struct EngineError {
    pub code: ErrorCode,
    pub message: String,
    pub details: Option<Details>,
}

impl EngineError {
    /// The details entry `key`, when there are details and they have it.
    #[must_use]
    pub fn detail(&self, key: &str) -> Option<&JsValue> {
        self.details
            .as_ref()
            .and_then(|details| details.iter().find(|(name, _)| name == key))
            .map(|(_, value)| value)
    }

    fn string_detail(&self, key: &str) -> Option<&str> {
        match self.detail(key) {
            Some(JsValue::String(text)) => Some(text),
            _ => None,
        }
    }

    /// `error.path`: `details.path` when it is a string (the constructor's rule).
    #[must_use]
    pub fn path(&self) -> Option<&str> {
        self.string_detail("path")
    }

    /// `error.formula`: `details.formula` when it is a string.
    #[must_use]
    pub fn formula(&self) -> Option<&str> {
        self.string_detail("formula")
    }

    /// `error.variable`: `details.variable` when it is a string.
    #[must_use]
    pub fn variable(&self) -> Option<&str> {
        self.string_detail("variable")
    }

    /// `error.suggestedRemediation`: `details.suggestedRemediation` when it is a string.
    #[must_use]
    pub fn suggested_remediation(&self) -> Option<&str> {
        self.string_detail("suggestedRemediation")
    }

    /// `CalculationEngineError.prototype.toJSON`: code, message, then path,
    /// formula, variable and suggestedRemediation when present, then details.
    #[must_use]
    pub fn to_structured(&self) -> JsValue {
        let mut entries: Vec<(String, JsValue)> = vec![
            ("code".to_owned(), JsValue::from(self.code.as_str())),
            ("message".to_owned(), JsValue::from(self.message.as_str())),
        ];
        for (key, value) in [
            ("path", self.path()),
            ("formula", self.formula()),
            ("variable", self.variable()),
            ("suggestedRemediation", self.suggested_remediation()),
        ] {
            if let Some(text) = value {
                entries.push((key.to_owned(), JsValue::from(text)));
            }
        }
        if let Some(details) = &self.details {
            entries.push(("details".to_owned(), JsValue::Object(details.clone())));
        }
        JsValue::Object(entries)
    }
}

impl std::fmt::Display for EngineError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(formatter, "{}: {}", self.code.as_str(), self.message)
    }
}

impl std::error::Error for EngineError {}

/// `makeError(code, message, details?)`.
#[must_use]
pub fn make_error(
    code: ErrorCode,
    message: impl Into<String>,
    details: Option<Details>,
) -> EngineError {
    EngineError {
        code,
        message: message.into(),
        details,
    }
}

/// What the reference does that a value on the wire cannot reproduce: it calls
/// the caller's code (a getter, a `toString`), or it throws something other
/// than a `CalculationEngineError` (a `TypeError` from a symbol). The port
/// stops and says so instead of guessing.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Unmodelled {
    pub reason: String,
}

impl Unmodelled {
    #[must_use]
    pub fn new(reason: impl Into<String>) -> Unmodelled {
        Unmodelled {
            reason: reason.into(),
        }
    }
}

/// The failure of a function that takes JavaScript values: an engine error, or
/// a case the wire cannot model.
#[derive(Clone, Debug)]
pub enum Failure {
    Engine(EngineError),
    Unmodelled(Unmodelled),
}

impl From<EngineError> for Failure {
    fn from(error: EngineError) -> Failure {
        Failure::Engine(error)
    }
}

impl From<Unmodelled> for Failure {
    fn from(unmodelled: Unmodelled) -> Failure {
        Failure::Unmodelled(unmodelled)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // The 46 entries of ERROR_CODES, key and value, as printed by
    // `Object.entries(ERROR_CODES)` under tsx from `src/errors/codes.ts`.
    const REFERENCE: &str = "EXPRESSION_TOO_LONG=ERR_EXPRESSION_TOO_LONG,INVALID_TOKEN=ERR_INVALID_TOKEN,INVALID_IDENTIFIER=ERR_INVALID_IDENTIFIER,RESERVED_IDENTIFIER=ERR_RESERVED_IDENTIFIER,IDENTIFIER_TOO_LONG=ERR_IDENTIFIER_TOO_LONG,NUMBER_LITERAL_TOO_LONG=ERR_NUMBER_LITERAL_TOO_LONG,INVALID_NUMERIC_INPUT=INVALID_NUMERIC_INPUT,NON_FINITE_NUMBER=ERR_NON_FINITE_NUMBER,NON_FINITE_RESULT=NON_FINITE_RESULT,NUMERIC_OVERFLOW=NUMERIC_OVERFLOW,UNSAFE_NUMERIC_RANGE=UNSAFE_NUMERIC_RANGE,PARSE_ERROR=ERR_PARSE_ERROR,UNSUPPORTED_SYNTAX=ERR_UNSUPPORTED_SYNTAX,UNKNOWN_IDENTIFIER=ERR_UNKNOWN_IDENTIFIER,UNKNOWN_FUNCTION=ERR_UNKNOWN_FUNCTION,INVALID_FUNCTION_ARITY=ERR_INVALID_FUNCTION_ARITY,AST_TOO_DEEP=ERR_AST_TOO_DEEP,AST_TOO_LARGE=ERR_AST_TOO_LARGE,EXPONENT_TOO_LARGE=ERR_EXPONENT_TOO_LARGE,RESULT_MAGNITUDE_EXCEEDED=ERR_RESULT_MAGNITUDE_EXCEEDED,ARITHMETIC_WORK_EXCEEDED=ERR_ARITHMETIC_WORK_EXCEEDED,DIVISION_BY_ZERO=ERR_DIVISION_BY_ZERO,DOMAIN_ERROR=DOMAIN_ERROR,MISSING_INPUT=ERR_MISSING_INPUT,INVALID_INPUT=ERR_INVALID_INPUT,INVALID_INPUT_SHAPE=INVALID_INPUT_SHAPE,UNSUPPORTED_INPUT_FIELD=UNSUPPORTED_INPUT_FIELD,INVALID_QUANTITY=INVALID_QUANTITY,INVALID_FORMULA_INPUTS=INVALID_FORMULA_INPUTS,INVALID_METADATA=INVALID_METADATA,INVALID_UNCERTAINTY=ERR_INVALID_UNCERTAINTY,INVALID_DISTRIBUTION=INVALID_DISTRIBUTION,INVALID_TYPE_B_CONFIGURATION=INVALID_TYPE_B_CONFIGURATION,INVALID_CORRELATION=ERR_INVALID_CORRELATION,INVALID_COVERAGE_PROBABILITY=ERR_INVALID_COVERAGE_PROBABILITY,INVALID_PROBABILITY=INVALID_PROBABILITY,INVALID_DEGREES_OF_FREEDOM=INVALID_DEGREES_OF_FREEDOM,INVALID_STATISTIC_INPUT=INVALID_STATISTIC_INPUT,INVALID_COVARIANCE_MATRIX=INVALID_COVARIANCE_MATRIX,DUPLICATE_RELATIONSHIP=DUPLICATE_RELATIONSHIP,INVALID_RELATIONSHIP=INVALID_RELATIONSHIP,UNKNOWN_RELATIONSHIP_SYMBOL=UNKNOWN_RELATIONSHIP_SYMBOL,CONFLICTING_RELATIONSHIP_FIELDS=CONFLICTING_RELATIONSHIP_FIELDS,NON_DIFFERENTIABLE_MODEL=NON_DIFFERENTIABLE_MODEL,INCOMPATIBLE_COMPILED_FORMULA=INCOMPATIBLE_COMPILED_FORMULA,INVALID_OPTIONS=ERR_INVALID_OPTIONS";

    #[test]
    fn every_code_of_the_reference_in_its_order() {
        let ours: Vec<String> = ErrorCode::ALL
            .iter()
            .map(|code| format!("{}={}", code.key(), code.as_str()))
            .collect();
        assert_eq!(ours.join(","), REFERENCE);
        for code in ErrorCode::ALL {
            assert_eq!(ErrorCode::from_code(code.as_str()), Some(*code));
        }
        assert_eq!(ErrorCode::from_code("ERR_NOPE"), None);
    }

    #[test]
    fn derived_fields_follow_the_constructor() {
        // new CalculationEngineError(code, "m", { path: "a", formula: 3, variable: "x" }).toJSON()
        // under tsx: {"code":"ERR_INVALID_INPUT","message":"m","path":"a","variable":"x",
        // "details":{"path":"a","formula":3,"variable":"x"}}
        let error = make_error(
            ErrorCode::InvalidInput,
            "m",
            Some(details! { "path" => "a", "formula" => 3.0, "variable" => "x" }),
        );
        assert_eq!(error.path(), Some("a"));
        assert_eq!(error.formula(), None);
        assert_eq!(error.variable(), Some("x"));
        assert_eq!(error.suggested_remediation(), None);
        let text = crate::value::tjson::encode_to_string(&error.to_structured());
        assert_eq!(
            text,
            r#"{"code":"ERR_INVALID_INPUT","message":"m","path":"a","variable":"x","details":{"path":"a","formula":3,"variable":"x"}}"#
        );
        let bare = make_error(
            ErrorCode::DivisionByZero,
            "Division by zero is not allowed.",
            None,
        );
        assert_eq!(
            crate::value::tjson::encode_to_string(&bare.to_structured()),
            r#"{"code":"ERR_DIVISION_BY_ZERO","message":"Division by zero is not allowed."}"#
        );
    }

    #[test]
    fn set_detail_behaves_like_a_spread() {
        let mut details = details! { "a" => 1.0, "b" => 2.0 };
        set_detail(&mut details, "a", JsValue::from(3.0));
        set_detail(&mut details, "c", JsValue::from(4.0));
        let keys: Vec<&str> = details.iter().map(|(key, _)| key.as_str()).collect();
        assert_eq!(keys, ["a", "b", "c"]);
        assert!(
            matches!(details.first(), Some((_, JsValue::Number(n))) if n.to_bits() == 3.0f64.to_bits())
        );
    }
}
