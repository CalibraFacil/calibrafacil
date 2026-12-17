//! The differential test of [`BigInt`]: every method against `num-bigint`, an
//! independent implementation (its own gcd, division and radix conversion),
//! on operands from a fixed-seed generator, from 1 to 32768 bits, both signs.
//! A disagreement prints the operation and its operands.

#![allow(
    clippy::arithmetic_side_effects,
    clippy::as_conversions,
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    reason = "test code: a PRNG and byte buffers, with operands far from any overflow"
)]

use super::*;
use num_bigint::BigInt as Oracle;
use num_integer::Integer;

/// splitmix64: a fixed sequence on every machine.
struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    fn below(&mut self, n: u64) -> u64 {
        self.next() % n
    }

    fn chance(&mut self, percent: u64) -> bool {
        self.below(100) < percent
    }

    /// A size in bits, most of them small, a few up to 32768.
    fn bits(&mut self) -> usize {
        let bucket = self.below(1000);
        let (low, high) = match bucket {
            0..=399 => (1, 64),
            400..=749 => (65, 300),
            750..=929 => (301, 2048),
            930..=984 => (2049, 8192),
            _ => (8193, 32768),
        };
        usize::try_from(low + self.below(high - low + 1)).unwrap()
    }

    /// Little-endian bytes of a number of exactly `bits` bits, or of a
    /// special shape (all ones, a power of two, zero) now and then.
    fn magnitude(&mut self, bits: usize) -> Vec<u8> {
        let length = bits.div_ceil(8);
        let shape = self.below(20);
        let mut bytes: Vec<u8> = match shape {
            0 => vec![0xff; length],
            // A power of two once the top bit is set below; zero for shape 2.
            1 | 2 => vec![0; length],
            _ => (0..length).map(|_| self.next() as u8).collect(),
        };
        let top = (bits - 1) % 8;
        let last = bytes.last_mut().unwrap();
        if shape != 2 {
            *last &= ((1u16 << (top + 1)) - 1) as u8;
            *last |= 1 << top;
        }
        bytes
    }

    fn pair(&mut self) -> (BigInt, Oracle) {
        let bits = self.bits();
        let bytes = self.magnitude(bits);
        let negative = self.chance(45);
        let ours = IBig::from_parts(
            if negative {
                Sign::Negative
            } else {
                Sign::Positive
            },
            UBig::from_le_bytes(&bytes),
        );
        let oracle = Oracle::from_bytes_le(
            if negative {
                num_bigint::Sign::Minus
            } else {
                num_bigint::Sign::Plus
            },
            &bytes,
        );
        (BigInt(ours), oracle)
    }
}

fn same(ours: &BigInt, oracle: &Oracle) -> bool {
    ours.to_decimal_string() == oracle.to_string()
}

fn check(name: &str, operands: &[&Oracle], ours: &BigInt, oracle: &Oracle) {
    assert!(
        same(ours, oracle),
        "{name}({}): ours {} oracle {}",
        operands
            .iter()
            .map(|operand| operand.to_string())
            .collect::<Vec<_>>()
            .join(", "),
        ours.to_decimal_string(),
        oracle
    );
}

/// JavaScript's `>>` on a BigInt: floor division by a power of two.
fn floor_shift(value: &Oracle, bits: usize) -> Oracle {
    value.div_floor(&(Oracle::from(1u8) << bits))
}

#[test]
fn every_method_agrees_with_num_bigint() {
    let mut rng = Rng(0x00C0_FFEE_2026_1217);
    let mut counts = [0usize; 16];
    for _ in 0..48_000 {
        let (a, x) = rng.pair();
        let (b, y) = rng.pair();
        let operation = rng.below(16);
        counts[usize::try_from(operation).unwrap()] += 1;
        match operation {
            0 => check("add", &[&x, &y], &a.add(&b), &(&x + &y)),
            1 => check("sub", &[&x, &y], &a.sub(&b), &(&x - &y)),
            2 => check("mul", &[&x, &y], &a.mul(&b), &(&x * &y)),
            3 => {
                // Truncated division, the remainder with the dividend's sign,
                // as JavaScript's `/` and `%`; the dividend often longer.
                let (wide, w) = if rng.chance(50) {
                    (a.mul(&b), &x * &y)
                } else {
                    (a, x)
                };
                let (wide, w) = if rng.chance(30) {
                    (wide.add(&BigInt::one()), w + 1)
                } else {
                    (wide, w)
                };
                if b.is_zero() {
                    assert!(wide.div_rem(&b).is_none());
                } else {
                    let (quotient, remainder) = wide.div_rem(&b).unwrap();
                    check("div", &[&w, &y], &quotient, &(&w / &y));
                    check("rem", &[&w, &y], &remainder, &(&w % &y));
                }
            }
            4 => {
                // A common factor now and then, so the gcd is not always 1.
                let (c, z) = rng.pair();
                let (a, x, b, y) = if rng.chance(50) {
                    (a.mul(&c), &x * &z, b.mul(&c), &y * &z)
                } else {
                    (a, x, b, y)
                };
                check("gcd", &[&x, &y], &a.gcd(&b), &x.gcd(&y));
            }
            5 => {
                let base_bits = a.bit_length().max(1);
                let exponent = usize::try_from(rng.below(40))
                    .unwrap()
                    .min(40_000 / base_bits);
                check(
                    "pow",
                    &[&x],
                    &a.pow(exponent),
                    &x.pow(u32::try_from(exponent).unwrap()),
                );
            }
            6 => {
                let bits = usize::try_from(rng.below(5000)).unwrap();
                check("shl", &[&x], &a.shl(bits), &(&x << bits));
            }
            7 => {
                let bits = usize::try_from(rng.below(x.bits() + 70)).unwrap();
                check("shr", &[&x], &a.shr(bits), &floor_shift(&x, bits));
            }
            8 => {
                assert_eq!(
                    u64::try_from(a.bit_length()).unwrap(),
                    x.bits(),
                    "bitLength({x})"
                );
                assert_eq!(
                    a.trailing_zeros().map(|n| u64::try_from(n).unwrap()),
                    x.trailing_zeros(),
                    "trailing zeros of {x}"
                );
                assert_eq!(a.is_odd(), x.is_odd(), "odd {x}");
            }
            9 => {
                let text = x.to_string();
                assert_eq!(a.to_decimal_string(), text);
                let parsed = BigInt::parse_decimal(&text).unwrap();
                assert_eq!(parsed, a, "parse {text}");
                // Leading zeros, and "-0".
                let padded = match text.strip_prefix('-') {
                    Some(digits) => format!("-000{digits}"),
                    None => format!("00{text}"),
                };
                assert_eq!(BigInt::parse_decimal(&padded).unwrap(), a, "parse {padded}");
            }
            10 => {
                let square = a.abs();
                let root = square.sqrt_floor().unwrap();
                check("sqrt", &[&x], &root, &x.magnitude().sqrt().into());
                if a.is_negative() {
                    assert!(a.sqrt_floor().is_none());
                }
            }
            11 => assert_eq!(a.compare(&b), x.cmp(&y), "compare {x} {y}"),
            12 => {
                check("abs", &[&x], &a.abs(), &Oracle::from(x.magnitude().clone()));
                check("neg", &[&x], &a.negated(), &(-&x));
            }
            13 => {
                assert_eq!(a.is_zero(), x == Oracle::from(0u8));
                assert_eq!(a.is_negative(), x < Oracle::from(0u8));
                assert_eq!(a.is_positive(), x > Oracle::from(0u8));
                assert_eq!(a.is_one(), x == Oracle::from(1u8));
            }
            14 => {
                let small = a.shr(a.bit_length().saturating_sub(70));
                let s = floor_shift(&x, x.bits().saturating_sub(70) as usize);
                assert_eq!(small.to_u64(), u64::try_from(&s).ok(), "to_u64 {s}");
            }
            _ => {
                let n = rng.next() as i64;
                assert_eq!(BigInt::from_i64(n).to_decimal_string(), n.to_string());
                let u = rng.next();
                assert_eq!(BigInt::from_u64(u).to_decimal_string(), u.to_string());
                assert_eq!(BigInt::from_u64(u).to_u64(), Some(u));
            }
        }
    }
    assert!(counts.iter().all(|count| *count > 2500), "{counts:?}");
}

#[test]
fn texts_that_are_not_integers_are_refused() {
    for text in [
        "", "-", "+1", "1_000", " 1", "1 ", "0x10", "1e3", "１", "--1", "1-",
    ] {
        assert!(BigInt::parse_decimal(text).is_none(), "{text:?}");
    }
    assert_eq!(BigInt::parse_decimal("-0").unwrap(), BigInt::zero());
    assert!(!BigInt::parse_decimal("-0").unwrap().is_negative());
    assert_eq!(
        BigInt::parse_decimal("-0").unwrap().to_decimal_string(),
        "0"
    );
    assert!(BigInt::zero().div_rem(&BigInt::zero()).is_none());
    assert_eq!(BigInt::zero().gcd(&BigInt::zero()), BigInt::zero());
    assert_eq!(
        BigInt::from_i64(-12).gcd(&BigInt::zero()),
        BigInt::from_i64(12)
    );
    assert_eq!(BigInt::from_i64(-7).shr(1), BigInt::from_i64(-4));
    assert_eq!(BigInt::zero().bit_length(), 0);
    assert_eq!(BigInt::zero().trailing_zeros(), None);
}
