//! Monte Carlo of a model (SPEC 7), from its GUM result.
//!
//! # Inputs (JCGM 101, Table 1)
//!
//! One input per quantity, in budget order, except that the quantities joined
//! by a non-zero covariance are one multivariate Gaussian input (the group
//! takes the place of its first member). The position of an input in that
//! list is the stream index of the generator.
//!
//! | source | distribution |
//! | --- | --- |
//! | standard, normal, Type A, ν infinite | Gaussian N(x, u²) |
//! | standard, normal, Type A, ν finite | scaled and shifted t: x + u·t_ν |
//! | rectangular, triangular, U-shaped (any ν) | over [x − a, x + a] |
//! | custom | Gaussian N(x, (a/d)²) |
//! | correlated | multivariate Gaussian, the exact covariances |
//!
//! Every parameter is the binary64 number nearest to its exact value (x − a
//! and x + a are formed exactly first).
//!
//! # The model sampled
//!
//! The formula as written, plus c·(X − x) for each quantity the formula does
//! not use (it has an explicit sensitivity c), so that the run and the budget
//! describe one measurement (`sampled.rs`). An explicit coefficient on a
//! quantity the formula uses is not applied: the run samples the formula.
//!
//! # The work
//!
//! A run costs its trials times the work of one trial (`mc::cost`: the
//! weighted instructions of the compiled model and the deviates of its
//! inputs). A run whose trials, or an adaptive run whose cap, cost more than
//! `mc::cost::WORK_LIMIT` is refused before the first draw, with the most
//! trials the model may have (`ERR_WORK_EXCEEDED`, `maximumTrials`). The time
//! per unit measured by `calc/tests/probe.rs` (`mc_cost`, release build, one
//! core) over fourteen shapes (arithmetic, every kind of deviate, elementary
//! functions, powers, `student_t_inverse_2t`, multivariate Gaussians of 4 and
//! 50) is 0.68 to 1.14 ns natively: the limit is 0.34 to 0.57 s of a run.
//!
//! # The seed
//!
//! The seed given, or the first 64 bits of the input fingerprint: its first
//! sixteen hexadecimal digits read as a big-endian unsigned integer
//! (PROTOCOL.md 4.4). The fingerprint holds every number of the model and the
//! Monte Carlo options without the seed, so the same request gives the same
//! run, and a run is reproduced by giving its seed.
//!
//! # The run
//!
//! Undefined trials are left out and counted (`DomainPolicy::
//! DiscardUndefined`); every trial undefined is `ERR_MONTE_CARLO_UNDEFINED`.
//! The adaptive procedure is the mc layer's default (ten batches before the
//! first test, both intervals' endpoints tested, δ of 7.9.2 undivided). The
//! validation of clause 8 compares y ± U (U with the model's k, fixed or
//! not), and y₂ ± k·u₂ when the second-order assessment gave u₂, with the
//! probabilistically symmetric coverage interval at the run's probability, δ
//! being formed from u(y) at the run's significant digits (2 for a fixed
//! number of trials).

use std::collections::BTreeMap;

use crate::v1::gum::Dof;
use crate::v1::mc::cost::WORK_LIMIT;
use crate::v1::mc::{
    AdaptiveOptions, Distribution, DomainPolicy, GumInterval, InputSpec, IntervalKind, McError,
    McModel, McOptions, Probability, Procedure, ProcedureOutcome, Validation, ValidationRequest,
};
use crate::v1::protocol::limits::MC_MAX_TRIALS;
use crate::v1::protocol::{
    Diagnostic, DiagnosticCode, ErrorCode, Interval, McCheck, MonteCarlo, MonteCarloResult,
    Outcome, Params, ProtocolError, Request, UncertaintyKind, input_fingerprint, internal_error,
};
use crate::v1::real::{Exact, Work};
use crate::v1::second_order::SecondOrder;

use super::convert::{exact_of_f64, nearest_f64, six_digits};
use super::errors::real_error;
use super::model::Solved;
use super::sampled;

/// The significant digits of u(y) that fix δ for a run of a fixed number of
/// trials.
pub const FIXED_RUN_DIGITS: u32 = 2;

/// The seed derived from an input fingerprint: its first 64 bits.
pub fn derived_seed(fingerprint: &str) -> Outcome<u64> {
    let head = fingerprint
        .get(..16)
        .ok_or_else(|| internal_error("calc.fingerprintLength"))?;
    u64::from_str_radix(head, 16).map_err(|_| internal_error("calc.fingerprintHex"))
}

/// The groups of quantities joined by a non-zero covariance, each listed by
/// its members' indices in budget order, the groups in the order of their
/// first members. A quantity alone is a group of one.
fn groups(solved: &Solved<'_>) -> Vec<Vec<usize>> {
    let count = solved.symbols.len();
    let mut parent: Vec<usize> = (0..count).collect();
    let root = |parent: &[usize], mut at: usize| {
        for _ in 0..count {
            let up = parent.get(at).copied().unwrap_or(at);
            if up == at {
                break;
            }
            at = up;
        }
        at
    };
    for entry in &solved.prepared.covariances.entries {
        let a = root(&parent, entry.first);
        let b = root(&parent, entry.second);
        let (low, high) = if a < b { (a, b) } else { (b, a) };
        if let Some(slot) = parent.get_mut(high) {
            *slot = low;
        }
    }
    let mut members: BTreeMap<usize, Vec<usize>> = BTreeMap::new();
    for index in 0..count {
        members.entry(root(&parent, index)).or_default().push(index);
    }
    members.into_values().collect()
}

/// The distribution of one independent quantity.
fn distribution(solved: &Solved<'_>, index: usize, work: &mut Work) -> Outcome<Distribution> {
    let path = solved.quantity_path(index);
    let at = |error| real_error(&error, &path);
    let quantity = solved
        .prepared
        .quantities
        .get(index)
        .ok_or_else(|| internal_error("calc.mcQuantity"))?;
    let kind = solved
        .symbols
        .get(index)
        .and_then(|symbol| solved.request.quantities.get(symbol))
        .map(|given| given.uncertainty.kind())
        .ok_or_else(|| internal_error("calc.mcQuantity"))?;
    let x = &quantity.estimate;
    let u = nearest_f64(&quantity.resolved.standard_uncertainty);
    let limits = |work: &mut Work| -> Outcome<(f64, f64)> {
        let a = quantity
            .resolved
            .half_width
            .as_ref()
            .ok_or_else(|| internal_error("calc.mcHalfWidth"))?;
        let lower = x.sub(a, work).map_err(at)?;
        let upper = x.add(a, work).map_err(at)?;
        Ok((nearest_f64(&lower), nearest_f64(&upper)))
    };
    Ok(match kind {
        UncertaintyKind::Rectangular => {
            let (lower, upper) = limits(work)?;
            Distribution::Rectangular { lower, upper }
        }
        UncertaintyKind::Triangular => {
            let (lower, upper) = limits(work)?;
            Distribution::Triangular { lower, upper }
        }
        UncertaintyKind::UShaped => {
            let (lower, upper) = limits(work)?;
            Distribution::Arcsine { lower, upper }
        }
        UncertaintyKind::Custom => Distribution::Gaussian {
            mean: nearest_f64(x),
            standard_deviation: u,
        },
        UncertaintyKind::Standard | UncertaintyKind::Normal | UncertaintyKind::TypeA => {
            match &quantity.resolved.degrees_of_freedom {
                Dof::Infinite => Distribution::Gaussian {
                    mean: nearest_f64(x),
                    standard_deviation: u,
                },
                Dof::Finite(nu) => Distribution::StudentT {
                    location: nearest_f64(x),
                    scale: u,
                    degrees_of_freedom: nearest_f64(nu),
                },
            }
        }
    })
}

/// The inputs of the run, in stream order.
fn inputs(solved: &Solved<'_>, work: &mut Work) -> Outcome<Vec<InputSpec>> {
    let mut specs = Vec::new();
    let covariance_of = |first: usize, second: usize| -> Option<&Exact> {
        let (low, high) = if first < second {
            (first, second)
        } else {
            (second, first)
        };
        solved
            .prepared
            .covariances
            .entries
            .iter()
            .find(|entry| entry.first == low && entry.second == high)
            .map(|entry| &entry.value)
    };
    for group in groups(solved) {
        let symbol = |index: usize| solved.symbols.get(index).cloned().unwrap_or_default();
        if let [index] = group[..] {
            specs.push(InputSpec::Independent {
                symbol: symbol(index),
                distribution: distribution(solved, index, work)?,
            });
            continue;
        }
        let mut means = Vec::with_capacity(group.len());
        let mut covariance = Vec::with_capacity(group.len().saturating_mul(group.len()));
        for &row in &group {
            let quantity = solved
                .prepared
                .quantities
                .get(row)
                .ok_or_else(|| internal_error("calc.mcQuantity"))?;
            means.push(nearest_f64(&quantity.estimate));
            for &column in &group {
                let value = if row == column {
                    nearest_f64(&quantity.resolved.variance)
                } else {
                    covariance_of(row, column).map_or(0.0, nearest_f64)
                };
                covariance.push(value);
            }
        }
        specs.push(InputSpec::JointGaussian {
            symbols: group.iter().map(|&index| symbol(index)).collect(),
            means,
            covariance,
        });
    }
    Ok(specs)
}

fn check(validation: &Validation) -> Outcome<McCheck> {
    Ok(McCheck {
        d_low: six_digits(validation.d_low, "calc.mcLow")?,
        d_high: six_digits(validation.d_high, "calc.mcHigh")?,
        delta: six_digits(validation.delta, "calc.mcDelta")?,
        validated: validation.validated,
    })
}

fn interval(value: &crate::v1::mc::Interval) -> Outcome<Interval> {
    Ok(Interval {
        low: six_digits(value.low, "calc.mcInterval")?,
        high: six_digits(value.high, "calc.mcInterval")?,
    })
}

fn optional(value: Option<f64>, site: &'static str) -> Outcome<Option<String>> {
    value.map(|inner| six_digits(inner, site)).transpose()
}

/// The error of the mc layer, for a run of this model.
fn mc_error(error: &McError, solved: &Solved<'_>) -> ProtocolError {
    let quantity = |name: &str| crate::v1::protocol::field_path("input.quantities", name);
    match error {
        McError::NoValidTrials { evaluated } | McError::ModelUndefined { evaluated, .. } => {
            ProtocolError::new(
                ErrorCode::MonteCarloUndefined,
                "options.monteCarlo",
                Params::new().big_int("trials", *evaluated),
            )
        }
        McError::TooFewTrials { valid, .. } => ProtocolError::new(
            ErrorCode::MonteCarloUndefined,
            "options.monteCarlo",
            Params::new().big_int("trials", *valid),
        ),
        McError::InvalidDistribution { symbol, .. } => {
            ProtocolError::new(ErrorCode::ResultRange, quantity(symbol), Params::new())
        }
        McError::InvalidFormula { .. } => {
            ProtocolError::new(ErrorCode::ResultRange, "input.formula", Params::new())
        }
        McError::InvalidCovariance { .. } => ProtocolError::new(
            ErrorCode::CovarianceNotPsd,
            "input.relationships",
            Params::new().text(
                "symbol",
                solved
                    .prepared
                    .covariances
                    .entries
                    .first()
                    .and_then(|entry| solved.symbols.get(entry.first))
                    .cloned()
                    .unwrap_or_default(),
            ),
        ),
        McError::OutOfMemory { .. } => {
            ProtocolError::new(ErrorCode::WorkExceeded, "options.monteCarlo", Params::new())
        }
        McError::UnknownSymbol { .. }
        | McError::DuplicateSymbol { .. }
        | McError::InvalidOptions { .. }
        | McError::Internal { .. } => internal_error("calc.monteCarlo"),
    }
}

/// The probability of the run as the mc layer holds it: the model's, or the
/// run's own when the model fixes k. The reader has refused a probability of
/// more than 18 decimal places, so both parts fit 64 bits.
fn probability(solved: &Solved<'_>, asked: &MonteCarlo, work: &mut Work) -> Outcome<Probability> {
    let (p, path) = match (&solved.request.coverage, asked.coverage_probability()) {
        (crate::v1::protocol::Coverage::Probability(p), None) => (p, "input.coverageProbability"),
        (crate::v1::protocol::Coverage::Factor(_), Some(p)) => {
            (p, "options.monteCarlo.coverageProbability")
        }
        _ => return Err(internal_error("calc.mcCoverage")),
    };
    let p = super::convert::exact(p, work).map_err(|error| real_error(&error, path))?;
    let (Some(numerator), Some(denominator)) = (p.numerator().to_u64(), p.denominator().to_u64())
    else {
        return Err(internal_error("calc.mcProbability"));
    };
    Probability::new(numerator, denominator).map_err(|_| internal_error("calc.mcProbability"))
}

/// The terms the run adds to the formula: c·(X − x) for each quantity the
/// formula does not use, which has an explicit sensitivity c (SPEC 7).
fn linear_terms(solved: &Solved<'_>) -> Outcome<Vec<sampled::Term>> {
    let used: std::collections::BTreeSet<&str> = solved.formula.variables().collect();
    let mut terms = Vec::new();
    for ((symbol, quantity), given) in solved
        .symbols
        .iter()
        .zip(&solved.prepared.quantities)
        .zip(&solved.explicit)
    {
        if used.contains(symbol.as_str()) {
            continue;
        }
        let coefficient = given
            .as_ref()
            .ok_or_else(|| internal_error("calc.mcUnusedWithoutSensitivity"))?;
        terms.push(sampled::Term {
            symbol: symbol.clone(),
            coefficient: nearest_f64(coefficient),
            estimate: nearest_f64(&quantity.estimate),
        });
    }
    Ok(terms)
}

/// The run, its diagnostics pushed onto `diagnostics`.
pub fn run(
    solved: &Solved<'_>,
    whole: &Request,
    asked: &MonteCarlo,
    second: Option<&SecondOrder>,
    work: &mut Work,
    diagnostics: &mut Vec<Diagnostic>,
) -> Outcome<MonteCarloResult> {
    let coverage = probability(solved, asked, work)?;
    let seed = match asked.seed() {
        Some(seed) => seed,
        None => derived_seed(&input_fingerprint(
            whole,
            Some(solved.formula.normal_form()),
        )?)?,
    };
    let y = &solved.value;
    let gum = GumInterval::new(
        nearest_f64(y),
        nearest_f64(&solved.gum.expanded.expanded_uncertainty),
    );
    let at_input = |error| real_error(&error, "input");
    let second_interval = match second {
        Some(numbers) => match numbers.standard_uncertainty {
            Some(u2) => {
                let shifted = y
                    .add(
                        &exact_of_f64(numbers.estimate_shift, work).map_err(at_input)?,
                        work,
                    )
                    .map_err(at_input)?;
                let expanded = solved
                    .gum
                    .expanded
                    .coverage_factor
                    .mul(&exact_of_f64(u2, work).map_err(at_input)?, work)
                    .map_err(at_input)?;
                Some(GumInterval::new(
                    nearest_f64(&shifted),
                    nearest_f64(&expanded),
                ))
            }
            None => None,
        },
        None => None,
    };
    let specs = inputs(solved, work)?;
    let tree = sampled::Sampled::new(solved.formula, linear_terms(solved)?);
    let model = McModel::new(&tree, &specs).map_err(|error| mc_error(&error, solved))?;
    let within = model.trials_within(WORK_LIMIT);
    let too_dear = || {
        ProtocolError::new(
            ErrorCode::WorkExceeded,
            "options.monteCarlo",
            Params::new().big_int("maximumTrials", within),
        )
    };
    let (procedure, ndig, trial_cap) = match asked {
        MonteCarlo::Fixed { trials, .. } => {
            if model.run_cost(*trials) > WORK_LIMIT {
                return Err(too_dear());
            }
            (Procedure::Fixed { trials: *trials }, FIXED_RUN_DIGITS, None)
        }
        MonteCarlo::Adaptive {
            significant_digits,
            max_trials,
            ..
        } => {
            // A stated cap is the request's and is refused when the work
            // limit cannot afford it; an absent one is the model's own:
            // as many trials as the limit allows, at most 10 000 000, which
            // must still hold the first ten batches.
            let cap = match max_trials {
                Some(cap) => {
                    if model.run_cost(*cap) > WORK_LIMIT {
                        return Err(too_dear());
                    }
                    *cap
                }
                None => {
                    let cap = within.min(MC_MAX_TRIALS);
                    let batch = coverage
                        .hundred_over_complement()
                        .unwrap_or(u64::MAX)
                        .max(crate::v1::mc::MIN_BATCH_TRIALS);
                    if cap < batch.saturating_mul(crate::v1::mc::DEFAULT_MINIMUM_BATCHES) {
                        return Err(too_dear());
                    }
                    cap
                }
            };
            let options = AdaptiveOptions {
                ndig: u32::try_from(*significant_digits)
                    .map_err(|_| internal_error("calc.mcDigits"))?,
                max_trials: cap,
                ..AdaptiveOptions::default()
            };
            (Procedure::Adaptive(options), options.ndig, Some(cap))
        }
    };
    let options = McOptions {
        seed,
        coverage_probability: coverage,
        procedure,
        domain_policy: DomainPolicy::DiscardUndefined,
        validation: Some(ValidationRequest {
            ndig,
            interval: IntervalKind::ProbabilisticallySymmetric,
            gum: Some(gum),
            second_order: second_interval,
        }),
    };
    let report = model
        .run(&options)
        .map_err(|error| mc_error(&error, solved))?;
    let stabilized = match report.procedure {
        ProcedureOutcome::Fixed => None,
        ProcedureOutcome::Adaptive(outcome) => Some(outcome.stabilized),
    };
    if stabilized == Some(false) {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::MonteCarloNotStabilized,
            Params::new().big_int("trials", report.trials),
        ));
    }
    for (symbol, _) in &report.heavy_tailed_inputs {
        let index = solved
            .symbols
            .iter()
            .position(|known| known == symbol)
            .ok_or_else(|| internal_error("calc.mcHeavy"))?;
        let degrees = solved
            .prepared
            .quantities
            .get(index)
            .map(|quantity| &quantity.resolved.degrees_of_freedom)
            .ok_or_else(|| internal_error("calc.mcHeavy"))?;
        let text = super::convert::dof_text(degrees, work).map_err(at_input)?;
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::MonteCarloMomentsUndefined,
            Params::new()
                .text("quantity", symbol.as_str())
                .text("degreesOfFreedom", text),
        ));
    }
    let failed = report.failures.total();
    if failed > 0 {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::MonteCarloUndefinedDraws,
            Params::new()
                .big_int("count", failed)
                .big_int("trials", report.trials),
        ));
    }
    let validation = report.validation.as_ref();
    let against_gum = validation.and_then(|v| v.gum.as_ref());
    let against_second = validation.and_then(|v| v.second_order.as_ref());
    for (against, outcome) in [("gum", against_gum), ("secondOrder", against_second)] {
        if let Some(outcome) = outcome
            && !outcome.validated
        {
            diagnostics.push(Diagnostic::new(
                DiagnosticCode::MonteCarloNotValidated,
                Params::new()
                    .text("against", against)
                    .text("dLow", six_digits(outcome.d_low, "calc.mcLow")?)
                    .text("dHigh", six_digits(outcome.d_high, "calc.mcHigh")?)
                    .text("delta", six_digits(outcome.delta, "calc.mcDelta")?),
            ));
        }
    }
    Ok(MonteCarloResult {
        trials: report.trials,
        stabilized,
        trial_cap,
        seed: seed.to_string(),
        mean: optional(report.mean, "calc.mcMean")?,
        standard_deviation: optional(report.standard_uncertainty, "calc.mcDeviation")?,
        median: six_digits(report.median, "calc.mcMedian")?,
        symmetric_interval: interval(&report.symmetric)?,
        shortest_interval: interval(&report.shortest)?,
        skewness: optional(report.skewness, "calc.mcSkewness")?,
        excess_kurtosis: optional(report.excess_kurtosis, "calc.mcKurtosis")?,
        against_gum: against_gum.map(check).transpose()?,
        against_second_order: against_second.map(check).transpose()?,
    })
}
