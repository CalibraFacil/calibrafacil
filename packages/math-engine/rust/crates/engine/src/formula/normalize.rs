//! Port of `src/formula/normalize.ts`: the normalized text and canonical value
//! of a tree, from which a compiled formula's fingerprints are taken.
//!
//! Each function parses every literal again, as the reference does: a parse
//! builds an exact value, which the work budget charges (README rule 9), so
//! the number of parses is part of the behaviour inside a budget. Literals
//! are parsed in the reference's order, left to right.
//!
//! No walk recurses on the tree. The canonical value is refused past
//! [`MAX_CANONICAL_LEVELS`] levels (what `canonical_json`, which recurses on a
//! value, and the wire are sized for); a compiled formula's tree, at most
//! `maxAstDepth` (500) deep, is at most 999 levels.

use crate::audit::canonical_json::canonical_json;
use crate::errors::{EngineError, Failure, Unmodelled};
use crate::evaluator::evaluate::too_deep;
use crate::numeric::decimal::{DecimalParseOptions, DeterministicDecimal};
use crate::parser::ast::{FormulaAstNode, MAX_WIRE_LEVELS};
use crate::value::JsValue;

/// The deepest canonical value written: a node is one level of object, the
/// `args` of a call one more of array.
pub const MAX_CANONICAL_LEVELS: usize = MAX_WIRE_LEVELS;

/// `normalizeNumberLiteral(raw, options)`: every digit of the literal's exact
/// value (`DeterministicDecimal.parse(raw, "number literal", options).toExactString()`).
pub fn normalize_number_literal(
    raw: &str,
    options: &DecimalParseOptions,
) -> Result<String, EngineError> {
    DeterministicDecimal::parse_str(raw, "number literal", options)?.to_exact_string()
}

fn entry(key: &str, value: JsValue) -> (String, JsValue) {
    (key.to_owned(), value)
}

fn lost_value() -> Failure {
    Unmodelled::new("the normalization lost track of a value (a defect of this port)").into()
}

enum Work<'a> {
    Visit(&'a FormulaAstNode, usize),
    Build(&'a FormulaAstNode),
}

/// `astToCanonicalValue(ast, options)`: the tree with each literal's `raw`
/// replaced by its exact `value`, keys in the order of the reference's
/// object literals. Built bottom-up with a stack of its own.
pub fn ast_to_canonical_value(
    ast: &FormulaAstNode,
    options: &DecimalParseOptions,
) -> Result<JsValue, Failure> {
    let mut work = vec![Work::Visit(ast, 1)];
    let mut done: Vec<JsValue> = Vec::new();
    while let Some(item) = work.pop() {
        match item {
            Work::Visit(node, level) => {
                if level > MAX_CANONICAL_LEVELS {
                    return Err(too_deep());
                }
                let next = level.saturating_add(1);
                match node {
                    FormulaAstNode::NumberLiteral { raw } => done.push(JsValue::object(vec![
                        entry("kind", JsValue::from("NumberLiteral")),
                        entry(
                            "value",
                            JsValue::from(normalize_number_literal(raw, options)?),
                        ),
                    ])),
                    FormulaAstNode::Variable { name } => done.push(JsValue::object(vec![
                        entry("kind", JsValue::from("Variable")),
                        entry("name", JsValue::from(name)),
                    ])),
                    FormulaAstNode::UnaryExpression { argument, .. } => {
                        work.push(Work::Build(node));
                        work.push(Work::Visit(argument, next));
                    }
                    FormulaAstNode::BinaryExpression { left, right, .. } => {
                        work.push(Work::Build(node));
                        work.push(Work::Visit(right, next));
                        work.push(Work::Visit(left, next));
                    }
                    FormulaAstNode::CallExpression { args, .. } => {
                        work.push(Work::Build(node));
                        let element_level = next.saturating_add(1);
                        work.extend(args.iter().rev().map(|arg| Work::Visit(arg, element_level)));
                    }
                }
            }
            Work::Build(node) => {
                let built = match node {
                    FormulaAstNode::UnaryExpression { operator, .. } => JsValue::object(vec![
                        entry("kind", JsValue::from("UnaryExpression")),
                        entry("operator", JsValue::from(operator.as_str())),
                        entry("argument", done.pop().ok_or_else(lost_value)?),
                    ]),
                    FormulaAstNode::BinaryExpression { operator, .. } => {
                        let right = done.pop().ok_or_else(lost_value)?;
                        let left = done.pop().ok_or_else(lost_value)?;
                        JsValue::object(vec![
                            entry("kind", JsValue::from("BinaryExpression")),
                            entry("operator", JsValue::from(operator.as_str())),
                            entry("left", left),
                            entry("right", right),
                        ])
                    }
                    FormulaAstNode::CallExpression {
                        function_name,
                        args,
                    } => {
                        let first = done.len().checked_sub(args.len()).ok_or_else(lost_value)?;
                        JsValue::object(vec![
                            entry("kind", JsValue::from("CallExpression")),
                            entry("functionName", JsValue::from(function_name.as_str())),
                            entry("args", JsValue::Array(done.split_off(first))),
                        ])
                    }
                    FormulaAstNode::NumberLiteral { .. } | FormulaAstNode::Variable { .. } => {
                        return Err(lost_value());
                    }
                };
                done.push(built);
            }
        }
    }
    match (done.pop(), done.is_empty()) {
        (Some(value), true) => Ok(value),
        _ => Err(lost_value()),
    }
}

/// `normalizeAst(ast, options)`: the canonical JSON of [`ast_to_canonical_value`].
pub fn normalize_ast(
    ast: &FormulaAstNode,
    options: &DecimalParseOptions,
) -> Result<String, Failure> {
    canonical_json(&ast_to_canonical_value(ast, options)?)
}

enum Piece<'a> {
    Node(&'a FormulaAstNode, usize),
    Text(&'a str),
}

/// `formatNormalizedFormula(ast, options)`: every operation in parentheses,
/// literals by their exact value, a call's arguments joined by `,`. Written
/// left to right from a stack of pieces.
pub fn format_normalized_formula(
    ast: &FormulaAstNode,
    options: &DecimalParseOptions,
) -> Result<String, Failure> {
    let mut out = String::new();
    let mut pieces = vec![Piece::Node(ast, 1)];
    while let Some(piece) = pieces.pop() {
        let (node, level) = match piece {
            Piece::Text(text) => {
                out.push_str(text);
                continue;
            }
            Piece::Node(node, level) => (node, level),
        };
        if level > MAX_CANONICAL_LEVELS {
            return Err(too_deep());
        }
        let next = level.saturating_add(1);
        match node {
            FormulaAstNode::NumberLiteral { raw } => {
                out.push_str(&normalize_number_literal(raw, options)?);
            }
            FormulaAstNode::Variable { name } => out.push_str(name),
            FormulaAstNode::UnaryExpression { operator, argument } => {
                out.push('(');
                out.push_str(operator.as_str());
                pieces.push(Piece::Text(")"));
                pieces.push(Piece::Node(argument, next));
            }
            FormulaAstNode::BinaryExpression {
                operator,
                left,
                right,
            } => {
                out.push('(');
                pieces.push(Piece::Text(")"));
                pieces.push(Piece::Node(right, next));
                pieces.push(Piece::Text(" "));
                pieces.push(Piece::Text(operator.as_str()));
                pieces.push(Piece::Text(" "));
                pieces.push(Piece::Node(left, next));
            }
            FormulaAstNode::CallExpression {
                function_name,
                args,
            } => {
                out.push_str(function_name.as_str());
                out.push('(');
                pieces.push(Piece::Text(")"));
                let element_level = next.saturating_add(1);
                for (index, arg) in args.iter().enumerate().rev() {
                    pieces.push(Piece::Node(arg, element_level));
                    if index > 0 {
                        pieces.push(Piece::Text(","));
                    }
                }
            }
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parser::options::DEFAULT_FORMULA_LIMITS;
    use crate::parser::parser::parse_formula;

    fn tree(text: &str) -> FormulaAstNode {
        parse_formula(text, &DEFAULT_FORMULA_LIMITS).unwrap()
    }

    /// `formatNormalizedFormula` and `normalizeAst` of
    /// `-a + sqrt(1.50e1) * max(b, 0.000) ^ +2` under tsx.
    #[test]
    fn writes_what_the_reference_writes() {
        let ast = tree("-a + sqrt(1.50e1) * max(b, 0.000) ^ +2");
        let options = DecimalParseOptions::default();
        assert_eq!(
            format_normalized_formula(&ast, &options).unwrap(),
            "((-a) + (sqrt(15) * (max(b,0) ^ (+2))))"
        );
        assert_eq!(
            normalize_ast(&ast, &options).unwrap(),
            r#"{"kind":"BinaryExpression","left":{"argument":{"kind":"Variable","name":"a"},"kind":"UnaryExpression","operator":"-"},"operator":"+","right":{"kind":"BinaryExpression","left":{"args":[{"kind":"NumberLiteral","value":"15"}],"functionName":"sqrt","kind":"CallExpression"},"operator":"*","right":{"kind":"BinaryExpression","left":{"args":[{"kind":"Variable","name":"b"},{"kind":"NumberLiteral","value":"0"}],"functionName":"max","kind":"CallExpression"},"operator":"^","right":{"argument":{"kind":"NumberLiteral","value":"2"},"kind":"UnaryExpression","operator":"+"}}}}"#
        );
    }

    #[test]
    fn a_literal_keeps_every_digit() {
        let options = DecimalParseOptions::default();
        assert_eq!(
            normalize_number_literal("1.0000000000000000000000000000000000001", &options).unwrap(),
            "1.0000000000000000000000000000000000001"
        );
        assert_eq!(
            normalize_number_literal("2.5e-3", &options).unwrap(),
            "0.0025"
        );
    }
}
