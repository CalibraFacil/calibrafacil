use super::*;
use crate::numeric::backend::{DecimalBackend, NumberBackend};
use crate::numeric::decimal::DeterministicDecimal;
use crate::parser::options::DEFAULT_FORMULA_LIMITS;
use crate::parser::parser::parse_formula;

fn tree(text: &str) -> FormulaAstNode {
    parse_formula(text, &DEFAULT_FORMULA_LIMITS).unwrap()
}

/// `-(-(…x…))`, `levels` signs deep, built without recursion.
fn signs(levels: usize) -> FormulaAstNode {
    let mut node = FormulaAstNode::Variable {
        name: "x".to_owned(),
    };
    for _ in 0..levels {
        node = FormulaAstNode::UnaryExpression {
            operator: UnaryOperator::Minus,
            argument: Box::new(node),
        };
    }
    node
}

/// `if_zero` evaluates only the branch it takes, in both backends: the other
/// divides by zero (tsx: 1 and 2).
#[test]
fn if_zero_leaves_the_other_branch_alone() {
    let number = NumberBackend::with_default_limits(16.0, 12.0);
    let scope: BTreeMap<String, f64> = BTreeMap::from([("x".to_owned(), 0.0)]);
    let value = evaluate_ast(&tree("if_zero(x, 1, 1/x)"), &scope, &number).unwrap();
    assert_eq!(value.to_bits(), 1f64.to_bits());
    let value = evaluate_ast(&tree("if_zero(x + 1, 1/x, 2)"), &scope, &number).unwrap();
    assert_eq!(value.to_bits(), 2f64.to_bits());

    let decimal = DecimalBackend::with_default_limits(16.0, 12.0);
    let scope = BTreeMap::from([("x".to_owned(), DeterministicDecimal::zero().unwrap())]);
    let value = evaluate_ast(&tree("if_zero(x, 1, 1/x)"), &scope, &decimal).unwrap();
    assert_eq!(value, DeterministicDecimal::one().unwrap());
}

/// A variable the scope does not have: the reference's error, with the
/// identifier only.
#[test]
fn a_missing_variable() {
    let number = NumberBackend::with_default_limits(16.0, 12.0);
    let scope: BTreeMap<String, f64> = BTreeMap::new();
    let Err(Failure::Engine(error)) = evaluate_ast(&tree("y + 1"), &scope, &number) else {
        panic!("a missing variable was evaluated");
    };
    assert_eq!(error.code, ErrorCode::MissingInput);
    assert_eq!(
        error.message,
        "Formula input is missing a required variable."
    );
    assert_eq!(
        error.detail("identifier").and_then(|v| v.as_str()),
        Some("y")
    );
    assert_eq!(error.details.map(|details| details.len()), Some(1));
}

/// No tree exhausts the stack: the walk keeps its work on the heap, so a
/// chain of 100 000 signs (which no validated formula has) is evaluated on a
/// test thread's default stack, in both backends.
#[test]
fn a_tree_of_any_depth_is_safe() {
    let number = NumberBackend::with_default_limits(16.0, 12.0);
    let decimal = DecimalBackend::with_default_limits(16.0, 12.0);
    let numbers: BTreeMap<String, f64> = BTreeMap::from([("x".to_owned(), 3.0)]);
    let exact = BTreeMap::from([(
        "x".to_owned(),
        DeterministicDecimal::parse_str("3", "x", &Default::default()).unwrap(),
    )]);
    let odd = signs(100_001);
    assert_eq!(
        evaluate_ast(&odd, &numbers, &number).unwrap().to_bits(),
        (-3f64).to_bits()
    );
    let even = signs(100_000);
    assert_eq!(
        evaluate_ast(&even, &exact, &decimal)
            .unwrap()
            .to_number()
            .unwrap()
            .to_bits(),
        3f64.to_bits()
    );
    let wide = tree(&format!("min({})", vec!["x"; 400].join(", ")));
    assert_eq!(
        evaluate_ast(&wide, &numbers, &number).unwrap().to_bits(),
        3f64.to_bits()
    );
}
