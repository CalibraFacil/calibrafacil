//! Request text to a typed [`Request`], in one pass.
//!
//! The root object is `{ "op": …, "options": …, "input": … }`. The operation
//! decides the schema of the other two, so the `op` member is found first
//! (see `Reader::find_tag`) wherever it stands, and the object is then read
//! once, member by member, in document order.
//!
//! **Which error is reported.** The first one in document order. Precisely: an
//! error found at a token (a wrong type, an unknown or repeated member, a value
//! out of range, a syntax error) is at that token. An absence or a relation
//! between members (a required member that is missing, a symbol that names no
//! quantity, a half-width given with limits) is found where the object that
//! holds everything it depends on ends, or at the second member of an
//! exclusive pair, and ranks there. Several absences in one object are
//! reported in the order of the schema. The members of a tagged object whose
//! tag is missing or unknown are not examined. The size of the request, which
//! is known before the first byte is read, comes before everything.

mod common;
mod fit;
mod model;
mod monte_carlo;
mod stats;
mod steps;

use crate::protocol::error::{ErrorCode, Outcome, Params, ProtocolError};
use crate::protocol::limits::{FormulaLimits, MAX_FORMULA_BYTES, MAX_REQUEST_BYTES, MAX_VARIABLES};
use crate::protocol::reader::Reader;
use crate::protocol::request::{
    FormulaCheckRequest, FormulaEvaluateRequest, JointOptions, ModelOptions, MonteCarlo, Operation,
    Request,
};

use common::{check_symbol, required, symbol, variant};

use crate::protocol::limits::MAX_TAG_BYTES as TAG_LENGTH;

enum Options {
    Limits(FormulaLimits),
    /// `formula.check`: the limits and whether the tree is written.
    Check(FormulaLimits, bool),
    Model(ModelOptions),
    Joint(JointOptions),
}

/// Reads `bytes` as a request.
pub fn decode_request(bytes: &[u8]) -> Outcome<Request> {
    decode_request_scanned(bytes).0
}

/// Reads `bytes` as a request, and says how many bytes the reader looked at:
/// the request once, and the stretch before a tag a second time. The tests use
/// it to check the reading is linear in the size of the request.
pub fn decode_request_scanned(bytes: &[u8]) -> (Outcome<Request>, usize) {
    if bytes.len() > MAX_REQUEST_BYTES {
        return (
            Err(ProtocolError::new(
                ErrorCode::RequestTooLarge,
                "",
                Params::new().int("maximum", MAX_REQUEST_BYTES),
            )),
            0,
        );
    }
    let mut reader = Reader::new(bytes);
    let outcome = root(&mut reader);
    let outcome = match outcome {
        Ok(request) => reader.finish().map(|()| request),
        Err(error) => Err(error),
    };
    (outcome, reader.scanned())
}

fn root(reader: &mut Reader<'_>) -> Outcome<Request> {
    let Some(tag) = reader.find_tag("op")? else {
        return Err(reader.missing("op"));
    };
    let Some(operation) = Operation::from_name(&tag) else {
        return Err(reader.error_at_member(
            "op",
            ErrorCode::UnknownOperation,
            Params::new().text("value", tag.to_string()).list(
                "allowed",
                Operation::ALL.iter().map(|operation| operation.name()),
            ),
        ));
    };
    let fields: &'static [&'static str] = match operation {
        Operation::Info => &["op"],
        Operation::FormulaCheck
        | Operation::FormulaEvaluate
        | Operation::FormulaEvaluateSteps
        | Operation::ModelEvaluate
        | Operation::ModelEstimate
        | Operation::ModelEvaluateJoint => &["op", "options", "input"],
        _ => &["op", "input"],
    };
    let mut options = None;
    let mut input = None;
    reader.object(fields, |reader, name| {
        match name {
            "op" => {
                reader.string(TAG_LENGTH)?;
            }
            "options" => options = Some(options_of(reader, operation)?),
            "input" => input = Some(input_of(reader, operation)?),
            _ => return Err(reader.internal("decode.root")),
        }
        Ok(())
    })?;
    let mut request = if operation == Operation::Info {
        Request::Info
    } else {
        required(reader, input, "input")?
    };
    match (&mut request, options) {
        (Request::FormulaCheck(check), Some(Options::Check(limits, tree))) => {
            check.limits = limits;
            check.tree = tree;
        }
        (Request::FormulaEvaluate(evaluate), Some(Options::Limits(limits))) => {
            evaluate.limits = limits;
        }
        (Request::FormulaEvaluateSteps(worksheet), Some(Options::Limits(limits))) => {
            worksheet.limits = limits;
        }
        (Request::ModelEvaluate(model), Some(Options::Model(options)))
        | (Request::ModelEstimate(model), Some(Options::Model(options))) => {
            model.options = options;
        }
        (Request::ModelEvaluateJoint(joint), Some(Options::Joint(options))) => {
            joint.options = options;
        }
        _ => {}
    }
    if let Request::ModelEvaluate(model) = &request {
        monte_carlo::check(model)?;
    }
    if let Request::ModelEvaluateJoint(joint) = &request {
        monte_carlo::check_joint(joint)?;
    }
    if let Request::ModelEstimate(model) = &request {
        // The price is of a run: the request states one (PROTOCOL 4.4.2),
        // found where the request ends.
        if model.options.monte_carlo.is_none() {
            return Err(ProtocolError::new(
                ErrorCode::MissingField,
                "options.monteCarlo",
                Params::new().text("field", "monteCarlo"),
            ));
        }
        monte_carlo::check(model)?;
    }
    Ok(request)
}

fn options_of(reader: &mut Reader<'_>, operation: Operation) -> Outcome<Options> {
    match operation {
        Operation::FormulaCheck => {
            let mut limits = FormulaLimits::DEFAULT;
            let mut tree = true;
            reader.object(&["formulaLimits", "tree"], |reader, name| {
                match name {
                    "formulaLimits" => limits = model::formula_limits(reader)?,
                    "tree" => tree = reader.boolean()?,
                    _ => return Err(reader.internal("decode.options")),
                }
                Ok(())
            })?;
            Ok(Options::Check(limits, tree))
        }
        Operation::FormulaEvaluate | Operation::FormulaEvaluateSteps => {
            let mut limits = FormulaLimits::DEFAULT;
            reader.object(&["formulaLimits"], |reader, name| {
                match name {
                    "formulaLimits" => limits = model::formula_limits(reader)?,
                    _ => return Err(reader.internal("decode.options")),
                }
                Ok(())
            })?;
            Ok(Options::Limits(limits))
        }
        Operation::ModelEvaluate | Operation::ModelEstimate => {
            let mut options = ModelOptions::default();
            reader.object(
                &["formulaLimits", "secondOrder", "monteCarlo"],
                |reader, name| {
                    match name {
                        "formulaLimits" => options.limits = model::formula_limits(reader)?,
                        "secondOrder" => options.second_order = reader.boolean()?,
                        "monteCarlo" => options.monte_carlo = Some(monte_carlo(reader)?),
                        _ => return Err(reader.internal("decode.options")),
                    }
                    Ok(())
                },
            )?;
            Ok(Options::Model(options))
        }
        Operation::ModelEvaluateJoint => {
            let mut options = JointOptions::default();
            reader.object(
                &["formulaLimits", "secondOrder", "monteCarlo"],
                |reader, name| {
                    match name {
                        "formulaLimits" => options.limits = model::formula_limits(reader)?,
                        "secondOrder" => options.second_order = reader.boolean()?,
                        "monteCarlo" => options.monte_carlo = Some(monte_carlo(reader)?),
                        _ => return Err(reader.internal("decode.options")),
                    }
                    Ok(())
                },
            )?;
            Ok(Options::Joint(options))
        }
        _ => Err(reader.internal("decode.options")),
    }
}

fn monte_carlo(reader: &mut Reader<'_>) -> Outcome<MonteCarlo> {
    use crate::protocol::limits::{MC_MAX_SIGNIFICANT_DIGITS, MC_MAX_TRIALS, MC_MIN_TRIALS};
    let kind = variant(reader, &["fixed", "adaptive"])?;
    let mut trials = None;
    let mut digits = None;
    let mut max_trials = None;
    let mut seed = None;
    let mut probability = None;
    let mut max_work = None;
    let fields: &'static [&'static str] = if kind == "fixed" {
        &["kind", "trials", "seed", "coverageProbability", "maxWork"]
    } else {
        &[
            "kind",
            "significantDigits",
            "maxTrials",
            "seed",
            "coverageProbability",
            "maxWork",
        ]
    };
    reader.object(fields, |reader, name| {
        match name {
            "kind" => {
                reader.string(TAG_LENGTH)?;
            }
            "trials" => trials = Some(reader.integer(MC_MIN_TRIALS, MC_MAX_TRIALS)?),
            "significantDigits" => digits = Some(reader.integer(1, MC_MAX_SIGNIFICANT_DIGITS)?),
            "maxTrials" => max_trials = Some(reader.integer(MC_MIN_TRIALS, MC_MAX_TRIALS)?),
            "seed" => seed = Some(reader.integer(0, u64::MAX)?),
            "maxWork" => {
                max_work = Some(reader.integer(1, crate::protocol::limits::MC_WORK_LIMIT)?);
            }
            "coverageProbability" => {
                let value = common::open_probability(reader)?;
                if !monte_carlo::holds(&value) {
                    return Err(monte_carlo::precision(reader.current_path()));
                }
                probability = Some(value);
            }
            _ => return Err(reader.internal("decode.monteCarlo")),
        }
        Ok(())
    })?;
    if kind == "fixed" {
        Ok(MonteCarlo::Fixed {
            trials: required(reader, trials, "trials")?,
            seed,
            coverage_probability: probability,
            max_work: max_work.filter(|limit| *limit != crate::protocol::limits::MC_WORK_LIMIT),
        })
    } else {
        Ok(MonteCarlo::Adaptive {
            significant_digits: required(reader, digits, "significantDigits")?,
            max_trials,
            seed,
            coverage_probability: probability,
            max_work: max_work.filter(|limit| *limit != crate::protocol::limits::MC_WORK_LIMIT),
        })
    }
}

fn input_of(reader: &mut Reader<'_>, operation: Operation) -> Outcome<Request> {
    match operation {
        Operation::Info => Err(reader.internal("decode.input")),
        Operation::FormulaCheck => formula_check(reader),
        Operation::FormulaEvaluate => formula_evaluate(reader),
        Operation::FormulaEvaluateSteps => steps::formula_evaluate_steps(reader),
        Operation::ModelEvaluate => model::model_input(reader),
        Operation::ModelEstimate => match model::model_input(reader)? {
            Request::ModelEvaluate(model) => Ok(Request::ModelEstimate(model)),
            _ => Err(reader.internal("decode.estimate")),
        },
        Operation::ModelEvaluateJoint => model::joint_input(reader),
        Operation::UncertaintyTypeA => stats::type_a(reader),
        Operation::UncertaintyTypeB => stats::type_b(reader),
        Operation::StatisticsCoverageFactor => stats::coverage_factor(reader),
        Operation::StatisticsStudentTQuantile => stats::student_t_quantile(reader),
        Operation::StatisticsStudentTCdf => stats::student_t_cdf(reader),
        Operation::StatisticsNormalQuantile => stats::normal_quantile(reader),
        Operation::StatisticsWelchSatterthwaite => stats::welch_satterthwaite(reader),
        Operation::CurveFit => fit::fit(reader),
        Operation::StatisticsDominantCoverageFactor => stats::dominant_coverage_factor(reader),
    }
}

fn formula_check(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut formula = None;
    let mut variables = None;
    reader.object(&["formula", "variables"], |reader, name| {
        match name {
            "formula" => formula = Some(reader.string(MAX_FORMULA_BYTES)?),
            "variables" => {
                let mut seen = std::collections::BTreeSet::new();
                let names = reader.array(MAX_VARIABLES, |reader, _| {
                    let name = symbol(reader)?;
                    if !seen.insert(name.clone()) {
                        return Err(reader
                            .error(ErrorCode::DuplicateItem, Params::new().text("item", name)));
                    }
                    Ok(name)
                })?;
                variables = Some(names);
            }
            _ => return Err(reader.internal("decode.formulaCheck")),
        }
        Ok(())
    })?;
    Ok(Request::FormulaCheck(FormulaCheckRequest {
        limits: FormulaLimits::DEFAULT,
        formula: required(reader, formula, "formula")?,
        variables,
        tree: true,
    }))
}

fn formula_evaluate(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut formula = None;
    let mut values = None;
    reader.object(&["formula", "values"], |reader, name| {
        match name {
            "formula" => formula = Some(reader.string(MAX_FORMULA_BYTES)?),
            "values" => {
                values = Some(reader.map(MAX_VARIABLES, |reader, key| {
                    check_symbol(reader, key)?;
                    reader.decimal()
                })?);
            }
            _ => return Err(reader.internal("decode.formulaEvaluate")),
        }
        Ok(())
    })?;
    Ok(Request::FormulaEvaluate(FormulaEvaluateRequest {
        limits: FormulaLimits::DEFAULT,
        formula: required(reader, formula, "formula")?,
        values: required(reader, values, "values")?,
    }))
}
