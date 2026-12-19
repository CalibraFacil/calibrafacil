//! The pinned doubles of `exp`, `log`, `log1p` and `log10`: 80 bit patterns
//! (with the mpmath references and their ulp bounds), the 50 000-argument
//! digest, the special values and the monotonicity checks, as the engine's
//! first implementation pinned them.

#![allow(
    clippy::float_cmp,
    clippy::excessive_precision,
    clippy::unreadable_literal,
    clippy::approx_constant,
    reason = "test code: the tables are the reference's, digit for digit, and exact comparison is the point"
)]

use super::*;
use crate::binary64::from_decimal_text;

fn hex(value: f64) -> String {
    format!("{:016x}", value.to_bits())
}

/// Doubles between two values of the same sign: 0 when they are the same double.
fn ulps_apart(a: f64, b: f64) -> u64 {
    a.to_bits().abs_diff(b.to_bits())
}

type Row = (f64, f64, &'static str);

// [x, f(x) from mpmath at 20 significant digits, the double the engine returns]
const EXP: [Row; 20] = [
    (-745.0, 2.8223507304719370764e-324, "0000000000000001"),
    (-708.4, 2.2171190816642651031e-308, "000ff15b469edf89"),
    (-100.25, 2.8971980832101478072e-44, "36e4acd31e167ebb"),
    (-20.0, 2.061153622438557828e-9, "3e21b48655f37267"),
    (-1.5, 0.22313016014842982893, "3fcc8f87724b5c1d"),
    (
        -0.6931471805599453,
        0.5000000000000000116,
        "3fe0000000000000",
    ),
    (-0.35, 0.70468808971871345, "3fe68cce09671f71"),
    (-1e-5, 0.99999000004999983333, "3fefffeb07515653"),
    (1e-10, 1.0000000001, "3ff000000006df38"),
    (0.1, 1.1051709180756476309, "3ff1aec7b35a00d4"),
    (
        0.34657359027997264,
        1.4142135623730950324,
        "3ff6a09e667f3bcc",
    ),
    (0.5, 1.6487212707001281468, "3ffa61298e1e069c"),
    (1.0, 2.7182818284590452354, "4005bf0a8b145769"),
    (
        1.0397207708399179,
        2.8284271247461898422,
        "4006a09e667f3bcc",
    ),
    (2.5, 12.182493960703473438, "40285d6fd931e0bb"),
    (10.0, 22026.465794806716517, "40d5829dcf950560"),
    (37.5, 1.9321599304402836208e+16, "4351293919c201e5"),
    (100.0, 2.6881171418161354484e+43, "48f3494a9b171bf5"),
    (500.123, 1.587300572532893164e+217, "6d0705c1dda5a69c"),
    (709.78, 1.7928227943945156209e+308, "7fefe9ce5c4c52b4"),
];

const LOG: [Row; 20] = [
    (5e-324, -744.44007192138126231, "c0874385446d71c3"),
    (
        2.2250738585072014e-308,
        -708.39641853226410622,
        "c086232bdd7abcd2",
    ),
    (1e-300, -690.77552789821370518, "c085963447f87fb5"),
    (1e-10, -23.025850929940456804, "c037069e2aa2aa5b"),
    (0.001, -6.9077552789821370312, "c01ba18a998fffa0"),
    (0.1, -2.3025850929940456285, "c0026bb1bbb55515"),
    (0.5, -0.69314718055994530942, "bfe62e42fefa39ef"),
    (
        0.7071067811865476,
        -0.34657359027997258635,
        "bfd62e42fefa39ee",
    ),
    (0.9999999, -1.0000000494736474329e-7, "be7ad7f2b1049b9f"),
    (1.0000001, 9.9999995058387045178e-8, "3e7ad7f2847b6492"),
    (1.25, 0.22314355131420975577, "3fcc8ff7c79a9a22"),
    (
        1.4142135623730951,
        0.34657359027997272307,
        "3fd62e42fefa39f0",
    ),
    (2.0, 0.69314718055994530942, "3fe62e42fefa39ef"),
    (
        2.718281828459045,
        0.99999999999999994682,
        "3ff0000000000000",
    ),
    (3.14159, 1.1447290411851783439, "3ff250cf662abf9a"),
    (10.0, 2.302585092994045684, "40026bb1bbb55516"),
    (1000.0, 6.9077552789821370521, "401ba18a998fffa0"),
    (123456.789, 11.723646487185881016, "40277281cad8a844"),
    (1e100, 230.25850929940456842, "406cc845b54b54f2"),
    (
        1.7976931348623157e308,
        709.78271289338399673,
        "40862e42fefa39ef",
    ),
];

const LOG1P: [Row; 20] = [
    (-0.999999, -13.81551055793551844, "c02ba18a998fc064"),
    (-0.9, -2.3025850929940459061, "c0026bb1bbb55516"),
    (-0.5, -0.69314718055994530942, "bfe62e42fefa39ef"),
    (
        -0.2928932188134525,
        -0.34657359027997266486,
        "bfd62e42fefa39ef",
    ),
    (-0.1, -0.1053605156578263074, "bfbaf8e8210a415e"),
    (-1e-5, -1.0000050000333336651e-5, "bee4f8bc681e6006"),
    (-1e-10, -1.0000000000500000364e-10, "bddb7cdfd9dda4e3"),
    (-1e-20, -9.9999999999999994516e-21, "bbc79ca10c924223"),
    (1e-20, 9.9999999999999994515e-21, "3bc79ca10c924223"),
    (1e-10, 9.9999999995000003644e-11, "3ddb7cdfd9d1d693"),
    (1e-5, 9.9999500003333316514e-6, "3ee4f8aea9ae7317"),
    (0.01, 0.0099503308531680830543, "3f8460d6ccca3677"),
    (0.1, 0.09531017980432486509, "3fb8663f793c46c7"),
    (
        0.41421356237309503,
        0.34657359027997264456,
        "3fd62e42fefa39ef",
    ),
    (0.5, 0.40546510810816438198, "3fd9f323ecbf984c"),
    (1.0, 0.69314718055994530942, "3fe62e42fefa39ef"),
    (3.0, 1.3862943611198906188, "3ff62e42fefa39ef"),
    (1e5, 11.512935464920228753, "4027069f7a2d94f6"),
    (1e16, 36.841361487904731044, "40426bb1bbb55516"),
    (1e300, 690.77552789821370526, "4085963447f87fb5"),
];

const LOG10: [Row; 20] = [
    (5e-324, -323.30621534311580366, "c07434e6420f4374"),
    (1e-300, -299.99999999999999999, "c072c00000000000"),
    (1e-10, -9.9999999999999999842, "c024000000000000"),
    (0.001, -2.999999999999999991, "c008000000000000"),
    (0.02, -1.6989700043360187957, "bffb2efb2bd82180"),
    (0.3, -0.52287874528033757878, "bfe0bb6c34d81502"),
    (0.5, -0.30102999566398119521, "bfd34413509f79ff"),
    (0.9, -0.045757490560675114695, "bfa76d869b02a02e"),
    (1.1, 0.041392685158225075817, "3fa5316c0a18add6"),
    (2.0, 0.30102999566398119521, "3fd34413509f79ff"),
    (3.0, 0.4771212547196624373, "3fde8927964fd5fd"),
    (7.0, 0.84509804001425683071, "3feb0b0b0b78cc3f"),
    (9.99, 0.99956548822598231796, "3feffc70c34481fc"),
    (20.0, 1.3010299956639811952, "3ff4d104d427de80"),
    (50.0, 1.6989700043360188048, "3ffb2efb2bd82180"),
    (1234.5, 3.0914910942679510818, "4008bb5faece0c80"),
    (65536.0, 4.8164799306236991234, "40134413509f79ff"),
    (1e15, 15.0, "402e000000000000"),
    (3e22, 22.477121254719662437, "40367a249e593f58"),
    (
        1.7976931348623157e308,
        308.25471555991674385,
        "40734413509f79ff",
    ),
];

fn check(rows: &[Row], f: fn(f64) -> f64, bound: u64, name: &str) {
    for &(x, reference, pinned) in rows {
        assert_eq!(hex(f(x)), pinned, "{name}({x})");
        assert!(
            ulps_apart(f(x), reference) <= bound,
            "{name}({x}) against mpmath"
        );
    }
}

#[test]
fn exp_rows() {
    check(&EXP, exp, 1, "exp");
}

#[test]
fn log_rows() {
    check(&LOG, log, 1, "log");
}

#[test]
fn log1p_rows() {
    check(&LOG1P, log1p, 1, "log1p");
}

#[test]
fn log10_rows() {
    check(&LOG10, log10, 2, "log10");
}

/// The xorshift sweep of the spec: 50 000 arguments, one digest.
fn sweep_digest(
    exp: fn(f64) -> f64,
    log: fn(f64) -> f64,
    log1p: fn(f64) -> f64,
    log10: fn(f64) -> f64,
) -> u64 {
    let mut state: u64 = 0x243f6a8885a308d3;
    let mut uniform = || {
        state ^= state << 13;
        state ^= state >> 7;
        state ^= state << 17;
        binary64::u64_to_f64(state >> 11) / 9007199254740992.0
    };
    let mut digest: u64 = 0;
    for _ in 0..50000 {
        let x = uniform() * 50.0;
        digest = digest
            .wrapping_mul(1000003)
            .wrapping_add(exp(x - 25.0).to_bits())
            .wrapping_add(log(x + 1e-9).to_bits().wrapping_mul(3))
            .wrapping_add(log1p(x - 0.99).to_bits().wrapping_mul(5))
            .wrapping_add(log10(x + 1e-9).to_bits().wrapping_mul(7));
    }
    digest
}

#[test]
fn sweep_of_50000_arguments_has_the_pinned_digest() {
    assert_eq!(
        format!("{:x}", sweep_digest(exp, log, log1p, log10)),
        "dbe92cac9d5f61c8"
    );
}

#[test]
fn exp_limits_and_special_values() {
    assert_eq!(exp(0.0), 1.0);
    assert_eq!(exp(-0.0), 1.0);
    assert_eq!(exp(1.0), E);
    assert_eq!(E.to_bits(), std::f64::consts::E.to_bits());
    assert_eq!(exp(f64::INFINITY), f64::INFINITY);
    assert_eq!(exp(f64::NEG_INFINITY), 0.0);
    assert!(exp(f64::NAN).is_nan());
    assert_eq!(exp(709.782712893384), 1.7976931348622732e308);
    assert_eq!(exp(709.7827128933841), f64::INFINITY);
    assert_eq!(exp(-745.1332191019411), 5e-324);
    assert_eq!(exp(-745.1332191019412), 0.0);
    assert_eq!(exp(1e-300), 1.0);
}

#[test]
fn log_special_values() {
    assert_eq!(log(1.0), 0.0);
    assert_eq!(log(0.0), f64::NEG_INFINITY);
    assert_eq!(log(-0.0), f64::NEG_INFINITY);
    assert!(log(-1.0).is_nan());
    assert_eq!(log(f64::INFINITY), f64::INFINITY);
    assert!(log(f64::NAN).is_nan());
    assert_eq!(log(std::f64::consts::E), 1.0);
}

#[test]
fn log1p_special_values() {
    assert_eq!(log1p(0.0), 0.0);
    assert_eq!(log1p(-1.0), f64::NEG_INFINITY);
    assert!(log1p(-1.5).is_nan());
    assert_eq!(log1p(f64::INFINITY), f64::INFINITY);
    assert!(log1p(f64::NAN).is_nan());
    assert_eq!(log1p(1e-300), 1e-300);
    assert_eq!(log1p(-1e-300), -1e-300);
}

#[test]
fn log10_is_exact_at_every_power_of_ten_a_double_holds() {
    for power in -307..=308 {
        assert_eq!(
            log10(from_decimal_text(&format!("1e{power}"))),
            f64::from(power),
            "log10(1e{power})"
        );
    }
    assert_eq!(log10(0.0), f64::NEG_INFINITY);
    assert!(log10(-1.0).is_nan());
    assert_eq!(log10(f64::INFINITY), f64::INFINITY);
}

#[test]
fn exp_and_log_do_not_step_backwards_across_their_reduction_boundaries() {
    for boundary in [
        0.34657359027997264,
        1.0397207708399179,
        -0.34657359027997264,
        -1.0397207708399179,
    ] {
        let mut previous = exp(boundary - 1e-13);
        for step in 1..=2000 {
            let value = exp(boundary - 1e-13 + f64::from(step) * 1e-16);
            assert!(value >= previous);
            previous = value;
        }
    }
    for boundary in [
        std::f64::consts::SQRT_2,
        std::f64::consts::FRAC_1_SQRT_2,
        1.0,
    ] {
        let mut previous = log(boundary - 1e-13);
        for step in 1..=2000 {
            let value = log(boundary - 1e-13 + f64::from(step) * 1e-16);
            assert!(value >= previous);
            previous = value;
        }
    }
}

/// `Math.SQRT2`, `Math.SQRT1_2` are the std constants (checked in Node:
/// Math.SQRT2 === 1.4142135623730951, Math.SQRT1_2 === 0.7071067811865476).
#[test]
fn math_constants_are_the_std_ones() {
    assert_eq!(std::f64::consts::SQRT_2, 1.4142135623730951);
    assert_eq!(std::f64::consts::FRAC_1_SQRT_2, 0.7071067811865476);
}

/// The ECMAScript cases where `**` is not C's `pow`, from Node:
/// 1 ** NaN, (-1) ** Infinity, 1 ** -Infinity are NaN; NaN ** 0 is 1;
/// 2 ** 0.5 is 1.4142135623730951; (-8) ** (1/3) is NaN.
#[test]
fn pow_follows_ecmascript_at_its_edges() {
    assert!(pow(1.0, f64::NAN).is_nan());
    assert!(pow(-1.0, f64::INFINITY).is_nan());
    assert!(pow(1.0, f64::NEG_INFINITY).is_nan());
    assert_eq!(pow(f64::NAN, 0.0), 1.0);
    assert_eq!(pow(2.0, 0.5), 1.4142135623730951);
    assert!(pow(-8.0, 1.0 / 3.0).is_nan());
    assert_eq!(pow(0.0, -1.0), f64::INFINITY);
    assert_eq!(pow(-0.0, -1.0), f64::NEG_INFINITY);
}

/// The libm wrappers are pinned values. The bit patterns are Node 26.13.1's
/// `Math.sin(1)`, `Math.cos(1)`, `Math.tan(1)`, `Math.asin(0.5)`,
/// `Math.acos(0.5)`, `Math.atan(1)` and `10 ** 0.3`; `libm =0.2.16` gives the
/// same doubles here. The test holds them fixed across targets and
/// toolchains (the reference has no single answer: Bun may differ).
#[test]
fn libm_wrappers_are_pinned() {
    type Unary = fn(f64) -> f64;
    let rows: [(Unary, f64, &str); 6] = [
        (sin, 1.0, "3feaed548f090cee"),
        (cos, 1.0, "3fe14a280fb5068c"),
        (tan, 1.0, "3ff8eb245cbee3a6"),
        (asin, 0.5, "3fe0c152382d7366"),
        (acos, 0.5, "3ff0c152382d7366"),
        (atan, 1.0, "3fe921fb54442d18"),
    ];
    for (f, x, pinned) in rows {
        assert_eq!(hex(f(x)), pinned);
    }
    assert_eq!(hex(pow(10.0, 0.3)), "3fffec982d5bb8af");
}

/// Information for the review, not a requirement: whether the `libm` crate's
/// exp, log, log1p and log10 reproduce the reference's pinned doubles.
#[test]
fn libm_against_the_pinned_rows() {
    let mut differing = Vec::new();
    type Unary = fn(f64) -> f64;
    let tables: [(&[Row; 20], Unary, Unary, &str); 4] = [
        (&EXP, exp, libm::exp, "exp"),
        (&LOG, log, libm::log, "log"),
        (&LOG1P, log1p, libm::log1p, "log1p"),
        (&LOG10, log10, libm::log10, "log10"),
    ];
    for (rows, ours, theirs, name) in tables {
        for &(x, _, _) in rows {
            if ours(x).to_bits() != theirs(x).to_bits() {
                differing.push(format!(
                    "{name}({x}): ours {} libm {}",
                    hex(ours(x)),
                    hex(theirs(x))
                ));
            }
        }
    }
    let digest = sweep_digest(libm::exp, libm::log, libm::log1p, libm::log10);
    println!(
        "libm against the 80 pinned rows: {} differ {:?}",
        differing.len(),
        differing
    );
    println!("libm sweep digest: {digest:x} (the reference's is dbe92cac9d5f61c8)");
}
