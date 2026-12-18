//! Every limit the request boundary enforces (SPEC.md, section 10), as
//! constants. The caller can lower the formula limits inside their ceilings and
//! can raise nothing. `PROTOCOL.md` has the same table; a test keeps the two in
//! step.

/// The version of the contract of SPEC.md that these requests and responses follow.
pub const CONTRACT_VERSION: &str = "1.0";

/// The request text, in bytes.
pub const MAX_REQUEST_BYTES: usize = 16_777_216;
/// Nesting of arrays and objects. The deepest legitimate request is 7 levels.
pub const MAX_NESTING_DEPTH: usize = 32;
/// A member name, decoded, in bytes.
pub const MAX_KEY_BYTES: usize = 256;
/// A string that carries text of a person (notes, a metadata value), in bytes.
pub const MAX_TEXT_BYTES: usize = 4096;
/// A short label (unit, source, certificate identifier, calibration date), in bytes.
pub const MAX_SHORT_TEXT_BYTES: usize = 256;
/// A formula, in bytes: the ceiling of `maxExpressionLength`.
pub const MAX_FORMULA_BYTES: usize = 20_000;
/// A quantity symbol or a variable name, in bytes: the ceiling of `maxIdentifierLength`.
pub const MAX_IDENTIFIER_BYTES: usize = 256;
/// The text of one number (a JSON number token or a string of decimal text), in bytes.
pub const MAX_NUMBER_TOKEN_BYTES: usize = 512;
/// The largest decimal exponent of the leading digit of a number: with at most
/// 512 digits the value is below 10^4932, which is below 2^16384.
pub const MAX_DECIMAL_EXPONENT: i64 = 4931;
/// The smallest decimal exponent of the last non-zero digit of a number: the
/// denominator of its exact value is at most 10^4932, below 2^16384. With
/// [`MAX_DECIMAL_EXPONENT`] this makes every number a request accepts an exact
/// value of the number layer (numerator and denominator below 2^16384).
pub const MIN_LAST_DIGIT_EXPONENT: i64 = -4932;
/// The longest string the reader decodes anywhere, in bytes.
pub const MAX_ANY_STRING_BYTES: usize = MAX_FORMULA_BYTES;

/// Input quantities of a model.
pub const MAX_QUANTITIES: usize = 256;
/// Values of a formula evaluation, and names of a formula check.
pub const MAX_VARIABLES: usize = 256;
/// Terms of a Welch-Satterthwaite request.
pub const MAX_TERMS: usize = 256;
/// Observations of one series.
pub const MAX_OBSERVATIONS: usize = 10_000;
/// Observations of all the series of one request.
pub const MAX_TOTAL_OBSERVATIONS: usize = 100_000;
/// Relationships (or term correlations) of one request: every pair of 256 quantities.
pub const MAX_RELATIONSHIPS: usize = 32_640;
/// Free metadata entries of one quantity.
pub const MAX_METADATA_ENTRIES: usize = 32;
/// Steps of a worksheet (`formula.evaluateSteps`).
pub const MAX_STEPS: usize = 256;
/// Values of a worksheet (`formula.evaluateSteps`).
pub const MAX_STEP_VALUES: usize = 1024;

/// Monte Carlo trials: the smallest and the largest a request may ask for.
pub const MC_MIN_TRIALS: u64 = 1_000;
pub const MC_MAX_TRIALS: u64 = 10_000_000;
/// Significant digits of u(y) the adaptive procedure may ask for.
pub const MC_MAX_SIGNIFICANT_DIGITS: u64 = 4;

/// The formula limits of SPEC.md, section 3.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct FormulaLimits {
    pub max_expression_length: usize,
    pub max_ast_depth: usize,
    pub max_ast_nodes: usize,
    pub max_identifier_length: usize,
    pub max_number_literal_length: usize,
    pub max_significant_digits: usize,
    pub max_exponent_magnitude: usize,
}

impl FormulaLimits {
    /// What a request that names no limit gets (the defaults of 0.7.0).
    pub const DEFAULT: FormulaLimits = FormulaLimits {
        max_expression_length: 2000,
        max_ast_depth: 256,
        max_ast_nodes: 512,
        max_identifier_length: 96,
        max_number_literal_length: 128,
        max_significant_digits: 128,
        max_exponent_magnitude: 12,
    };

    /// The most a request may ask for. A limit above its ceiling is refused.
    pub const CEILING: FormulaLimits = FormulaLimits {
        max_expression_length: MAX_FORMULA_BYTES,
        max_ast_depth: 512,
        max_ast_nodes: 10_000,
        max_identifier_length: MAX_IDENTIFIER_BYTES,
        max_number_literal_length: MAX_NUMBER_TOKEN_BYTES,
        max_significant_digits: 512,
        max_exponent_magnitude: 4931,
    };

    /// The names of the limits in a request, in the order of the struct.
    pub const FIELDS: [&'static str; 7] = [
        "maxExpressionLength",
        "maxAstDepth",
        "maxAstNodes",
        "maxIdentifierLength",
        "maxNumberLiteralLength",
        "maxSignificantDigits",
        "maxExponentMagnitude",
    ];

    /// The smallest value of the limit at `index` (an exponent magnitude may be 0).
    pub(super) const fn floor(index: usize) -> usize {
        if index == 6 { 0 } else { 1 }
    }

    /// The limits as `(name, value)` in the order of [`Self::FIELDS`].
    #[must_use]
    pub fn entries(&self) -> [(&'static str, usize); 7] {
        [
            ("maxExpressionLength", self.max_expression_length),
            ("maxAstDepth", self.max_ast_depth),
            ("maxAstNodes", self.max_ast_nodes),
            ("maxIdentifierLength", self.max_identifier_length),
            ("maxNumberLiteralLength", self.max_number_literal_length),
            ("maxSignificantDigits", self.max_significant_digits),
            ("maxExponentMagnitude", self.max_exponent_magnitude),
        ]
    }

    /// The limit at `index` of [`Self::FIELDS`], mutably.
    pub(super) fn slot(&mut self, index: usize) -> Option<&mut usize> {
        match index {
            0 => Some(&mut self.max_expression_length),
            1 => Some(&mut self.max_ast_depth),
            2 => Some(&mut self.max_ast_nodes),
            3 => Some(&mut self.max_identifier_length),
            4 => Some(&mut self.max_number_literal_length),
            5 => Some(&mut self.max_significant_digits),
            6 => Some(&mut self.max_exponent_magnitude),
            _ => None,
        }
    }

    /// The ceiling of the limit at `index`.
    pub(super) fn ceiling(index: usize) -> usize {
        Self::CEILING
            .entries()
            .get(index)
            .map_or(0, |(_, value)| *value)
    }
}

impl Default for FormulaLimits {
    fn default() -> FormulaLimits {
        FormulaLimits::DEFAULT
    }
}

/// Every boundary limit as `(name, value)`, for `info` and for `PROTOCOL.md`.
pub const BOUNDARY_LIMITS: [(&str, usize); 20] = [
    ("requestBytes", MAX_REQUEST_BYTES),
    ("nestingDepth", MAX_NESTING_DEPTH),
    ("keyBytes", MAX_KEY_BYTES),
    ("textBytes", MAX_TEXT_BYTES),
    ("shortTextBytes", MAX_SHORT_TEXT_BYTES),
    ("formulaBytes", MAX_FORMULA_BYTES),
    ("identifierBytes", MAX_IDENTIFIER_BYTES),
    ("numberTokenBytes", MAX_NUMBER_TOKEN_BYTES),
    ("quantities", MAX_QUANTITIES),
    ("variables", MAX_VARIABLES),
    ("terms", MAX_TERMS),
    ("observations", MAX_OBSERVATIONS),
    ("totalObservations", MAX_TOTAL_OBSERVATIONS),
    ("relationships", MAX_RELATIONSHIPS),
    ("metadataEntries", MAX_METADATA_ENTRIES),
    ("steps", MAX_STEPS),
    ("stepValues", MAX_STEP_VALUES),
    ("monteCarloMinTrials", 1_000),
    ("monteCarloMaxTrials", 10_000_000),
    ("monteCarloMaxSignificantDigits", 4),
];
