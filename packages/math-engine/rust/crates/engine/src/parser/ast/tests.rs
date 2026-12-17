//! Expected values come from the reference under tsx (Node 26.13.1):
//! `SAFE_FUNCTIONS` and `FUNCTION_ARITY` of `src/parser/ast.ts`, and
//! `JSON.stringify(parseFormula("min(a, -b^2)", mergeFormulaLimits()))`.

#![allow(
    clippy::arithmetic_side_effects,
    reason = "test code: loop counters over small ranges"
)]

use super::*;
use crate::value::tjson;

fn text(value: &JsValue) -> String {
    tjson::encode_to_string(value)
}

fn variable(name: &str) -> FormulaAstNode {
    FormulaAstNode::Variable {
        name: name.to_owned(),
    }
}

fn number(raw: &str) -> FormulaAstNode {
    FormulaAstNode::NumberLiteral {
        raw: raw.to_owned(),
    }
}

fn sample() -> FormulaAstNode {
    FormulaAstNode::CallExpression {
        function_name: SafeFunction::Min,
        args: vec![
            variable("a"),
            FormulaAstNode::UnaryExpression {
                operator: UnaryOperator::Minus,
                argument: Box::new(FormulaAstNode::BinaryExpression {
                    operator: BinaryOperator::Power,
                    left: Box::new(variable("b")),
                    right: Box::new(number("2")),
                }),
            },
        ],
    }
}

const SAMPLE_JSON: &str = r#"{"kind":"CallExpression","functionName":"min","args":[{"kind":"Variable","name":"a"},{"kind":"UnaryExpression","operator":"-","argument":{"kind":"BinaryExpression","operator":"^","left":{"kind":"Variable","name":"b"},"right":{"kind":"NumberLiteral","raw":"2"}}}]}"#;

#[test]
fn the_safe_functions_and_their_arities_are_the_references() {
    let ours: Vec<String> = SAFE_FUNCTIONS
        .iter()
        .map(|function| {
            let arity = function.arity();
            format!(
                "{}:{}-{}",
                function.as_str(),
                arity.min,
                arity.max.map_or("null".to_owned(), |max| max.to_string())
            )
        })
        .collect();
    assert_eq!(
        ours.join(","),
        "sqrt:1-1,abs:1-1,sin:1-1,cos:1-1,tan:1-1,asin:1-1,acos:1-1,atan:1-1,log:1-1,log10:1-1,exp:1-1,min:1-null,max:1-null,floor:1-1,ceil:1-1,round:1-1,student_t_inverse_2t:2-2,if_zero:3-3"
    );
    assert_eq!(SAFE_FUNCTION_NAMES.len(), SAFE_FUNCTIONS.len());
    for (name, function) in SAFE_FUNCTION_NAMES.iter().zip(SAFE_FUNCTIONS) {
        assert_eq!(function.as_str(), *name);
        assert_eq!(SafeFunction::from_name(name), Some(*function));
        assert!(is_safe_function_name(name));
    }
    assert!(!is_safe_function_name("Sqrt"));
    assert!(!is_safe_function_name("sqrt "));
    assert!(!is_safe_function_name(""));
    assert!(!is_safe_function_name("constructor"));
}

#[test]
fn an_arity_refuses_one_below_and_one_above() {
    let sqrt = SafeFunction::Sqrt.arity();
    assert!(sqrt.refuses(0));
    assert!(!sqrt.refuses(1));
    assert!(sqrt.refuses(2));
    let min = SafeFunction::Min.arity();
    assert!(min.refuses(0));
    assert!(!min.refuses(1));
    assert!(!min.refuses(100_000));
    let if_zero = SafeFunction::IfZero.arity();
    assert!(if_zero.refuses(2));
    assert!(!if_zero.refuses(3));
    assert!(if_zero.refuses(4));
}

#[test]
fn object_prototype_names_are_those_of_the_reference() {
    // Object.getOwnPropertyNames(Object.prototype) under tsx.
    let mut reference = [
        "constructor",
        "__defineGetter__",
        "__defineSetter__",
        "hasOwnProperty",
        "__lookupGetter__",
        "__lookupSetter__",
        "isPrototypeOf",
        "propertyIsEnumerable",
        "toString",
        "valueOf",
        "__proto__",
        "toLocaleString",
    ];
    let mut ours = OBJECT_PROTOTYPE_NAMES;
    reference.sort_unstable();
    ours.sort_unstable();
    assert_eq!(ours, reference);
}

#[test]
fn operators_read_and_write_their_text() {
    for text in ["+", "-"] {
        assert_eq!(UnaryOperator::from_text(text).unwrap().as_str(), text);
    }
    for text in ["+", "-", "*", "/", "^"] {
        assert_eq!(BinaryOperator::from_text(text).unwrap().as_str(), text);
    }
    assert_eq!(UnaryOperator::from_text("*"), None);
    assert_eq!(BinaryOperator::from_text("**"), None);
    assert_eq!(BinaryOperator::from_text(""), None);
}

#[test]
fn a_tree_is_written_with_the_keys_in_the_order_the_parser_writes_them() {
    assert_eq!(text(&sample().to_js().unwrap()), SAMPLE_JSON);
}

#[test]
fn a_tree_read_back_is_the_tree_written() {
    let value = tjson::decode_text(SAMPLE_JSON).unwrap();
    assert_eq!(FormulaAstNode::from_js(&value).unwrap(), sample());
    let again = FormulaAstNode::from_js(&sample().to_js().unwrap()).unwrap();
    assert_eq!(again, sample());
}

#[test]
fn what_is_not_a_tree_is_refused() {
    let refused = [
        "null",
        "5",
        r#""x""#,
        "[]",
        "{}",
        r#"{"kind":"Variable"}"#,
        r#"{"kind":"Variable","name":5}"#,
        r#"{"kind":"Nope","name":"x"}"#,
        r#"{"kind":"NumberLiteral","raw":5}"#,
        r#"{"kind":"UnaryExpression","operator":"*","argument":{"kind":"Variable","name":"x"}}"#,
        r#"{"kind":"UnaryExpression","operator":"-"}"#,
        r#"{"kind":"BinaryExpression","operator":"%","left":{"kind":"Variable","name":"x"},"right":{"kind":"Variable","name":"x"}}"#,
        r#"{"kind":"BinaryExpression","operator":"+","left":{"kind":"Variable","name":"x"}}"#,
        r#"{"kind":"CallExpression","functionName":"foo","args":[]}"#,
        r#"{"kind":"CallExpression","functionName":"abs","args":{}}"#,
        r#"{"kind":"CallExpression","functionName":"abs","args":[{"$js":"hole"}]}"#,
        r#"{"kind":"CallExpression","functionName":"abs","args":[{"$js":"accessor"}]}"#,
        r#"{"kind":{"$js":"accessor"},"name":"x"}"#,
    ];
    for source in refused {
        let value = tjson::decode_text(source).unwrap();
        assert!(
            FormulaAstNode::from_js(&value).is_err(),
            "{source} is not a tree"
        );
    }
}

fn on_a_big_stack<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> T {
    std::thread::Builder::new()
        .stack_size(crate::api::DEEPEST_REQUEST_STACK)
        .spawn(work)
        .unwrap()
        .join()
        .unwrap()
}

#[test]
fn a_chain_as_deep_as_a_long_formula_drops_and_walks_without_recursing() {
    // 200 000 levels: a derived drop recurses 200 000 frames deep and overflows
    // the 2 MiB stack of a test thread several times over.
    let mut tree = variable("x");
    for _ in 0..200_000 {
        tree = FormulaAstNode::BinaryExpression {
            operator: BinaryOperator::Add,
            left: Box::new(tree),
            right: Box::new(variable("x")),
        };
    }
    assert!(tree.to_js().is_err());
    drop(tree);
    let mut call = variable("x");
    for _ in 0..100_000 {
        call = FormulaAstNode::CallExpression {
            function_name: SafeFunction::Abs,
            args: vec![call],
        };
    }
    drop(call);
}

#[test]
fn the_wire_carries_a_tree_up_to_its_level_limit_and_no_deeper() {
    on_a_big_stack(|| {
        let chain = |levels: usize| {
            let mut tree = variable("x");
            for _ in 1..levels {
                tree = FormulaAstNode::UnaryExpression {
                    operator: UnaryOperator::Minus,
                    argument: Box::new(tree),
                };
            }
            tree
        };
        assert!(chain(MAX_WIRE_LEVELS).to_js().is_ok());
        assert!(chain(MAX_WIRE_LEVELS + 1).to_js().is_err());
        let call = |levels: usize| {
            let mut tree = variable("x");
            for _ in 0..levels {
                tree = FormulaAstNode::CallExpression {
                    function_name: SafeFunction::Abs,
                    args: vec![tree],
                };
            }
            tree
        };
        assert!(call((MAX_WIRE_LEVELS - 1) / 2).to_js().is_ok());
        assert!(call(MAX_WIRE_LEVELS / 2).to_js().is_err());
    });
}
