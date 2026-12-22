//! The typed requests: what the calculation layer receives. Every default is
//! resolved when the request is read, so a field is here with the value that
//! will be used. Every number is an exact [`Decimal`].

use std::collections::BTreeMap;

use super::decimal::Decimal;
use super::limits::FormulaLimits;

/// The operations of SPEC.md, section 8.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Operation {
    Info,
    FormulaCheck,
    FormulaEvaluate,
    FormulaEvaluateSteps,
    ModelEvaluate,
    UncertaintyTypeA,
    UncertaintyTypeB,
    StatisticsCoverageFactor,
    StatisticsStudentTQuantile,
    StatisticsStudentTCdf,
    StatisticsNormalQuantile,
    StatisticsWelchSatterthwaite,
    ModelEvaluateJoint,
    CurveFit,
    StatisticsDominantCoverageFactor,
    ModelEstimate,
}

impl Operation {
    /// Every operation, in the order of SPEC.md, section 8.
    pub const ALL: [Operation; 16] = [
        Operation::Info,
        Operation::FormulaCheck,
        Operation::FormulaEvaluate,
        Operation::FormulaEvaluateSteps,
        Operation::ModelEvaluate,
        Operation::ModelEvaluateJoint,
        Operation::ModelEstimate,
        Operation::CurveFit,
        Operation::UncertaintyTypeA,
        Operation::UncertaintyTypeB,
        Operation::StatisticsCoverageFactor,
        Operation::StatisticsStudentTQuantile,
        Operation::StatisticsStudentTCdf,
        Operation::StatisticsNormalQuantile,
        Operation::StatisticsWelchSatterthwaite,
        Operation::StatisticsDominantCoverageFactor,
    ];

    /// The name in the `op` member of a request.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Operation::Info => "info",
            Operation::FormulaCheck => "formula.check",
            Operation::FormulaEvaluate => "formula.evaluate",
            Operation::FormulaEvaluateSteps => "formula.evaluateSteps",
            Operation::ModelEvaluate => "model.evaluate",
            Operation::ModelEvaluateJoint => "model.evaluateJoint",
            Operation::ModelEstimate => "model.estimate",
            Operation::CurveFit => "curve.fit",
            Operation::UncertaintyTypeA => "uncertainty.typeA",
            Operation::UncertaintyTypeB => "uncertainty.typeB",
            Operation::StatisticsCoverageFactor => "statistics.coverageFactor",
            Operation::StatisticsStudentTQuantile => "statistics.studentTQuantile",
            Operation::StatisticsStudentTCdf => "statistics.studentTCdf",
            Operation::StatisticsNormalQuantile => "statistics.normalQuantile",
            Operation::StatisticsWelchSatterthwaite => "statistics.welchSatterthwaite",
            Operation::StatisticsDominantCoverageFactor => "statistics.dominantCoverageFactor",
        }
    }

    /// The operation named `name`.
    #[must_use]
    pub fn from_name(name: &str) -> Option<Operation> {
        Operation::ALL
            .iter()
            .copied()
            .find(|operation| operation.name() == name)
    }

    /// Whether the operation reads one formula, so that its input fingerprint
    /// carries the normal form in the member `formula`. A worksheet
    /// (`formula.evaluateSteps`) reads one formula per step, and its normal
    /// forms are in its steps.
    #[must_use]
    pub const fn has_formula(self) -> bool {
        matches!(
            self,
            Operation::FormulaCheck
                | Operation::FormulaEvaluate
                | Operation::ModelEvaluate
                | Operation::ModelEstimate
        )
    }
}

/// A value of the flat metadata of a quantity.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum MetaValue {
    Text(String),
    Bool(bool),
    Null,
}

/// What a request says about a quantity besides its numbers: carried to the
/// result untouched, and in no fingerprint.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct QuantityMeta {
    pub unit: Option<String>,
    pub source: Option<String>,
    pub certificate_id: Option<String>,
    pub calibration_date: Option<String>,
    pub notes: Option<String>,
    pub metadata: BTreeMap<String, MetaValue>,
}

/// A half-width, or the limits it is made from (SPEC.md, section 4.1).
///
/// The two are one input (SPEC.md, section 9): the input fingerprint holds
/// [`Bound::half_width`] whichever was given, so a calculation must read the
/// bound through that method and nothing else, or two requests with one
/// fingerprint could compute different numbers.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Bound {
    HalfWidth(Decimal),
    Limits { lower: Decimal, upper: Decimal },
}

impl Bound {
    /// The half-width: as given, or exactly `(upper − lower)/2`.
    #[must_use]
    pub fn half_width(&self) -> Decimal {
        match self {
            Bound::HalfWidth(half) => half.clone(),
            Bound::Limits { lower, upper } => Decimal::half_difference(upper, lower),
        }
    }
}

/// The kinds of uncertainty source of a quantity.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum UncertaintyKind {
    Standard,
    TypeA,
    Normal,
    Rectangular,
    Triangular,
    UShaped,
    Custom,
    Trapezoidal,
    CurvilinearTrapezoid,
    Influences,
}

impl UncertaintyKind {
    /// Every kind, in the order of the table of SPEC.md, section 4.1.
    pub const ALL: [UncertaintyKind; 10] = [
        UncertaintyKind::Standard,
        UncertaintyKind::TypeA,
        UncertaintyKind::Normal,
        UncertaintyKind::Rectangular,
        UncertaintyKind::Triangular,
        UncertaintyKind::UShaped,
        UncertaintyKind::Custom,
        UncertaintyKind::Trapezoidal,
        UncertaintyKind::CurvilinearTrapezoid,
        UncertaintyKind::Influences,
    ];

    /// The value of `kind` in a request.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            UncertaintyKind::Standard => "standard",
            UncertaintyKind::TypeA => "typeA",
            UncertaintyKind::Normal => "normal",
            UncertaintyKind::Rectangular => "rectangular",
            UncertaintyKind::Triangular => "triangular",
            UncertaintyKind::UShaped => "uShaped",
            UncertaintyKind::Custom => "custom",
            UncertaintyKind::Trapezoidal => "trapezoidal",
            UncertaintyKind::CurvilinearTrapezoid => "curvilinearTrapezoid",
            UncertaintyKind::Influences => "influences",
        }
    }

    /// The kind named `name`.
    #[must_use]
    pub fn from_name(name: &str) -> Option<UncertaintyKind> {
        UncertaintyKind::ALL
            .iter()
            .copied()
            .find(|kind| kind.name() == name)
    }
}

/// A standard deviation, given as itself or as its square (SPEC.md 4.1).
///
/// The two are one input when they are one number (SPEC.md 9): the input
/// fingerprint writes the standard deviation when the square root of the
/// variance is rational ([`Deviation::canonical`]), and the variance
/// otherwise, so that `0.1` given as a standard deviation and `0.01` given as
/// a variance have one fingerprint, while a variance such as `0.02`, whose
/// root no decimal holds, is kept exact.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Deviation {
    /// The standard deviation `s` (or a standard uncertainty `u`).
    Root(Decimal),
    /// Its square, the variance.
    Square(Decimal),
}

impl Deviation {
    /// The one form the fingerprint holds: the root when it is rational,
    /// else the variance.
    #[must_use]
    pub fn canonical(&self) -> Deviation {
        match self {
            Deviation::Root(root) => Deviation::Root(root.clone()),
            Deviation::Square(square) => match square.exact_root() {
                Some(root) => Deviation::Root(root),
                None => Deviation::Square(square.clone()),
            },
        }
    }
}

/// What is known about the uncertainty of one quantity: one source, one way.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Uncertainty {
    /// A standard uncertainty `u`, or its square: variance `u²`.
    Standard(Deviation),
    /// Repeated observations: variance `s²/m`, `n − 1` degrees of freedom
    /// unless given, with `m` the readings averaged now (`None`: the `n`
    /// observations themselves; a request that states `n` is resolved to
    /// `None`, PROTOCOL.md 1).
    TypeA {
        observations: Vec<Decimal>,
        averaged_readings: Option<u64>,
    },
    /// A Type A evaluation stated by its standard deviation of one reading
    /// (or its variance) from an earlier series or a pooled one: variance
    /// `s²/m`, with `m` the readings averaged now; its degrees of freedom are
    /// required (JCGM 101 6.4.9.6, EA-4/02 S2).
    TypeASummary {
        deviation: Deviation,
        averaged_readings: u64,
    },
    /// An expanded uncertainty `U` and its coverage factor `k`: variance `(U/k)²`.
    Normal {
        expanded_uncertainty: Decimal,
        coverage_factor: Decimal,
    },
    /// Half-width `a`: variance `a²/3`.
    Rectangular(Bound),
    /// Half-width `a`: variance `a²/6`.
    Triangular(Bound),
    /// Half-width `a`: variance `a²/2`.
    UShaped(Bound),
    /// Half-width `a` and divisor `d`: variance `(a/d)²`.
    Custom { bound: Bound, divisor: Decimal },
    /// Half-width `a` of the base and `β`, the ratio of the top's half-width
    /// to the base's (JCGM 101 6.4.4, GUM 4.3.9): variance `a²(1 + β²)/6`.
    Trapezoidal { bound: Bound, beta: Decimal },
    /// Half-width `a` whose limits are each known only to within `±d`
    /// (JCGM 101 6.4.3): variance `a²/3 + d²/9`.
    CurvilinearTrapezoid {
        bound: Bound,
        limit_half_width: Decimal,
    },
    /// A quantity that is a result of an earlier evaluation, stated by its
    /// sensitivities to elementary quantities of the same request (SPEC.md
    /// 4.1): it is `estimate + Σ c_i·(X_i − x_i)`, its variance and its
    /// relationships are computed, never given.
    Influences {
        sensitivities: BTreeMap<String, Decimal>,
    },
}

impl Uncertainty {
    /// The kind of the source.
    #[must_use]
    pub fn kind(&self) -> UncertaintyKind {
        match self {
            Uncertainty::Standard(_) => UncertaintyKind::Standard,
            Uncertainty::TypeA { .. } | Uncertainty::TypeASummary { .. } => UncertaintyKind::TypeA,
            Uncertainty::Normal { .. } => UncertaintyKind::Normal,
            Uncertainty::Rectangular(_) => UncertaintyKind::Rectangular,
            Uncertainty::Triangular(_) => UncertaintyKind::Triangular,
            Uncertainty::UShaped(_) => UncertaintyKind::UShaped,
            Uncertainty::Custom { .. } => UncertaintyKind::Custom,
            Uncertainty::Trapezoidal { .. } => UncertaintyKind::Trapezoidal,
            Uncertainty::CurvilinearTrapezoid { .. } => UncertaintyKind::CurvilinearTrapezoid,
            Uncertainty::Influences { .. } => UncertaintyKind::Influences,
        }
    }

    /// Whether the estimate is the mean of the source's own series, so that
    /// a quantity may leave it out: a series whose readings are the ones
    /// averaged now.
    #[must_use]
    pub fn has_own_mean(&self) -> bool {
        matches!(
            self,
            Uncertainty::TypeA {
                averaged_readings: None,
                ..
            }
        )
    }
}

/// Degrees of freedom: a positive number, or infinity.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Dof {
    /// The text `Infinity`, or the default of a source that has none of its own.
    Infinite,
    Finite(Decimal),
}

impl Dof {
    /// `Infinity`, or the canonical text of the number.
    #[must_use]
    pub fn canonical_text(&self) -> String {
        match self {
            Dof::Infinite => "Infinity".to_owned(),
            Dof::Finite(value) => value.to_canonical_text(),
        }
    }
}

/// One input quantity of a model.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Quantity {
    /// The estimate. Absent only for a Type A series whose readings are the
    /// ones averaged, where it is the exact mean.
    pub estimate: Option<Decimal>,
    pub uncertainty: Uncertainty,
    /// The degrees of freedom, resolved: `n − 1` for a Type A series that
    /// gives none, [`Dof::Infinite`] for every other source that gives none.
    /// `None` only for an `influences` source, whose degrees of freedom are
    /// its influences'.
    pub degrees_of_freedom: Option<Dof>,
    /// An explicit sensitivity coefficient.
    pub sensitivity: Option<Decimal>,
    pub meta: QuantityMeta,
}

/// Whether a relationship states a correlation coefficient or a covariance.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum RelationshipKind {
    Correlation,
    Covariance,
}

impl RelationshipKind {
    /// The value of `kind` in a request.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            RelationshipKind::Correlation => "correlation",
            RelationshipKind::Covariance => "covariance",
        }
    }
}

/// A correlation coefficient or a covariance between two different quantities.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Relationship {
    pub kind: RelationshipKind,
    pub between: [String; 2],
    pub value: Decimal,
}

impl Relationship {
    /// The pair of symbols in UTF-16 order, so that `(a, b)` and `(b, a)` are one pair.
    #[must_use]
    pub fn ordered_pair(&self) -> (&str, &str) {
        ordered(&self.between[0], &self.between[1])
    }
}

pub(super) fn ordered<'s>(first: &'s str, second: &'s str) -> (&'s str, &'s str) {
    if super::canon::cmp_utf16(first, second).is_gt() {
        (second, first)
    } else {
        (first, second)
    }
}

/// The degrees of freedom a coverage factor is taken at (SPEC.md 4.3,
/// PROTOCOL.md 4.4): stated wherever a coverage probability is, with no
/// default, because the two give different numbers.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DofRule {
    /// ν truncated to the next lower integer (EA-4/02 M:2022 E2 c),
    /// NIT-DICLA-021 E.2 c), GUM G.6.4): `k` is the one a table at integer
    /// degrees of freedom gives.
    Truncated,
    /// ν as it is, its fraction kept (GUM G.6.4 allows interpolation; the
    /// engine computes the quantile at the real ν exactly).
    Fractional,
}

impl DofRule {
    /// The rule's names, in the order of the protocol's table.
    pub const NAMES: &'static [&'static str] = &["truncated", "fractional"];

    /// The name on the wire.
    #[must_use]
    pub fn name(self) -> &'static str {
        match self {
            DofRule::Truncated => "truncated",
            DofRule::Fractional => "fractional",
        }
    }

    /// The rule a name names.
    #[must_use]
    pub fn from_name(name: &str) -> Option<DofRule> {
        match name {
            "truncated" => Some(DofRule::Truncated),
            "fractional" => Some(DofRule::Fractional),
            _ => None,
        }
    }
}

/// How the coverage factor is obtained: the model states exactly one, there is no default.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Coverage {
    /// The two-sided Student's t quantile at this probability, at the
    /// degrees of freedom the rule gives.
    Probability(Decimal, DofRule),
    /// A coverage factor the model fixes.
    Factor(Decimal),
}

/// The Monte Carlo run asked for (SPEC.md, section 7).
///
/// `coverage_probability` is the run's own probability, given exactly when
/// the model fixes its coverage factor (PROTOCOL.md 4.4); the reader refuses
/// it on a model that states a probability, and requires it on one that does
/// not.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum MonteCarlo {
    /// A fixed number of trials.
    Fixed {
        trials: u64,
        seed: Option<u64>,
        coverage_probability: Option<Decimal>,
        /// The run's work limit (`maxWork`), when the request states one
        /// below `monteCarloWork` (contract 1.4).
        max_work: Option<u64>,
    },
    /// The adaptive procedure of JCGM 101, 7.9, for `significant_digits` of u(y).
    Adaptive {
        significant_digits: u64,
        /// The cap on trials the request states. `None`: the model's own,
        /// `min(10 000 000, the trials the work limit allows)`, which the
        /// calculation determines from the compiled model (PROTOCOL.md 4.4);
        /// the one default the reader does not resolve.
        max_trials: Option<u64>,
        seed: Option<u64>,
        coverage_probability: Option<Decimal>,
        max_work: Option<u64>,
    },
}

impl MonteCarlo {
    /// The seed given, if any.
    #[must_use]
    pub fn seed(&self) -> Option<u64> {
        match self {
            MonteCarlo::Fixed { seed, .. } | MonteCarlo::Adaptive { seed, .. } => *seed,
        }
    }

    /// The run's work limit, if the request states one.
    #[must_use]
    pub fn max_work(&self) -> Option<u64> {
        match self {
            MonteCarlo::Fixed { max_work, .. } | MonteCarlo::Adaptive { max_work, .. } => *max_work,
        }
    }

    /// The run's own coverage probability, if given.
    #[must_use]
    pub fn coverage_probability(&self) -> Option<&Decimal> {
        match self {
            MonteCarlo::Fixed {
                coverage_probability,
                ..
            }
            | MonteCarlo::Adaptive {
                coverage_probability,
                ..
            } => coverage_probability.as_ref(),
        }
    }

    /// The most trials the request states: the trials of a fixed run, the
    /// cap of an adaptive one when it states one.
    #[must_use]
    pub fn stated_trials(&self) -> Option<u64> {
        match self {
            MonteCarlo::Fixed { trials, .. } => Some(*trials),
            MonteCarlo::Adaptive { max_trials, .. } => *max_trials,
        }
    }
}

/// The options of `model.evaluate`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ModelOptions {
    pub limits: FormulaLimits,
    /// Whether the second-order assessment of SPEC.md, section 6 is made (default true).
    pub second_order: bool,
    pub monte_carlo: Option<MonteCarlo>,
}

impl Default for ModelOptions {
    fn default() -> ModelOptions {
        ModelOptions {
            limits: FormulaLimits::DEFAULT,
            second_order: true,
            monte_carlo: None,
        }
    }
}

/// `formula.check`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FormulaCheckRequest {
    pub limits: FormulaLimits,
    pub formula: String,
    /// The names the formula may use; `None` when the request does not say.
    pub variables: Option<Vec<String>>,
    /// Whether the result holds the tree (`options.tree`, default `true`).
    /// In no fingerprint: it changes what is written, not a number.
    pub tree: bool,
}

/// `formula.evaluate`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FormulaEvaluateRequest {
    pub limits: FormulaLimits,
    pub formula: String,
    pub values: BTreeMap<String, Decimal>,
}

/// One step of a worksheet: a name, and the formula whose value it names.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Step {
    pub name: String,
    /// The formula as the request wrote it (escapes decoded), not yet parsed.
    pub formula: String,
}

/// `formula.evaluateSteps`: a worksheet in one call.
///
/// The steps run in order. A step sees the values and the results of the
/// earlier steps that succeeded; a value no step uses is not an error. A step
/// fails on its own and the later steps still run; a step that uses the name
/// of an earlier step that failed fails with `ERR_DEPENDENCY_FAILED`. The
/// work budget is one for the request: the step that spends it and every
/// later step fail with `ERR_WORK_EXCEEDED`. Read here: no step name is a
/// value name or the name of an earlier step.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FormulaEvaluateStepsRequest {
    /// Apply to each formula.
    pub limits: FormulaLimits,
    pub values: BTreeMap<String, Decimal>,
    /// One to 4 096 steps (`limits::MAX_STEPS`), in the order of the request.
    pub steps: Vec<Step>,
}

/// `model.evaluate`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ModelRequest {
    pub options: ModelOptions,
    pub formula: String,
    /// The input quantities, by symbol, in UTF-16 order of the symbols.
    pub quantities: BTreeMap<String, Quantity>,
    /// The relationships, in the order the request lists them.
    pub relationships: Vec<Relationship>,
    pub coverage: Coverage,
}

/// `uncertainty.typeA`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TypeARequest {
    pub observations: Vec<Decimal>,
    /// The readings averaged now, when not the `n` observations (resolved to
    /// `None` when the request states `n`).
    pub averaged_readings: Option<u64>,
}

/// One named measurand of `model.evaluateJoint`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Measurand {
    pub name: String,
    /// The formula as the request wrote it, not yet parsed. It may name the
    /// quantities and the measurands before it.
    pub formula: String,
    /// The measurand's own coverage (contract 1.4); `None`: the request's.
    pub coverage: Option<Coverage>,
}

/// The options of `model.evaluateJoint`: those of `model.evaluate`, the
/// Monte Carlo run a fixed one over every measurand (contract 1.4).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct JointOptions {
    pub limits: FormulaLimits,
    pub second_order: bool,
    pub monte_carlo: Option<MonteCarlo>,
}

impl Default for JointOptions {
    fn default() -> JointOptions {
        JointOptions {
            limits: FormulaLimits::DEFAULT,
            second_order: true,
            monte_carlo: None,
        }
    }
}

/// `model.evaluateJoint`: several measurands over one table of quantities,
/// with the covariance of their results (SPEC.md 4.4).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct JointRequest {
    pub options: JointOptions,
    /// The input quantities, by symbol, in UTF-16 order of the symbols. No
    /// quantity has an explicit sensitivity.
    pub quantities: BTreeMap<String, Quantity>,
    pub relationships: Vec<Relationship>,
    /// One to [`MAX_MEASURANDS`](super::limits::MAX_MEASURANDS), in the order
    /// they are evaluated; their names are neither quantities' nor repeated.
    pub measurands: Vec<Measurand>,
    pub coverage: Coverage,
}

impl JointRequest {
    /// The coverage a measurand is evaluated at: its own, else the request's.
    #[must_use]
    pub fn coverage_of(&self, measurand: &Measurand) -> Coverage {
        measurand
            .coverage
            .clone()
            .unwrap_or_else(|| self.coverage.clone())
    }
}

/// The model of `curve.fit` (SPEC.md 4.5): linear in its parameters.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum FitModel {
    /// `Σ_k b_k (x − center)^k`, `k` from 0 (or 1 without an intercept) to
    /// `degree`.
    Polynomial {
        degree: u64,
        intercept: bool,
        center: Decimal,
    },
    /// `b_0 + Σ_j b_j x_j` (`b_0` only with an intercept), over `regressors`
    /// regressors.
    Linear { regressors: usize, intercept: bool },
}

impl FitModel {
    /// The number of parameters.
    #[must_use]
    pub fn parameters(&self) -> usize {
        let (terms, intercept) = match self {
            FitModel::Polynomial {
                degree, intercept, ..
            } => (usize::try_from(*degree).unwrap_or(usize::MAX), *intercept),
            FitModel::Linear {
                regressors,
                intercept,
            } => (*regressors, *intercept),
        };
        terms.saturating_add(usize::from(intercept))
    }
}

/// Where a fit is read: `x` of a polynomial, the regressors of a linear model.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum FitX {
    Scalar(Decimal),
    Vector(Vec<Decimal>),
}

/// One point of `curve.fit`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FitPoint {
    pub x: FitX,
    pub y: Decimal,
    /// A relative weight (the residuals model); `None` when no point has one,
    /// or when every point's is exactly 1 (the same input).
    pub weight: Option<Decimal>,
    /// The standard uncertainty of `y` (the stated model): with
    /// `influences`, the uncertainty of the observation's own part.
    pub standard_uncertainty: Option<Decimal>,
    /// The observation's sensitivities to shared quantities of the request
    /// (`FitRequest::quantities`), by symbol; empty when it states none.
    pub influences: BTreeMap<String, Decimal>,
}

/// `curve.fit`: a least-squares fit of a model linear in its parameters
/// (SPEC.md 4.5).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FitRequest {
    pub model: FitModel,
    /// At least the parameters (stated model) or one more (residuals model).
    pub points: Vec<FitPoint>,
    /// Where the fitted value and its uncertainty are asked for.
    pub evaluate_at: Vec<FitX>,
    /// The coverage of the predictions' expanded uncertainties, when asked.
    pub coverage: Option<Coverage>,
    /// One name per parameter, resolved (`b0`, `b1`, … by default).
    pub parameter_names: Vec<String>,
    /// The prefix of the observations' names (`y` by default).
    pub observation_prefix: String,
    /// The quantities the observations share (contract 1.4): elementary
    /// quantities whose sources and relationships give the shared part of
    /// the covariance of the observations; empty when none is stated.
    pub quantities: BTreeMap<String, Quantity>,
    pub relationships: Vec<Relationship>,
}

impl FitRequest {
    /// Whether the uncertainties of `y` are stated (every point has one) and
    /// not estimated from the residuals.
    #[must_use]
    pub fn stated(&self) -> bool {
        self.points
            .first()
            .is_some_and(|point| point.standard_uncertainty.is_some())
    }

    /// Whether the observations share influences (generalised least
    /// squares, SPEC 4.5).
    #[must_use]
    pub fn shared(&self) -> bool {
        !self.quantities.is_empty() || self.points.iter().any(|point| !point.influences.is_empty())
    }
}

/// `uncertainty.typeB`: any source but Type A.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TypeBRequest {
    pub uncertainty: Uncertainty,
}

/// `statistics.coverageFactor`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CoverageFactorRequest {
    pub coverage_probability: Decimal,
    /// Absent is infinite, where the factor is the normal quantile.
    pub degrees_of_freedom: Dof,
    /// Whether `degrees_of_freedom` is truncated to an integer first.
    pub rule: DofRule,
}

/// `statistics.studentTQuantile`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StudentTQuantileRequest {
    pub cumulative_probability: Decimal,
    pub degrees_of_freedom: Dof,
}

/// `statistics.studentTCdf`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StudentTCdfRequest {
    pub t: Decimal,
    pub degrees_of_freedom: Dof,
}

/// `statistics.normalQuantile`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NormalQuantileRequest {
    pub cumulative_probability: Decimal,
}

/// One term `c_i·u_i` of a Welch-Satterthwaite request.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WelchTerm {
    /// The signed contribution `c_i · u_i`.
    pub scaled_uncertainty: Decimal,
    /// Absent is infinite.
    pub degrees_of_freedom: Dof,
}

/// `statistics.welchSatterthwaite`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WelchSatterthwaiteRequest {
    pub terms: BTreeMap<String, WelchTerm>,
    /// Correlations only: every entry has the kind [`RelationshipKind::Correlation`].
    pub correlations: Vec<Relationship>,
}

/// The shape of a dominant contribution (SPEC.md 5).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DominantDistribution {
    Rectangular,
    Triangular,
    UShaped,
}

impl DominantDistribution {
    /// The names, in the order of the protocol's table.
    pub const NAMES: &'static [&'static str] = &["rectangular", "triangular", "uShaped"];

    /// The name on the wire.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            DominantDistribution::Rectangular => "rectangular",
            DominantDistribution::Triangular => "triangular",
            DominantDistribution::UShaped => "uShaped",
        }
    }

    /// The distribution a name names.
    #[must_use]
    pub fn from_name(name: &str) -> Option<DominantDistribution> {
        match name {
            "rectangular" => Some(DominantDistribution::Rectangular),
            "triangular" => Some(DominantDistribution::Triangular),
            "uShaped" => Some(DominantDistribution::UShaped),
            _ => None,
        }
    }
}

/// `statistics.dominantCoverageFactor` (SPEC.md 5): the coverage factor of
/// a dominant rectangular, triangular or U-shaped contribution together with
/// a normal rest.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DominantCoverageFactorRequest {
    pub distribution: DominantDistribution,
    pub coverage_probability: Decimal,
    /// `u_R/u_1`, at least zero.
    pub ratio: Decimal,
}

/// A request, read and validated.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Request {
    Info,
    FormulaCheck(FormulaCheckRequest),
    FormulaEvaluate(FormulaEvaluateRequest),
    FormulaEvaluateSteps(FormulaEvaluateStepsRequest),
    ModelEvaluate(Box<ModelRequest>),
    UncertaintyTypeA(TypeARequest),
    UncertaintyTypeB(TypeBRequest),
    StatisticsCoverageFactor(CoverageFactorRequest),
    StatisticsStudentTQuantile(StudentTQuantileRequest),
    StatisticsStudentTCdf(StudentTCdfRequest),
    StatisticsNormalQuantile(NormalQuantileRequest),
    StatisticsWelchSatterthwaite(WelchSatterthwaiteRequest),
    ModelEvaluateJoint(Box<JointRequest>),
    CurveFit(Box<FitRequest>),
    StatisticsDominantCoverageFactor(DominantCoverageFactorRequest),
    /// `model.estimate`: the price of the request's Monte Carlo run, which
    /// it states as `model.evaluate` would, without running it.
    ModelEstimate(Box<ModelRequest>),
}

impl Request {
    /// The operation the request asks for.
    #[must_use]
    pub fn operation(&self) -> Operation {
        match self {
            Request::Info => Operation::Info,
            Request::FormulaCheck(_) => Operation::FormulaCheck,
            Request::FormulaEvaluate(_) => Operation::FormulaEvaluate,
            Request::FormulaEvaluateSteps(_) => Operation::FormulaEvaluateSteps,
            Request::ModelEvaluate(_) => Operation::ModelEvaluate,
            Request::UncertaintyTypeA(_) => Operation::UncertaintyTypeA,
            Request::UncertaintyTypeB(_) => Operation::UncertaintyTypeB,
            Request::StatisticsCoverageFactor(_) => Operation::StatisticsCoverageFactor,
            Request::StatisticsStudentTQuantile(_) => Operation::StatisticsStudentTQuantile,
            Request::StatisticsStudentTCdf(_) => Operation::StatisticsStudentTCdf,
            Request::StatisticsNormalQuantile(_) => Operation::StatisticsNormalQuantile,
            Request::StatisticsWelchSatterthwaite(_) => Operation::StatisticsWelchSatterthwaite,
            Request::ModelEvaluateJoint(_) => Operation::ModelEvaluateJoint,
            Request::CurveFit(_) => Operation::CurveFit,
            Request::StatisticsDominantCoverageFactor(_) => {
                Operation::StatisticsDominantCoverageFactor
            }
            Request::ModelEstimate(_) => Operation::ModelEstimate,
        }
    }
}
