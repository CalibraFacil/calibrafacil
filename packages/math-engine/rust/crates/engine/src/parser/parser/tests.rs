//! Expected values come from the reference under tsx (Node 26.13.1), by
//! `parseFormula` with `mergeFormulaLimits(...)`: a printer of the tree as an
//! S-expression (`neg`/`pos` for the unary signs) for the precedence table, the
//! error of each nesting path at each depth, and the hostile inputs.

#![allow(
    clippy::arithmetic_side_effects,
    reason = "test code: counters and repeat counts over small ranges"
)]

use super::*;
use crate::parser::ast::FormulaAstNode as N;
use crate::parser::options::DEFAULT_FORMULA_LIMITS;
use crate::value::tjson;

fn limits(update: impl FnOnce(&mut FormulaLimits)) -> FormulaLimits {
    let mut limits = DEFAULT_FORMULA_LIMITS;
    update(&mut limits);
    limits
}

fn depth(max: f64) -> FormulaLimits {
    limits(|limits| limits.max_ast_depth = max)
}

fn big(update: impl FnOnce(&mut FormulaLimits)) -> FormulaLimits {
    limits(|limits| {
        limits.max_expression_length = 100_000.0;
        update(limits);
    })
}

fn on_a_big_stack<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> T {
    std::thread::Builder::new()
        .stack_size(crate::api::DEEPEST_REQUEST_STACK)
        .spawn(work)
        .unwrap()
        .join()
        .unwrap()
}

fn sexpr(root: &N) -> String {
    let mut out = String::new();
    let mut stack: Vec<Result<&N, &'static str>> = vec![Ok(root)];
    while let Some(item) = stack.pop() {
        let node = match item {
            Ok(node) => node,
            Err(text) => {
                out.push_str(text);
                continue;
            }
        };
        match node {
            N::NumberLiteral { raw } => out.push_str(raw),
            N::Variable { name } => out.push_str(name),
            N::UnaryExpression { operator, argument } => {
                out.push_str(if *operator == UnaryOperator::Minus {
                    "(neg "
                } else {
                    "(pos "
                });
                stack.push(Err(")"));
                stack.push(Ok(argument));
            }
            N::BinaryExpression {
                operator,
                left,
                right,
            } => {
                out.push('(');
                out.push_str(operator.as_str());
                out.push(' ');
                stack.push(Err(")"));
                stack.push(Ok(right));
                stack.push(Err(" "));
                stack.push(Ok(left));
            }
            N::CallExpression {
                function_name,
                args,
            } => {
                out.push('(');
                out.push_str(function_name.as_str());
                stack.push(Err(")"));
                for arg in args.iter().rev() {
                    stack.push(Ok(arg));
                    stack.push(Err(" "));
                }
            }
        }
    }
    out
}

fn parse(text: &str) -> Result<N, Failure> {
    parse_formula(text, &DEFAULT_FORMULA_LIMITS)
}

fn error_text(failure: &Failure) -> String {
    match failure {
        Failure::Engine(error) => format!(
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
        Failure::Unmodelled(unmodelled) => format!("unmodelled: {}", unmodelled.reason),
    }
}

#[test]
fn precedence_and_associativity() {
    let table = [
        ("-2^2", "(neg (^ 2 2))"),
        ("2^-2", "(^ 2 (neg 2))"),
        ("2^3^2", "(^ 2 (^ 3 2))"),
        ("a-b-c", "(- (- a b) c)"),
        ("a/b/c", "(/ (/ a b) c)"),
        ("a+b*c", "(+ a (* b c))"),
        ("a*b+c", "(+ (* a b) c)"),
        ("-a*b", "(* (neg a) b)"),
        ("-a^b", "(neg (^ a b))"),
        ("a^b*c", "(* (^ a b) c)"),
        ("a*b^c", "(* a (^ b c))"),
        ("--x", "(neg (neg x))"),
        ("+-x", "(pos (neg x))"),
        ("-+-x", "(neg (pos (neg x)))"),
        ("2^-3^2", "(^ 2 (neg (^ 3 2)))"),
        ("(a+b)*c", "(* (+ a b) c)"),
        ("a*-b", "(* a (neg b))"),
        ("a--b", "(- a (neg b))"),
        ("a^-b^c", "(^ a (neg (^ b c)))"),
        ("a-b+c-d", "(- (+ (- a b) c) d)"),
        ("a*b/c*d", "(* (/ (* a b) c) d)"),
        ("-(a+b)", "(neg (+ a b))"),
        ("x^2^3^4", "(^ x (^ 2 (^ 3 4)))"),
        ("(x^2)^3", "(^ (^ x 2) 3)"),
        ("min(a, -b^2, c)", "(min a (neg (^ b 2)) c)"),
        ("abs(-x)+abs(y)", "(+ (abs (neg x)) (abs y))"),
        ("a^(b^c)", "(^ a (^ b c))"),
        ("(a)", "a"),
        ("((a))", "a"),
        ("1e3*2E-3", "(* 1e3 2E-3)"),
        ("- 2 ^ 2", "(neg (^ 2 2))"),
        ("2 ^ - 2", "(^ 2 (neg 2))"),
        ("-x^-y", "(neg (^ x (neg y)))"),
        ("a/-b/c", "(/ (/ a (neg b)) c)"),
    ];
    for (text, expected) in table {
        assert_eq!(sexpr(&parse(text).unwrap()), expected, "{text}");
    }
}

#[test]
fn the_tree_is_written_as_the_reference_writes_it() {
    let tree = parse("min(a, -b^2)").unwrap();
    assert_eq!(
        tjson::encode_to_string(&tree.to_js().unwrap()),
        r#"{"kind":"CallExpression","functionName":"min","args":[{"kind":"Variable","name":"a"},{"kind":"UnaryExpression","operator":"-","argument":{"kind":"BinaryExpression","operator":"^","left":{"kind":"Variable","name":"b"},"right":{"kind":"NumberLiteral","raw":"2"}}}]}"#
    );
}

#[test]
fn every_parse_error_with_its_details() {
    let table = [
        (
            "a b",
            r#"ERR_PARSE_ERROR Unexpected token after end of expression. {"token":"b","position":2}"#,
        ),
        (
            "a)",
            r#"ERR_PARSE_ERROR Unexpected token after end of expression. {"token":")","position":1}"#,
        ),
        (
            "(",
            r#"ERR_PARSE_ERROR Expected a number, variable, function call, or parenthesized expression. {"token":"","position":1}"#,
        ),
        (
            "sqrt(",
            r#"ERR_PARSE_ERROR Expected a number, variable, function call, or parenthesized expression. {"token":"","position":5}"#,
        ),
        (
            "sqrt(1",
            r#"ERR_PARSE_ERROR Unexpected token. {"expectedType":"paren","expectedValue":")","actualType":"eof","actualValue":"","position":6}"#,
        ),
        (
            "sqrt(1 2)",
            r#"ERR_PARSE_ERROR Unexpected token. {"expectedType":"paren","expectedValue":")","actualType":"number","actualValue":"2","position":7}"#,
        ),
        (
            "",
            r#"ERR_PARSE_ERROR Expected a number, variable, function call, or parenthesized expression. {"token":"","position":0}"#,
        ),
        (
            "1 +",
            r#"ERR_PARSE_ERROR Expected a number, variable, function call, or parenthesized expression. {"token":"","position":3}"#,
        ),
        (
            "*",
            r#"ERR_PARSE_ERROR Expected a number, variable, function call, or parenthesized expression. {"token":"*","position":0}"#,
        ),
        (
            "min(1,",
            r#"ERR_PARSE_ERROR Expected a number, variable, function call, or parenthesized expression. {"token":"","position":6}"#,
        ),
        (
            "abs(,)",
            r#"ERR_PARSE_ERROR Expected a number, variable, function call, or parenthesized expression. {"token":",","position":4}"#,
        ),
        (
            "foo(1)",
            r#"ERR_UNKNOWN_FUNCTION Function is not in the allowed function whitelist. {"functionName":"foo","position":0}"#,
        ),
        (
            "max()",
            r#"ERR_INVALID_FUNCTION_ARITY Function arity is invalid. {"functionName":"max","expectedMin":1,"expectedMax":null,"actual":0}"#,
        ),
        (
            "student_t_inverse_2t(1)",
            r#"ERR_INVALID_FUNCTION_ARITY Function arity is invalid. {"functionName":"student_t_inverse_2t","expectedMin":2,"expectedMax":2,"actual":1}"#,
        ),
        (
            "if_zero(1,2,3,4)",
            r#"ERR_INVALID_FUNCTION_ARITY Function arity is invalid. {"functionName":"if_zero","expectedMin":3,"expectedMax":3,"actual":4}"#,
        ),
    ];
    for (text, expected) in table {
        assert_eq!(error_text(&parse(text).unwrap_err()), expected, "{text}");
    }
}

#[test]
fn a_name_that_is_a_function_but_is_not_called_is_a_variable() {
    assert_eq!(sexpr(&parse("sqrt").unwrap()), "sqrt");
    assert_eq!(sexpr(&parse("sqrt + abs").unwrap()), "(+ sqrt abs)");
    assert_eq!(
        error_text(&parse("sqrt (1) (2)").unwrap_err()),
        r#"ERR_PARSE_ERROR Unexpected token after end of expression. {"token":"(","position":9}"#
    );
}

fn nesting(path: &str, levels: usize) -> String {
    match path {
        "parens" => format!("{}x{}", "(".repeat(levels), ")".repeat(levels)),
        "unary" => format!("{}x", "-".repeat(levels)),
        "power" => format!("{}x", "x^".repeat(levels)),
        "powerUnary" => format!("{}x", "x^-".repeat(levels)),
        "call" => format!("{}x{}", "abs(".repeat(levels), ")".repeat(levels)),
        "args" => format!("{}x, y{}", "min(".repeat(levels), ")".repeat(levels)),
        other => panic!("no path {other}"),
    }
}

#[test]
fn nesting_at_maxastdepth_through_each_recursive_path() {
    // For `maxAstDepth` 1, 2 and 3 and `levels` one below, at and one above
    // it: `ok`, or the position of the error, as the reference gives them.
    let table: [(&str, &str); 6] = [
        (
            "parens",
            "d1k0:ok d1k1:ok d1k2:@1 d2k1:ok d2k2:ok d2k3:@2 d3k2:ok d3k3:ok d3k4:@3",
        ),
        (
            "unary",
            "d1k0:ok d1k1:ok d1k2:@1 d2k1:ok d2k2:ok d2k3:@2 d3k2:ok d3k3:ok d3k4:@3",
        ),
        (
            "power",
            "d1k0:ok d1k1:ok d1k2:@3 d2k1:ok d2k2:ok d2k3:@5 d3k2:ok d3k3:ok d3k4:@7",
        ),
        (
            "powerUnary",
            "d1k0:ok d1k1:@2 d1k2:@2 d2k1:ok d2k2:@4 d2k3:@4 d3k2:@5 d3k3:@5 d3k4:@5",
        ),
        (
            "call",
            "d1k0:ok d1k1:ok d1k2:@7 d2k1:ok d2k2:ok d2k3:@11 d3k2:ok d3k3:ok d3k4:@15",
        ),
        (
            "args",
            "d1k0:parse d1k1:ok d1k2:@7 d2k1:ok d2k2:ok d2k3:@11 d3k2:ok d3k3:ok d3k4:@15",
        ),
    ];
    for (path, expected) in table {
        let mut ours = Vec::new();
        for max in 1..=3usize {
            let limit = js::usize_to_f64(max);
            for levels in [max - 1, max, max + 1] {
                let result = parse_formula(&nesting(path, levels), &depth(limit));
                let verdict = match result {
                    Ok(_) => "ok".to_owned(),
                    Err(Failure::Engine(error)) if error.code == ErrorCode::AstTooDeep => {
                        let position = error
                            .detail("position")
                            .and_then(JsValue::as_number)
                            .unwrap();
                        assert_eq!(
                            error.detail("maxAstDepth").and_then(JsValue::as_number),
                            Some(limit)
                        );
                        format!("@{position}")
                    }
                    Err(Failure::Engine(_)) => "parse".to_owned(),
                    Err(other) => panic!("{other:?}"),
                };
                ours.push(format!("d{max}k{levels}:{verdict}"));
            }
        }
        assert_eq!(ours.join(" "), expected, "{path}");
    }
}

#[test]
fn a_depth_that_is_not_a_positive_integer_is_compared_as_a_number() {
    for (limit, text, fails) in [
        (0.0, "x+y", false),
        (0.0, "(x)", true),
        (-1.0, "(x)", true),
        (f64::NAN, "((((x))))", false),
        (f64::INFINITY, "((((x))))", false),
        (1.5, "((x))", true),
        (1.5, "(x)", false),
        (2.0, "((x))", false),
    ] {
        assert_eq!(
            parse_formula(text, &depth(limit)).is_err(),
            fails,
            "{text} under {limit}"
        );
    }
}

#[test]
fn the_default_depth_and_the_option_cap_at_their_boundaries() {
    on_a_big_stack(|| {
        for path in ["parens", "unary", "power", "call", "args"] {
            assert!(
                parse_formula(&nesting(path, 256), &DEFAULT_FORMULA_LIMITS).is_ok(),
                "{path} 256"
            );
            let error = parse_formula(&nesting(path, 257), &DEFAULT_FORMULA_LIMITS).unwrap_err();
            assert!(
                matches!(&error, Failure::Engine(e) if e.code == ErrorCode::AstTooDeep),
                "{path} 257"
            );
            let option_cap = big(|limits| limits.max_ast_depth = 500.0);
            assert!(
                parse_formula(&nesting(path, 500), &option_cap).is_ok(),
                "{path} 500"
            );
            let error = parse_formula(&nesting(path, 501), &option_cap).unwrap_err();
            assert!(
                matches!(&error, Failure::Engine(e) if e.code == ErrorCode::AstTooDeep),
                "{path} 501"
            );
        }
    });
}

#[test]
fn a_chain_of_one_precedence_is_a_deep_tree_that_only_the_validator_refuses() {
    on_a_big_stack(|| {
        let chain = format!("x{}", "+x".repeat(49_999));
        let tree = parse_formula(&chain, &big(|_| {})).unwrap();
        let mut levels = 0usize;
        let mut node = &tree;
        while let N::BinaryExpression { left, .. } = node {
            levels += 1;
            node = left;
        }
        assert_eq!(levels, 49_999);
        let product = format!("x{}", "*x".repeat(49_999));
        assert!(parse_formula(&product, &big(|_| {})).is_ok());
    });
}

#[test]
fn hostile_input_of_a_hundred_thousand_characters() {
    on_a_big_stack(|| {
        let text = |failure: Result<N, Failure>| error_text(&failure.unwrap_err());
        let parens = format!("{}x", "(".repeat(99_999));
        assert_eq!(
            text(parse_formula(
                &parens,
                &big(|limits| limits.max_ast_depth = 500.0)
            )),
            r#"ERR_AST_TOO_DEEP Expression nesting exceeds the configured maximum depth. {"maxAstDepth":500,"position":500}"#
        );
        assert_eq!(
            text(parse_formula(&parens, &big(|_| {}))),
            r#"ERR_AST_TOO_DEEP Expression nesting exceeds the configured maximum depth. {"maxAstDepth":256,"position":256}"#
        );
        let unary = format!("{}x", "-".repeat(99_999));
        assert_eq!(
            text(parse_formula(&unary, &big(|_| {}))),
            r#"ERR_AST_TOO_DEEP Expression nesting exceeds the configured maximum depth. {"maxAstDepth":256,"position":256}"#
        );
        assert_eq!(
            text(parse_formula(
                &unary,
                &big(|limits| limits.max_ast_depth = 500.0)
            )),
            r#"ERR_AST_TOO_DEEP Expression nesting exceeds the configured maximum depth. {"maxAstDepth":500,"position":500}"#
        );
        let power = format!("{}x", "x^".repeat(49_999));
        assert_eq!(
            text(parse_formula(&power, &big(|_| {}))),
            r#"ERR_AST_TOO_DEEP Expression nesting exceeds the configured maximum depth. {"maxAstDepth":256,"position":513}"#
        );
        assert_eq!(
            text(parse_formula(
                &power,
                &big(|limits| limits.max_ast_depth = 500.0)
            )),
            r#"ERR_AST_TOO_DEEP Expression nesting exceeds the configured maximum depth. {"maxAstDepth":500,"position":1001}"#
        );
        let call = format!("{}x", "abs(".repeat(24_999));
        assert_eq!(
            text(parse_formula(&call, &big(|_| {}))),
            r#"ERR_AST_TOO_DEEP Expression nesting exceeds the configured maximum depth. {"maxAstDepth":256,"position":1027}"#
        );
        assert_eq!(
            text(parse_formula(
                &call,
                &big(|limits| limits.max_ast_depth = 500.0)
            )),
            r#"ERR_AST_TOO_DEEP Expression nesting exceeds the configured maximum depth. {"maxAstDepth":500,"position":2003}"#
        );
        let too_many_arguments = format!("min({}x)", "x,".repeat(49_999));
        assert_eq!(
            text(parse_formula(&too_many_arguments, &big(|_| {}))),
            r#"ERR_EXPRESSION_TOO_LONG Formula exceeds the configured expression length limit. {"maxExpressionLength":100000,"actualLength":100004}"#
        );
        let arguments = format!("min({}x)", "x,".repeat(40_000));
        let tree = parse_formula(&arguments, &big(|_| {})).unwrap();
        let N::CallExpression { args, .. } = &tree else {
            panic!("a call");
        };
        assert_eq!(args.len(), 40_001);
    });
}

#[test]
fn beyond_the_nesting_this_port_follows_the_answer_is_unmodelled() {
    on_a_big_stack(|| {
        let allowed = big(|limits| limits.max_ast_depth = 1e9);
        for path in ["parens", "unary", "power", "call", "args"] {
            let reachable = nesting(path, MAX_NESTING);
            let result = parse_formula(&reachable, &allowed);
            assert!(
                !matches!(result, Err(Failure::Unmodelled(_))),
                "{path} at the limit: {}",
                result
                    .err()
                    .map(|failure| error_text(&failure))
                    .unwrap_or_default()
            );
            let beyond = nesting(path, MAX_NESTING + 1);
            assert!(
                matches!(
                    parse_formula(&beyond, &allowed),
                    Err(Failure::Unmodelled(_))
                ),
                "{path} beyond the limit"
            );
        }
        let hostile = format!("{}x{}", "(".repeat(50_000), ")".repeat(49_999));
        assert!(matches!(
            parse_formula(&hostile, &big(|limits| limits.max_ast_depth = f64::NAN)),
            Err(Failure::Unmodelled(_))
        ));
        assert!(matches!(
            parse_formula(
                &hostile,
                &big(|limits| limits.max_ast_depth = f64::INFINITY)
            ),
            Err(Failure::Unmodelled(_))
        ));
        let error = parse_formula(
            &hostile,
            &big(|limits| limits.max_ast_depth = js::usize_to_f64(MAX_NESTING)),
        )
        .unwrap_err();
        assert!(
            matches!(&error, Failure::Engine(e) if e.code == ErrorCode::AstTooDeep),
            "a limit equal to the cap refuses first: {}",
            error_text(&error)
        );
    });
}

#[test]
fn the_nesting_cap_bounds_the_depth_of_the_native_stack() {
    // The deepest recursion this port can be asked for, in a debug build, on
    // the stack the wire's callers give it.
    on_a_big_stack(|| {
        let allowed = big(|limits| limits.max_ast_depth = 1e9);
        for path in ["parens", "unary", "power", "powerUnary", "call", "args"] {
            let text = nesting(path, MAX_NESTING / 2);
            assert!(parse_formula(&text, &allowed).is_ok(), "{path}");
        }
    });
}
