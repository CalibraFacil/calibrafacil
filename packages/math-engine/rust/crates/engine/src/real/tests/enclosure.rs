//! The containment property of `ball.rs`, tested directly: for every
//! operation, every point of its input balls (their two ends, their
//! midpoints and points between) maps into its output ball, checked with
//! exact rationals; and the output radius is not grossly larger than the
//! spread of those images. For the kernels and the constants, the ball at a
//! precision `p` must contain the ball of the same function at `4p`.
//!
//! Before these tests a radius bound made too small (`up` returning 1 for
//! every negative exponent) and a radius read as zero passed the whole unit
//! suite and the oracle corpus (research report 3, §2.2 addendum): Ziv's
//! loop is only as correct as these enclosures, and the sweeps reach a
//! rounding boundary within one ulp too rarely to see them fail.
//!
//! The inputs are chosen to put the radius terms at their worst: midpoints
//! whose bit length ranges from far below to far above the precision (so
//! that `up(r, bits(m) − p)` takes negative and positive exponents), just
//! below powers of two, radii from 0 to 2^40 ulps on the machine-word paths
//! and beyond 2^64 on the big-integer ones.

#![allow(
    clippy::arithmetic_side_effects,
    clippy::as_conversions,
    clippy::cast_possible_truncation,
    clippy::indexing_slicing,
    reason = "test code: sizes and indices of generated cases, all small"
)]

use std::cmp::Ordering;

use crate::bigint::BigInt;
use crate::real::ball::Ball;
use crate::real::error::Fail;
use crate::real::{Exact, Work, consts, kernel};

struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }

    fn below(&mut self, n: u64) -> u64 {
        self.next() % n
    }

    /// A positive integer of exactly `bits` bits, sometimes `2^bits − 1`.
    fn integer(&mut self, bits: usize) -> BigInt {
        if bits == 0 {
            return BigInt::zero();
        }
        if self.below(8) == 0 {
            return BigInt::one().shl(bits).sub(&BigInt::one());
        }
        let mut value = BigInt::one();
        let mut left = bits - 1;
        while left > 0 {
            let take = left.min(63);
            value = value
                .shl(take)
                .add(&BigInt::from_u64(self.next() >> (64 - take)));
            left -= take;
        }
        value
    }

    /// A positive integer of 1 to `n` bits.
    fn sized(&mut self, n: u64) -> BigInt {
        self.sized_from(1, n)
    }

    /// A positive integer of `from` to `from + n − 1` bits.
    fn sized_from(&mut self, from: usize, n: u64) -> BigInt {
        let bits = from + self.below(n) as usize;
        self.integer(bits)
    }

    /// A ball at precision `prec`: a midpoint of `prec − 70` to `prec + 70`
    /// bits, either sign, and a radius of 0, a few ulps, up to 2^40, or
    /// beyond a machine word.
    fn ball(&mut self, prec: usize) -> Ball {
        let spread = self.below(141) as usize;
        let bits = (prec + spread).saturating_sub(70).max(1);
        let mut mid = self.integer(bits);
        if self.below(2) == 0 {
            mid = mid.negated();
        }
        let rad = match self.below(6) {
            0 => BigInt::zero(),
            1 | 2 => BigInt::from_u64(self.below(8)),
            3 | 4 => BigInt::from_u64(self.below(1 << 40)),
            _ => self.sized_from(64, 40),
        };
        Ball::from_parts(mid, rad, prec).unwrap()
    }

    /// A ball whose values are all positive.
    fn positive_ball(&mut self, prec: usize) -> Ball {
        loop {
            let ball = self.ball(prec);
            let mid = ball.mid().abs();
            if mid.compare(&ball.rad().add(&BigInt::one())) == Ordering::Greater {
                return Ball::from_parts(mid, ball.rad().clone(), prec).unwrap();
            }
        }
    }
}

fn work() -> Work {
    Work::new(u64::MAX)
}

fn exact(num: BigInt, den: BigInt) -> Exact {
    Exact::ratio(num, den, &mut work()).unwrap()
}

/// `n / 2^p` exactly.
fn dyadic(n: &BigInt, p: usize) -> Exact {
    exact(n.clone(), BigInt::one().shl(p))
}

/// Points of a ball: both ends, the midpoint, and two points between
/// (a quarter of the way in from each end, at one more bit).
fn points(ball: &Ball) -> Vec<Exact> {
    let p = ball.prec();
    let (m, r) = (ball.mid(), ball.rad());
    let mut out = vec![dyadic(&m.sub(r), p), dyadic(&m.add(r), p), dyadic(m, p)];
    if !r.is_zero() {
        let twice = m.shl(2);
        out.push(dyadic(&twice.sub(r), p + 2));
        out.push(dyadic(&twice.add(r).add(&BigInt::one()), p + 2));
    }
    out
}

/// `lo <= v <= hi` for the ball's ends, exactly.
fn inside(ball: &Ball, value: &Exact) -> bool {
    let p = ball.prec();
    let mut w = work();
    let (lo, hi) = ball.ends(&mut w).unwrap();
    dyadic(&lo, p).compare(value, &mut w).unwrap() != Ordering::Greater
        && dyadic(&hi, p).compare(value, &mut w).unwrap() != Ordering::Less
}

/// The ball's radius in ulps against the spread of the images: `rad <=
/// factor·W + 8`, `W` the largest distance (in ulps, rounded up) from the
/// midpoint to an image. The factor is 4 for the operations whose machine-word
/// radius bounds two terms by `up` (each at most twice the exact term), 32
/// for the quotient, whose short path also bounds `|m_y|` and `|m_y| − r_y`
/// from below by powers of two (`Ball::div_radius_small`).
fn not_loose(ball: &Ball, images: &[Exact], factor: u64) -> bool {
    let p = ball.prec();
    let mut w = work();
    let mid = dyadic(ball.mid(), p);
    let mut spread = BigInt::zero();
    for image in images {
        let d = image.sub(&mid, &mut w).unwrap().abs(&mut w).unwrap();
        let scaled = d.mul_pow2(i64::try_from(p).unwrap(), &mut w).unwrap();
        let ceil = scaled.ceil(&mut w).unwrap();
        if ceil.numerator().compare(&spread) == Ordering::Greater {
            spread = ceil.numerator().clone();
        }
    }
    let limit = spread
        .mul(&BigInt::from_u64(factor))
        .add(&BigInt::from_u64(8));
    ball.rad().compare(&limit) != Ordering::Greater
}

fn check(name: &str, out: &Ball, images: &[Exact], loose: bool) {
    check_within(name, out, images, loose.then_some(4));
}

fn check_within(name: &str, out: &Ball, images: &[Exact], factor: Option<u64>) {
    for image in images {
        assert!(
            inside(out, image),
            "{name}: an image escapes the ball {:?}",
            (out.mid(), out.rad(), out.prec())
        );
    }
    if let Some(factor) = factor {
        assert!(
            not_loose(out, images, factor),
            "{name}: radius {} for images within a few ulps",
            out.rad().to_decimal_string()
        );
    }
}

const CASES: usize = 4000;

#[test]
fn every_binary_operation_contains_the_images_of_its_inputs() {
    let mut rng = Rng(0x0dd_ba11);
    for case in 0..CASES {
        let prec = [64, 113, 144, 200, 333][case % 5];
        let x = rng.ball(prec);
        let y = rng.ball(prec);
        let mut w = work();
        let (xs, ys) = (points(&x), points(&y));
        let pairs = |f: &dyn Fn(&Exact, &Exact) -> Option<Exact>| -> Vec<Exact> {
            let mut out = Vec::new();
            for a in &xs {
                for b in &ys {
                    if let Some(v) = f(a, b) {
                        out.push(v);
                    }
                }
            }
            out
        };
        check(
            "add",
            &x.add(&y, &mut w).unwrap(),
            &pairs(&|a, b| Some(a.add(b, &mut work()).unwrap())),
            true,
        );
        check(
            "sub",
            &x.sub(&y, &mut w).unwrap(),
            &pairs(&|a, b| Some(a.sub(b, &mut work()).unwrap())),
            true,
        );
        check(
            "mul",
            &x.mul(&y, &mut w).unwrap(),
            &pairs(&|a, b| Some(a.mul(b, &mut work()).unwrap())),
            true,
        );
        match x.div(&y, &mut w) {
            Ok(q) => check_within(
                "div",
                &q,
                &pairs(&|a, b| Some(a.div(b, &mut work()).unwrap())),
                Some(32),
            ),
            Err(Fail::Imprecise) => {
                // Refused exactly when the divisor's ball holds zero.
                assert!(y.contains_zero(&mut w).unwrap());
            }
            Err(Fail::Error(e)) => panic!("div: {e}"),
        }
    }
}

#[test]
fn every_unary_operation_contains_the_images_of_its_input() {
    let mut rng = Rng(0x005e_ed0f_ba11);
    for case in 0..CASES {
        let prec = [64, 113, 144, 200, 333][case % 5];
        let x = rng.ball(prec);
        let xs = points(&x);
        let mut w = work();
        let map = |f: &dyn Fn(&Exact) -> Exact| -> Vec<Exact> { xs.iter().map(f).collect() };
        // An integer factor and a ratio of integers, of either sign and of
        // one word or several.
        let k = {
            let k = rng.sized(90);
            if rng.below(2) == 0 { k.negated() } else { k }
        };
        let k_exact = Exact::integer(k.clone()).unwrap();
        let b = rng.sized(90);
        let b_exact = Exact::integer(b.clone()).unwrap();
        check(
            "neg",
            &x.neg(),
            &map(&|a| a.neg(&mut work()).unwrap()),
            true,
        );
        check(
            "mul_int",
            &x.mul_int(&k, &mut w).unwrap(),
            &map(&|a| a.mul(&k_exact, &mut work()).unwrap()),
            false,
        );
        if !k.is_zero() {
            check(
                "div_int",
                &x.div_int(&k, &mut w).unwrap(),
                &map(&|a| a.div(&k_exact, &mut work()).unwrap()),
                true,
            );
        }
        let ratio = k_exact.div(&b_exact, &mut work()).unwrap();
        check(
            "mul_ratio",
            &x.mul_ratio(&k, &b, &mut w).unwrap(),
            &map(&|a| a.mul(&ratio, &mut work()).unwrap()),
            true,
        );
        let s = rng.below(130) as usize;
        let two_s = Exact::integer(BigInt::one().shl(s)).unwrap();
        check(
            "scale_down",
            &x.scale_down(s, &mut w).unwrap(),
            &map(&|a| a.div(&two_s, &mut work()).unwrap()),
            true,
        );
        check(
            "scale_up",
            &x.scale_up(s, &mut w).unwrap(),
            &map(&|a| a.mul(&two_s, &mut work()).unwrap()),
            false,
        );
        for q in [prec.saturating_sub(s).max(1), prec + s] {
            check(
                "with_prec",
                &x.with_prec(q, &mut w).unwrap(),
                &map(&|a| a.clone()),
                true,
            );
        }
        let wide = x.widen(&BigInt::from_u64(rng.below(100)), &mut w).unwrap();
        check("widen", &wide, &xs, false);
    }
}

#[test]
fn the_square_root_contains_the_roots_of_its_input() {
    let mut rng = Rng(0x0005_1077);
    for case in 0..CASES {
        let prec = [64, 113, 144, 200, 333][case % 5];
        let x = rng.positive_ball(prec);
        let root = match x.sqrt(&mut work()) {
            Ok(root) => root,
            Err(Fail::Imprecise) => continue,
            Err(Fail::Error(e)) => panic!("sqrt: {e}"),
        };
        // √a is in [lo, hi] when lo >= 0, lo² <= a and hi² >= a.
        let (lo, hi) = root.ends(&mut work()).unwrap();
        let p = root.prec();
        let lo_sq = dyadic(&lo.mul(&lo), 2 * p);
        let hi_sq = dyadic(&hi.mul(&hi), 2 * p);
        let mut w = work();
        for a in points(&x) {
            assert!(
                lo.is_negative() || lo_sq.compare(&a, &mut w).unwrap() != Ordering::Greater,
                "sqrt: the low end is above the root"
            );
            assert!(
                hi_sq.compare(&a, &mut w).unwrap() != Ordering::Less,
                "sqrt: the high end is below the root"
            );
        }
        // Not loose: the radius is a few ulps beyond the spread of the
        // roots, which is at most r_x·2^p/(2·√(m_x − r_x)) + 1 ulps.
        let low = x.mid().sub(x.rad());
        let root_low = low.shl(prec).sqrt_floor().unwrap();
        let spread = x.rad().shl(prec).div_rem(&root_low.shl(1)).unwrap().0;
        let limit = spread.shl(2).add(&BigInt::from_u64(8));
        assert!(
            root.rad().compare(&limit) != Ordering::Greater,
            "sqrt: loose"
        );
    }
}

#[test]
fn the_constructors_contain_their_values() {
    let mut rng = Rng(0x00c0_1157);
    for case in 0..CASES {
        let prec = [64, 113, 144, 200, 333][case % 5];
        let num = rng.sized(300);
        let num = if rng.below(2) == 0 {
            num.negated()
        } else {
            num
        };
        let den = rng.sized(300);
        let value = exact(num.clone(), den.clone());
        let mut w = work();
        let ball = Ball::ratio(&num, &den, prec, &mut w).unwrap();
        check("ratio", &ball, std::slice::from_ref(&value), true);
        check(
            "exact",
            &Ball::exact(&value, prec, &mut w).unwrap(),
            std::slice::from_ref(&value),
            true,
        );
        check(
            "integer",
            &Ball::integer(&num, prec, &mut w).unwrap(),
            &[Exact::integer(num.clone()).unwrap()],
            true,
        );
    }
}

/// `inner ⊆ outer` for two enclosures `ball·2^e` of one value.
fn within(outer: &Ball, outer_exp: i64, inner: &Ball, inner_exp: i64) -> bool {
    let mut w = work();
    let scale = |n: &BigInt, ball: &Ball, exp: i64| -> Exact {
        dyadic(n, ball.prec()).mul_pow2(exp, &mut work()).unwrap()
    };
    let (olo, ohi) = outer.ends(&mut w).unwrap();
    let (ilo, ihi) = inner.ends(&mut w).unwrap();
    scale(&olo, outer, outer_exp)
        .compare(&scale(&ilo, inner, inner_exp), &mut w)
        .unwrap()
        != Ordering::Greater
        && scale(&ohi, outer, outer_exp)
            .compare(&scale(&ihi, inner, inner_exp), &mut w)
            .unwrap()
            != Ordering::Less
}

/// A ball of an exact value `num/den` at `prec`, for a kernel's argument.
fn argument(num: &BigInt, den: &BigInt, prec: usize) -> Ball {
    Ball::ratio(num, den, prec, &mut work()).unwrap()
}

#[test]
fn every_kernel_contains_its_value_at_four_times_the_precision() {
    let mut rng = Rng(0x000c_e7e1);
    for case in 0..600 {
        let prec = [64, 113, 144, 200][case % 4];
        let fine = 4 * prec;
        let den = BigInt::one().shl(40);
        // exp of an argument in (−40, 40).
        let num = rng.sized(45);
        let num = if rng.below(2) == 0 {
            num.negated()
        } else {
            num
        };
        let (coarse, k1) = kernel::exp_ball(&argument(&num, &den, prec), &mut work()).unwrap();
        let (sharp, k2) = kernel::exp_ball(&argument(&num, &den, fine), &mut work()).unwrap();
        assert!(within(&coarse, k1, &sharp, k2), "exp_ball at {prec}");
        assert!(
            coarse.rel_bits() >= i64::try_from(prec).unwrap() - 16,
            "exp_ball loose"
        );
        // ln of a positive ratio, and ln of a ball in (1/2, 4).
        let a = rng.sized(200);
        let b = rng.sized(200);
        let coarse = kernel::ln_ratio(&a, &b, prec, &mut work()).unwrap();
        let sharp = kernel::ln_ratio(&a, &b, fine, &mut work()).unwrap();
        assert!(within(&coarse, 0, &sharp, 0), "ln_ratio at {prec}");
        assert!(coarse.rad().bit_length() <= 16, "ln_ratio loose");
        let x = rng.integer(60).add(&BigInt::one().shl(59));
        let coarse = kernel::ln_ball(&argument(&x, &den.shl(20), prec), &mut work()).unwrap();
        let sharp = kernel::ln_ball(&argument(&x, &den.shl(20), fine), &mut work()).unwrap();
        assert!(within(&coarse, 0, &sharp, 0), "ln_ball at {prec}");
        // sin, cos and atan of an argument in [−1, 1].
        let t = rng.integer(40);
        let t = if rng.below(2) == 0 { t.negated() } else { t };
        let (s1, c1) = kernel::sin_cos(&argument(&t, &den, prec), &mut work()).unwrap();
        let (s2, c2) = kernel::sin_cos(&argument(&t, &den, fine), &mut work()).unwrap();
        assert!(
            within(&s1, 0, &s2, 0) && within(&c1, 0, &c2, 0),
            "sin_cos at {prec}"
        );
        for cosine in [false, true] {
            let one =
                kernel::sin_cos_small(&argument(&t, &den, prec), cosine, &mut work()).unwrap();
            let two =
                kernel::sin_cos_small(&argument(&t, &den, fine), cosine, &mut work()).unwrap();
            assert!(within(&one, 0, &two, 0), "sin_cos_small at {prec}");
        }
        let coarse = kernel::atan_small(&argument(&t, &den, prec), &mut work()).unwrap();
        let sharp = kernel::atan_small(&argument(&t, &den, fine), &mut work()).unwrap();
        assert!(within(&coarse, 0, &sharp, 0), "atan_small at {prec}");
        // The reduction of a large argument by π/2.
        let big = rng.sized(120);
        let x = Exact::ratio(big, BigInt::from_u64(7), &mut work()).unwrap();
        let (r1, q1) = kernel::reduce_half_pi(&x, prec, &mut work()).unwrap();
        let (r2, q2) = kernel::reduce_half_pi(&x, fine, &mut work()).unwrap();
        assert_eq!(q1, q2);
        assert!(within(&r1, 0, &r2, 0), "reduce_half_pi at {prec}");
    }
}

#[test]
fn the_constants_contain_their_values_at_four_times_the_precision() {
    for prec in [64, 113, 144, 200, 1000, 3000] {
        let fine = 4 * prec;
        let mut w = work();
        for (name, coarse, sharp) in [
            ("pi", consts::pi(prec, &mut w), consts::pi(fine, &mut w)),
            ("ln2", consts::ln2(prec, &mut w), consts::ln2(fine, &mut w)),
            (
                "ln10",
                consts::ln10(prec, &mut w),
                consts::ln10(fine, &mut w),
            ),
            (
                "pi_series",
                consts::pi_series(prec, &mut w),
                consts::pi_series(fine, &mut w),
            ),
            (
                "ln2_series",
                consts::ln2_series(prec, &mut w),
                consts::ln2_series(fine, &mut w),
            ),
        ] {
            let (coarse, sharp) = (coarse.unwrap(), sharp.unwrap());
            assert!(within(&coarse, 0, &sharp, 0), "{name} at {prec}");
            assert!(coarse.rad().bit_length() <= 4, "{name} loose at {prec}");
        }
        for k in ["1", "-3", "123456789", "-98765432109876543210"] {
            let k = BigInt::parse_decimal(k).unwrap();
            let one = consts::k_ln2(&k, prec, &mut w).unwrap();
            let two = consts::k_ln2(&k, fine, &mut w).unwrap();
            assert!(within(&one, 0, &two, 0), "k_ln2 at {prec}");
            let one = consts::k_half_pi(&k, prec, &mut w).unwrap();
            let two = consts::k_half_pi(&k, fine, &mut w).unwrap();
            assert!(within(&one, 0, &two, 0), "k_half_pi at {prec}");
        }
    }
}

/// Edge cases that once mattered: a radius of many ulps on a midpoint of
/// exactly the precision's size, where `up(r, bits(m) − p)` is `r` itself.
#[test]
fn a_large_radius_on_a_unit_midpoint_is_carried_whole() {
    let prec = 144;
    let one = BigInt::one().shl(prec);
    for r in [1_u64, 2, 1 << 20, 1 << 40, u64::MAX] {
        let x = Ball::from_parts(one.sub(&BigInt::one()), BigInt::from_u64(r), prec).unwrap();
        let y = Ball::from_parts(one.clone(), BigInt::zero(), prec).unwrap();
        let mut w = work();
        let product = x.mul(&y, &mut w).unwrap();
        check("mul", &product, &points(&x), true);
        let product = y.mul(&x, &mut w).unwrap();
        check("mul", &product, &points(&x), true);
        let quotient = x.div(&y, &mut w).unwrap();
        check("div", &quotient, &points(&x), true);
        let quotient = y.div(
            &Ball::from_parts(one.clone(), BigInt::from_u64(r.min(1 << 40)), prec).unwrap(),
            &mut w,
        );
        if let Ok(q) = quotient {
            let images: Vec<Exact> = points(
                &Ball::from_parts(one.clone(), BigInt::from_u64(r.min(1 << 40)), prec).unwrap(),
            )
            .iter()
            .map(|b| Exact::one().div(b, &mut work()).unwrap())
            .collect();
            check("div", &q, &images, true);
        }
    }
}

/// Division by a ball whose radius is between an eighth of its midpoint and
/// the midpoint itself, without holding zero: the short path of
/// `Ball::div_radius_small` bounds `|m_y| − r_y` from below by
/// `2^(bits(m_y)−2)`, which holds only for a radius at most a quarter of the
/// midpoint, so it must leave these divisors to the general path. The
/// generator of the test above draws them too rarely to see a guard that
/// lets them through (cargo-mutants: `>` made `<` or `==` in that guard
/// survived the numeric tests).
#[test]
fn a_divisor_with_a_radius_near_its_midpoint_is_divided_whole() {
    let mut rng = Rng(0x05ee_dd1f);
    for case in 0..2000 {
        let prec = [64, 113, 144][case % 3];
        let x = rng.ball(prec);
        let bits = 4 + (rng.below(57) as usize);
        let mid = rng.integer(bits);
        if mid.bit_length() < 4 {
            continue;
        }
        let low = mid.shr(3);
        let span = mid.sub(&low).sub(&BigInt::one());
        let rad = low.add(&BigInt::from_u64(rng.below(span.to_u64().unwrap() + 1)));
        let mid = if rng.below(2) == 0 {
            mid.negated()
        } else {
            mid
        };
        let y = Ball::from_parts(mid, rad, prec).unwrap();
        let mut w = work();
        assert!(!y.contains_zero(&mut w).unwrap());
        let quotient = x.div(&y, &mut w).unwrap();
        let mut images = Vec::new();
        for a in points(&x) {
            for b in points(&y) {
                images.push(a.div(&b, &mut work()).unwrap());
            }
        }
        check_within("div by a wide divisor", &quotient, &images, None);
    }
}
