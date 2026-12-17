//! Expected values come from the reference under tsx (Node 26.13.1), by
//! `validateAst` and `parseFormula` with `mergeFormulaLimits(...)`. The wire
//! cases of `api/syntax/reference_cases.jsonl` cover the shapes of malformed
//! trees one by one, limit by limit; the tests here are those that need the
//! typed tree, a hostile size, or the answer `unmodelled` (a trees on which the
//! reference throws a `TypeError`, which no case can record).

#![allow(
    clippy::arithmetic_side_effects,
    reason = "test code: counters and repeat counts over small ranges"
)]

use super::*;
use crate::parser::options::DEFAULT_FORMULA_LIMITS;
use crate::parser::parser::parse_formula;
use crate::value::tjson;

fn big_limits(update: impl FnOnce(&mut FormulaLimits)) -> FormulaLimits {
    let mut limits = DEFAULT_FORMULA_LIMITS;
    limits.max_expression_length = 100_000.0;
    update(&mut limits);
    limits
}

fn on_a_big_stack<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> T {
    std::thread::Builder::new()
        .stack_size(crate::api::DEEPEST_REQUEST_STACK)
        .spawn(work)
        .unwrap()
        .join()
        .unwrap()
}

fn render(result: &Result<AstValidationResult, Failure>) -> String {
    match result {
        Ok(result) => tjson::encode_to_string(&result.to_js()),
        Err(Failure::Engine(error)) => format!(
            "{} {} {}",
            error.code.as_str(),
            error.message,
            error
                .details
                .as_ref()
                .map_or(String::new(), |details| tjson::encode_to_string(
                    &JsValue::object(details.clone())
                ))
        ),
        Err(Failure::Unmodelled(unmodelled)) => format!("unmodelled: {}", unmodelled.reason),
    }
}

fn unmodelled(source: &str) -> bool {
    let value = tjson::decode_text(source).unwrap();
    matches!(
        validate_ast_value(
            &value,
            &DEFAULT_FORMULA_LIMITS,
            &AstValidationOptions::default()
        ),
        Err(Failure::Unmodelled(_))
    )
}

#[test]
fn a_parsed_tree_and_the_value_it_is_written_as_are_validated_alike() {
    let expressions = [
        "x",
        "1",
        "-x",
        "a+b*c-a",
        "a*b-c/d",
        "x^2",
        "x^12",
        "x^13",
        "x^-13",
        "x^--13",
        "x^(13)",
        "x^(1+12)",
        "x^1e1",
        "x^1e2",
        "2^3^4",
        "min(a, b, c)",
        "sqrt(x)",
        "if_zero(a, b, c)",
        "student_t_inverse_2t(0.05, 5)",
        "abs(x^13)+a",
        "b+a+B+_+A+a1+a_",
        "1e12+1e-12",
        "123456789012345678901234567890",
    ];
    let variants = [
        (DEFAULT_FORMULA_LIMITS, AstValidationOptions::default()),
        (
            FormulaLimits {
                max_exponent_magnitude: 5.0,
                ..DEFAULT_FORMULA_LIMITS
            },
            AstValidationOptions::default(),
        ),
        (
            FormulaLimits {
                max_exponent_magnitude: 0.0,
                max_ast_nodes: 4.0,
                ..DEFAULT_FORMULA_LIMITS
            },
            AstValidationOptions::default(),
        ),
        (
            FormulaLimits {
                max_ast_depth: 2.0,
                ..DEFAULT_FORMULA_LIMITS
            },
            AstValidationOptions::allowing(&["a", "b", "c", "x"]),
        ),
        (
            FormulaLimits {
                max_identifier_length: 1.0,
                max_number_literal_length: 3.0,
                max_significant_digits: Some(2.0),
                ..DEFAULT_FORMULA_LIMITS
            },
            AstValidationOptions::allowing::<&str>(&[]),
        ),
    ];
    let parse_limits = big_limits(|limits| limits.max_exponent_magnitude = 100_000.0);
    for text in expressions {
        let tree = parse_formula(text, &parse_limits).unwrap();
        let written = tree.to_js().unwrap();
        for (limits, options) in &variants {
            let typed = validate_ast(&tree, limits, options);
            let dynamic = validate_ast_value(&written, limits, options);
            assert_eq!(render(&typed), render(&dynamic), "{text}");
        }
    }
}

#[test]
fn the_result_counts_nodes_and_depth_and_sorts_the_variables_by_utf16_units() {
    let tree = parse_formula("b+a+B+_+A+a1+a_", &DEFAULT_FORMULA_LIMITS).unwrap();
    let result = validate_ast(
        &tree,
        &DEFAULT_FORMULA_LIMITS,
        &AstValidationOptions::default(),
    )
    .unwrap();
    assert_eq!(result.variables, ["A", "B", "_", "a", "a1", "a_", "b"]);
    assert_eq!(result.node_count, 13);
    assert_eq!(result.depth, 7);
    assert_eq!(
        tjson::encode_to_string(&result.to_js()),
        r#"{"nodeCount":13,"depth":7,"variables":["A","B","_","a","a1","a_","b"]}"#
    );
}

#[test]
fn a_chain_deeper_than_the_limit_is_refused_wherever_the_walk_stops() {
    on_a_big_stack(|| {
        let chain = format!("x{}", "+x".repeat(49_999));
        let tree = parse_formula(&chain, &big_limits(|_| {})).unwrap();
        let options = AstValidationOptions::default();
        let refused = validate_ast(&tree, &DEFAULT_FORMULA_LIMITS, &options);
        assert_eq!(
            render(&refused),
            r#"ERR_AST_TOO_DEEP Formula AST exceeds the configured depth limit. {"maxAstDepth":256}"#
        );
        let nodes_first = FormulaLimits {
            max_ast_nodes: 100.0,
            ..DEFAULT_FORMULA_LIMITS
        };
        assert_eq!(
            render(&validate_ast(&tree, &nodes_first, &options)),
            r#"ERR_AST_TOO_LARGE Formula AST exceeds the configured node limit. {"maxAstNodes":100}"#
        );
        let huge = big_limits(|limits| {
            limits.max_ast_depth = 1e9;
            limits.max_ast_nodes = 1e9;
        });
        assert!(
            matches!(
                validate_ast(&tree, &huge, &options),
                Err(Failure::Unmodelled(_))
            ),
            "the reference overflows its stack on this tree"
        );
    });
}

#[test]
fn the_walk_follows_the_tree_to_the_depth_it_models_and_no_further() {
    on_a_big_stack(|| {
        let huge = big_limits(|limits| {
            limits.max_ast_depth = 1e9;
            limits.max_ast_nodes = 1e9;
        });
        let options = AstValidationOptions::default();
        let chain = |terms: usize| format!("x{}", "+x".repeat(terms - 1));
        let at = parse_formula(&chain(MAX_VISIT_DEPTH), &huge).unwrap();
        let result = validate_ast(&at, &huge, &options).unwrap();
        assert_eq!(result.depth, MAX_VISIT_DEPTH);
        assert_eq!(result.node_count, 2 * MAX_VISIT_DEPTH - 1);
        let beyond = parse_formula(&chain(MAX_VISIT_DEPTH + 1), &huge).unwrap();
        assert!(matches!(
            validate_ast(&beyond, &huge, &options),
            Err(Failure::Unmodelled(_))
        ));
        let wide = format!("min({}x)", "x,".repeat(499));
        let tree = parse_formula(&wide, &big_limits(|_| {})).unwrap();
        assert_eq!(
            render(&validate_ast(&tree, &DEFAULT_FORMULA_LIMITS, &options)),
            r#"{"nodeCount":501,"depth":2,"variables":["x"]}"#
        );
    });
}

#[test]
fn many_distinct_variables_are_collected_once_each() {
    let text = (0..2900)
        .map(|i| format!("v{i}"))
        .collect::<Vec<_>>()
        .join("+");
    on_a_big_stack(move || {
        let tree = parse_formula(&text, &big_limits(|_| {})).unwrap();
        let limits = big_limits(|limits| {
            limits.max_ast_depth = 5000.0;
            limits.max_ast_nodes = 100_000.0;
        });
        let result = validate_ast(&tree, &limits, &AstValidationOptions::default()).unwrap();
        assert_eq!(result.variables.len(), 2900);
        assert_eq!(result.node_count, 5799);
        assert_eq!(result.variables.first().map(String::as_str), Some("v0"));
        assert_eq!(result.variables.get(1).map(String::as_str), Some("v1"));
        assert_eq!(result.variables.get(2).map(String::as_str), Some("v10"));
    });
}

#[test]
fn a_node_the_reference_would_throw_a_type_error_on_is_unmodelled_after_the_errors_before_it() {
    let literal = |raw: &str| format!(r#"{{"kind":"NumberLiteral","raw":{raw}}}"#);
    let power = |right: &str| {
        format!(
            r#"{{"kind":"BinaryExpression","operator":"^","left":{{"kind":"Variable","name":"x"}},"right":{right}}}"#
        )
    };
    for source in [
        power(&literal("null")),
        literal("null"),
        literal(r#"{"$js":"undefined"}"#),
        r#"{"kind":"NumberLiteral"}"#.to_owned(),
        r#"{"kind":"Variable"}"#.to_owned(),
        r#"{"kind":"Variable","name":null}"#.to_owned(),
        r#"{"kind":"Variable","name":{"toString":1}}"#.to_owned(),
        r#"{"kind":"Variable","name":{"$js":"symbol"}}"#.to_owned(),
        r#"{"kind":"UnaryExpression","operator":"-"}"#.to_owned(),
        r#"{"kind":"BinaryExpression","operator":"+","left":{"kind":"Variable","name":"a"}}"#
            .to_owned(),
        r#"{"kind":"BinaryExpression","operator":"^","left":{"kind":"Variable","name":"a"}}"#
            .to_owned(),
        r#"{"kind":"CallExpression","functionName":"min","args":[null]}"#.to_owned(),
        r#"{"kind":"CallExpression","functionName":"min","args":[{"$js":"hole"}]}"#.to_owned(),
        r#"{"kind":"CallExpression","functionName":"foo","args":[]}"#.to_owned(),
        r#"{"kind":"CallExpression","functionName":"prototype","args":[]}"#.to_owned(),
        r#"{"kind":"CallExpression","functionName":5,"args":[]}"#.to_owned(),
        r#"{"kind":"CallExpression","args":[]}"#.to_owned(),
        r#"{"kind":"CallExpression","functionName":"abs"}"#.to_owned(),
        r#"{"kind":"CallExpression","functionName":"abs","args":{}}"#.to_owned(),
        r#"{"kind":"CallExpression","functionName":"abs","args":5}"#.to_owned(),
        r#"{"kind":"CallExpression","functionName":"abs","args":{"$js":"object","tag":"Date"}}"#
            .to_owned(),
        r#"null"#.to_owned(),
        r#"{"$js":"undefined"}"#.to_owned(),
        r#"{"kind":{"$js":"accessor"},"name":"x"}"#.to_owned(),
        r#"{"kind":"Variable","name":{"$js":"accessor"}}"#.to_owned(),
        r#"{"kind":"NumberLiteral","raw":"1","extra":{"$js":"accessor"}}"#.to_owned(),
    ] {
        let expected = !source.contains(r#""extra""#);
        assert_eq!(unmodelled(&source), expected, "{source}");
    }
}

#[test]
fn what_the_reference_checks_before_it_throws_is_still_thrown() {
    let check = |source: &str, limits: &FormulaLimits| {
        let value = tjson::decode_text(source).unwrap();
        render(&validate_ast_value(
            &value,
            limits,
            &AstValidationOptions::default(),
        ))
    };
    let one_node = FormulaLimits {
        max_ast_nodes: 1.0,
        ..DEFAULT_FORMULA_LIMITS
    };
    let one_level = FormulaLimits {
        max_ast_depth: 1.0,
        ..DEFAULT_FORMULA_LIMITS
    };
    let unary_without_argument = r#"{"kind":"UnaryExpression","operator":"-"}"#;
    assert!(
        check(unary_without_argument, &DEFAULT_FORMULA_LIMITS).starts_with("unmodelled: "),
        "no limit is exceeded: the missing argument is reached"
    );
    assert_eq!(
        check(unary_without_argument, &one_node),
        r#"ERR_AST_TOO_LARGE Formula AST exceeds the configured node limit. {"maxAstNodes":1}"#
    );
    assert_eq!(
        check(unary_without_argument, &one_level),
        r#"ERR_AST_TOO_DEEP Formula AST exceeds the configured depth limit. {"maxAstDepth":1}"#
    );
}

#[test]
fn the_arguments_of_a_call_given_as_a_string_are_visited_by_code_unit() {
    let check = |source: &str| {
        let value = tjson::decode_text(source).unwrap();
        render(&validate_ast_value(
            &value,
            &DEFAULT_FORMULA_LIMITS,
            &AstValidationOptions::default(),
        ))
    };
    assert_eq!(
        check(r#"{"kind":"CallExpression","functionName":"abs","args":"a"}"#),
        r#"ERR_UNSUPPORTED_SYNTAX Unsupported AST node. {"node":"a"}"#
    );
    assert_eq!(
        check(r#"{"kind":"CallExpression","functionName":"abs","args":"ab"}"#),
        r#"ERR_INVALID_FUNCTION_ARITY Function arity is invalid. {"functionName":"abs","expectedMin":1,"expectedMax":1,"actual":2}"#
    );
    assert_eq!(
        check(r#"{"kind":"CallExpression","functionName":"abs","args":"é"}"#),
        r#"ERR_UNSUPPORTED_SYNTAX Unsupported AST node. {"node":"é"}"#
    );
    assert!(
        check(r#"{"kind":"CallExpression","functionName":"abs","args":"😀"}"#)
            .starts_with("ERR_INVALID_FUNCTION_ARITY")
    );
    assert!(
        check(r#"{"kind":"CallExpression","functionName":"min","args":"😀"}"#)
            .starts_with("unmodelled: ")
    );
    assert_eq!(
        check(r#"{"kind":"CallExpression","functionName":"abs","args":{"length":3}}"#),
        r#"ERR_INVALID_FUNCTION_ARITY Function arity is invalid. {"functionName":"abs","expectedMin":1,"expectedMax":1,"actual":3}"#
    );
    assert_eq!(
        check(
            r#"{"kind":"CallExpression","functionName":"min","args":{"$js":"object","tag":"Map"}}"#
        ),
        r#"{"nodeCount":1,"depth":1,"variables":[]}"#
    );
}

#[test]
fn an_allowed_variables_that_is_not_a_set_fails_only_at_the_first_variable() {
    let options = AstValidationOptions {
        allowed_variables: AllowedVariables::Unusable,
    };
    let number = tjson::decode_text(r#"{"kind":"NumberLiteral","raw":"1"}"#).unwrap();
    assert!(validate_ast_value(&number, &DEFAULT_FORMULA_LIMITS, &options).is_ok());
    let variable = tjson::decode_text(r#"{"kind":"Variable","name":"x"}"#).unwrap();
    assert!(matches!(
        validate_ast_value(&variable, &DEFAULT_FORMULA_LIMITS, &options),
        Err(Failure::Unmodelled(_))
    ));
    let invalid = tjson::decode_text(r#"{"kind":"Variable","name":"1x"}"#).unwrap();
    assert!(matches!(
        validate_ast_value(&invalid, &DEFAULT_FORMULA_LIMITS, &options),
        Err(Failure::Engine(error)) if error.code == ErrorCode::InvalidIdentifier
    ));
}

#[test]
fn a_power_whose_exponent_is_a_literal_is_checked_before_either_operand() {
    let source = r#"{"kind":"BinaryExpression","operator":"^","left":{"kind":"Variable","name":"1bad"},"right":{"kind":"UnaryExpression","operator":"-","argument":{"kind":"NumberLiteral","raw":"13"}}}"#;
    let value = tjson::decode_text(source).unwrap();
    assert_eq!(
        render(&validate_ast_value(
            &value,
            &DEFAULT_FORMULA_LIMITS,
            &AstValidationOptions::default()
        )),
        r#"ERR_EXPONENT_TOO_LARGE Power exponent exceeds the configured limit. {"exponent":-13,"maxExponentMagnitude":12}"#
    );
    let nan = r#"{"kind":"BinaryExpression","operator":"^","left":{"kind":"Variable","name":"x"},"right":{"kind":"NumberLiteral","raw":"abc"}}"#;
    let value = tjson::decode_text(nan).unwrap();
    assert_eq!(
        render(&validate_ast_value(
            &value,
            &DEFAULT_FORMULA_LIMITS,
            &AstValidationOptions::default()
        )),
        r#"ERR_EXPONENT_TOO_LARGE Power exponent exceeds the configured limit. {"exponent":{"$js":"NaN"},"maxExponentMagnitude":12}"#
    );
}
