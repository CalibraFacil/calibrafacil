//! Every row of SPEC 4.2's table, the zero-factor rule, `u ^ v` at `u = 0`
//! and the non-smooth check.

use crate::v1::formula::{EvalError, Function, NoQuantiles};
use crate::v1::real::{self, Exact, Work};

use super::support::{TableQuantiles, diff, diff_text, exact, parse, values};

/// `∂f/∂symbol` as an exact value.
fn d(source: &str, pairs: &[(&str, &str)], symbol: &str) -> Exact {
    let result = diff(source, pairs, &[symbol]).unwrap_or_else(|e| panic!("{source}: {e}"));
    result.sensitivity(symbol).unwrap().clone()
}

fn err(source: &str, pairs: &[(&str, &str)], wanted: &[&str]) -> EvalError {
    diff(source, pairs, wanted).unwrap_err()
}

/// Exact arithmetic for the expected values.
fn w() -> Work {
    Work::default()
}

fn rn(f: fn(&Exact, &mut Work) -> Result<real::Evaluation, real::RealError>, x: &str) -> Exact {
    f(&exact(x), &mut w()).unwrap().value
}

fn mul(a: &Exact, b: &Exact) -> Exact {
    a.mul(b, &mut w()).unwrap()
}

fn div(a: &Exact, b: &Exact) -> Exact {
    a.div(b, &mut w()).unwrap()
}

fn add(a: &Exact, b: &Exact) -> Exact {
    a.add(b, &mut w()).unwrap()
}

#[test]
fn rational_rows() {
    let xy = [("x", "3"), ("y", "-2/7")];
    assert_eq!(d("x + y", &xy, "x"), exact("1"));
    assert_eq!(d("x - y", &xy, "y"), exact("-1"));
    assert_eq!(d("x * y", &xy, "x"), exact("-2/7"));
    assert_eq!(d("x * y", &xy, "y"), exact("3"));
    assert_eq!(d("x / y", &xy, "x"), exact("-7/2"));
    assert_eq!(
        d("x / y", &xy, "y"),
        exact("-3").div(&exact("4/49"), &mut w()).unwrap()
    );
    assert_eq!(d("x ^ 3", &xy, "x"), exact("27"));
    assert_eq!(d("x ^ -2", &xy, "x"), exact("-2/27"));
    assert_eq!(d("-x", &xy, "x"), exact("-1"));
    assert_eq!(
        d("x*x*x - 3*x^2*y", &xy, "x"),
        exact("27")
            .sub(&exact("36/7").neg(&mut w()).unwrap(), &mut w())
            .unwrap()
    );
    // u ^ n at u = 0: n = 0 multiplies nothing, n = 1 is 1, n = 2 is 0.
    let zero = [("x", "0")];
    assert_eq!(d("x ^ 0", &zero, "x"), exact("0"));
    assert_eq!(d("x ^ 1", &zero, "x"), exact("1"));
    assert_eq!(d("x ^ 2", &zero, "x"), exact("0"));
    assert_eq!(d("(2*x) ^ 3", &[("x", "1/2")], "x"), exact("6"));
    // Exponent written as a non-integer literal whose value is an integer.
    assert_eq!(d("x ^ 2.0", &xy, "x"), exact("6"));
    // A wanted symbol the formula does not use is zero; repeated names once.
    let result = diff("x * 2", &xy, &["z", "x", "x"]).unwrap();
    assert_eq!(
        result.sensitivities,
        [
            ("x".to_owned(), exact("2")),
            ("z".to_owned(), Exact::zero())
        ]
    );
    assert_eq!(result.value, exact("6"));
    // A symbol not wanted is a constant.
    let result = diff("x * y", &xy, &["y"]).unwrap();
    assert_eq!(result.sensitivities.len(), 1);
    // Cancellation leaves an exact zero.
    assert_eq!(d("x - x", &xy, "x"), Exact::zero());
    assert_eq!(d("x * 0", &xy, "x"), Exact::zero());
}

#[test]
fn rounded_rows() {
    // sqrt(u): u′ / (2 · RN34(√u)), the node's own value.
    assert_eq!(d("sqrt(x)", &[("x", "4")], "x"), exact("0.25"));
    let root2 = rn(real::sqrt, "2");
    assert_eq!(
        d("sqrt(x)", &[("x", "2")], "x"),
        div(&exact("1"), &add(&root2, &root2))
    );
    assert_eq!(
        d("sqrt(3*x)", &[("x", "2/3")], "x"),
        div(&exact("3"), &add(&root2, &root2))
    );
    // exp(u): RN34(exp u) · u′.
    assert_eq!(d("exp(x)", &[("x", "1")], "x"), rn(real::exp, "1"));
    assert_eq!(
        d("exp(2*x)", &[("x", "0.5")], "x"),
        mul(&exact("2"), &rn(real::exp, "1"))
    );
    // log(u): u′ / u.
    assert_eq!(d("log(x)", &[("x", "3")], "x"), exact("1/3"));
    // log10(u): u′ / (u · RN34(ln 10)).
    let ln10 = rn(real::log, "10");
    assert_eq!(
        d("log10(x)", &[("x", "2")], "x"),
        div(&exact("1"), &mul(&exact("2"), &ln10))
    );
    // sin(u): RN34(cos u) · u′; cos(u): −RN34(sin u) · u′.
    assert_eq!(d("sin(x)", &[("x", "1")], "x"), rn(real::cos, "1"));
    assert_eq!(
        d("cos(x)", &[("x", "1")], "x"),
        rn(real::sin, "1").neg(&mut w()).unwrap()
    );
    // tan(u): (1 + RN34(tan u)²) · u′, the node's own value.
    let t = rn(real::tan, "1");
    assert_eq!(
        d("tan(x)", &[("x", "1")], "x"),
        add(&exact("1"), &mul(&t, &t))
    );
    // asin, acos: ±u′ / RN34(√(1 − u²)).
    assert_eq!(d("asin(x)", &[("x", "0.6")], "x"), exact("1.25"));
    assert_eq!(d("acos(x)", &[("x", "0.6")], "x"), exact("-1.25"));
    let root = rn(real::sqrt, "0.75");
    assert_eq!(d("asin(x)", &[("x", "0.5")], "x"), div(&exact("1"), &root));
    // atan(u): u′ / (1 + u²).
    assert_eq!(d("atan(x)", &[("x", "2")], "x"), exact("0.2"));
    // pi(), a literal: 0.
    assert_eq!(
        d("pi() * x + 7", &[("x", "1")], "x"),
        rn(|_, w| real::pi(w), "0")
    );
    // u ^ v, v not an integer: RN34(u^v) · (v′ · RN34(ln u) + v · u′ / u).
    let p = real::pow(&exact("2"), &exact("0.5"), &mut w())
        .unwrap()
        .value;
    let ln2 = rn(real::log, "2");
    let xy = [("x", "2"), ("y", "0.5")];
    assert_eq!(
        d("x ^ y", &xy, "x"),
        div(&mul(&p, &exact("0.5")), &exact("2"))
    );
    assert_eq!(d("x ^ y", &xy, "y"), mul(&p, &ln2));
    assert_eq!(d("x ^ x", &[("x", "0.5")], "x"), {
        let p = real::pow(&exact("0.5"), &exact("0.5"), &mut w())
            .unwrap()
            .value;
        let ln = rn(real::log, "0.5");
        add(&mul(&p, &ln), &mul(&p, &exact("1")))
    });
    // u ^ v with v an integer value and v′ ≠ 0: u^n · RN34(ln u) · v′.
    let xy = [("x", "3"), ("y", "2")];
    assert_eq!(d("x ^ y", &xy, "x"), exact("6"));
    assert_eq!(d("x ^ y", &xy, "y"), mul(&exact("9"), &rn(real::log, "3")));
    assert_eq!(d("2 ^ y", &[("y", "0")], "y"), rn(real::log, "2"));
}

#[test]
fn rows_where_the_rule_divides_by_zero() {
    let undefined = |function: &'static str, quantity: &str| EvalError::DerivativeUndefined {
        function,
        quantity: quantity.to_owned(),
    };
    assert_eq!(
        err("sqrt(x)", &[("x", "0")], &["x"]),
        undefined("sqrt", "x")
    );
    assert_eq!(
        err("asin(x)", &[("x", "1")], &["x"]),
        undefined("asin", "x")
    );
    assert_eq!(
        err("acos(x)", &[("x", "-1")], &["x"]),
        undefined("acos", "x")
    );
    // The quantity is the first, by name, the rule cannot give.
    assert_eq!(
        err(
            "sqrt(z*x - y)",
            &[("x", "1"), ("y", "2"), ("z", "2")],
            &["z", "y", "x"]
        ),
        undefined("sqrt", "x")
    );
    let error = err("sqrt(x)", &[("x", "0")], &["x"]);
    assert_eq!(error.code(), "ERR_DERIVATIVE_UNDEFINED");
    assert_eq!(
        error.params(),
        [
            ("function", "sqrt".to_owned()),
            ("quantity", "x".to_owned())
        ]
    );
    // ... but not when the factor u′ is zero.
    assert!(diff("sqrt(0*x)", &[("x", "5")], &["x"]).is_ok());
    assert!(diff("sqrt(y)", &[("y", "0")], &["x"]).is_ok());
    assert!(diff("acos(0*x+1)", &[("x", "5")], &["x"]).is_ok());
    assert!(diff("asin(1 + 0*x)", &[("x", "5")], &["x"]).is_ok());
}

#[test]
fn power_at_zero() {
    let undefined = |quantity: &str| EvalError::DerivativeUndefined {
        function: "pow",
        quantity: quantity.to_owned(),
    };
    // v′ = 0 and v above 1: zero.
    assert_eq!(d("x ^ 1.5", &[("x", "0")], "x"), Exact::zero());
    assert_eq!(d("x ^ y", &[("x", "0"), ("y", "2.5")], "x"), Exact::zero());
    // v at or below 1: undefined.
    assert_eq!(err("x ^ 0.5", &[("x", "0")], &["x"]), undefined("x"));
    assert_eq!(
        err("x ^ y", &[("x", "0"), ("y", "0.5")], &["x"]),
        undefined("x")
    );
    // v′ ≠ 0: undefined, for that quantity, whatever u′.
    assert_eq!(
        err("x ^ y", &[("x", "0"), ("y", "2.5")], &["x", "y"]),
        undefined("y")
    );
    assert_eq!(
        err("x ^ y", &[("x", "0"), ("y", "2.5")], &["y"]),
        undefined("y")
    );
    assert_eq!(
        err("x ^ y", &[("x", "0"), ("y", "0.5")], &["x", "y"]),
        undefined("x")
    );
    assert_eq!(
        err(
            "b ^ (a * 0 + 2.5 + b)",
            &[("a", "1"), ("b", "0")],
            &["a", "b"]
        ),
        undefined("b")
    );
    // Neither u′ nor v′: nothing is asked.
    assert_eq!(d("(0*x) ^ 0.5", &[("x", "1")], "x"), Exact::zero());
    assert_eq!(d("y ^ 0.5", &[("y", "0"), ("x", "1")], "x"), Exact::zero());
    // v an integer at the estimate and v′ ≠ 0: needs u > 0; the value
    // exists, its derivative in v does not.
    assert_eq!(
        err("x ^ y", &[("x", "0"), ("y", "2")], &["y"]),
        undefined("y")
    );
    assert_eq!(
        err("x ^ y", &[("x", "0"), ("y", "1")], &["x", "y"]),
        undefined("y")
    );
    assert_eq!(
        err("x ^ y", &[("x", "-2"), ("y", "2")], &["y"]),
        undefined("y")
    );
    assert_eq!(d("x ^ y", &[("x", "-2"), ("y", "2")], "x"), exact("-4"));
    // The value's own errors come first, wherever they are.
    assert_eq!(
        err("(x ^ y) ^ -3", &[("x", "0"), ("y", "2.5")], &["x", "y"]),
        EvalError::DivisionByZero
    );
    assert_eq!(
        err("log10(acos(q))", &[("q", "1")], &["q"]),
        EvalError::Domain {
            function: "log10",
            argument: "0".to_owned()
        }
    );
    assert_eq!(
        err("acos(q) + 1/(q - 1)", &[("q", "1")], &["q"]),
        EvalError::DivisionByZero
    );
    assert_eq!(
        err("sqrt(q) + log(q)", &[("q", "0")], &["q"]).code(),
        "ERR_DOMAIN"
    );
    // Among derivative failures, the first quantity by name, at its first
    // failure in the walk.
    assert_eq!(
        err("x ^ 0.5 + sqrt(y)", &[("x", "0"), ("y", "0")], &["x", "y"]),
        undefined("x")
    );
    assert_eq!(
        err("sqrt(y) + x ^ 0.5", &[("x", "0"), ("y", "0")], &["x", "y"]),
        undefined("x")
    );
    assert_eq!(
        err("sqrt(y) + x ^ 0.5", &[("x", "0"), ("y", "0")], &["y"]),
        EvalError::DerivativeUndefined {
            function: "sqrt",
            quantity: "y".to_owned()
        }
    );
    assert_eq!(
        err("sqrt(x) + asin(x)", &[("x", "0")], &["x"]),
        EvalError::DerivativeUndefined {
            function: "sqrt",
            quantity: "x".to_owned()
        }
    );
    // A quantity the failure does not concern goes on: x ^ y with x = -2,
    // y = 2 fails for y (it needs ln x) and not for x.
    assert_eq!(
        err(
            "x ^ y + sqrt(z)",
            &[("x", "-2"), ("y", "2"), ("z", "0")],
            &["x", "y", "z"]
        ),
        undefined("y")
    );
    assert_eq!(
        err(
            "x ^ y + sqrt(a)",
            &[("x", "-2"), ("y", "2"), ("a", "0")],
            &["x", "y", "a"]
        ),
        EvalError::DerivativeUndefined {
            function: "sqrt",
            quantity: "a".to_owned()
        }
    );
    assert_eq!(
        err("x ^ y", &[("x", "0"), ("y", "-0.5")], &["x"]),
        EvalError::DivisionByZero
    );
    assert_eq!(
        err("x ^ y", &[("x", "-1"), ("y", "0.5")], &["x"]).code(),
        "ERR_DOMAIN"
    );
}

/// The groupings of SPEC 4.2 are observable through the size limit: each
/// of these fits only in the grouping the table gives.
#[test]
fn groupings_are_the_tables() {
    // (u′ − q·v′)/v: with v = exp(9801), v² would pass 2^16384.
    let (_, s) = diff_text("1 / exp(9800 + z)", &[("z", "1")], &["z"]);
    assert_eq!(s.len(), 1);
    // P·(v·u′/u + L·v′) on a large power.
    let big = "x ^ 3000.5";
    assert!(diff(big, &[("x", "10")], &["x"]).is_ok());
}

/// Work spent by `differentiate` beyond `evaluate`.
fn extra_work(source: &str, pairs: &[(&str, &str)], wanted: &[&str]) -> u64 {
    let f = parse(source);
    let vals = values(pairs);
    let mut a = Work::default();
    f.evaluate(&vals, &NoQuantiles, &mut a).unwrap();
    let mut b = Work::default();
    f.differentiate(&vals, wanted, &NoQuantiles, &mut b)
        .unwrap();
    b.spent() - a.spent()
}

#[test]
fn a_zero_factor_is_not_evaluated() {
    // Each formula against one of the same shape without the rounded
    // function: a rounded function and the exact operations around it cost
    // more than 3000 units, so nearly equal extra work means it was not
    // computed for the derivative (the products differ by the operands'
    // sizes only).
    let pairs = [("x", "0.3"), ("y", "0.7")];
    for (rounded, plain) in [
        ("sin(y) * x", "abs(y) * x"),
        ("cos(y) + x", "abs(y) + x"),
        ("asin(y) * x", "abs(y) * x"),
        ("acos(y) * x", "abs(y) * x"),
        ("log10(y) * x", "abs(y) * x"),
        ("sqrt(y) * x", "abs(y) * x"),
        ("tan(y) * x", "abs(y) * x"),
        ("y ^ 0.5 + x", "y * 0.5 + x"),
        ("log(0*x + 2)", "-(0*x + 2)"),
        ("sin(0*x) + exp(y*0)", "-(0*x) + -(y*0)"),
    ] {
        let a = extra_work(rounded, &pairs, &["x"]);
        let b = extra_work(plain, &pairs, &["x"]);
        assert!(a.abs_diff(b) < 1500, "{rounded}: {a} against {plain}: {b}");
    }
    for (rounded, plain) in [
        ("sin(x)", "-x"),
        ("cos(x)", "-x"),
        ("asin(x)", "-x"),
        ("acos(x)", "-x"),
        ("log10(x)", "-x"),
        ("y ^ x", "y * x"),
    ] {
        let a = extra_work(rounded, &pairs, &["x"]);
        let b = extra_work(plain, &pairs, &["x"]);
        assert!(a > b + 3000, "{rounded}: {a} against {plain}: {b}");
    }
    // Wanting nothing costs nothing beyond the evaluation.
    assert!(extra_work("sin(x) * cos(y) + exp(x) ^ 0.3", &pairs, &[]) < 100);
}

#[test]
fn non_smooth_functions_refuse_a_wanted_symbol() {
    let nd = |source: &str, wanted: &[&str]| match err(
        source,
        &[("x", "1"), ("y", "2"), ("t", "0")],
        wanted,
    ) {
        EvalError::NonDifferentiable { function, quantity } => (function, quantity),
        other => panic!("{source}: {other}"),
    };
    for function in ["abs", "floor", "ceil", "round"] {
        let source = format!("{function}(x) + y");
        assert_eq!(nd(&source, &["x"]).1, "x");
        assert!(diff(&source, &[("x", "1"), ("y", "2")], &["y"]).is_ok());
    }
    assert_eq!(
        nd("min(y, abs(x))", &["x"]),
        (Function::Min, "x".to_owned())
    );
    assert_eq!(
        nd("abs(y) + min(x, 1)", &["x", "y"]),
        (Function::Abs, "y".to_owned())
    );
    assert_eq!(
        nd("max(x, y)", &["y", "x"]),
        (Function::Max, "x".to_owned())
    );
    // Every argument of if_zero, taken or not.
    assert_eq!(
        nd("if_zero(t, 1, x)", &["x"]),
        (Function::IfZero, "x".to_owned())
    );
    assert_eq!(
        nd("if_zero(x, 1, 2)", &["x"]),
        (Function::IfZero, "x".to_owned())
    );
    assert_eq!(
        nd("student_t_inverse_2t(0.05, x)", &["x"]),
        (Function::StudentTInverse2t, "x".to_owned())
    );
    // Checked before anything is evaluated.
    assert_eq!(nd("log(-1) + abs(x)", &["x"]).0, Function::Abs);
    let error = err("abs(x)", &[("x", "1")], &["x"]);
    assert_eq!(error.code(), "ERR_NON_DIFFERENTIABLE_MODEL");
    assert_eq!(
        error.params(),
        [("function", "abs".to_owned()), ("quantity", "x".to_owned())]
    );
    // Unknown identifiers come before it.
    assert_eq!(
        err("abs(x) + q", &[("x", "1")], &["x"]).code(),
        "ERR_UNKNOWN_IDENTIFIER"
    );
    // Not wanted: a constant, and the function evaluates.
    let (value, sensitivities) = diff_text(
        "abs(x) * y + if_zero(t, 3, x)",
        &[("x", "-1.5"), ("y", "2"), ("t", "0")],
        &["y"],
    );
    assert_eq!(value, "6");
    assert_eq!(sensitivities, ["y=1.5"]);
    assert_eq!(
        nd("abs(x) * y + if_zero(t, 3*y, x)", &["y"]),
        (Function::IfZero, "y".to_owned())
    );
    let quantiles = TableQuantiles::standard();
    let f = parse("student_t_inverse_2t(0.05, n) * u");
    let result = f
        .differentiate(
            &values(&[("n", "10"), ("u", "2")]),
            &["u"],
            &quantiles,
            &mut w(),
        )
        .unwrap();
    assert_eq!(
        result.sensitivity("u").unwrap(),
        &exact("2.228138851986274748395490663201807")
    );
}

#[test]
fn value_is_the_evaluations() {
    for (source, pairs) in [
        ("sin(x)^2 + cos(x)^2", vec![("x", "0.3")]),
        ("x^y + y^x", vec![("x", "1.7"), ("y", "0.4")]),
        ("if_zero(x - 1, 2, 3) * x", vec![("x", "1")]),
        ("log10(x) / sqrt(x)", vec![("x", "7")]),
    ] {
        let f = parse(source);
        let vals = values(&pairs);
        let value = f.evaluate(&vals, &NoQuantiles, &mut w()).unwrap();
        let wanted: Vec<&str> = f.variables().collect();
        let dual = f.differentiate(&vals, &wanted, &NoQuantiles, &mut w());
        match dual {
            Ok(result) => assert_eq!(result.value, value, "{source}"),
            Err(error) => assert_eq!(error.code(), "ERR_NON_DIFFERENTIABLE_MODEL", "{source}"),
        }
    }
}
