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
    Coverage as WireCoverage, ErrorCode, Evaluated, JointRequest, JointResult, MeasurandResult,
    ModelOptions, ModelRequest, Outcome, Params, ProtocolError, Request, ResultBody, field_path,
    index_path, internal_error,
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
/// elementary ones its composed formula uses) and the whole list of
/// relationships, of which `model::table` keeps those between them.
fn measurand_request(elementary: &ModelRequest, composed: &Formula) -> ModelRequest {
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
        coverage: elementary.coverage.clone(),
    }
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
    let mut measurands = Vec::with_capacity(composed.len());
    let mut sensitivities: Vec<Vec<Exact>> = Vec::with_capacity(composed.len());
    let mut variances: Vec<Exact> = Vec::with_capacity(composed.len());
    for (index, ((formula, written), measurand)) in composed
        .iter()
        .zip(&written)
        .zip(&joint.measurands)
        .enumerate()
    {
        let request = measurand_request(&elementary, formula);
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
        });
    }
    // 6. The covariances and the correlations.
    let (covariance, correlation) = matrices(&resolved.prepared, &sensitivities, &variances, work)?;
    Ok(Evaluated {
        normal_form: None,
        diagnostics: Vec::new(),
        body: ResultBody::Joint(Box::new(JointResult {
            measurands,
            covariance,
            correlation,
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
