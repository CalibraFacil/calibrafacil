//! `model.evaluateJoint`: several measurands over one table of quantities,
//! each result as `model.evaluate` gives it, and the covariance and
//! correlation matrices of the results (SPEC 4.4).
//!
//! # The order of the checks
//!
//! 1. Each measurand's formula is read, in order (`input.measurands[k].formula`),
//!    and its names: a name that is neither a quantity nor an earlier
//!    measurand is `ERR_UNKNOWN_IDENTIFIER` there.
//! 2. A quantity no measurand uses (directly, or through a quantity stated by
//!    its influences that one uses) is `ERR_UNUSED_QUANTITY`.
//! 3. The sources and the relationships of every elementary quantity
//!    (`model::table`): every refusal of a source or of a relationship is
//!    found here, once, at its path in the request.
//! 4. The formula of each quantity stated by its influences, then each
//!    measurand's formula with the earlier measurands and those quantities
//!    written in (`compose`): at most `MAX_COMPOSED_NODES` nodes, else
//!    `ERR_FORMULA_LIMIT` at the measurand's formula.
//! 5. Each measurand, in order, by `model::core` over its own quantities (the
//!    elementary quantities its composed formula uses) and the relationships
//!    between them: the very computation `model.evaluate` makes of the
//!    composed formula, so a measurand evaluated here and its formula written
//!    out in one `model.evaluate` give the same numbers and diagnostics.
//! 6. The covariances: `u(y_k, y_l) = Σ_i Σ_j c_ki c_lj u(x_i, x_j)` (GUM
//!    H.9, JCGM 100 5.2.2 Eq. 16 generalised; JCGM 102 6.2.1.3, `U_y = C U_x
//!    Cᵀ`), exact, over the elementary quantities, with `c_ki` the exact
//!    sensitivity of measurand `k` to quantity `i` (zero when it does not use
//!    it) and `u(x_i, x_j)` the variances and covariances of step 3. The
//!    diagonal is each measurand's u_c², which is checked equal to its own.
//!
//! 7. Contract 1.4: each measurand at its own coverage (the request's by
//!    default); its own fingerprints, `model.evaluate`'s of its formula
//!    written out over its own quantities, relationships and coverage,
//!    without Monte Carlo ([`alone`]); and the joint run, when asked
//!    ([`joint_run`]): every planned measurand's compiled model on the same
//!    trials (`mc::run_fixed_joint`), each measurand's report its run alone,
//!    and the sample covariance with its standard errors beside the exact.
//!
//! # The correlations
//!
//! `r(y_k, y_l) = u(y_k, y_l) / (u(y_k)·u(y_l))` (GUM 5.2.2 Eq. 14), one
//! correctly rounded value: the sign of the covariance times RN34 of the
//! root of the exact `u(y_k, y_l)² / (u²(y_k)·u²(y_l))` (exact when that is a
//! perfect square, so the diagonal is exactly 1). A measurand with a variance
//! of zero has no correlation: `null` in its row and column.
//!
//! # Cost
//!
//! Each measurand costs what `model.evaluate` of its composed formula costs,
//! except that the measurands' second-order assessments share the request's
//! one second-order work limit (80 million units, about a second): without
//! that, 64 measurands could each spend a whole limit.
//! The covariances are `n` sparse products `w_l = U c_l` (the variances and
//! the declared covariances: at most 256 + 2·32 640 exact products each) and
//! `n²` dot products of at most 256 terms, each exact operation charged by
//! the number layer, on the one work budget of the request. With the most
//! measurands (64) and quantities (256) that is about 4.2 million exact
//! products of 34-digit numbers, within the default budget.

use std::collections::{BTreeMap, BTreeSet};

use crate::formula::Formula;
use crate::protocol::{
    Coverage as WireCoverage, Decimal, ErrorCode, Evaluated, JointMonteCarloResult, JointRequest,
    JointResult, MeasurandResult, ModelOptions, ModelRequest, MonteCarlo, Outcome, Params,
    ProtocolError, Request, ResultBody, field_path, index_path, internal_error,
};
use crate::real::{self, Exact, Work};

use super::convert;
use super::errors::real_error;
use super::formula_ops::{parse, unknown_identifier};
use super::model::{
    SecondOrderState, compose, core, elementary_request, is_stated, stated_results, table,
    used_names,
};

fn formula_path(index: usize) -> String {
    field_path(&index_path("input.measurands", index), "formula")
}

/// The table as one `model.evaluate` request, without a formula: what the
/// layers below read.
fn whole_table(joint: &JointRequest) -> ModelRequest {
    ModelRequest {
        options: ModelOptions {
            limits: joint.options.limits,
            second_order: joint.options.second_order,
            monte_carlo: None,
        },
        formula: String::new(),
        quantities: joint.quantities.clone(),
        relationships: joint.relationships.clone(),
        coverage: match &joint.coverage {
            WireCoverage::Probability(p, rule) => WireCoverage::Probability(p.clone(), *rule),
            WireCoverage::Factor(k) => WireCoverage::Factor(k.clone()),
        },
    }
}

/// The request one measurand is evaluated as: its own quantities (the
/// elementary ones its composed formula uses), the whole list of
/// relationships, of which `model::table` keeps those between them, and its
/// own coverage (the request's when it states none).
fn measurand_request(
    elementary: &ModelRequest,
    composed: &Formula,
    coverage: WireCoverage,
) -> ModelRequest {
    let used: BTreeSet<&str> = composed.variables().collect();
    ModelRequest {
        options: elementary.options.clone(),
        formula: String::new(),
        quantities: elementary
            .quantities
            .iter()
            .filter(|(symbol, _)| used.contains(symbol.as_str()))
            .map(|(symbol, quantity)| (symbol.clone(), quantity.clone()))
            .collect(),
        relationships: elementary.relationships.clone(),
        coverage,
    }
}

/// The `model.evaluate` request a measurand is, written out (SPEC 4.4): its
/// composed formula over its own quantities, the relationships between
/// them, its coverage, without Monte Carlo. Its fingerprints are the
/// measurand's own.
fn alone(request: &ModelRequest, composed: &Formula) -> Request {
    let mut written = request.clone();
    written.formula = composed.normal_form().to_owned();
    written.options.monte_carlo = None;
    written.relationships.retain(|relationship| {
        relationship
            .between
            .iter()
            .all(|symbol| written.quantities.contains_key(symbol))
    });
    Request::ModelEvaluate(Box::new(written))
}

/// `model.evaluateJoint`.
pub fn evaluate(joint: &JointRequest, work: &mut Work) -> Outcome<Evaluated> {
    // 1. The formulas and their names.
    let mut written: Vec<Formula> = Vec::with_capacity(joint.measurands.len());
    for (index, measurand) in joint.measurands.iter().enumerate() {
        let path = formula_path(index);
        let formula = parse(&measurand.formula, &joint.options.limits, &path, work)?;
        let earlier: BTreeSet<&str> = joint
            .measurands
            .iter()
            .take(index)
            .map(|before| before.name.as_str())
            .collect();
        unknown_identifier(
            &formula,
            &|name| joint.quantities.contains_key(name) || earlier.contains(name),
            &path,
        )?;
        written.push(formula);
    }
    // 2. Every quantity is used.
    let formulas: Vec<&Formula> = written.iter().collect();
    let used = used_names(&formulas, &joint.quantities);
    if let Some(symbol) = joint
        .quantities
        .keys()
        .find(|symbol| !used.contains(symbol.as_str()))
    {
        return Err(ProtocolError::new(
            ErrorCode::UnusedQuantity,
            field_path("input.quantities", symbol),
            Params::new().text("symbol", symbol.as_str()),
        ));
    }
    // 3. The sources and the relationships, once.
    let whole = whole_table(joint);
    let elementary = elementary_request(&whole);
    let resolved = table(&elementary, work)?;
    // 4. The composed formulas.
    let mut replacements: BTreeMap<String, Formula> = if joint.quantities.values().any(is_stated) {
        stated_results(&whole, &elementary, work)?
    } else {
        BTreeMap::new()
    };
    let mut composed: Vec<Formula> = Vec::with_capacity(written.len());
    for (index, (formula, measurand)) in written.iter().zip(&joint.measurands).enumerate() {
        let built = compose(formula, &replacements, &formula_path(index))?;
        replacements.insert(measurand.name.clone(), built.clone());
        composed.push(built);
    }
    // 5. Each measurand.
    let nobody = Request::Info;
    // The measurands' second-order assessments draw on the request's one
    // second-order work limit in turn (SPEC 4.4).
    let mut second_order = SecondOrderState::default();
    let seed = match &joint.options.monte_carlo {
        Some(run) => Some(match run.seed() {
            Some(seed) => seed,
            None => {
                let forms: Vec<&str> = written.iter().map(Formula::normal_form).collect();
                super::monte_carlo::derived_seed(&crate::protocol::sha256_hex(
                    &crate::protocol::joint_input_canonical_json(joint, &forms)?,
                ))?
            }
        }),
        None => None,
    };
    let mut measurands = Vec::with_capacity(composed.len());
    let mut sensitivities: Vec<Vec<Exact>> = Vec::with_capacity(composed.len());
    let mut variances: Vec<Exact> = Vec::with_capacity(composed.len());
    for (index, ((formula, written), measurand)) in composed
        .iter()
        .zip(&written)
        .zip(&joint.measurands)
        .enumerate()
    {
        let coverage = joint.coverage_of(measurand);
        if let (Some(run), Some(seed)) = (&joint.options.monte_carlo, seed) {
            let p = match (&coverage, run.coverage_probability()) {
                (WireCoverage::Probability(p, _), _) | (WireCoverage::Factor(_), Some(p)) => p,
                (WireCoverage::Factor(_), None) => {
                    return Err(internal_error("calc.jointRunProbability"));
                }
            };
            second_order.joint_run = Some((run.clone(), seed, run_probability(p, work)?));
        }
        let request = measurand_request(&elementary, formula, coverage);
        let solved = core(
            &nobody,
            &request,
            formula,
            written,
            &formula_path(index),
            work,
            &mut second_order,
        )?;
        let ResultBody::Model(result) = solved.evaluated.body else {
            return Err(internal_error("calc.jointBody"));
        };
        // The measurand's own fingerprints: model.evaluate's of its formula
        // written out, without the joint run (which is not yet made).
        let lone = alone(&request, formula);
        let input_fingerprint =
            crate::protocol::input_fingerprint(&lone, Some(formula.normal_form()))?;
        let result_fingerprint = crate::protocol::result_fingerprint(
            &input_fingerprint,
            &Evaluated {
                normal_form: Some(formula.normal_form().to_owned()),
                diagnostics: solved.evaluated.diagnostics.clone(),
                body: ResultBody::Model(result.clone()),
            },
        )?;
        // The sensitivities over every elementary quantity, zero where the
        // measurand does not use it.
        let mut row = vec![Exact::zero(); resolved.symbols.len()];
        for (symbol, sensitivity) in solved.symbols.iter().zip(solved.sensitivities) {
            let position = resolved
                .symbols
                .binary_search(symbol)
                .map_err(|_| internal_error("calc.jointSymbol"))?;
            if let Some(slot) = row.get_mut(position) {
                *slot = sensitivity;
            }
        }
        sensitivities.push(row);
        variances.push(solved.combined_variance);
        measurands.push(MeasurandResult {
            name: measurand.name.clone(),
            normal_form: written.normal_form().to_owned(),
            result: *result,
            diagnostics: solved.evaluated.diagnostics,
            input_fingerprint,
            result_fingerprint,
        });
    }
    // The joint run.
    let monte_carlo = match (&joint.options.monte_carlo, seed) {
        (Some(run), Some(seed)) => Some(joint_run(
            run,
            seed,
            std::mem::take(&mut second_order.plans),
            &mut measurands,
            work,
        )?),
        _ => None,
    };
    // 6. The covariances and the correlations.
    let (covariance, correlation) = matrices(&resolved.prepared, &sensitivities, &variances, work)?;
    Ok(Evaluated {
        normal_form: None,
        diagnostics: Vec::new(),
        body: ResultBody::Joint(Box::new(JointResult {
            measurands,
            covariance,
            correlation,
            monte_carlo,
        })),
    })
}

type Matrices = (Vec<Vec<String>>, Vec<Vec<Option<String>>>);

/// The covariance and correlation matrices of the results, as text (module
/// documentation).
fn matrices(
    prepared: &crate::gum::Prepared,
    sensitivities: &[Vec<Exact>],
    variances: &[Exact],
    work: &mut Work,
) -> Outcome<Matrices> {
    let at = |error| real_error(&error, "input");
    let n = sensitivities.len();
    // w_l = U c_l: the variances on the diagonal, each declared covariance
    // on both sides of it.
    let mut weighted: Vec<Vec<Exact>> = Vec::with_capacity(n);
    for row in sensitivities {
        let mut w: Vec<Exact> = Vec::with_capacity(row.len());
        for (quantity, c) in prepared.quantities.iter().zip(row) {
            w.push(quantity.resolved.variance.mul(c, work).map_err(at)?);
        }
        for entry in &prepared.covariances.entries {
            let (Some(ci), Some(cj)) = (row.get(entry.first), row.get(entry.second)) else {
                return Err(internal_error("calc.jointCovariance"));
            };
            let to_first = entry.value.mul(cj, work).map_err(at)?;
            let to_second = entry.value.mul(ci, work).map_err(at)?;
            if let Some(slot) = w.get_mut(entry.first) {
                *slot = slot.add(&to_first, work).map_err(at)?;
            }
            if let Some(slot) = w.get_mut(entry.second) {
                *slot = slot.add(&to_second, work).map_err(at)?;
            }
        }
        weighted.push(w);
    }
    let mut exact: Vec<Vec<Exact>> = Vec::with_capacity(n);
    for (k, row) in sensitivities.iter().enumerate() {
        let mut cells = Vec::with_capacity(n);
        for (l, w) in weighted.iter().enumerate() {
            // Symmetric: the lower triangle is the upper one's.
            if l < k {
                let mirrored = exact
                    .get(l)
                    .and_then(|earlier: &Vec<Exact>| earlier.get(k))
                    .cloned()
                    .ok_or_else(|| internal_error("calc.jointSymmetry"))?;
                cells.push(mirrored);
                continue;
            }
            let mut sum = Exact::zero();
            for (c, weight) in row.iter().zip(w) {
                if c.is_zero() || weight.is_zero() {
                    continue;
                }
                sum = sum
                    .add(&c.mul(weight, work).map_err(at)?, work)
                    .map_err(at)?;
            }
            cells.push(sum);
        }
        exact.push(cells);
    }
    for (k, variance) in variances.iter().enumerate() {
        let diagonal = exact
            .get(k)
            .and_then(|row| row.get(k))
            .ok_or_else(|| internal_error("calc.jointDiagonal"))?;
        if diagonal.compare(variance, work).map_err(at)?.is_ne() {
            return Err(internal_error("calc.jointDiagonal"));
        }
    }
    let mut covariance = Vec::with_capacity(n);
    let mut correlation = Vec::with_capacity(n);
    for (k, row) in exact.iter().enumerate() {
        let mut texts = Vec::with_capacity(n);
        let mut coefficients = Vec::with_capacity(n);
        for (l, cell) in row.iter().enumerate() {
            texts.push(convert::text(cell, work).map_err(at)?);
            let (Some(vk), Some(vl)) = (variances.get(k), variances.get(l)) else {
                return Err(internal_error("calc.jointVariance"));
            };
            if vk.is_zero() || vl.is_zero() {
                coefficients.push(None);
                continue;
            }
            let squared = cell
                .mul(cell, work)
                .map_err(at)?
                .div(&vk.mul(vl, work).map_err(at)?, work)
                .map_err(at)?;
            let magnitude = real::sqrt(&squared, work).map_err(at)?.value;
            let signed = if cell.is_negative() {
                magnitude.neg(work).map_err(at)?
            } else {
                magnitude
            };
            coefficients.push(Some(convert::text(&signed, work).map_err(at)?));
        }
        covariance.push(texts);
        correlation.push(coefficients);
    }
    Ok((covariance, correlation))
}

/// A probability of a run as the mc layer holds it (the reader has refused
/// one of more than 18 decimal places).
fn run_probability(p: &Decimal, work: &mut Work) -> Outcome<crate::mc::Probability> {
    let p = convert::exact(p, work).map_err(|error| real_error(&error, "input"))?;
    let (Some(numerator), Some(denominator)) = (p.numerator().to_u64(), p.denominator().to_u64())
    else {
        return Err(internal_error("calc.jointProbability"));
    };
    crate::mc::Probability::new(numerator, denominator)
        .map_err(|_| internal_error("calc.jointProbability"))
}

/// The work of the covariances per trial: two passes of `m(m + 1)/2`
/// products and the means, `m(m + 1) + m` units for `m` measurands run.
fn shared_work(count: u64) -> u64 {
    count
        .saturating_mul(count.saturating_add(1))
        .saturating_add(count)
}

/// The joint run (SPEC 4.4): every measurand whose run is planned, on the
/// same trials; each measurand's report as its own fixed run gives it, into
/// its result and diagnostics; the sample covariance of the outputs, with
/// the standard error of each entry, beside the exact one.
fn joint_run(
    run: &MonteCarlo,
    seed: u64,
    plans: Vec<Option<super::monte_carlo::Plan>>,
    measurands: &mut [MeasurandResult],
    work: &mut Work,
) -> Outcome<JointMonteCarloResult> {
    let MonteCarlo::Fixed { trials, .. } = run else {
        return Err(internal_error("calc.jointRunKind"));
    };
    let trials = *trials;
    let limit = run
        .max_work()
        .unwrap_or(crate::mc::cost::WORK_LIMIT)
        .min(crate::mc::cost::WORK_LIMIT);
    if plans.len() != measurands.len() {
        return Err(internal_error("calc.jointPlans"));
    }
    let planned: Vec<(usize, &super::monte_carlo::Plan)> = plans
        .iter()
        .enumerate()
        .filter_map(|(index, plan)| plan.as_ref().map(|plan| (index, plan)))
        .collect();
    let count = u64::try_from(planned.len()).unwrap_or(u64::MAX);
    let shared = shared_work(count);
    // The price: (T − 1) trials' static work and one at its worst, every
    // model and the covariances (PROTOCOL 4.4).
    let static_work = planned
        .iter()
        .map(|(_, plan)| plan.model.trial_cost())
        .fold(shared, u64::saturating_add);
    let bound = planned
        .iter()
        .map(|(_, plan)| plan.model.trial_bound())
        .fold(shared, u64::saturating_add);
    let price = trials
        .saturating_sub(1)
        .saturating_mul(static_work)
        .saturating_add(bound);
    if price > limit {
        let most = limit
            .checked_sub(bound)
            .and_then(|room| room.checked_div(static_work))
            .map_or(0, |whole| whole.saturating_add(1));
        return Err(ProtocolError::new(
            ErrorCode::WorkExceeded,
            "options.monteCarlo",
            Params::new().big_int("maximumTrials", most),
        ));
    }
    let models: Vec<&crate::mc::McModel> = planned.iter().map(|(_, plan)| &plan.model).collect();
    let options: Vec<crate::mc::McOptions> = planned.iter().map(|(_, plan)| plan.options).collect();
    let outcome =
        crate::mc::run_fixed_joint(&models, &options, trials, limit, shared).map_err(|error| {
            match error {
                crate::mc::McError::WorkExceeded { evaluated } => ProtocolError::new(
                    ErrorCode::WorkExceeded,
                    "options.monteCarlo",
                    Params::new().big_int("trials", evaluated),
                ),
                crate::mc::McError::OutOfMemory { .. } => {
                    ProtocolError::new(ErrorCode::WorkExceeded, "options.monteCarlo", Params::new())
                }
                _ => internal_error("calc.jointRun"),
            }
        })?;
    for ((index, plan), report) in planned.iter().zip(outcome.reports) {
        let measurand = measurands
            .get_mut(*index)
            .ok_or_else(|| internal_error("calc.jointRunIndex"))?;
        measurand.result.monte_carlo =
            super::monte_carlo::report(plan, report, work, &mut measurand.diagnostics)?;
    }
    // The sample covariance over the trials where every planned measurand
    // is defined: means, then co-moments, each a compensated sum; the
    // standard error of an entry √((m₂₂ − c²)/M), m₂₂ the mean of the
    // products of the squared deviations (the asymptotic variance of a
    // sample covariance whatever the distribution). JCGM 102 gives no
    // tolerance for a covariance: the figures are reported, not judged.
    let valid: Vec<usize> = (0..usize::try_from(trials).unwrap_or(0))
        .filter(|&trial| {
            outcome
                .values
                .iter()
                .all(|row| row.get(trial).is_some_and(|value| !value.is_nan()))
        })
        .collect();
    let n = measurands.len();
    let mut covariance = vec![vec![None; n]; n];
    let mut errors = vec![vec![None; n]; n];
    let valid_count = binary64_of(valid.len());
    if valid.len() >= 2 {
        let means: Vec<f64> = outcome
            .values
            .iter()
            .map(|row| {
                let mut sum = Neumaier::default();
                for &trial in &valid {
                    sum.add(row.get(trial).copied().unwrap_or(0.0));
                }
                sum.total() / valid_count
            })
            .collect();
        for (a, (index_a, _)) in planned.iter().enumerate() {
            for (b, (index_b, _)) in planned.iter().enumerate() {
                if b < a {
                    continue;
                }
                let (Some(row_a), Some(row_b), Some(mean_a), Some(mean_b)) = (
                    outcome.values.get(a),
                    outcome.values.get(b),
                    means.get(a),
                    means.get(b),
                ) else {
                    return Err(internal_error("calc.jointCovarianceIndex"));
                };
                let mut product = Neumaier::default();
                let mut square = Neumaier::default();
                for &trial in &valid {
                    let da = row_a.get(trial).copied().unwrap_or(0.0) - mean_a;
                    let db = row_b.get(trial).copied().unwrap_or(0.0) - mean_b;
                    product.add(da * db);
                    square.add(da * da * db * db);
                }
                let value = product.total() / (valid_count - 1.0);
                let fourth = square.total() / valid_count;
                let spread = fourth - value * value;
                let error = if spread > 0.0 {
                    (spread / valid_count).sqrt()
                } else {
                    0.0
                };
                let value = convert::six_digits(value, "calc.jointCovariance")?;
                let error = convert::six_digits(error, "calc.jointCovarianceError")?;
                for (row, column) in [(*index_a, *index_b), (*index_b, *index_a)] {
                    if let Some(cell) = covariance
                        .get_mut(row)
                        .and_then(|line| line.get_mut(column))
                    {
                        *cell = Some(value.clone());
                    }
                    if let Some(cell) = errors.get_mut(row).and_then(|line| line.get_mut(column)) {
                        *cell = Some(error.clone());
                    }
                }
            }
        }
    }
    Ok(JointMonteCarloResult {
        trials,
        valid_trials: u64::try_from(valid.len()).unwrap_or(u64::MAX),
        seed: seed.to_string(),
        work: outcome.work,
        work_limit: limit,
        covariance,
        covariance_standard_error: errors,
    })
}

fn binary64_of(count: usize) -> f64 {
    crate::binary64::usize_to_f64(count)
}

/// Neumaier's compensated sum (binary64 additions only).
#[derive(Default)]
struct Neumaier {
    sum: f64,
    compensation: f64,
}

impl Neumaier {
    fn add(&mut self, value: f64) {
        let total = self.sum + value;
        if self.sum.abs() >= value.abs() {
            self.compensation += (self.sum - total) + value;
        } else {
            self.compensation += (value - total) + self.sum;
        }
        self.sum = total;
    }

    fn total(&self) -> f64 {
        self.sum + self.compensation
    }
}
