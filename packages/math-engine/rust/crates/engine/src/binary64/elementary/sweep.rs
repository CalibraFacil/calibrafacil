//! Seeded argument generators for the tests of the trigonometric and power
//! functions: the differential run against `libm` and the dump the mpmath
//! check reads. Every family is chosen by the index of the argument, so each
//! gets an equal share of any count.

use super::{exp, log};
use crate::binary64;

/// The first 33 bits of pi/2 and the rest of it (as `rem_pio2` splits it), so
/// that `k * PIO2_1 + k * PIO2_1T` is the double nearest k*pi/2 for k < 2^20
/// (to within one unit in the last place).
const PIO2_1: f64 = 1.57079632673412561417e+00;
const PIO2_1T: f64 = 6.07710050650619224932e-11;

/// splitmix64.
pub(super) struct Rng(u64);

impl Rng {
    pub(super) fn new(seed: u64) -> Self {
        Self(seed)
    }

    pub(super) fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e3779b97f4a7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
        z ^ (z >> 31)
    }

    /// An integer in `0..n`.
    pub(super) fn below(&mut self, n: u64) -> u64 {
        self.next().checked_rem(n).unwrap_or(0)
    }

    /// An index into a table of `len` entries.
    pub(super) fn pick(&mut self, len: usize) -> usize {
        usize::try_from(self.below(u64::try_from(len).unwrap_or(1))).unwrap_or(0)
    }

    /// A signed offset in `-half..=half`.
    pub(super) fn offset(&mut self, half: u64) -> i64 {
        let width = half.wrapping_mul(2).wrapping_add(1);
        i64::try_from(self.below(width))
            .unwrap_or(0)
            .wrapping_sub(i64::try_from(half).unwrap_or(0))
    }

    /// A double in [0, 1).
    pub(super) fn unit(&mut self) -> f64 {
        binary64::u64_to_f64(self.next() >> 11) * (1.0 / 9007199254740992.0)
    }

    /// A double uniform in [low, high).
    pub(super) fn range(&mut self, low: f64, high: f64) -> f64 {
        low + (high - low) * self.unit()
    }

    /// `x` or `-x`, by a coin.
    pub(super) fn sign(&mut self, x: f64) -> f64 {
        if self.next() & 1 == 0 { x } else { -x }
    }

    /// An integer-valued double of up to `bits` random bits (at most 64).
    pub(super) fn whole(&mut self, bits: u32) -> f64 {
        let shift = 64u32.saturating_sub(bits.min(64));
        binary64::u64_to_f64(self.next().checked_shr(shift).unwrap_or(0))
    }
}

/// `x` moved by `steps` representable doubles away from zero (towards zero for
/// a negative count).
pub(super) fn nudge(x: f64, steps: i64) -> f64 {
    let bits = x.to_bits();
    let moved = if steps >= 0 {
        bits.wrapping_add(steps.unsigned_abs())
    } else {
        bits.wrapping_sub(steps.unsigned_abs())
    };
    f64::from_bits(moved)
}

/// The high words at which the sources of `sin`, `cos`, `tan`, `asin`, `acos`,
/// `atan`, `pow` and the reductions change branch.
const THRESHOLDS: &[u32] = &[
    0x00100000, 0x3c600000, 0x3e400000, 0x3e46a09e, 0x3e500000, 0x3fd2bec4, 0x3fdc0000, 0x3fe00000,
    0x3fe59428, 0x3fe60000, 0x3fe921fb, 0x3fef3333, 0x3ff00000, 0x3ff30000, 0x3ff921fb, 0x40000000,
    0x40038000, 0x4002d97c, 0x400921fb, 0x400f6a7a, 0x4012d97c, 0x4015fdbc, 0x401921fb, 0x401c463b,
    0x413921fb, 0x44100000, 0x7ff00000, 0x41e00000, 0x43400000, 0x43f00000, 0x3fefffff, 0x40900000,
    0x4090cc00, 0x0003988e, 0x000bb67a,
];

/// The large doubles with a reputation.
const HUGE_ARGUMENTS: &[f64] = &[
    1e22,
    1e23,
    1e300,
    1.7976931348623157e308,
    9007199254740992.0,
    9007199254740993.0,
    1.0e100,
    4.0e15,
    8.0e18,
    3.0e19,
    2.0e20,
    1.0e21,
    5.0e307,
];

const UNARY_FAMILIES: u64 = 13;

/// A double with a high word of the thresholds list (give or take two) and a
/// low word that is 0, 1, all ones or random.
fn at_threshold(rng: &mut Rng) -> f64 {
    let high = THRESHOLDS[rng.pick(THRESHOLDS.len())];
    let high = u64::from(high).wrapping_add_signed(rng.offset(2));
    let low = match rng.below(4) {
        0 => 0,
        1 => 1,
        2 => 0xffff_ffff,
        _ => rng.next() & 0xffff_ffff,
    };
    f64::from_bits((high << 32) | low)
}

/// The `index`-th argument of a unary sweep.
pub(super) fn unary_argument(rng: &mut Rng, index: usize) -> f64 {
    let family = u64::try_from(index)
        .unwrap_or(0)
        .checked_rem(UNARY_FAMILIES)
        .unwrap_or(0);
    match family {
        0 => f64::from_bits(rng.next()),
        1 => rng.range(-1.0, 1.0),
        2 => rng.range(-10.0, 10.0),
        3 => rng.range(-1.0e3, 1.0e3),
        4 => rng.range(-1.0e6, 1.0e6),
        5 | 6 => {
            let k = binary64::u64_to_f64(rng.below(1_300_000));
            let multiple = k * PIO2_1 + k * PIO2_1T;
            let scaled = if family == 5 {
                multiple
            } else {
                multiple * 0.5
            };
            let steps = rng.offset(40);
            rng.sign(nudge(scaled, steps))
        }
        7 => {
            let x = at_threshold(rng);
            rng.sign(x)
        }
        8 => {
            let exponent = rng.below(1002).wrapping_add(21);
            let fraction = rng.next() & 0x000f_ffff_ffff_ffff;
            rng.sign(f64::from_bits(
                (1023u64.wrapping_add(exponent) << 52) | fraction,
            ))
        }
        9 => match rng.below(3) {
            0 => {
                let x = HUGE_ARGUMENTS[rng.pick(HUGE_ARGUMENTS.len())];
                rng.sign(x)
            }
            1 => {
                let exponent = rng.below(1005).wrapping_add(18);
                let steps = rng.offset(4);
                rng.sign(nudge(
                    f64::from_bits(1023u64.wrapping_add(exponent) << 52),
                    steps,
                ))
            }
            _ => {
                let bits = u32::try_from(rng.below(40)).unwrap_or(0).saturating_add(24);
                let x = rng.whole(bits);
                rng.sign(x)
            }
        },
        10 => {
            let anchor = match rng.below(5) {
                0 => 1.0,
                1 => 0.5,
                2 => 0.975,
                3 => 0.4375,
                _ => 0.7071067811865476,
            };
            let steps = rng.offset(1 << 19);
            rng.sign(nudge(anchor, steps))
        }
        11 => {
            let exponent = rng.below(1023);
            let fraction = rng.next() & 0x000f_ffff_ffff_ffff;
            rng.sign(f64::from_bits((exponent << 52) | fraction))
        }
        _ => {
            let exponent = rng.below(0x14).wrapping_add(0x3ff);
            let fraction = (0x921fb_u64 << 32) | (rng.next() & 0xffff_ffff);
            rng.sign(f64::from_bits((exponent << 52) | fraction))
        }
    }
}

const SPECIAL_BASES: &[f64] = &[
    0.0,
    -0.0,
    1.0,
    -1.0,
    2.0,
    -2.0,
    0.5,
    -0.5,
    f64::INFINITY,
    f64::NEG_INFINITY,
    f64::NAN,
    3.0,
    -3.0,
    1e300,
    -1e300,
    5e-324,
    -5e-324,
    1e-300,
    2.2250738585072014e-308,
    -2.2250738585072014e-308,
    1.0000000000000002,
    0.9999999999999999,
    -1.0000000000000002,
    -0.9999999999999999,
    1.5,
    0.1,
    10.0,
    -10.0,
    4.0,
    0.25,
    9.0,
    f64::MAX,
    -f64::MAX,
    1e-308,
    1.0000000000000002e-300,
    -2.5,
];

const SPECIAL_EXPONENTS: &[f64] = &[
    0.0,
    -0.0,
    1.0,
    -1.0,
    2.0,
    -2.0,
    0.5,
    -0.5,
    f64::INFINITY,
    f64::NEG_INFINITY,
    f64::NAN,
    3.0,
    -3.0,
    4.0,
    -4.0,
    1.5,
    -1.5,
    2147483648.0,
    2147483650.0,
    -2147483648.0,
    2147483649.0,
    -2147483649.0,
    4294967296.0,
    4503599627370496.0,
    4503599627370497.0,
    9007199254740992.0,
    9007199254740994.0,
    9223372036854775808.0,
    18446744073709551616.0,
    36893488147419103232.0,
    -18446744073709551616.0,
    1e300,
    -1e300,
    5e-324,
    1e-300,
    1023.0,
    1024.0,
    1025.0,
    1074.0,
    1075.0,
    1076.0,
    -1022.0,
    -1023.0,
    -1074.0,
    -1075.0,
    -1076.0,
    0.3333333333333333,
    2.5,
    1048575.0,
    1048576.0,
    1048577.0,
    1048576.5,
    2097151.0,
    2097152.0,
    2097153.0,
    0.1,
    -0.1,
    1.0000000000000002,
    0.9999999999999999,
];

/// Every special base with every special exponent.
pub(super) fn special_grid() -> Vec<(f64, f64)> {
    let mut pairs = Vec::new();
    for &x in SPECIAL_BASES {
        for &y in SPECIAL_EXPONENTS {
            pairs.push((x, y));
        }
    }
    pairs
}

const POW_FAMILIES: u64 = 11;

/// The `index`-th pair of a `pow` sweep (after the special grid).
pub(super) fn pow_pair(rng: &mut Rng, index: usize) -> (f64, f64) {
    let family = u64::try_from(index)
        .unwrap_or(0)
        .checked_rem(POW_FAMILIES)
        .unwrap_or(0);
    match family {
        0 => (f64::from_bits(rng.next()), f64::from_bits(rng.next())),
        1 => {
            let x = exp(rng.range(-46.0, 46.0));
            (x, binary64::round_half_up(rng.range(-1100.0, 1100.0)))
        }
        2 => {
            let x = rng.range(-100.0, 100.0);
            (x, binary64::round_half_up(rng.range(-50.0, 50.0)))
        }
        3 => {
            let k = binary64::round_half_up(rng.range(-2000.0, 2000.0));
            let x = rng.range(0.0, 1000.0);
            (rng.sign(x), k + 0.5)
        }
        4 => (rng.range(0.0, 100.0), rng.range(-50.0, 50.0)),
        5 | 6 => {
            let x = exp(rng.range(-30.0, 30.0));
            let target = match rng.below(4) {
                0 => rng.range(1015.0, 1030.0),
                1 => rng.range(-1080.0, -1060.0),
                2 => rng.range(-1030.0, -1015.0),
                _ => rng.range(-1075.0, 1030.0),
            };
            let log2 = log(x) / std::f64::consts::LN_2;
            if log2.abs() < 1e-3 {
                (x, 2.0)
            } else if family == 6 {
                (-x, binary64::round_half_up(target / log2))
            } else {
                (x, target / log2)
            }
        }
        7 => {
            let x = nudge(1.0, rng.offset(1 << 19));
            let bits = u32::try_from(rng.below(55)).unwrap_or(0).saturating_add(10);
            let extra = i32::try_from(rng.below(20)).unwrap_or(0);
            let y = rng.whole(bits) * binary64::pow2(extra);
            (rng.sign(x), rng.sign(y))
        }
        8 => {
            let exponent = rng.below(1075);
            let fraction = rng.next() & 0x000f_ffff_ffff_ffff;
            let x = f64::from_bits((exponent << 52) | fraction);
            let y = match rng.below(3) {
                0 => binary64::round_half_up(rng.range(-30.0, 30.0)),
                1 => binary64::round_half_up(rng.range(-30.0, 30.0)) + 0.5,
                _ => rng.range(-3.0, 3.0),
            };
            (rng.sign(x), y)
        }
        9 => {
            let x = at_threshold(rng);
            let y = at_threshold(rng);
            (rng.sign(x), rng.sign(y))
        }
        _ => {
            let bits = u32::try_from(rng.below(60)).unwrap_or(0).saturating_add(1);
            let y = rng.whole(bits);
            let x = rng.range(0.5, 4.0);
            (rng.sign(x), rng.sign(y))
        }
    }
}
