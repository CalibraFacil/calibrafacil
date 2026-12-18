//! Tests of the normal quantile (AS 241, PPND16).

use super::*;

/// The coefficients as the paper prints them (Applied Statistics 37(3), 1988,
/// pp. 477-484; the text is that of the algorithm's source at StatLib,
/// lib.stat.cmu.edu/apstat/241), to 20 digits, `D` exponents written `e`.
const PAPER_A: [&str; 8] = [
    "3.3871328727963666080e0",
    "1.3314166789178437745e+2",
    "1.9715909503065514427e+3",
    "1.3731693765509461125e+4",
    "4.5921953931549871457e+4",
    "6.7265770927008700853e+4",
    "3.3430575583588128105e+4",
    "2.5090809287301226727e+3",
];
const PAPER_B: [&str; 8] = [
    "1",
    "4.2313330701600911252e+1",
    "6.8718700749205790830e+2",
    "5.3941960214247511077e+3",
    "2.1213794301586595867e+4",
    "3.9307895800092710610e+4",
    "2.8729085735721942674e+4",
    "5.2264952788528545610e+3",
];
const PAPER_C: [&str; 8] = [
    "1.42343711074968357734e0",
    "4.63033784615654529590e0",
    "5.76949722146069140550e0",
    "3.64784832476320460504e0",
    "1.27045825245236838258e0",
    "2.41780725177450611770e-1",
    "2.27238449892691845833e-2",
    "7.74545014278341407640e-4",
];
const PAPER_D: [&str; 8] = [
    "1",
    "2.05319162663775882187e0",
    "1.67638483018380384940e0",
    "6.89767334985100004550e-1",
    "1.48103976427480074590e-1",
    "1.51986665636164571966e-2",
    "5.47593808499534494600e-4",
    "1.05075007164441684324e-9",
];
const PAPER_E: [&str; 8] = [
    "6.65790464350110377720e0",
    "5.46378491116411436990e0",
    "1.78482653991729133580e0",
    "2.96560571828504891230e-1",
    "2.65321895265761230930e-2",
    "1.24266094738807843860e-3",
    "2.71155556874348757815e-5",
    "2.01033439929228813265e-7",
];
const PAPER_F: [&str; 8] = [
    "1",
    "5.99832206555887937690e-1",
    "1.36929880922735805310e-1",
    "1.48753612908506148525e-2",
    "7.86869131145613259100e-4",
    "1.84631831751005468180e-5",
    "1.42151175831644588870e-7",
    "2.04426310338993978564e-15",
];

fn parsed(texts: &[&str; 8]) -> [f64; 8] {
    texts.map(|text| text.parse::<f64>().unwrap_or(f64::NAN))
}

#[test]
fn the_coefficients_are_the_papers_rounded_once_to_binary64() {
    for (name, ours, paper) in [
        ("A", &A, &PAPER_A),
        ("B", &B, &PAPER_B),
        ("C", &C, &PAPER_C),
        ("D", &D, &PAPER_D),
        ("E", &E, &PAPER_E),
        ("F", &F, &PAPER_F),
    ] {
        let expected = parsed(paper);
        for (index, (a, b)) in ours.iter().zip(expected.iter()).enumerate() {
            assert_eq!(a.to_bits(), b.to_bits(), "coefficient {name}{index}");
        }
    }
}

/// The 100 000 reference quantiles of `ppnd16_reference.py` (mpmath, 50
/// digits): the module's p_k below must be the recipe of that script.
const REFERENCE: &[u8] = include_bytes!("ppnd16_reference.bin");

fn recipe(k: usize) -> f64 {
    let ratio = |numerator: usize, denominator: usize| {
        crate::js::usize_to_f64(numerator) / crate::js::usize_to_f64(denominator)
    };
    let pow2_negative = |exponent: usize| {
        crate::js::pow2(0_i32.saturating_sub(i32::try_from(exponent).unwrap_or(0)))
    };
    let offset = |base: usize| k.saturating_sub(base);
    if k < 40_000 {
        ratio(k.saturating_mul(2).saturating_add(1), 80_000)
    } else if k < 70_000 {
        let j = offset(40_000);
        (1.0 + ratio(j % 600, 600)) * pow2_negative((j / 600).saturating_add(3))
    } else if k < 95_000 {
        let j = offset(70_000);
        1.0 - (1.0 + ratio(j % 500, 500)) * pow2_negative((j / 500).saturating_add(3))
    } else if k < 97_000 {
        let j = offset(95_000);
        (1.0 + ratio(j % 3, 3)) * pow2_negative((j / 3).saturating_add(54))
    } else if k < 99_000 {
        let j = u64::try_from(offset(97_000)).unwrap_or(0);
        f64::from_bits(0.075_f64.to_bits().wrapping_add(j).wrapping_sub(1000))
    } else {
        let j = u64::try_from(offset(99_000)).unwrap_or(0);
        f64::from_bits(0.925_f64.to_bits().wrapping_add(j).wrapping_sub(500))
    }
}

fn reference(k: usize) -> f64 {
    let start = k.saturating_mul(8);
    let mut word = [0u8; 8];
    word.copy_from_slice(&REFERENCE[start..start.saturating_add(8)]);
    f64::from_le_bytes(word)
}

/// The distance between two doubles of the same sign in units in the last
/// place of the second.
fn ulps(a: f64, b: f64) -> u64 {
    a.to_bits().abs_diff(b.to_bits())
}

/// AS 241 states an accuracy of about 1 part in 10^16 (the paper computes in
/// double precision too). Measured against mpmath at 50 digits over the
/// 100 000 points, which reach p = 1e-200 and the neighbourhoods of both
/// region boundaries, the worst case is 7 units in the last place (relative
/// error 8.2e-16) at p = 1.4e-201, far beyond what the module's uniforms reach;
/// over the uniforms' own range, [2^-53, 1 - 2^-53], it is 6 (at p = 0.31, in
/// the central region, where the rounding of the two polynomials and of their
/// quotient adds up to about 3 epsilon). So the accuracy in binary64 is about
/// 1e-15 relative, not the paper's "1 part in 10^16", which is its limit
/// with exact arithmetic. A Monte Carlo sample has a statistical error of
/// 1e-3 and more: the difference is immaterial, and it is stated here so that
/// nobody has to take it on trust. The thresholds are the measurements: 7
/// ulps and a relative error of 1e-15 over everything, 6 ulps over the
/// reachable range.
const MAX_ULPS_ANYWHERE: u64 = 7;
const MAX_ULPS_REACHABLE: u64 = 6;

#[test]
fn the_quantile_agrees_with_mpmath_at_one_hundred_thousand_points() {
    assert_eq!(REFERENCE.len(), 800_000);
    let smallest = super::super::philox::uniform_of_bits(0);
    let largest = super::super::philox::uniform_of_bits(u64::MAX);
    let mut worst = (0, 0);
    let mut worst_reachable = (0, 0);
    let mut worst_relative: f64 = 0.0;
    let mut reachable = 0;
    for k in 0..100_000 {
        let p = recipe(k);
        assert!(p > 0.0 && p < 1.0, "p_{k} = {p}");
        let expected = reference(k);
        let got = standard_normal_quantile(p);
        let distance = ulps(got, expected);
        if distance > worst.0 {
            worst = (distance, k);
        }
        if p >= smallest && p <= largest {
            reachable += 1;
            if distance > worst_reachable.0 {
                worst_reachable = (distance, k);
            }
        }
        let relative = ((got - expected) / expected).abs();
        if relative > worst_relative {
            worst_relative = relative;
        }
    }
    eprintln!(
        "AS 241 against mpmath: worst {} ulps at p_{} = {:e} (relative {worst_relative:e}); over the {reachable} points inside [2^-53, 1 - 2^-53] worst {} ulps at p_{} = {:e}",
        worst.0,
        worst.1,
        recipe(worst.1),
        worst_reachable.0,
        worst_reachable.1,
        recipe(worst_reachable.1)
    );
    assert!(worst.0 <= MAX_ULPS_ANYWHERE);
    assert!(worst_reachable.0 <= MAX_ULPS_REACHABLE);
    assert!(worst_relative <= 1e-15);
}

#[test]
fn the_quantile_has_familiar_values() {
    for (p, z) in [
        (0.5, 0.0),
        (0.975, 1.959_963_984_540_054),
        (0.995, 2.575_829_303_548_901),
        (0.841_344_746_068_542_9, 1.0),
        (0.977_249_868_051_820_8, 2.0),
    ] {
        let got = standard_normal_quantile(p);
        assert!(
            (got - z).abs() <= 4.0 * f64::EPSILON * crate::js::math_max(z.abs(), 1.0),
            "p = {p}: {got} vs {z}"
        );
    }
}

#[test]
fn the_quantile_is_odd_monotone_and_refuses_what_is_not_a_probability() {
    for k in 0..2000_u64 {
        let u = uniform_of_bits_for_test(k.wrapping_mul(0x9E37_79B9_7F4A_7C15));
        assert_eq!(
            standard_normal_quantile(u).to_bits(),
            (-standard_normal_quantile(1.0 - u)).to_bits(),
            "u = {u}"
        );
    }
    let mut previous = f64::NEG_INFINITY;
    for k in 1..2000 {
        let p = crate::js::usize_to_f64(k) / 2000.0;
        let z = standard_normal_quantile(p);
        assert!(z > previous);
        previous = z;
    }
    for p in [0.0, 1.0, -0.5, 1.5, f64::NAN, f64::INFINITY] {
        assert!(standard_normal_quantile(p).is_nan());
    }
    let smallest = crate::js::pow2(-53);
    let tail = standard_normal_quantile(smallest);
    assert!(tail.is_finite() && tail < -8.0);
}

fn uniform_of_bits_for_test(bits: u64) -> f64 {
    super::super::philox::uniform_of_bits(bits)
}
