//! The error model: a stable code, the path of the offending field, and
//! parameters as data. The English sentence is rendered from the code and the
//! parameters by [`render_message`] and nowhere else; it is never hashed.

use std::fmt;

/// Which part of the engine raises an error code.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Layer {
    /// The request layer: text, JSON and schema.
    Request,
    /// The calculation layers: formula, exact arithmetic, model, statistics.
    Calculation,
}

macro_rules! error_codes {
    ($($variant:ident, $text:literal, $layer:ident;)*) => {
        /// Every error code of the 1.0 engine. The code text is the contract;
        /// the variant names are the engine's.
        #[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
        pub enum ErrorCode {
            $($variant,)*
        }

        impl ErrorCode {
            /// Every code, in the order of the table in `PROTOCOL.md`.
            pub const ALL: &'static [ErrorCode] = &[$(ErrorCode::$variant,)*];

            /// The code as it is written in a response: `ERR_…`.
            #[must_use]
            pub const fn as_str(self) -> &'static str {
                match self {
                    $(ErrorCode::$variant => $text,)*
                }
            }

            /// Which layer raises the code.
            #[must_use]
            pub const fn layer(self) -> Layer {
                match self {
                    $(ErrorCode::$variant => Layer::$layer,)*
                }
            }

            /// The code whose text is `text`.
            #[must_use]
            pub fn from_text(text: &str) -> Option<ErrorCode> {
                match text {
                    $($text => Some(ErrorCode::$variant),)*
                    _ => None,
                }
            }
        }
    };
}

error_codes! {
    RequestTooLarge, "ERR_REQUEST_TOO_LARGE", Request;
    JsonSyntax, "ERR_JSON_SYNTAX", Request;
    InvalidUtf8, "ERR_INVALID_UTF8", Request;
    LoneSurrogate, "ERR_LONE_SURROGATE", Request;
    TrailingData, "ERR_TRAILING_DATA", Request;
    NestingTooDeep, "ERR_NESTING_TOO_DEEP", Request;
    DuplicateKey, "ERR_DUPLICATE_KEY", Request;
    StringTooLong, "ERR_STRING_TOO_LONG", Request;
    KeyTooLong, "ERR_KEY_TOO_LONG", Request;
    WrongType, "ERR_WRONG_TYPE", Request;
    UnknownField, "ERR_UNKNOWN_FIELD", Request;
    MissingField, "ERR_MISSING_FIELD", Request;
    MissingOneOf, "ERR_MISSING_ONE_OF", Request;
    ExclusiveFields, "ERR_EXCLUSIVE_FIELDS", Request;
    UnknownOperation, "ERR_UNKNOWN_OPERATION", Request;
    UnknownVariant, "ERR_UNKNOWN_VARIANT", Request;
    InvalidNumber, "ERR_INVALID_NUMBER", Request;
    NotAnInteger, "ERR_NOT_AN_INTEGER", Request;
    OutOfRange, "ERR_OUT_OF_RANGE", Request;
    CollectionTooLarge, "ERR_COLLECTION_TOO_LARGE", Request;
    TooFewItems, "ERR_TOO_FEW_ITEMS", Request;
    InvalidIdentifier, "ERR_INVALID_IDENTIFIER", Request;
    DuplicateItem, "ERR_DUPLICATE_ITEM", Request;
    InvalidProbability, "ERR_INVALID_PROBABILITY", Request;
    NotPositive, "ERR_NOT_POSITIVE", Request;
    NegativeValue, "ERR_NEGATIVE_VALUE", Request;
    InvalidLimits, "ERR_INVALID_LIMITS", Request;
    InvalidCorrelation, "ERR_INVALID_CORRELATION", Request;
    UnknownSymbol, "ERR_UNKNOWN_SYMBOL", Request;
    SelfRelationship, "ERR_SELF_RELATIONSHIP", Request;
    DuplicateRelationship, "ERR_DUPLICATE_RELATIONSHIP", Request;
    DerivedQuantity, "ERR_DERIVED_QUANTITY", Request;
    FormulaSyntax, "ERR_FORMULA_SYNTAX", Calculation;
    FormulaLimit, "ERR_FORMULA_LIMIT", Calculation;
    UnknownIdentifier, "ERR_UNKNOWN_IDENTIFIER", Calculation;
    UnknownFunction, "ERR_UNKNOWN_FUNCTION", Calculation;
    WrongArity, "ERR_WRONG_ARITY", Calculation;
    UnusedQuantity, "ERR_UNUSED_QUANTITY", Calculation;
    Domain, "ERR_DOMAIN", Calculation;
    DivisionByZero, "ERR_DIVISION_BY_ZERO", Calculation;
    WorkExceeded, "ERR_WORK_EXCEEDED", Calculation;
    RoundingUndecided, "ERR_ROUNDING_UNDECIDED", Calculation;
    ResultRange, "ERR_RESULT_RANGE", Calculation;
    NonDifferentiableModel, "ERR_NON_DIFFERENTIABLE_MODEL", Calculation;
    DerivativeUndefined, "ERR_DERIVATIVE_UNDEFINED", Calculation;
    InvalidCovariance, "ERR_INVALID_COVARIANCE", Calculation;
    CovarianceNotPsd, "ERR_COVARIANCE_NOT_PSD", Calculation;
    DegreesOfFreedomBelowOne, "ERR_DEGREES_OF_FREEDOM_BELOW_ONE", Calculation;
    DependencyFailed, "ERR_DEPENDENCY_FAILED", Calculation;
    SingularDesign, "ERR_SINGULAR_DESIGN", Calculation;
    Internal, "ERR_INTERNAL", Calculation;
}

/// The value of one parameter. A number is carried as decimal text: no
/// response holds a JSON number computed by the engine.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Param {
    Text(String),
    List(Vec<String>),
    Flag(bool),
}

/// The parameters of an error or a diagnostic: named values, in the order the
/// code defines them.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Params(Vec<(&'static str, Param)>);

impl Params {
    /// No parameters.
    #[must_use]
    pub fn new() -> Params {
        Params(Vec::new())
    }

    /// Adds a text parameter.
    #[must_use]
    pub fn text(mut self, name: &'static str, value: impl Into<String>) -> Params {
        self.0.push((name, Param::Text(value.into())));
        self
    }

    /// Adds a whole number, carried as decimal text.
    #[must_use]
    pub fn int(mut self, name: &'static str, value: usize) -> Params {
        self.0.push((name, Param::Text(value.to_string())));
        self
    }

    /// Adds a whole number that does not fit a `usize`, carried as decimal text.
    #[must_use]
    pub fn big_int(mut self, name: &'static str, value: u64) -> Params {
        self.0.push((name, Param::Text(value.to_string())));
        self
    }

    /// Adds a list of texts.
    #[must_use]
    pub fn list<I, S>(mut self, name: &'static str, values: I) -> Params
    where
        I: IntoIterator<Item = S>,
        S: Into<String>,
    {
        self.0.push((
            name,
            Param::List(values.into_iter().map(Into::into).collect()),
        ));
        self
    }

    /// Adds a flag.
    #[must_use]
    pub fn flag(mut self, name: &'static str, value: bool) -> Params {
        self.0.push((name, Param::Flag(value)));
        self
    }

    /// The parameters in order.
    #[must_use]
    pub fn entries(&self) -> &[(&'static str, Param)] {
        &self.0
    }

    /// The parameter `name`.
    #[must_use]
    pub fn get(&self, name: &str) -> Option<&Param> {
        self.0
            .iter()
            .find(|(key, _)| *key == name)
            .map(|(_, value)| value)
    }

    /// The text of the parameter `name`, when it is a text.
    #[must_use]
    pub fn get_text(&self, name: &str) -> Option<&str> {
        match self.get(name) {
            Some(Param::Text(text)) => Some(text),
            _ => None,
        }
    }
}

/// A refusal: the code, the path of the field it is about (the empty string
/// when it is about the request as a whole) and its parameters.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ProtocolError {
    pub code: ErrorCode,
    pub path: String,
    pub params: Params,
}

/// The result of a step of the request layer.
pub type Outcome<T> = Result<T, ProtocolError>;

impl ProtocolError {
    /// An error at `path`.
    #[must_use]
    pub fn new(code: ErrorCode, path: impl Into<String>, params: Params) -> ProtocolError {
        ProtocolError {
            code,
            path: path.into(),
            params,
        }
    }

    /// The English sentence for this error, from its code and parameters.
    #[must_use]
    pub fn message(&self) -> String {
        render_message(self.code, &self.params)
    }
}

impl fmt::Display for ProtocolError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            formatter,
            "{} at \"{}\": {}",
            self.code.as_str(),
            self.path,
            self.message()
        )
    }
}

impl std::error::Error for ProtocolError {}

fn text<'p>(params: &'p Params, name: &str) -> &'p str {
    params.get_text(name).unwrap_or("?")
}

fn list(params: &Params, name: &str) -> String {
    match params.get(name) {
        Some(Param::List(items)) => items.join(", "),
        Some(Param::Text(item)) => item.clone(),
        _ => "?".to_owned(),
    }
}

/// The English message of an error: a function of the code and the
/// parameters alone.
#[must_use]
pub fn render_message(code: ErrorCode, params: &Params) -> String {
    match code {
        ErrorCode::RequestTooLarge => {
            format!("The request is larger than {} bytes.", text(params, "maximum"))
        }
        ErrorCode::JsonSyntax => format!(
            "The request is not valid JSON ({}) at byte {}.",
            text(params, "reason").replace('_', " "),
            text(params, "offset")
        ),
        ErrorCode::InvalidUtf8 => format!(
            "The request is not valid UTF-8 at byte {}.",
            text(params, "offset")
        ),
        ErrorCode::LoneSurrogate => format!(
            "A string holds a lone surrogate escape at byte {}.",
            text(params, "offset")
        ),
        ErrorCode::TrailingData => format!(
            "Data follows the end of the JSON text at byte {}.",
            text(params, "offset")
        ),
        ErrorCode::NestingTooDeep => format!(
            "The request nests arrays and objects deeper than {} levels.",
            text(params, "maximum")
        ),
        ErrorCode::DuplicateKey => format!(
            "The member \"{}\" appears twice in one object.",
            text(params, "key")
        ),
        ErrorCode::StringTooLong => {
            format!("The string is longer than {} bytes.", text(params, "maximum"))
        }
        ErrorCode::KeyTooLong => format!(
            "The member name is longer than {} bytes.",
            text(params, "maximum")
        ),
        ErrorCode::WrongType => {
            let expected = match text(params, "expected") {
                "decimal" => "a number (a JSON number or a string of decimal text)",
                other => other,
            };
            format!("Expected {expected}, found {}.", text(params, "found"))
        }
        ErrorCode::UnknownField => format!(
            "The field \"{}\" is not part of the schema at this place.",
            text(params, "field")
        ),
        ErrorCode::MissingField => {
            format!("The required field \"{}\" is missing.", text(params, "field"))
        }
        ErrorCode::MissingOneOf => format!("One of {} is required.", list(params, "fields")),
        ErrorCode::ExclusiveFields => {
            format!("Only one of {} may be given.", list(params, "fields"))
        }
        ErrorCode::UnknownOperation => format!(
            "\"{}\" is not an operation of this engine; they are {}.",
            text(params, "value"),
            list(params, "allowed")
        ),
        ErrorCode::UnknownVariant => format!(
            "\"{}\" is not one of {}.",
            text(params, "value"),
            list(params, "allowed")
        ),
        ErrorCode::InvalidNumber => match text(params, "reason") {
            "too_long" => format!(
                "A number is written with at most {} characters.",
                text(params, "maximum")
            ),
            "exponent" => match params.get_text("maximum") {
                Some(maximum) => format!(
                    "A number's leading digit is at most 10^{maximum}."
                ),
                None => format!(
                    "A number's last non-zero digit is at least 10^{}.",
                    text(params, "minimum")
                ),
            },
            _ => "The text is not a decimal number: write digits, an optional fraction and an optional exponent, as JSON does."
                .to_owned(),
        },
        ErrorCode::NotAnInteger => "The value must be a whole number.".to_owned(),
        ErrorCode::OutOfRange => format!(
            "The value must be between {} and {}.",
            text(params, "minimum"),
            text(params, "maximum")
        ),
        ErrorCode::CollectionTooLarge => format!(
            "At most {} items are accepted ({}).",
            text(params, "maximum"),
            text(params, "scope")
        ),
        ErrorCode::TooFewItems => format!("At least {} items are required.", text(params, "minimum")),
        ErrorCode::InvalidIdentifier => match text(params, "reason") {
            "empty" => "A name cannot be empty.".to_owned(),
            "too_long" => format!(
                "A name is at most {} bytes long.",
                text(params, "maximum")
            ),
            "first_character" => {
                "A name starts with a letter or an underscore (ASCII only).".to_owned()
            }
            _ => "A name holds ASCII letters, digits and underscores only.".to_owned(),
        },
        ErrorCode::DuplicateItem => format!(
            "\"{}\" is listed more than once.",
            text(params, "item")
        ),
        ErrorCode::InvalidProbability => {
            "A probability is strictly between 0 and 1.".to_owned()
        }
        ErrorCode::NotPositive => "The value must be greater than zero.".to_owned(),
        ErrorCode::NegativeValue => "The value must not be negative.".to_owned(),
        ErrorCode::InvalidLimits => {
            "The upper limit must not be below the lower limit.".to_owned()
        }
        ErrorCode::InvalidCorrelation => {
            "A correlation coefficient is between -1 and 1.".to_owned()
        }
        ErrorCode::UnknownSymbol => format!(
            "\"{}\" is not one of the quantities.",
            text(params, "symbol")
        ),
        ErrorCode::SelfRelationship => format!(
            "A relationship joins two different quantities, not \"{}\" with itself.",
            text(params, "symbol")
        ),
        ErrorCode::DuplicateRelationship => format!(
            "The pair \"{}\" and \"{}\" is given more than once.",
            text(params, "first"),
            text(params, "second")
        ),
        ErrorCode::DerivedQuantity => format!(
            "\"{}\" is stated by its influences; only a quantity with a source of its own can stand here.",
            text(params, "symbol")
        ),
        ErrorCode::FormulaSyntax => match params.get_text("found") {
            Some("") => format!(
                "The formula ends at position {} where it needs more.",
                text(params, "position")
            ),
            Some(found) => format!(
                "The formula is not valid at position {} (\"{found}\").",
                text(params, "position")
            ),
            None => format!(
                "The formula is not valid at position {}.",
                text(params, "position")
            ),
        },
        ErrorCode::FormulaLimit => format!(
            "The formula exceeds the limit {} ({}).",
            text(params, "limit"),
            text(params, "maximum")
        ),
        ErrorCode::UnknownIdentifier => format!(
            "\"{}\" is not one of the quantities.",
            text(params, "identifier")
        ),
        ErrorCode::UnknownFunction => format!(
            "\"{}\" is not a function of the formula language.",
            text(params, "function")
        ),
        ErrorCode::WrongArity => {
            let minimum = text(params, "minimum");
            let count = match params.get_text("maximum") {
                None => format!("at least {minimum}"),
                Some(maximum) if maximum == minimum => minimum.to_owned(),
                Some(maximum) => format!("{minimum} to {maximum}"),
            };
            let noun = if count == "1" { "argument" } else { "arguments" };
            format!(
                "{} takes {count} {noun}, not {}.",
                text(params, "function"),
                text(params, "found")
            )
        }
        ErrorCode::UnusedQuantity => format!(
            "The quantity \"{}\" does not appear in the formula.",
            text(params, "symbol")
        ),
        ErrorCode::Domain => format!(
            "{} is not defined at {}.",
            text(params, "function"),
            text(params, "argument")
        ),
        ErrorCode::DivisionByZero => "A division by zero.".to_owned(),
        ErrorCode::WorkExceeded => {
            "The calculation exceeds the work the engine allows a request.".to_owned()
        }
        ErrorCode::RoundingUndecided => format!(
            "The correct rounding of {} could not be decided within the precision cap.",
            text(params, "function")
        ),
        ErrorCode::ResultRange => {
            "A value is outside the range the engine represents exactly.".to_owned()
        }
        ErrorCode::NonDifferentiableModel => format!(
            "The model uses {} on \"{}\", which has no derivative the engine will invent: give an explicit sensitivity coefficient.",
            text(params, "function"),
            text(params, "quantity")
        ),
        ErrorCode::InvalidCovariance => format!(
            "The covariance of \"{}\" and \"{}\" is not possible for their uncertainties.",
            text(params, "first"),
            text(params, "second")
        ),
        ErrorCode::DerivativeUndefined => format!(
            "The derivative of {} has no value at the estimate of \"{}\": its rule divides by zero.",
            text(params, "function"),
            text(params, "quantity")
        ),
        ErrorCode::CovarianceNotPsd => format!(
            "The relationships are not possible together: the covariance matrix is not positive semidefinite (it fails at \"{}\").",
            text(params, "symbol")
        ),
        ErrorCode::DegreesOfFreedomBelowOne => format!(
            "The truncated rule needs at least 1 degree of freedom, and there are {}: no t table has a lower integer.",
            text(params, "degreesOfFreedom")
        ),
        ErrorCode::DependencyFailed => format!(
            "The step uses \"{}\", an earlier step that failed.",
            text(params, "step")
        ),
        ErrorCode::SingularDesign => format!(
            "The points do not determine the {} parameters of the model: its normal equations are singular.",
            text(params, "parameters")
        ),
        ErrorCode::Internal => format!(
            "An internal check failed at {}; this is a defect of the engine.",
            text(params, "site")
        ),
    }
}
