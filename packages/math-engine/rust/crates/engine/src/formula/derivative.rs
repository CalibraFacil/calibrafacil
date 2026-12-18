//! Port of `src/formula/derivative.ts`: the symbolic derivative of a tree, with
//! the reference's builders and simplifications, and the numerical derivative
//! (five-point stencil, central difference when a point fails).
//!
//! No walk recurses on the tree: each keeps its work on the heap. The
//! derivative's tree reuses subtrees of the given one (cloned, which recurses
//! on their depth), so a tree deeper than [`MAX_TREE_DEPTH`] is refused before
//! anything is built: a compiled formula's tree is at most `maxAstDepth` (500)
//! deep, and a tree from the wire at most 1200 levels.

use crate::errors::{ErrorCode, Failure, Unmodelled};
use crate::evaluator::evaluate::{
    MAX_TREE_DEPTH, NumericScope, evaluate_ast, too_deep, tree_depth,
};
use crate::js;
use crate::numeric::backend::NumberBackend;
use crate::numeric::bigint::BigInt;
use crate::numeric::decimal::{DecimalParseOptions, DeterministicDecimal};
use crate::numeric::number_text::{number_to_string, parse_number};
use crate::numeric::types::NumericBackend;
use crate::parser::ast::{BinaryOperator, FormulaAstNode, SafeFunction, UnaryOperator};

type Node = FormulaAstNode;

/// `num(value)` of a number: its `toString()`.
fn num(value: f64) -> Node {
    Node::NumberLiteral {
        raw: number_to_string(value),
    }
}

/// `num(value)` of a string: the text as it is.
fn num_text(raw: String) -> Node {
    Node::NumberLiteral { raw }
}

fn call(function_name: SafeFunction, args: Vec<Node>) -> Node {
    Node::CallExpression {
        function_name,
        args,
    }
}

/// `unary("-", argument)`: zero for zero.
fn negate(argument: Node) -> Node {
    if is_zero(&argument) {
        return num(0.0);
    }
    Node::UnaryExpression {
        operator: UnaryOperator::Minus,
        argument: Box::new(argument),
    }
}

/// `binary(operator, left, right)` with the reference's simplifications, in
/// its order.
fn binary(operator: BinaryOperator, left: Node, right: Node) -> Node {
    match operator {
        BinaryOperator::Add => {
            if is_zero(&left) {
                return right;
            }
            if is_zero(&right) {
                return left;
            }
        }
        BinaryOperator::Subtract => {
            if is_zero(&right) {
                return left;
            }
        }
        BinaryOperator::Multiply => {
            if is_zero(&left) || is_zero(&right) {
                return num(0.0);
            }
            if is_one(&left) {
                return right;
            }
            if is_one(&right) {
                return left;
            }
        }
        BinaryOperator::Divide => {
            if is_zero(&left) {
                return num(0.0);
            }
            if is_one(&right) {
                return left;
            }
        }
        BinaryOperator::Power => {
            if is_zero(&right) {
                return num(1.0);
            }
            if is_one(&right) {
                return left;
            }
        }
    }
    Node::BinaryExpression {
        operator,
        left: Box::new(left),
        right: Box::new(right),
    }
}

/// `isNumber(node, value)`: a literal whose `Number(raw)` is `value` (so `-0`
/// is zero, and `"0x1"` one).
fn is_number(node: &Node, value: f64) -> bool {
    matches!(node, Node::NumberLiteral { raw } if parse_number(raw) == value)
}

fn is_zero(node: &Node) -> bool {
    is_number(node, 0.0)
}

fn is_one(node: &Node) -> bool {
    is_number(node, 1.0)
}

/// `exponentMinusOne(raw)`: `n - 1` taken on the literal's exact value
/// (`DeterministicDecimal.parse(raw).sub(DeterministicDecimal.of(1n))`, three
/// constructions in that order, with the default parse limits). A literal the
/// exact parser refuses keeps the double difference, except that a spent work
/// budget is thrown on.
fn exponent_minus_one(raw: &str) -> Result<String, Failure> {
    let exact = DeterministicDecimal::parse_str(raw, "value", &DecimalParseOptions::default())
        .and_then(|value| {
            let one = DeterministicDecimal::of_integer(BigInt::one())?;
            value.sub(&one)
        })
        .and_then(|difference| difference.to_exact_string());
    match exact {
        Ok(text) => Ok(text),
        Err(error) if error.code == ErrorCode::ArithmeticWorkExceeded => Err(error.into()),
        Err(_) => Ok(number_to_string(parse_number(raw) - 1.0)),
    }
}

/// `dependsOn(ast, variable)`, without recursion (it has no side effects, so
/// the order of the visit does not matter).
fn depends_on(ast: &Node, variable: &str) -> bool {
    let mut pending = vec![ast];
    while let Some(node) = pending.pop() {
        match node {
            Node::NumberLiteral { .. } => {}
            Node::Variable { name } => {
                if name == variable {
                    return true;
                }
            }
            Node::UnaryExpression { argument, .. } => pending.push(argument),
            Node::BinaryExpression { left, right, .. } => {
                pending.push(left);
                pending.push(right);
            }
            Node::CallExpression { args, .. } => pending.extend(args.iter()),
        }
    }
    false
}

/// The work of the derivative's walk: visit a node, or build its derivative
/// from its children's, which are on the stack of results by then.
enum Work<'a> {
    Visit(&'a Node),
    Build(&'a Node),
}

/// `symbolicDerivative(ast, variable)`: the derivative's tree, or `None`
/// (`null`) when a part of the tree has no rule (a non-smooth function of the
/// variable, a call of several arguments that depends on it).
///
/// The walk keeps its work on the heap and visits in the reference's order:
/// both operands of an operation (left first, each completely) before the
/// operation's rule, which is where the power rule builds its exact values. A
/// call the variable does not appear in is a constant and its arguments are
/// not visited. A tree deeper than [`MAX_TREE_DEPTH`] is refused first, so the
/// subtrees cloned into the result are never deeper than that.
pub fn symbolic_derivative(ast: &Node, variable: &str) -> Result<Option<Node>, Failure> {
    if tree_depth(ast) > MAX_TREE_DEPTH {
        return Err(too_deep());
    }
    let mut work = vec![Work::Visit(ast)];
    let mut results: Vec<Option<Node>> = Vec::new();
    while let Some(item) = work.pop() {
        match item {
            Work::Visit(node) => match node {
                Node::NumberLiteral { .. } => results.push(Some(num(0.0))),
                Node::Variable { name } => {
                    results.push(Some(num(if name == variable { 1.0 } else { 0.0 })));
                }
                Node::UnaryExpression { argument, .. } => {
                    work.push(Work::Build(node));
                    work.push(Work::Visit(argument));
                }
                Node::BinaryExpression { left, right, .. } => {
                    work.push(Work::Build(node));
                    work.push(Work::Visit(right));
                    work.push(Work::Visit(left));
                }
                Node::CallExpression { args, .. } => {
                    // A call the variable does not appear in is a constant,
                    // whatever the function (student_t_inverse_2t(0.05, 10)
                    // as a factor).
                    if !depends_on(node, variable) {
                        results.push(Some(num(0.0)));
                    } else if let [arg] = args.as_slice() {
                        work.push(Work::Build(node));
                        work.push(Work::Visit(arg));
                    } else {
                        results.push(None);
                    }
                }
            },
            Work::Build(node) => {
                let built = match node {
                    Node::UnaryExpression { operator, .. } => {
                        let d_arg = results.pop().ok_or_else(lost_result)?;
                        d_arg.map(|d_arg| match operator {
                            UnaryOperator::Plus => d_arg,
                            UnaryOperator::Minus => negate(d_arg),
                        })
                    }
                    Node::BinaryExpression {
                        operator,
                        left,
                        right,
                    } => {
                        let dr = results.pop().ok_or_else(lost_result)?;
                        let dl = results.pop().ok_or_else(lost_result)?;
                        match (dl, dr) {
                            (Some(dl), Some(dr)) => {
                                Some(binary_rule(*operator, left, right, dl, dr)?)
                            }
                            _ => None,
                        }
                    }
                    Node::CallExpression {
                        function_name,
                        args,
                    } => {
                        let d_arg = results.pop().ok_or_else(lost_result)?;
                        match (d_arg, args.as_slice()) {
                            (Some(d_arg), [arg]) => call_rule(*function_name, arg, d_arg),
                            _ => None,
                        }
                    }
                    Node::NumberLiteral { .. } | Node::Variable { .. } => {
                        return Err(lost_result());
                    }
                };
                results.push(built);
            }
        }
    }
    match (results.pop(), results.is_empty()) {
        (Some(result), true) => Ok(result),
        _ => Err(lost_result()),
    }
}

fn lost_result() -> Failure {
    Unmodelled::new("the derivative lost track of a result (a defect of this port)").into()
}

/// The rule of a binary operation, from the derivatives of its operands.
fn binary_rule(
    operator: BinaryOperator,
    left: &Node,
    right: &Node,
    dl: Node,
    dr: Node,
) -> Result<Node, Failure> {
    use BinaryOperator::{Add, Divide, Multiply, Power, Subtract};
    Ok(match operator {
        Add => binary(Add, dl, dr),
        Subtract => binary(Subtract, dl, dr),
        Multiply => binary(
            Add,
            binary(Multiply, dl, right.clone()),
            binary(Multiply, left.clone(), dr),
        ),
        Divide => binary(
            Divide,
            binary(
                Subtract,
                binary(Multiply, dl, right.clone()),
                binary(Multiply, left.clone(), dr),
            ),
            binary(Power, right.clone(), num(2.0)),
        ),
        Power => {
            if let Node::NumberLiteral { raw } = right {
                let exponent = parse_number(raw);
                if exponent.is_finite() {
                    let factor = num(exponent);
                    let lowered = num_text(exponent_minus_one(raw)?);
                    return Ok(binary(
                        Multiply,
                        binary(Multiply, factor, binary(Power, left.clone(), lowered)),
                        dl,
                    ));
                }
            }
            binary(
                Multiply,
                binary(Power, left.clone(), right.clone()),
                binary(
                    Add,
                    binary(Multiply, dr, call(SafeFunction::Log, vec![left.clone()])),
                    binary(Multiply, right.clone(), binary(Divide, dl, left.clone())),
                ),
            )
        }
    })
}

/// The rule of a one-argument call that depends on the variable, from the
/// derivative of its argument; `None` for the functions that have none.
fn call_rule(function_name: SafeFunction, arg: &Node, d_arg: Node) -> Option<Node> {
    use BinaryOperator::{Add, Divide, Multiply, Power, Subtract};
    let one_minus_square = || {
        call(
            SafeFunction::Sqrt,
            vec![binary(
                Subtract,
                num(1.0),
                binary(Power, arg.clone(), num(2.0)),
            )],
        )
    };
    match function_name {
        SafeFunction::Sqrt => Some(binary(
            Divide,
            d_arg,
            binary(
                Multiply,
                num(2.0),
                call(SafeFunction::Sqrt, vec![arg.clone()]),
            ),
        )),
        SafeFunction::Sin => Some(binary(
            Multiply,
            call(SafeFunction::Cos, vec![arg.clone()]),
            d_arg,
        )),
        SafeFunction::Cos => Some(binary(
            Multiply,
            negate(call(SafeFunction::Sin, vec![arg.clone()])),
            d_arg,
        )),
        SafeFunction::Tan => Some(binary(
            Multiply,
            binary(
                Divide,
                num(1.0),
                binary(Power, call(SafeFunction::Cos, vec![arg.clone()]), num(2.0)),
            ),
            d_arg,
        )),
        SafeFunction::Asin => Some(binary(Divide, d_arg, one_minus_square())),
        SafeFunction::Acos => Some(negate(binary(Divide, d_arg, one_minus_square()))),
        SafeFunction::Atan => Some(binary(
            Divide,
            d_arg,
            binary(Add, num(1.0), binary(Power, arg.clone(), num(2.0))),
        )),
        SafeFunction::Log => Some(binary(Divide, d_arg, arg.clone())),
        SafeFunction::Log10 => Some(binary(
            Divide,
            d_arg,
            binary(
                Multiply,
                arg.clone(),
                call(SafeFunction::Log, vec![num(10.0)]),
            ),
        )),
        SafeFunction::Exp => Some(binary(
            Multiply,
            call(SafeFunction::Exp, vec![arg.clone()]),
            d_arg,
        )),
        SafeFunction::Abs
        | SafeFunction::Min
        | SafeFunction::Max
        | SafeFunction::Floor
        | SafeFunction::Ceil
        | SafeFunction::Round
        | SafeFunction::StudentTInverse2t
        | SafeFunction::IfZero => None,
    }
}

/// `NumericalDerivativeOptions`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct NumericalDerivativeOptions {
    pub max_exponent_magnitude: f64,
    pub decimal_precision: f64,
    /// `relativeStep ?? 1e-6`.
    pub relative_step: Option<f64>,
    /// The step itself when the caller knows the scale of the quantity (the
    /// measurement model passes half its standard uncertainty). Used only when
    /// it is finite and positive; anything else the caller passed (a string,
    /// `null`) is `None` here, which the reference's test treats alike.
    pub step: Option<f64>,
}

/// The estimates with the differentiated variable moved by an offset:
/// `{ ...estimates, [variable]: x0 + offset }`.
struct Shifted<'a, S: ?Sized> {
    estimates: &'a S,
    variable: &'a str,
    value: f64,
}

impl<S: NumericScope<f64> + ?Sized> NumericScope<f64> for Shifted<'_, S> {
    fn lookup(&self, name: &str) -> Result<Option<f64>, Failure> {
        if name == self.variable {
            return Ok(Some(self.value));
        }
        self.estimates.lookup(name)
    }
}

/// `numericalDerivative(ast, variable, estimates, options)`, in the number
/// backend. The five-point stencil
/// `(-f(x+2h) + 8 f(x+h) - 8 f(x-h) + f(x-2h)) / (12 h)`, its points
/// evaluated in that order; when any of them fails, the central difference
/// `(f(x+h) - f(x-h)) / (2 h)`, whose failure is the answer.
///
/// The reference throws a plain `Error` (not a `CalculationEngineError`) when
/// the variable has no finite estimate: that is answered as unmodelled.
pub fn numerical_derivative<S: NumericScope<f64> + ?Sized>(
    ast: &Node,
    variable: &str,
    estimates: &S,
    options: &NumericalDerivativeOptions,
) -> Result<f64, Failure> {
    let backend = NumberBackend::with_default_limits(
        options.decimal_precision,
        options.max_exponent_magnitude,
    );
    // `x0 === undefined || !Number.isFinite(x0)`: no estimate, or one that is
    // not a finite number (a string fails it too, without coercion).
    let x0 = match estimates.lookup(variable) {
        Ok(Some(x0)) if x0.is_finite() => x0,
        Err(Failure::Engine(error)) => return Err(error.into()),
        Ok(_) | Err(Failure::Unmodelled(_)) => {
            return Err(Unmodelled::new(format!(
                "the reference throws a plain Error, not an engine error: Missing finite estimate for {variable}"
            ))
            .into());
        }
    };
    let relative_step = options.relative_step.unwrap_or(1e-6);
    let h = match options.step {
        Some(step) if step.is_finite() && step > 0.0 => step,
        _ => relative_step * js::math_max(x0.abs(), 1.0),
    };
    let evaluate_at = |offset: f64| -> Result<f64, Failure> {
        let scope = Shifted {
            estimates,
            variable,
            value: x0 + offset,
        };
        backend.to_number(&evaluate_ast(ast, &scope, &backend)?)
    };
    let stencil = || -> Result<f64, Failure> {
        let a = evaluate_at(2.0 * h)?;
        let b = evaluate_at(h)?;
        let c = evaluate_at(-h)?;
        let d = evaluate_at(-2.0 * h)?;
        Ok((-a + 8.0 * b - 8.0 * c + d) / (12.0 * h))
    };
    match stencil() {
        Ok(value) => Ok(value),
        Err(_) => {
            let b = evaluate_at(h)?;
            let c = evaluate_at(-h)?;
            Ok((b - c) / (2.0 * h))
        }
    }
}

#[cfg(test)]
mod tests;
