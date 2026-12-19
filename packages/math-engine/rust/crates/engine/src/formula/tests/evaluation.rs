//! Evaluation: SPEC sections 2 and 3 on exact values.

use crate::formula::{EvalError, Formula, FormulaLimits, NoQuantiles};
use crate::real::{self, Exact, RealError, Work};

use super::support::{TableQuantiles, eval_ok, eval_text, exact, parse, text, values};

fn code(source: &str, pairs: &[(&str, &str)]) -> String {
    eval_text(source, pairs).unwrap_err().code().to_owned()
}

fn domain(source: &str, pairs: &[(&str, &str)]) -> (String, String) {
    match eval_text(source, pairs) {
        Err(EvalError::Domain { function, argument }) => (function.to_owned(), argument),
        other => panic!("{source}: {other:?}"),
    }
}

fn value(source: &str, pairs: &[(&str, &str)]) -> Exact {
    parse(source)
        .evaluate(
            &values(pairs),
            &TableQuantiles::standard(),
            &mut Work::default(),
        )
        .unwrap()
}

#[test]
fn rational_arithmetic_is_exact() {
    assert_eq!(value("0.1 + 0.2", &[]), exact("0.3"));
    assert_eq!(value("1/3*3", &[]), exact("1"));
    assert_eq!(value("1/3", &[]), exact("1/3"));
    assert_eq!(eval_ok("1/3", &[]), "0.3333333333333333333333333333333333");
    assert_eq!(value("(x - 1/7) * 7", &[("x", "1/7")]), Exact::zero());
    assert_eq!(
        value("2^100", &[]),
        exact("1267650600228229401496703205376")
    );
    assert_eq!(
        eval_ok("2^200", &[]),
        "1.606938044258990275541962092341163E+60"
    );
    assert_eq!(value("(2/3)^-3", &[]), exact("27/8"));
    assert_eq!(value("(-2)^3", &[]), exact("-8"));
    assert_eq!(value("(-2)^-3", &[]), exact("-1/8"));
    assert_eq!(value("x^2", &[("x", "-1.5")]), exact("2.25"));
    assert_eq!(eval_ok("20", &[]), "20");
    assert_eq!(
        eval_ok("1e12*1e12*1e9", &[]),
        "1000000000000000000000000000000000"
    );
    assert_eq!(eval_ok("1e12*1e12*1e10", &[]), "1E+34");
    assert_eq!(
        eval_ok("1e12*1e12*1e9*1.5", &[]),
        "1500000000000000000000000000000000"
    );
    // An integer exponent written as a non-integer literal is still an integer.
    assert_eq!(value("x^2.0", &[("x", "3")]), exact("9"));
    assert_eq!(value("x^(4/2)", &[("x", "-3")]), exact("9"));
    assert_eq!(value("x^y", &[("x", "-3"), ("y", "2")]), exact("9"));
}

#[test]
fn powers_and_their_edges() {
    assert_eq!(eval_ok("0^0", &[]), "1");
    assert_eq!(code("0^-1", &[]), "ERR_DIVISION_BY_ZERO");
    assert_eq!(code("0^-2", &[]), "ERR_DIVISION_BY_ZERO");
    assert_eq!(eval_ok("0^0.5", &[]), "0");
    assert_eq!(code("0^-0.5", &[]), "ERR_DIVISION_BY_ZERO");
    assert_eq!(
        domain("(-8)^(1/3)", &[]),
        ("pow".to_owned(), "-8".to_owned())
    );
    assert_eq!(
        domain("x^0.5", &[("x", "-2.5")]),
        ("pow".to_owned(), "-2.5".to_owned())
    );
    assert_eq!(value("4^0.5", &[]), exact("2"));
    assert_eq!(value("(8/27)^(2/3)", &[]), exact("4/9"));
    assert_eq!(value("x^y", &[("x", "1"), ("y", "0.3")]), exact("1"));
    assert_eq!(eval_ok("2^0.5", &[]), "1.414213562373095048801688724209698");
    assert_eq!(
        eval_ok("2^(1/3)", &[]),
        "1.259921049894873164767210607278228"
    );
    // One rounding of the power, not exp of a rounded product.
    let direct = real::pow(&exact("2"), &exact("0.5"), &mut Work::default()).unwrap();
    assert_eq!(value("2^0.5", &[]), direct.value);
    // Range: an exact power past 2^16384, a rounded one past 10^4800.
    assert_eq!(code("10^5000", &[]), "ERR_RESULT_RANGE");
    assert_eq!(
        code("x^y", &[("x", "0.5"), ("y", "100000")]),
        "ERR_RESULT_RANGE"
    );
    assert_eq!(code("exp(100000)", &[]), "ERR_RESULT_RANGE");
    assert_eq!(
        code("x^y", &[("x", "10"), ("y", "5000.5")]),
        "ERR_RESULT_RANGE"
    );
}

#[test]
fn integer_functions() {
    for (source, expected) in [
        ("round(2.5)", "3"),
        ("round(-2.5)", "-2"),
        ("round(0.49999)", "0"),
        ("round(-0.5)", "0"),
        ("round(-0.51)", "-1"),
        ("round(1/3)", "0"),
        ("floor(-1.5)", "-2"),
        ("floor(1.5)", "1"),
        ("floor(-2)", "-2"),
        ("ceil(-1.5)", "-1"),
        ("ceil(1.2)", "2"),
        ("abs(-1.25)", "1.25"),
        ("abs(0)", "0"),
        ("min(3)", "3"),
        ("min(3, -1, 2)", "-1"),
        ("max(3, -1, 2)", "3"),
        (
            "max(1/3, 0.3333333333333333333333333333333334)",
            "0.3333333333333333333333333333333334",
        ),
        (
            "min(1/3, 0.3333333333333333333333333333333333)",
            "0.3333333333333333333333333333333333",
        ),
        ("max(2, 2.0)", "2"),
    ] {
        assert_eq!(eval_ok(source, &[]), expected, "{source}");
    }
    assert_eq!(
        value("min(1/3, 0.3333333333333333333333333333333334)", &[]),
        exact("1/3")
    );
}

#[test]
fn if_zero_evaluates_only_the_branch_taken() {
    assert_eq!(eval_ok("if_zero(0, 1, 1/0)", &[]), "1");
    assert_eq!(eval_ok("if_zero(1, 1/0, 2)", &[]), "2");
    assert_eq!(eval_ok("if_zero(x - x, 7, log(0))", &[("x", "3")]), "7");
    assert_eq!(eval_ok("if_zero(x, sqrt(-1), 5)", &[("x", "1e-30")]), "5");
    assert_eq!(code("if_zero(0, 1/0, 2)", &[]), "ERR_DIVISION_BY_ZERO");
    assert_eq!(code("if_zero(1, 2, 1/0)", &[]), "ERR_DIVISION_BY_ZERO");
    assert_eq!(code("if_zero(1/0, 1, 2)", &[]), "ERR_DIVISION_BY_ZERO");
    // Nested, in both branches, at both depths.
    let nested =
        "if_zero(a, if_zero(b, 1, 2/0), if_zero(b, 3/0, 4)) + if_zero(b, 10, if_zero(a, 1/0, 20))";
    assert_eq!(eval_ok(nested, &[("a", "0"), ("b", "0")]), "11");
    assert_eq!(
        code(nested, &[("a", "0"), ("b", "1")]),
        "ERR_DIVISION_BY_ZERO"
    );
    assert_eq!(eval_ok(nested, &[("a", "1"), ("b", "1")]), "24");
    assert_eq!(
        code(nested, &[("a", "1"), ("b", "0")]),
        "ERR_DIVISION_BY_ZERO"
    );
    assert_eq!(
        eval_ok(
            "if_zero(if_zero(a, 0, 1), if_zero(a, 1/0, 5), 6) * 2",
            &[("a", "1")]
        ),
        "12"
    );
    // The exact test: a rounded chain that is not zero is not zero.
    assert_eq!(eval_ok("if_zero(sqrt(2)^2 - 2, 1, 2)", &[]), "2");
    assert!(value("sqrt(2)^2 - 2", &[]).is_negative());
    assert_eq!(eval_ok("sqrt(2)^2", &[]), "2");
}

#[test]
fn rounded_functions_are_the_number_layers() {
    let mut work = Work::default();
    let x = exact("0.7");
    let cases: [(&str, real::Evaluation); 10] = [
        ("sqrt(x)", real::sqrt(&x, &mut work).unwrap()),
        ("exp(x)", real::exp(&x, &mut work).unwrap()),
        ("log(x)", real::log(&x, &mut work).unwrap()),
        ("log10(x)", real::log10(&x, &mut work).unwrap()),
        ("sin(x)", real::sin(&x, &mut work).unwrap()),
        ("cos(x)", real::cos(&x, &mut work).unwrap()),
        ("tan(x)", real::tan(&x, &mut work).unwrap()),
        ("asin(x)", real::asin(&x, &mut work).unwrap()),
        ("acos(x)", real::acos(&x, &mut work).unwrap()),
        ("atan(x)", real::atan(&x, &mut work).unwrap()),
    ];
    for (source, expected) in cases {
        assert_eq!(value(source, &[("x", "0.7")]), expected.value, "{source}");
    }
    assert_eq!(eval_ok("pi()", &[]), "3.141592653589793238462643383279503");
    for (source, expected) in [
        ("sqrt(4/9)", "4/9"),
        ("exp(0)", "1"),
        ("log(1)", "0"),
        ("log10(1000)", "3"),
        ("log10(0.01)", "-2"),
        ("sin(0)", "0"),
        ("cos(0)", "1"),
        ("tan(0)", "0"),
        ("asin(0)", "0"),
        ("acos(1)", "0"),
        ("atan(0)", "0"),
    ] {
        let expected = if source == "sqrt(4/9)" {
            exact("2/3")
        } else {
            exact(expected)
        };
        assert_eq!(value(source, &[]), expected, "{source}");
    }
}

#[test]
fn domain_errors_name_function_and_argument() {
    let d = |f: &str, a: &str| (f.to_owned(), a.to_owned());
    assert_eq!(domain("sqrt(-2)", &[]), d("sqrt", "-2"));
    assert_eq!(domain("log(0)", &[]), d("log", "0"));
    assert_eq!(
        domain("log(x)", &[("x", "-1/3")]),
        d("log", "-0.3333333333333333333333333333333333")
    );
    assert_eq!(domain("log10(-20)", &[]), d("log10", "-20"));
    assert_eq!(domain("asin(2)", &[]), d("asin", "2"));
    assert_eq!(domain("acos(-1.5)", &[]), d("acos", "-1.5"));
    assert_eq!(
        domain("student_t_inverse_2t(0, 3)", &[]),
        d("student_t_inverse_2t", "0")
    );
    assert_eq!(
        domain("student_t_inverse_2t(1, 3)", &[]),
        d("student_t_inverse_2t", "1")
    );
    assert_eq!(
        domain("student_t_inverse_2t(-0.5, 3)", &[]),
        d("student_t_inverse_2t", "-0.5")
    );
    let error = eval_text("sqrt(x)", &[("x", "-1e40")]).unwrap_err();
    assert_eq!(error.code(), "ERR_DOMAIN");
    assert_eq!(
        error.params(),
        [
            ("function", "sqrt".to_owned()),
            ("argument", "-1E+40".to_owned())
        ]
    );
    assert_eq!(code("1/0", &[]), "ERR_DIVISION_BY_ZERO");
    assert_eq!(
        code("x/(y-y)", &[("x", "1"), ("y", "2")]),
        "ERR_DIVISION_BY_ZERO"
    );
    // SPEC 2.2: every function is correctly rounded or refused, at every
    // argument of its domain inside the size limit, never wrong. The
    // number layer's older `ERR_ARGUMENT_RANGE` for trigonometric arguments
    // of 1e300 and more is accepted until its change lands.
    match eval_text("sin(x)", &[("x", "1e300")]) {
        Ok(value) => assert_eq!(value, "-0.9857504251603769966090475314298955"),
        Err(error) => assert_eq!(error.code(), "ERR_ARGUMENT_RANGE"),
    }
}

#[test]
fn student_t_truncates_nu() {
    let quantiles = TableQuantiles::standard();
    let run = |alpha: &str, nu: &str| {
        let f = parse("student_t_inverse_2t(a, n)");
        f.evaluate(
            &values(&[("a", alpha), ("n", nu)]),
            &quantiles,
            &mut Work::default(),
        )
        .map(|v| text(&v))
    };
    assert_eq!(
        run("0.05", "10.9").unwrap(),
        "2.228138851986274748395490663201807"
    );
    assert_eq!(
        run("0.05", "10").unwrap(),
        "2.228138851986274748395490663201807"
    );
    assert_eq!(
        run("0.05", "2.9999").unwrap(),
        "4.302652729749463852320943892621175"
    );
    assert_eq!(
        run("0.05", "1.9").unwrap(),
        "12.70620473617470464602167997884209"
    );
    assert_eq!(
        run("0.05", "1").unwrap(),
        "12.70620473617470464602167997884209"
    );
    assert_eq!(
        run("0.0455", "3").unwrap(),
        "3.306829920720111645537690226089903"
    );
    // ν below 1, and alpha outside (0, 1), are domain errors naming them.
    let domain = |argument: &str| EvalError::Domain {
        function: "student_t_inverse_2t",
        argument: argument.to_owned(),
    };
    assert_eq!(run("0.05", "0.3"), Err(domain("0.3")));
    assert_eq!(run("0.05", "0.9999"), Err(domain("0.9999")));
    assert_eq!(run("0.05", "0"), Err(domain("0")));
    assert_eq!(run("0.05", "-7"), Err(domain("-7")));
    assert_eq!(run("1", "0.5"), Err(domain("1")));
    assert_eq!(run("0", "3"), Err(domain("0")));
    let calls: Vec<String> = quantiles
        .calls
        .borrow()
        .iter()
        .map(|c| c.1.clone())
        .collect();
    assert_eq!(calls, ["10", "10", "2", "1", "1", "3"]);
    // Without a quantile function the call is an internal error, not a panic.
    let f = parse("student_t_inverse_2t(0.05, 3)");
    let error = f
        .evaluate(&values(&[]), &NoQuantiles, &mut Work::default())
        .unwrap_err();
    assert_eq!(error.code(), "ERR_INTERNAL");
}

#[test]
fn unknown_identifiers_are_found_before_evaluation() {
    let f = parse("if_zero(1, b, a) + c");
    let error = f
        .evaluate(&values(&[("a", "1")]), &NoQuantiles, &mut Work::default())
        .unwrap_err();
    assert_eq!(
        error,
        EvalError::UnknownIdentifier {
            identifier: "b".to_owned()
        }
    );
    assert_eq!(error.params(), [("identifier", "b".to_owned())]);
    let f = parse("zz + 1/0");
    let error = f
        .evaluate(&values(&[]), &NoQuantiles, &mut Work::default())
        .unwrap_err();
    assert_eq!(error.code(), "ERR_UNKNOWN_IDENTIFIER");
    // Extra values are the caller's to refuse.
    assert_eq!(eval_ok("x", &[("x", "2"), ("y", "3")]), "2");
    // Other kinds of maps.
    let pairs: Vec<(&str, Exact)> = vec![("x", exact("2"))];
    let f = parse("x*x");
    assert_eq!(
        f.evaluate(pairs.as_slice(), &NoQuantiles, &mut Work::default())
            .unwrap(),
        exact("4")
    );
}

#[test]
fn work_is_charged_and_bounded() {
    let f = parse("x + 1");
    let mut work = Work::default();
    f.evaluate(&values(&[("x", "1")]), &NoQuantiles, &mut work)
        .unwrap();
    assert!(work.spent() > 0);
    for limit in [0, 1, 40, 100] {
        let mut work = Work::new(limit);
        let error = f
            .evaluate(&values(&[("x", "1")]), &NoQuantiles, &mut work)
            .unwrap_err();
        assert_eq!(error, EvalError::Real(RealError::WorkExceeded { limit }));
    }
    // A long chain: each squaring doubles the size until the cap.
    let chain = format!("{}x{}", "(".repeat(20), ")^2".repeat(20));
    let f = Formula::parse(&chain, &FormulaLimits::DEFAULT).unwrap();
    let error = f
        .evaluate(&values(&[("x", "3")]), &NoQuantiles, &mut Work::default())
        .unwrap_err();
    assert_eq!(error.code(), "ERR_RESULT_RANGE");
    let mut small = Work::new(100_000);
    let error = f
        .evaluate(&values(&[("x", "3")]), &NoQuantiles, &mut small)
        .unwrap_err();
    assert_eq!(error.code(), "ERR_WORK_EXCEEDED");
}
