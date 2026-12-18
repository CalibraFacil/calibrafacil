//! Properties that need no oracle: monotonicity, symmetry, inverses and
//! identities, each with the bound that correct rounding implies.
//!
//! A rounded value `RN(v)` differs from `v` by at most half a unit in its
//! 34th digit, which is at most `5·10^−34·|v|`. The bounds below follow from
//! that and the condition number of each composition.

use std::cmp::Ordering;

use crate::numeric::bigint::BigInt;
use crate::v1::real::{self, Evaluation, Exact, RealError, Work, consts};

/// xorshift64*: a seeded generator, so that a failure can be replayed.
struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }

    fn below(&mut self, n: u64) -> u64 {
        self.next().checked_rem(n).unwrap()
    }

    /// `below` for small counts, as an `i64`.
    fn small(&mut self, n: u64) -> i64 {
        i64::try_from(self.below(n)).unwrap()
    }

    fn digit(&mut self, from: u8) -> char {
        let span = u64::from(b'9'.checked_sub(from).unwrap())
            .checked_add(1)
            .unwrap();
        let offset = u8::try_from(self.below(span)).unwrap();
        char::from(from.checked_add(offset).unwrap())
    }

    /// A decimal with 1 to 40 digits and its leading digit at 10^e, e in
    /// `[lo, hi]`, as an exact value.
    fn decimal(&mut self, lo: i64, hi: i64, negative: bool) -> Exact {
        let digits = self.small(40).checked_add(1).unwrap();
        let mut text = String::new();
        if negative {
            text.push('-');
        }
        text.push(self.digit(b'1'));
        for _ in 1..digits {
            text.push(self.digit(b'0'));
        }
        let span = u64::try_from(hi.checked_sub(lo).unwrap().checked_add(1).unwrap()).unwrap();
        let lead = lo.checked_add(self.small(span)).unwrap();
        let e = lead.checked_sub(digits.checked_sub(1).unwrap()).unwrap();
        text.push_str(&format!("e{e}"));
        exact(&text)
    }

    /// A precision step `k` in `5..45`, for a neighbour `x·(1 + 10^−k)`.
    fn step(&mut self) -> i64 {
        self.small(40).checked_add(5).unwrap()
    }
}

fn exact(text: &str) -> Exact {
    let limits = real::NumberLimits {
        max_length: 10_000,
        max_digits: 10_000,
        max_exponent: 10_000,
    };
    real::parse_decimal(text, &limits, &mut Work::default()).unwrap()
}

fn w() -> Work {
    Work::default()
}

type Unary = fn(&Exact, &mut Work) -> Result<Evaluation, RealError>;

fn value(f: Unary, x: &Exact) -> Exact {
    f(x, &mut w())
        .unwrap_or_else(|e| panic!("{e} at {x:?}"))
        .value
}

fn cmp(a: &Exact, b: &Exact) -> Ordering {
    a.compare(b, &mut w()).unwrap()
}

fn abs(a: &Exact) -> Exact {
    a.abs(&mut w()).unwrap()
}

fn sub(a: &Exact, b: &Exact) -> Exact {
    a.sub(b, &mut w()).unwrap()
}

fn mul(a: &Exact, b: &Exact) -> Exact {
    a.mul(b, &mut w()).unwrap()
}

fn add(a: &Exact, b: &Exact) -> Exact {
    a.add(b, &mut w()).unwrap()
}

/// `|a − b| <= bound`.
fn within(a: &Exact, b: &Exact, bound: &Exact) -> bool {
    cmp(&abs(&sub(a, b)), bound) != Ordering::Greater
}

/// A neighbour of `x` a little above it: `x + |x|·10^−k`.
fn above(x: &Exact, k: i64) -> Exact {
    let step = mul(&abs(x), &exact(&format!("1e-{k}")));
    let step = if step.is_zero() {
        exact(&format!("1e-{k}"))
    } else {
        step
    };
    add(x, &step)
}

#[test]
fn monotone_functions() {
    let mut rng = Rng(0x5EED_0001);
    let increasing: &[(Unary, i64, i64, bool)] = &[
        (real::exp, -3, 3, true),
        (real::log, -300, 300, false),
        (real::log10, -300, 300, false),
        (real::sqrt, -300, 300, false),
        (real::atan, -30, 30, true),
        (real::asin, -3, -1, true),
        (real::sin, -4, -1, true),
        (real::tan, -4, -1, true),
    ];
    for &(f, lo, hi, signed) in increasing {
        for _ in 0..300 {
            let x = {
                let sign = signed && rng.below(2) == 0;
                rng.decimal(lo, hi, sign)
            };
            let k = rng.step();
            let y = above(&x, k);
            assert_ne!(
                cmp(&value(f, &x), &value(f, &y)),
                Ordering::Greater,
                "at {x:?}"
            );
        }
    }
    for _ in 0..300 {
        let x = {
            let sign = rng.below(2) == 0;
            rng.decimal(-3, -1, sign)
        };
        let k = rng.step();
        let y = above(&x, k);
        assert_ne!(
            cmp(&value(real::acos, &x), &value(real::acos, &y)),
            Ordering::Less
        );
        let x = rng.decimal(-3, -1, false);
        let k = rng.step();
        let y = above(&x, k);
        assert_ne!(
            cmp(&value(real::cos, &x), &value(real::cos, &y)),
            Ordering::Less
        );
    }
}

#[test]
fn exp_and_log_are_inverse_to_within_the_rounding() {
    let mut rng = Rng(0x5EED_0002);
    let half_ulp = exact("5e-34");
    let slack = exact("1.0001");
    for _ in 0..400 {
        // |RN(exp(RN(ln x))) − x| <= 5·10^−34·|x|·(1 + |ln x|), to first order.
        let x = rng.decimal(-50, 50, false);
        let l = value(real::log, &x);
        let back = value(real::exp, &l);
        let bound = mul(
            &mul(&mul(&half_ulp, &x), &add(&Exact::one(), &abs(&l))),
            &slack,
        );
        assert!(within(&back, &x, &bound), "exp(log({x:?}))");
        // |RN(ln(RN(exp y))) − y| <= 5·10^−34·(1 + |y|).
        let y = {
            let sign = rng.below(2) == 0;
            rng.decimal(-5, 2, sign)
        };
        let e = value(real::exp, &y);
        let back = value(real::log, &e);
        let bound = mul(&mul(&half_ulp, &add(&Exact::one(), &abs(&y))), &slack);
        assert!(within(&back, &y, &bound), "log(exp({y:?}))");
    }
}

#[test]
fn symmetry() {
    let mut rng = Rng(0x5EED_0003);
    let odd: &[Unary] = &[real::sin, real::tan, real::atan, real::asin];
    for _ in 0..300 {
        let x = rng.decimal(-6, 1, false);
        let minus = x.neg(&mut w()).unwrap();
        for &f in odd {
            let (a, b) = (f(&x, &mut w()), f(&minus, &mut w()));
            if let (Ok(a), Ok(b)) = (a, b) {
                assert_eq!(a.value.neg(&mut w()).unwrap(), b.value);
            }
        }
        assert_eq!(value(real::cos, &x), value(real::cos, &minus));
    }
}

#[test]
fn sin_squared_plus_cos_squared() {
    // |s² + c² − 1| <= 2·5·10^−34·(sin² + cos²) + O(10^−67) < 1.01·10^−33.
    let mut rng = Rng(0x5EED_0004);
    let bound = exact("1.01e-33");
    for _ in 0..400 {
        let x = {
            let sign = rng.below(2) == 0;
            rng.decimal(-5, 5, sign)
        };
        let s = value(real::sin, &x);
        let c = value(real::cos, &x);
        let sum = add(&mul(&s, &s), &mul(&c, &c));
        assert!(within(&sum, &Exact::one(), &bound), "at {x:?}");
    }
}

#[test]
fn asin_plus_acos_is_half_pi() {
    // Each is within 5·10^−34 of its value (both are below 2), π/2 too.
    let mut rng = Rng(0x5EED_0005);
    let half_pi = mul(&value_pi(), &exact("0.5"));
    let bound = exact("2.5e-33");
    for _ in 0..300 {
        let x = {
            let sign = rng.below(2) == 0;
            rng.decimal(-6, -1, sign)
        };
        let sum = add(&value(real::asin, &x), &value(real::acos, &x));
        assert!(within(&sum, &half_pi, &bound), "at {x:?}");
    }
}

fn value_pi() -> Exact {
    real::pi(&mut w()).unwrap().value
}

#[test]
fn sqrt_squared_and_pow_half() {
    let mut rng = Rng(0x5EED_0006);
    let half = exact("0.5");
    let bound_rel = exact("1.0001e-33");
    for _ in 0..400 {
        let x = rng.decimal(-200, 200, false);
        let r = value(real::sqrt, &x);
        assert!(within(&mul(&r, &r), &x, &mul(&bound_rel, &x)), "at {x:?}");
        let p = real::pow(&x, &half, &mut w()).unwrap().value;
        assert_eq!(p, r, "pow(x, 1/2) is sqrt(x) at {x:?}");
    }
}

#[test]
fn stored_constants_agree_with_their_series() {
    // The first 4 096 bits in every run; all of them below, in release.
    check_stored_constants(4096);
}

#[test]
#[ignore = "every stored bit, 83 184 of each constant: about a second in release"]
fn every_stored_bit_agrees_with_the_series() {
    check_stored_constants(consts::STORED_PREC);
}

/// The stored limbs against the series at `prec` bits: the two balls
/// overlap, and each is a few ulps wide, so the stored limbs are right to
/// within those ulps.
fn check_stored_constants(prec: usize) {
    let mut work = Work::new(u64::MAX);
    let pairs = [
        (
            consts::pi(prec, &mut work).unwrap(),
            consts::pi_series(prec.saturating_add(1), &mut work).unwrap(),
        ),
        (
            consts::ln2(prec, &mut work).unwrap(),
            consts::ln2_series(prec.saturating_add(1), &mut work).unwrap(),
        ),
        (
            consts::ln10(prec, &mut work).unwrap(),
            consts::ln10_series(prec.saturating_add(1), &mut work).unwrap(),
        ),
    ];
    for (stored, series) in pairs {
        let series = series.with_prec(stored.prec(), &mut work).unwrap();
        let gap = stored.mid().sub(series.mid()).abs();
        let reach = stored.rad().add(series.rad());
        assert!(gap.compare(&reach).is_le(), "{gap:?} > {reach:?}");
        assert!(reach.compare(&BigInt::from_u64(64)).is_le());
    }
}

#[test]
fn exact_cases() {
    let cases: &[(Unary, &str, &str)] = &[
        (real::exp, "0", "1"),
        (real::log, "1", "0"),
        (real::log10, "1000", "3"),
        (real::log10, "1e-25", "-25"),
        (real::sin, "0", "0"),
        (real::cos, "0", "1"),
        (real::tan, "0", "0"),
        (real::asin, "0", "0"),
        (real::acos, "1", "0"),
        (real::atan, "0", "0"),
        (real::sqrt, "0.0144", "0.12"),
        (real::sqrt, "0", "0"),
    ];
    for (f, x, expected) in cases {
        let got = f(&exact(x), &mut w()).unwrap();
        assert!(got.exact, "{x}");
        assert_eq!(got.value, exact(expected), "{x}");
    }
    // sqrt(1/9) is 1/3 exactly, not RN34(1/3).
    let ninth = exact("1").div(&exact("9"), &mut w()).unwrap();
    let third = exact("1").div(&exact("3"), &mut w()).unwrap();
    assert_eq!(value(real::sqrt, &ninth), third);
    // (8/27)^(-2/3) = 9/4, 4^(1/2) = 2, 2^(1/2) is not exact.
    let base = exact("8").div(&exact("27"), &mut w()).unwrap();
    let y = exact("-2").div(&exact("3"), &mut w()).unwrap();
    let got = real::pow(&base, &y, &mut w()).unwrap();
    assert!(got.exact);
    assert_eq!(got.value, exact("2.25"));
    assert!(
        !real::pow(&exact("2"), &exact("0.5"), &mut w())
            .unwrap()
            .exact
    );
    assert_eq!(value_pow("0", "0.5"), exact("0"));
    assert_eq!(value_pow("1", "0.123"), exact("1"));
    assert_eq!(value_pow("0", "0"), exact("1"));
    assert_eq!(value_pow("-2", "3"), exact("-8"));
}

fn value_pow(x: &str, y: &str) -> Exact {
    real::pow(&exact(x), &exact(y), &mut w()).unwrap().value
}

#[test]
fn domain_and_range_errors() {
    let code = |r: Result<Evaluation, RealError>| r.unwrap_err().code();
    assert_eq!(code(real::log(&exact("0"), &mut w())), "ERR_DOMAIN");
    assert_eq!(code(real::log10(&exact("-1"), &mut w())), "ERR_DOMAIN");
    assert_eq!(code(real::sqrt(&exact("-1e-9"), &mut w())), "ERR_DOMAIN");
    assert_eq!(
        code(real::asin(&exact("1.0000000001"), &mut w())),
        "ERR_DOMAIN"
    );
    assert_eq!(code(real::acos(&exact("-2"), &mut w())), "ERR_DOMAIN");
    assert_eq!(
        code(real::pow(&exact("-8"), &exact("0.5"), &mut w())),
        "ERR_DOMAIN"
    );
    assert_eq!(
        code(real::pow(&exact("0"), &exact("-0.5"), &mut w())),
        "ERR_DIVISION_BY_ZERO"
    );
    assert_eq!(
        code(real::pow(&exact("0"), &exact("-2"), &mut w())),
        "ERR_DIVISION_BY_ZERO"
    );
    assert_eq!(
        code(real::exp(&exact("11055"), &mut w())),
        "ERR_RESULT_RANGE"
    );
    assert_eq!(
        code(real::exp(&exact("-11054"), &mut w())),
        "ERR_RESULT_RANGE"
    );
    assert_eq!(
        code(real::exp(&exact("1e30"), &mut w())),
        "ERR_RESULT_RANGE"
    );
    assert!(real::exp(&exact("11052"), &mut w()).is_ok());
    assert_eq!(
        code(real::sin(&exact("1e-4801"), &mut w())),
        "ERR_RESULT_RANGE"
    );
    assert_eq!(
        code(real::pow(&exact("10"), &exact("4801.5"), &mut w())),
        "ERR_RESULT_RANGE"
    );
    // asin(±1) = ±π/2, rounded.
    let half_pi = value(real::asin, &exact("1"));
    assert_eq!(
        real::to_text(&half_pi, &mut w()).unwrap(),
        "1.570796326794896619231321691639751"
    );
    assert_eq!(value(real::acos, &exact("-1")), value_pi());
}

#[test]
fn tan_near_a_pole() {
    // A 60-digit approximation of π/2: tan is about 1/(π/2 − x), huge but
    // in range; the reference is mpmath at adaptive precision.
    let x = exact("1.57079632679489661923132169163975144209858469968755291048747");
    let got = value(real::tan, &x);
    assert_eq!(
        real::to_text(&got, &mut w()).unwrap(),
        "4.355108760033210145795982808595517E+59"
    );
}

#[test]
fn trigonometric_functions_of_huge_arguments() {
    // No argument limit: π is taken to the argument's size. References from
    // mpmath at 5 100 and 6 000 digits, which agree.
    let text = |f: Unary, x: &str| real::to_text(&value(f, &exact(x)), &mut w()).unwrap();
    assert_eq!(
        text(real::sin, "1e300"),
        "-0.9857504251603769966090475314298955"
    );
    assert_eq!(
        text(real::cos, "1e300"),
        "-0.1682144443742450728518756644355558"
    );
    assert_eq!(
        text(real::sin, "1e4800"),
        "-0.9630064743426369634831373211927478"
    );
    assert_eq!(
        text(real::cos, "1e4800"),
        "0.2694782558466714133090660113949024"
    );
    assert_eq!(
        text(real::tan, "1e4800"),
        "-3.573596212120993614014350818158124"
    );
    assert_eq!(
        text(real::sin, "-7.25e2000"),
        "0.9247651097236371853070646289396445"
    );
    assert_eq!(
        text(real::cos, "-7.25e2000"),
        "0.3805384236024389658275517639261741"
    );
    assert_eq!(
        text(real::tan, "-7.25e2000"),
        "2.430149105494192557229347829605001"
    );
}
