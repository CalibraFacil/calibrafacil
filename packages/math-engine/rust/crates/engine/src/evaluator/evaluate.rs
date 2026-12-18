//! Port of `src/evaluator/evaluate.ts`: `evaluateAst`, generic over the
//! numeric backend.
//!
//! The reference recurses on the tree; this walk keeps its own stacks of work
//! and of values on the heap, so no depth of tree touches the call stack. It
//! visits in the reference's order: an operation's operands left to right,
//! each completely before the next, then the operation; `if_zero` its
//! discriminator, then only the branch taken. So the first error, and every
//! exact value built (which the work budget counts), come in the same order.

use std::collections::BTreeMap;

use crate::details;
use crate::errors::{ErrorCode, Failure, Unmodelled, make_error};
use crate::gum::statistics::student_t_quantile;
use crate::js;
use crate::numeric::number_text::number_to_string;
use crate::numeric::types::NumericBackend;
use crate::parser::ast::{BinaryOperator, FormulaAstNode, SafeFunction, UnaryOperator};
use crate::value::json;

/// The deepest tree the walks of `formula::*` that clone or canonicalize a
/// tree accept: the deepest the wire can carry. A compiled formula's tree is
/// never near it (the validator stops at `maxAstDepth`, 500 at most).
pub const MAX_TREE_DEPTH: usize = json::MAX_DEPTH;

/// The answer for a tree deeper than [`MAX_TREE_DEPTH`].
pub(crate) fn too_deep() -> Failure {
    Unmodelled::new(format!(
        "the tree is deeper than {MAX_TREE_DEPTH} levels: the reference's recursion would end in a RangeError at a depth of its host's choosing"
    ))
    .into()
}

/// The depth of a tree (a leaf is 1), counted without recursion.
pub(crate) fn tree_depth(ast: &FormulaAstNode) -> usize {
    let mut deepest = 0;
    let mut pending = vec![(ast, 1usize)];
    while let Some((node, depth)) = pending.pop() {
        deepest = deepest.max(depth);
        let next = depth.saturating_add(1);
        match node {
            FormulaAstNode::NumberLiteral { .. } | FormulaAstNode::Variable { .. } => {}
            FormulaAstNode::UnaryExpression { argument, .. } => pending.push((argument, next)),
            FormulaAstNode::BinaryExpression { left, right, .. } => {
                pending.push((left, next));
                pending.push((right, next));
            }
            FormulaAstNode::CallExpression { args, .. } => {
                pending.extend(args.iter().map(|arg| (arg, next)));
            }
        }
    }
    deepest
}

/// `NumericScope<T>`: the values of the variables. `lookup` is
/// `hasOwn(scope, name) ? scope[name] : (missing)`; a scope that cannot
/// produce a value the way the reference would (a value that is not one the
/// backend computes with) answers a [`Failure`].
pub trait NumericScope<T> {
    fn lookup(&self, name: &str) -> Result<Option<T>, Failure>;
}

impl<T: Clone> NumericScope<T> for BTreeMap<String, T> {
    fn lookup(&self, name: &str) -> Result<Option<T>, Failure> {
        Ok(self.get(name).cloned())
    }
}

fn missing_argument() -> Failure {
    Unmodelled::new(
        "a call with fewer arguments than its function reads: the reference passes undefined on, which only an unvalidated tree can hold",
    )
    .into()
}

fn lost_value() -> Failure {
    Unmodelled::new("the evaluation lost track of a value (a defect of this port)").into()
}

/// `evaluateTInv`: the alpha check on the double of the first argument, then
/// `Math.trunc` of the second, then `studentTQuantile(1 - alpha / 2, ν)`.
fn evaluate_t_inverse<B: NumericBackend>(
    alpha_input: &B::Value,
    degrees_of_freedom_input: &B::Value,
    backend: &B,
) -> Result<B::Value, Failure> {
    let alpha = backend.to_number(alpha_input)?;
    if !(alpha > 0.0 && alpha < 1.0) {
        return Err(make_error(
            ErrorCode::InvalidProbability,
            "student_t_inverse_2t alpha must be a two-tailed probability in the open interval (0, 1).",
            Some(details! {
                "functionName" => "student_t_inverse_2t",
                "alpha" => number_to_string(alpha),
            }),
        )
        .into());
    }
    let degrees_of_freedom = js::math_trunc(backend.to_number(degrees_of_freedom_input)?);
    let quantile = student_t_quantile(1.0 - alpha / 2.0, degrees_of_freedom)?;
    backend.from_number(quantile, "student_t_inverse_2t result")
}

/// A function other than `if_zero` applied to its evaluated arguments.
fn apply_call<B: NumericBackend>(
    function_name: SafeFunction,
    values: &[B::Value],
    backend: &B,
) -> Result<B::Value, Failure> {
    let first = || values.first().ok_or_else(missing_argument);
    match function_name {
        SafeFunction::Sqrt => backend.sqrt(first()?),
        SafeFunction::Abs => backend.abs(first()?),
        SafeFunction::Sin => backend.sin(first()?),
        SafeFunction::Cos => backend.cos(first()?),
        SafeFunction::Tan => backend.tan(first()?),
        SafeFunction::Asin => backend.asin(first()?),
        SafeFunction::Acos => backend.acos(first()?),
        SafeFunction::Atan => backend.atan(first()?),
        SafeFunction::Log => backend.log(first()?),
        SafeFunction::Log10 => backend.log10(first()?),
        SafeFunction::Exp => backend.exp(first()?),
        SafeFunction::Min => backend.min(values),
        SafeFunction::Max => backend.max(values),
        SafeFunction::Floor => backend.floor(first()?),
        SafeFunction::Ceil => backend.ceil(first()?),
        SafeFunction::Round => backend.round(first()?),
        SafeFunction::StudentTInverse2t => evaluate_t_inverse(
            first()?,
            values.get(1).ok_or_else(missing_argument)?,
            backend,
        ),
        // `if_zero` never reaches here: it is evaluated lazily.
        SafeFunction::IfZero => Err(lost_value()),
    }
}

enum Task<'a> {
    Visit(&'a FormulaAstNode),
    Unary(UnaryOperator),
    Binary(BinaryOperator),
    /// The function and how many values its arguments left on the stack.
    Call(SafeFunction, usize),
    /// The discriminator of an `if_zero` is on the stack: take a branch.
    Branch(&'a [FormulaAstNode]),
}

/// `evaluateAst(ast, scope, backend)`.
pub fn evaluate_ast<B, S>(ast: &FormulaAstNode, scope: &S, backend: &B) -> Result<B::Value, Failure>
where
    B: NumericBackend,
    S: NumericScope<B::Value> + ?Sized,
{
    let mut tasks = vec![Task::Visit(ast)];
    let mut values: Vec<B::Value> = Vec::new();
    while let Some(task) = tasks.pop() {
        match task {
            Task::Visit(node) => match node {
                FormulaAstNode::NumberLiteral { raw } => {
                    values.push(backend.from_number_literal(raw)?);
                }
                FormulaAstNode::Variable { name } => match scope.lookup(name)? {
                    Some(value) => values.push(value),
                    None => {
                        return Err(make_error(
                            ErrorCode::MissingInput,
                            "Formula input is missing a required variable.",
                            Some(details! { "identifier" => name }),
                        )
                        .into());
                    }
                },
                FormulaAstNode::UnaryExpression { operator, argument } => {
                    tasks.push(Task::Unary(*operator));
                    tasks.push(Task::Visit(argument));
                }
                FormulaAstNode::BinaryExpression {
                    operator,
                    left,
                    right,
                } => {
                    tasks.push(Task::Binary(*operator));
                    tasks.push(Task::Visit(right));
                    tasks.push(Task::Visit(left));
                }
                FormulaAstNode::CallExpression {
                    function_name: SafeFunction::IfZero,
                    args,
                } => {
                    tasks.push(Task::Branch(args));
                    tasks.push(Task::Visit(args.first().ok_or_else(missing_argument)?));
                }
                FormulaAstNode::CallExpression {
                    function_name,
                    args,
                } => {
                    tasks.push(Task::Call(*function_name, args.len()));
                    tasks.extend(args.iter().rev().map(Task::Visit));
                }
            },
            Task::Unary(operator) => {
                let value = values.pop().ok_or_else(lost_value)?;
                values.push(match operator {
                    UnaryOperator::Plus => value,
                    UnaryOperator::Minus => backend.neg(&value)?,
                });
            }
            Task::Binary(operator) => {
                let right = values.pop().ok_or_else(lost_value)?;
                let left = values.pop().ok_or_else(lost_value)?;
                values.push(match operator {
                    BinaryOperator::Add => backend.add(&left, &right)?,
                    BinaryOperator::Subtract => backend.sub(&left, &right)?,
                    BinaryOperator::Multiply => backend.mul(&left, &right)?,
                    BinaryOperator::Divide => backend.div(&left, &right)?,
                    BinaryOperator::Power => backend.pow(&left, &right)?,
                });
            }
            Task::Call(function_name, count) => {
                let start = values.len().checked_sub(count).ok_or_else(lost_value)?;
                let arguments = values.split_off(start);
                values.push(apply_call(function_name, &arguments, backend)?);
            }
            Task::Branch(args) => {
                let discriminator = values.pop().ok_or_else(lost_value)?;
                let branch = if backend.is_zero(&discriminator) {
                    args.get(1)
                } else {
                    args.get(2)
                };
                tasks.push(Task::Visit(branch.ok_or_else(missing_argument)?));
            }
        }
    }
    match (values.pop(), values.is_empty()) {
        (Some(value), true) => Ok(value),
        _ => Err(lost_value()),
    }
}

#[cfg(test)]
mod tests;
