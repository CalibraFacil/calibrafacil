//! The ops of the `wave-syntax` area (parser/* and engine/options.rs), as
//! `conformance/dispatch.ts` maps them:
//!
//! - `normalizeEngineOptions` `[options?]`
//! - `internal.tokenizeFormula` `[expression, limits?]` → the tokens
//! - `internal.parseFormula` `[expression, limits?]` → the tree
//! - `internal.validateAst` `[ast, limits?, options?]` → `{ nodeCount, depth, variables }`
//!
//! `limits` is used as given, and is the defaults (`mergeFormulaLimits()`) only
//! when the argument is absent or `undefined`. A limits value that is not an
//! object of numbers (the reference would compare against whatever it is) is
//! not something the internal operations of the wire take: a protocol error.
//! `validateAst`'s `options.allowedVariables`, an array of strings, becomes a
//! set; anything else is passed on as it is.

use std::collections::BTreeSet;

use super::{Call, OpError, OpResult};
use crate::engine::options::normalize_engine_options;
use crate::parser::options::{DEFAULT_FORMULA_LIMITS, FormulaLimits};
use crate::parser::parser::parse_formula;
use crate::parser::tokenizer::tokenize_formula;
use crate::parser::validate::{AllowedVariables, AstValidationOptions, validate_ast_value};
use crate::value::JsValue;

/// The `wave-syntax` area's [`super::AreaDispatch`]: `None` for an op it does not
/// answer.
pub fn dispatch(call: &Call<'_>) -> Option<OpResult> {
    let result = match call.op {
        "normalizeEngineOptions" => normalize_engine_options(call.optional_arg(0))
            .map(|options| options.to_js())
            .map_err(OpError::from),
        "internal.tokenizeFormula" => tokenize_op(call),
        "internal.parseFormula" => parse_op(call),
        "internal.validateAst" => validate_op(call),
        _ => return None,
    };
    Some(result)
}

fn protocol(message: impl Into<String>) -> OpError {
    OpError::Protocol(message.into())
}

fn expression_arg<'a>(call: &'a Call<'_>) -> Result<&'a str, OpError> {
    call.arg(0)
        .as_str()
        .ok_or_else(|| protocol(format!("{}: the expression must be a string", call.op)))
}

/// `limitsOrDefault(args[index])` as a [`FormulaLimits`].
fn limits_arg(call: &Call<'_>, index: usize) -> Result<FormulaLimits, OpError> {
    let value = call.arg(index);
    if value.is_undefined() {
        return Ok(DEFAULT_FORMULA_LIMITS);
    }
    let JsValue::Object(_) = value else {
        return Err(protocol(format!("{}: limits must be an object", call.op)));
    };
    let number = |key: &str| {
        value
            .get(key)
            .and_then(JsValue::as_number)
            .ok_or_else(|| protocol(format!("{}: limits.{key} must be a number", call.op)))
    };
    let max_significant_digits = match value.get("maxSignificantDigits") {
        None | Some(JsValue::Undefined | JsValue::Null) => None,
        Some(JsValue::Number(digits)) => Some(*digits),
        Some(_) => {
            return Err(protocol(format!(
                "{}: limits.maxSignificantDigits must be a number",
                call.op
            )));
        }
    };
    Ok(FormulaLimits {
        max_expression_length: number("maxExpressionLength")?,
        max_ast_depth: number("maxAstDepth")?,
        max_ast_nodes: number("maxAstNodes")?,
        max_identifier_length: number("maxIdentifierLength")?,
        max_number_literal_length: number("maxNumberLiteralLength")?,
        max_exponent_magnitude: number("maxExponentMagnitude")?,
        max_significant_digits,
    })
}

fn tokenize_op(call: &Call<'_>) -> OpResult {
    let expression = expression_arg(call)?;
    let limits = limits_arg(call, 1)?;
    let tokens = tokenize_formula(expression, &limits)?;
    Ok(JsValue::Array(
        tokens.iter().map(|token| token.to_js()).collect(),
    ))
}

fn parse_op(call: &Call<'_>) -> OpResult {
    let expression = expression_arg(call)?;
    let limits = limits_arg(call, 1)?;
    let tree = parse_formula(expression, &limits)?;
    tree.to_js()
        .map_err(|unmodelled| OpError::Unmodelled(unmodelled.reason))
}

/// The `options` of `validateAst` as `dispatch.ts` passes them on: an object
/// with an `allowedVariables` array gets a `Set` of its elements; anything
/// else goes through as it is, and the reference then reads `.allowedVariables`
/// of it.
fn validation_options(options: Option<&JsValue>) -> Result<AstValidationOptions, OpError> {
    let allowed_variables = match options {
        None | Some(JsValue::Undefined | JsValue::Hole) => AllowedVariables::Any,
        Some(JsValue::Null) => AllowedVariables::Unusable,
        Some(value @ (JsValue::Object(_) | JsValue::Exotic { .. })) => {
            let entries = match value {
                JsValue::Object(record) => record.get("allowedVariables"),
                JsValue::Exotic { entries, .. } => entries
                    .iter()
                    .find(|(name, _)| name == "allowedVariables")
                    .map(|(_, found)| found),
                _ => None,
            };
            match entries {
                None | Some(JsValue::Undefined) => AllowedVariables::Any,
                Some(JsValue::Accessor) => {
                    return Err(OpError::Unmodelled(
                        "reading allowedVariables runs the caller's getter".to_owned(),
                    ));
                }
                Some(JsValue::Array(elements)) => {
                    let mut names = BTreeSet::new();
                    for element in elements {
                        match element {
                            JsValue::String(name) => {
                                names.insert(name.clone());
                            }
                            JsValue::Accessor => {
                                return Err(OpError::Unmodelled(
                                    "building a set from an accessor element runs the caller's getter"
                                        .to_owned(),
                                ));
                            }
                            _ => {}
                        }
                    }
                    AllowedVariables::Only(names)
                }
                Some(_) => AllowedVariables::Unusable,
            }
        }
        Some(_) => AllowedVariables::Any,
    };
    Ok(AstValidationOptions { allowed_variables })
}

fn validate_op(call: &Call<'_>) -> OpResult {
    let limits = limits_arg(call, 1)?;
    let options = validation_options(call.optional_arg(2))?;
    let result = validate_ast_value(call.arg(0), &limits, &options)?;
    Ok(result.to_js())
}

#[cfg(test)]
mod tests;
