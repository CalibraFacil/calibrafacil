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
}

impl Operation {
    /// Every operation, in the order of SPEC.md, section 8.
    pub const ALL: [Operation; 12] = [
        Operation::Info,
        Operation::FormulaCheck,
        Operation::FormulaEvaluate,
        Operation::FormulaEvaluateSteps,
        Operation::ModelEvaluate,
        Operation::UncertaintyTypeA,
        Operation::UncertaintyTypeB,
        Operation::StatisticsCoverageFactor,
        Operation::StatisticsStudentTQuantile,
        Operation::StatisticsStudentTCdf,
        Operation::StatisticsNormalQuantile,
        Operation::StatisticsWelchSatterthwaite,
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
            Operation::UncertaintyTypeA => "uncertainty.typeA",
            Operation::UncertaintyTypeB => "uncertainty.typeB",
            Operation::StatisticsCoverageFactor => "statistics.coverageFactor",
            Operation::StatisticsStudentTQuantile => "statistics.studentTQuantile",
            Operation::StatisticsStudentTCdf => "statistics.studentTCdf",
            Operation::StatisticsNormalQuantile => "statistics.normalQuantile",
            Operation::StatisticsWelchSatterthwaite => "statistics.welchSatterthwaite",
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
            Operation::FormulaCheck | Operation::FormulaEvaluate | Operation::ModelEvaluate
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
}

impl UncertaintyKind {
    /// Every kind, in the order of the table of SPEC.md, section 4.1.
    pub const ALL: [UncertaintyKind; 7] = [
        UncertaintyKind::Standard,
        UncertaintyKind::TypeA,
        UncertaintyKind::Normal,
        UncertaintyKind::Rectangular,
        UncertaintyKind::Triangular,
        UncertaintyKind::UShaped,
        UncertaintyKind::Custom,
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

/// What is known about the uncertainty of one quantity: one source, one way.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Uncertainty {
    /// A standard uncertainty `u`: variance `u²`.
    Standard { standard_uncertainty: Decimal },
    /// Repeated observations: variance `s²/n`, `n − 1` degrees of freedom unless given.
    TypeA { observations: Vec<Decimal> },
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
}

impl Uncertainty {
    /// The kind of the source.
    #[must_use]
    pub fn kind(&self) -> UncertaintyKind {
        match self {
            Uncertainty::Standard { .. } => UncertaintyKind::Standard,
            Uncertainty::TypeA { .. } => UncertaintyKind::TypeA,
            Uncertainty::Normal { .. } => UncertaintyKind::Normal,
            Uncertainty::Rectangular(_) => UncertaintyKind::Rectangular,
            Uncertainty::Triangular(_) => UncertaintyKind::Triangular,
            Uncertainty::UShaped(_) => UncertaintyKind::UShaped,
            Uncertainty::Custom { .. } => UncertaintyKind::Custom,
        }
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
    /// The estimate. Absent only for a Type A source, where it is the exact mean.
    pub estimate: Option<Decimal>,
    pub uncertainty: Uncertainty,
    /// The degrees of freedom. `None` only for a Type A source that gives none: `n − 1`.
    /// For every other source an absent member is resolved to [`Dof::Infinite`].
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
        }
    }
}
