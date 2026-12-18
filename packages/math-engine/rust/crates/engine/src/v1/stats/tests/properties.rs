//! Properties: GUM Table G.2, the closed forms at `ν = 1` and `ν = 2`, round
//! trips, monotonicity, symmetry and the limit `ν → ∞`. Where a property
//! composes two rounded values it is checked within the bound correct
//! rounding implies (a few units of the 34th digit), never more loosely.

use std::cmp::Ordering;

use crate::numeric::bigint::BigInt;
use crate::v1::real::{self, Evaluation, Exact, NumberLimits, Work};
use crate::v1::stats;

fn work() -> Work {
    Work::default()
}

const WIDE: NumberLimits = NumberLimits {
    max_length: 100_000,
    max_digits: 100_000,
    max_exponent: 100_000,
};

fn dec(text: &str) -> Exact {
    real::parse_decimal(text, &WIDE, &mut work()).unwrap()
}

fn ratio(n: i64, d: i64) -> Exact {
    Exact::ratio(BigInt::from_i64(n), BigInt::from_i64(d), &mut work()).unwrap()
}

fn text(x: &Exact) -> String {
    real::to_text(x, &mut work()).unwrap()
}

fn value(result: Result<Evaluation, real::RealError>) -> Exact {
    result.unwrap().value
}

/// `|a − b| <= units·10^−33·|b|` (with `b` the reference).
fn close(a: &Exact, b: &Exact, units: i64) -> bool {
    let mut w = Work::new(u64::MAX);
    let diff = a.sub(b, &mut w).unwrap().abs(&mut w).unwrap();
    let scale = b.abs(&mut w).unwrap();
    let tolerance = scale
        .mul(&Exact::from_i64(units), &mut w)
        .unwrap()
        .div(&dec("1e33"), &mut w)
        .unwrap();
    diff.compare(&tolerance, &mut w).unwrap() != Ordering::Greater
}

// --- GUM Table G.2 ------------------------------------------------------------

/// JCGM 100:2008, Table G.2: `t_p(ν)` for p = 68.27, 90, 95, 95.45, 99 and
/// 99.73 %, as printed (checked against the text of the BIPM's PDF,
/// 2026-12-18). The 68.27, 95.45 and 99.73 columns are those of
/// `k = 1, 2, 3` for the normal distribution, `p = 2Φ(k) − 1`.
const G2: &[(&str, [&str; 6])] = &[
    ("1", ["1.84", "6.31", "12.71", "13.97", "63.66", "235.80"]),
    ("2", ["1.32", "2.92", "4.30", "4.53", "9.92", "19.21"]),
    ("3", ["1.20", "2.35", "3.18", "3.31", "5.84", "9.22"]),
    ("4", ["1.14", "2.13", "2.78", "2.87", "4.60", "6.62"]),
    ("5", ["1.11", "2.02", "2.57", "2.65", "4.03", "5.51"]),
    ("6", ["1.09", "1.94", "2.45", "2.52", "3.71", "4.90"]),
    ("7", ["1.08", "1.89", "2.36", "2.43", "3.50", "4.53"]),
    ("8", ["1.07", "1.86", "2.31", "2.37", "3.36", "4.28"]),
    ("9", ["1.06", "1.83", "2.26", "2.32", "3.25", "4.09"]),
    ("10", ["1.05", "1.81", "2.23", "2.28", "3.17", "3.96"]),
    ("11", ["1.05", "1.80", "2.20", "2.25", "3.11", "3.85"]),
    ("12", ["1.04", "1.78", "2.18", "2.23", "3.05", "3.76"]),
    ("13", ["1.04", "1.77", "2.16", "2.21", "3.01", "3.69"]),
    ("14", ["1.04", "1.76", "2.14", "2.20", "2.98", "3.64"]),
    ("15", ["1.03", "1.75", "2.13", "2.18", "2.95", "3.59"]),
    ("16", ["1.03", "1.75", "2.12", "2.17", "2.92", "3.54"]),
    ("17", ["1.03", "1.74", "2.11", "2.16", "2.90", "3.51"]),
    ("18", ["1.03", "1.73", "2.10", "2.15", "2.88", "3.48"]),
    ("19", ["1.03", "1.73", "2.09", "2.14", "2.86", "3.45"]),
    ("20", ["1.03", "1.72", "2.09", "2.13", "2.85", "3.42"]),
    ("25", ["1.02", "1.71", "2.06", "2.11", "2.79", "3.33"]),
    ("30", ["1.02", "1.70", "2.04", "2.09", "2.75", "3.27"]),
    ("35", ["1.01", "1.70", "2.03", "2.07", "2.72", "3.23"]),
    ("40", ["1.01", "1.68", "2.02", "2.06", "2.70", "3.20"]),
    ("45", ["1.01", "1.68", "2.01", "2.06", "2.69", "3.18"]),
    ("50", ["1.01", "1.68", "2.01", "2.05", "2.68", "3.16"]),
    (
        "100",
        ["1.005", "1.660", "1.984", "2.025", "2.626", "3.077"],
    ),
    (
        "inf",
        ["1.000", "1.645", "1.960", "2.000", "2.576", "3.000"],
    ),
];

/// `2Φ(k) − 1` from the engine's own `normal_cdf` (exact arithmetic on its
/// RN34, within 10^−34 of the true value: far below what moves a printed
/// digit of the table).
fn two_sided(k: i64) -> Exact {
    let mut w = work();
    let phi = value(stats::normal_cdf(&Exact::from_i64(k), &mut w));
    phi.mul(&Exact::from_i64(2), &mut w)
        .unwrap()
        .sub(&Exact::one(), &mut w)
        .unwrap()
}

/// `x` rounded half up to `places` decimals, as text with exactly that many.
fn printed(x: &Exact, places: usize) -> String {
    let mut w = Work::new(u64::MAX);
    let scale = Exact::integer(BigInt::from_u64(10).pow(places)).unwrap();
    let scaled = x
        .mul(&scale, &mut w)
        .unwrap()
        .add(&ratio(1, 2), &mut w)
        .unwrap();
    let n = scaled.floor(&mut w).unwrap();
    let digits = n.numerator().to_decimal_string();
    let (whole, fraction) = digits.split_at(digits.len().saturating_sub(places));
    format!("{}.{fraction}", if whole.is_empty() { "0" } else { whole })
}

#[test]
fn gum_table_g2() {
    let probabilities = [
        two_sided(1),
        dec("0.90"),
        dec("0.95"),
        two_sided(2),
        dec("0.99"),
        two_sided(3),
    ];
    // The one printed value that is not the rounding of the true one:
    // t_0.90(35) = 1.68957… (mpmath agrees, `tables/gum_g2.tsv`), printed
    // 1,70 in the GUM. Every other entry must match.
    let erratum = ("35", 1, "1.69");
    let mut mismatches = Vec::new();
    for (nu_text, row) in G2 {
        let nu = (*nu_text != "inf").then(|| dec(nu_text));
        for (column, (p, expected)) in probabilities.iter().zip(row.iter()).enumerate() {
            let k = value(stats::coverage_factor(p, nu.as_ref(), &mut work()));
            let places = expected.split('.').nth(1).unwrap().len();
            let got = printed(&k, places);
            let expected = if (*nu_text, column) == (erratum.0, erratum.1) {
                &erratum.2
            } else {
                expected
            };
            if got != *expected {
                mismatches.push(format!(
                    "nu {nu_text} p {}: {} printed {got}, GUM {expected}",
                    text(p),
                    text(&k)
                ));
            }
        }
    }
    assert!(mismatches.is_empty(), "{mismatches:#?}");
}

// --- closed forms -------------------------------------------------------------

/// `ν = 2`: the one-sided quantile is `√((1 − 2α)²/(2α(1 − α)))`, so RN34 of
/// it is `real::sqrt` of that exact rational: one correctly rounded value,
/// which must be the same digits.
#[test]
fn nu_two_is_a_square_root() {
    let two = Exact::from_i64(2);
    for p in [
        "0.6827",
        "0.9",
        "0.95",
        "0.9545",
        "0.99",
        "0.9973",
        "0.999999999",
        "0.5000001",
        "0.75",
        "0.8",
        "0.999999999999999999999999",
        "0.51",
    ] {
        let p = dec(p);
        let mut w = Work::new(u64::MAX);
        let alpha = Exact::one().sub(&p, &mut w).unwrap();
        let r = Exact::one()
            .sub(&alpha.mul(&two, &mut w).unwrap(), &mut w)
            .unwrap();
        let square = r
            .mul(&r, &mut w)
            .unwrap()
            .div(
                &two.mul(&alpha, &mut w)
                    .unwrap()
                    .mul(&Exact::one().sub(&alpha, &mut w).unwrap(), &mut w)
                    .unwrap(),
                &mut w,
            )
            .unwrap();
        let root = real::sqrt(&square, &mut w).unwrap().value;
        let root = real::round_exact(&root, &mut w)
            .unwrap()
            .to_exact(&mut w)
            .unwrap();
        let q = value(stats::student_t_quantile(&p, Some(&two), &mut work()));
        assert_eq!(text(&q), text(&root), "p {}", text(&p));
    }
}

/// `ν = 2`, rational values: at `t = 7/4`, `ν + t² = (9/4)²`, `P(T <= t) =
/// ½ + t/(2s) = 8/9`; and the quantile at `p = 8/9` is `1.75`, exactly.
#[test]
fn nu_two_rational_values() {
    let two = Exact::from_i64(2);
    let f = stats::student_t_cdf(&ratio(7, 4), Some(&two), &mut work()).unwrap();
    assert_eq!(text(&f.value), "0.8888888888888888888888888888888889");
    assert!(!f.exact);
    let q = stats::student_t_quantile(&ratio(8, 9), Some(&two), &mut work()).unwrap();
    assert_eq!(text(&q.value), "1.75");
    assert!(q.exact);
    let k = stats::coverage_factor(&ratio(7, 9), Some(&two), &mut work()).unwrap();
    assert_eq!(text(&k.value), "1.75");
    assert!(k.exact);
}

/// `ν = 1` (Cauchy): `P(T <= t) = ½ + atan(t)/π` and the quantile is
/// `tan(π(p − ½))`. The composition of the real layer's rounded `atan`,
/// `pi` and `tan` is within a few units of the 34th digit.
#[test]
fn nu_one_is_cauchy() {
    let one = Exact::one();
    let mut w = Work::new(u64::MAX);
    let pi = real::pi(&mut w).unwrap().value;
    for t in [
        "0.1", "0.5", "2", "-3.7", "12.706", "1e10", "-1e-20", "1.000001",
    ] {
        let t = dec(t);
        let f = value(stats::student_t_cdf(&t, Some(&one), &mut work()));
        let atan = real::atan(&t, &mut w).unwrap().value;
        let reference = ratio(1, 2)
            .add(&atan.div(&pi, &mut w).unwrap(), &mut w)
            .unwrap();
        assert!(
            close(&f, &reference, 3),
            "t {}: {} vs {}",
            text(&t),
            text(&f),
            text(&reference)
        );
    }
    for p in ["0.6", "0.75", "0.975", "0.99", "0.9999", "0.3"] {
        let p = dec(p);
        let q = value(stats::student_t_quantile(&p, Some(&one), &mut work()));
        let angle = pi
            .mul(&p.sub(&ratio(1, 2), &mut w).unwrap(), &mut w)
            .unwrap();
        let reference = real::tan(&angle, &mut w).unwrap().value;
        // tan's condition number at the angle, |2θ/sin 2θ|, is at most ~200
        // for these p, so a few hundred units.
        assert!(
            close(&q, &reference, 400),
            "p {}: {} vs {}",
            text(&p),
            text(&q),
            text(&reference)
        );
    }
    // The exact cases: P(T <= ±1) = ¾, ¼, and the quantiles at ¾, ¼ are ±1.
    assert_eq!(
        text(&value(stats::student_t_cdf(&one, Some(&one), &mut work()))),
        "0.75"
    );
    let q = stats::student_t_quantile(&ratio(3, 4), Some(&one), &mut work()).unwrap();
    assert_eq!(text(&q.value), "1");
    let q = stats::student_t_quantile(&ratio(1, 4), Some(&one), &mut work()).unwrap();
    assert_eq!(text(&q.value), "-1");
}

// --- round trips, monotonicity, symmetry ---------------------------------------

#[test]
fn quantile_of_cdf_round_trip() {
    for nu in [
        Some("1"),
        Some("2.5"),
        Some("7"),
        Some("30"),
        Some("1000"),
        Some("0.01"),
        None,
    ] {
        let nu = nu.map(dec);
        // Through the small side of the distribution: RN34 of a value near
        // one keeps only the leading digits of its tail.
        for t in ["-0.3", "-1.1", "-2.5", "-4", "-9.75", "-0.001", "-1e5"] {
            if nu.is_none() && t == "-1e5" {
                continue;
            }
            let t = dec(t);
            let f = value(stats::student_t_cdf(&t, nu.as_ref(), &mut work()));
            let back = value(stats::student_t_quantile(&f, nu.as_ref(), &mut work()));
            // RN34(F) moves F by 10^−34 relative at most; the quantile's
            // response is that over the elasticity t·f/F, at most ~10^3 here.
            assert!(
                close(&back, &t, 2000),
                "nu {:?} t {}: back {}",
                nu.as_ref().map(text),
                text(&t),
                text(&back)
            );
        }
    }
}

#[test]
fn monotone_in_p_and_nu() {
    let ps = [
        "0.5001",
        "0.6827",
        "0.9",
        "0.95",
        "0.9545",
        "0.99",
        "0.9973",
        "0.999999999",
    ];
    let nus = [
        "0.5", "1", "1.5", "2", "3", "5", "10", "30", "100", "1e6", "1e30",
    ];
    let mut w = Work::new(u64::MAX);
    for nu in nus {
        let nu = dec(nu);
        let mut previous: Option<Exact> = None;
        for p in ps {
            let k = value(stats::coverage_factor(&dec(p), Some(&nu), &mut work()));
            if let Some(prev) = &previous {
                assert_eq!(prev.compare(&k, &mut w).unwrap(), Ordering::Less);
            }
            previous = Some(k);
        }
    }
    for p in ps {
        let p = dec(p);
        let mut previous: Option<Exact> = None;
        for nu in nus {
            let k = value(stats::coverage_factor(&p, Some(&dec(nu)), &mut work()));
            if let Some(prev) = &previous {
                assert_eq!(
                    prev.compare(&k, &mut w).unwrap(),
                    Ordering::Greater,
                    "p {}",
                    text(&p)
                );
            }
            previous = Some(k);
        }
        let normal = value(stats::coverage_factor(&p, None, &mut work()));
        assert_eq!(
            previous.unwrap().compare(&normal, &mut w).unwrap(),
            Ordering::Greater
        );
    }
}

#[test]
fn symmetry() {
    let mut w = Work::new(u64::MAX);
    for nu in [Some("1"), Some("3.3"), Some("40"), None] {
        let nu = nu.map(dec);
        for p in ["0.01", "0.3", "0.49", "1e-50"] {
            let p = dec(p);
            let q = Exact::one().sub(&p, &mut w).unwrap();
            let low = value(stats::student_t_quantile(&p, nu.as_ref(), &mut work()));
            let high = value(stats::student_t_quantile(&q, nu.as_ref(), &mut work()));
            assert_eq!(low.neg(&mut w).unwrap(), high);
        }
        for t in ["0.2", "3", "17"] {
            let t = dec(t);
            let up = value(stats::student_t_cdf(&t, nu.as_ref(), &mut work()));
            let down = value(stats::student_t_cdf(
                &t.neg(&mut w).unwrap(),
                nu.as_ref(),
                &mut work(),
            ));
            let sum = up.add(&down, &mut w).unwrap();
            assert!(
                close(&sum, &Exact::one(), 1),
                "nu {:?} t {}",
                nu.as_ref().map(text),
                text(&t)
            );
        }
    }
}

/// `student_t_inverse_2t(α, ν) = coverage_factor(1 − α, ⌊ν⌋)`.
#[test]
fn tinv_is_the_coverage_factor_at_the_truncated_nu() {
    let mut w = Work::new(u64::MAX);
    for (alpha, nu, truncated) in [
        ("0.05", "10.9", "10"),
        ("0.0455", "1.2", "1"),
        ("0.3173", "99.99", "99"),
        ("0.01", "7", "7"),
    ] {
        let alpha = dec(alpha);
        let a = value(stats::student_t_inverse_2t(&alpha, &dec(nu), &mut work()));
        let p = Exact::one().sub(&alpha, &mut w).unwrap();
        let b = value(stats::coverage_factor(
            &p,
            Some(&dec(truncated)),
            &mut work(),
        ));
        assert_eq!(a, b);
    }
}

// --- the limit ν → ∞ -----------------------------------------------------------

/// At `ν >= 10^40` the t quantile differs from the normal one by about
/// `z³/(4ν) < 10^−37` relative: the same 34 digits unless the normal
/// quantile is within that of a rounding boundary, which none of these is.
/// The values are the t distribution's own at that `ν`, not a switch to the
/// normal: the cost does not grow with `ν`.
#[test]
fn large_nu_converges_to_the_normal() {
    for p in [
        "0.6827",
        "0.95",
        "0.9545",
        "0.99",
        "0.9973",
        "0.999999999",
        "1e-300",
        "0.5000000001",
    ] {
        let p = dec(p);
        let normal = value(stats::student_t_quantile(&p, None, &mut work()));
        for nu in ["1e40", "1e100", "1e1000", "3e4000"] {
            let mut w = work();
            let t = value(stats::student_t_quantile(&p, Some(&dec(nu)), &mut w));
            assert_eq!(text(&t), text(&normal), "p {} nu {nu}", text(&p));
        }
    }
    // And at ν = 10^30 they are still different in the 34th digit.
    let p = dec("0.9973");
    let normal = value(stats::coverage_factor(&p, None, &mut work()));
    let t = value(stats::coverage_factor(&p, Some(&dec("1e20")), &mut work()));
    assert_ne!(text(&t), text(&normal));
}
