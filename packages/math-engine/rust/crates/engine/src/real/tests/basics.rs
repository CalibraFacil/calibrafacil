use crate::real::{self, Exact, NumberLimits, Work};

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

/// Every function the number layer names has the name the formula language
/// uses for it, and every error its stable code, written with the function
/// where it has one.
#[test]
fn every_function_has_its_name_and_every_error_its_code() {
    use crate::real::{Function, RealError};
    let names = [
        (Function::Sqrt, "sqrt"),
        (Function::Exp, "exp"),
        (Function::Log, "log"),
        (Function::Log10, "log10"),
        (Function::Sin, "sin"),
        (Function::Cos, "cos"),
        (Function::Tan, "tan"),
        (Function::Asin, "asin"),
        (Function::Acos, "acos"),
        (Function::Atan, "atan"),
        (Function::Pow, "pow"),
        (Function::Pi, "pi"),
        (Function::Divide, "divide"),
        (Function::NormalCdf, "normal_cdf"),
        (Function::NormalQuantile, "normal_quantile"),
        (Function::StudentTCdf, "student_t_cdf"),
        (Function::StudentTQuantile, "student_t_quantile"),
        (Function::CoverageFactor, "coverage_factor"),
        (Function::StudentTInverse2t, "student_t_inverse_2t"),
    ];
    for (function, name) in names {
        assert_eq!(function.name(), name);
        let error = RealError::Domain {
            function,
            arguments: Vec::new(),
        };
        assert_eq!(error.to_string(), format!("ERR_DOMAIN in {name}"));
    }
    let cases = [
        (
            RealError::DivisionByZero {
                function: Function::Divide,
                arguments: Vec::new(),
            },
            "ERR_DIVISION_BY_ZERO in divide",
        ),
        (
            RealError::RoundingUndecided {
                function: Function::CoverageFactor,
                arguments: Vec::new(),
                precision_bits: 9,
            },
            "ERR_ROUNDING_UNDECIDED in coverage_factor",
        ),
        (
            RealError::ResultRange {
                function: Function::Exp,
                arguments: Vec::new(),
            },
            "ERR_RESULT_RANGE in exp",
        ),
        (RealError::ValueSize { max_bits: 7 }, "ERR_RESULT_RANGE"),
        (RealError::WorkExceeded { limit: 7 }, "ERR_WORK_EXCEEDED"),
        (RealError::NumberSyntax { at: 3 }, "ERR_INVALID_NUMBER"),
        (
            RealError::Internal { what: "defect" },
            "ERR_INTERNAL: defect",
        ),
    ];
    for (error, text) in cases {
        assert_eq!(error.to_string(), text);
    }
}
