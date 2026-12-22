//! `model.evaluate`: the formula, the uncertainty layer, the coverage factor,
//! then the two binary64 assessments.
//!
//! # The order of the checks
//!
//! 1. The formula is read (`input.formula`).
//! 2. Its names: a name that is not a quantity is `ERR_UNKNOWN_IDENTIFIER`,
//!    the first in UTF-16 order; then a quantity the formula does not use and
//!    that has no explicit sensitivity is `ERR_UNUSED_QUANTITY` (SPEC 4.1),
//!    the first in budget order.
//! 3. The sources, quantity by quantity in budget order, then the
//!    relationships (`gum::prepare`).
//! 4. The value and the sensitivities at the estimates (`Formula::
//!    differentiate`): the quantities without an explicit sensitivity are
//!    wanted; one of them inside a non-smooth function is
//!    `ERR_NON_DIFFERENTIABLE_MODEL`, an error of the value comes before an
//!    error of a derivative (SPEC 4.2).
//! 5. u_c², ν_eff, k and U (`Prepared::finish`), k from the statistics layer.
//! 6. The second-order assessment (SPEC 6), when asked; correlated inputs
//!    are taken as jointly normal.
//! 7. Monte Carlo (SPEC 7), when asked.

use std::collections::{BTreeMap, BTreeSet};

use crate::formula::{Built, ComposeError, Formula, Function};
use crate::gum::{self, Coverage, GumResult, Prepared, ReadingVariance, RelationshipKind, Source};
use crate::protocol::limits::MAX_COMPOSED_NODES;
use crate::protocol::{
    BudgetEntry, Deviation, Diagnostic, DiagnosticCode, ErrorCode, Evaluated, ModelRequest,
    ModelResult, Outcome, Params, ProtocolError, Request, ResultBody, Uncertainty, field_path,
    index_path, internal_error,
};
use crate::real::{Exact, Work};
use crate::second_order::SecondOrder;

use super::convert;
use super::errors::{Base, below_one, eval_error, gum_diagnostic, gum_error, real_error};
use super::formula_ops::{parse, unknown_identifier};
use super::quantiles::Statistics;
use super::stats_ops::{observations, type_b_source};
use super::{monte_carlo, second};

/// Everything the assessments need of a model that has a GUM result.
pub struct Solved<'a> {
    pub request: &'a ModelRequest,
    pub formula: &'a Formula,
    /// The symbols, in budget order (UTF-16 order).
    pub symbols: Vec<String>,
    pub prepared: Prepared,
    /// The explicit sensitivity of each quantity, if it has one.
    pub explicit: Vec<Option<Exact>>,
    pub value: Exact,
    pub gum: GumResult,
}

impl Solved<'_> {
    /// The path of a quantity.
    #[must_use]
    pub fn quantity_path(&self, index: usize) -> String {
        field_path(
            "input.quantities",
            self.symbols.get(index).map_or("", String::as_str),
        )
    }
}

fn quantity_path(symbol: &str) -> String {
    field_path("input.quantities", symbol)
}

/// A quantity of the request as the uncertainty layer's.
fn quantity(
    symbol: &str,
    given: &crate::protocol::Quantity,
    work: &mut Work,
) -> Outcome<(gum::Quantity, Option<Exact>)> {
    let base = quantity_path(symbol);
    let at = |name: &str| field_path(&base, name);
    let exact = |value: &crate::protocol::Decimal, path: &str, work: &mut Work| {
        convert::exact(value, work).map_err(|error| real_error(&error, path))
    };
    let estimate = match &given.estimate {
        Some(value) => Some(exact(value, &at("estimate"), work)?),
        None => None,
    };
    let source_base = at("uncertainty");
    let source = match &given.uncertainty {
        Uncertainty::TypeA {
            observations: values,
            averaged_readings,
        } => {
            let series = observations(values, &field_path(&source_base, "observations"), work)?;
            match averaged_readings {
                None => Source::TypeA {
                    observations: series,
                },
                Some(readings) => Source::TypeAAveraged {
                    reading: ReadingVariance::Observations(series),
                    averaged_readings: *readings,
                },
            }
        }
        Uncertainty::TypeASummary {
            deviation,
            averaged_readings,
        } => {
            let variance = match deviation {
                Deviation::Root(s) => {
                    let s = exact(s, &field_path(&source_base, "standardDeviation"), work)?;
                    s.mul(&s, work).map_err(|error| {
                        real_error(&error, &field_path(&source_base, "standardDeviation"))
                    })?
                }
                Deviation::Square(v) => exact(v, &field_path(&source_base, "variance"), work)?,
            };
            Source::TypeAAveraged {
                reading: ReadingVariance::Stated(variance),
                averaged_readings: *averaged_readings,
            }
        }
        other => Source::TypeB(Box::new(type_b_source(other, &source_base, work)?)),
    };
    let degrees_of_freedom = match &given.degrees_of_freedom {
        Some(value) => Some(
            convert::dof(value, work)
                .map_err(|error| real_error(&error, &at("degreesOfFreedom")))?,
        ),
        None => None,
    };
    let sensitivity = match &given.sensitivity {
        Some(value) => Some(exact(value, &at("sensitivity"), work)?),
        None => None,
    };
    Ok((
        gum::Quantity {
            estimate,
            source,
            degrees_of_freedom,
        },
        sensitivity,
    ))
}

/// The text of an exact value of the result, or its error at `input`.
fn text(value: &Exact, work: &mut Work) -> Outcome<String> {
    convert::text(value, work).map_err(|error| real_error(&error, "input"))
}

/// `model.evaluate`.
pub fn evaluate(whole: &Request, request: &ModelRequest, work: &mut Work) -> Outcome<Evaluated> {
    evaluate_keeping(whole, request, work, &mut SecondOrderState::default())
}

/// What the second-order assessments of one request share: the work left of
/// the request's one second-order limit (SPEC 6 and 4.4: the measurands of a
/// joint evaluation draw on it in turn), and the numbers of the last
/// assessment with their bounds (the tests' entry to the bounds).
pub struct SecondOrderState {
    pub work_left: u64,
    pub kept: Option<SecondOrder>,
    /// A joint run (SPEC 4.4): the run, its seed and the probability of the
    /// measurand being evaluated; each measurand's plan is pushed onto
    /// `plans`, `None` when its run is not reported.
    pub joint_run: Option<(crate::protocol::MonteCarlo, u64, crate::mc::Probability)>,
    pub plans: Vec<Option<monte_carlo::Plan>>,
}

impl Default for SecondOrderState {
    fn default() -> Self {
        SecondOrderState {
            work_left: crate::second_order::DEFAULT_WORK_LIMIT,
            kept: None,
            joint_run: None,
            plans: Vec::new(),
        }
    }
}

/// `model.evaluate`, and the second-order layer's numbers with their bounds
/// whether or not they were reported (the tests' entry to the bounds).
#[cfg(test)]
pub fn evaluate_with_second_order(
    whole: &Request,
    request: &ModelRequest,
    work: &mut Work,
) -> (Outcome<Evaluated>, Option<SecondOrder>) {
    let mut state = SecondOrderState::default();
    let outcome = evaluate_keeping(whole, request, work, &mut state);
    (outcome, state.kept)
}

fn evaluate_keeping(
    whole: &Request,
    request: &ModelRequest,
    work: &mut Work,
    state: &mut SecondOrderState,
) -> Outcome<Evaluated> {
    let formula_path = "input.formula";
    let formula = parse(
        &request.formula,
        &request.options.limits,
        formula_path,
        work,
    )?;
    unknown_identifier(
        &formula,
        &|name| request.quantities.contains_key(name),
        formula_path,
    )?;
    let used = used_names(&[&formula], &request.quantities);
    if let Some((symbol, _)) = request
        .quantities
        .iter()
        .find(|(symbol, given)| given.sensitivity.is_none() && !used.contains(symbol.as_str()))
    {
        return Err(ProtocolError::new(
            ErrorCode::UnusedQuantity,
            quantity_path(symbol),
            Params::new().text("symbol", symbol.as_str()),
        ));
    }
    if !has_influences(&request.quantities) {
        return core(
            whole,
            request,
            &formula,
            &formula,
            formula_path,
            work,
            state,
        )
        .map(|solved| solved.evaluated);
    }
    let elementary = elementary_request(request);
    let linear = stated_results(request, &elementary, work)?;
    let composed = compose(&formula, &linear, formula_path)?;
    core(
        whole,
        &elementary,
        &composed,
        &formula,
        formula_path,
        work,
        state,
    )
    .map(|solved| solved.evaluated)
}

/// Whether a quantity is stated by its influences (SPEC 4.1).
pub fn is_stated(quantity: &crate::protocol::Quantity) -> bool {
    matches!(quantity.uncertainty, Uncertainty::Influences { .. })
}

fn has_influences(quantities: &BTreeMap<String, crate::protocol::Quantity>) -> bool {
    quantities.values().any(is_stated)
}

/// The names `formulas` use, and the influences of each quantity stated by
/// its influences that they use: what makes a quantity used (SPEC 4.1).
pub fn used_names<'a>(
    formulas: &[&'a Formula],
    quantities: &'a BTreeMap<String, crate::protocol::Quantity>,
) -> BTreeSet<&'a str> {
    let mut used: BTreeSet<&str> = BTreeSet::new();
    for formula in formulas {
        used.extend(formula.variables());
    }
    let stated: Vec<&str> = used
        .iter()
        .copied()
        .filter(|name| quantities.get(*name).is_some_and(is_stated))
        .collect();
    for name in stated {
        if let Some(Uncertainty::Influences { sensitivities }) =
            quantities.get(name).map(|quantity| &quantity.uncertainty)
        {
            used.extend(sensitivities.keys().map(String::as_str));
        }
    }
    used
}

/// The request without its quantities stated by their influences: the
/// elementary quantities the composed formula is over. Their relationships
/// are all of the request's (a relationship never names a stated quantity:
/// `ERR_DERIVED_QUANTITY`).
pub fn elementary_request(request: &ModelRequest) -> ModelRequest {
    ModelRequest {
        options: request.options.clone(),
        formula: request.formula.clone(),
        quantities: request
            .quantities
            .iter()
            .filter(|(_, quantity)| !is_stated(quantity))
            .map(|(symbol, quantity)| (symbol.clone(), quantity.clone()))
            .collect(),
        relationships: request.relationships.clone(),
        coverage: request.coverage.clone(),
    }
}

/// A built literal of an exact value: its text, the binary64 number nearest
/// to it and the distance between them, rounded up.
fn built(value: Exact, path: &str, work: &mut Work) -> Outcome<Built> {
    let at = |error| real_error(&error, path);
    let text = convert::text(&value, work).map_err(at)?;
    let nearest = convert::nearest_f64(&value);
    let bound = if nearest.is_finite() {
        second::distance_bound(&value, nearest, work).map_err(at)?
    } else {
        f64::INFINITY
    };
    Ok(Built {
        value,
        text,
        nearest,
        bound,
    })
}

/// The formula of each quantity stated by its influences, `y + Σ c_i·(X_i −
/// x_i)` (SPEC 4.1), with `x_i` the estimates of `elementary` (a Type A
/// series' mean where it gives none, so its sources are resolved here, and
/// refused here as they would be later).
pub fn stated_results(
    request: &ModelRequest,
    elementary: &ModelRequest,
    work: &mut Work,
) -> Outcome<BTreeMap<String, Formula>> {
    let mut estimates: BTreeMap<&str, Exact> = BTreeMap::new();
    for (symbol, given) in &elementary.quantities {
        let path = quantity_path(symbol);
        let estimate = match &given.estimate {
            Some(value) => convert::exact(value, work)
                .map_err(|error| real_error(&error, &field_path(&path, "estimate")))?,
            None => {
                let (converted, _) = quantity(symbol, given, work)?;
                let one = [symbol.clone()];
                let base = Base::Model {
                    symbols: &one,
                    fixed_factor: false,
                    relationships: &[],
                };
                let prepared = gum::prepare(&[converted], &[], work).map_err(|error| {
                    if let gum::GumError::Real { error: inner, .. } = &error {
                        return real_error(
                            inner,
                            &field_path(&field_path(&path, "uncertainty"), "observations"),
                        );
                    }
                    gum_error(&error, base)
                })?;
                prepared
                    .estimates()
                    .into_iter()
                    .next()
                    .ok_or_else(|| internal_error("calc.statedEstimate"))?
            }
        };
        estimates.insert(symbol.as_str(), estimate);
    }
    let mut out = BTreeMap::new();
    for (symbol, given) in &request.quantities {
        let Uncertainty::Influences { sensitivities } = &given.uncertainty else {
            continue;
        };
        let path = quantity_path(symbol);
        let source = field_path(&field_path(&path, "uncertainty"), "sensitivities");
        let y = match &given.estimate {
            Some(value) => convert::exact(value, work)
                .map_err(|error| real_error(&error, &field_path(&path, "estimate")))?,
            None => return Err(internal_error("calc.statedWithoutEstimate")),
        };
        let constant = built(y, &field_path(&path, "estimate"), work)?;
        let mut terms = Vec::with_capacity(sensitivities.len());
        for (name, coefficient) in sensitivities {
            let at = field_path(&source, name);
            let c = convert::exact(coefficient, work).map_err(|error| real_error(&error, &at))?;
            let x = estimates
                .get(name.as_str())
                .cloned()
                .ok_or_else(|| internal_error("calc.statedInfluence"))?;
            terms.push((name.as_str(), built(c, &at, work)?, built(x, &at, work)?));
        }
        let formula =
            Formula::linear(&constant, &terms).map_err(|_| internal_error("calc.statedFormula"))?;
        out.insert(symbol.clone(), formula);
    }
    Ok(out)
}

/// `formula` with every name in `replacements` written in (SPEC 4.4): at
/// most `MAX_COMPOSED_NODES` nodes, else `ERR_FORMULA_LIMIT` (`maxAstNodes`)
/// at `path`.
pub fn compose(
    formula: &Formula,
    replacements: &BTreeMap<String, Formula>,
    path: &str,
) -> Outcome<Formula> {
    let map: BTreeMap<&str, &Formula> = replacements
        .iter()
        .filter(|(name, _)| formula.variables().any(|used| used == name.as_str()))
        .map(|(name, tree)| (name.as_str(), tree))
        .collect();
    if map.is_empty() {
        return Ok(formula.clone());
    }
    formula
        .substitute(&map, MAX_COMPOSED_NODES)
        .map_err(|error| match error {
            ComposeError::TooManyNodes { maximum } => ProtocolError::new(
                ErrorCode::FormulaLimit,
                path,
                Params::new()
                    .text("limit", "maxAstNodes")
                    .int("maximum", maximum),
            ),
            ComposeError::Internal { site } => internal_error(site),
        })
}

/// The quantities and relationships of a request, resolved by the
/// uncertainty layer.
pub struct Table {
    /// The symbols, in budget order (UTF-16 order).
    pub symbols: Vec<String>,
    /// The explicit sensitivity of each quantity, if it has one.
    pub explicit: Vec<Option<Exact>>,
    pub prepared: Prepared,
    /// The index in the request of each relationship given to the
    /// uncertainty layer: those between the request's quantities.
    pub relationship_indices: Vec<usize>,
}

/// Resolves the sources (quantity by quantity in budget order) and the
/// relationships between the request's quantities (others are left out: a
/// joint evaluation gives a measurand the whole list and its own
/// quantities), each error at its path in the request.
pub fn table(request: &ModelRequest, work: &mut Work) -> Outcome<Table> {
    let symbols: Vec<String> = request.quantities.keys().cloned().collect();
    let mut quantities = Vec::with_capacity(symbols.len());
    let mut explicit = Vec::with_capacity(symbols.len());
    for (symbol, given) in &request.quantities {
        let (converted, sensitivity) = quantity(symbol, given, work)?;
        quantities.push(converted);
        explicit.push(sensitivity);
    }
    let position = |symbol: &str| symbols.binary_search(&symbol.to_owned()).ok();
    let mut relationships = Vec::with_capacity(request.relationships.len());
    let mut relationship_indices = Vec::with_capacity(request.relationships.len());
    for (index, relationship) in request.relationships.iter().enumerate() {
        let [first, second] = &relationship.between;
        let (Some(first), Some(second)) = (position(first), position(second)) else {
            continue;
        };
        let value = convert::exact(&relationship.value, work).map_err(|error| {
            real_error(
                &error,
                &field_path(&index_path("input.relationships", index), "value"),
            )
        })?;
        relationships.push(gum::Relationship {
            kind: match relationship.kind {
                crate::protocol::RelationshipKind::Correlation => RelationshipKind::Correlation,
                crate::protocol::RelationshipKind::Covariance => RelationshipKind::Covariance,
            },
            first,
            second,
            value,
        });
        relationship_indices.push(index);
    }
    let fixed_factor = matches!(request.coverage, crate::protocol::Coverage::Factor(_));
    let base = Base::Model {
        symbols: &symbols,
        fixed_factor,
        relationships: &relationship_indices,
    };
    // A number error of a quantity's source is at the quantity, except for a
    // Type A source, whose only calculation is the summary of its series: at
    // the series, `…uncertainty.observations` (PROTOCOL 6).
    let prepared = gum::prepare(&quantities, &relationships, work).map_err(|error| {
        if let gum::GumError::Real {
            site: gum::Site::Quantity(index),
            error: inner,
        } = &error
            && let Some(symbol) = symbols.get(*index)
            && request
                .quantities
                .get(symbol)
                .is_some_and(|given| matches!(given.uncertainty, Uncertainty::TypeA { .. }))
        {
            return real_error(
                inner,
                &field_path(
                    &field_path(&quantity_path(symbol), "uncertainty"),
                    "observations",
                ),
            );
        }
        gum_error(&error, base)
    })?;
    Ok(Table {
        symbols,
        explicit,
        prepared,
        relationship_indices,
    })
}

/// A model evaluated: the response's part, and the exact numbers a joint
/// evaluation needs.
pub struct Core {
    pub evaluated: Evaluated,
    /// The symbols of the budget, in its order.
    pub symbols: Vec<String>,
    /// The sensitivity of each, exact.
    pub sensitivities: Vec<Exact>,
    /// u_c², exact.
    pub combined_variance: Exact,
}

/// `model.evaluate` of `composed`, a formula over the quantities of
/// `request` alone (every one of which it uses, or has an explicit
/// sensitivity), written by the request as `written` (whose normal form the
/// input fingerprint holds) at `formula_path`.
#[allow(
    clippy::too_many_lines,
    reason = "one model through the layers, in the order of the module documentation"
)]
pub fn core(
    whole: &Request,
    request: &ModelRequest,
    composed: &Formula,
    written: &Formula,
    formula_path: &str,
    work: &mut Work,
    state: &mut SecondOrderState,
) -> Outcome<Core> {
    let formula = composed;
    let used: BTreeSet<&str> = formula.variables().collect();
    let Table {
        symbols,
        explicit,
        prepared,
        relationship_indices,
    } = table(request, work)?;
    let fixed_factor = matches!(request.coverage, crate::protocol::Coverage::Factor(_));
    let base = Base::Model {
        symbols: &symbols,
        fixed_factor,
        relationships: &relationship_indices,
    };
    let estimates = prepared.estimates();
    let values: BTreeMap<&str, Exact> = symbols
        .iter()
        .map(String::as_str)
        .zip(estimates.iter().cloned())
        .collect();
    let wanted: Vec<&str> = symbols
        .iter()
        .zip(&explicit)
        .filter(|(symbol, sensitivity)| sensitivity.is_none() && used.contains(symbol.as_str()))
        .map(|(symbol, _)| symbol.as_str())
        .collect();
    let statistics = Statistics;
    let differentiated = formula
        .differentiate(&values, &wanted, &statistics, work)
        .map_err(|error| eval_error(&error, formula_path, &quantity_path))?;
    let mut sensitivities = Vec::with_capacity(symbols.len());
    for (symbol, given) in symbols.iter().zip(&explicit) {
        sensitivities.push(match given {
            Some(value) => value.clone(),
            None => differentiated
                .sensitivity(symbol)
                .cloned()
                .ok_or_else(|| internal_error("calc.sensitivity"))?,
        });
    }
    let coverage = match &request.coverage {
        crate::protocol::Coverage::Probability(p, rule) => Coverage::Probability(
            convert::exact(p, work)
                .map_err(|error| real_error(&error, "input.coverageProbability"))?,
            match rule {
                crate::protocol::DofRule::Truncated => gum::DofRule::Truncated,
                crate::protocol::DofRule::Fractional => gum::DofRule::Fractional,
            },
        ),
        crate::protocol::Coverage::Factor(k) => Coverage::Factor(
            convert::exact(k, work).map_err(|error| real_error(&error, "input.coverageFactor"))?,
        ),
    };
    let coverage_statistics = Statistics;
    let result = match prepared.finish(&sensitivities, &coverage, &coverage_statistics, work) {
        Ok(result) => result,
        Err(gum::GumError::DegreesOfFreedomBelowOne { degrees_of_freedom }) => {
            return Err(below_one(&degrees_of_freedom, work));
        }
        Err(error) => return Err(gum_error(&error, base)),
    };
    let solved = Solved {
        request,
        formula,
        symbols,
        prepared,
        explicit,
        value: differentiated.value,
        gum: result,
    };
    let mut diagnostics = Vec::new();
    for diagnostic in &solved.gum.diagnostics {
        diagnostics.push(
            gum_diagnostic(diagnostic, &solved.symbols, work)
                .map_err(|error| real_error(&error, "input"))?,
        );
    }
    for (symbol, given) in solved.symbols.iter().zip(&solved.explicit) {
        if given.is_some() {
            diagnostics.push(Diagnostic::new(
                DiagnosticCode::ExplicitSensitivity,
                Params::new().text("quantity", symbol.as_str()),
            ));
        }
    }
    let non_smooth = formula.non_smooth();
    if !non_smooth.symbols.is_empty() {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::NonSmoothModel,
            Params::new().list(
                "functions",
                non_smooth
                    .functions
                    .iter()
                    .map(|function: &Function| function.name()),
            ),
        ));
    }
    let budget = budget(&solved, work)?;
    let estimating = matches!(whole, Request::ModelEstimate(_));
    let second_order = if !request.options.second_order || estimating {
        None
    } else {
        Some(second::assess(
            &solved,
            work,
            &mut state.work_left,
            &mut diagnostics,
        )?)
    };
    let (second_order_result, second_order_numbers) = match second_order {
        Some(assessed) => {
            state.kept = assessed.computed;
            (assessed.result, assessed.numbers)
        }
        None => (None, None),
    };
    if estimating {
        let Some(run) = &request.options.monte_carlo else {
            return Err(internal_error("calc.estimateRun"));
        };
        let price = monte_carlo::estimate(&solved, run, work)?;
        return Ok(Core {
            evaluated: Evaluated {
                normal_form: Some(written.normal_form().to_owned()),
                diagnostics: Vec::new(),
                body: ResultBody::Estimate(price),
            },
            symbols: solved.symbols.clone(),
            sensitivities: Vec::new(),
            combined_variance: solved.gum.combined.combined_variance.clone(),
        });
    }
    if let Some((run, seed, probability)) = &state.joint_run {
        let plan = monte_carlo::plan(
            &solved,
            *seed,
            run,
            Some(*probability),
            second_order_numbers.as_ref(),
            work,
            &mut diagnostics,
        )?;
        state.plans.push(plan);
    }
    let monte_carlo = match &request.options.monte_carlo {
        Some(run) => monte_carlo::run(
            &solved,
            whole,
            run,
            second_order_numbers.as_ref(),
            work,
            &mut diagnostics,
        )?,
        None => None,
    };
    let combined = &solved.gum.combined;
    let expanded = &solved.gum.expanded;
    let coverage_probability = match &expanded.coverage_probability {
        Some(p) => Some(text(p, work)?),
        None => None,
    };
    let effective = convert::dof_text(&combined.effective_degrees_of_freedom, work)
        .map_err(|error| real_error(&error, "input"))?;
    let coverage_degrees_of_freedom = match &expanded.coverage_degrees_of_freedom {
        Some(nu) => Some(convert::dof_text(nu, work).map_err(|error| real_error(&error, "input"))?),
        None => None,
    };
    let body = ModelResult {
        value: convert::text(&solved.value, work)
            .map_err(|error| real_error(&error, formula_path))?,
        combined_variance: text(&combined.combined_variance, work)?,
        combined_standard_uncertainty: text(&combined.combined_standard_uncertainty, work)?,
        effective_degrees_of_freedom: effective,
        coverage_factor: text(&expanded.coverage_factor, work)?,
        coverage_probability,
        coverage_degrees_of_freedom,
        expanded_uncertainty: text(&expanded.expanded_uncertainty, work)?,
        budget,
        second_order: second_order_result,
        monte_carlo,
    };
    let symbols = solved.symbols.clone();
    let sensitivities = solved
        .gum
        .budget
        .iter()
        .map(|line| line.sensitivity.clone())
        .collect();
    let combined_variance = solved.gum.combined.combined_variance.clone();
    Ok(Core {
        evaluated: Evaluated {
            normal_form: Some(written.normal_form().to_owned()),
            diagnostics,
            body: ResultBody::Model(Box::new(body)),
        },
        symbols,
        sensitivities,
        combined_variance,
    })
}

/// The budget, in the order of the symbols.
fn budget(solved: &Solved<'_>, work: &mut Work) -> Outcome<Vec<BudgetEntry>> {
    let mut entries = Vec::with_capacity(solved.symbols.len());
    for ((symbol, line), given) in solved
        .symbols
        .iter()
        .zip(&solved.gum.budget)
        .zip(solved.request.quantities.values())
    {
        let share = match &line.share {
            Some(value) => Some(text(value, work)?),
            None => None,
        };
        entries.push(BudgetEntry {
            symbol: symbol.clone(),
            kind: given.uncertainty.kind(),
            estimate: text(&line.estimate, work)?,
            variance: text(&line.variance, work)?,
            standard_uncertainty: text(&line.standard_uncertainty, work)?,
            degrees_of_freedom: convert::dof_text(&line.degrees_of_freedom, work)
                .map_err(|error| real_error(&error, "input"))?,
            sensitivity: text(&line.sensitivity, work)?,
            contribution: text(&line.contribution, work)?,
            share,
            meta: given.meta.clone(),
        });
    }
    if entries.len() != solved.symbols.len() {
        return Err(internal_error("calc.budgetLength"));
    }
    Ok(entries)
}
