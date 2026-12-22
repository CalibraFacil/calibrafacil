//! The typed results the calculation layer returns. Every number is text the
//! number layer has already formatted (SPEC.md, section 2.3), except a whole
//! count, which the writer turns into decimal text itself: no response holds a
//! JSON number computed by the engine. Infinite degrees of freedom are the text
//! `Infinity`; a value that does not exist is `None`, written `null`.

use super::diagnostic::Diagnostic;
use super::error::Outcome;
use super::request::{QuantityMeta, UncertaintyKind};

/// A binary operator of a formula (SPEC.md, section 3).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum SyntaxOperator {
    Add,
    Subtract,
    Multiply,
    Divide,
    Power,
}

impl SyntaxOperator {
    /// The operator as a formula writes it.
    #[must_use]
    pub const fn symbol(self) -> &'static str {
        match self {
            SyntaxOperator::Add => "+",
            SyntaxOperator::Subtract => "-",
            SyntaxOperator::Multiply => "*",
            SyntaxOperator::Divide => "/",
            SyntaxOperator::Power => "^",
        }
    }
}

/// One node of a [`SyntaxTree`]. A child is the index of another node of the
/// same arena, which is smaller than the index of the node that holds it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SyntaxNode {
    /// A literal, as the canonical text of its exact value (it has no sign).
    Literal {
        value: String,
    },
    Variable {
        name: String,
    },
    /// Unary minus. Unary plus and parentheses are not nodes.
    Negate {
        operand: usize,
    },
    Binary {
        operator: SyntaxOperator,
        left: usize,
        right: usize,
    },
    Call {
        function: String,
        arguments: Vec<usize>,
    },
}

/// The tree of a formula as the calculation layer hands it over: a flat
/// arena, each child before the node that holds it, every node but the root
/// the child of exactly one node. The response writes it nested, with a stack
/// of its own: the depth of a tree is never a depth of calls.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct SyntaxTree {
    pub nodes: Vec<SyntaxNode>,
    pub root: usize,
}

/// `formula.check`. The normal form is [`Evaluated::normal_form`].
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FormulaCheckResult {
    /// The distinct variables of the formula, in UTF-16 order.
    pub variables: Vec<String>,
    /// The nodes of the tree.
    pub node_count: u64,
    /// The depth of the tree: a leaf is 1.
    pub depth: u64,
    /// The tree; `None` when the request asked for none (`options.tree`
    /// false).
    pub tree: Option<SyntaxTree>,
}

/// `formula.evaluate`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FormulaEvaluateResult {
    pub value: String,
}

/// What became of one step of a worksheet.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StepOutcome {
    /// The step's name, as the request gave it.
    pub name: String,
    /// The normal form of the step's formula; `None` when the formula is not
    /// read (it does not parse, or breaks a formula limit), in which case the
    /// step has failed.
    pub normal_form: Option<String>,
    /// The value (RN34 text), or the calculation error of this step alone,
    /// with the path of the field it is about (`input.steps[i].formula`).
    pub outcome: Outcome<String>,
}

/// `formula.evaluateSteps`: one outcome per step, in the order of the request.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FormulaEvaluateStepsResult {
    pub steps: Vec<StepOutcome>,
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
    /// What δ was formed from: `gum` (u_c), `secondOrder` (u₂) or
    /// `monteCarlo` (the run's u(y), where the result compared has a
    /// standard uncertainty of zero).
    pub delta_basis: &'static str,
    /// The standard errors of the run's two endpoints, which are those of
    /// `d_low` and `d_high`.
    pub standard_error_low: String,
    pub standard_error_high: String,
    /// Where each endpoint of the interval compared lies against the run's:
    /// `inside` (that end of the compared interval is inside the run's: it
    /// is shorter there), `outside` (longer there) or `equal`, decided
    /// exactly.
    pub side_low: &'static str,
    pub side_high: &'static str,
    /// Each endpoint's state: `within` (d + 2s ≤ δ), `undecided` or `beyond`
    /// (d − 2s > δ).
    pub state_low: &'static str,
    pub state_high: &'static str,
    /// `validated`, `notValidated` or `inconclusive` (SPEC 7).
    pub verdict: &'static str,
}

/// What a Monte Carlo run reports (SPEC.md, section 7), to 6 significant digits.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MonteCarloResult {
    pub trials: u64,
    /// `None` for a fixed number of trials.
    pub stabilized: Option<bool>,
    /// The cap on trials that held, for the adaptive procedure: the one the
    /// request stated, or the model's own (PROTOCOL.md 4.4). `None` for a
    /// fixed number of trials.
    pub trial_cap: Option<u64>,
    /// For the adaptive procedure: the tolerance its stopping test aimed at
    /// (δ/5, δ from the GUM u_c) and the one it reached. `None` for a fixed
    /// number of trials, and `tolerance` also where δ does not exist.
    pub tolerance: Option<String>,
    pub achieved_tolerance: Option<String>,
    /// The seed used, as decimal text.
    pub seed: String,
    /// The work the run did, in units of one arithmetic instruction (SPEC
    /// 7), and the limit it ran under, which its work never exceeds.
    pub work: u64,
    pub work_limit: u64,
    /// `None` where the mean does not exist (a t input with two degrees of freedom or fewer).
    pub mean: Option<String>,
    pub standard_deviation: Option<String>,
    pub median: String,
    pub symmetric_interval: Interval,
    pub shortest_interval: Interval,
    pub skewness: Option<String>,
    pub excess_kurtosis: Option<String>,
    /// `None` where the validation cannot be made: the numerical tolerance δ
    /// of JCGM 101 7.9.2 is formed from u(y), which is zero or does not exist.
    pub against_gum: Option<McCheck>,
    /// `None` as for `against_gum`, and where the second-order assessment was
    /// not made or its standard uncertainty does not exist.
    pub against_second_order: Option<McCheck>,
}

/// `model.evaluate`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ModelResult {
    pub value: String,
    /// u_c², exact, by the text rule of SPEC.md section 2.3.
    pub combined_variance: String,
    pub combined_standard_uncertainty: String,
    /// `Infinity` for infinite degrees of freedom.
    pub effective_degrees_of_freedom: String,
    pub coverage_factor: String,
    /// `None` where the model fixes the coverage factor.
    pub coverage_probability: Option<String>,
    /// The degrees of freedom the coverage factor was taken at (`Infinity`
    /// when infinite); `None` where the model fixes the coverage factor.
    pub coverage_degrees_of_freedom: Option<String>,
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
    /// The degrees of freedom the factor was taken at, after the rule.
    pub coverage_degrees_of_freedom: String,
}

/// `statistics.dominantCoverageFactor`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DominantCoverageFactorResult {
    /// The factor whose interval covers the probability under the
    /// convolution of the dominant distribution with the normal rest.
    pub convolution_coverage_factor: String,
    /// The dominant distribution's own factor (EA-4/02 S9.8, cg-18 B4).
    pub distribution_coverage_factor: String,
    /// The coverage probability that factor, as written, gives under the
    /// convolution.
    pub distribution_factor_coverage: String,
}

/// `model.estimate`: the price of a Monte Carlo run, in units of one
/// arithmetic instruction (SPEC 7), or why no run would be made.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum EstimateResult {
    Priced {
        /// The static work of one trial.
        trial_work: u64,
        /// The most work one trial can do.
        trial_work_bound: u64,
        /// The trials the run may have: a fixed run's, an adaptive run's cap.
        trials: u64,
        work_limit: u64,
        /// The most the run can spend: `trials` times `trial_work_bound`,
        /// at most `work_limit`.
        maximum_work: u64,
    },
    /// The `reason` a run would not be reported (`DIAG_MONTE_CARLO_UNAVAILABLE`).
    Unavailable(&'static str),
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

/// One measurand of `model.evaluateJoint`: its result as `model.evaluate`
/// gives it (without Monte Carlo), and its own diagnostics.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MeasurandResult {
    pub name: String,
    /// The normal form of the measurand's formula as written, for the input
    /// fingerprint; not written in the response.
    pub normal_form: String,
    pub result: ModelResult,
    pub diagnostics: Vec<Diagnostic>,
    /// The fingerprints `model.evaluate` gives the measurand's formula
    /// written out over its own quantities, relationships and coverage,
    /// without Monte Carlo (contract 1.4): what a measurand stored alone is
    /// verified by.
    pub input_fingerprint: String,
    pub result_fingerprint: String,
}

/// The joint Monte Carlo run of `model.evaluateJoint` (contract 1.4): its
/// trials, seed and work, and the sample covariance of the measurands beside
/// the exact one, with the standard error of each entry; `None` beside a
/// measurand whose run is not reported.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct JointMonteCarloResult {
    pub trials: u64,
    /// The trials in which every measurand run is defined: the covariance's.
    pub valid_trials: u64,
    pub seed: String,
    pub work: u64,
    pub work_limit: u64,
    pub covariance: Vec<Vec<Option<String>>>,
    pub covariance_standard_error: Vec<Vec<Option<String>>>,
}

/// `model.evaluateJoint`: each measurand's result, and the covariance and
/// correlation matrices of the results, rows and columns in the order of
/// the measurands. A correlation that does not exist (a variance of zero) is
/// `None`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct JointResult {
    pub measurands: Vec<MeasurandResult>,
    pub covariance: Vec<Vec<String>>,
    pub correlation: Vec<Vec<Option<String>>>,
    pub monte_carlo: Option<JointMonteCarloResult>,
}

/// One parameter of a fit.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FitParameter {
    pub name: String,
    pub value: String,
    pub standard_uncertainty: String,
}

/// Where a prediction of a fit is made, as the request gave it (canonical
/// text): `x` of a polynomial, or the regressors of a linear model.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum FitAt {
    Scalar(String),
    Vector(Vec<String>),
}

/// The fitted value at a stated point and its standard uncertainty, and,
/// when the request states a coverage, the coverage factor, the degrees of
/// freedom it was taken at and the expanded uncertainty.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FitPrediction {
    pub at: FitAt,
    pub value: String,
    pub standard_uncertainty: String,
    pub coverage_factor: Option<String>,
    pub coverage_degrees_of_freedom: Option<String>,
    pub expanded_uncertainty: Option<String>,
}

/// The fitted value at one of the fit's own points: its standard
/// uncertainty, the residual `y − ŷ`, and with a coverage the factor, its
/// degrees of freedom and the expanded uncertainty.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FitFitted {
    pub value: String,
    pub standard_uncertainty: String,
    pub residual: String,
    pub coverage_factor: Option<String>,
    pub coverage_degrees_of_freedom: Option<String>,
    pub expanded_uncertainty: Option<String>,
}

/// One observation as a quantity of a later request: its estimate, its
/// standard uncertainty (stated) or variance (from the residuals), and its
/// degrees of freedom.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FitObservation {
    pub name: String,
    pub estimate: String,
    /// `Ok(u)` for a `standardUncertainty`, `Err(v)` for a `variance`.
    pub uncertainty: Result<String, String>,
    pub degrees_of_freedom: String,
}

/// One parameter as a quantity stated by its influences: its estimate and
/// its sensitivity to each observation.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FitStated {
    pub name: String,
    pub estimate: String,
    pub sensitivities: Vec<(String, String)>,
}

/// `curve.fit` (SPEC.md 4.5).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FitResult {
    pub parameters: Vec<FitParameter>,
    /// The covariance matrix of the parameters, rows in their order.
    pub covariance: Vec<Vec<String>>,
    /// Their correlation coefficients; `None` beside a variance of zero.
    pub correlation: Vec<Vec<Option<String>>>,
    /// The degrees of freedom of the parameters' uncertainties: `n − p` when
    /// they are estimated from the residuals, `Infinity` when stated.
    pub degrees_of_freedom: String,
    /// `n − p`.
    pub residual_degrees_of_freedom: u64,
    /// `Σ w_i r_i²`: with stated uncertainties, the observed chi-squared.
    pub residual_sum_of_squares: String,
    /// `√(Σ w_i r_i² / (n − p))`, for uncertainties estimated from the
    /// residuals; `None` with stated ones.
    pub residual_standard_deviation: Option<String>,
    /// `1 − RSS/TSS`; `None` when the total sum of squares is zero.
    pub r_squared: Option<String>,
    pub predictions: Vec<FitPrediction>,
    /// The fitted value at each point, in the order of the points.
    pub fitted: Vec<FitFitted>,
    /// The fit as quantities of a later request (`None` when the
    /// observations and parameters together exceed 256 quantities).
    pub observations: Option<Vec<FitObservation>>,
    pub stated: Option<Vec<FitStated>>,
}

/// The result of one operation.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ResultBody {
    FormulaCheck(FormulaCheckResult),
    FormulaEvaluate(FormulaEvaluateResult),
    FormulaEvaluateSteps(FormulaEvaluateStepsResult),
    Model(Box<ModelResult>),
    TypeA(TypeAResult),
    TypeB(TypeBResult),
    CoverageFactor(CoverageFactorResult),
    Quantile(QuantileResult),
    Cdf(CdfResult),
    WelchSatterthwaite(WelchSatterthwaiteResult),
    Joint(Box<JointResult>),
    Fit(Box<FitResult>),
    DominantCoverageFactor(DominantCoverageFactorResult),
    Estimate(EstimateResult),
}

/// What the calculation layer hands back for a request that has a result.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Evaluated {
    /// The formula's normal form, for the three operations that read one
    /// formula (`formula.check`, `formula.evaluate`, `model.evaluate`); `None`
    /// for the others. A worksheet carries the normal form of each step in
    /// its [`StepOutcome`].
    pub normal_form: Option<String>,
    pub diagnostics: Vec<Diagnostic>,
    pub body: ResultBody,
}
