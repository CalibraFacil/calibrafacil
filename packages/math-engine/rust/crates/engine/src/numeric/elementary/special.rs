//! The special cases of `pow` and of the other six functions, one explicit
//! row each, with the answer the C standard (Annex F) and `e_pow.c`'s list of
//! 23 cases give. The rows are not taken from `libm`: they are what the
//! function must be.

use super::power::pow;
use super::{inverse, trig};
use crate::js;

const INF: f64 = f64::INFINITY;
const NAN: f64 = f64::NAN;

fn same(actual: f64, expected: f64) -> bool {
    (actual.is_nan() && expected.is_nan()) || actual.to_bits() == expected.to_bits()
}

fn check_rows(rows: &[(f64, f64, f64)], what: &str) {
    for &(x, y, expected) in rows {
        let actual = pow(x, y);
        assert!(
            same(actual, expected),
            "{what}: pow({x:e}, {y:e}) = {actual:e} [{:016x}], expected {expected:e} [{:016x}]",
            actual.to_bits(),
            expected.to_bits()
        );
    }
}

#[test]
fn rule_1_anything_to_the_zero_is_one() {
    let rows = [
        (2.0, 0.0, 1.0),
        (2.0, -0.0, 1.0),
        (-2.0, 0.0, 1.0),
        (0.0, 0.0, 1.0),
        (-0.0, 0.0, 1.0),
        (-0.0, -0.0, 1.0),
        (INF, 0.0, 1.0),
        (-INF, 0.0, 1.0),
        (NAN, 0.0, 1.0),
        (NAN, -0.0, 1.0),
        (5e-324, 0.0, 1.0),
        (f64::MAX, -0.0, 1.0),
    ];
    check_rows(&rows, "x ** 0");
}

#[test]
fn rule_2_one_to_anything_is_one() {
    let rows = [
        (1.0, 2.0, 1.0),
        (1.0, -2.0, 1.0),
        (1.0, 0.5, 1.0),
        (1.0, INF, 1.0),
        (1.0, -INF, 1.0),
        (1.0, NAN, 1.0),
        (1.0, 1e300, 1.0),
        (1.0, -5e-324, 1.0),
    ];
    check_rows(&rows, "1 ** y");
}

#[test]
fn rules_3_and_4_nan_is_contagious_except_where_the_answer_is_one() {
    let rows = [
        (2.0, NAN, NAN),
        (-2.0, NAN, NAN),
        (0.0, NAN, NAN),
        (-0.0, NAN, NAN),
        (INF, NAN, NAN),
        (-INF, NAN, NAN),
        (-1.0, NAN, NAN),
        (NAN, 1.0, NAN),
        (NAN, -1.0, NAN),
        (NAN, 2.0, NAN),
        (NAN, 0.5, NAN),
        (NAN, INF, NAN),
        (NAN, -INF, NAN),
        (NAN, NAN, NAN),
    ];
    check_rows(&rows, "NaN");
}

#[test]
fn rules_5_to_9_infinite_exponents() {
    let rows = [
        (2.0, INF, INF),
        (-2.0, INF, INF),
        (1e300, INF, INF),
        (-1.0000000000000002, INF, INF),
        (2.0, -INF, 0.0),
        (-2.0, -INF, 0.0),
        (f64::MAX, -INF, 0.0),
        (0.5, INF, 0.0),
        (-0.5, INF, 0.0),
        (0.9999999999999999, INF, 0.0),
        (-0.9999999999999999, INF, 0.0),
        (5e-324, INF, 0.0),
        (0.0, INF, 0.0),
        (-0.0, INF, 0.0),
        (0.5, -INF, INF),
        (-0.5, -INF, INF),
        (0.9999999999999999, -INF, INF),
        (5e-324, -INF, INF),
        (0.0, -INF, INF),
        (-0.0, -INF, INF),
        (-1.0, INF, 1.0),
        (-1.0, -INF, 1.0),
    ];
    check_rows(&rows, "infinite exponent");
}

#[test]
fn rules_10_to_15_zero_base() {
    let rows = [
        (0.0, 1.0, 0.0),
        (0.0, 2.0, 0.0),
        (0.0, 0.5, 0.0),
        (0.0, 3.0, 0.0),
        (0.0, 5e-324, 0.0),
        (0.0, 1e300, 0.0),
        (0.0, 2147483649.0, 0.0),
        (-0.0, 2.0, 0.0),
        (-0.0, 4.0, 0.0),
        (-0.0, 0.5, 0.0),
        (-0.0, 1.5, 0.0),
        (-0.0, 5e-324, 0.0),
        (-0.0, 1e300, 0.0),
        (-0.0, 9007199254740992.0, 0.0),
        (-0.0, 4503599627370496.0, 0.0),
        (0.0, -1.0, INF),
        (0.0, -2.0, INF),
        (0.0, -0.5, INF),
        (0.0, -3.0, INF),
        (0.0, -5e-324, INF),
        (0.0, -1e300, INF),
        (-0.0, -2.0, INF),
        (-0.0, -4.0, INF),
        (-0.0, -0.5, INF),
        (-0.0, -1.5, INF),
        (-0.0, -5e-324, INF),
        (-0.0, -9007199254740992.0, INF),
        (-0.0, 1.0, -0.0),
        (-0.0, 3.0, -0.0),
        (-0.0, 5.0, -0.0),
        (-0.0, 1048577.0, -0.0),
        (-0.0, 2097153.0, -0.0),
        (-0.0, 2147483649.0, -0.0),
        (-0.0, 4503599627370497.0, -0.0),
        (-0.0, 9007199254740991.0, -0.0),
        (-0.0, -1.0, -INF),
        (-0.0, -3.0, -INF),
        (-0.0, -5.0, -INF),
        (-0.0, -1048577.0, -INF),
        (-0.0, -2147483649.0, -INF),
        (-0.0, -9007199254740991.0, -INF),
    ];
    check_rows(&rows, "zero base");
}

#[test]
fn rules_16_to_19_infinite_base() {
    let rows = [
        (INF, 1.0, INF),
        (INF, 2.0, INF),
        (INF, 0.5, INF),
        (INF, 5e-324, INF),
        (INF, 1e300, INF),
        (INF, INF, INF),
        (INF, -1.0, 0.0),
        (INF, -2.0, 0.0),
        (INF, -0.5, 0.0),
        (INF, -5e-324, 0.0),
        (INF, -INF, 0.0),
        (-INF, 1.0, -INF),
        (-INF, 3.0, -INF),
        (-INF, 2147483649.0, -INF),
        (-INF, 9007199254740991.0, -INF),
        (-INF, 2.0, INF),
        (-INF, 4.0, INF),
        (-INF, 0.5, INF),
        (-INF, 1.5, INF),
        (-INF, 5e-324, INF),
        (-INF, 9007199254740992.0, INF),
        (-INF, INF, INF),
        (-INF, -1.0, -0.0),
        (-INF, -3.0, -0.0),
        (-INF, -2147483649.0, -0.0),
        (-INF, -2.0, 0.0),
        (-INF, -4.0, 0.0),
        (-INF, -0.5, 0.0),
        (-INF, -1.5, 0.0),
        (-INF, -5e-324, 0.0),
        (-INF, -9007199254740992.0, 0.0),
        (-INF, -INF, 0.0),
    ];
    check_rows(&rows, "infinite base");
}

#[test]
fn rules_20_and_21_exponent_one_and_minus_one() {
    let rows = [
        (5.0, 1.0, 5.0),
        (-5.0, 1.0, -5.0),
        (0.1, 1.0, 0.1),
        (1e-300, 1.0, 1e-300),
        (5e-324, 1.0, 5e-324),
        (-0.0, 1.0, -0.0),
        (0.0, 1.0, 0.0),
        (INF, 1.0, INF),
        (-INF, 1.0, -INF),
        (f64::MAX, 1.0, f64::MAX),
        (5.0, -1.0, 0.2),
        (-5.0, -1.0, -0.2),
        (4.0, -1.0, 0.25),
        (0.1, -1.0, 1.0 / 0.1),
        (3.0, -1.0, 1.0 / 3.0),
        (5e-324, -1.0, INF),
        (-5e-324, -1.0, -INF),
        (f64::MAX, -1.0, 1.0 / f64::MAX),
        (INF, -1.0, 0.0),
        (-INF, -1.0, -0.0),
        (0.0, -1.0, INF),
        (-0.0, -1.0, -INF),
    ];
    check_rows(&rows, "x ** (+-1)");
}

#[test]
fn rule_22_negative_base_with_an_integer_exponent() {
    let rows = [
        (-2.0, 2.0, 4.0),
        (-2.0, 3.0, -8.0),
        (-2.0, 4.0, 16.0),
        (-2.0, 5.0, -32.0),
        (-2.0, -2.0, 0.25),
        (-2.0, -3.0, -0.125),
        (-3.0, 3.0, -27.0),
        (-3.0, 4.0, 81.0),
        (-10.0, 3.0, -1000.0),
        (-10.0, 2.0, 100.0),
        (-1.0, 3.0, -1.0),
        (-1.0, 2.0, 1.0),
        (-1.0, 1048575.0, -1.0),
        (-1.0, 1048576.0, 1.0),
        (-1.0, 1048577.0, -1.0),
        (-1.0, 2097151.0, -1.0),
        (-1.0, 2097152.0, 1.0),
        (-1.0, 2097153.0, -1.0),
        (-1.0, 2147483647.0, -1.0),
        (-1.0, 2147483648.0, 1.0),
        (-1.0, 2147483649.0, -1.0),
        (-1.0, 4294967295.0, -1.0),
        (-1.0, 4503599627370496.0, 1.0),
        (-1.0, 4503599627370497.0, -1.0),
        (-1.0, 9007199254740991.0, -1.0),
        (-1.0, 9007199254740992.0, 1.0),
        (-1.0, 9007199254740994.0, 1.0),
        (-1.0, 1.8446744073709552e19, 1.0),
        (-1.0, 1e300, 1.0),
        (-1.0, -1.0, -1.0),
        (-1.0, -2147483649.0, -1.0),
        (-1.0, -9007199254740991.0, -1.0),
        (-1.0, -9007199254740992.0, 1.0),
        (-1.0, -1e300, 1.0),
        (-2.0, 1.8446744073709552e19, INF),
        (-2.0, 3.6893488147419103e19, INF),
        (-2.0, -1.8446744073709552e19, 0.0),
        (-0.5, 1.8446744073709552e19, 0.0),
        (-0.5, -3.6893488147419103e19, INF),
        (-2.0, 9007199254740991.0, -INF),
        (-2.0, 1e300, INF),
        (-0.5, 1e300, 0.0),
        (-2.0, -9007199254740991.0, -0.0),
        (-2.0, -9007199254740992.0, 0.0),
        (-0.5, 1025.0, -f64::from_bits(1 << 49)),
        (-0.5, 1075.0, -0.0),
        (-0.5, 1024.0, f64::from_bits(1 << 50)),
        (-2.0, 1025.0, -INF),
        (-2.0, 1024.0, INF),
        (-2.0, 1023.0, -f64::from_bits(0x7fe0000000000000)),
        (-2.0, -1074.0, 5e-324),
        (-2.0, -1075.0, -0.0),
        (-2.0, -1076.0, 0.0),
        (-2.0, -1073.0, -f64::from_bits(2)),
    ];
    check_rows(&rows, "negative base, integer exponent");
}

#[test]
fn rule_23_negative_base_with_a_non_integer_exponent_is_nan() {
    let rows = [
        (-2.0, 0.5, NAN),
        (-8.0, 1.0 / 3.0, NAN),
        (-1.0, 0.5, NAN),
        (-1.0, 1.5, NAN),
        (-2.0, 2.5, NAN),
        (-2.0, -0.5, NAN),
        (-1.0, 1048576.5, NAN),
        (-1.0, 2097152.5, NAN),
        (-1.0, 4503599627370495.5, NAN),
        (-1.0, 5e-324, NAN),
        (-1.0, -5e-324, NAN),
        (-1.0, 0.9999999999999999, NAN),
        (-1.0, 1.0000000000000002, NAN),
        (-1e300, 0.5, NAN),
        (-5e-324, 0.5, NAN),
        (-f64::MAX, 1.5, NAN),
        (-2.0, 1.0000000000000002, NAN),
    ];
    check_rows(&rows, "negative base, non-integer exponent");
}

#[test]
fn exponents_two_and_a_half() {
    let rows = [
        (3.0, 2.0, 9.0),
        (-3.0, 2.0, 9.0),
        (-0.0, 2.0, 0.0),
        (INF, 2.0, INF),
        (-INF, 2.0, INF),
        (1e200, 2.0, INF),
        (-1e200, 2.0, INF),
        (1e-200, 2.0, 0.0),
        (-1e-200, 2.0, 0.0),
        (4.0, 0.5, 2.0),
        (9.0, 0.5, 3.0),
        (2.0, 0.5, 2.0_f64.sqrt()),
        (5e-324, 0.5, 5e-324_f64.sqrt()),
        (0.0, 0.5, 0.0),
        (-0.0, 0.5, 0.0),
        (INF, 0.5, INF),
        (-4.0, 0.5, NAN),
        (-INF, 0.5, INF),
    ];
    check_rows(&rows, "y = 2 and y = 1/2");
}

#[test]
fn overflow_underflow_and_the_subnormal_results() {
    let two_to_1023 = f64::from_bits(0x7fe0000000000000);
    let rows = [
        (2.0, 10.0, 1024.0),
        (2.0, 1023.0, two_to_1023),
        (2.0, 1024.0, INF),
        (2.0, 1025.0, INF),
        (4.0, 512.0, INF),
        (4.0, 511.0, f64::from_bits(0x7fd0000000000000)),
        (10.0, 309.0, INF),
        (10.0, 400.0, INF),
        (-10.0, 309.0, -INF),
        (10.0, -325.0, 0.0),
        (10.0, -400.0, 0.0),
        (-10.0, -325.0, -0.0),
        (2.0, -1022.0, f64::MIN_POSITIVE),
        (2.0, -1023.0, f64::from_bits(1 << 51)),
        (2.0, -1060.0, f64::from_bits(1 << 14)),
        (2.0, -1073.0, f64::from_bits(2)),
        (2.0, -1074.0, f64::from_bits(1)),
        (2.0, -1075.0, 0.0),
        (2.0, -1076.0, 0.0),
        (0.5, 1022.0, f64::MIN_POSITIVE),
        (0.5, 1023.0, f64::from_bits(1 << 51)),
        (0.5, 1074.0, f64::from_bits(1)),
        (0.5, 1075.0, 0.0),
        (0.5, -1023.0, two_to_1023),
        (0.5, -1024.0, INF),
        (1e300, 2.0, INF),
        (-1e300, 3.0, -INF),
        (1e-300, 2.0, 0.0),
        (-1e-300, 3.0, -0.0),
        (1e300, 1e300, INF),
        (1e-300, 1e300, 0.0),
        (1e300, -1e300, 0.0),
        (1e-300, -1e300, INF),
        (2.0, 4294967296.0, INF),
        (2.0, -4294967296.0, 0.0),
        (0.5, 4294967296.0, 0.0),
        (0.5, -4294967296.0, INF),
        (2.0, 2147483649.0, INF),
        (2.0, 1.8446744073709552e19, INF),
        (2.0, -1.8446744073709552e19, 0.0),
        (0.5, 3.6893488147419103e19, 0.0),
        (0.5, -3.6893488147419103e19, INF),
        (2.0, 1e300, INF),
        (0.5, 1e300, 0.0),
        (2.0, f64::MAX, INF),
        (0.5, -f64::MAX, INF),
        (f64::MAX, 2.0, INF),
        (f64::MAX, f64::MAX, INF),
        (5e-324, 2.0, 0.0),
        (5e-324, -1.0, INF),
    ];
    check_rows(&rows, "range");
}

#[test]
fn the_power_to_one_plus_epsilon_takes_the_series_branch() {
    let one_plus = 1.0000000000000002;
    let one_minus = 0.9999999999999999;
    for (x, y) in [
        (one_plus, 4294967296.0),
        (one_plus, 1099511627776.0),
        (one_plus, -4294967296.0),
        (one_minus, 4294967296.0),
        (one_minus, -1099511627776.0),
        (one_plus, 2147483649.0),
        (one_plus, 4503599627370496.0),
    ] {
        let actual = pow(x, y);
        let reference = libm::pow(x, y);
        assert!(same(actual, reference), "pow({x:e}, {y:e})");
        assert!(
            actual.is_finite() && actual > 0.0,
            "pow({x:e}, {y:e}) = {actual:e}"
        );
    }
    assert!(pow(one_plus, 4294967296.0) > 1.0);
    assert!(pow(one_minus, 4294967296.0) < 1.0);
    assert!(pow(one_plus, -4294967296.0) < 1.0);
}

#[test]
fn the_ecmascript_wrapper_differs_from_c_in_two_places_only() {
    use crate::numeric::elementary as public;
    assert!(public::pow(1.0, NAN).is_nan());
    assert!(public::pow(-1.0, INF).is_nan());
    assert!(public::pow(1.0, INF).is_nan());
    assert!(public::pow(1.0, -INF).is_nan());
    assert!(public::pow(-1.0, -INF).is_nan());
    assert_eq!(public::pow(NAN, 0.0), 1.0);
    assert_eq!(public::pow(2.0, 10.0), 1024.0);
    assert_eq!(pow(1.0, NAN), 1.0);
    assert_eq!(pow(-1.0, INF), 1.0);
}

#[test]
fn trigonometric_special_values() {
    for f in [
        trig::sin,
        trig::cos,
        trig::tan,
        inverse::asin,
        inverse::acos,
    ] {
        assert!(f(NAN).is_nan());
    }
    assert!(inverse::atan(NAN).is_nan());
    for f in [trig::sin, trig::cos, trig::tan] {
        assert!(f(INF).is_nan());
        assert!(f(-INF).is_nan());
    }
    assert_eq!(trig::sin(0.0).to_bits(), 0.0_f64.to_bits());
    assert_eq!(trig::sin(-0.0).to_bits(), (-0.0_f64).to_bits());
    assert_eq!(trig::tan(-0.0).to_bits(), (-0.0_f64).to_bits());
    assert_eq!(trig::cos(0.0), 1.0);
    assert_eq!(trig::cos(-0.0), 1.0);
    assert_eq!(trig::sin(5e-324).to_bits(), 5e-324_f64.to_bits());
    assert_eq!(trig::tan(-5e-324).to_bits(), (-5e-324_f64).to_bits());
    assert_eq!(trig::cos(5e-324), 1.0);
    assert_eq!(inverse::asin(0.0).to_bits(), 0.0_f64.to_bits());
    assert_eq!(inverse::asin(-0.0).to_bits(), (-0.0_f64).to_bits());
    assert_eq!(inverse::asin(1.0), std::f64::consts::FRAC_PI_2);
    assert_eq!(inverse::asin(-1.0), -std::f64::consts::FRAC_PI_2);
    assert_eq!(inverse::asin(0.5).to_bits(), 0x3fe0c152382d7366);
    assert!(inverse::asin(1.0000000000000002).is_nan());
    assert!(inverse::asin(-1.0000000000000002).is_nan());
    assert!(inverse::asin(INF).is_nan());
    assert_eq!(inverse::acos(1.0).to_bits(), 0.0_f64.to_bits());
    assert_eq!(inverse::acos(-1.0), std::f64::consts::PI);
    assert_eq!(inverse::acos(0.0), std::f64::consts::FRAC_PI_2);
    assert_eq!(inverse::acos(0.5).to_bits(), 0x3ff0c152382d7366);
    assert!(inverse::acos(1.0000000000000002).is_nan());
    assert!(inverse::acos(-INF).is_nan());
    assert_eq!(inverse::atan(0.0).to_bits(), 0.0_f64.to_bits());
    assert_eq!(inverse::atan(-0.0).to_bits(), (-0.0_f64).to_bits());
    assert_eq!(inverse::atan(INF), std::f64::consts::FRAC_PI_2);
    assert_eq!(inverse::atan(-INF), -std::f64::consts::FRAC_PI_2);
    assert_eq!(inverse::atan(1.0), std::f64::consts::FRAC_PI_4);
    assert_eq!(inverse::atan(-1.0), -std::f64::consts::FRAC_PI_4);
    assert_eq!(inverse::atan(1e300), std::f64::consts::FRAC_PI_2);
    assert_eq!(inverse::atan(5e-324).to_bits(), 5e-324_f64.to_bits());
}

#[test]
fn sin_of_huge_arguments_is_the_known_value() {
    assert_eq!(js::math_sign(trig::sin(1e300)), -1.0);
    assert_eq!(trig::sin(1e300).to_bits(), libm::sin(1e300).to_bits());
    assert_eq!(trig::sin(1e22).to_bits(), libm::sin(1e22).to_bits());
}
