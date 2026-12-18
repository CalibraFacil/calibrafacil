//! `assessSecondOrderTerms`: whether first-order propagation is enough for
//! this model at these estimates.
//!
//! The model is evaluated in doubles (the number backend, whatever the mode)
//! at each estimate ± its standard uncertainty, and at the four corners of
//! each pair of quantities when there are at most
//! [`SECOND_ORDER_MAX_PAIRED_QUANTITIES`]; second differences above the
//! rounding resolution estimate the next term of the GUM's expansion
//! (JCGM 100:2008, 5.1.2, note). It changes no result: it only reports.

use std::collections::BTreeMap;

use super::smoothness::non_smooth_functions_in_ast;
use super::{ResolvedQuantity, diagnostic, number_backend, numeric_input_to_number};
use crate::details;
use crate::engine::options::NormalizedCalculationEngineOptions;
use crate::evaluator::evaluate::evaluate_ast;
use crate::formula::compiled::CompiledFormula;
use crate::formula::diagnostics::{CalculationDiagnostic, DiagnosticSeverity};
use crate::js;
use crate::numeric::backend::NumberBackend;
use crate::numeric::types::NumericBackend;
use crate::value::JsValue;

/// The most quantities for which every pair is probed (four evaluations a
/// pair); beyond it only each quantity on its own.
const SECOND_ORDER_MAX_PAIRED_QUANTITIES: usize = 24;

/// `1/0.95² − 1`: the second-order variance, as a fraction of the first-order
/// one, from which leaving it out understates u_c by more than 5 %.
const SECOND_ORDER_SIGNIFICANT_FROM: f64 = 1.0 / (0.95 * 0.95) - 1.0;

/// The model's scope, moved and restored by each probe (the reference's
/// `evaluateShifted`).
struct Probe<'a> {
    formula: &'a CompiledFormula,
    backend: NumberBackend,
    scope: BTreeMap<String, f64>,
}

impl Probe<'_> {
    /// `scope[symbol] ?? 0`.
    fn get(&self, symbol: &str) -> f64 {
        self.scope.get(symbol).copied().unwrap_or(0.0)
    }

    fn set(&mut self, symbol: &str, value: f64) {
        match self.scope.get_mut(symbol) {
            Some(slot) => *slot = value,
            None => {
                self.scope.insert(symbol.to_owned(), value);
            }
        }
    }

    /// `evaluateShifted(shifts)`: the model with each symbol moved by its
    /// shift, `None` when the evaluation fails in any way; the scope is
    /// restored either way.
    fn evaluate_shifted(&mut self, shifts: &[(&str, f64)]) -> Option<f64> {
        let saved: Vec<f64> = shifts.iter().map(|(symbol, _)| self.get(symbol)).collect();
        for (symbol, shift) in shifts {
            let moved = self.get(symbol) + shift;
            self.set(symbol, moved);
        }
        let result = evaluate_ast(self.formula.ast(), &self.scope, &self.backend)
            .and_then(|value| self.backend.to_number(&value))
            .ok();
        for ((symbol, _), value) in shifts.iter().zip(saved) {
            self.set(symbol, value);
        }
        result
    }
}

/// `assessSecondOrderTerms(formula, quantities, combinedVariance, options,
/// diagnostics)`.
pub(super) fn assess_second_order_terms(
    formula: &CompiledFormula,
    quantities: &[ResolvedQuantity],
    combined_variance: f64,
    options: &NormalizedCalculationEngineOptions,
    diagnostics: &mut Vec<CalculationDiagnostic>,
) {
    if !non_smooth_functions_in_ast(formula.ast()).is_empty() {
        return;
    }
    let in_formula = |quantity: &ResolvedQuantity| formula.variables().contains(&quantity.symbol);
    let mut probe = Probe {
        formula,
        backend: number_backend(options),
        scope: BTreeMap::new(),
    };
    // The scope is built in the order of the quantities; any failure, there or
    // in the nominal evaluation, ends the assessment without a word.
    for quantity in quantities.iter().filter(|quantity| in_formula(quantity)) {
        let Ok(value) = numeric_input_to_number(
            &quantity.estimate_input,
            &format!("{}.estimate", quantity.symbol),
            options,
            false,
        ) else {
            return;
        };
        probe.set(&quantity.symbol, value);
    }
    let Some(nominal) = probe.evaluate_shifted(&[]) else {
        return;
    };

    let mut outside_domain: Vec<&str> = Vec::new();
    let mut probed: Vec<&ResolvedQuantity> = Vec::new();
    let mut curvatures: Vec<f64> = Vec::new();
    let mut largest = nominal.abs();
    for quantity in quantities.iter().filter(|quantity| {
        in_formula(quantity)
            && quantity.sensitivity_coefficient.is_none()
            && quantity.standard_uncertainty > 0.0
    }) {
        let symbol = quantity.symbol.as_str();
        let u = quantity.standard_uncertainty;
        let up = probe.evaluate_shifted(&[(symbol, u)]);
        let down = probe.evaluate_shifted(&[(symbol, -u)]);
        let (Some(up), Some(down)) = (up, down) else {
            outside_domain.push(symbol);
            continue;
        };
        probed.push(quantity);
        curvatures.push(up + down - 2.0 * nominal);
        largest = js::math_max_of(&[largest, up.abs(), down.abs()]);
    }

    let pairs_probed = probed.len() <= SECOND_ORDER_MAX_PAIRED_QUANTITIES;
    let mut mixed_terms: Vec<(usize, usize, f64)> = Vec::new();
    if pairs_probed {
        for (i, a) in probed.iter().enumerate() {
            for (j, b) in probed.iter().enumerate().skip(i.saturating_add(1)) {
                let (sa, ua) = (a.symbol.as_str(), a.standard_uncertainty);
                let (sb, ub) = (b.symbol.as_str(), b.standard_uncertainty);
                let up_up = probe.evaluate_shifted(&[(sa, ua), (sb, ub)]);
                let up_down = probe.evaluate_shifted(&[(sa, ua), (sb, -ub)]);
                let down_up = probe.evaluate_shifted(&[(sa, -ua), (sb, ub)]);
                let down_down = probe.evaluate_shifted(&[(sa, -ua), (sb, -ub)]);
                let (Some(up_up), Some(up_down), Some(down_up), Some(down_down)) =
                    (up_up, up_down, down_up, down_down)
                else {
                    continue;
                };
                mixed_terms.push((i, j, (up_up - up_down - down_up + down_down) / 4.0));
                largest = js::math_max_of(&[
                    largest,
                    up_up.abs(),
                    up_down.abs(),
                    down_up.abs(),
                    down_down.abs(),
                ]);
            }
        }
    }

    // A second difference of values of size `largest` carries a few units of
    // rounding in their last place: below that it is noise, not curvature.
    let resolution = 8.0 * js::EPSILON * largest;
    let mut share: Vec<f64> = vec![0.0; probed.len()];
    let mut second_order_variance = 0.0;
    for (index, curvature) in curvatures.iter().enumerate() {
        if curvature.abs() <= resolution {
            continue;
        }
        let term = 0.5 * curvature * curvature;
        second_order_variance += term;
        if let Some(slot) = share.get_mut(index) {
            *slot += term;
        }
    }
    for &(i, j, value) in &mixed_terms {
        if value.abs() <= resolution {
            continue;
        }
        let term = value * value;
        second_order_variance += term;
        for index in [i, j] {
            if let Some(slot) = share.get_mut(index) {
                *slot += term;
            }
        }
    }

    for symbol in outside_domain {
        diagnostics.push(diagnostic(
            "LINEARIZATION_INTERVAL_OUTSIDE_DOMAIN",
            DiagnosticSeverity::Warning,
            format!(
                "The model cannot be evaluated at the estimate of {symbol} plus or minus its standard uncertainty; the linearization does not hold over that interval."
            ),
            details! { "symbol" => symbol, "precision" => "IEEE-754 double" },
        ));
    }
    if second_order_variance.is_finite()
        && second_order_variance > 0.0
        && second_order_variance > SECOND_ORDER_SIGNIFICANT_FROM * combined_variance
    {
        let symbols: Vec<&str> = probed
            .iter()
            .zip(&share)
            .filter(|(_, share)| **share > 0.01 * second_order_variance)
            .map(|(quantity, _)| quantity.symbol.as_str())
            .collect();
        diagnostics.push(diagnostic(
            "LINEARIZATION_SECOND_ORDER_SIGNIFICANT",
            DiagnosticSeverity::Warning,
            "Second-order terms of the model are significant over the estimates plus or minus their standard uncertainties: the first-order combined standard uncertainty understates the dispersion of the result by more than 5 % (JCGM 100:2008, 5.1.2, note).",
            details! {
                "firstOrderStandardUncertainty" => combined_variance.sqrt(),
                "secondOrderStandardUncertainty" => second_order_variance.sqrt(),
                "symbols" => JsValue::string_array(&symbols),
                "pairsProbed" => pairs_probed,
                "precision" => "IEEE-754 double",
            },
        ));
    }
}
