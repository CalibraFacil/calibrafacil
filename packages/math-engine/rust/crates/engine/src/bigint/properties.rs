//! Algebraic properties of [`BigInt`] that need no oracle: each operation is
//! checked against the others (a product against its division, a shift
//! against a product by a power of two, a root against its square, text
//! against itself), on the operands of the differential test's generator.
//!
//! `cargo test -p calibra-math-engine --lib properties` runs a fast subset;
//! the full run is `-- --ignored` on `full_property_run`, in release.

#![allow(
    clippy::arithmetic_side_effects,
    clippy::as_conversions,
    clippy::cast_possible_truncation,
    reason = "test code: sizes and counts far from any overflow"
)]

use std::cmp::Ordering;

use super::differential::{Rng, in_parts};
use super::integer::BigInt;
use super::natural::is_normalised;

fn normal(value: &BigInt) -> &BigInt {
    assert!(
        is_normalised(value.magnitude_limbs()),
        "not normalised: {value:?}"
    );
    assert!(!(value.is_negative() && value.is_zero()), "negative zero");
    assert!(value.has_canonical_form(), "not in its one form: {value:?}");
    value
}

fn power_of_two(bits: usize) -> BigInt {
    BigInt::one().shl(bits)
}

fn check(a: &BigInt, b: &BigInt, rng: &mut Rng) {
    let shown = || {
        format!(
            "a = {}, b = {}",
            a.to_decimal_string(),
            b.to_decimal_string()
        )
    };

    // (a + b) − b = a, a − a = 0, a + (−a) = 0, commutativity.
    let sum = normal(&a.add(b)).clone();
    assert_eq!(normal(&sum.sub(b)), a, "(a + b) − b: {}", shown());
    assert_eq!(sum, b.add(a), "a + b = b + a: {}", shown());
    assert!(normal(&a.sub(a)).is_zero(), "a − a: {}", shown());
    assert!(a.add(&a.negated()).is_zero(), "a + (−a): {}", shown());
    assert_eq!(
        a.sub(b),
        b.sub(a).negated(),
        "a − b = −(b − a): {}",
        shown()
    );

    // Comparison is the sign of the difference.
    let difference = a.sub(b);
    let expected = if difference.is_zero() {
        Ordering::Equal
    } else if difference.is_negative() {
        Ordering::Less
    } else {
        Ordering::Greater
    };
    assert_eq!(a.compare(b), expected, "compare: {}", shown());

    // (a·b)/b = a exactly; a·b = b·a.
    let product = normal(&a.mul(b)).clone();
    assert_eq!(product, b.mul(a), "a·b = b·a: {}", shown());
    match product.div_rem(b) {
        None => assert!(b.is_zero()),
        Some((q, r)) => {
            assert_eq!(normal(&q), a, "(a·b)/b: {}", shown());
            assert!(normal(&r).is_zero(), "(a·b) % b: {}", shown());
        }
    }

    // a = q·b + r, |r| < |b|, r zero or of the sign of a, q truncated.
    match a.div_rem(b) {
        None => assert!(b.is_zero()),
        Some((q, r)) => {
            normal(&q);
            normal(&r);
            assert_eq!(q.mul(b).add(&r), *a, "a = q·b + r: {}", shown());
            assert_eq!(
                r.abs().compare(&b.abs()),
                Ordering::Less,
                "|r| < |b|: {}",
                shown()
            );
            assert!(
                r.is_zero() || r.is_negative() == a.is_negative(),
                "sign of r: {}",
                shown()
            );
            let (q_abs, _) = a.abs().div_rem(&b.abs()).expect("b non-zero");
            assert_eq!(q.abs(), q_abs, "truncated quotient: {}", shown());
        }
    }

    // gcd(a, b) divides both, gcd(a/g, b/g) = 1, g >= 0, g = 0 only for 0, 0.
    let g = normal(&a.gcd(b)).clone();
    assert!(!g.is_negative());
    assert_eq!(g, b.gcd(a), "gcd symmetric: {}", shown());
    if g.is_zero() {
        assert!(a.is_zero() && b.is_zero(), "gcd zero: {}", shown());
    } else {
        let (a_g, a_r) = a.div_rem(&g).expect("g non-zero");
        let (b_g, b_r) = b.div_rem(&g).expect("g non-zero");
        assert!(
            a_r.is_zero() && b_r.is_zero(),
            "g divides both: {}",
            shown()
        );
        assert!(a_g.gcd(&b_g).is_one(), "gcd(a/g, b/g) = 1: {}", shown());
        let c = BigInt::from_u64(rng.next() | 1);
        assert_eq!(
            a.mul(&c).gcd(&b.mul(&c)),
            g.mul(&c),
            "gcd(ac, bc) = gcd(a, b)·c: {}",
            shown()
        );
    }

    // Shifts against products by powers of two; >> rounds toward −∞.
    let k = rng.range(0, 300);
    let scale = power_of_two(k);
    assert_eq!(
        normal(&a.shl(k)),
        &a.mul(&scale),
        "a << k: {}, k = {k}",
        shown()
    );
    let shifted = normal(&a.shr(k)).clone();
    let low = shifted.mul(&scale);
    let high = shifted.add(&BigInt::one()).mul(&scale);
    assert!(
        low.compare(a) != Ordering::Greater && a.compare(&high) == Ordering::Less,
        "floor(a / 2^k): {}, k = {k}",
        shown()
    );
    assert_eq!(a.shl(k).shr(k), *a, "(a << k) >> k: {}", shown());

    // bit length and trailing zeros.
    let bits = a.bit_length();
    if a.is_zero() {
        assert_eq!(bits, 0);
        assert_eq!(a.trailing_zeros(), None);
    } else {
        let magnitude = a.abs();
        assert!(power_of_two(bits - 1).compare(&magnitude) != Ordering::Greater);
        assert_eq!(magnitude.compare(&power_of_two(bits)), Ordering::Less);
        let zeros = a.trailing_zeros().expect("non-zero");
        assert_eq!(
            magnitude.shr(zeros).shl(zeros),
            magnitude,
            "trailing zeros: {}",
            shown()
        );
        assert!(magnitude.shr(zeros).is_odd(), "trailing zeros: {}", shown());
    }
    assert_eq!(a.is_odd(), !a.abs().shr(1).shl(1).eq(&a.abs()));

    // isqrt(n)² <= n < (isqrt(n) + 1)².
    let n = a.abs();
    let root = normal(&n.sqrt_floor().expect("non-negative")).clone();
    let next = root.add(&BigInt::one());
    assert!(
        root.mul(&root).compare(&n) != Ordering::Greater,
        "isqrt² <= n: {}",
        shown()
    );
    assert_eq!(
        n.compare(&next.mul(&next)),
        Ordering::Less,
        "n < (isqrt + 1)²: {}",
        shown()
    );
    assert_eq!(a.sqrt_floor().is_none(), a.is_negative());

    // parse(print(n)) = n, with leading zeros and "-0".
    let text = a.to_decimal_string();
    assert_eq!(
        BigInt::parse_decimal(&text).as_ref(),
        Some(a),
        "parse(print(a)): {text}"
    );
    let padded = match text.strip_prefix('-') {
        Some(digits) => format!("-0{digits}"),
        None => format!("00{text}"),
    };
    assert_eq!(
        BigInt::parse_decimal(&padded).as_ref(),
        Some(a),
        "parse({padded})"
    );
    assert!(
        text == "0" || !text.trim_start_matches('-').starts_with('0'),
        "no leading zero: {text}"
    );

    // a^e as repeated products, for small e; the sign of odd powers.
    if a.bit_length() < 4000 {
        let exponent = rng.range(0, 6);
        let mut repeated = BigInt::one();
        for _ in 0..exponent {
            repeated = repeated.mul(a);
        }
        assert_eq!(
            normal(&a.pow(exponent)),
            &repeated,
            "a^{exponent}: {}",
            shown()
        );
    }
}

fn run(seed: u64, count: usize, max_bits: usize) {
    let mut rng = Rng::new(seed);
    for _ in 0..count {
        let a = rng.value(max_bits).ours;
        let b = rng.value(max_bits).ours;
        check(&a, &b, &mut rng);
    }
}

#[test]
fn algebraic_properties_hold() {
    run(0x00A1_6EB2, 4_000, 6_000);
    run(0x00A1_6EB3, 60, 40_000);
}

#[test]
fn edge_values() {
    assert!(BigInt::zero().div_rem(&BigInt::zero()).is_none());
    assert!(BigInt::one().div_rem(&BigInt::zero()).is_none());
    assert_eq!(BigInt::zero().gcd(&BigInt::zero()), BigInt::zero());
    assert_eq!(
        BigInt::from_i64(-12).gcd(&BigInt::zero()),
        BigInt::from_i64(12)
    );
    assert_eq!(BigInt::from_i64(-7).shr(1), BigInt::from_i64(-4));
    assert_eq!(BigInt::from_i64(-8).shr(3), BigInt::from_i64(-1));
    assert_eq!(BigInt::from_i64(-1).shr(10_000), BigInt::from_i64(-1));
    assert_eq!(BigInt::from_i64(5).shr(10_000), BigInt::zero());
    assert_eq!(
        BigInt::from_i64(i64::MIN).to_decimal_string(),
        "-9223372036854775808"
    );
    assert_eq!(
        BigInt::from_i64(-7).div_rem(&BigInt::from_i64(2)),
        Some((BigInt::from_i64(-3), BigInt::from_i64(-1)))
    );
    assert_eq!(
        BigInt::from_i64(7).div_rem(&BigInt::from_i64(-2)),
        Some((BigInt::from_i64(-3), BigInt::from_i64(1)))
    );
    assert_eq!(BigInt::from_i64(-7).pow(3), BigInt::from_i64(-343));
    assert_eq!(BigInt::from_i64(-7).pow(0), BigInt::one());
    assert_eq!(BigInt::zero().pow(0), BigInt::one());
    assert_eq!(BigInt::zero().to_decimal_string(), "0");
    assert_eq!(BigInt::from_i64(-1).to_u64(), None);
    assert_eq!(BigInt::from_u64(u64::MAX).to_u64(), Some(u64::MAX));
    assert_eq!(
        BigInt::from_u64(u64::MAX).add(&BigInt::one()).to_u64(),
        None
    );
    for text in [
        "", "-", "+1", "1_000", " 1", "1 ", "0x10", "1e3", "１", "--1", "1-", "-+1", "٣",
    ] {
        assert!(BigInt::parse_decimal(text).is_none(), "{text:?}");
    }
    let zero = BigInt::parse_decimal("-0000").expect("digits");
    assert!(zero.is_zero() && !zero.is_negative());
    assert_eq!(zero, BigInt::zero());
    assert_eq!(
        BigInt::parse_decimal(&"0".repeat(5000)),
        Some(BigInt::zero())
    );
}

#[test]
#[ignore = "the full property run: minutes in release"]
fn full_property_run() {
    in_parts(8, |part| run(0x0F00_0000 + part, 25_000, 40_000));
}
