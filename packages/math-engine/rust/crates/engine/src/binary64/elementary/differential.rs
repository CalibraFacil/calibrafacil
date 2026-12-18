//! The ports of `sin`, `cos`, `tan`, `asin`, `acos`, `atan` and `pow` against
//! the `libm =0.2.16` crate they come from, with zero tolerance: every result
//! must have the same 64 bits (a NaN is the same as any NaN). `libm` is a
//! dev-dependency here, the oracle and nothing else.
//!
//! The regular tests run a few hundred thousand arguments per function; the
//! `#[ignore]`d ones run 20 million (`FULL`), with
//! `cargo test --release -p calibra-math-engine --lib elementary::differential -- --ignored`.

use super::accuracy::reduce_at;
use super::sweep::{Rng, pow_pair, special_grid, unary_argument};
use super::{inverse, power, rem_pio2, scalbn, trig};
use crate::binary64;

const REGULAR: usize = 300_000;
const FULL: usize = 20_000_000;

fn same_bits(a: f64, b: f64) -> bool {
    (a.is_nan() && b.is_nan()) || a.to_bits() == b.to_bits()
}

fn assert_unary(name: &str, ours: fn(f64) -> f64, theirs: fn(f64) -> f64, count: usize, seed: u64) {
    let mut rng = Rng::new(seed);
    let mut mismatches = Vec::new();
    let mut total = 0usize;
    for index in 0..count {
        let x = unary_argument(&mut rng, index);
        let (a, b) = (ours(x), theirs(x));
        if !same_bits(a, b) {
            total = total.saturating_add(1);
            if mismatches.len() < 8 {
                mismatches.push(format!(
                    "{name}({x:e}) [{:016x}]: ours {:016x} libm {:016x}",
                    x.to_bits(),
                    a.to_bits(),
                    b.to_bits()
                ));
            }
        }
    }
    assert!(
        total == 0,
        "{name}: {total} of {count} differ from libm, first: {mismatches:#?}"
    );
}

fn assert_pow(count: usize, seed: u64) {
    let mut rng = Rng::new(seed);
    let mut mismatches = Vec::new();
    let mut total = 0usize;
    let mut check = |x: f64, y: f64| {
        let (a, b) = (power::pow(x, y), libm::pow(x, y));
        if !same_bits(a, b) {
            total = total.saturating_add(1);
            if mismatches.len() < 8 {
                mismatches.push(format!(
                    "pow({x:e}, {y:e}) [{:016x}, {:016x}]: ours {:016x} libm {:016x}",
                    x.to_bits(),
                    y.to_bits(),
                    a.to_bits(),
                    b.to_bits()
                ));
            }
        }
    };
    for (x, y) in special_grid() {
        check(x, y);
    }
    for index in 0..count {
        let (x, y) = pow_pair(&mut rng, index);
        check(x, y);
    }
    assert!(
        total == 0,
        "pow: {total} of {count} differ from libm, first: {mismatches:#?}"
    );
}

#[test]
fn sin_agrees_with_libm() {
    assert_unary("sin", trig::sin, libm::sin, REGULAR, 0x51);
}

#[test]
fn cos_agrees_with_libm() {
    assert_unary("cos", trig::cos, libm::cos, REGULAR, 0xc05);
}

#[test]
fn tan_agrees_with_libm() {
    assert_unary("tan", trig::tan, libm::tan, REGULAR, 0x7a2);
}

#[test]
fn asin_agrees_with_libm() {
    assert_unary("asin", inverse::asin, libm::asin, REGULAR, 0xa51);
}

#[test]
fn acos_agrees_with_libm() {
    assert_unary("acos", inverse::acos, libm::acos, REGULAR, 0xac05);
}

#[test]
fn atan_agrees_with_libm() {
    assert_unary("atan", inverse::atan, libm::atan, REGULAR, 0xa7a2);
}

#[test]
fn pow_agrees_with_libm() {
    assert_pow(REGULAR, 0x90b);
}

#[test]
#[ignore = "20 million arguments: cargo test --release -p calibra-math-engine --lib elementary::differential -- --ignored"]
fn sin_agrees_with_libm_on_20_million_arguments() {
    assert_unary("sin", trig::sin, libm::sin, FULL, 0x5100_0001);
}

#[test]
#[ignore = "20 million arguments: cargo test --release -p calibra-math-engine --lib elementary::differential -- --ignored"]
fn cos_agrees_with_libm_on_20_million_arguments() {
    assert_unary("cos", trig::cos, libm::cos, FULL, 0xc050_0002);
}

#[test]
#[ignore = "20 million arguments: cargo test --release -p calibra-math-engine --lib elementary::differential -- --ignored"]
fn tan_agrees_with_libm_on_20_million_arguments() {
    assert_unary("tan", trig::tan, libm::tan, FULL, 0x7a20_0003);
}

#[test]
#[ignore = "20 million arguments: cargo test --release -p calibra-math-engine --lib elementary::differential -- --ignored"]
fn asin_agrees_with_libm_on_20_million_arguments() {
    assert_unary("asin", inverse::asin, libm::asin, FULL, 0xa510_0004);
}

#[test]
#[ignore = "20 million arguments: cargo test --release -p calibra-math-engine --lib elementary::differential -- --ignored"]
fn acos_agrees_with_libm_on_20_million_arguments() {
    assert_unary("acos", inverse::acos, libm::acos, FULL, 0xac05_0005);
}

#[test]
#[ignore = "20 million arguments: cargo test --release -p calibra-math-engine --lib elementary::differential -- --ignored"]
fn atan_agrees_with_libm_on_20_million_arguments() {
    assert_unary("atan", inverse::atan, libm::atan, FULL, 0xa7a2_0006);
}

#[test]
#[ignore = "20 million pairs: cargo test --release -p calibra-math-engine --lib elementary::differential -- --ignored"]
fn pow_agrees_with_libm_on_20_million_pairs() {
    assert_pow(FULL, 0x90b0_0007);
}

/// The sweeps must reach what they are meant to: results that are NaN, zero,
/// subnormal, infinite and negative for `pow`; reductions of every size for
/// the trigonometric functions.
#[test]
fn the_sweeps_reach_every_regime() {
    let mut rng = Rng::new(0xc0de);
    let (mut nan, mut zero, mut subnormal, mut infinite, mut negative, mut finite) =
        (0usize, 0usize, 0usize, 0usize, 0usize, 0usize);
    for index in 0..REGULAR {
        let (x, y) = pow_pair(&mut rng, index);
        let r = power::pow(x, y);
        if r.is_nan() {
            nan = nan.saturating_add(1);
        } else if r == 0.0 {
            zero = zero.saturating_add(1);
        } else if r.is_infinite() {
            infinite = infinite.saturating_add(1);
        } else if r.is_subnormal() {
            subnormal = subnormal.saturating_add(1);
        } else {
            finite = finite.saturating_add(1);
        }
        if r.is_sign_negative() && !r.is_nan() {
            negative = negative.saturating_add(1);
        }
    }
    assert!(
        nan > 1000 && zero > 1000 && subnormal > 300 && infinite > 1000 && negative > 1000,
        "pow regimes: nan {nan}, zero {zero}, subnormal {subnormal}, infinite {infinite}, negative {negative}, finite {finite}"
    );

    let mut rng = Rng::new(0xc0df);
    let (mut small, mut medium, mut large, mut huge, mut special) =
        (0usize, 0usize, 0usize, 0usize, 0usize);
    for index in 0..REGULAR {
        let x = unary_argument(&mut rng, index);
        let magnitude = x.abs();
        if !magnitude.is_finite() {
            special = special.saturating_add(1);
        } else if magnitude <= std::f64::consts::FRAC_PI_4 {
            small = small.saturating_add(1);
        } else if magnitude < 1048576.0 * std::f64::consts::FRAC_PI_2 {
            medium = medium.saturating_add(1);
        } else if magnitude < 1e22 {
            large = large.saturating_add(1);
        } else {
            huge = huge.saturating_add(1);
        }
    }
    assert!(
        small > 10_000 && medium > 10_000 && large > 5_000 && huge > 10_000 && special > 100,
        "reduction sizes: small {small}, medium {medium}, large {large}, huge {huge}, special {special}"
    );
}

#[test]
fn the_large_arguments_of_the_reduction_agree_with_libm() {
    for x in [
        1e22,
        1e300,
        1.7976931348623157e308,
        binary64::pow2(1023),
        binary64::pow2(1000),
        binary64::pow2(500),
        binary64::pow2(100),
        binary64::pow2(60),
        binary64::pow2(53),
        binary64::pow2(30),
        binary64::pow2(21),
        6381956970095103.0 * binary64::pow2(797),
        1647099.0 * binary64::pow2(100),
        8.0e15,
        1.0e15,
        1.0e10,
    ] {
        for signed in [x, -x] {
            assert!(
                same_bits(trig::sin(signed), libm::sin(signed)),
                "sin({signed:e})"
            );
            assert!(
                same_bits(trig::cos(signed), libm::cos(signed)),
                "cos({signed:e})"
            );
            assert!(
                same_bits(trig::tan(signed), libm::tan(signed)),
                "tan({signed:e})"
            );
        }
    }
    assert_eq!(trig::sin(1e300).to_bits(), libm::sin(1e300).to_bits());
}

#[test]
fn scalbn_agrees_with_libm() {
    let mut rng = Rng::new(0x5ca1);
    let mut values = vec![
        0.0,
        -0.0,
        1.0,
        -1.0,
        1.5,
        f64::MAX,
        -f64::MAX,
        f64::MIN_POSITIVE,
        5e-324,
        -5e-324,
        f64::INFINITY,
        f64::NEG_INFINITY,
        f64::NAN,
        3.0e-310,
        1.7e308,
    ];
    for _ in 0..200 {
        values.push(f64::from_bits(rng.next()));
    }
    let mut counts: Vec<i32> = (-2300..=2300).collect();
    counts.extend([
        i32::MIN,
        i32::MIN + 1,
        -100_000,
        100_000,
        i32::MAX - 1,
        i32::MAX,
    ]);
    for &x in &values {
        for &n in &counts {
            assert!(
                same_bits(scalbn::scalbn(x, n), libm::scalbn(x, n)),
                "scalbn({x:e}, {n})"
            );
        }
    }
}

/// `rem_pio2_large` is exercised through `sin`, `cos` and `tan` at precision 1;
/// the other precisions have no `libm` entry point, so they are held to
/// agree with it: the same quadrant, 1 and 2 the same doubles, 3 and 0 the
/// same value to the digits they carry.
#[test]
fn the_precisions_of_the_large_reduction_agree_with_one_another() {
    let mut rng = Rng::new(0x1a46e);
    let mut checked = 0usize;
    for index in 0..40_000usize {
        let x = unary_argument(&mut rng, index).abs();
        if !x.is_finite() || x < 1048576.0 * std::f64::consts::FRAC_PI_2 {
            continue;
        }
        let (n0, y0) = reduce_at(x, 0);
        let (n1, y1) = reduce_at(x, 1);
        let (n2, y2) = reduce_at(x, 2);
        let (n3, y3) = reduce_at(x, 3);
        assert!(n0 == n1 && n1 == n2 && n2 == n3, "quadrants of {x:e}");
        assert_eq!(
            (y1[0].to_bits(), y1[1].to_bits()),
            (y2[0].to_bits(), y2[1].to_bits()),
            "precisions 1 and 2 of {x:e}"
        );
        assert!(
            ((y3[0] - y1[0]) + (y3[1] - y1[1]) + y3[2]).abs() < 1e-20,
            "precision 3 of {x:e}: {y1:?} {y3:?}"
        );
        assert!(
            (y0[0] - (y1[0] + y1[1])).abs() < 1e-6,
            "precision 0 of {x:e}"
        );
        checked += 1;
    }
    assert!(checked > 5_000, "{checked} large arguments");
    let mut none = [0.0f64; 2];
    assert_eq!(rem_pio2::rem_pio2_large(&[], &mut none, 0, 1), 0);
    assert_eq!(rem_pio2::rem_pio2_large(&[1.0], &mut none, 0, 4), 0);
}

#[test]
fn remainder_agrees_with_libm_fmod() {
    let mut rng = Rng::new(0xf30d);
    let specials = [
        0.0,
        -0.0,
        1.0,
        -1.0,
        0.1,
        3.0,
        f64::INFINITY,
        f64::NEG_INFINITY,
        f64::NAN,
        5e-324,
        f64::MAX,
        4294967296.0,
        1e300,
    ];
    for &a in &specials {
        for &b in &specials {
            assert!(
                same_bits(binary64::remainder(a, b), libm::fmod(a, b)),
                "{a:e} % {b:e}"
            );
        }
    }
    for index in 0..REGULAR {
        let a = unary_argument(&mut rng, index);
        let b = unary_argument(&mut rng, index.wrapping_add(7));
        assert!(
            same_bits(binary64::remainder(a, b), libm::fmod(a, b)),
            "{a:e} % {b:e}"
        );
    }
}
