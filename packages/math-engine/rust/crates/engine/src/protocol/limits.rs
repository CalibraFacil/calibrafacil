//! Every limit the request boundary enforces (SPEC.md, section 10), as
//! constants. The caller can lower the formula limits inside their ceilings and
//! can raise nothing. `PROTOCOL.md` has the same table; a test keeps the two in
//! step.

/// The version of the contract of SPEC.md that these requests and responses follow.
pub const CONTRACT_VERSION: &str = "1.4";

/// The contract an input fingerprint names when its canonical document holds
/// something contract 1.3 added or changed and nothing whose computation
/// contract 1.4 changed or added (SPEC.md 9).
pub const CONTRACT_VERSION_1_3: &str = "1.3";

/// The contract an input fingerprint names when its canonical document holds
/// something contract 1.2 added to 1.1 and nothing whose computation contract
/// 1.3 changed or added (SPEC.md 9).
pub const CONTRACT_VERSION_1_2: &str = "1.2";

/// The contract an input fingerprint names when its canonical document holds
/// nothing that contract 1.1 did not define (SPEC.md 9): a request 1.1 could
/// make keeps the fingerprint it had, because its computation is unchanged.
pub const CONTRACT_VERSION_1_1: &str = "1.1";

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
/// Measurands of `model.evaluateJoint`.
pub const MAX_MEASURANDS: usize = 64;
/// The readings a Type A source may say are averaged now.
pub const MAX_AVERAGED_READINGS: u64 = 1_000_000_000;
/// The nodes of a formula once the measurands it names and the quantities
/// stated by their influences are written into it (SPEC.md 4.4). The
/// formula limits hold what a request writes; this holds what the engine
/// builds from it, below the 100 000 nodes the binary64 layers read
/// (`second_order::MAX_NODES`, `mc::program::MAX_NODES`) with room for the
/// linear terms a Monte Carlo run adds (at most 256 of 4 nodes).
pub const MAX_COMPOSED_NODES: usize = 65_536;
/// Points of a fit (`curve.fit`): exact normal equations over them cost
/// `O(n p²)` exact operations on values that grow with the powers of `x`.
pub const MAX_FIT_POINTS: usize = 1000;
/// The highest degree of a polynomial fit (NIST's Filip set has degree 10).
pub const MAX_FIT_DEGREE: u64 = 10;
/// The most regressors of a linear fit (NIST's Longley set has six).
pub const MAX_FIT_REGRESSORS: usize = 10;
/// The points a fit's predictions may be asked at.
pub const MAX_FIT_EVALUATIONS: usize = 64;
/// The longest prefix of a fit's observation names: a name is the prefix and
/// a 1-based index of at most four digits, a symbol of at most 256 bytes.
pub const MAX_FIT_PREFIX_BYTES: usize = 250;
/// Free metadata entries of one quantity.
pub const MAX_METADATA_ENTRIES: usize = 32;
/// Steps of a worksheet (`formula.evaluateSteps`). The request size and the
/// work budget bound a worksheet; this bounds the steps of tiny formulas
/// (4 096 steps of `x` are about 100 KB).
pub const MAX_STEPS: usize = 4096;
/// Values of a worksheet (`formula.evaluateSteps`).
pub const MAX_STEP_VALUES: usize = 16_384;
/// The tags of a request: `op`, and the `kind` of an uncertainty source, a
/// relationship or a Monte Carlo run. Every tag the protocol names is
/// shorter; a longer one is `ERR_STRING_TOO_LONG` before it is compared.
pub const MAX_TAG_BYTES: usize = 64;

/// Monte Carlo trials: the smallest and the largest a request may ask for.
pub const MC_MIN_TRIALS: u64 = 1_000;
pub const MC_MAX_TRIALS: u64 = 10_000_000;
/// Significant digits of u(y) the adaptive procedure may ask for.
pub const MC_MAX_SIGNIFICANT_DIGITS: u64 = 4;
/// The decimal places of a probability a Monte Carlo run can hold: it keeps
/// the probability as a ratio of 64-bit integers (PROTOCOL.md 4.4).
pub const MC_MAX_DECIMAL_PLACES: u32 = 18;
/// The smallest batch of the adaptive procedure (JCGM 101 7.9.4 b): the mc
/// layer's `MIN_BATCH_TRIALS`, which a test of the calculation layer checks.
pub const MC_MIN_BATCH_TRIALS: u64 = 10_000;
/// The batches the adaptive procedure runs before its first test: the mc
/// layer's `DEFAULT_MINIMUM_BATCHES`.
pub const MC_MINIMUM_BATCHES: u64 = 10;
/// The most work a Monte Carlo run may cost (SPEC.md section 7): the mc
/// layer's `cost::WORK_LIMIT`, about half a second of one native core.
pub const MC_WORK_LIMIT: u64 = 500_000_000;

/// The formula limits of SPEC.md, section 3 (PROTOCOL.md, section 9): one
/// type with the formula layer, which parses under them.
pub use crate::tree::{FormulaLimits, Limit};

/// Every boundary limit as `(name, value)`, for `info` and for `PROTOCOL.md`.
pub const BOUNDARY_LIMITS: [(&str, usize); 30] = [
    ("requestBytes", MAX_REQUEST_BYTES),
    ("nestingDepth", MAX_NESTING_DEPTH),
    ("keyBytes", MAX_KEY_BYTES),
    ("textBytes", MAX_TEXT_BYTES),
    ("shortTextBytes", MAX_SHORT_TEXT_BYTES),
    ("formulaBytes", MAX_FORMULA_BYTES),
    ("identifierBytes", MAX_IDENTIFIER_BYTES),
    ("tagBytes", MAX_TAG_BYTES),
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
    ("measurands", MAX_MEASURANDS),
    ("averagedReadings", 1_000_000_000),
    ("composedNodes", MAX_COMPOSED_NODES),
    ("monteCarloMinTrials", 1_000),
    ("monteCarloMaxTrials", 10_000_000),
    ("monteCarloMaxSignificantDigits", 4),
    ("monteCarloWork", 500_000_000),
    ("fitPoints", MAX_FIT_POINTS),
    ("fitDegree", 10),
    ("fitRegressors", MAX_FIT_REGRESSORS),
    ("fitEvaluations", MAX_FIT_EVALUATIONS),
    ("fitPrefixBytes", MAX_FIT_PREFIX_BYTES),
];
