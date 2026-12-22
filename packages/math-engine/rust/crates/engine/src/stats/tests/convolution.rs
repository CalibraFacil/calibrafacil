//! The coverage factor of a dominant bounded contribution with a normal rest
//! (`stats/convolution.rs`): against independent high-precision values (the
//! oracle's `make_convolution.py` checks 231 more through the request path),
//! the review's table, EA-4/02 S9's example, the limit of no rest, the
//! errors and the cost.

use crate::real::{self, Exact, NumberLimits, Work};
use crate::stats::{
    Shape, bounded_coverage_factor, convolution_coverage, convolution_coverage_factor,
};

const WIDE: NumberLimits = NumberLimits {
    max_length: 100_000,
    max_digits: 100_000,
    max_exponent: 100_000,
};

fn dec(text: &str) -> Exact {
    real::parse_decimal(text, &WIDE, &mut Work::default()).unwrap()
}

fn text(x: &Exact) -> String {
    real::to_text(x, &mut Work::default()).unwrap()
}

fn factor(shape: Shape, p: &str, ratio: &str) -> String {
    text(
        &convolution_coverage_factor(shape, &dec(p), &dec(ratio), &mut Work::default())
            .unwrap()
            .value,
    )
}

fn coverage(shape: Shape, k: &Exact, ratio: &str) -> Exact {
    convolution_coverage(shape, k, &dec(ratio), &mut Work::default())
        .unwrap()
        .value
}

/// The coverage in per cent, to one decimal (half up, as a table prints).
fn percent(value: &Exact) -> String {
    let scaled = value
        .mul(&Exact::from_i64(1000), &mut Work::default())
        .unwrap()
        .round(&mut Work::default())
        .unwrap();
    let tenths = scaled.numerator().to_u64().unwrap();
    format!("{}.{}", tenths / 10, tenths % 10)
}

/// mpmath at 50 and 70 digits and Arb's enclosures of the coverage at the
/// two rounding boundaries (`oracle/make_convolution.py`).
#[test]
fn the_factors_are_the_references() {
    let rows = [
        (
            Shape::Rectangular,
            "0.9545",
            "0.3",
            "1.748283030368573274573042182801597",
        ),
        (
            Shape::Triangular,
            "0.9545",
            "0.3",
            "1.933737815646719967990655840329595",
        ),
        (
            Shape::UShaped,
            "0.9545",
            "0.3",
            "1.635470795447290926844983942945133",
        ),
        (
            Shape::Rectangular,
            "0.95",
            "0.1732050807568877293527446341505872",
            "1.674547126064326115734579251373317",
        ),
        // Rests a thousandth and a hundredth of the dominant part, where most
        // nodes of the closed forms are far in the normal tails.
        (
            Shape::Rectangular,
            "0.5",
            "0.001",
            "0.8660249707720615138001862515048584",
        ),
        (
            Shape::Triangular,
            "0.9973",
            "0.001",
            "2.322213289494876545327311447410716",
        ),
        (
            Shape::Rectangular,
            "0.99",
            "0.01",
            "1.714821119997815874880155708521089",
        ),
        (
            Shape::UShaped,
            "0.9",
            "0.01",
            "1.395072968497960710222499212754635",
        ),
        // U-shaped, a rest of a thousandth near the end of the support,
        // where a search that starts far from k* leaves its candidate
        // unsettled.
        (
            Shape::UShaped,
            "0.99",
            "0.001",
            "1.414197602915380848815401300410017",
        ),
        (
            Shape::UShaped,
            "0.9973",
            "0.001",
            "1.415166328008910147604347787043143",
        ),
    ];
    for (shape, p, ratio, expected) in rows {
        assert_eq!(factor(shape, p, ratio), expected, "{shape:?} {p} {ratio}");
    }
}

/// The review's table (`review-metrology.md` A4): the coverage of the
/// rectangular distribution's own factor, k = p·√3, under the convolution
/// with a normal rest, at p = 0.9545 and 0.95; and the triangular one's at
/// the edge of the criterion.
#[test]
fn the_reviews_table_is_reproduced() {
    let table = [
        ("0.9545", ["95.5", "95.1", "93.9", "92.9"]),
        ("0.95", ["95.1", "94.8", "93.7", "92.7"]),
    ];
    for (p, printed) in table {
        let own = bounded_coverage_factor(Shape::Rectangular, &dec(p), &mut Work::default())
            .unwrap()
            .value;
        for (ratio, expected) in ["0.05", "0.1", "0.2", "0.3"].into_iter().zip(printed) {
            assert_eq!(
                percent(&coverage(Shape::Rectangular, &own, ratio)),
                expected,
                "{p} {ratio}"
            );
        }
    }
    let own = bounded_coverage_factor(Shape::Triangular, &dec("0.9545"), &mut Work::default())
        .unwrap()
        .value;
    assert_eq!(percent(&coverage(Shape::Triangular, &own, "0.3")), "95.3");
}

/// EA-4/02 M:2022 S9: the voltmeter's resolution dominates with u_R/u_1 =
/// 0,22, and S9.8 gives k = 1,65 at 95 %. Under the convolution 1,65 covers
/// 93.6 %, and the factor that covers 95 % is 1.694 (to four digits).
#[test]
fn ea_4_02_s9() {
    let printed = coverage(Shape::Rectangular, &dec("1.65"), "0.22");
    assert_eq!(percent(&printed), "93.6");
    assert_eq!(
        factor(Shape::Rectangular, "0.95", "0.22"),
        "1.693882645374137218909835546678826"
    );
}

/// With no rest the convolution is the dominant distribution itself.
#[test]
fn no_rest_is_the_distribution_itself() {
    for shape in [Shape::Rectangular, Shape::Triangular, Shape::UShaped] {
        for p in ["0.5", "0.68", "0.95", "0.9545", "0.99"] {
            let own = bounded_coverage_factor(shape, &dec(p), &mut Work::default()).unwrap();
            assert_eq!(factor(shape, p, "0"), text(&own.value), "{shape:?} {p}");
        }
    }
    // A factor at or beyond the half-width covers everything, exactly.
    let all = convolution_coverage(
        Shape::Rectangular,
        &dec("2"),
        &dec("0"),
        &mut Work::default(),
    )
    .unwrap();
    assert!(all.exact);
    assert_eq!(text(&all.value), "1");
    // Just inside it: x = k/√3 for the rectangular distribution.
    assert_eq!(
        text(&coverage(Shape::Rectangular, &dec("1.5"), "0")),
        "0.8660254037844386467637231707529362"
    );
}

/// The coverage grows with the factor and the factor with the probability.
#[test]
fn the_figures_are_monotone() {
    for shape in [Shape::Rectangular, Shape::Triangular, Shape::UShaped] {
        let mut previous = Exact::zero();
        for k in ["0.5", "1", "1.4", "1.6", "2", "3"] {
            let value = coverage(shape, &dec(k), "0.2");
            assert!(
                value
                    .compare(&previous, &mut Work::default())
                    .unwrap()
                    .is_gt(),
                "{shape:?} {k}"
            );
            previous = value;
        }
        let low = dec(&factor(shape, "0.9", "0.2"));
        let high = dec(&factor(shape, "0.95", "0.2"));
        assert!(low.compare(&high, &mut Work::default()).unwrap().is_lt());
    }
}

#[test]
fn the_errors() {
    for p in ["0", "1", "1.5", "-0.1"] {
        let error = convolution_coverage_factor(
            Shape::Rectangular,
            &dec(p),
            &dec("0.1"),
            &mut Work::default(),
        )
        .unwrap_err();
        assert_eq!(error.code(), "ERR_DOMAIN", "{p}");
    }
    let error = convolution_coverage_factor(
        Shape::Triangular,
        &dec("0.95"),
        &dec("-0.1"),
        &mut Work::default(),
    )
    .unwrap_err();
    assert_eq!(error.code(), "ERR_DOMAIN");
    let error = convolution_coverage(Shape::UShaped, &dec("0"), &dec("0.1"), &mut Work::default())
        .unwrap_err();
    assert_eq!(error.code(), "ERR_DOMAIN");
    // A budget too small for the quadrature is refused, never guessed.
    let error = convolution_coverage_factor(
        Shape::UShaped,
        &dec("0.95"),
        &dec("0.1"),
        &mut Work::new(1_000_000),
    )
    .unwrap_err();
    assert_eq!(error.code(), "ERR_WORK_EXCEEDED");
}

/// The cost, in units of work (`stats::convolution`): the closed forms cost
/// a few million; the quadrature of the U-shaped case tens of millions at a
/// rest of a twentieth of the dominant part, more as the rest shrinks.
#[test]
fn the_cost() {
    let spent = |shape, p: &str, ratio: &str| {
        let mut work = Work::default();
        convolution_coverage_factor(shape, &dec(p), &dec(ratio), &mut work).unwrap();
        work.spent()
    };
    assert!(spent(Shape::Rectangular, "0.95", "0.3") < 5_000_000);
    assert!(spent(Shape::Triangular, "0.95", "0.3") < 5_000_000);
    assert!(spent(Shape::UShaped, "0.95", "0.05") < 100_000_000);
    assert!(spent(Shape::UShaped, "0.95", "0.3") < 100_000_000);
}

/// The trapezoidal rule's node count against the bound it must secure,
/// computed here in binary64 from the module documentation: for a step `s`
/// the rule needs `s·N >= (p + 11)·ln 2 + ln⁺ V + H⁺/2`, with `V = sinh s/σ`
/// and `H = sinh² s·(1 − U²/cosh 2s)/σ²`. Whatever step the code chooses
/// among `s = i/256`, its `N` is at least the least of that over those steps;
/// a count that left out a term of the bound (`ln V`, `H`) would fall below
/// it, where a worse choice of the step only costs more nodes.
#[test]
fn the_node_count_secures_the_trapezoid_bound() {
    use crate::bigint::BigInt;
    use crate::binary64;
    use crate::real::ball::Ball;
    use crate::stats::convolution::node_half_count_of;
    let cases: [(u32, u32, u32, u32, u32); 6] = [
        (1, 141, 9, 10, 64),
        (1, 141, 99, 100, 128),
        (1, 28, 1, 2, 64),
        (1, 1414, 999, 1000, 64),
        (3, 14, 1, 5, 128),
        (1, 707, 7, 10, 96),
    ];
    for (sn, sd, un, ud, p) in cases {
        let mut work = Work::default();
        let bits = usize::try_from(p).unwrap();
        let mut ratio = |n: u32, d: u32| {
            let (n, d) = (
                BigInt::from_u64(u64::from(n)),
                BigInt::from_u64(u64::from(d)),
            );
            Ball::ratio(&n, &d, bits, &mut work).unwrap()
        };
        let (sigma, u) = (ratio(sn, sd), ratio(un, ud));
        let half = node_half_count_of(&sigma, &u, bits, &mut work)
            .ok()
            .unwrap();
        let (sigma_f, u_f) = (f64::from(sn) / f64::from(sd), f64::from(un) / f64::from(ud));
        let least = (1..=512_u32)
            .map(|i| {
                let s = f64::from(i) / 256.0;
                let e = binary64::exp(s);
                let sinh = 0.5 * (e - 1.0 / e);
                let cosh_two = 0.5 * (e * e + 1.0 / (e * e));
                let v = sinh / sigma_f;
                let h = sinh * sinh * (1.0 - u_f * u_f / cosh_two) / (sigma_f * sigma_f);
                ((f64::from(p) + 11.0) * core::f64::consts::LN_2
                    + binary64::max(binary64::log(v), 0.0)
                    + binary64::max(h, 0.0) / 2.0)
                    / s
            })
            .fold(f64::INFINITY, binary64::min);
        let nodes = f64::from(u32::try_from(2 * half).unwrap());
        assert!(
            nodes >= least * (1.0 - 1e-9),
            "σ = {sn}/{sd}, U = {un}/{ud}, p = {p}: N = {nodes} below {least}"
        );
    }
}

/// The member `"name":"…"` of a line of the oracle's files.
fn member_of<'a>(line: &'a str, name: &str) -> &'a str {
    let (_, after) = line.split_once(&format!("\"{name}\":\"")).unwrap();
    after.split_once('"').unwrap().0
}

/// The oracle's references (`oracle/make_convolution.py`: mpmath, each
/// confirmed by Arb), every rectangular and triangular one and the U-shaped
/// ones at rests of 0.05 and above (the rest cost tenths of a second each
/// and go through the request path in the oracle's comparison): the factor,
/// the distribution's own factor and its coverage, every digit. So a search
/// that lands too far for its candidate to settle, which only some
/// probabilities and rests show, is a failure here.
#[test]
fn the_oracles_references_through_the_library() {
    let cases = include_str!("../../../../../oracle/cases/statistics/dominantCoverageFactor.jsonl");
    let expected =
        include_str!("../../../../../oracle/expected/statistics/dominantCoverageFactor.jsonl");
    let mut checked = 0;
    for (case, answer) in cases.lines().zip(expected.lines()) {
        let shape = match member_of(case, "distribution") {
            "rectangular" => Shape::Rectangular,
            "triangular" => Shape::Triangular,
            _ => Shape::UShaped,
        };
        let (p, ratio) = (
            member_of(case, "coverageProbability"),
            member_of(case, "ratio"),
        );
        if shape == Shape::UShaped
            && dec(ratio)
                .compare(&dec("0.05"), &mut Work::default())
                .unwrap()
                .is_lt()
        {
            continue;
        }
        assert_eq!(
            factor(shape, p, ratio),
            member_of(answer, "convolutionCoverageFactor"),
            "{case}"
        );
        let own = bounded_coverage_factor(shape, &dec(p), &mut Work::default())
            .unwrap()
            .value;
        assert_eq!(
            text(&own),
            member_of(answer, "distributionCoverageFactor"),
            "{case}"
        );
        assert_eq!(
            text(&coverage(shape, &own, ratio)),
            member_of(answer, "distributionFactorCoverage"),
            "{case}"
        );
        checked += 1;
    }
    assert_eq!(checked, 154 + 56);
}
