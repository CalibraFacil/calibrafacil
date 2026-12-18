//! The ops of the `wave-formula` area, as `rust/conformance/dispatch.ts` maps
//! them:
//!
//! - `engine.compileFormula [expression, compileOptions?]` →
//!   `{ metadata: compiled.metadata(), ast: compiled.ast }`
//! - `engine.evaluateFormula [expression, inputs, options?]` → the result as
//!   it is (`value` a number in number mode, a text in decimal mode)
//! - `internal.symbolicDerivative [ast, variable]` → the tree, or `null`
//! - `internal.numericalDerivative [ast, variable, estimates, options]` → a
//!   number
//!
//! For the `engine.*` ops the engine is `createCalculationEngine(engine)`, or
//! `createCalculationEngine()` when the request has no `engine` key; its
//! failure is the answer. The internal ops take a tree of the parser's shape
//! (`FormulaAstNode::from_js`), a variable name that is a string, and plain
//! objects of numbers for the estimates and options: what they are called with
//! is the harness's to get right, and anything else is a protocol error
//! (DIVERGENCES.md).

use super::{Call, OpError, OpResult};
use crate::engine::create::{CalculationEngine, FormulaArgument, create_calculation_engine};
use crate::errors::Failure;
use crate::evaluator::evaluate::NumericScope;
use crate::formula::derivative::{
    NumericalDerivativeOptions, numerical_derivative, symbolic_derivative,
};
use crate::parser::ast::FormulaAstNode;
use crate::value::{JsValue, Record};

/// The `wave-formula` area's [`super::AreaDispatch`]: `None` for an op it does
/// not answer.
pub fn dispatch(call: &Call<'_>) -> Option<OpResult> {
    let result = match call.op {
        "engine.compileFormula" => compile_op(call),
        "engine.evaluateFormula" => evaluate_op(call),
        "internal.symbolicDerivative" => symbolic_op(call),
        "internal.numericalDerivative" => numerical_op(call),
        _ => return None,
    };
    Some(result)
}

fn protocol(message: impl Into<String>) -> OpError {
    OpError::Protocol(message.into())
}

fn unmodelled(reason: &str) -> OpError {
    OpError::Unmodelled(reason.to_owned())
}

fn engine(call: &Call<'_>) -> Result<CalculationEngine, OpError> {
    Ok(create_calculation_engine(call.engine)?)
}

fn compile_op(call: &Call<'_>) -> OpResult {
    let engine = engine(call)?;
    let compiled = engine.compile_formula(call.arg(0), call.optional_arg(1))?;
    let ast = compiled
        .ast()
        .to_js()
        .map_err(|unmodelled| OpError::Unmodelled(unmodelled.reason))?;
    Ok(JsValue::object(vec![
        ("metadata".to_owned(), compiled.metadata().to_js()),
        ("ast".to_owned(), ast),
    ]))
}

fn evaluate_op(call: &Call<'_>) -> OpResult {
    let engine = engine(call)?;
    let result = engine.evaluate_formula(
        FormulaArgument::Value(call.arg(0)),
        call.arg(1),
        call.optional_arg(2),
    )?;
    Ok(result.to_js())
}

fn tree_arg(call: &Call<'_>) -> Result<FormulaAstNode, OpError> {
    FormulaAstNode::from_js(call.arg(0)).map_err(|error| protocol(format!("{}: {error}", call.op)))
}

fn variable_arg<'a>(call: &'a Call<'_>) -> Result<&'a str, OpError> {
    call.arg(1)
        .as_str()
        .ok_or_else(|| protocol(format!("{}: the variable must be a string", call.op)))
}

fn symbolic_op(call: &Call<'_>) -> OpResult {
    let ast = tree_arg(call)?;
    let variable = variable_arg(call)?;
    match symbolic_derivative(&ast, variable)? {
        Some(derivative) => derivative
            .to_js()
            .map_err(|unmodelled| OpError::Unmodelled(unmodelled.reason)),
        None => Ok(JsValue::Null),
    }
}

/// The estimates as the spread `{ ...estimates }` copies them: the
/// enumerable own properties, looked up by name. A value that is not a number
/// is used by the number backend as it is (string concatenation, `NaN`
/// comparisons): unmodelled when the formula reads it.
struct Estimates<'a>(&'a Record);

impl NumericScope<f64> for Estimates<'_> {
    fn lookup(&self, name: &str) -> Result<Option<f64>, Failure> {
        match self.0.entries().find(|(key, _)| *key == name) {
            None => Ok(None),
            Some((_, JsValue::Number(value))) => Ok(Some(*value)),
            Some(_) => Err(crate::errors::Unmodelled::new(
                "an estimate that is not a number is computed with as the value it is",
            )
            .into()),
        }
    }
}

/// `options.key` of the numerical-derivative options: a number, or absent.
fn option_number(record: &Record, key: &str) -> Result<Option<f64>, OpError> {
    match record.get(key) {
        None | Some(JsValue::Undefined) => Ok(None),
        Some(JsValue::Number(value)) => Ok(Some(*value)),
        Some(JsValue::Accessor) => Err(unmodelled("reading an option runs the caller's getter")),
        Some(_) => Err(protocol(format!(
            "internal.numericalDerivative: options.{key} must be a number"
        ))),
    }
}

fn numerical_op(call: &Call<'_>) -> OpResult {
    let ast = tree_arg(call)?;
    let variable = variable_arg(call)?;
    let JsValue::Object(estimates) = call.arg(2) else {
        return Err(protocol(
            "internal.numericalDerivative: the estimates must be a plain object",
        ));
    };
    let JsValue::Object(options) = call.arg(3) else {
        return Err(protocol(
            "internal.numericalDerivative: the options must be a plain object",
        ));
    };
    let max_exponent_magnitude =
        option_number(options, "maxExponentMagnitude")?.ok_or_else(|| {
            protocol("internal.numericalDerivative: options.maxExponentMagnitude must be a number")
        })?;
    // decimalPrecision is held by the backend and never read by a derivative.
    let decimal_precision = match options.get("decimalPrecision") {
        Some(JsValue::Number(value)) => *value,
        Some(JsValue::Accessor) => {
            return Err(unmodelled("reading an option runs the caller's getter"));
        }
        _ => f64::NAN,
    };
    // `options.relativeStep ?? 1e-6`: null is the default too.
    let relative_step = match options.get("relativeStep") {
        Some(JsValue::Null) => None,
        _ => option_number(options, "relativeStep")?,
    };
    // `step !== undefined && Number.isFinite(step) && step > 0`: no coercion,
    // so anything but a number fails it.
    let step = match options.get("step") {
        Some(JsValue::Number(value)) => Some(*value),
        Some(JsValue::Accessor) => {
            return Err(unmodelled("reading an option runs the caller's getter"));
        }
        _ => None,
    };
    // `estimates[variable]` is read first; an accessor there, or anywhere the
    // spread `{ ...estimates }` reads, runs the caller's getter.
    if estimates
        .entries()
        .any(|(_, value)| matches!(value, JsValue::Accessor))
    {
        return Err(unmodelled(
            "copying the estimates runs the getter of an accessor property",
        ));
    }
    let value = numerical_derivative(
        &ast,
        variable,
        &Estimates(estimates),
        &NumericalDerivativeOptions {
            max_exponent_magnitude,
            decimal_precision,
            relative_step,
            step,
        },
    )?;
    Ok(JsValue::Number(value))
}

#[cfg(test)]
mod tests;
