//! The grammar of SPEC section 3, the limits of PROTOCOL.md section 9, and
//! every parse error with its position.

use crate::v1::formula::{
    Arity, Formula, FormulaError, FormulaLimits, Function, Limit, LimitOutOfRange,
};

use super::support::{eval_ok, parse, parse_err};

fn syntax(source: &str) -> (usize, String) {
    match parse_err(source) {
        FormulaError::Syntax { position, found } => (position, found),
        other => panic!("{source:?}: {other}"),
    }
}

fn limit(source: &str, limits: &FormulaLimits) -> (Limit, u32) {
    match Formula::parse(source, limits) {
        Err(FormulaError::Limit { limit, maximum }) => (limit, maximum),
        Err(other) => panic!("{source:?}: {other}"),
        Ok(f) => panic!("{source:?} parses as {}", f.normal_form()),
    }
}

fn normal(source: &str) -> String {
    parse(source).normal_form().to_owned()
}

fn with(limit: Limit, value: u64) -> FormulaLimits {
    FormulaLimits::DEFAULT.with(limit, value).unwrap()
}

#[test]
fn precedence_and_associativity() {
    for (source, value) in [
        ("-2^2", "-4"),
        ("2^3^2", "512"),
        ("(2^3)^2", "64"),
        ("2^-1", "0.5"),
        ("2^-1*3", "1.5"),
        ("2^-3^2", "0.001953125"),
        ("-2*3", "-6"),
        ("2+3*4", "14"),
        ("(2+3)*4", "20"),
        ("8/4/2", "1"),
        ("8-4-2", "2"),
        ("2*3^2", "18"),
        ("-3^2*2", "-18"),
        ("2--3", "5"),
        ("2*-3", "-6"),
        ("2^+2", "4"),
        ("+-+-2", "2"),
        ("--2^2", "4"),
        ("(-2)^2", "4"),
        ("2^(-1)", "0.5"),
        ("1-2+3", "2"),
        ("1-(2+3)", "-4"),
        ("12/3*2", "8"),
        ("12/(3*2)", "2"),
        ("2^2^-1", "1.414213562373095048801688724209698"),
    ] {
        assert_eq!(eval_ok(source, &[]), value, "{source}");
    }
    assert_eq!(eval_ok("-x^2", &[("x", "3")]), "-9");
    assert_eq!(eval_ok("(-x)^2", &[("x", "3")]), "9");
    assert_eq!(eval_ok("-x*y", &[("x", "3"), ("y", "2")]), "-6");
}

#[test]
fn trees_and_normal_forms() {
    for (source, expected) in [
        ("a + b * c", "a+b*c"),
        ("(a + b) * c", "(a+b)*c"),
        ("(a + b) + c", "a+b+c"),
        ("a + (b + c)", "a+(b+c)"),
        ("a - (b - c)", "a-(b-c)"),
        ("a * (b * c)", "a*(b*c)"),
        ("a / (b * c)", "a/(b*c)"),
        ("(a / b) * c", "a/b*c"),
        ("-(2^2)", "-2^2"),
        ("(-2)^2", "(-2)^2"),
        ("2^(3^2)", "2^3^2"),
        ("(2^3)^2", "(2^3)^2"),
        ("a*(-b)", "a*-b"),
        ("a-(-b)", "a--b"),
        ("a+(-b)", "a+-b"),
        ("2^(-1)", "2^-1"),
        ("-(a*b)", "-(a*b)"),
        ("(-a)*b", "-a*b"),
        ("-(a+b)", "-(a+b)"),
        ("-(-a)", "--a"),
        ("a^(-b^c)", "a^-b^c"),
        ("a^(b*c)", "a^(b*c)"),
        ("(a*b)^c", "(a*b)^c"),
        ("(f)^2", "f^2"),
        ("sqrt((x))", "sqrt(x)"),
        ("min( a , b,c )", "min(a,b,c)"),
        ("pi ( )", "pi()"),
        ("pi", "pi"),
        ("+x", "x"),
        ("-+x", "-x"),
        ("+-x", "-x"),
        ("((((x))))", "x"),
        ("if_zero(t,(a),b+c)", "if_zero(t,a,b+c)"),
        ("x^-y*z", "x^-y*z"),
        ("(x^-y)*z", "x^-y*z"),
        ("x^(-y*z)", "x^(-y*z)"),
        ("x^-(y*z)", "x^-(y*z)"),
        (" \t\n\rx\t+\ny\r ", "x+y"),
    ] {
        assert_eq!(normal(source), expected, "{source}");
        assert_eq!(parse(expected), parse(source), "{source}");
    }
}

#[test]
fn literals() {
    for (source, expected) in [
        ("12", "12"),
        ("0.5", "0.5"),
        (".5", "0.5"),
        ("0.50", "0.5"),
        ("5e-1", "0.5"),
        ("5E-1", "0.5"),
        ("0.05e1", "0.5"),
        ("100", "100"),
        ("1e2", "100"),
        ("100.0", "100"),
        ("1E+2", "100"),
        ("1.5e-7", "1.5E-7"),
        ("0.0000001", "1E-7"),
        ("0.000001", "0.000001"),
        ("1e-6", "0.000001"),
        ("1e12", "1000000000000"),
        ("0", "0"),
        ("0.0", "0"),
        ("000", "0"),
        ("0e5", "0"),
        ("007", "7"),
        ("1e0012", "1000000000000"),
        ("123.456", "123.456"),
        (
            "1234567890123456789012345678901234567",
            "1234567890123456789012345678901234567",
        ),
        (
            "12345678901234567890123456789012345670",
            "1.234567890123456789012345678901234567E+37",
        ),
        (
            "0.1234567890123456789012345678901234567",
            "0.1234567890123456789012345678901234567",
        ),
    ] {
        assert_eq!(normal(source), expected, "{source}");
    }
    // A point is followed by a digit; an exponent has digits.
    assert_eq!(syntax("1."), (1, ".".to_owned()));
    assert_eq!(syntax("1.e5"), (1, ".".to_owned()));
    assert_eq!(syntax("1.+2"), (1, ".".to_owned()));
    assert_eq!(syntax("."), (0, ".".to_owned()));
    assert_eq!(syntax("..5"), (0, ".".to_owned()));
    assert_eq!(syntax("1.5.3"), (3, ".3".to_owned()));
    assert_eq!(syntax("1e"), (1, "e".to_owned()));
    assert_eq!(syntax("1e+"), (1, "e".to_owned()));
    assert_eq!(syntax("1e-x"), (1, "e".to_owned()));
    assert_eq!(syntax("2x"), (1, "x".to_owned()));
    assert_eq!(syntax("2 3"), (2, "3".to_owned()));
    assert_eq!(syntax("1e5e5"), (3, "e5".to_owned()));
    // No sign on a literal: `-5` is a negation.
    assert_eq!(parse("-5").node_count(), 2);
}

#[test]
fn literal_limits_at_their_edges() {
    let digits = |n: usize| "1".repeat(n);
    // maxNumberLiteralLength, in bytes as written.
    let at = with(Limit::NumberLiteralLength, 10);
    assert!(Formula::parse("0.00000001", &at).is_ok());
    assert!(Formula::parse("1.00000000", &at).is_ok());
    assert_eq!(limit("0.000000001", &at), (Limit::NumberLiteralLength, 10));
    assert_eq!(
        limit("1.5e+00001", &with(Limit::NumberLiteralLength, 9)),
        (Limit::NumberLiteralLength, 9)
    );
    assert!(Formula::parse(&digits(128), &FormulaLimits::DEFAULT).is_ok());
    assert_eq!(
        limit(&digits(129), &FormulaLimits::DEFAULT),
        (Limit::NumberLiteralLength, 128)
    );
    // maxSignificantDigits: leading zeros do not count, trailing zeros do.
    let at = with(Limit::SignificantDigits, 3);
    assert!(Formula::parse("0.000123", &at).is_ok());
    assert!(Formula::parse("000123", &at).is_ok());
    assert!(Formula::parse("1.20", &at).is_ok());
    assert!(Formula::parse("0.0", &at).is_ok());
    assert_eq!(limit("1000", &at), (Limit::SignificantDigits, 3));
    assert_eq!(limit("1.230", &at), (Limit::SignificantDigits, 3));
    assert_eq!(limit("0.0001234", &at), (Limit::SignificantDigits, 3));
    // Length before digits before exponent.
    let both = with(Limit::SignificantDigits, 3)
        .with(Limit::NumberLiteralLength, 4)
        .unwrap();
    assert_eq!(limit("12345", &both), (Limit::NumberLiteralLength, 4));
    assert_eq!(
        limit("1234e99", &with(Limit::SignificantDigits, 3)),
        (Limit::SignificantDigits, 3)
    );
    // maxExponentMagnitude, as written.
    assert!(Formula::parse("1e12", &FormulaLimits::DEFAULT).is_ok());
    assert!(Formula::parse("1e-12", &FormulaLimits::DEFAULT).is_ok());
    assert!(Formula::parse("1e+0012", &FormulaLimits::DEFAULT).is_ok());
    assert!(Formula::parse("10000000000000", &FormulaLimits::DEFAULT).is_ok());
    assert!(Formula::parse("0.00000000000001", &FormulaLimits::DEFAULT).is_ok());
    assert_eq!(
        limit("1e13", &FormulaLimits::DEFAULT),
        (Limit::ExponentMagnitude, 12)
    );
    assert_eq!(
        limit("1e-13", &FormulaLimits::DEFAULT),
        (Limit::ExponentMagnitude, 12)
    );
    assert_eq!(
        limit("1e000000000000000000000013", &FormulaLimits::DEFAULT),
        (Limit::ExponentMagnitude, 12)
    );
    assert_eq!(
        limit("1e99999999999999999999999", &FormulaLimits::DEFAULT),
        (Limit::ExponentMagnitude, 12)
    );
    let zero = with(Limit::ExponentMagnitude, 0);
    assert!(Formula::parse("1e0", &zero).is_ok());
    assert!(Formula::parse("1e-0", &zero).is_ok());
    assert_eq!(limit("1e1", &zero), (Limit::ExponentMagnitude, 0));
    // A value beyond 2^16384 within every limit (at the ceilings).
    let ceiling = FormulaLimits::CEILING;
    assert!(Formula::parse("1e4931", &ceiling).is_ok());
    assert!(Formula::parse(&format!("{}e-4931", "9".repeat(500)), &ceiling).is_ok());
    let big = format!("{}e4931", "9".repeat(10));
    assert!(matches!(
        Formula::parse(&format!("x+{big}"), &ceiling),
        Err(FormulaError::LiteralRange { position: 2 })
    ));
    let small = format!(".{}e-4931", "1".repeat(500));
    let error = Formula::parse(&small, &ceiling).unwrap_err();
    assert_eq!(error.code(), "ERR_RESULT_RANGE");
}

#[test]
fn identifiers() {
    assert_eq!(
        parse("b + a + b + _c + A + a1_")
            .variables()
            .collect::<Vec<_>>(),
        ["A", "_c", "a", "a1_", "b"]
    );
    let name = "x".repeat(96);
    assert!(Formula::parse(&name, &FormulaLimits::DEFAULT).is_ok());
    assert_eq!(
        limit(&"x".repeat(97), &FormulaLimits::DEFAULT),
        (Limit::IdentifierLength, 96)
    );
    // A function name is an identifier too.
    assert_eq!(
        limit("sqrt(x)", &with(Limit::IdentifierLength, 3)),
        (Limit::IdentifierLength, 3)
    );
    // Function names are not reserved as variables.
    assert_eq!(
        parse("pi + sqrt + if_zero").variables().collect::<Vec<_>>(),
        ["if_zero", "pi", "sqrt"]
    );
    assert_eq!(eval_ok("pi * 2", &[("pi", "3")]), "6");
    assert_eq!(syntax("x.y"), (1, ".".to_owned()));
}

#[test]
fn calls_and_arity() {
    for function in Function::ALL {
        assert_eq!(Function::from_name(function.name()), Some(function));
    }
    let arity = |source: &str| match parse_err(source) {
        FormulaError::WrongArity {
            function,
            expected,
            found,
            position,
        } => (function, expected, found, position),
        other => panic!("{source}: {other}"),
    };
    assert_eq!(arity("pi(1)"), (Function::Pi, Arity::Exactly(0), 1, 0));
    assert_eq!(arity("1 + min()"), (Function::Min, Arity::AtLeast(1), 0, 4));
    assert_eq!(arity("max( )"), (Function::Max, Arity::AtLeast(1), 0, 0));
    assert_eq!(arity("sqrt()"), (Function::Sqrt, Arity::Exactly(1), 0, 0));
    assert_eq!(
        arity("sqrt(1,2)"),
        (Function::Sqrt, Arity::Exactly(1), 2, 0)
    );
    assert_eq!(
        arity("if_zero(1,2)"),
        (Function::IfZero, Arity::Exactly(3), 2, 0)
    );
    assert_eq!(
        arity("student_t_inverse_2t(1)"),
        (Function::StudentTInverse2t, Arity::Exactly(2), 1, 0)
    );
    let error = parse_err("min()");
    assert_eq!(error.code(), "ERR_WRONG_ARITY");
    assert_eq!(
        error.params(),
        [
            ("function", "min".to_owned()),
            ("minimum", "1".to_owned()),
            ("found", "0".to_owned())
        ]
    );
    assert_eq!(
        parse_err("sqrt(1,2)").params(),
        [
            ("function", "sqrt".to_owned()),
            ("minimum", "1".to_owned()),
            ("maximum", "1".to_owned()),
            ("found", "2".to_owned())
        ]
    );
    assert_eq!(
        parse_err("if_zero(1)").params(),
        [
            ("function", "if_zero".to_owned()),
            ("minimum", "3".to_owned()),
            ("maximum", "3".to_owned()),
            ("found", "1".to_owned())
        ]
    );
    assert_eq!(parse("min(1)").node_count(), 2);
    assert_eq!(parse("max(1,2,3,4,5)").node_count(), 6);
    let unknown = |source: &str| match parse_err(source) {
        FormulaError::UnknownFunction { function, position } => (function, position),
        other => panic!("{source}: {other}"),
    };
    assert_eq!(unknown("2 * foo(x)"), ("foo".to_owned(), 4));
    assert_eq!(unknown("x (y)"), ("x".to_owned(), 0));
    assert_eq!(unknown("Sqrt(2)"), ("Sqrt".to_owned(), 0));
    assert_eq!(unknown("ln(2)"), ("ln".to_owned(), 0));
    // The unknown name is refused when its `(` is seen, before its arguments.
    assert_eq!(unknown("foo($)"), ("foo".to_owned(), 0));
    assert_eq!(
        parse_err("foo(1)").params(),
        [("function", "foo".to_owned())]
    );
}

#[test]
fn syntax_errors_and_positions() {
    let at = |p: usize, found: &str| (p, found.to_owned());
    assert_eq!(syntax(""), at(0, ""));
    assert_eq!(syntax("   "), at(3, ""));
    assert_eq!(syntax("x +"), at(3, ""));
    assert_eq!(syntax("x + * y"), at(4, "*"));
    assert_eq!(syntax("x**2"), at(2, "*"));
    assert_eq!(syntax("2^^3"), at(2, "^"));
    assert_eq!(syntax("(x"), at(2, ""));
    assert_eq!(syntax("sqrt(x"), at(6, ""));
    assert_eq!(syntax("x)"), at(1, ")"));
    assert_eq!(syntax("()"), at(1, ")"));
    assert_eq!(syntax("min(x,)"), at(6, ")"));
    assert_eq!(syntax("min(,x)"), at(4, ","));
    assert_eq!(syntax("min(x,,y)"), at(6, ","));
    assert_eq!(syntax("x,y"), at(1, ","));
    assert_eq!(syntax("(x,y)"), at(2, ","));
    assert_eq!(syntax("min((x,y))"), at(6, ","));
    assert_eq!(syntax("x y"), at(2, "y"));
    assert_eq!(syntax("x 123.5e3"), at(2, "123.5e3"));
    assert_eq!(syntax("x$"), at(1, "$"));
    assert_eq!(syntax("x # y"), at(2, "#"));
    assert_eq!(syntax("x = 1"), at(2, "="));
    assert_eq!(syntax("x\u{0}"), at(1, "\u{0}"));
    assert_eq!(syntax("x\u{b}"), at(1, "\u{b}"));
    assert_eq!(syntax("x\u{a0}+1"), at(1, "\u{a0}"));
    assert_eq!(syntax("x + é"), at(4, "é"));
    assert_eq!(syntax("x + 😀"), at(4, "😀"));
    assert_eq!(syntax("😀"), at(0, "😀"));
    assert_eq!(syntax("1 + 2)"), at(5, ")"));
    assert_eq!(syntax("sqrt("), at(5, ""));
    assert_eq!(syntax("sqrt(x)(y)"), at(7, "("));
    // The first problem met, reading left to right.
    assert_eq!(
        limit("1e13 + $", &FormulaLimits::DEFAULT),
        (Limit::ExponentMagnitude, 12)
    );
    assert_eq!(syntax("$ + 1e13"), at(0, "$"));
    assert_eq!(syntax("x + 1e12 1"), at(9, "1"));
    let error = parse_err("x + * y");
    assert_eq!(error.code(), "ERR_FORMULA_SYNTAX");
    assert_eq!(
        error.params(),
        [("position", "4".to_owned()), ("found", "*".to_owned())]
    );
}

#[test]
fn expression_length_in_utf16_units() {
    let source = format!("x{}", "+x".repeat(999));
    assert_eq!(source.len(), 1999);
    assert_eq!(
        limit(&source, &with(Limit::ExpressionLength, 1998)),
        (Limit::ExpressionLength, 1998)
    );
    assert_eq!(
        limit(&"x".repeat(2001), &FormulaLimits::DEFAULT),
        (Limit::ExpressionLength, 2000)
    );
    assert!(Formula::parse(&"x".repeat(96), &with(Limit::ExpressionLength, 96)).is_ok());
    // A character outside the BMP is two units; the length comes first.
    assert_eq!(
        limit("x+😀", &with(Limit::ExpressionLength, 3)),
        (Limit::ExpressionLength, 3)
    );
    assert!(matches!(
        Formula::parse("x+😀", &with(Limit::ExpressionLength, 4)),
        Err(FormulaError::Syntax { position: 2, .. })
    ));
    assert!(matches!(
        Formula::parse("é+x", &with(Limit::ExpressionLength, 3)),
        Err(FormulaError::Syntax { position: 0, .. })
    ));
}

#[test]
fn depth_and_node_count_at_their_edges() {
    // A chain of negations: depth = nodes.
    let negations = |n: usize| format!("{}x", "-".repeat(n));
    let f = parse(&negations(255));
    assert_eq!((f.depth(), f.node_count()), (256, 256));
    assert_eq!(
        limit(&negations(256), &FormulaLimits::DEFAULT),
        (Limit::AstDepth, 256)
    );
    // A sum of n terms is n deep (left-associative).
    let sum = |n: usize| vec!["x"; n].join("+");
    assert_eq!(parse(&sum(256)).depth(), 256);
    assert_eq!(
        limit(&sum(257), &with(Limit::AstNodes, 10000)),
        (Limit::AstDepth, 256)
    );
    // At one node both exceeded: the count is checked first.
    assert_eq!(
        limit(&sum(257), &FormulaLimits::DEFAULT),
        (Limit::AstNodes, 512)
    );
    // Parentheses and unary plus are not nodes.
    let parens = format!("{}x{}", "(".repeat(990), ")".repeat(990));
    let f = parse(&parens);
    assert_eq!((f.depth(), f.node_count()), (1, 1));
    let f = parse(&format!("{}x", "+".repeat(1999)));
    assert_eq!((f.depth(), f.node_count()), (1, 1));
    // Nodes: 256 terms are 511 nodes; one negation more is 512; one term more is 513.
    let deep = with(Limit::AstDepth, 512);
    assert_eq!(Formula::parse(&sum(256), &deep).unwrap().node_count(), 511);
    assert_eq!(
        Formula::parse(&format!("-{}", sum(256)), &deep)
            .unwrap()
            .node_count(),
        512
    );
    assert_eq!(limit(&sum(257), &deep), (Limit::AstNodes, 512));
    assert_eq!(
        limit(&sum(2), &with(Limit::AstNodes, 2)),
        (Limit::AstNodes, 2)
    );
    assert!(Formula::parse("x", &with(Limit::AstNodes, 1)).is_ok());
    assert_eq!(limit("-x", &with(Limit::AstDepth, 1)), (Limit::AstDepth, 1));
    // A call is one deeper than its deepest argument.
    let f = parse("min(1, -x, 2)");
    assert_eq!((f.depth(), f.node_count()), (3, 5));
    let f = parse("-2^2");
    assert_eq!((f.depth(), f.node_count()), (3, 4));
    assert_eq!(parse("pi()").depth(), 1);
    // At the ceilings: 10 000 nodes, 512 deep.
    let ceiling = FormulaLimits::CEILING;
    let arm = |n: usize| format!("{}x", "-".repeat(n));
    let mut arms = vec![arm(499); 19];
    arms.push(arm(498));
    let f = Formula::parse(&format!("min({})", arms.join(",")), &ceiling).unwrap();
    assert_eq!((f.node_count(), f.depth()), (10000, 501));
    let arms = vec![arm(499); 20];
    let wider = format!("min({})", arms.join(","));
    assert_eq!(limit(&wider, &ceiling), (Limit::AstNodes, 10000));
    assert_eq!(limit(&arm(512), &ceiling), (Limit::AstDepth, 512));
    assert_eq!(Formula::parse(&arm(511), &ceiling).unwrap().depth(), 512);
}

#[test]
fn limits_table() {
    let table = [
        ("maxExpressionLength", 2000, 20000, 1),
        ("maxAstDepth", 256, 512, 1),
        ("maxAstNodes", 512, 10000, 1),
        ("maxIdentifierLength", 96, 256, 1),
        ("maxNumberLiteralLength", 128, 512, 1),
        ("maxSignificantDigits", 128, 512, 1),
        ("maxExponentMagnitude", 12, 4931, 0),
    ];
    for (limit, (name, default, ceiling, minimum)) in Limit::ALL.into_iter().zip(table) {
        assert_eq!(limit.name(), name);
        assert_eq!(Limit::from_name(name), Some(limit));
        assert_eq!(FormulaLimits::DEFAULT.get(limit), default);
        assert_eq!(FormulaLimits::CEILING.get(limit), ceiling);
        assert_eq!(limit.minimum(), minimum);
        let mut limits = FormulaLimits::DEFAULT;
        assert!(limits.set(limit, u64::from(ceiling)).is_ok());
        assert!(limits.set(limit, u64::from(minimum)).is_ok());
        let refused = LimitOutOfRange {
            limit,
            min: minimum,
            max: ceiling,
        };
        assert_eq!(limits.set(limit, u64::from(ceiling) + 1), Err(refused));
        assert_eq!(limits.set(limit, u64::MAX), Err(refused));
        if minimum > 0 {
            assert_eq!(limits.set(limit, u64::from(minimum) - 1), Err(refused));
        }
        assert_eq!(limits.get(limit), minimum);
    }
    assert_eq!(Limit::from_name("maxDepth"), None);
    assert_eq!(FormulaLimits::default(), FormulaLimits::DEFAULT);
}

#[test]
fn views_and_symbols() {
    use crate::v1::formula::{BinaryOp, View};
    let f = parse("min(a, 2.50) * -b");
    assert_eq!(f.node_count(), 6);
    let root = f.root();
    let View::Binary(BinaryOp::Multiply, left, right) = f.node(root).unwrap() else {
        panic!()
    };
    let View::Call(Function::Min, args) = f.node(left).unwrap() else {
        panic!()
    };
    assert_eq!(args.len(), 2);
    assert_eq!(f.node(args[0]), Some(View::Variable("a")));
    let View::Literal { text, .. } = f.node(args[1]).unwrap() else {
        panic!()
    };
    assert_eq!(text, "2.5");
    let View::Negate(b) = f.node(right).unwrap() else {
        panic!()
    };
    assert_eq!(f.node(b), Some(View::Variable("b")));
    assert_eq!(f.node(99), None);
    let ns = f.non_smooth();
    assert_eq!(ns.functions, [Function::Min]);
    assert_eq!(ns.symbols, ["a"]);
    let f = parse("abs(x) + if_zero(t, min(y, 1), 2) + sqrt(z) + floor(2)");
    assert_eq!(
        f.non_smooth().functions,
        [
            Function::Abs,
            Function::Min,
            Function::Floor,
            Function::IfZero
        ]
    );
    assert_eq!(f.non_smooth().symbols, ["t", "x", "y"]);
    assert!(parse("sqrt(x)+pi()").non_smooth().functions.is_empty());
}
