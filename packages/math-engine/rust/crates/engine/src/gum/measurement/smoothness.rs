//! The walks of the formula's tree (`variablesInAst`,
//! `nonSmoothFunctionsInAst`), the scopes a subtree is evaluated in
//! (`getNumberScopeForAst`, `getDecimalScopeForAst`), and the two checks that
//! a model can be linearized: `assertGumFormulaSmoothness` and
//! `assertSmoothDomains` with `evaluateDomainArgument`.
//!
//! The reference recurses; these walks keep their stacks on the heap and
//! visit in its order. A tree reaching them is the compiled formula's (at
//! most `maxAstDepth` deep) or a derivative of it.

use std::collections::{BTreeMap, BTreeSet};

use super::{ResolvedQuantity, decimal_backend, number_backend, numeric_input_to_number};
use crate::details;
use crate::elementary;
use crate::engine::options::NormalizedCalculationEngineOptions;
use crate::errors::{EngineError, ErrorCode, Failure, make_error};
use crate::evaluator::evaluate::evaluate_ast;
use crate::formula::compiled::CompiledFormula;
use crate::js;
use crate::numeric::NumericMode;
use crate::numeric::decimal::DeterministicDecimal;
use crate::numeric::types::NumericBackend;
use crate::parser::ast::{FormulaAstNode, SafeFunction};
use crate::value::JsValue;

/// `NON_SMOOTH_FUNCTIONS`.
const NON_SMOOTH_FUNCTIONS: [SafeFunction; 7] = [
    SafeFunction::Abs,
    SafeFunction::Floor,
    SafeFunction::Ceil,
    SafeFunction::Round,
    SafeFunction::Min,
    SafeFunction::Max,
    SafeFunction::IfZero,
];

/// Every node of the tree (order does not matter to the callers, which build
/// sets).
fn for_each_node<'a>(ast: &'a FormulaAstNode, mut visit: impl FnMut(&'a FormulaAstNode)) {
    let mut pending = vec![ast];
    while let Some(node) = pending.pop() {
        visit(node);
        match node {
            FormulaAstNode::NumberLiteral { .. } | FormulaAstNode::Variable { .. } => {}
            FormulaAstNode::UnaryExpression { argument, .. } => pending.push(argument),
            FormulaAstNode::BinaryExpression { left, right, .. } => {
                pending.push(left);
                pending.push(right);
            }
            FormulaAstNode::CallExpression { args, .. } => pending.extend(args.iter()),
        }
    }
}

/// `variablesInAst(ast)`: the names of the variables the tree reads.
pub(super) fn variables_in_ast(ast: &FormulaAstNode) -> BTreeSet<&str> {
    let mut variables = BTreeSet::new();
    for_each_node(ast, |node| {
        if let FormulaAstNode::Variable { name } = node {
            variables.insert(name.as_str());
        }
    });
    variables
}

/// `[...nonSmoothFunctionsInAst(ast)].sort()`: the names of the non-smooth
/// functions the tree calls, each once, sorted by UTF-16 code units.
pub(super) fn non_smooth_functions_in_ast(ast: &FormulaAstNode) -> Vec<&'static str> {
    let mut functions: Vec<&'static str> = Vec::new();
    for_each_node(ast, |node| {
        if let FormulaAstNode::CallExpression { function_name, .. } = node
            && NON_SMOOTH_FUNCTIONS.contains(function_name)
            && !functions.contains(&function_name.as_str())
        {
            functions.push(function_name.as_str());
        }
    });
    js::sort_strings(&mut functions);
    functions
}

/// `getNumberScopeForAst(ast, quantities, options)`: the estimates of the
/// variables the tree reads, as doubles that must be safe for double
/// arithmetic, in the order of the quantities (the first that is not fails).
pub(super) fn number_scope_for_ast(
    ast: &FormulaAstNode,
    quantities: &[ResolvedQuantity],
    options: &NormalizedCalculationEngineOptions,
) -> Result<BTreeMap<String, f64>, EngineError> {
    let required = variables_in_ast(ast);
    let mut scope = BTreeMap::new();
    for quantity in quantities {
        if required.contains(quantity.symbol.as_str()) {
            let value = numeric_input_to_number(
                &quantity.estimate_input,
                &format!("{}.estimate", quantity.symbol),
                options,
                true,
            )?;
            scope.insert(quantity.symbol.clone(), value);
        }
    }
    Ok(scope)
}

/// `getDecimalScopeForAst(ast, quantities, options)`: the estimates of the
/// variables the tree reads, parsed exactly (one exact value each), in the
/// order of the quantities.
pub(super) fn decimal_scope_for_ast(
    ast: &FormulaAstNode,
    quantities: &[ResolvedQuantity],
    options: &NormalizedCalculationEngineOptions,
) -> Result<BTreeMap<String, DeterministicDecimal>, Failure> {
    let required = variables_in_ast(ast);
    let backend = decimal_backend(options);
    let mut scope = BTreeMap::new();
    for quantity in quantities {
        if required.contains(quantity.symbol.as_str()) {
            let value = backend.from_input(
                &quantity.estimate_input,
                &format!("{}.estimate", quantity.symbol),
            )?;
            scope.insert(quantity.symbol.clone(), value);
        }
    }
    Ok(scope)
}

/// `assertGumFormulaSmoothness(input, formula, quantities)`: a formula with a
/// non-smooth function is accepted only with the flag set and an explicit
/// sensitivity for every quantity it reads.
pub(super) fn assert_gum_formula_smoothness(
    allow_non_smooth_with_explicit_sensitivities: bool,
    formula: &CompiledFormula,
    quantities: &[ResolvedQuantity],
) -> Result<(), EngineError> {
    let non_smooth = non_smooth_functions_in_ast(formula.ast());
    if non_smooth.is_empty() {
        return Ok(());
    }
    let missing: Vec<&str> = quantities
        .iter()
        .filter(|quantity| {
            formula.variables().contains(&quantity.symbol)
                && quantity.sensitivity_coefficient.is_none()
        })
        .map(|quantity| quantity.symbol.as_str())
        .collect();
    if allow_non_smooth_with_explicit_sensitivities && missing.is_empty() {
        return Ok(());
    }
    Err(make_error(
        ErrorCode::NonDifferentiableModel,
        "GUM uncertainty propagation requires a differentiable model unless explicit sensitivities are supplied and explicitly allowed.",
        Some(details! {
            "functions" => JsValue::string_array(&non_smooth),
            "variablesMissingExplicitSensitivity" => JsValue::string_array(&missing),
            "suggestedRemediation" => "Provide sensitivityCoefficient for all variables affected by non-smooth functions and set allowNonSmoothWithExplicitSensitivities: true, or replace the model with a differentiable approximation.",
        }),
    ))
}

/// `evaluateDomainArgument(ast, quantities, options)`: the subtree evaluated
/// in the mode's backend (exactly in decimal mode, so an `if_zero`
/// discriminator follows the branch the nominal evaluation takes), then as a
/// double.
fn evaluate_domain_argument(
    ast: &FormulaAstNode,
    quantities: &[ResolvedQuantity],
    options: &NormalizedCalculationEngineOptions,
) -> Result<f64, Failure> {
    match options.numeric_mode {
        NumericMode::Decimal => {
            let backend = decimal_backend(options);
            let scope = decimal_scope_for_ast(ast, quantities, options)?;
            backend.to_number(&evaluate_ast(ast, &scope, &backend)?)
        }
        NumericMode::Number => {
            let backend = number_backend(options);
            let scope = number_scope_for_ast(ast, quantities, options)?;
            backend.to_number(&evaluate_ast(ast, &scope, &backend)?)
        }
    }
}

/// The functions whose argument's domain is checked.
fn has_checked_domain(function: SafeFunction) -> bool {
    matches!(
        function,
        SafeFunction::Sqrt
            | SafeFunction::Log
            | SafeFunction::Log10
            | SafeFunction::Asin
            | SafeFunction::Acos
            | SafeFunction::Tan
    )
}

fn domain_error(message: String, value: f64) -> Failure {
    make_error(
        ErrorCode::DomainError,
        message,
        Some(details! { "value" => value }),
    )
    .into()
}

/// The domain check of one call, on its first argument's value.
fn check_domain(function: SafeFunction, value: f64) -> Result<(), Failure> {
    let name = function.as_str();
    match function {
        SafeFunction::Sqrt if value < 0.0 => Err(domain_error(
            "sqrt domain requires x >= 0.".to_owned(),
            value,
        )),
        SafeFunction::Log | SafeFunction::Log10 if value <= 0.0 => Err(domain_error(
            format!("{name} domain requires x > 0."),
            value,
        )),
        SafeFunction::Asin | SafeFunction::Acos if !(-1.0..=1.0).contains(&value) => Err(
            domain_error(format!("{name} domain requires -1 <= x <= 1."), value),
        ),
        // `Math.cos` is the runtime's: the engine's own port of libm's here.
        SafeFunction::Tan if elementary::cos(value).abs() < 1e-12 => Err(domain_error(
            "tan argument is too close to a pole for GUM linearization.".to_owned(),
            value,
        )),
        _ => Ok(()),
    }
}

/// The work of [`assert_smooth_domains`]'s walk.
enum Step<'a> {
    Visit(&'a FormulaAstNode),
    /// The arguments of the call have been visited: check its first one.
    Check(SafeFunction, &'a FormulaAstNode),
    /// The discriminator of an `if_zero` has been visited: evaluate it and
    /// visit the branch taken.
    Branch(&'a [FormulaAstNode]),
}

/// `assertSmoothDomains(ast, quantities, options)`. A call's arguments are
/// visited first, left to right, then its own domain is checked; `if_zero`
/// (with its three arguments) visits its discriminator, evaluates it, and
/// visits only the branch the evaluation takes.
pub(super) fn assert_smooth_domains(
    ast: &FormulaAstNode,
    quantities: &[ResolvedQuantity],
    options: &NormalizedCalculationEngineOptions,
) -> Result<(), Failure> {
    let mut steps = vec![Step::Visit(ast)];
    while let Some(step) = steps.pop() {
        match step {
            Step::Visit(node) => match node {
                FormulaAstNode::CallExpression {
                    function_name: SafeFunction::IfZero,
                    args,
                } if args.len() == 3 => {
                    if let Some(discriminator) = args.first() {
                        steps.push(Step::Branch(args));
                        steps.push(Step::Visit(discriminator));
                    }
                }
                FormulaAstNode::CallExpression {
                    function_name,
                    args,
                } => {
                    if let Some(first) = args.first()
                        && has_checked_domain(*function_name)
                    {
                        steps.push(Step::Check(*function_name, first));
                    }
                    steps.extend(args.iter().rev().map(Step::Visit));
                }
                FormulaAstNode::UnaryExpression { argument, .. } => {
                    steps.push(Step::Visit(argument));
                }
                FormulaAstNode::BinaryExpression { left, right, .. } => {
                    steps.push(Step::Visit(right));
                    steps.push(Step::Visit(left));
                }
                FormulaAstNode::NumberLiteral { .. } | FormulaAstNode::Variable { .. } => {}
            },
            Step::Check(function, argument) => {
                let value = evaluate_domain_argument(argument, quantities, options)?;
                check_domain(function, value)?;
            }
            Step::Branch(args) => {
                let Some(discriminator) = args.first() else {
                    continue;
                };
                let value = evaluate_domain_argument(discriminator, quantities, options)?;
                let branch = if value == 0.0 {
                    args.get(1)
                } else {
                    args.get(2)
                };
                if let Some(branch) = branch {
                    steps.push(Step::Visit(branch));
                }
            }
        }
    }
    Ok(())
}
