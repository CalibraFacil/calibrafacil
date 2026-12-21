//! No NaN sign or payload reaches an answer: every function of `binary64`
//! fed NaNs of random sign and payload (quiet and signalling) answers either
//! a NaN, which every writer of a figure refuses (SPEC 6 and 7), or one and
//! the same value whatever the NaN's bits.
//!
//! The WebAssembly specification leaves the sign and the payload of a NaN an
//! instruction produces non-deterministic (WebAssembly 3.0, Numerics, "NaN
//! propagation"), and so does Rust (RFC 3514). Neither can change a bit of
//! the engine's output if no function lets the bits of a NaN decide a
//! non-NaN result, which is what this checks: for one-argument functions on
//! the NaN alone, for two-argument ones with the NaN on either side of an
//! ordinary argument. How many NaNs, and which, are set by `NAN_CASES`
//! (default 20 000) and `NAN_SEED` (default one); the weekly workflow runs a
//! million with the week as the seed.

#![allow(
    clippy::float_cmp,
    reason = "test code: exact comparison of doubles is the point"
)]

use super::*;

/// A xorshift generator: the test needs reproducible bits, not quality.
struct Bits(u64);

impl Bits {
    fn next(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.0 = x;
        x
    }

    /// A NaN of random sign and payload: exponent all ones, a mantissa that
    /// is not zero (quiet when its top bit is set, signalling otherwise).
    fn nan(&mut self) -> f64 {
        let raw = self.next();
        let mantissa = raw & 0x000f_ffff_ffff_ffff;
        let mantissa = if mantissa == 0 { 1 } else { mantissa };
        let value =
            f64::from_bits((raw & 0x8000_0000_0000_0000) | 0x7ff0_0000_0000_0000 | mantissa);
        assert!(value.is_nan());
        value
    }
}

fn settings() -> (usize, u64) {
    let cases = std::env::var("NAN_CASES")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(20_000);
    let seed = std::env::var("NAN_SEED")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(1);
    (cases, seed.wrapping_mul(0x9e37_79b9_7f4a_7c15) | 1)
}

/// The ordinary arguments a two-argument function meets beside a NaN.
const ORDINARY: [f64; 12] = [
    0.0,
    -0.0,
    1.0,
    -1.0,
    0.5,
    2.0,
    -3.5,
    1.0e300,
    -1.0e-300,
    f64::INFINITY,
    f64::NEG_INFINITY,
    f64::MIN_POSITIVE,
];

/// Every answer of `f` to the NaNs is a NaN, or the same value for all.
fn holds(name: &str, cases: usize, generator: &mut Bits, f: &dyn Fn(f64) -> f64) {
    let mut seen: Option<u64> = None;
    for _ in 0..cases {
        let nan = generator.nan();
        let answer = f(nan);
        if answer.is_nan() {
            continue;
        }
        match seen {
            None => seen = Some(answer.to_bits()),
            Some(bits) => assert_eq!(
                bits,
                answer.to_bits(),
                "{name}: the NaN {:016x} decided a non-NaN answer",
                nan.to_bits()
            ),
        }
    }
}

type Unary = (&'static str, fn(f64) -> f64);
type Binary = (&'static str, fn(f64, f64) -> f64);

#[test]
fn no_nan_bits_reach_an_answer() {
    let (cases, seed) = settings();
    let mut generator = Bits(seed);
    let unary: [Unary; 15] = [
        ("exp", exp),
        ("log", log),
        ("log1p", log1p),
        ("log10", log10),
        ("sin", sin),
        ("cos", cos),
        ("tan", tan),
        ("asin", asin),
        ("acos", acos),
        ("atan", atan),
        ("round_half_up", round_half_up),
        ("trunc", trunc),
        ("is_integer", |x| if is_integer(x) { 1.0 } else { 0.0 }),
        ("to_uint32", |x| f64::from(to_uint32(x))),
        ("to_int32", |x| f64::from(to_int32(x))),
    ];
    for (name, f) in unary {
        holds(name, cases, &mut generator, &f);
    }
    let exact: [Unary; 4] = [
        ("f64_to_u64_exact", |x| {
            f64_to_u64_exact(x).map_or(f64::NAN, u64_to_f64)
        }),
        ("f64_to_i64_exact", |x| {
            f64_to_i64_exact(x).map_or(f64::NAN, |v| f64::from(i32::try_from(v).unwrap_or(0)))
        }),
        ("f64_to_i32_exact", |x| {
            f64_to_i32_exact(x).map_or(f64::NAN, f64::from)
        }),
        ("f64_to_i32_saturating", |x| {
            f64::from(f64_to_i32_saturating(x))
        }),
    ];
    for (name, f) in exact {
        holds(name, cases, &mut generator, &f);
    }
    let binary: [Binary; 3] = [("pow", pow), ("max", max), ("min", min)];
    for (name, f) in binary {
        for ordinary in ORDINARY {
            let per = cases / ORDINARY.len() + 1;
            holds(
                &format!("{name}(NaN, {ordinary})"),
                per,
                &mut generator,
                &|nan| f(nan, ordinary),
            );
            holds(
                &format!("{name}({ordinary}, NaN)"),
                per,
                &mut generator,
                &|nan| f(ordinary, nan),
            );
        }
        holds(
            &format!("{name}(NaN, NaN)"),
            cases,
            &mut generator,
            &|nan| {
                let other = f64::from_bits(nan.to_bits().rotate_left(17) | 0x7ff0_0000_0000_0001);
                f(nan, other)
            },
        );
    }
}

#[test]
fn the_generator_makes_nans_of_both_signs_and_both_kinds() {
    let mut generator = Bits(settings().1);
    let (mut negative, mut quiet, mut signalling) = (false, false, false);
    for _ in 0..1000 {
        let bits = generator.nan().to_bits();
        negative |= bits >> 63 == 1;
        if bits & 0x0008_0000_0000_0000 == 0 {
            signalling = true;
        } else {
            quiet = true;
        }
    }
    assert!(negative && quiet && signalling);
}
