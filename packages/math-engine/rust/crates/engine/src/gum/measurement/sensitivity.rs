//! `resolveSensitivityCoefficients`: per quantity, in order, the caller's
//! coefficient, zero for a quantity the formula does not read, the symbolic
//! derivative evaluated in the mode's backend, or the numerical fallback in
//! doubles with its two diagnostics.

use super::smoothness::{decimal_scope_for_ast, number_scope_for_ast};
use super::{ResolvedQuantity, decimal_backend, diagnostic, number_backend};
use crate::details;
use crate::engine::options::NormalizedCalculationEngineOptions;
use crate::errors::{ErrorCode, Failure};
use crate::evaluator::evaluate::evaluate_ast;
use crate::formula::compiled::CompiledFormula;
use crate::formula::derivative::{
    NumericalDerivativeOptions, numerical_derivative, symbolic_derivative,
};
use crate::formula::diagnostics::{CalculationDiagnostic, DiagnosticSeverity};
use crate::js;
use crate::numeric::NumericMode;
use crate::numeric::types::NumericBackend;
use crate::parser::ast::FormulaAstNode;
use crate::value::JsValue;

/// The finite-difference sensitivities' relative difference (full step against
/// half step) above which the linearization is reported unstable.
const NUMERICAL_INSTABILITY_FROM: f64 = 1e-4;

/// The symbolic derivative evaluated with the mode's backend, its scope built
/// first (inside the reference's `try`, so a scope that fails falls through
/// too).
fn evaluate_derivative(
    derivative: &FormulaAstNode,
    quantities: &[ResolvedQuantity],
    options: &NormalizedCalculationEngineOptions,
) -> Result<f64, Failure> {
    match options.numeric_mode {
        NumericMode::Decimal => {
            let backend = decimal_backend(options);
            let scope = decimal_scope_for_ast(derivative, quantities, options)?;
            backend.to_number(&evaluate_ast(derivative, &scope, &backend)?)
        }
        NumericMode::Number => {
            let backend = number_backend(options);
            let scope = number_scope_for_ast(derivative, quantities, options)?;
            backend.to_number(&evaluate_ast(derivative, &scope, &backend)?)
        }
    }
}

/// The numerical derivative's options: an explicit step when there is one,
/// else a relative step.
fn derivative_options(
    options: &NormalizedCalculationEngineOptions,
    step: Option<f64>,
    relative_step: f64,
) -> NumericalDerivativeOptions {
    NumericalDerivativeOptions {
        max_exponent_magnitude: options.max_exponent_magnitude,
        decimal_precision: js::usize_to_f64(options.decimal_precision),
        relative_step: if step.is_some() {
            None
        } else {
            Some(relative_step)
        },
        step,
    }
}

/// `resolveSensitivityCoefficients(formula, quantities, options, diagnostics)`.
pub(super) fn resolve_sensitivity_coefficients(
    formula: &CompiledFormula,
    quantities: &[ResolvedQuantity],
    options: &NormalizedCalculationEngineOptions,
    diagnostics: &mut Vec<CalculationDiagnostic>,
) -> Result<Vec<f64>, Failure> {
    let mut sensitivities = Vec::with_capacity(quantities.len());
    for quantity in quantities {
        let symbol = quantity.symbol.as_str();
        if let Some(coefficient) = quantity.sensitivity_coefficient {
            diagnostics.push(diagnostic(
                "SENSITIVITY_USER_PROVIDED",
                DiagnosticSeverity::Info,
                format!("Sensitivity coefficient for {symbol} was provided by the caller."),
                details! { "symbol" => symbol },
            ));
            sensitivities.push(coefficient);
            continue;
        }
        if !formula
            .variables()
            .iter()
            .any(|variable| variable == symbol)
        {
            diagnostics.push(diagnostic(
                "QUANTITY_NOT_IN_FORMULA",
                DiagnosticSeverity::Warning,
                format!(
                    "Quantity {symbol} is not referenced by the formula and has zero sensitivity."
                ),
                details! { "symbol" => symbol },
            ));
            sensitivities.push(0.0);
            continue;
        }

        if let Some(derivative) = symbolic_derivative(formula.ast(), symbol)? {
            match evaluate_derivative(&derivative, quantities, options) {
                Ok(value) if value.is_finite() => {
                    diagnostics.push(diagnostic(
                        "SENSITIVITY_SYMBOLIC",
                        DiagnosticSeverity::Info,
                        format!(
                            "Sensitivity coefficient for {symbol} was computed with symbolic differentiation."
                        ),
                        details! { "symbol" => symbol },
                    ));
                    sensitivities.push(value);
                    continue;
                }
                // The work budget is the calculation's: spent, it ends the
                // calculation. Any other engine error falls through to the
                // numerical derivative.
                Err(Failure::Engine(error)) if error.code == ErrorCode::ArithmeticWorkExceeded => {
                    return Err(error.into());
                }
                Err(Failure::Unmodelled(unmodelled)) => return Err(unmodelled.into()),
                Ok(_) | Err(Failure::Engine(_)) => {}
            }
        }

        let estimates = number_scope_for_ast(formula.ast(), quantities, options)?;
        // The stencil spans the estimate ± half its standard uncertainty, and
        // never less than the relative step of the estimate; a quantity with
        // no uncertainty keeps the relative step.
        let half_uncertainty = quantity.standard_uncertainty / 2.0;
        let resolvable_step = options.numerical_derivative_relative_step
            * estimates.get(symbol).copied().unwrap_or(0.0).abs();
        let uncertainty_step = if half_uncertainty > 0.0 {
            js::math_max(half_uncertainty, resolvable_step)
        } else {
            0.0
        };
        let step_basis = if uncertainty_step == 0.0 {
            "relative"
        } else if uncertainty_step == half_uncertainty {
            "standardUncertainty"
        } else {
            "relativeFloor"
        };
        let relative_step = options.numerical_derivative_relative_step;
        let has_step = uncertainty_step > 0.0;
        let numerical = numerical_derivative(
            formula.ast(),
            symbol,
            &estimates,
            &derivative_options(options, has_step.then_some(uncertainty_step), relative_step),
        )?;
        let numerical_half_step = numerical_derivative(
            formula.ast(),
            symbol,
            &estimates,
            &derivative_options(
                options,
                has_step.then_some(uncertainty_step / 2.0),
                relative_step / 2.0,
            ),
        )?;
        let sensitivity_scale = js::math_max(numerical.abs(), numerical_half_step.abs());
        let relative_difference = if sensitivity_scale == 0.0 {
            0.0
        } else {
            (numerical - numerical_half_step).abs() / sensitivity_scale
        };
        let mut fallback_details = details! { "symbol" => symbol, "stepBasis" => step_basis };
        if has_step {
            fallback_details.push(("step".to_owned(), JsValue::Number(uncertainty_step)));
        } else {
            fallback_details.push(("relativeStep".to_owned(), JsValue::Number(relative_step)));
        }
        fallback_details.push(("precision".to_owned(), JsValue::from("IEEE-754 double")));
        fallback_details.push((
            "relativeDifference".to_owned(),
            JsValue::Number(relative_difference),
        ));
        diagnostics.push(diagnostic(
            "SENSITIVITY_NUMERICAL_FALLBACK",
            DiagnosticSeverity::Warning,
            format!(
                "Sensitivity coefficient for {symbol} used deterministic numerical differentiation in double precision."
            ),
            fallback_details,
        ));
        if relative_difference > NUMERICAL_INSTABILITY_FROM {
            diagnostics.push(diagnostic(
                "LINEARIZATION_NUMERICAL_INSTABILITY",
                DiagnosticSeverity::Warning,
                "Finite-difference sensitivity appears unstable; GUM first-order linearization may be unreliable.",
                details! {
                    "symbol" => symbol,
                    "relativeDifference" => relative_difference,
                },
            ));
        }
        sensitivities.push(numerical);
    }
    Ok(sensitivities)
}
