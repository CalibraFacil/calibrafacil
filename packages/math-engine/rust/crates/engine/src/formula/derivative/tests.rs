use super::*;
use crate::numeric::decimal::{MAX_ARITHMETIC_WORK, arithmetic_work_spent, with_arithmetic_budget};
use crate::parser::options::DEFAULT_FORMULA_LIMITS;
use crate::parser::parser::parse_formula;
use std::collections::BTreeMap;

fn tree(text: &str) -> FormulaAstNode {
    parse_formula(text, &DEFAULT_FORMULA_LIMITS).unwrap()
}

/// `exponentMinusOne` keeps the double difference for a literal the exact
/// parser refuses, but a spent work budget is thrown on: the power rule's
/// three constructions (parse, `of(1n)`, `sub`) are charged where the
/// reference charges them.
#[test]
fn a_spent_budget_is_thrown_on() {
    let outcome = with_arithmetic_budget(|| {
        while arithmetic_work_spent().unwrap() < MAX_ARITHMETIC_WORK - 2 {
            DeterministicDecimal::zero().unwrap();
        }
        symbolic_derivative(&tree("x^1.1"), "x")
    });
    let Err(Failure::Engine(error)) = outcome else {
        panic!("the power rule ran past the budget");
    };
    assert_eq!(error.code, ErrorCode::ArithmeticWorkExceeded);

    let with_three_left = with_arithmetic_budget(|| {
        while arithmetic_work_spent().unwrap() < MAX_ARITHMETIC_WORK - 3 {
            DeterministicDecimal::zero().unwrap();
        }
        symbolic_derivative(&tree("x^1.1"), "x")
    });
    assert!(matches!(with_three_left, Ok(Some(_))));
}

/// The derivative's tree: `1.1 * x^0.1` (tsx), the exponent lowered on the
/// exact value, not on the double (`0.10000000000000009`).
#[test]
fn the_power_rule_lowers_the_exact_exponent() {
    let derivative = symbolic_derivative(&tree("x^1.1"), "x").unwrap().unwrap();
    assert_eq!(
        derivative,
        Node::BinaryExpression {
            operator: BinaryOperator::Multiply,
            left: Box::new(num_text("1.1".to_owned())),
            right: Box::new(Node::BinaryExpression {
                operator: BinaryOperator::Power,
                left: Box::new(Node::Variable {
                    name: "x".to_owned()
                }),
                right: Box::new(num_text("0.1".to_owned())),
            }),
        }
    );
}

/// The numerical derivative falls back to the central difference when a
/// point of the stencil fails (sqrt below zero at x - 2h), and fails when the
/// central difference does.
#[test]
fn the_stencil_falls_back_to_the_central_difference() {
    let estimates: BTreeMap<String, f64> = BTreeMap::from([("x".to_owned(), 1e-6)]);
    let options = NumericalDerivativeOptions {
        max_exponent_magnitude: 12.0,
        decimal_precision: 16.0,
        relative_step: None,
        step: Some(6e-7),
    };
    let central = numerical_derivative(&tree("sqrt(x)"), "x", &estimates, &options).unwrap();
    let (x0, h) = (1e-6f64, 6e-7f64);
    let expected = ((x0 + h).sqrt() - (x0 + -h).sqrt()) / (2.0 * h);
    assert_eq!(central.to_bits(), expected.to_bits());
    let too_wide = NumericalDerivativeOptions {
        step: Some(2e-6),
        ..options
    };
    assert!(matches!(
        numerical_derivative(&tree("sqrt(x)"), "x", &estimates, &too_wide),
        Err(Failure::Engine(_))
    ));
}

/// No tree exhausts the stack. The derivative accepts a tree up to
/// `MAX_TREE_DEPTH` levels (cloning a subtree that deep, on the stack the
/// wire's calls run on) and refuses a deeper one, as unmodelled, before
/// building anything; the numerical derivative evaluates any depth.
#[test]
fn a_tree_of_any_depth_is_safe() {
    let outcome = std::thread::Builder::new()
        .stack_size(crate::api::DEEPEST_REQUEST_STACK)
        .spawn(|| {
            let signs = |levels: usize| {
                let mut node = Node::Variable {
                    name: "x".to_owned(),
                };
                for _ in 0..levels {
                    node = Node::UnaryExpression {
                        operator: UnaryOperator::Minus,
                        argument: Box::new(node),
                    };
                }
                node
            };
            let product = |levels: usize| Node::BinaryExpression {
                operator: BinaryOperator::Multiply,
                left: Box::new(Node::Variable {
                    name: "x".to_owned(),
                }),
                right: Box::new(signs(levels)),
            };
            let at_limit = symbolic_derivative(&product(MAX_TREE_DEPTH - 2), "x")
                .unwrap()
                .is_some();
            let past = matches!(
                symbolic_derivative(&product(MAX_TREE_DEPTH - 1), "x"),
                Err(Failure::Unmodelled(_))
            );
            let far = matches!(
                symbolic_derivative(&signs(100_000), "y"),
                Err(Failure::Unmodelled(_))
            );
            let estimates: BTreeMap<String, f64> = BTreeMap::from([("x".to_owned(), 2.0)]);
            let numerical = numerical_derivative(
                &signs(100_001),
                "x",
                &estimates,
                &NumericalDerivativeOptions {
                    max_exponent_magnitude: 12.0,
                    decimal_precision: 16.0,
                    relative_step: None,
                    step: Some(0.5),
                },
            )
            .unwrap();
            (at_limit, past, far, numerical)
        })
        .unwrap()
        .join()
        .unwrap();
    assert_eq!((outcome.0, outcome.1, outcome.2), (true, true, true));
    assert_eq!(outcome.3.to_bits(), (-1f64).to_bits());
}
