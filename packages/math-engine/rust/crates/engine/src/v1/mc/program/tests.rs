//! Tests of the compiled model: every function of the grammar, the failure
//! semantics, lazy `if_zero`, constant folding, a differential test against a
//! tree-walking oracle on generated formulas, and formulas deeper than the
//! call stack could follow.

use super::*;
use crate::numeric::number_text::parse_number;
use crate::parser::options::{DEFAULT_FORMULA_LIMITS, FormulaLimits};
use crate::parser::parser::parse_formula;

fn parse(text: &str) -> FormulaAstNode {
    parse_formula(text, &DEFAULT_FORMULA_LIMITS)
        .unwrap_or_else(|_| panic!("does not parse: {text}"))
}

fn symbols(names: &[&str]) -> Vec<String> {
    names.iter().map(|name| (*name).to_owned()).collect()
}

fn compile(text: &str, names: &[&str]) -> Program {
    Program::compile(&parse(text), &symbols(names)).unwrap()
}

fn value(text: &str, names: &[&str], inputs: &[f64]) -> f64 {
    compile(text, names).evaluate(inputs).unwrap()
}

fn failure(text: &str, names: &[&str], inputs: &[f64]) -> TrialFailure {
    match compile(text, names).evaluate(inputs) {
        Err(Fault::Trial(failure)) => failure,
        other => panic!("{text} at {inputs:?}: expected a failure, got {other:?}"),
    }
}

#[test]
fn arithmetic_and_precedence() {
    assert_eq!(value("1 + 2 * 3", &[], &[]), 7.0);
    assert_eq!(value("(1 + 2) * 3", &[], &[]), 9.0);
    assert_eq!(value("-2 ^ 2", &[], &[]), -4.0);
    assert_eq!(value("2 ^ 3 ^ 2", &[], &[]), 512.0);
    assert_eq!(value("10 - 4 - 3", &[], &[]), 3.0);
    assert_eq!(value("100 / 10 / 5", &[], &[]), 2.0);
    assert_eq!(value("+x - -y", &["x", "y"], &[3.0, 4.0]), 7.0);
    assert_eq!(value("x ^ 0", &["x"], &[0.0]), 1.0);
    assert_eq!(value("x ^ 3", &["x"], &[-2.0]), -8.0);
    assert_eq!(
        value("0.1 + 0.2", &[], &[]).to_bits(),
        (0.1_f64 + 0.2).to_bits()
    );
    assert_eq!(value("1.5e-7 * 2", &[], &[]), 3e-7);
}

#[test]
fn every_function_of_the_grammar() {
    let x = 0.3_f64;
    let pairs: [(&str, f64); 14] = [
        ("sqrt(x)", x.sqrt()),
        ("abs(0 - x)", x),
        ("sin(x)", elementary::sin(x)),
        ("cos(x)", elementary::cos(x)),
        ("tan(x)", elementary::tan(x)),
        ("asin(x)", elementary::asin(x)),
        ("acos(x)", elementary::acos(x)),
        ("atan(x)", elementary::atan(x)),
        ("log(x)", elementary::log(x)),
        ("log10(x)", elementary::log10(x)),
        ("exp(x)", elementary::exp(x)),
        ("floor(x - 1)", -1.0),
        ("ceil(x)", 1.0),
        ("round(x)", 0.0),
    ];
    for (text, expected) in pairs {
        assert_eq!(
            value(text, &["x"], &[x]).to_bits(),
            expected.to_bits(),
            "{text}"
        );
    }
    assert_eq!(value("max(1, 5, 3)", &[], &[]), 5.0);
    assert_eq!(value("min(4, 2, 9, -1)", &[], &[]), -1.0);
    assert_eq!(value("min(7)", &[], &[]), 7.0);
    assert_eq!(value("max(x, 2)", &["x"], &[3.5]), 3.5);
    assert_eq!(value("min(x, y, 2)", &["x", "y"], &[3.5, 1.5]), 1.5);
    assert_eq!(value("if_zero(x, 10, 20)", &["x"], &[0.0]), 10.0);
    assert_eq!(value("if_zero(x, 10, 20)", &["x"], &[-0.0]), 10.0);
    assert_eq!(value("if_zero(x, 10, 20)", &["x"], &[1e-300]), 20.0);
    let t = value("student_t_inverse_2t(0.05, 5)", &[], &[]);
    assert!((t - 2.570_581_835_636_314).abs() < 1e-9, "{t}");
    let truncated = value("student_t_inverse_2t(0.05, x)", &["x"], &[5.9]);
    assert_eq!(
        truncated.to_bits(),
        t.to_bits(),
        "nu = 5.9 is truncated to 5"
    );
    let cauchy = value("student_t_inverse_2t(0.05, x)", &["x"], &[1.99]);
    assert!((cauchy - 12.706_204_736_432_095).abs() < 1e-8, "{cauchy}");
    assert_eq!(
        failure("student_t_inverse_2t(0.05, x)", &["x"], &[0.99]).kind,
        FailureKind::Domain
    );
    let infinite_like = value("student_t_inverse_2t(0.05, 1000000)", &[], &[]);
    assert!((infinite_like - 1.959_964).abs() < 1e-3);
}

#[test]
fn round_is_floor_of_x_plus_one_half_exactly() {
    for (x, expected) in [
        (2.5, 3.0),
        (-2.5, -2.0),
        (0.5, 1.0),
        (-0.5, 0.0),
        (0.499_999_999_999_999_94, 0.0),
        (1.5, 2.0),
        (-1.5, -1.0),
        (4_503_599_627_370_497.0, 4_503_599_627_370_497.0),
    ] {
        assert_eq!(value("round(x)", &["x"], &[x]), expected, "round({x})");
    }
}

#[test]
fn division_by_zero_domain_errors_and_overflow_are_failures_not_nans() {
    use FailureKind::{DivisionByZero, Domain, NonFinite};
    for (text, input, kind, site) in [
        ("1 / x", 0.0, DivisionByZero, "/"),
        ("0 / x", 0.0, DivisionByZero, "/"),
        ("x ^ -1", 0.0, DivisionByZero, "^"),
        ("sqrt(x)", -1.0, Domain, "sqrt"),
        ("log(x)", 0.0, Domain, "log"),
        ("log(x)", -2.0, Domain, "log"),
        ("log10(x)", -2.0, Domain, "log10"),
        ("asin(x)", 1.5, Domain, "asin"),
        ("acos(x)", -1.0000001, Domain, "acos"),
        ("x ^ 0.5", -4.0, Domain, "^"),
        ("x ^ (1 / 3)", -8.0, Domain, "^"),
        ("exp(x)", 1000.0, NonFinite, "exp"),
        ("x * x", 1e200, NonFinite, "*"),
        ("x + x", f64::MAX, NonFinite, "+"),
        ("x ^ 400", 10.0, NonFinite, "^"),
        (
            "student_t_inverse_2t(x, 5)",
            1.5,
            Domain,
            "student_t_inverse_2t",
        ),
        (
            "student_t_inverse_2t(x, 5)",
            0.0,
            Domain,
            "student_t_inverse_2t",
        ),
        (
            "student_t_inverse_2t(0.05, x)",
            0.0,
            Domain,
            "student_t_inverse_2t",
        ),
    ] {
        let got = failure(text, &["x"], &[input]);
        assert_eq!((got.kind, got.site), (kind, site), "{text} at {input}");
    }
    assert_eq!(
        value("asin(x)", &["x"], &[1.0]),
        std::f64::consts::FRAC_PI_2
    );
    assert_eq!(value("log(x)", &["x"], &[1.0]), 0.0);
    assert_eq!(value("sqrt(x)", &["x"], &[0.0]), 0.0);
    assert_eq!(value("0 ^ x", &["x"], &[2.0]), 0.0);
    assert_eq!(value("0 ^ x", &["x"], &[0.0]), 1.0);
}

#[test]
fn a_failure_cannot_be_absorbed_by_a_later_operation() {
    assert_eq!(
        failure("atan(1 / x)", &["x"], &[0.0]).kind,
        FailureKind::DivisionByZero
    );
    assert_eq!(
        failure("0 * (1 / x)", &["x"], &[0.0]).kind,
        FailureKind::DivisionByZero
    );
    assert_eq!(
        failure("min(1, 1 / x)", &["x"], &[0.0]).kind,
        FailureKind::DivisionByZero
    );
    assert_eq!(
        failure("exp(0 - exp(x))", &["x"], &[1000.0]).kind,
        FailureKind::NonFinite
    );
}

#[test]
fn if_zero_runs_only_the_branch_it_takes() {
    let program = compile("if_zero(x, 1, 1 / x)", &["x"]);
    assert_eq!(program.evaluate(&[0.0]).unwrap(), 1.0);
    assert_eq!(program.evaluate(&[4.0]).unwrap(), 0.25);
    let other = compile("if_zero(x, log(y), sqrt(y))", &["x", "y"]);
    assert_eq!(other.evaluate(&[0.0, 1.0]).unwrap(), 0.0);
    assert_eq!(other.evaluate(&[1.0, 9.0]).unwrap(), 3.0);
    assert!(other.evaluate(&[0.0, -9.0]).is_err());
    assert!(other.evaluate(&[1.0, -9.0]).is_err());
    let nested = compile(
        "if_zero(x, if_zero(y, 1, 2), if_zero(y, 3, 1 / y))",
        &["x", "y"],
    );
    assert_eq!(nested.evaluate(&[0.0, 0.0]).unwrap(), 1.0);
    assert_eq!(nested.evaluate(&[0.0, 5.0]).unwrap(), 2.0);
    assert_eq!(nested.evaluate(&[7.0, 0.0]).unwrap(), 3.0);
    assert_eq!(nested.evaluate(&[7.0, 4.0]).unwrap(), 0.25);
    let in_arithmetic = compile("2 * if_zero(x - 1, y, 1 / (x - 1)) + 1", &["x", "y"]);
    assert_eq!(in_arithmetic.evaluate(&[1.0, 5.0]).unwrap(), 11.0);
    assert_eq!(in_arithmetic.evaluate(&[3.0, 5.0]).unwrap(), 2.0);
}

#[test]
fn constant_branches_are_decided_when_the_program_is_built() {
    assert_eq!(value("if_zero(0, 5, 1 / 0)", &[], &[]), 5.0);
    assert_eq!(value("if_zero(1, 1 / 0, 6)", &[], &[]), 6.0);
    assert_eq!(compile("if_zero(0, 5, 1 / 0)", &[]).instruction_count(), 0);
    let failing = compile("if_zero(1, 5, 1 / 0)", &[]);
    assert_eq!(
        failing.evaluate(&[]),
        Err(Fault::Trial(TrialFailure {
            kind: FailureKind::DivisionByZero,
            site: "/"
        }))
    );
    let untaken = compile("if_zero(x, 1, sqrt(0 - 4))", &["x"]);
    assert_eq!(untaken.evaluate(&[0.0]).unwrap(), 1.0);
    assert!(untaken.evaluate(&[1.0]).is_err());
}

#[test]
fn constants_are_folded_and_the_quantile_is_computed_once() {
    let program = compile(
        "student_t_inverse_2t(0.05, 6) * x + sqrt(2) * y",
        &["x", "y"],
    );
    assert_eq!(program.instruction_count(), 3);
    let folded = compile("1 + 2 * 3 - sqrt(16) / 2", &[]);
    assert_eq!(folded.instruction_count(), 0);
    assert_eq!(folded.evaluate(&[]).unwrap(), 5.0);
}

#[test]
fn a_register_file_is_reusable_after_a_failed_trial() {
    let program = compile("if_zero(x, 1, 1 / x) + sqrt(y)", &["x", "y"]);
    let mut registers = program.registers();
    let mut run = |x: f64, y: f64| {
        registers[0] = x;
        registers[1] = y;
        program.run(&mut registers, &mut 0)
    };
    assert_eq!(run(2.0, 16.0), Ok(4.5));
    assert!(run(2.0, -1.0).is_err());
    assert!(matches!(run(0.0, -1.0), Err(Fault::Trial(_))));
    assert_eq!(run(0.0, 4.0), Ok(3.0));
    assert_eq!(run(4.0, 4.0), Ok(2.25));
}

#[derive(Debug)]
enum Tree {
    Number(f64),
    Variable(&'static str),
    Call(Function, Vec<Tree>),
    Binary(BinaryOp, Box<Tree>, Box<Tree>),
}

impl OwnedNode for Tree {
    fn node_view(&self) -> NodeView<'_, &Tree> {
        match self {
            Tree::Number(value) => NodeView::Number(Number::Binary64(*value)),
            Tree::Variable(name) => NodeView::Variable(name),
            Tree::Call(function, arguments) => {
                NodeView::Call(*function, arguments.iter().collect())
            }
            Tree::Binary(operator, left, right) => NodeView::Binary(*operator, left, right),
        }
    }
}

#[test]
fn pi_is_the_nearest_double_to_pi_and_takes_no_arguments() {
    let pi = Tree::Call(Function::Pi, vec![]);
    let program = Program::compile(&pi, &[]).unwrap();
    assert_eq!(program.evaluate(&[]).unwrap().to_bits(), PI.to_bits());
    let circle = Tree::Binary(
        BinaryOp::Multiply,
        Box::new(Tree::Variable("r")),
        Box::new(Tree::Binary(
            BinaryOp::Multiply,
            Box::new(Tree::Variable("r")),
            Box::new(Tree::Call(Function::Pi, vec![])),
        )),
    );
    let area = Program::compile(&circle, &symbols(&["r"])).unwrap();
    assert_eq!(area.evaluate(&[2.0]).unwrap(), 2.0 * (2.0 * PI));
    let bad = Tree::Call(Function::Pi, vec![Tree::Number(1.0)]);
    assert!(matches!(
        Program::compile(&bad, &[]),
        Err(McError::InvalidFormula { .. })
    ));
}

#[test]
fn malformed_trees_are_errors() {
    for tree in [
        Tree::Call(Function::Sqrt, vec![]),
        Tree::Call(Function::Sqrt, vec![Tree::Number(1.0), Tree::Number(2.0)]),
        Tree::Call(Function::IfZero, vec![Tree::Number(1.0), Tree::Number(2.0)]),
        Tree::Call(Function::Min, vec![]),
        Tree::Call(Function::StudentTInverse2t, vec![Tree::Number(0.1)]),
    ] {
        assert!(
            matches!(
                Program::compile(&tree, &[]),
                Err(McError::InvalidFormula { .. })
            ),
            "{tree:?}"
        );
    }
    assert!(matches!(
        Program::compile(&Tree::Variable("q"), &symbols(&["x"])),
        Err(McError::UnknownSymbol { name }) if name == "q"
    ));
    let overflowing = parse_formula("1e999", &DEFAULT_FORMULA_LIMITS);
    if let Ok(tree) = overflowing {
        assert!(matches!(
            Program::compile(&tree, &[]),
            Err(McError::InvalidFormula { .. })
        ));
    }
}

#[test]
fn the_variable_registers_and_the_referenced_flags() {
    let program = compile("b * b + 1", &["a", "b", "c"]);
    assert_eq!(program.input_count(), 3);
    assert!(!program.references(0) && program.references(1) && !program.references(2));
    assert!(!program.references(99));
    assert_eq!(program.evaluate(&[100.0, 3.0, 100.0]).unwrap(), 10.0);
}

/// A long chain of operators: the tree is as deep as the formula is long, and
/// neither the compiler nor the run may recurse on it.
#[test]
fn a_formula_far_deeper_than_the_call_stack_compiles_and_runs() {
    let limits = FormulaLimits {
        max_expression_length: 1.0e9,
        max_ast_depth: 1.0e9,
        max_ast_nodes: 1.0e9,
        ..DEFAULT_FORMULA_LIMITS
    };
    let terms = 20_000;
    let text = vec!["x"; terms].join(" + ");
    let tree = parse_formula(&text, &limits).unwrap();
    let program = Program::compile(&tree, &symbols(&["x"])).unwrap();
    assert_eq!(program.instruction_count(), terms.saturating_sub(1));
    assert_eq!(program.evaluate(&[0.5]).unwrap(), 10_000.0);
}

#[test]
fn a_formula_with_too_many_nodes_is_refused() {
    let limits = FormulaLimits {
        max_expression_length: 1.0e9,
        max_ast_depth: 1.0e9,
        max_ast_nodes: 1.0e9,
        ..DEFAULT_FORMULA_LIMITS
    };
    let text = vec!["x"; MAX_NODES].join(" + ");
    let tree = parse_formula(&text, &limits).unwrap();
    assert!(matches!(
        Program::compile(&tree, &symbols(&["x"])),
        Err(McError::InvalidFormula { .. })
    ));
}

/// The oracle: a recursive evaluation of the tree that shares only the scalar
/// operations (`apply_unary`, `apply_binary`, the four arithmetic functions)
/// with the compiler, and none of its folding, register allocation or jumps.
fn oracle(node: &FormulaAstNode, names: &[&str], inputs: &[f64]) -> Result<f64, TrialFailure> {
    match node {
        FormulaAstNode::NumberLiteral { raw } => Ok(parse_number(raw)),
        FormulaAstNode::Variable { name } => {
            let index = names
                .iter()
                .position(|candidate| candidate == name)
                .unwrap();
            Ok(inputs[index])
        }
        FormulaAstNode::UnaryExpression { operator, argument } => {
            let inner = oracle(argument, names, inputs)?;
            Ok(match operator {
                UnaryOperator::Minus => -inner,
                UnaryOperator::Plus => inner,
            })
        }
        FormulaAstNode::BinaryExpression {
            operator,
            left,
            right,
        } => {
            let a = oracle(left, names, inputs)?;
            let b = oracle(right, names, inputs)?;
            match operator {
                BinaryOperator::Add => add(a, b),
                BinaryOperator::Subtract => subtract(a, b),
                BinaryOperator::Multiply => multiply(a, b),
                BinaryOperator::Divide => divide(a, b),
                BinaryOperator::Power => apply_binary(BinaryFn::Power, a, b, &mut 0),
            }
        }
        FormulaAstNode::CallExpression {
            function_name,
            args,
        } => {
            let function: Function = (*function_name).into();
            if function == Function::IfZero {
                let test = oracle(&args[0], names, inputs)?;
                return oracle(&args[if test == 0.0 { 1 } else { 2 }], names, inputs);
            }
            let mut values = Vec::new();
            for argument in args {
                values.push(oracle(argument, names, inputs)?);
            }
            match function {
                Function::Min => values
                    .iter()
                    .skip(1)
                    .try_fold(values[0], |a, b| apply_binary(BinaryFn::Min, a, *b, &mut 0)),
                Function::Max => values
                    .iter()
                    .skip(1)
                    .try_fold(values[0], |a, b| apply_binary(BinaryFn::Max, a, *b, &mut 0)),
                Function::StudentTInverse2t => {
                    apply_binary(BinaryFn::StudentTInverse2t, values[0], values[1], &mut 0)
                }
                other => apply_unary(unary_function_of(other).unwrap(), values[0], &mut 0),
            }
        }
    }
}

struct Lcg(u64);

impl Lcg {
    fn next(&mut self) -> u64 {
        self.0 = self
            .0
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        self.0 >> 33
    }

    fn below(&mut self, bound: u64) -> u64 {
        self.next().checked_rem(bound).unwrap_or(0)
    }

    fn pick<'a, T>(&mut self, choices: &'a [T]) -> &'a T {
        let index = self.below(u64::try_from(choices.len()).unwrap());
        &choices[usize::try_from(index).unwrap()]
    }
}

fn generate(rng: &mut Lcg, depth: u32) -> String {
    const LITERALS: [&str; 9] = ["0", "1", "2", "0.5", "3.25", "10", "0.1", "7", "1e-3"];
    const UNARY: [&str; 12] = [
        "sqrt", "abs", "sin", "cos", "tan", "asin", "acos", "atan", "log", "exp", "floor", "round",
    ];
    let leaf = depth == 0 || rng.below(5) == 0;
    if leaf {
        return if rng.below(3) == 0 {
            (*rng.pick(&LITERALS)).to_owned()
        } else {
            format!("x{}", rng.below(4))
        };
    }
    let inner = depth.saturating_sub(1);
    match rng.below(9) {
        0..=2 => {
            let operator = *rng.pick(&["+", "-", "*", "/", "^"]);
            format!(
                "({} {operator} {})",
                generate(rng, inner),
                generate(rng, inner)
            )
        }
        3 => format!("-({})", generate(rng, inner)),
        4 | 5 => {
            let function = *rng.pick(&UNARY);
            format!("{function}({})", generate(rng, inner))
        }
        6 => {
            let function = *rng.pick(&["min", "max"]);
            format!(
                "{function}({}, {}, {})",
                generate(rng, inner),
                generate(rng, inner),
                generate(rng, inner)
            )
        }
        7 => format!(
            "if_zero({}, {}, {})",
            generate(rng, inner),
            generate(rng, inner),
            generate(rng, inner)
        ),
        _ => format!(
            "student_t_inverse_2t(abs({}) / 8, 1 + abs({}))",
            generate(rng, inner),
            generate(rng, inner)
        ),
    }
}

#[test]
fn the_compiled_program_agrees_with_the_oracle_on_generated_formulas() {
    const POINTS: [f64; 10] = [0.0, 1.0, -1.0, 2.0, 0.5, -0.5, 3.0, 10.0, -7.5, 0.1];
    let names = ["x0", "x1", "x2", "x3"];
    let mut rng = Lcg(2025);
    let (mut agreed, mut both_failed, mut folded_constant) = (0, 0, 0);
    for formula_index in 0..3000 {
        let text = generate(&mut rng, 4);
        let tree = parse(&text);
        let program = Program::compile(&tree, &symbols(&names)).unwrap();
        if program.instruction_count() == 0 {
            folded_constant += 1;
        }
        for _ in 0..6 {
            let inputs: Vec<f64> = (0..4).map(|_| *rng.pick(&POINTS)).collect();
            let expected = oracle(&tree, &names, &inputs);
            let got = program.evaluate(&inputs);
            match (expected, got) {
                (Ok(a), Ok(b)) => {
                    assert_eq!(
                        a.to_bits(),
                        b.to_bits(),
                        "#{formula_index} {text} at {inputs:?}"
                    );
                    agreed += 1;
                }
                (Err(_), Err(Fault::Trial(_))) => both_failed += 1,
                (a, b) => {
                    panic!("#{formula_index} {text} at {inputs:?}: oracle {a:?}, program {b:?}")
                }
            }
        }
    }
    eprintln!(
        "{agreed} agreeing values, {both_failed} agreeing failures, {folded_constant} formulas folded to constants"
    );
    assert!(agreed > 3000 && both_failed > 1000);
}
