//! The typed results the calculation layer returns. Every number is text the
//! number layer has already formatted (SPEC.md, section 2.3), except a whole
//! count, which the writer turns into decimal text itself: no response holds a
//! JSON number computed by the engine. Infinite degrees of freedom are the text
//! `Infinity`; a value that does not exist is `None`, written `null`.

use super::diagnostic::Diagnostic;
use super::request::{QuantityMeta, UncertaintyKind};

/// `formula.check`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FormulaCheckResult {
    pub variables: Vec<String>,
    pub node_count: u64,
    pub depth: u64,
}

/// `formula.evaluate`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FormulaEvaluateResult {
    pub value: String,
}

/// One line of the uncertainty budget (SPEC.md, section 4.3).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BudgetEntry {
    pub symbol: String,
    pub kind: UncertaintyKind,
    pub estimate: String,
    pub variance: String,
    pub standard_uncertainty: String,
    /// `Infinity` for infinite degrees of freedom.
    pub degrees_of_freedom: String,
    pub sensitivity: String,
    pub contribution: String,
    /// `None` (null) where the combined variance is zero and the share does not exist.
    pub share: Option<String>,
    /// Carried from the request untouched.
    pub meta: QuantityMeta,
}

/// The second-order assessment (SPEC.md, section 6), each to 6 significant digits.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SecondOrderResult {
    pub estimate_shift: String,
    pub variance: String,
    /// `None` (null) when the second-order variance is negative.
    pub standard_uncertainty: Option<String>,
    /// `None` (null) when the combined uncertainty is zero or the second-order variance is negative.
    pub relative_increase: Option<String>,
}

/// An interval of Monte Carlo results.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Interval {
    pub low: String,
    pub high: String,
}

/// The validation of a GUM result against Monte Carlo (JCGM 101, clause 8).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct McCheck {
    pub d_low: String,
    pub d_high: String,
    pub delta: String,
    pub validated: bool,
}

/// What a Monte Carlo run reports (SPEC.md, section 7), to 6 significant digits.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MonteCarloResult {
    pub trials: u64,
    /// `None` for a fixed number of trials.
    pub stabilized: Option<bool>,
    /// The seed used, as decimal text.
    pub seed: String,
    /// `None` where the mean does not exist (a t input with two degrees of freedom or fewer).
    pub mean: Option<String>,
    pub standard_deviation: Option<String>,
    pub median: String,
    pub symmetric_interval: Interval,
    pub shortest_interval: Interval,
    pub skewness: Option<String>,
    pub excess_kurtosis: Option<String>,
    pub against_gum: McCheck,
    pub against_second_order: Option<McCheck>,
}

/// `model.evaluate`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ModelResult {
    pub value: String,
    pub combined_standard_uncertainty: String,
    /// `Infinity` for infinite degrees of freedom.
    pub effective_degrees_of_freedom: String,
    pub coverage_factor: String,
    /// `None` where the model fixes the coverage factor.
    pub coverage_probability: Option<String>,
    pub expanded_uncertainty: String,
    /// One entry per quantity, in the UTF-16 order of the symbols.
    pub budget: Vec<BudgetEntry>,
    pub second_order: Option<SecondOrderResult>,
    pub monte_carlo: Option<MonteCarloResult>,
}

/// `uncertainty.typeA`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TypeAResult {
    pub count: u64,
    pub mean: String,
    pub sample_variance: String,
    pub sample_standard_deviation: String,
    pub variance_of_mean: String,
    pub standard_uncertainty: String,
    pub degrees_of_freedom: String,
}

/// `uncertainty.typeB`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TypeBResult {
    /// The half-width, when the source has one.
    pub half_width: Option<String>,
    pub variance: String,
    pub standard_uncertainty: String,
}

/// `statistics.coverageFactor`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CoverageFactorResult {
    pub coverage_factor: String,
}

/// `statistics.studentTQuantile` and `statistics.normalQuantile`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct QuantileResult {
    pub quantile: String,
}

/// `statistics.studentTCdf`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CdfResult {
    pub cdf: String,
}

/// `statistics.welchSatterthwaite`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WelchSatterthwaiteResult {
    pub combined_variance: String,
    /// `Infinity` for infinite degrees of freedom.
    pub effective_degrees_of_freedom: String,
}

/// The result of one operation.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ResultBody {
    FormulaCheck(FormulaCheckResult),
    FormulaEvaluate(FormulaEvaluateResult),
    Model(Box<ModelResult>),
    TypeA(TypeAResult),
    TypeB(TypeBResult),
    CoverageFactor(CoverageFactorResult),
    Quantile(QuantileResult),
    Cdf(CdfResult),
    WelchSatterthwaite(WelchSatterthwaiteResult),
}

/// What the calculation layer hands back for a request that has a result.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Evaluated {
    /// The formula's normal form, for the operations that read a formula.
    pub normal_form: Option<String>,
    pub diagnostics: Vec<Diagnostic>,
    pub body: ResultBody,
}
