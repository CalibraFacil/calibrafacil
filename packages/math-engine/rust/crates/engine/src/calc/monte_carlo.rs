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
//! trials the model may have (`ERR_WORK_EXCEEDED`, `maximumTrials`). What a
//! trial costs beyond that (the long reduction of a periodic function's
//! argument, the Student t inverse's iteration) is counted as it is spent
//! (`McModel::run_within`): a fixed run that spends the limit is
//! `ERR_WORK_EXCEEDED` with the trial (`trials`), an adaptive one ends there,
//! not stabilized (`DIAG_MONTE_CARLO_NOT_STABILIZED`, `reason` `work`). The
//! time per unit measured by `calc/tests/probe.rs` (`mc_cost`, release build,
//! one core) over seventeen shapes (arithmetic, every kind of deviate,
//! elementary functions, powers, `student_t_inverse_2t` at ordinary and tiny
//! tails, `sin` and `tan` of arguments near 1e22 and 1e300, multivariate
//! Gaussians of 4 and 50) is 0.68 to 1.14 ns natively on a quiet machine
//! (the first fourteen; 1.7 to 3.3 ns for all seventeen under a load of
//! twelve on sixteen cores): the limit is 0.34 to 0.57 s of a run, 1.7 s at
//! the most loaded.
//!
//! # Binary64 is checked first
//!
//! Before the first draw the run is checked against the exact result
//! ([`binary64_holds`], SPEC 7): where binary64 cannot build the model, does
//! not agree with it at the estimates, or cannot resolve its spread, no run
//! is reported (`DIAG_MONTE_CARLO_UNAVAILABLE`) and the GUM result stands; so
//! is a model undefined in every trial.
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
//! DiscardUndefined`); every trial undefined (or so many that too few remain
//! for the interval) is `DIAG_MONTE_CARLO_UNAVAILABLE` with `undefined`.
//! The adaptive procedure is the mc layer's default (ten batches before the
//! first test, both intervals' endpoints tested, δ of 7.9.2 undivided). The
//! validation of clause 8 compares y ± U (U with the model's k, fixed or
//! not), and y₂ ± k·u₂ when the second-order assessment gave u₂, with the
//! probabilistically symmetric coverage interval at the run's probability, δ
//! being formed from u(y) at the run's significant digits (2 for a fixed
//! number of trials).

use std::collections::BTreeMap;

use crate::gum::Dof;
use crate::mc::cost::WORK_LIMIT;
use crate::mc::{
    AdaptiveOptions, Distribution, DomainPolicy, GumInterval, InputSpec, IntervalKind, McError,
    McModel, McOptions, Probability, Procedure, ProcedureOutcome, Validation, ValidationRequest,
    Verdict,
};
use crate::protocol::limits::MC_MAX_TRIALS;
use crate::protocol::{
    Diagnostic, DiagnosticCode, ErrorCode, Interval, McCheck, MonteCarlo, MonteCarloResult,
    Outcome, Params, ProtocolError, Request, UncertaintyKind, input_fingerprint, internal_error,
};
use crate::real::{Exact, Work};
use crate::second_order::{SecondOrder, SecondOrderError};

use super::convert::{exact_of_f64, nearest_f64, six_digits};
use super::errors::real_error;
use super::model::Solved;
use super::sampled;

/// The significant digits of u(y) that fix δ for a run of a fixed number of
/// trials.
pub const FIXED_RUN_DIGITS: u32 = 2;

/// The adaptive run aims at δ/5, as JCGM 101 8.2 recommends for results
/// that validate a GUM interval.
pub const VALIDATION_DIVISOR: f64 = 5.0;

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

/// The distribution of one independent quantity; `Err(Unavailable)` when
/// its limits x ± a, formed exactly, pass the size limit of exact values
/// (binary64 cannot be given them: `precision`).
fn distribution(
    solved: &Solved<'_>,
    index: usize,
    work: &mut Work,
) -> Outcome<Result<Distribution, Unavailable>> {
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
    let limits = |work: &mut Work| -> Outcome<Result<(f64, f64), Unavailable>> {
        let a = quantity
            .resolved
            .half_width
            .as_ref()
            .ok_or_else(|| internal_error("calc.mcHalfWidth"))?;
        let both = x
            .sub(a, work)
            .and_then(|lower| Ok((lower, x.add(a, work)?)));
        match both {
            Ok((lower, upper)) => Ok(Ok((nearest_f64(&lower), nearest_f64(&upper)))),
            Err(error) if super::second::is_size(&error) => Ok(Err(Unavailable::Precision)),
            Err(error) => Err(at(error)),
        }
    };
    Ok(Ok(match kind {
        UncertaintyKind::Rectangular => {
            let (lower, upper) = match limits(work)? {
                Ok(pair) => pair,
                Err(reason) => return Ok(Err(reason)),
            };
            Distribution::Rectangular { lower, upper }
        }
        UncertaintyKind::Triangular => {
            let (lower, upper) = match limits(work)? {
                Ok(pair) => pair,
                Err(reason) => return Ok(Err(reason)),
            };
            Distribution::Triangular { lower, upper }
        }
        UncertaintyKind::UShaped => {
            let (lower, upper) = match limits(work)? {
                Ok(pair) => pair,
                Err(reason) => return Ok(Err(reason)),
            };
            Distribution::Arcsine { lower, upper }
        }
        UncertaintyKind::Custom => Distribution::Gaussian {
            mean: nearest_f64(x),
            standard_deviation: u,
        },
        UncertaintyKind::Trapezoidal => {
            let (lower, upper) = match limits(work)? {
                Ok(pair) => pair,
                Err(reason) => return Ok(Err(reason)),
            };
            let beta = match solved
                .symbols
                .get(index)
                .and_then(|symbol| solved.request.quantities.get(symbol))
                .map(|given| &given.uncertainty)
            {
                Some(crate::protocol::Uncertainty::Trapezoidal { beta, .. }) => {
                    nearest_f64(&super::convert::exact(beta, work).map_err(at)?)
                }
                _ => return Err(internal_error("calc.mcBeta")),
            };
            Distribution::Trapezoidal { lower, upper, beta }
        }
        UncertaintyKind::CurvilinearTrapezoid => {
            let (lower, upper) = match limits(work)? {
                Ok(pair) => pair,
                Err(reason) => return Ok(Err(reason)),
            };
            let d = match solved
                .symbols
                .get(index)
                .and_then(|symbol| solved.request.quantities.get(symbol))
                .map(|given| &given.uncertainty)
            {
                Some(crate::protocol::Uncertainty::CurvilinearTrapezoid {
                    limit_half_width,
                    ..
                }) => nearest_f64(&super::convert::exact(limit_half_width, work).map_err(at)?),
                _ => return Err(internal_error("calc.mcLimitHalfWidth")),
            };
            // The request has d ≤ a exactly (JCGM 101 6.4.3.1); the limits
            // and d rounded to binary64 can break a + d ≤ b − d by a unit in
            // the last place, which the sampler refuses. A d at most four
            // units in the last place lower is sampled then; a model whose
            // rounding needs more has no run.
            let mut d = d;
            let mut steps = 0_u32;
            while lower + d > upper - d && d > 0.0 && steps < 4 {
                d = f64::from_bits(d.to_bits().saturating_sub(1));
                steps = steps.saturating_add(1);
            }
            if lower + d > upper - d {
                return Ok(Err(Unavailable::Precision));
            }
            Distribution::CurvilinearTrapezoid { lower, upper, d }
        }
        UncertaintyKind::Influences => return Err(internal_error("calc.mcInfluences")),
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
    }))
}

/// The inputs of the run, in stream order (`Err(Unavailable)` as
/// [`distribution`]).
fn inputs(solved: &Solved<'_>, work: &mut Work) -> Outcome<Result<Vec<InputSpec>, Unavailable>> {
    let mut specs = Vec::new();
    // The covariances by pair, built once: a lookup per cell of a joint
    // input's matrix is then a search of at most 32 640 pairs, not a scan of
    // them (256 correlated quantities are 65 536 cells).
    let pairs: BTreeMap<(usize, usize), &Exact> = solved
        .prepared
        .covariances
        .entries
        .iter()
        .map(|entry| {
            let pair = if entry.first < entry.second {
                (entry.first, entry.second)
            } else {
                (entry.second, entry.first)
            };
            (pair, &entry.value)
        })
        .collect();
    let covariance_of = |first: usize, second: usize| -> Option<&Exact> {
        let pair = if first < second {
            (first, second)
        } else {
            (second, first)
        };
        pairs.get(&pair).copied()
    };
    for group in groups(solved) {
        let symbol = |index: usize| solved.symbols.get(index).cloned().unwrap_or_default();
        if let [index] = group[..] {
            let distribution = match distribution(solved, index, work)? {
                Ok(distribution) => distribution,
                Err(reason) => return Ok(Err(reason)),
            };
            specs.push(InputSpec::Independent {
                symbol: symbol(index),
                distribution,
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
    Ok(Ok(specs))
}

fn check(validation: &Validation) -> Outcome<McCheck> {
    Ok(McCheck {
        d_low: six_digits(validation.d_low, "calc.mcLow")?,
        d_high: six_digits(validation.d_high, "calc.mcHigh")?,
        delta: six_digits(validation.delta, "calc.mcDelta")?,
        standard_error_low: six_digits(validation.standard_error_low, "calc.mcErrorLow")?,
        standard_error_high: six_digits(validation.standard_error_high, "calc.mcErrorHigh")?,
        verdict: validation.verdict.as_str(),
    })
}

fn interval(value: &crate::mc::Interval) -> Outcome<Interval> {
    Ok(Interval {
        low: six_digits(value.low, "calc.mcInterval")?,
        high: six_digits(value.high, "calc.mcInterval")?,
    })
}

fn optional(value: Option<f64>, site: &'static str) -> Outcome<Option<String>> {
    value.map(|inner| six_digits(inner, site)).transpose()
}

/// Why a run is not reported (`DIAG_MONTE_CARLO_UNAVAILABLE`, SPEC 7).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Unavailable {
    /// binary64 does not agree with the exact result at the estimates, or
    /// the estimate or u_c lies where binary64 loses precision.
    Precision,
    /// A literal, a parameter of an input, the value or a first-order term
    /// is beyond the range of binary64.
    Overflow,
    /// The model is undefined in every trial, or in so many that too few
    /// remain for the coverage interval.
    Undefined,
}

impl Unavailable {
    /// The `reason` parameter of `DIAG_MONTE_CARLO_UNAVAILABLE`.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Unavailable::Precision => "precision",
            Unavailable::Overflow => "overflow",
            Unavailable::Undefined => "undefined",
        }
    }
}

/// What a failure of the mc layer means for the request: a run that is not
/// reported (with its reason), or an error.
fn mc_outcome(error: &McError) -> Result<Unavailable, ProtocolError> {
    match error {
        McError::NoValidTrials { .. }
        | McError::ModelUndefined { .. }
        | McError::TooFewTrials { .. } => Ok(Unavailable::Undefined),
        // The model binary64 cannot build: a literal beyond its range, an
        // input distribution whose parameters are not finite.
        McError::LiteralOverflow | McError::InvalidDistribution { .. } => Ok(Unavailable::Overflow),
        // The exact layer accepted the covariances (SPEC 4.1); a binary64
        // factorization that refuses them has lost the matrix to rounding.
        McError::InvalidCovariance { .. } => Ok(Unavailable::Precision),
        McError::WorkExceeded { evaluated } => Err(ProtocolError::new(
            ErrorCode::WorkExceeded,
            "options.monteCarlo",
            Params::new().big_int("trials", *evaluated),
        )),
        McError::OutOfMemory { .. } => Err(ProtocolError::new(
            ErrorCode::WorkExceeded,
            "options.monteCarlo",
            Params::new(),
        )),
        // The calculation never builds these: the symbols are the budget's,
        // the options its own, the formula one the formula layer read.
        McError::UnknownSymbol { .. } | McError::DuplicateSymbol { .. } => {
            Err(internal_error("calc.monteCarloSymbol"))
        }
        McError::InvalidOptions { .. } => Err(internal_error("calc.monteCarloOptions")),
        McError::InvalidFormula { .. } => Err(internal_error("calc.monteCarloFormula")),
        McError::Internal { .. } => Err(internal_error("calc.monteCarlo")),
    }
}

/// The smallest u_c a run is made for: 2^-969, so that a deviation of one
/// unit in the last place of u_c (u_c 2^-52) is still a normal number and the
/// sample keeps every bit of its spread (SPEC 7: "where binary64 keeps its
/// full precision").
const SMALLEST_UNCERTAINTY: f64 = 1.0020841800044864e-292;
/// The largest estimate and u_c a run is made for: 2^1013, so that every
/// value within 512 standard uncertainties of the estimate is finite.
const LARGEST_SCALE: f64 = 2.7438949455748545e305;

/// How much finer than the smallest numerical tolerance of a run the
/// rounding of a binary64 value must be: a hundredth. A value of the sample
/// is rounded to its unit in the last place, so it is off by up to
/// 2^-53 |y|; δ of 7.9.2 is at least ½ u(y) 10^-ndig (u(y) rounded to ndig
/// digits ends at the power of ten δ is half of). With that rounding a
/// hundredth of δ, it moves a validation by at most 1 % of its tolerance and
/// the standard deviation by less than its sixth digit.
const RESOLUTION_MARGIN: f64 = 100.0;

/// The work [`binary64_holds`] may take: one scalar pass and one pass on
/// jets per differentiated quantity of the largest model (10 000 nodes, 256
/// quantities) is 10 250 000 units of the second-order layer (each 2 to 23
/// ns, `second_order`), so this never refuses a model the formula limits
/// accept, and it is at most about a quarter of a second.
const CHECK_WORK_LIMIT: u64 = 16_000_000;

/// Whether binary64 holds the model (SPEC 7), and if it does not, why: the
/// check of the second-order assessment (PROTOCOL section 7, check 1) on the
/// value at the estimates and the first-order terms c_i u_i of the
/// quantities the formula differentiates, computed in binary64 by
/// `second_order::first_order`; the same for the linear term c·(X − x) of
/// each quantity the formula does not use (c·u in binary64 against the
/// exact c·u); then the estimate and u_c inside the range where binary64
/// keeps its precision ([`SMALLEST_UNCERTAINTY`], [`LARGEST_SCALE`]).
fn binary64_holds(
    solved: &Solved<'_>,
    terms: &[sampled::Term],
    ndig: u32,
    work: &mut Work,
) -> Outcome<Option<Unavailable>> {
    let at_input = |error| real_error(&error, "input");
    let mut inputs = Vec::with_capacity(solved.symbols.len());
    for (index, ((symbol, quantity), given)) in solved
        .symbols
        .iter()
        .zip(&solved.prepared.quantities)
        .zip(&solved.explicit)
        .enumerate()
    {
        let path = solved.quantity_path(index);
        let estimate = nearest_f64(&quantity.estimate);
        let uncertainty = nearest_f64(&quantity.resolved.standard_uncertainty);
        if !(estimate.is_finite() && uncertainty.is_finite()) {
            return Ok(Some(Unavailable::Overflow));
        }
        // The distance of an input's estimate or standard uncertainty to its
        // double: an input has at most 512 digits, so this fits the size
        // limit whatever the double; a failure here is the budget's.
        let distance = |exact: &Exact, binary: f64, work: &mut Work| {
            super::second::distance_bound(exact, binary, work)
                .map_err(|error| real_error(&error, &path))
        };
        inputs.push(crate::second_order::Input {
            symbol: symbol.clone(),
            estimate,
            standard_uncertainty: uncertainty,
            kurtosis: crate::second_order::NORMAL_KURTOSIS,
            included: given.is_none(),
            estimate_bound: Some(distance(&quantity.estimate, estimate, work)?),
            uncertainty_bound: Some(distance(
                &quantity.resolved.standard_uncertainty,
                uncertainty,
                work,
            )?),
        });
    }
    let computed = match crate::second_order::first_order(solved.formula, &inputs, CHECK_WORK_LIMIT)
    {
        Ok(computed) => computed,
        Err(SecondOrderError::LiteralOverflow | SecondOrderError::InvalidInput { .. }) => {
            return Ok(Some(Unavailable::Overflow));
        }
        Err(SecondOrderError::WorkExceeded { .. }) => {
            return Err(ProtocolError::new(
                ErrorCode::WorkExceeded,
                "options.monteCarlo",
                Params::new(),
            ));
        }
        // The rest are requests the calculation has already refused (a
        // symbol that is not a quantity, a non-smooth function of a
        // differentiated quantity, more than 256 inputs, a formula beyond
        // 10 000 nodes or of the wrong arity): a defect if reached, named.
        Err(SecondOrderError::NonSmooth { .. }) => {
            return Err(internal_error("calc.monteCarloCheckNonSmooth"));
        }
        Err(
            SecondOrderError::Formula(_)
            | SecondOrderError::UnknownSymbol { .. }
            | SecondOrderError::DuplicateSymbol { .. }
            | SecondOrderError::InvalidOptions { .. }
            | SecondOrderError::TooManyInputs { .. }
            | SecondOrderError::InvalidFormula { .. }
            | SecondOrderError::Internal { .. },
        ) => return Err(internal_error("calc.monteCarloCheck")),
    };
    // A binary64 program that is undefined or overflows where the exact
    // model has a value has lost the model to binary64.
    let reason_of = |reason: crate::second_order::Reason| match reason {
        crate::second_order::Reason::Overflow => Unavailable::Overflow,
        crate::second_order::Reason::Undefined | crate::second_order::Reason::Precision => {
            Unavailable::Precision
        }
    };
    let value = match computed.value {
        Ok(value) => value,
        Err(reason) => return Ok(Some(reason_of(reason))),
    };
    let first_order = match computed.terms {
        Ok(terms) => terms,
        Err(reason) => return Ok(Some(reason_of(reason))),
    };
    if !value.is_finite() || first_order.iter().any(|(_, term)| !term.is_finite()) {
        return Ok(Some(Unavailable::Overflow));
    }
    if !super::second::agrees(solved, value, &first_order, work).map_err(at_input)? {
        return Ok(Some(Unavailable::Precision));
    }
    for term in terms {
        let index = solved
            .symbols
            .binary_search(&term.symbol)
            .map_err(|_| internal_error("calc.mcLinearTerm"))?;
        let (Some(quantity), Some(Some(coefficient))) = (
            solved.prepared.quantities.get(index),
            solved.explicit.get(index),
        ) else {
            return Err(internal_error("calc.mcLinearTerm"));
        };
        let u = nearest_f64(&quantity.resolved.standard_uncertainty);
        let binary = term.coefficient * u;
        if !(term.coefficient.is_finite() && term.estimate.is_finite() && binary.is_finite()) {
            return Ok(Some(Unavailable::Overflow));
        }
        let agrees = (|| -> Result<bool, crate::real::RealError> {
            let exact = coefficient.mul(&quantity.resolved.standard_uncertainty, work)?;
            let difference = exact_of_f64(binary, work)?.sub(&exact, work)?.abs(work)?;
            let limit = exact.abs(work)?.mul(
                &Exact::ratio(
                    crate::bigint::BigInt::from_u64(1),
                    crate::bigint::BigInt::from_u64(1_000_000_000),
                    work,
                )?,
                work,
            )?;
            Ok(difference.compare(&limit, work)? != std::cmp::Ordering::Greater)
        })();
        match agrees {
            Ok(true) => {}
            Ok(false) => return Ok(Some(Unavailable::Precision)),
            Err(error) if super::second::is_size(&error) => {
                return Ok(Some(Unavailable::Precision));
            }
            Err(error) => return Err(at_input(error)),
        }
    }
    let y = nearest_f64(&solved.value);
    let u_c = nearest_f64(&solved.gum.combined.combined_standard_uncertainty);
    if !(y.abs() <= LARGEST_SCALE && u_c <= LARGEST_SCALE) {
        return Ok(Some(Unavailable::Overflow));
    }
    if solved.gum.combined.combined_standard_uncertainty.is_zero() {
        return Ok(None);
    }
    if u_c < SMALLEST_UNCERTAINTY {
        return Ok(Some(Unavailable::Precision));
    }
    // The resolution of the sample: the half unit in the last place of y
    // (2^-53 |y|), and of each input as it reaches y (its sensitivity times
    // the half unit in the last place of its estimate: the draws are rounded
    // there), each at most a hundredth of the smallest δ of the run,
    // ½ u_c 10^-ndig ([`RESOLUTION_MARGIN`]). Compared as
    // |a| 2^-53 · 2 · 100 · 10^ndig <= u_c, in binary64: a threshold, which a
    // product that overflows fails.
    let ten_to_ndig = (0..ndig).fold(1.0_f64, |power, _| power * 10.0);
    let factor = 2.0 * RESOLUTION_MARGIN * ten_to_ndig / 9_007_199_254_740_992.0;
    let resolved = |size: f64| size * factor <= u_c;
    if !resolved(y.abs()) {
        return Ok(Some(Unavailable::Precision));
    }
    for (line, quantity) in solved.gum.budget.iter().zip(&solved.prepared.quantities) {
        if quantity.resolved.standard_uncertainty.is_zero() {
            continue;
        }
        let reach = nearest_f64(&line.sensitivity).abs() * nearest_f64(&quantity.estimate).abs();
        if !resolved(reach) {
            return Ok(Some(Unavailable::Precision));
        }
    }
    Ok(None)
}

/// The probability of the run as the mc layer holds it: the model's, or the
/// run's own when the model fixes k. The reader has refused a probability of
/// more than 18 decimal places, so both parts fit 64 bits.
fn probability(solved: &Solved<'_>, asked: &MonteCarlo, work: &mut Work) -> Outcome<Probability> {
    let (p, path) = match (&solved.request.coverage, asked.coverage_probability()) {
        (crate::protocol::Coverage::Probability(p, _), None) => (p, "input.coverageProbability"),
        (crate::protocol::Coverage::Factor(_), Some(p)) => {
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

/// `DIAG_MONTE_CARLO_UNAVAILABLE` with its reason: no run is reported.
fn not_reported(
    reason: Unavailable,
    diagnostics: &mut Vec<Diagnostic>,
) -> Option<MonteCarloResult> {
    diagnostics.push(Diagnostic::new(
        DiagnosticCode::MonteCarloUnavailable,
        Params::new().text("reason", reason.as_str()),
    ));
    None
}

/// The run, its diagnostics pushed onto `diagnostics`; `None` when it is not
/// reported (`DIAG_MONTE_CARLO_UNAVAILABLE`, SPEC 7). In order: the model is
/// built in binary64 (a literal or an input it cannot hold: `overflow`); the
/// run is priced (`ERR_WORK_EXCEEDED` before the first draw); binary64 is
/// checked against the exact result ([`binary64_holds`]); the trials run,
/// counting what they spend beyond the price (a fixed run that spends the
/// limit is `ERR_WORK_EXCEEDED`, an adaptive one ends there); a model
/// undefined in every trial, or in too many for the interval, is
/// `undefined`.
pub fn run(
    solved: &Solved<'_>,
    whole: &Request,
    asked: &MonteCarlo,
    second: Option<&SecondOrder>,
    work: &mut Work,
    diagnostics: &mut Vec<Diagnostic>,
) -> Outcome<Option<MonteCarloResult>> {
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
    // y₂ and k·u₂ are formed exactly from the binary64 figures; where that
    // passes the size limit of exact values (a y whose denominator is already
    // near 2^16384) there is no second-order interval to validate, which is
    // not an error of the request.
    let second_interval = match second.and_then(|numbers| {
        numbers
            .standard_uncertainty
            .map(|u2| (numbers.estimate_shift, u2))
    }) {
        Some((shift, u2)) => {
            let interval = (|| -> Result<GumInterval, crate::real::RealError> {
                let shifted = y.add(&exact_of_f64(shift, work)?, work)?;
                let expanded = solved
                    .gum
                    .expanded
                    .coverage_factor
                    .mul(&exact_of_f64(u2, work)?, work)?;
                Ok(GumInterval::new(
                    nearest_f64(&shifted),
                    nearest_f64(&expanded),
                ))
            })();
            match interval {
                Ok(interval) => Some(interval),
                Err(error) if super::second::is_size(&error) => None,
                Err(error) => return Err(at_input(error)),
            }
        }
        None => None,
    };
    let specs = match inputs(solved, work)? {
        Ok(specs) => specs,
        Err(reason) => return Ok(not_reported(reason, diagnostics)),
    };
    let terms = linear_terms(solved)?;
    let tree = sampled::Sampled::new(solved.formula, terms.clone());
    let model = match McModel::new(&tree, &specs) {
        Ok(model) => model,
        Err(error) => return Ok(not_reported(mc_outcome(&error)?, diagnostics)),
    };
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
                        .max(crate::mc::MIN_BATCH_TRIALS);
                    if cap < batch.saturating_mul(crate::mc::DEFAULT_MINIMUM_BATCHES) {
                        return Err(too_dear());
                    }
                    cap
                }
            };
            // JCGM 101 8.2: results that validate a GUM interval are
            // obtained to δ/5, as far as the cap allows; δ is formed from the
            // exact GUM u_c, known before the first draw, so that it cannot
            // jump tenfold when the run's u(y) crosses a power of ten (SPEC
            // 7). With u_c zero (a first order that vanishes) the run's own
            // u(y) is the basis, as 7.9.2 has it.
            let reference = nearest_f64(&solved.gum.combined.combined_standard_uncertainty);
            let options = AdaptiveOptions {
                ndig: u32::try_from(*significant_digits)
                    .map_err(|_| internal_error("calc.mcDigits"))?,
                max_trials: cap,
                tolerance_divisor: VALIDATION_DIVISOR,
                reference_uncertainty: (reference.is_finite() && reference > 0.0)
                    .then_some(reference),
                ..AdaptiveOptions::default()
            };
            (Procedure::Adaptive(options), options.ndig, Some(cap))
        }
    };
    if let Some(reason) = binary64_holds(solved, &terms, ndig, work)? {
        return Ok(not_reported(reason, diagnostics));
    }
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
    let report = match model.run_within(&options, WORK_LIMIT) {
        Ok(report) => report,
        Err(error) => return Ok(not_reported(mc_outcome(&error)?, diagnostics)),
    };
    let (stabilized, tolerance, achieved_tolerance) = match report.procedure {
        ProcedureOutcome::Fixed => (None, None, None),
        ProcedureOutcome::Adaptive(outcome) => (
            Some(outcome.stabilized),
            optional(outcome.test_tolerance, "calc.mcTolerance")?,
            optional(outcome.achieved_tolerance, "calc.mcAchieved")?,
        ),
    };
    if let ProcedureOutcome::Adaptive(outcome) = report.procedure
        && !outcome.stabilized
    {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::MonteCarloNotStabilized,
            Params::new().big_int("trials", report.trials).text(
                "reason",
                if outcome.work_exhausted {
                    "work"
                } else {
                    "trialCap"
                },
            ),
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
        let Some(outcome) = outcome else {
            continue;
        };
        let code = match outcome.verdict {
            Verdict::Validated => continue,
            Verdict::NotValidated => DiagnosticCode::MonteCarloNotValidated,
            Verdict::Inconclusive => DiagnosticCode::MonteCarloValidationInconclusive,
        };
        diagnostics.push(Diagnostic::new(
            code,
            Params::new()
                .text("against", against)
                .text("dLow", six_digits(outcome.d_low, "calc.mcLow")?)
                .text("dHigh", six_digits(outcome.d_high, "calc.mcHigh")?)
                .text("delta", six_digits(outcome.delta, "calc.mcDelta")?)
                .text(
                    "standardErrorLow",
                    six_digits(outcome.standard_error_low, "calc.mcErrorLow")?,
                )
                .text(
                    "standardErrorHigh",
                    six_digits(outcome.standard_error_high, "calc.mcErrorHigh")?,
                ),
        ));
    }
    Ok(Some(MonteCarloResult {
        trials: report.trials,
        stabilized,
        trial_cap,
        tolerance,
        achieved_tolerance,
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
    }))
}
