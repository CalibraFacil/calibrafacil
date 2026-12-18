//! RN34 and its text at the edges, the number grammars, exact arithmetic
//! and the work budget.

use std::cmp::Ordering;

use crate::numeric::bigint::BigInt;
use crate::v1::real::{
    self, Exact, MAX_EXACT_BITS, NumberLimit, NumberLimits, RealError, Work, functions, rn34,
};

fn w() -> Work {
    Work::default()
}

fn ratio(n: &str, d: &str) -> Exact {
    Exact::ratio(
        BigInt::parse_decimal(n).unwrap(),
        BigInt::parse_decimal(d).unwrap(),
        &mut w(),
    )
    .unwrap()
}

fn dec(text: &str) -> Exact {
    real::parse_decimal(text, &NumberLimits::DEFAULT, &mut w()).unwrap()
}

fn text(x: &Exact) -> String {
    real::to_text(x, &mut w()).unwrap()
}

#[test]
fn rn34_text_edges() {
    let cases: &[(&str, &str, &str)] = &[
        ("0", "1", "0"),
        ("-0", "1", "0"),
        ("3", "10", "0.3"),
        ("-25", "2", "-12.5"),
        ("10", "1", "10"),
        ("100", "1", "100"),
        ("123", "1", "123"),
        ("1", "1000000", "0.000001"),
        ("1", "10000000", "1E-7"),
        ("15", "100000000", "1.5E-7"),
        ("123456", "1000000000000", "1.23456E-7"),
        ("123456", "100000000000", "0.00000123456"),
        ("1", "3", "0.3333333333333333333333333333333333"),
        ("2", "3", "0.6666666666666666666666666666666667"),
        ("-2", "3", "-0.6666666666666666666666666666666667"),
        // 34 digits: unchanged.
        (
            "1234567890123456789012345678901234",
            "1",
            "1234567890123456789012345678901234",
        ),
        // 35 digits ending in 5: ties to even, down then up.
        (
            "12345678901234567890123456789012345",
            "1",
            "1.234567890123456789012345678901234E+34",
        ),
        (
            "12345678901234567890123456789012355",
            "1",
            "1.234567890123456789012345678901236E+34",
        ),
        // Just above and below a tie.
        (
            "123456789012345678901234567890123450001",
            "10000",
            "1.234567890123456789012345678901235E+34",
        ),
        (
            "123456789012345678901234567890123449999",
            "10000",
            "1.234567890123456789012345678901234E+34",
        ),
        // A carry that adds a digit: 9.99…9 (35 nines) → 10.
        (
            "99999999999999999999999999999999999",
            "10000000000000000000000000000000000",
            "10",
        ),
        (
            "-99999999999999999999999999999999995",
            "10000000000000000000000000000000000",
            "-10",
        ),
        (
            "99999999999999999999999999999999994",
            "10000000000000000000000000000000000",
            "9.999999999999999999999999999999999",
        ),
        // The notation switch at an adjusted exponent of −6 and −7.
        ("1234", "1000000000", "0.000001234"),
        ("1234", "10000000000", "1.234E-7"),
        ("1000000", "1", "1000000"),
        ("1000001", "1", "1000001"),
        // An integer of at most 34 digits is written in full; 35 are not.
        ("12300", "1", "12300"),
        ("-20", "1", "-20"),
        (
            "1000000000000000000000000000000000",
            "1",
            "1000000000000000000000000000000000",
        ),
        ("10000000000000000000000000000000000", "1", "1E+34"),
        ("10000000000000000000000000000000000000000", "1", "1E+40"),
    ];
    for (n, d, expected) in cases {
        assert_eq!(text(&ratio(n, d)), *expected, "{n}/{d}");
    }
}

#[test]
fn rn34_at_the_size_cap() {
    // The largest and smallest exact values have exponents near ±4932.
    let big = Exact::integer(BigInt::one().shl(MAX_EXACT_BITS).sub(&BigInt::one())).unwrap();
    assert_eq!(text(&big), "1.189731495357231765085759326628007E+4932");
    let small = Exact::ratio(
        BigInt::one(),
        BigInt::one().shl(MAX_EXACT_BITS).sub(&BigInt::one()),
        &mut w(),
    )
    .unwrap();
    assert_eq!(text(&small), "8.405257857780233765656694543304382E-4933");
    let too_big = Exact::integer(BigInt::one().shl(MAX_EXACT_BITS));
    assert_eq!(too_big.unwrap_err().code(), "ERR_RESULT_RANGE");
}

#[test]
fn rn34_round_trip_through_exact() {
    let x = ratio("2", "3");
    let rounded = rn34::round_exact(&x, &mut w()).unwrap();
    let back = rounded.to_exact(&mut w()).unwrap();
    assert_eq!(back, dec("0.6666666666666666666666666666666667"));
    assert_eq!(rn34::round_exact(&back, &mut w()).unwrap(), rounded);
    assert_eq!(rounded.adjusted_exponent(), -1);
}

#[test]
fn sqrt_ties_and_near_ties_by_integers() {
    // A perfect square of a 35-digit tie is exact; RN34 of its root (the
    // text) rounds the tie to even.
    let tie = "12345678901234567890123456789012345";
    let square = BigInt::parse_decimal(tie).unwrap();
    let square = square.mul(&square);
    let root = functions::sqrt(&Exact::integer(square.clone()).unwrap(), &mut w()).unwrap();
    assert!(root.exact);
    assert_eq!(text(&root.value), "1.234567890123456789012345678901234E+34");
    // One above the square: the root is just above the tie, rounds up.
    let above = Exact::integer(square.add(&BigInt::one())).unwrap();
    assert_eq!(
        text(&functions::sqrt(&above, &mut w()).unwrap().value),
        "1.234567890123456789012345678901235E+34"
    );
    let below = Exact::integer(square.sub(&BigInt::one())).unwrap();
    assert_eq!(
        text(&functions::sqrt(&below, &mut w()).unwrap().value),
        "1.234567890123456789012345678901234E+34"
    );
}

#[test]
fn grammars() {
    let limits = NumberLimits::DEFAULT;
    let ok = |t: &str| real::parse_decimal(t, &limits, &mut w()).unwrap();
    let json = |t: &str| real::parse_json_number(t, &limits, &mut w());
    assert_eq!(ok("0.1"), ratio("1", "10"));
    assert_eq!(ok("-12.50"), ratio("-25", "2"));
    assert_eq!(ok("1.5e-7"), ratio("3", "20000000"));
    assert_eq!(ok("1.5E+7"), ratio("15000000", "1"));
    assert_eq!(ok("007"), ratio("7", "1"));
    assert_eq!(ok("-0"), Exact::zero());
    assert_eq!(ok("-0.000e5"), Exact::zero());
    assert!(!ok("-0").is_negative());
    for bad in [
        "", "-", "+1", ".5", "5.", "1e", "1e+", "--1", "1 ", " 1", "1.2.3", "0x10", "NaN",
        "Infinity", "1_000", "١",
    ] {
        let error = real::parse_decimal(bad, &limits, &mut w()).unwrap_err();
        assert_eq!(error.code(), "ERR_INVALID_NUMBER", "{bad:?}");
    }
    assert_eq!(json("007").unwrap_err(), RealError::NumberSyntax { at: 1 });
    assert_eq!(json("-01").unwrap_err(), RealError::NumberSyntax { at: 2 });
    assert_eq!(json("0.5").unwrap(), ratio("1", "2"));
    assert_eq!(json("-0").unwrap(), Exact::zero());
    assert_eq!(json("1.0e2").unwrap(), ratio("100", "1"));
    assert_eq!(json("1.e2").unwrap_err(), RealError::NumberSyntax { at: 2 });
}

#[test]
fn number_limits() {
    let limits = NumberLimits {
        max_length: 20,
        max_digits: 5,
        max_exponent: 100,
    };
    let parse = |t: &str| real::parse_decimal(t, &limits, &mut w());
    assert!(parse("12345").is_ok());
    assert!(parse("0.0012345").is_ok());
    assert!(parse("1.2345e100").is_ok());
    assert!(parse("1e-100").is_ok());
    assert_eq!(
        parse("123456").unwrap_err(),
        RealError::NumberLimit {
            limit: NumberLimit::Digits,
            max: 5
        }
    );
    assert_eq!(
        parse("1e101").unwrap_err(),
        RealError::NumberLimit {
            limit: NumberLimit::Exponent,
            max: 100
        }
    );
    assert_eq!(
        parse("1e999999999999").unwrap_err(),
        RealError::NumberLimit {
            limit: NumberLimit::Exponent,
            max: 100
        }
    );
    assert_eq!(
        parse("1.000000000000000000000").unwrap_err(),
        RealError::NumberLimit {
            limit: NumberLimit::Length,
            max: 20
        }
    );
    // Within the text limits, beyond the size cap of exact values.
    let wide = NumberLimits {
        max_length: 100,
        max_digits: 100,
        max_exponent: 10_000,
    };
    assert_eq!(
        real::parse_decimal("1e5000", &wide, &mut w())
            .unwrap_err()
            .code(),
        "ERR_RESULT_RANGE"
    );
    assert_eq!(
        real::parse_decimal("1e-5000", &wide, &mut w())
            .unwrap_err()
            .code(),
        "ERR_RESULT_RANGE"
    );
    assert!(real::parse_decimal("1e4900", &wide, &mut w()).is_ok());
}

#[test]
fn exact_arithmetic() {
    let mut work = w();
    let a = ratio("1", "3");
    let b = ratio("-1", "6");
    assert_eq!(a.add(&b, &mut work).unwrap(), ratio("1", "6"));
    assert_eq!(a.sub(&b, &mut work).unwrap(), ratio("1", "2"));
    assert_eq!(a.mul(&b, &mut work).unwrap(), ratio("-1", "18"));
    assert_eq!(a.div(&b, &mut work).unwrap(), ratio("-2", "1"));
    assert_eq!(
        a.div(&Exact::zero(), &mut work).unwrap_err().code(),
        "ERR_DIVISION_BY_ZERO"
    );
    assert_eq!(a.compare(&b, &mut work).unwrap(), Ordering::Greater);
    assert_eq!(b.min(&a, &mut work).unwrap(), b);
    assert_eq!(b.max(&a, &mut work).unwrap(), a);
    let x = ratio("-7", "2");
    assert_eq!(x.floor(&mut work).unwrap(), ratio("-4", "1"));
    assert_eq!(x.ceil(&mut work).unwrap(), ratio("-3", "1"));
    assert_eq!(x.round(&mut work).unwrap(), ratio("-3", "1"));
    assert_eq!(ratio("7", "2").round(&mut work).unwrap(), ratio("4", "1"));
    assert_eq!(ratio("5", "2").round(&mut work).unwrap(), ratio("3", "1"));
    assert_eq!(ratio("-5", "2").round(&mut work).unwrap(), ratio("-2", "1"));
    let n = |k: i64| BigInt::from_i64(k);
    assert_eq!(
        ratio("-2", "3").pow_integer(&n(3), &mut work).unwrap(),
        ratio("-8", "27")
    );
    assert_eq!(
        ratio("-2", "3").pow_integer(&n(-2), &mut work).unwrap(),
        ratio("9", "4")
    );
    assert_eq!(
        Exact::zero().pow_integer(&n(0), &mut work).unwrap(),
        Exact::one()
    );
    assert_eq!(
        Exact::zero()
            .pow_integer(&n(-1), &mut work)
            .unwrap_err()
            .code(),
        "ERR_DIVISION_BY_ZERO"
    );
    assert_eq!(
        ratio("-1", "1")
            .pow_integer(&n(1_000_000_001), &mut work)
            .unwrap(),
        ratio("-1", "1")
    );
    assert_eq!(
        ratio("2", "1")
            .pow_integer(&n(16384), &mut work)
            .unwrap_err()
            .code(),
        "ERR_RESULT_RANGE"
    );
    assert!(ratio("2", "1").pow_integer(&n(16383), &mut work).is_ok());
    assert_eq!(
        ratio("3", "2")
            .pow_integer(&BigInt::one().shl(100), &mut work)
            .unwrap_err()
            .code(),
        "ERR_RESULT_RANGE"
    );
}

/// A value whose parts are near the cap.
fn huge() -> Exact {
    let n = BigInt::one()
        .shl(MAX_EXACT_BITS - 1)
        .add(&BigInt::from_u64(12345));
    let d = BigInt::one()
        .shl(MAX_EXACT_BITS - 2)
        .add(&BigInt::from_u64(777));
    Exact::ratio(n, d, &mut w()).unwrap()
}

#[test]
fn every_exact_operation_is_charged_by_size() {
    let x = huge();
    let one = Exact::one();
    let charge = |f: &dyn Fn(&mut Work)| {
        let mut work = w();
        f(&mut work);
        work.spent()
    };
    let large = charge(&|work| {
        x.compare(&x, work).unwrap();
    });
    let small = charge(&|work| {
        one.compare(&one, work).unwrap();
    });
    assert!(large > 500 * small, "{large} vs {small}");
    // max(x, x, …): each comparison is charged; 0.7.0 charged none.
    let mut work = Work::new(1_000_000);
    let mut failed = None;
    for i in 0..10_000 {
        if let Err(error) = x.max(&x, &mut work) {
            failed = Some((i, error));
            break;
        }
    }
    let (i, error) = failed.expect("the budget stops a long chain of max");
    assert_eq!(error.code(), "ERR_WORK_EXCEEDED");
    assert!(i < 100, "stopped after {i}");
    // The charge depends on the sizes only: two values whose parts have the
    // same sizes cost the same, whatever their digits.
    let part = |k: u64| BigInt::one().shl(8000).add(&BigInt::from_u64(k));
    let u = Exact::ratio(part(3), part(1), &mut w()).unwrap();
    let v = Exact::ratio(part(7), part(5), &mut w()).unwrap();
    let uu = charge(&|work| {
        u.mul(&u, work).unwrap();
    });
    let uv = charge(&|work| {
        u.mul(&v, work).unwrap();
    });
    assert_eq!(uu, uv);
}

#[test]
fn the_budget_bounds_rounded_functions() {
    let x = dec("1.2345");
    let mut work = Work::new(100);
    assert_eq!(
        real::exp(&x, &mut work).unwrap_err().code(),
        "ERR_WORK_EXCEEDED"
    );
    // Once exceeded, every later operation fails too.
    assert_eq!(
        x.add(&x, &mut work).unwrap_err().code(),
        "ERR_WORK_EXCEEDED"
    );
}

#[test]
fn the_division_bound_of_a_reduction_is_a_true_maximum() {
    use crate::v1::real::work::{cost_div, cost_div_at_most};
    // The review's case first: a 19 968-bit dividend, a divisor of at most
    // 14 912 bits, where the model peaks near 10 049 bits.
    let dividends = [19_968_usize, 64, 640, 2_560, 5_000, 32_768, 65_000];
    for &a in &dividends {
        for cap in [0, 64, 2_560, 14_912, 32_768, a] {
            let bound = cost_div_at_most(a, cap);
            for k in 0..=cap.min(a) {
                assert!(cost_div(a, k) <= bound, "{a} / {k} (cap {cap})");
            }
        }
    }
}

#[test]
fn ln_of_a_ratio_far_from_one_above_the_refinement_switch() {
    use crate::v1::real::kernel;
    // The statistics author's reproducer: ln(2^-2271) at 684 bits once
    // returned Imprecise at every precision (the ratio underflowed the fixed
    // point in the correction step).
    for (num, den) in [
        (BigInt::one(), BigInt::one().shl(2271)),
        (BigInt::one().shl(2271), BigInt::one()),
        (BigInt::from_u64(3), BigInt::one().shl(16_000)),
        (BigInt::one().shl(16_000), BigInt::from_u64(7)),
    ] {
        for prec in [641, 684, 2_000, 20_000] {
            let mut work = Work::new(u64::MAX);
            let ball = kernel::ln_ratio(&num, &den, prec, &mut work)
                .unwrap_or_else(|e| panic!("{prec}: {e:?}"));
            let mut work = Work::new(u64::MAX);
            let direct = kernel::ln_ratio(&num, &den, 600, &mut work).unwrap();
            let gap = ball
                .with_prec(600, &mut work)
                .unwrap()
                .mid()
                .sub(direct.with_prec(600, &mut work).unwrap().mid())
                .abs();
            assert!(
                gap.compare(&BigInt::from_u64(64)).is_le(),
                "{prec}: {gap:?}"
            );
            assert!(ball.rel_bits() > i64::try_from(prec).unwrap(), "{prec}");
        }
    }
}

#[test]
fn ln_of_a_ball_far_from_one_above_the_refinement_switch() {
    use crate::v1::real::ball::Ball;
    use crate::v1::real::kernel;
    // The same defect through `ln_ball`: a ball of 2^-2271 (or 2^+2271) at a
    // precision above the switch, against the exact fraction's logarithm.
    for (num, den) in [
        (BigInt::from_u64(5), BigInt::one().shl(2273)),
        (BigInt::one().shl(2271).add(&BigInt::one()), BigInt::one()),
    ] {
        for prec in [700_usize, 3_000, 9_000] {
            let mut work = Work::new(u64::MAX);
            // At `prec + 2 300` bits the tiny ball keeps about `prec` bits.
            let x = Ball::ratio(&num, &den, prec.saturating_add(2_300), &mut work).unwrap();
            let got = kernel::ln_ball(&x, &mut work).unwrap_or_else(|e| panic!("{prec}: {e:?}"));
            let reference = kernel::ln_ratio(&num, &den, 600, &mut work).unwrap();
            let gap = got
                .with_prec(600, &mut work)
                .unwrap()
                .mid()
                .sub(reference.with_prec(600, &mut work).unwrap().mid())
                .abs();
            assert!(
                gap.compare(&BigInt::from_u64(64)).is_le(),
                "{prec}: {gap:?}"
            );
        }
    }
}
