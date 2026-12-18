//! Exact cases, errors and limits, and the pieces: the tangent numbers, the
//! gamma ratio, the exact even-`ν` values.

use crate::numeric::bigint::BigInt;
use crate::v1::real::RealError;
use crate::v1::real::{self, Exact, NumberLimits, Work};
use crate::v1::stats;

const WIDE: NumberLimits = NumberLimits {
    max_length: 100_000,
    max_digits: 100_000,
    max_exponent: 100_000,
};

fn dec(text: &str) -> Exact {
    real::parse_decimal(text, &WIDE, &mut Work::default()).unwrap()
}

fn ratio(n: i64, d: i64) -> Exact {
    Exact::ratio(
        BigInt::from_i64(n),
        BigInt::from_i64(d),
        &mut Work::default(),
    )
    .unwrap()
}

fn text(x: &Exact) -> String {
    real::to_text(x, &mut Work::default()).unwrap()
}

fn code(result: Result<real::Evaluation, RealError>) -> String {
    match result {
        Ok(e) => format!("ok {}", text(&e.value)),
        Err(e) => e.code().to_owned(),
    }
}

#[test]
fn exact_cases() {
    let w = &mut Work::default();
    let half = stats::normal_cdf(&Exact::zero(), w).unwrap();
    assert!(half.exact);
    assert_eq!(text(&half.value), "0.5");
    let half = stats::student_t_cdf(&Exact::zero(), Some(&dec("3.3")), w).unwrap();
    assert!(half.exact && text(&half.value) == "0.5");
    for f in [
        stats::normal_quantile(&ratio(1, 2), w),
        stats::student_t_quantile(&ratio(1, 2), Some(&dec("0.5")), w),
    ] {
        let f = f.unwrap();
        assert!(f.exact);
        assert!(f.value.is_zero());
    }
    let quarter = stats::student_t_cdf(&Exact::from_i64(-1), Some(&Exact::one()), w).unwrap();
    assert!(quarter.exact && text(&quarter.value) == "0.25");
    // ν = 4, t = 3/2·… : ν + t² a square. t = 3/2: 4 + 9/4 = 25/4.
    let f = stats::student_t_cdf(&ratio(3, 2), Some(&dec("4")), w).unwrap();
    // H = ½·(t/s)(1 + ½·ν/s²) = ½·(3/5)(1 + ½·16/25) = 0.3·(33/25) = 0.396.
    assert_eq!(text(&f.value), "0.896");
    assert!(f.exact);
}

#[test]
fn domain_and_range() {
    let w = &mut Work::default();
    for p in ["0", "1", "-0.1", "1.5"] {
        assert_eq!(code(stats::normal_quantile(&dec(p), w)), "ERR_DOMAIN");
        assert_eq!(
            code(stats::coverage_factor(&dec(p), Some(&dec("5")), w)),
            "ERR_DOMAIN"
        );
    }
    assert_eq!(
        code(stats::student_t_cdf(&dec("1"), Some(&dec("0")), w)),
        "ERR_DOMAIN"
    );
    assert_eq!(
        code(stats::student_t_cdf(&dec("1"), Some(&dec("-2")), w)),
        "ERR_DOMAIN"
    );
    // No floor on ν: a tiny ν is evaluated, and only an out-of-range result
    // is refused.
    assert!(stats::student_t_cdf(&dec("1"), Some(&dec("1e-9")), w).is_ok());
    assert!(stats::student_t_quantile(&dec("0.5000000001"), Some(&dec("1e-6")), w).is_ok());
    assert_eq!(
        code(stats::student_t_quantile(
            &dec("0.3"),
            Some(&dec("1e-5")),
            w
        )),
        "ERR_RESULT_RANGE"
    );
    assert_eq!(
        code(stats::student_t_inverse_2t(&Exact::one(), &dec("4"), w)),
        "ERR_DOMAIN"
    );
    assert_eq!(
        code(stats::student_t_inverse_2t(&dec("0"), &dec("5"), w)),
        "ERR_DOMAIN"
    );
    assert_eq!(
        code(stats::student_t_inverse_2t(&dec("1.01"), &dec("5"), w)),
        "ERR_DOMAIN"
    );
    assert_eq!(
        code(stats::student_t_inverse_2t(&dec("0.05"), &dec("0.999"), w)),
        "ERR_DOMAIN"
    );
    assert_eq!(
        code(stats::student_t_inverse_2t(&dec("0.05"), &dec("1.999"), w)),
        "ok 12.70620473617470464602167997884209"
    );
    // Φ(−148) ≈ 10^−4760 is in range; Φ(−149) ≈ 10^−4823 is not.
    assert!(code(stats::normal_cdf(&dec("-148"), w)).starts_with("ok "));
    assert_eq!(code(stats::normal_cdf(&dec("-149"), w)), "ERR_RESULT_RANGE");
    assert_eq!(
        code(stats::normal_cdf(&dec("-1e4000"), w)),
        "ERR_RESULT_RANGE"
    );
    assert_eq!(code(stats::normal_cdf(&dec("1e4000"), w)), "ok 1");
    // The 95 % coverage factor at ν = 0.001 is about 10^1300; at p = 0.999999
    // it leaves the range.
    assert!(code(stats::coverage_factor(&dec("0.95"), Some(&dec("0.001")), w)).starts_with("ok "));
    assert_eq!(
        code(stats::coverage_factor(
            &dec("0.999999"),
            Some(&dec("0.001")),
            w
        )),
        "ERR_RESULT_RANGE"
    );
}

#[test]
fn extreme_probabilities() {
    let w = &mut Work::default();
    // 1 − 10^−300 and 10^−300, and a probability 2^−16000 from 0.
    let k = stats::coverage_factor(
        &Exact::one().sub(&dec("1e-300"), w).unwrap(),
        Some(&dec("12.5")),
        w,
    );
    assert!(k.is_ok());
    let z = stats::normal_quantile(&dec("1e-300"), w).unwrap();
    assert_eq!(text(&z.value), "-37.04709629936119923722296250786044");
    let tiny = Exact::ratio(BigInt::one(), BigInt::one().shl(16000), w).unwrap();
    let z = stats::normal_quantile(&tiny, w).unwrap();
    assert!(z.value.is_negative());
    // The central side: p = ½ + 10^−40 is solved at the exact 10^−40.
    let z = stats::normal_quantile(&ratio(1, 2).add(&dec("1e-40"), w).unwrap(), w).unwrap();
    assert_eq!(text(&z.value), "2.506628274631000502415765284811045E-40");
}

#[test]
fn tangent_numbers_against_bernoulli() {
    // B_2k = (−1)^(k−1)·2k·T_k/(4^k(4^k − 1)): B_2 … B_20.
    let bernoulli = [
        (1, 6),
        (-1, 30),
        (1, 42),
        (-1, 30),
        (5, 66),
        (-691, 2730),
        (7, 6),
        (-3617, 510),
        (43867, 798),
        (-174611, 330),
    ];
    let mut w = Work::new(u64::MAX);
    let t = super::super::gamma::tangent_numbers(10, &mut w).unwrap();
    for (k, ((n, d), tk)) in (1_i64..).zip(bernoulli.iter().zip(t.iter())) {
        let four = Exact::from_i64(4)
            .pow_integer(&BigInt::from_i64(k), &mut w)
            .unwrap();
        let den = four
            .mul(&four.sub(&Exact::one(), &mut w).unwrap(), &mut w)
            .unwrap();
        let sign = if k % 2 == 1 { 1 } else { -1 };
        let b = Exact::integer(tk.clone())
            .unwrap()
            .mul(&Exact::from_i64(sign * 2 * k), &mut w)
            .unwrap()
            .div(&den, &mut w)
            .unwrap();
        assert_eq!(b, ratio(*n, *d), "B_{}", 2 * k);
    }
}

/// `ln R(a)` against values from mpmath (`loggamma(a + 1/2) − loggamma(a)`
/// at 60 digits), within the ball.
#[test]
fn gamma_ratio_values() {
    let cases = [
        (
            (73_u64, 20_u64),
            "0.613221828943156208734492574801891610399",
        ),
        ((1, 2000), "-7.02923025286470316949466243258737492234"),
        ((1_000_000, 2), "6.56118143870216439738702496999062100543"),
    ];
    for ((n, d), reference) in cases {
        let mut w = Work::new(u64::MAX);
        let mut cache = super::super::gamma::GammaCache::default();
        // ν = 2a.
        let ball = cache
            .ln_r(
                &BigInt::from_u64(n.saturating_mul(2)),
                &BigInt::from_u64(d),
                200,
                &mut w,
            )
            .unwrap();
        let reference = dec(reference);
        let scaled = reference
            .mul(&Exact::integer(BigInt::one().shl(200)).unwrap(), &mut w)
            .unwrap();
        let (lo, hi) = ball.ends(&mut w).unwrap();
        let lo = Exact::integer(lo).unwrap();
        let hi = Exact::integer(hi).unwrap();
        // The reference has 39 digits: allow its own error (2^200·10^−39 ≈ 2^70).
        let slack = Exact::integer(BigInt::one().shl(72)).unwrap();
        assert!(
            lo.sub(&slack, &mut w)
                .unwrap()
                .compare(&scaled, &mut w)
                .unwrap()
                .is_le()
        );
        assert!(
            hi.add(&slack, &mut w)
                .unwrap()
                .compare(&scaled, &mut w)
                .unwrap()
                .is_ge()
        );
    }
}

#[test]
fn work_is_charged_and_bounded() {
    let mut w = Work::new(10_000);
    assert_eq!(
        code(stats::coverage_factor(
            &dec("0.95"),
            Some(&dec("10")),
            &mut w
        )),
        "ERR_WORK_EXCEEDED"
    );
    let mut w = Work::default();
    stats::coverage_factor(&dec("0.95"), Some(&dec("10")), &mut w).unwrap();
    assert!(
        w.spent() > 100_000 && w.spent() < 10_000_000,
        "{}",
        w.spent()
    );
}

/// A quantile exactly on a rounding boundary. At `ν = 2` with `a = 2·10^17`,
/// `t = a/2 − 1/a = 99999999999999999.999999999999999995` makes `ν + t² =
/// (a/2 + 1/a)²`, so `p = P(T <= t) = ½ + t/(2s)` is rational, and `t` is the
/// midpoint between `99999999999999999.99999999999999999` (odd coefficient)
/// and `10^17` (even): the tie goes to `10^17`. No enclosure can see a tie;
/// `exact.rs` decides it.
#[test]
fn quantile_on_a_boundary_rounds_half_even() {
    let mut w = Work::default();
    let p = Exact::ratio(
        BigInt::parse_decimal("20000000000000000000000000000000000").unwrap(),
        BigInt::parse_decimal("20000000000000000000000000000000001").unwrap(),
        &mut w,
    )
    .unwrap();
    let q = stats::student_t_quantile(&p, Some(&dec("2")), &mut w).unwrap();
    assert_eq!(text(&q.value), "100000000000000000");
    assert!(!q.exact);
    let k = Exact::from_i64(2)
        .mul(&p, &mut w)
        .unwrap()
        .sub(&Exact::one(), &mut w)
        .unwrap();
    let c = stats::coverage_factor(&k, Some(&dec("2")), &mut w).unwrap();
    assert_eq!(text(&c.value), "100000000000000000");
}

/// Huge ν cost what the normal distribution costs. At ν = 2^62 − 1 and
/// t = 2 a binary64 estimate of ln x once came out positive and chose a
/// series that needs 10^19 terms.
#[test]
fn huge_nu_is_cheap() {
    for nu in [
        "4e320",
        "1e1000",
        "3e4000",
        "4611686018427387903",
        "18446744073709551615",
        "1e19",
        "1e30",
        "1e300",
    ] {
        // 0.8 and 0.5494 at ν above 10^308 once stopped the search early (an
        // elasticity that overflowed to zero in binary64).
        for p in [
            "0.8",
            "0.5494",
            "0.229152154786",
            "0.6826894921370858971704650912640758",
            "0.95",
            "0.9544997361036415855994347256669331",
            "0.9973002039367398109466963704648100",
        ] {
            // Up to 10^1000 about the normal quantile's cost (0.2 to 0.6·10^6);
            // ν = 3·10^4000 is a 13 300-bit integer that the series' exact
            // ratios carry, and costs a few times more.
            let limit = if nu == "3e4000" { 4_000_000 } else { 1_500_000 };
            let mut w = Work::default();
            stats::coverage_factor(&dec(p), Some(&dec(nu)), &mut w).unwrap();
            assert!(w.spent() < limit, "nu {nu} p {p}: {}", w.spent());
        }
        // Above ν ≈ 10^308 a binary64 estimate once overflowed and chose a
        // continued fraction of thousands of levels.
        for t in ["-2", "-1", "-0.059", "0.5", "-37"] {
            let limit = if nu == "3e4000" { 1_500_000 } else { 500_000 };
            let mut w = Work::default();
            stats::student_t_cdf(&dec(t), Some(&dec(nu)), &mut w).unwrap();
            assert!(w.spent() < limit, "nu {nu} t {t}: {}", w.spent());
        }
    }
}

/// The stored tangent numbers are the algorithm's.
#[test]
fn stored_tangent_numbers() {
    let mut w = Work::new(u64::MAX);
    let computed = super::super::gamma::tangent_numbers(64, &mut w).unwrap();
    for (k, (limbs, t)) in super::super::tangents::TANGENTS
        .iter()
        .zip(computed.iter())
        .enumerate()
    {
        let mut value = BigInt::zero();
        for limb in limbs.iter() {
            value = value.shl(64).add(&BigInt::from_u64(*limb));
        }
        assert_eq!(&value, t, "T_{}", k + 1);
    }
}

/// The closed form of the normalising constant at integer ν against the
/// Stirling evaluation (with a non-integer ν nearby on either side ruled
/// out: the two must agree within their balls).
#[test]
fn closed_form_matches_stirling() {
    for nu in [1_u64, 2, 3, 4, 7, 10, 33, 100, 511, 512] {
        let mut w = Work::new(u64::MAX);
        let closed = super::super::gamma::closed_log_norm(
            &BigInt::from_u64(nu),
            &BigInt::one(),
            200,
            &mut w,
        )
        .unwrap()
        .unwrap();
        let mut cache = super::super::gamma::GammaCache::default();
        let ln_r = cache
            .ln_r(&BigInt::from_u64(nu), &BigInt::one(), 200, &mut w)
            .unwrap();
        let pi = real::consts::pi(204, &mut w).unwrap();
        let half_ln_pi = real::kernel::ln_ball(&pi, &mut w)
            .unwrap()
            .with_prec(200, &mut w)
            .unwrap()
            .scale_down(1, &mut w)
            .unwrap();
        let stirling = ln_r.sub(&half_ln_pi, &mut w).unwrap();
        let difference = closed.sub(&stirling, &mut w).unwrap();
        assert!(difference.contains_zero(&mut w).unwrap(), "nu {nu}");
        assert!(difference.rad().bit_length() < 12, "nu {nu}");
    }
}

/// A first residual far from the target (`G/γ ≈ 10^2030`) once gave an
/// infinite binary64 step and a search that crawled back from `e^5530`.
#[test]
fn far_first_residual() {
    let mut w = Work::default();
    let q =
        stats::student_t_quantile(&dec("6.82e-2030"), Some(&dec("9.832946e3")), &mut w).unwrap();
    assert_eq!(text(&q.value), "-124.7943338150645396020234963158968");
}
