//! `formula.check`, `formula.evaluate` and `formula.evaluateSteps`: the
//! formula layer behind the protocol.

use std::collections::{BTreeMap, BTreeSet};

use crate::v1::formula::{self, Formula, View};
use crate::v1::protocol::{
    ErrorCode, Evaluated, FormulaCheckRequest, FormulaCheckResult, FormulaEvaluateRequest,
    FormulaEvaluateResult, FormulaEvaluateStepsRequest, FormulaEvaluateStepsResult, FormulaLimits,
    Outcome, Params, ProtocolError, ResultBody, StepOutcome, SyntaxNode, SyntaxOperator,
    SyntaxTree, field_path, index_path, internal_error,
};
use crate::v1::real::{Exact, Work};
use crate::v1::tree::BinaryOp;

use super::convert;
use super::errors::{eval_error, formula_error, real_error};
use super::quantiles::Statistics;

/// Reads the formula at `path`, its literals on the request's budget.
pub fn parse(text: &str, request: &FormulaLimits, path: &str, work: &mut Work) -> Outcome<Formula> {
    Formula::parse_within(text, request, work).map_err(|error| formula_error(&error, path))
}

/// The formula's names that `known` does not know: `ERR_UNKNOWN_IDENTIFIER`
/// at `path`, with every one of them in UTF-16 order (`identifiers`) and
/// the first (`identifier`). The names are ASCII, for which UTF-16 order is
/// byte order, the order the formula lists them in; a formula has at most
/// 10 000 nodes, so the list is bounded.
pub fn unknown_identifier(
    formula: &Formula,
    known: &dyn Fn(&str) -> bool,
    path: &str,
) -> Outcome<()> {
    let unknown: Vec<&str> = formula.variables().filter(|name| !known(name)).collect();
    match unknown.first() {
        Some(first) => Err(ProtocolError::new(
            ErrorCode::UnknownIdentifier,
            path,
            Params::new()
                .text("identifier", *first)
                .list("identifiers", unknown.iter().copied()),
        )),
        None => Ok(()),
    }
}

fn operator(op: BinaryOp) -> SyntaxOperator {
    match op {
        BinaryOp::Add => SyntaxOperator::Add,
        BinaryOp::Subtract => SyntaxOperator::Subtract,
        BinaryOp::Multiply => SyntaxOperator::Multiply,
        BinaryOp::Divide => SyntaxOperator::Divide,
        BinaryOp::Power => SyntaxOperator::Power,
    }
}

fn index(id: formula::NodeId) -> Outcome<usize> {
    usize::try_from(id).map_err(|_| internal_error("calc.nodeIndex"))
}

/// The formula's tree as the protocol's arena. The formula layer's arena is
/// in post-order (each child before its node, the root last), which is the
/// order the protocol asks for, so the nodes keep their indices.
pub fn syntax_tree(formula: &Formula) -> Outcome<SyntaxTree> {
    let count = formula.node_count();
    let mut nodes = Vec::with_capacity(count);
    for position in 0..count {
        let id = formula::NodeId::try_from(position).map_err(|_| internal_error("calc.nodeId"))?;
        let view = formula
            .node(id)
            .ok_or_else(|| internal_error("calc.nodeMissing"))?;
        nodes.push(match view {
            View::Literal { text, .. } => SyntaxNode::Literal {
                value: text.to_owned(),
            },
            View::Variable(name) => SyntaxNode::Variable {
                name: name.to_owned(),
            },
            View::Negate(child) => SyntaxNode::Negate {
                operand: index(child)?,
            },
            View::Binary(op, left, right) => SyntaxNode::Binary {
                operator: operator(op),
                left: index(left)?,
                right: index(right)?,
            },
            View::Call(function, arguments) => SyntaxNode::Call {
                function: function.name().to_owned(),
                arguments: arguments
                    .iter()
                    .map(|argument| index(*argument))
                    .collect::<Outcome<Vec<usize>>>()?,
            },
        });
    }
    Ok(SyntaxTree {
        nodes,
        root: index(formula.root())?,
    })
}

/// `formula.check`.
pub fn check(request: &FormulaCheckRequest, work: &mut Work) -> Outcome<Evaluated> {
    let formula = parse(&request.formula, &request.limits, "input.formula", work)?;
    if let Some(variables) = &request.variables {
        let listed: BTreeSet<&str> = variables.iter().map(String::as_str).collect();
        unknown_identifier(&formula, &|name| listed.contains(name), "input.formula")?;
    }
    let count = |value: usize| u64::try_from(value).map_err(|_| internal_error("calc.count"));
    Ok(Evaluated {
        normal_form: Some(formula.normal_form().to_owned()),
        diagnostics: Vec::new(),
        body: ResultBody::FormulaCheck(FormulaCheckResult {
            variables: formula.variables().map(str::to_owned).collect(),
            node_count: count(formula.node_count())?,
            depth: count(formula.depth())?,
            tree: if request.tree {
                Some(syntax_tree(&formula)?)
            } else {
                None
            },
        }),
    })
}

/// `formula.evaluate`: the names first (an unknown name, then a value the
/// formula does not use, each the first in UTF-16 order), then the value.
pub fn evaluate(request: &FormulaEvaluateRequest, work: &mut Work) -> Outcome<Evaluated> {
    let path = "input.formula";
    let formula = parse(&request.formula, &request.limits, path, work)?;
    unknown_identifier(&formula, &|name| request.values.contains_key(name), path)?;
    let used: BTreeSet<&str> = formula.variables().collect();
    if let Some(unused) = request
        .values
        .keys()
        .find(|name| !used.contains(name.as_str()))
    {
        return Err(ProtocolError::new(
            ErrorCode::UnusedQuantity,
            field_path("input.values", unused),
            Params::new().text("symbol", unused.as_str()),
        ));
    }
    let mut values: BTreeMap<String, Exact> = BTreeMap::new();
    for (name, value) in &request.values {
        let exact = convert::exact(value, work)
            .map_err(|error| real_error(&error, &field_path("input.values", name)))?;
        values.insert(name.clone(), exact);
    }
    let statistics = Statistics;
    let value = formula
        .evaluate(&values, &statistics, work)
        .map_err(|error| eval_error(&error, path, &|symbol| field_path("input.values", symbol)))?;
    let text = convert::text(&value, work).map_err(|error| real_error(&error, path))?;
    Ok(Evaluated {
        normal_form: Some(formula.normal_form().to_owned()),
        diagnostics: Vec::new(),
        body: ResultBody::FormulaEvaluate(FormulaEvaluateResult { value: text }),
    })
}

/// The names a step sees: the values, and the earlier steps that succeeded.
struct Scope<'a> {
    values: &'a BTreeMap<String, Exact>,
    steps: &'a BTreeMap<String, Exact>,
}

impl formula::Values for Scope<'_> {
    fn value(&self, symbol: &str) -> Option<&Exact> {
        self.values.get(symbol).or_else(|| self.steps.get(symbol))
    }
}

/// What one step gives: its value and its text, or its error.
fn run_step(
    formula: &Formula,
    scope: &Scope<'_>,
    failed: &BTreeSet<String>,
    path: &str,
    work: &mut Work,
) -> Outcome<(Exact, String)> {
    unknown_identifier(
        formula,
        &|name| {
            scope.values.contains_key(name)
                || scope.steps.contains_key(name)
                || failed.contains(name)
        },
        path,
    )?;
    if let Some(name) = formula.variables().find(|name| failed.contains(*name)) {
        return Err(ProtocolError::new(
            ErrorCode::DependencyFailed,
            path,
            Params::new().text("step", name),
        ));
    }
    let statistics = Statistics;
    let value = formula
        .evaluate(scope, &statistics, work)
        .map_err(|error| eval_error(&error, path, &|_| path.to_owned()))?;
    let text = convert::text(&value, work).map_err(|error| real_error(&error, path))?;
    Ok((value, text))
}

/// `formula.evaluateSteps` (PROTOCOL.md 4.3.1). The steps run in order over
/// one work budget; a step fails on its own, and once the budget is spent the
/// step that spent it and every later one fail with `ERR_WORK_EXCEEDED`. A
/// step's names are checked before it is evaluated: a name that is neither a
/// value nor an earlier step is `ERR_UNKNOWN_IDENTIFIER`, which comes before a
/// name of an earlier step that failed (`ERR_DEPENDENCY_FAILED`); among
/// several, the first in UTF-16 order. An `ERR_INTERNAL` of a step is the
/// error of the whole request.
pub fn evaluate_steps(
    request: &FormulaEvaluateStepsRequest,
    work: &mut Work,
) -> Outcome<Evaluated> {
    let mut values: BTreeMap<String, Exact> = BTreeMap::new();
    for (name, value) in &request.values {
        let exact = convert::exact(value, work)
            .map_err(|error| real_error(&error, &field_path("input.values", name)))?;
        values.insert(name.clone(), exact);
    }
    let mut done: BTreeMap<String, Exact> = BTreeMap::new();
    let mut failed: BTreeSet<String> = BTreeSet::new();
    let mut spent = false;
    let mut outcomes = Vec::with_capacity(request.steps.len());
    for (position, step) in request.steps.iter().enumerate() {
        let path = field_path(&index_path("input.steps", position), "formula");
        // Once the budget is spent a step is not read at all: it fails with
        // `ERR_WORK_EXCEEDED` and enters the input fingerprint with its text
        // (PROTOCOL 8.1), so the rest of a worksheet costs nothing.
        let parsed = if spent {
            Err(ProtocolError::new(
                ErrorCode::WorkExceeded,
                &path,
                Params::new(),
            ))
        } else {
            parse(&step.formula, &request.limits, &path, work)
        };
        let normal_form = parsed
            .as_ref()
            .ok()
            .map(|formula| formula.normal_form().to_owned());
        let outcome = match &parsed {
            Err(error) => Err(error.clone()),
            Ok(formula) => {
                let scope = Scope {
                    values: &values,
                    steps: &done,
                };
                run_step(formula, &scope, &failed, &path, work)
            }
        };
        let outcome = match outcome {
            Ok((value, text)) => {
                done.insert(step.name.clone(), value);
                Ok(text)
            }
            Err(error) => {
                if error.code == ErrorCode::Internal {
                    return Err(error);
                }
                spent = spent || error.code == ErrorCode::WorkExceeded;
                failed.insert(step.name.clone());
                Err(error)
            }
        };
        outcomes.push(StepOutcome {
            name: step.name.clone(),
            normal_form,
            outcome,
        });
    }
    Ok(Evaluated {
        normal_form: None,
        diagnostics: Vec::new(),
        body: ResultBody::FormulaEvaluateSteps(FormulaEvaluateStepsResult { steps: outcomes }),
    })
}
