//! The two fingerprints of SPEC.md, section 9, from typed data.
//!
//! Both are SHA-256 over RFC 8785 canonical JSON, written in lower-case hex.
//! What enters each is listed field by field in `PROTOCOL.md`. In short:
//!
//! * `inputFingerprint`: the contract version, the operation, the formula's
//!   normal form (a worksheet's: each step's), every input as the exact value
//!   read (a number as its canonical decimal text, so that `"0.50"`, `0.5` and
//!   `"5e-1"` are one input; a bound as its half-width, so that limits and the
//!   half-width they give are one input), and the options that affect a
//!   number. The formula limits are not in it.
//! * `resultFingerprint`: the input fingerprint, every number of the result,
//!   and the code and parameters of each diagnostic.
//!
//! Neither holds a sentence, a unit or other metadata, the engine's build
//! version, or the order in which the request wrote its members.

use std::collections::BTreeMap;

use super::canon::{Canon, canonical_json, cmp_utf16};
use super::decimal::Decimal;
use super::encode::{body_members, diagnostic_canon};
use super::error::{ErrorCode, Layer, Outcome, Params, ProtocolError};
use super::limits::{
    CONTRACT_VERSION, CONTRACT_VERSION_1_1, CONTRACT_VERSION_1_2, CONTRACT_VERSION_1_3,
};
use super::path::{field_path, index_path};
use super::request::{
    Bound, Coverage, Deviation, Dof, FitModel, FitRequest, FitX, FormulaEvaluateStepsRequest,
    JointRequest, MonteCarlo, Operation, Quantity, Relationship, Request, Uncertainty,
};
use super::response::{Evaluated, FormulaEvaluateStepsResult, JointResult, ResultBody};
use super::syntax_tree::check_tree;

pub use crate::sha256::sha256_hex;

/// The two fingerprints of a request and its result.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Fingerprints {
    pub input: String,
    pub result: String,
}

fn number(value: &Decimal) -> Canon {
    Canon::Str(value.to_canonical_text())
}

fn dof(value: &Dof) -> Canon {
    Canon::Str(value.canonical_text())
}

fn whole(value: u64) -> Canon {
    Canon::Str(value.to_string())
}

fn object(members: Vec<(&str, Canon)>) -> Canon {
    Canon::object(members)
}

fn push_optional(
    members: &mut Vec<(&'static str, Canon)>,
    name: &'static str,
    value: &Option<Decimal>,
) {
    if let Some(inner) = value {
        members.push((name, number(inner)));
    }
}

/// A bound is its half-width, whichever way it was given (SPEC.md, section 9).
fn bound_members(members: &mut Vec<(&'static str, Canon)>, bound: &Bound) {
    members.push(("halfWidth", number(&bound.half_width())));
}

/// A standard deviation as the fingerprint holds it: under `root` when its
/// root is rational, else its square under `square` (SPEC.md 9).
fn deviation_members(
    members: &mut Vec<(&'static str, Canon)>,
    deviation: &Deviation,
    root: &'static str,
    square: &'static str,
) -> bool {
    match deviation.canonical() {
        Deviation::Root(value) => {
            members.push((root, number(&value)));
            false
        }
        Deviation::Square(value) => {
            members.push((square, number(&value)));
            true
        }
    }
}

/// The canonical form of a source, and whether it holds anything contract
/// 1.1 did not define (SPEC.md 9).
fn uncertainty_canon(uncertainty: &Uncertainty) -> (Canon, bool) {
    let mut members: Vec<(&'static str, Canon)> =
        vec![("kind", Canon::str(uncertainty.kind().name()))];
    let newer = match uncertainty {
        Uncertainty::Standard(deviation) => {
            deviation_members(&mut members, deviation, "standardUncertainty", "variance")
        }
        Uncertainty::TypeA {
            observations,
            averaged_readings,
        } => {
            members.push((
                "observations",
                Canon::Array(observations.iter().map(number).collect()),
            ));
            if let Some(readings) = averaged_readings {
                members.push(("averagedReadings", whole(*readings)));
            }
            averaged_readings.is_some()
        }
        Uncertainty::TypeASummary {
            deviation,
            averaged_readings,
        } => {
            deviation_members(&mut members, deviation, "standardDeviation", "variance");
            members.push(("averagedReadings", whole(*averaged_readings)));
            true
        }
        Uncertainty::Normal {
            expanded_uncertainty,
            coverage_factor,
        } => {
            members.push(("expandedUncertainty", number(expanded_uncertainty)));
            members.push(("coverageFactor", number(coverage_factor)));
            false
        }
        Uncertainty::Rectangular(bound)
        | Uncertainty::Triangular(bound)
        | Uncertainty::UShaped(bound) => {
            bound_members(&mut members, bound);
            false
        }
        Uncertainty::Custom { bound, divisor } => {
            bound_members(&mut members, bound);
            members.push(("divisor", number(divisor)));
            false
        }
        Uncertainty::Trapezoidal { bound, beta } => {
            bound_members(&mut members, bound);
            members.push(("beta", number(beta)));
            true
        }
        Uncertainty::CurvilinearTrapezoid {
            bound,
            limit_half_width,
        } => {
            bound_members(&mut members, bound);
            members.push(("limitHalfWidth", number(limit_half_width)));
            true
        }
        Uncertainty::Influences { sensitivities } => {
            members.push(("sensitivities", numbers_by_symbol(sensitivities)));
            true
        }
    };
    (object(members), newer)
}

fn quantity_canon(quantity: &Quantity) -> (Canon, bool) {
    let mut members: Vec<(&'static str, Canon)> = Vec::new();
    push_optional(&mut members, "estimate", &quantity.estimate);
    let (source, newer) = uncertainty_canon(&quantity.uncertainty);
    members.push(("uncertainty", source));
    if let Some(degrees_of_freedom) = &quantity.degrees_of_freedom {
        members.push(("degreesOfFreedom", dof(degrees_of_freedom)));
    }
    push_optional(&mut members, "sensitivity", &quantity.sensitivity);
    (object(members), newer)
}

/// The quantities of a model by symbol, and whether one of them holds
/// anything contract 1.1 did not define.
fn quantities_canon(quantities: &BTreeMap<String, Quantity>) -> (Canon, bool) {
    let mut newer = false;
    let map = quantities
        .iter()
        .map(|(symbol, quantity)| {
            let (canon, uses) = quantity_canon(quantity);
            newer = newer || uses;
            (symbol.clone(), canon)
        })
        .collect();
    (Canon::Object(map), newer)
}

fn coverage_members(members: &mut Vec<(&'static str, Canon)>, coverage: &Coverage) {
    match coverage {
        Coverage::Probability(probability, rule) => {
            members.push(("coverageProbability", number(probability)));
            members.push(("degreesOfFreedomRule", Canon::str(rule.name())));
        }
        Coverage::Factor(factor) => members.push(("coverageFactor", number(factor))),
    }
}

fn pair_canon(low: &str, high: &str) -> Canon {
    Canon::strings([low, high])
}

fn relationship_key(first: (&str, &str), second: (&str, &str)) -> std::cmp::Ordering {
    cmp_utf16(first.0, second.0).then_with(|| cmp_utf16(first.1, second.1))
}

fn relationships_canon(relationships: &[Relationship]) -> Canon {
    let mut ordered: Vec<&Relationship> = relationships.iter().collect();
    ordered.sort_by(|left, right| relationship_key(left.ordered_pair(), right.ordered_pair()));
    Canon::Array(
        ordered
            .into_iter()
            .map(|relationship| {
                let (low, high) = relationship.ordered_pair();
                object(vec![
                    ("kind", Canon::str(relationship.kind.name())),
                    ("between", pair_canon(low, high)),
                    ("value", number(&relationship.value)),
                ])
            })
            .collect(),
    )
}

fn correlations_canon(correlations: &[Relationship]) -> Canon {
    let mut ordered: Vec<&Relationship> = correlations.iter().collect();
    ordered.sort_by(|left, right| relationship_key(left.ordered_pair(), right.ordered_pair()));
    Canon::Array(
        ordered
            .into_iter()
            .map(|correlation| {
                let (low, high) = correlation.ordered_pair();
                object(vec![
                    ("between", pair_canon(low, high)),
                    ("value", number(&correlation.value)),
                ])
            })
            .collect(),
    )
}

fn monte_carlo_canon(run: &MonteCarlo) -> Canon {
    let mut members: Vec<(&'static str, Canon)> = Vec::new();
    match run {
        MonteCarlo::Fixed { trials, seed, .. } => {
            members.push(("kind", Canon::str("fixed")));
            members.push(("trials", whole(*trials)));
            if let Some(seed) = seed {
                members.push(("seed", whole(*seed)));
            }
        }
        MonteCarlo::Adaptive {
            significant_digits,
            max_trials,
            seed,
            ..
        } => {
            members.push(("kind", Canon::str("adaptive")));
            members.push(("significantDigits", whole(*significant_digits)));
            // An absent cap stays absent: it is the model's own, determined
            // by the model, which is in this document (PROTOCOL.md 8.1).
            if let Some(cap) = max_trials {
                members.push(("maxTrials", whole(*cap)));
            }
            if let Some(seed) = seed {
                members.push(("seed", whole(*seed)));
            }
        }
    }
    if let Some(probability) = run.coverage_probability() {
        members.push(("coverageProbability", number(probability)));
    }
    if let Some(limit) = run.max_work() {
        members.push(("maxWork", whole(limit)));
    }
    object(members)
}

fn numbers_by_symbol(values: &BTreeMap<String, Decimal>) -> Canon {
    Canon::Object(
        values
            .iter()
            .map(|(symbol, value)| (symbol.clone(), number(value)))
            .collect(),
    )
}

/// The input document's level of the contract (SPEC.md 9).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum Level {
    /// Nothing contract 1.1 did not define.
    One,
    /// Something contract 1.2 added, nothing 1.3 changed or added.
    Two,
    /// Something contract 1.3 added, or whose computation it changed, and
    /// nothing 1.4 changed or added.
    Three,
    /// Something contract 1.4 added, or whose computation it changed.
    Four,
}

/// Whether contract 1.3 changed what a model request computes (SPEC.md 9):
/// the second-order assessment (its bounds proved, correlated inputs
/// assessed), a Monte Carlo run (its comparisons), or declared relationships
/// (the dominant-contribution diagnostic and the assessment).
fn model_changed(second_order: bool, monte_carlo: bool, relationships: bool) -> bool {
    second_order || monte_carlo || relationships
}

/// Whether contract 1.4 changed what a model request computes (SPEC.md 9):
/// a Monte Carlo run (its streams are keyed by the quantities' symbols, and
/// its work is stated), or a coverage probability beside a rectangular,
/// triangular or U-shaped source (the dominant-contribution diagnostic
/// states the factor of the convolution and the coverage of the
/// distribution's own factor).
fn model_changed_in_1_4(
    quantities: &BTreeMap<String, Quantity>,
    coverage: &Coverage,
    monte_carlo: bool,
) -> bool {
    let bounded = quantities.values().any(|quantity| {
        matches!(
            quantity.uncertainty,
            Uncertainty::Rectangular(_) | Uncertainty::Triangular(_) | Uncertainty::UShaped(_)
        )
    });
    monte_carlo || (bounded && matches!(coverage, Coverage::Probability(..)))
}

/// The members of a request's `input`, and the contract level they hold.
fn input_members(request: &Request) -> (Vec<(&'static str, Canon)>, Level) {
    let mut newer = false;
    let mut changed = false;
    let mut latest = false;
    let members = match request {
        Request::Info => Vec::new(),
        Request::FormulaCheck(check) => {
            let mut members = Vec::new();
            if let Some(variables) = &check.variables {
                let mut sorted: Vec<&String> = variables.iter().collect();
                sorted.sort_by(|left, right| cmp_utf16(left, right));
                members.push(("variables", Canon::strings(sorted.into_iter().cloned())));
            }
            members
        }
        Request::FormulaEvaluate(evaluate) => vec![("values", numbers_by_symbol(&evaluate.values))],
        Request::FormulaEvaluateSteps(worksheet) => {
            vec![("values", numbers_by_symbol(&worksheet.values))]
        }
        Request::ModelEvaluate(model) | Request::ModelEstimate(model) => {
            let (quantities, uses) = quantities_canon(&model.quantities);
            newer = uses;
            changed = model_changed(
                model.options.second_order,
                model.options.monte_carlo.is_some(),
                !model.relationships.is_empty(),
            );
            latest = model_changed_in_1_4(
                &model.quantities,
                &model.coverage,
                model.options.monte_carlo.is_some(),
            );
            let mut members = vec![
                ("quantities", quantities),
                ("relationships", relationships_canon(&model.relationships)),
            ];
            coverage_members(&mut members, &model.coverage);
            members
        }
        Request::ModelEvaluateJoint(_) => {
            // Its document is written by `joint_input_document`, which has
            // the measurands' normal forms.
            newer = true;
            Vec::new()
        }
        Request::UncertaintyTypeA(type_a) => {
            let mut members = vec![(
                "observations",
                Canon::Array(type_a.observations.iter().map(number).collect()),
            )];
            if let Some(readings) = type_a.averaged_readings {
                members.push(("averagedReadings", whole(readings)));
                newer = true;
            }
            members
        }
        Request::UncertaintyTypeB(type_b) => {
            let (source, uses) = uncertainty_canon(&type_b.uncertainty);
            newer = uses;
            vec![("uncertainty", source)]
        }
        Request::StatisticsCoverageFactor(coverage) => {
            vec![
                (
                    "coverageProbability",
                    number(&coverage.coverage_probability),
                ),
                ("degreesOfFreedom", dof(&coverage.degrees_of_freedom)),
                ("degreesOfFreedomRule", Canon::str(coverage.rule.name())),
            ]
        }
        Request::StatisticsStudentTQuantile(quantile) => vec![
            (
                "cumulativeProbability",
                number(&quantile.cumulative_probability),
            ),
            ("degreesOfFreedom", dof(&quantile.degrees_of_freedom)),
        ],
        Request::StatisticsStudentTCdf(cdf) => vec![
            ("t", number(&cdf.t)),
            ("degreesOfFreedom", dof(&cdf.degrees_of_freedom)),
        ],
        Request::StatisticsNormalQuantile(quantile) => vec![(
            "cumulativeProbability",
            number(&quantile.cumulative_probability),
        )],
        Request::StatisticsWelchSatterthwaite(welch) => vec![
            (
                "terms",
                Canon::Object(
                    welch
                        .terms
                        .iter()
                        .map(|(symbol, term)| {
                            let members = vec![
                                ("scaledUncertainty", number(&term.scaled_uncertainty)),
                                ("degreesOfFreedom", dof(&term.degrees_of_freedom)),
                            ];
                            (symbol.clone(), object(members))
                        })
                        .collect(),
                ),
            ),
            ("correlations", correlations_canon(&welch.correlations)),
        ],
        Request::CurveFit(fit) => {
            latest = true;
            fit_members(fit)
        }
        Request::StatisticsDominantCoverageFactor(dominant) => {
            latest = true;
            vec![
                ("distribution", Canon::str(dominant.distribution.name())),
                (
                    "coverageProbability",
                    number(&dominant.coverage_probability),
                ),
                ("ratio", number(&dominant.ratio)),
            ]
        }
    };
    if matches!(request, Request::ModelEstimate(_)) {
        latest = true;
    }
    let level = if latest {
        Level::Four
    } else if changed {
        Level::Three
    } else if newer {
        Level::Two
    } else {
        Level::One
    };
    (members, level)
}

fn fit_x(x: &FitX) -> (&'static str, Canon) {
    match x {
        FitX::Scalar(value) => ("x", number(value)),
        FitX::Vector(values) => (
            "regressors",
            Canon::Array(values.iter().map(number).collect()),
        ),
    }
}

/// The `input` of `curve.fit`: the model with its defaults resolved, the
/// points in order, the predictions asked for (when any), the coverage (when
/// given), and the names, resolved.
fn fit_members(fit: &FitRequest) -> Vec<(&'static str, Canon)> {
    let model = match &fit.model {
        FitModel::Polynomial {
            degree,
            intercept,
            center,
        } => object(vec![
            ("kind", Canon::str("polynomial")),
            ("degree", whole(*degree)),
            ("intercept", Canon::Bool(*intercept)),
            ("center", number(center)),
        ]),
        FitModel::Linear {
            regressors,
            intercept,
        } => object(vec![
            ("kind", Canon::str("linear")),
            (
                "regressors",
                whole(u64::try_from(*regressors).unwrap_or(u64::MAX)),
            ),
            ("intercept", Canon::Bool(*intercept)),
        ]),
    };
    let points = Canon::Array(
        fit.points
            .iter()
            .map(|point| {
                let mut members = vec![fit_x(&point.x), ("y", number(&point.y))];
                push_optional(&mut members, "weight", &point.weight);
                push_optional(
                    &mut members,
                    "standardUncertainty",
                    &point.standard_uncertainty,
                );
                if !point.influences.is_empty() {
                    members.push(("influences", numbers_by_symbol(&point.influences)));
                }
                object(members)
            })
            .collect(),
    );
    let mut members = vec![("model", model), ("points", points)];
    if !fit.evaluate_at.is_empty() {
        let name = match fit.evaluate_at.first() {
            Some(FitX::Vector(_)) => "evaluateAtRegressors",
            _ => "evaluateAt",
        };
        members.push((
            name,
            Canon::Array(fit.evaluate_at.iter().map(|x| fit_x(x).1).collect()),
        ));
    }
    if let Some(coverage) = &fit.coverage {
        coverage_members(&mut members, coverage);
    }
    members.push((
        "parameterNames",
        Canon::strings(fit.parameter_names.iter().cloned()),
    ));
    members.push((
        "observationPrefix",
        Canon::str(fit.observation_prefix.as_str()),
    ));
    if !fit.quantities.is_empty() {
        members.push(("quantities", quantities_canon(&fit.quantities).0));
        members.push(("relationships", relationships_canon(&fit.relationships)));
    }
    members
}

/// The steps of a worksheet: `{ name, formula: normal form }`, or `{ name,
/// text: the formula as written }` for a step whose formula was not read.
fn steps_canon(worksheet: &FormulaEvaluateStepsRequest, forms: &[Option<&str>]) -> Outcome<Canon> {
    if forms.len() != worksheet.steps.len() {
        return Err(internal("fingerprint.stepForms"));
    }
    Ok(Canon::Array(
        worksheet
            .steps
            .iter()
            .zip(forms)
            .map(|(step, form)| {
                let formula = match form {
                    Some(normal_form) => ("formula", Canon::str(*normal_form)),
                    None => ("text", Canon::str(step.formula.as_str())),
                };
                object(vec![("name", Canon::str(step.name.as_str())), formula])
            })
            .collect(),
    ))
}

fn input_document(request: &Request, normal_form: Option<&str>) -> Outcome<Canon> {
    if matches!(request, Request::FormulaEvaluateSteps(_)) {
        return Err(internal("fingerprint.stepForms"));
    }
    if matches!(request, Request::ModelEvaluateJoint(_)) {
        return Err(internal("fingerprint.measurandForms"));
    }
    let operation = request.operation();
    let (input, level) = input_members(request);
    let mut members: Vec<(&'static str, Canon)> = vec![
        ("contract", Canon::str(contract(level))),
        ("op", Canon::str(operation.name())),
    ];
    if operation.has_formula() {
        let Some(normal_form) = normal_form else {
            return Err(internal("fingerprint.normalForm"));
        };
        members.push(("formula", Canon::str(normal_form)));
    }
    if let Request::ModelEvaluate(model) | Request::ModelEstimate(model) = request {
        let mut options: Vec<(&'static str, Canon)> =
            vec![("secondOrder", Canon::Bool(model.options.second_order))];
        if let Some(run) = &model.options.monte_carlo {
            options.push(("monteCarlo", monte_carlo_canon(run)));
        }
        members.push(("options", object(options)));
    }
    members.push(("input", object(input)));
    Ok(object(members))
}

/// The contract an input document names (SPEC.md 9): the oldest contract
/// whose computation of the document is the current one, so that a request
/// an earlier contract could make keeps its fingerprint unless contract 1.3
/// changed what it computes.
fn contract(level: Level) -> &'static str {
    match level {
        Level::One => CONTRACT_VERSION_1_1,
        Level::Two => CONTRACT_VERSION_1_2,
        Level::Three => CONTRACT_VERSION_1_3,
        Level::Four => CONTRACT_VERSION,
    }
}

/// The input document of `model.evaluateJoint`: the options that affect a
/// number, the quantities, the relationships, the measurands in order as `{
/// name, formula }` with each formula's normal form, and the coverage.
fn joint_input_document(joint: &JointRequest, forms: &[&str]) -> Outcome<Canon> {
    if forms.len() != joint.measurands.len() {
        return Err(internal("fingerprint.measurandForms"));
    }
    let (quantities, _) = quantities_canon(&joint.quantities);
    let mut input = vec![
        ("quantities", quantities),
        ("relationships", relationships_canon(&joint.relationships)),
        (
            "measurands",
            Canon::Array(
                joint
                    .measurands
                    .iter()
                    .zip(forms)
                    .map(|(measurand, form)| {
                        let mut members = vec![
                            ("name", Canon::str(measurand.name.as_str())),
                            ("formula", Canon::str(*form)),
                        ];
                        if let Some(coverage) = &measurand.coverage {
                            coverage_members(&mut members, coverage);
                        }
                        object(members)
                    })
                    .collect(),
            ),
        ),
    ];
    coverage_members(&mut input, &joint.coverage);
    // Contract 1.4 changed every joint result (each measurand's own
    // fingerprints, the coverage per measurand, the joint run).
    let mut options = vec![("secondOrder", Canon::Bool(joint.options.second_order))];
    if let Some(run) = &joint.options.monte_carlo {
        options.push(("monteCarlo", monte_carlo_canon(run)));
    }
    Ok(object(vec![
        ("contract", Canon::str(contract(Level::Four))),
        ("op", Canon::str(Operation::ModelEvaluateJoint.name())),
        ("options", object(options)),
        ("input", object(input)),
    ]))
}

/// The canonical JSON of the input fingerprint of a joint evaluation, with
/// the normal form of each measurand's formula.
pub fn joint_input_canonical_json(joint: &JointRequest, forms: &[&str]) -> Outcome<String> {
    text_of(&joint_input_document(joint, forms)?, "fingerprint.input")
}

fn internal(site: &'static str) -> ProtocolError {
    ProtocolError::new(ErrorCode::Internal, "", Params::new().text("site", site))
}

fn text_of(value: &Canon, site: &'static str) -> Outcome<String> {
    canonical_json(value).map_err(|_| internal(site))
}

/// The canonical JSON the input fingerprint is the SHA-256 of. `normal_form`
/// is the formula's normal form, required for the operations that read a
/// formula. `info` has no fingerprint.
pub fn input_canonical_json(request: &Request, normal_form: Option<&str>) -> Outcome<String> {
    if request.operation() == Operation::Info {
        return Err(internal("fingerprint.info"));
    }
    text_of(&input_document(request, normal_form)?, "fingerprint.input")
}

/// The input fingerprint of `request`; see [`input_canonical_json`].
pub fn input_fingerprint(request: &Request, normal_form: Option<&str>) -> Outcome<String> {
    input_canonical_json(request, normal_form).map(|text| sha256_hex(&text))
}

/// The canonical JSON of the input fingerprint of a worksheet. `forms` has one
/// entry per step: its normal form, or `None` for a step whose formula was
/// not read, which enters as the text the request wrote.
pub fn steps_input_canonical_json(
    worksheet: &FormulaEvaluateStepsRequest,
    forms: &[Option<&str>],
) -> Outcome<String> {
    let document = object(vec![
        ("contract", Canon::str(CONTRACT_VERSION_1_1)),
        ("op", Canon::str(Operation::FormulaEvaluateSteps.name())),
        (
            "input",
            object(vec![
                ("values", numbers_by_symbol(&worksheet.values)),
                ("steps", steps_canon(worksheet, forms)?),
            ]),
        ),
    ]);
    text_of(&document, "fingerprint.input")
}

/// The input fingerprint of a worksheet; see [`steps_input_canonical_json`].
pub fn steps_input_fingerprint(
    worksheet: &FormulaEvaluateStepsRequest,
    forms: &[Option<&str>],
) -> Outcome<String> {
    steps_input_canonical_json(worksheet, forms).map(|text| sha256_hex(&text))
}

fn body_matches(operation: Operation, body: &ResultBody) -> bool {
    matches!(
        (operation, body),
        (Operation::FormulaCheck, ResultBody::FormulaCheck(_))
            | (Operation::FormulaEvaluate, ResultBody::FormulaEvaluate(_))
            | (
                Operation::FormulaEvaluateSteps,
                ResultBody::FormulaEvaluateSteps(_)
            )
            | (Operation::ModelEvaluate, ResultBody::Model(_))
            | (Operation::UncertaintyTypeA, ResultBody::TypeA(_))
            | (Operation::UncertaintyTypeB, ResultBody::TypeB(_))
            | (
                Operation::StatisticsCoverageFactor,
                ResultBody::CoverageFactor(_)
            )
            | (
                Operation::StatisticsStudentTQuantile,
                ResultBody::Quantile(_)
            )
            | (Operation::StatisticsNormalQuantile, ResultBody::Quantile(_))
            | (Operation::StatisticsStudentTCdf, ResultBody::Cdf(_))
            | (
                Operation::StatisticsWelchSatterthwaite,
                ResultBody::WelchSatterthwaite(_)
            )
            | (Operation::ModelEvaluateJoint, ResultBody::Joint(_))
            | (Operation::CurveFit, ResultBody::Fit(_))
            | (
                Operation::StatisticsDominantCoverageFactor,
                ResultBody::DominantCoverageFactor(_)
            )
            | (Operation::ModelEstimate, ResultBody::Estimate(_))
    )
}

/// The canonical JSON the result fingerprint is the SHA-256 of: the input
/// fingerprint, the numbers of the result, and the diagnostics' codes and
/// parameters, sorted so that the order in which they were found does not
/// matter.
pub fn result_canonical_json(input_fingerprint: &str, evaluated: &Evaluated) -> Outcome<String> {
    let mut diagnostics: Vec<(String, Canon)> = Vec::with_capacity(evaluated.diagnostics.len());
    for diagnostic in &evaluated.diagnostics {
        let canon = diagnostic_canon(diagnostic, false);
        let key = canonical_json(&canon).map_err(|_| internal("fingerprint.diagnostic"))?;
        diagnostics.push((key, canon));
    }
    diagnostics.sort_by(|left, right| cmp_utf16(&left.0, &right.0));
    let document = Canon::object(vec![
        ("inputFingerprint", Canon::str(input_fingerprint)),
        (
            "result",
            Canon::Object(body_members(&evaluated.body, None, false)),
        ),
        (
            "diagnostics",
            Canon::Array(diagnostics.into_iter().map(|(_, canon)| canon).collect()),
        ),
    ]);
    text_of(&document, "fingerprint.result")
}

/// The result fingerprint; see [`result_canonical_json`].
pub fn result_fingerprint(input_fingerprint: &str, evaluated: &Evaluated) -> Outcome<String> {
    result_canonical_json(input_fingerprint, evaluated).map(|text| sha256_hex(&text))
}

/// Whether `path` is `base` or a field below it.
fn is_within(path: &str, base: &str) -> bool {
    path.strip_prefix(base)
        .is_some_and(|rest| rest.is_empty() || rest.starts_with('.') || rest.starts_with('['))
}

/// The outcomes of a worksheet belong to its request: one per step, in order,
/// under the step's name; a step that succeeded has a normal form; a failure
/// is a calculation code at a path inside its own step; once the work budget
/// is spent every later step fails with `ERR_WORK_EXCEEDED`; a failed
/// dependency names an earlier step that failed. An `ERR_INTERNAL` of a step
/// is the error of the whole request.
fn check_steps(
    worksheet: &FormulaEvaluateStepsRequest,
    result: &FormulaEvaluateStepsResult,
) -> Outcome<()> {
    if result.steps.len() != worksheet.steps.len() {
        return Err(internal("seal.steps"));
    }
    let mut spent = false;
    let mut failed: Vec<&str> = Vec::new();
    for (index, (step, outcome)) in worksheet.steps.iter().zip(&result.steps).enumerate() {
        if outcome.name != step.name {
            return Err(internal("seal.stepName"));
        }
        match &outcome.outcome {
            Ok(_) => {
                if spent || outcome.normal_form.is_none() {
                    return Err(internal("seal.stepValue"));
                }
            }
            Err(error) => {
                if error.code == ErrorCode::Internal {
                    return Err(error.clone());
                }
                let base = index_path(&field_path("input", "steps"), index);
                if error.code.layer() != Layer::Calculation || !is_within(&error.path, &base) {
                    return Err(internal("seal.stepError"));
                }
                if spent && error.code != ErrorCode::WorkExceeded {
                    return Err(internal("seal.stepWork"));
                }
                spent = spent || error.code == ErrorCode::WorkExceeded;
                if error.code == ErrorCode::DependencyFailed {
                    let named = error.params.get_text("step").unwrap_or_default();
                    if !failed.contains(&named) {
                        return Err(internal("seal.stepDependency"));
                    }
                }
                failed.push(step.name.as_str());
            }
        }
    }
    Ok(())
}

/// The results of a joint evaluation belong to its request: one per
/// measurand, in order, under its name, with a square covariance and
/// correlation matrix of that order.
fn check_joint(joint: &JointRequest, result: &JointResult) -> Outcome<()> {
    let n = joint.measurands.len();
    if result.measurands.len() != n
        || result
            .measurands
            .iter()
            .zip(&joint.measurands)
            .any(|(outcome, asked)| outcome.name != asked.name)
    {
        return Err(internal("seal.measurands"));
    }
    let covariance_square =
        result.covariance.len() == n && result.covariance.iter().all(|row| row.len() == n);
    let correlation_square =
        result.correlation.len() == n && result.correlation.iter().all(|row| row.len() == n);
    if !covariance_square || !correlation_square {
        return Err(internal("seal.matrix"));
    }
    Ok(())
}

/// Both fingerprints of a request that has a result, once the result is
/// checked to belong to the request (else `ERR_INTERNAL`).
pub fn seal(request: &Request, evaluated: &Evaluated) -> Outcome<Fingerprints> {
    if !body_matches(request.operation(), &evaluated.body) {
        return Err(internal("seal.mismatch"));
    }
    let input = match (request, &evaluated.body) {
        (Request::FormulaEvaluateSteps(worksheet), ResultBody::FormulaEvaluateSteps(result)) => {
            check_steps(worksheet, result)?;
            let forms: Vec<Option<&str>> = result
                .steps
                .iter()
                .map(|outcome| outcome.normal_form.as_deref())
                .collect();
            steps_input_fingerprint(worksheet, &forms)?
        }
        (Request::ModelEvaluateJoint(joint), ResultBody::Joint(result)) => {
            check_joint(joint, result)?;
            let forms: Vec<&str> = result
                .measurands
                .iter()
                .map(|measurand| measurand.normal_form.as_str())
                .collect();
            sha256_hex(&joint_input_canonical_json(joint, &forms)?)
        }
        (Request::FormulaCheck(check), ResultBody::FormulaCheck(result)) => {
            if check.tree != result.tree.is_some() {
                return Err(internal("seal.treeAsked"));
            }
            check_tree(result).map_err(|fault| internal(fault.site()))?;
            input_fingerprint(request, evaluated.normal_form.as_deref())?
        }
        _ => input_fingerprint(request, evaluated.normal_form.as_deref())?,
    };
    let result = result_fingerprint(&input, evaluated)?;
    Ok(Fingerprints { input, result })
}
