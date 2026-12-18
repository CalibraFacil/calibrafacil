use crate::v1::real::{self, Exact, NumberLimits, Work};

fn num(text: &str) -> Exact {
    let mut work = Work::default();
    real::parse_decimal(text, &NumberLimits::DEFAULT, &mut work).unwrap()
}

fn text(x: &Exact) -> String {
    let mut work = Work::default();
    real::to_text(x, &mut work).unwrap()
}

type Unary = fn(&Exact, &mut Work) -> Result<real::Evaluation, real::RealError>;

#[test]
fn known_values() {
    let cases: &[(Unary, &str, &str)] = &[
        (real::exp, "1", "2.718281828459045235360287471352662"),
        (real::exp, "-1", "0.3678794411714423215955237701614609"),
        (real::exp, "100", "2.688117141816135448412625551580014E+43"),
        (real::log, "2", "0.6931471805599453094172321214581766"),
        (real::sqrt, "2", "1.414213562373095048801688724209698"),
        (real::sin, "1", "0.841470984807896506652502321630299"),
        (real::cos, "1", "0.5403023058681397174009366074429766"),
        (real::tan, "1", "1.55740772465490223050697480745836"),
        (real::atan, "2", "1.107148717794090503017065460178537"),
        (real::asin, "0.5", "0.5235987755982988730771072305465838"),
        (real::acos, "0.3", "1.266103672779499111259318730412222"),
        (real::log10, "2", "0.301029995663981195213738894724493"),
        (real::sin, "1e22", "-0.8522008497671888017727058937530294"),
    ];
    for (f, x, expected) in cases {
        let mut work = Work::default();
        let got = f(&num(x), &mut work).unwrap();
        assert_eq!(text(&got.value), *expected, "argument {x}");
    }
}

#[test]
fn pi_and_powers() {
    let mut work = Work::default();
    assert_eq!(
        text(&real::pi(&mut work).unwrap().value),
        "3.141592653589793238462643383279503"
    );
    let got = real::pow(&num("2"), &num("0.5"), &mut work).unwrap();
    assert_eq!(text(&got.value), "1.414213562373095048801688724209698");
    let third = num("1").div(&num("3"), &mut work).unwrap();
    let got = real::pow(&num("3"), &third, &mut work).unwrap();
    assert_eq!(text(&got.value), "1.44224957030740838232163831078011");
    let two_thirds = num("2").div(&num("3"), &mut work).unwrap();
    let base = num("8").div(&num("27"), &mut work).unwrap();
    let got = real::pow(&base, &two_thirds, &mut work).unwrap();
    assert!(got.exact);
    assert_eq!(got.value, num("4").div(&num("9"), &mut work).unwrap());
}
