//! The differential test of [`BigInt`]: every method against two independent
//! implementations, `dashu-int` and `num-bigint`, on operands from a
//! fixed-seed generator, from 0 to 40 000 bits, both signs, weighted towards
//! the shapes that break big-integer code. All three must agree on every
//! case; a disagreement names the operation and prints its operands.
//!
//! `cargo test -p calibra-math-engine --lib differential` runs a fast subset.
//! The full run, more than two million operations:
//!
//! ```text
//! cargo test --release -p calibra-math-engine --lib differential -- --ignored --nocapture
//! ```

#![allow(
    clippy::arithmetic_side_effects,
    clippy::as_conversions,
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    clippy::cast_sign_loss,
    reason = "test code: a PRNG, byte buffers and sizes far from any overflow"
)]

use std::cmp::Ordering;

use dashu_int::ops::{BitTest, DivRem, Gcd, SquareRoot, UnsignedAbs};
use dashu_int::{IBig, Sign, UBig};
use num_bigint::BigInt as NumInt;
use num_integer::Integer;

use super::integer::BigInt;
use super::limb::{LIMB_BITS_USIZE, Limb, le_bytes_of_limbs, limbs_from_le_bytes};
use super::natural::{is_normalised, knuth_add_backs};

const LIMB_BYTES: usize = LIMB_BITS_USIZE / 8;

// --- The generator -------------------------------------------------------------

/// splitmix64: a fixed sequence on every machine.
pub(super) struct Rng(u64);

impl Rng {
    pub(super) fn new(seed: u64) -> Rng {
        Rng(seed)
    }

    pub(super) fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    pub(super) fn below(&mut self, n: u64) -> u64 {
        if n == 0 { 0 } else { self.next() % n }
    }

    pub(super) fn range(&mut self, low: usize, high: usize) -> usize {
        low + self.below((high - low + 1) as u64) as usize
    }

    pub(super) fn chance(&mut self, percent: u64) -> bool {
        self.below(100) < percent
    }

    /// A size in bits, most of them small, up to `max`.
    pub(super) fn bits(&mut self, max: usize) -> usize {
        let (low, high) = match self.below(1000) {
            0..=39 => (0, 2),
            40..=339 => (3, 64),
            340..=589 => (65, 300),
            590..=789 => (301, 2048),
            790..=919 => (2049, 8192),
            920..=974 => (8193, 20_000),
            _ => (20_001, 40_000),
        };
        self.range(low.min(max), high.min(max))
    }

    /// Little-endian bytes of a magnitude of at most `bits` bits, in one of
    /// the shapes that break big-integer code.
    pub(super) fn magnitude(&mut self, bits: usize) -> Vec<u8> {
        if bits == 0 {
            return Vec::new();
        }
        let length = bits.div_ceil(8);
        let mut bytes = vec![0u8; length];
        let set = |bytes: &mut Vec<u8>, bit: usize| bytes[bit / 8] |= 1 << (bit % 8);
        match self.below(20) {
            // Zero and one.
            0 => return Vec::new(),
            1 => return vec![1],
            // A power of two and its neighbours.
            2 => set(&mut bytes, bits - 1),
            3 => bytes.fill(0xff),
            4 => {
                set(&mut bytes, bits - 1);
                bytes[0] |= 1;
            }
            // Limbs of special values.
            5 | 6 => {
                for chunk in bytes.chunks_mut(LIMB_BYTES) {
                    let value: u64 = match self.below(6) {
                        0 => 0,
                        1 => u64::MAX,
                        2 => 1,
                        3 => 1 << 63,
                        4 => u64::MAX - 1,
                        _ => self.next(),
                    };
                    for (slot, byte) in chunk.iter_mut().zip(value.to_le_bytes()) {
                        *slot = byte;
                    }
                }
            }
            // Sparse.
            7 => {
                for _ in 0..self.range(1, 4) {
                    let bit = self.below(bits as u64) as usize;
                    set(&mut bytes, bit);
                }
                set(&mut bytes, bits - 1);
            }
            // The top limb 1, or all ones, over random limbs.
            8 | 9 => {
                for byte in &mut bytes {
                    *byte = self.next() as u8;
                }
                let limb_bytes = LIMB_BYTES;
                let top_start = (length - 1) / limb_bytes * limb_bytes;
                for byte in &mut bytes[top_start..] {
                    *byte = 0;
                }
                if self.chance(50) {
                    bytes[top_start] = 1;
                } else {
                    for byte in &mut bytes[top_start..] {
                        *byte = 0xff;
                    }
                }
                return bytes;
            }
            _ => {
                for byte in &mut bytes {
                    *byte = self.next() as u8;
                }
                set(&mut bytes, bits - 1);
            }
        }
        // Keep it within `bits` bits.
        let top = bits % 8;
        if top != 0
            && let Some(last) = bytes.last_mut()
        {
            *last &= (1u16 << top).wrapping_sub(1) as u8;
        }
        bytes
    }

    pub(super) fn value(&mut self, max_bits: usize) -> Triple {
        let bits = self.bits(max_bits);
        let bytes = self.magnitude(bits);
        Triple::from_bytes(self.chance(45), &bytes)
    }
}

// --- One value in all three implementations ---------------------------------------

/// A value in ours, in dashu and in num-bigint.
#[derive(Clone, Debug)]
pub(super) struct Triple {
    pub(super) ours: BigInt,
    pub(super) dashu: IBig,
    pub(super) num: NumInt,
}

impl Triple {
    pub(super) fn from_bytes(negative: bool, bytes: &[u8]) -> Triple {
        let ours = BigInt::from_limbs(negative, limbs_from_le_bytes(bytes));
        let sign = if negative {
            Sign::Negative
        } else {
            Sign::Positive
        };
        let dashu = IBig::from_parts(sign, UBig::from_le_bytes(bytes));
        let num = NumInt::from_bytes_le(
            if negative {
                num_bigint::Sign::Minus
            } else {
                num_bigint::Sign::Plus
            },
            bytes,
        );
        Triple { ours, dashu, num }
    }

    fn negative(&self) -> bool {
        self.ours.is_negative()
    }

    fn with(&self, ours: BigInt, dashu: IBig, num: NumInt) -> Triple {
        let _ = self;
        Triple { ours, dashu, num }
    }
}

/// `(negative, magnitude bytes)` of each implementation.
fn of_ours(value: &BigInt) -> (bool, Vec<u8>) {
    assert!(
        is_normalised(value.magnitude_limbs()),
        "not normalised: {value:?}"
    );
    assert!(!(value.is_negative() && value.is_zero()), "negative zero");
    assert!(value.has_canonical_form(), "not in its one form: {value:?}");
    (
        value.is_negative(),
        le_bytes_of_limbs(value.magnitude_limbs()),
    )
}

fn of_dashu(value: &IBig) -> (bool, Vec<u8>) {
    let mut bytes = value.unsigned_abs().to_le_bytes().into_vec();
    while bytes.last() == Some(&0) {
        bytes.pop();
    }
    (value.sign() == Sign::Negative && !bytes.is_empty(), bytes)
}

fn of_num(value: &NumInt) -> (bool, Vec<u8>) {
    let (sign, mut bytes) = value.to_bytes_le();
    while bytes.last() == Some(&0) {
        bytes.pop();
    }
    (sign == num_bigint::Sign::Minus, bytes)
}

/// Panics, naming the case, unless all three results are the same value.
fn agree(name: &str, operands: &[&Triple], ours: &BigInt, dashu: &IBig, num: &NumInt) {
    let (o, d, n) = (of_ours(ours), of_dashu(dashu), of_num(num));
    if o != d || d != n {
        let shown: Vec<String> = operands.iter().map(|t| t.num.to_string()).collect();
        panic!(
            "{name}({}):\n ours  {}\n dashu {dashu}\n num   {num}",
            shown.join(", "),
            ours.to_decimal_string()
        );
    }
}

fn agree_eq<T: PartialEq + std::fmt::Debug>(
    name: &str,
    operands: &[&Triple],
    ours: T,
    dashu: T,
    num: T,
) {
    if ours != dashu || dashu != num {
        let shown: Vec<String> = operands.iter().map(|t| t.num.to_string()).collect();
        panic!(
            "{name}({}): ours {ours:?} dashu {dashu:?} num {num:?}",
            shown.join(", ")
        );
    }
}

/// JavaScript's `>>` on a BigInt: floor division by a power of two.
fn num_floor_shift(value: &NumInt, bits: usize) -> NumInt {
    value.div_floor(&(NumInt::from(1u8) << bits))
}

fn dashu_floor_shift(value: &IBig, bits: usize) -> IBig {
    // dashu's `>>` on IBig rounds toward negative infinity.
    value >> bits
}

// --- The operations ----------------------------------------------------------------

/// The number of operation kinds [`run_one`] draws from.
pub(super) const OPERATIONS: u64 = 20;

/// Runs one operation of kind `operation` on fresh operands of at most
/// `max_bits` bits, checking that all three implementations agree.
pub(super) fn run_one(rng: &mut Rng, operation: u64, max_bits: usize) {
    let a = rng.value(max_bits);
    let b = rng.value(max_bits);
    match operation {
        0 => agree(
            "add",
            &[&a, &b],
            &a.ours.add(&b.ours),
            &(&a.dashu + &b.dashu),
            &(&a.num + &b.num),
        ),
        1 => agree(
            "sub",
            &[&a, &b],
            &a.ours.sub(&b.ours),
            &(&a.dashu - &b.dashu),
            &(&a.num - &b.num),
        ),
        2 => agree(
            "mul",
            &[&a, &b],
            &a.ours.mul(&b.ours),
            &(&a.dashu * &b.dashu),
            &(&a.num * &b.num),
        ),
        3 | 4 => {
            // The dividend often a product of the divisor, give or take.
            let dividend = if rng.chance(50) {
                let c = rng.value(max_bits);
                let product = a.with(a.ours.mul(&c.ours), &a.dashu * &c.dashu, &a.num * &c.num);
                let r = rng.value(64.min(max_bits));
                if rng.chance(50) {
                    product.with(
                        product.ours.add(&r.ours),
                        &product.dashu + &r.dashu,
                        &product.num + &r.num,
                    )
                } else {
                    product
                }
            } else {
                a.clone()
            };
            check_div_rem(&dividend, &b);
            let word = match rng.below(5) {
                0 => 1,
                1 => u64::MAX,
                2 => 1 << rng.below(64),
                _ => rng.next() >> rng.below(64),
            };
            check_div_rem_u64(&dividend, word);
            check_from_u64_digits_be(&dividend);
        }
        5 => {
            check_div_rem(&a, &b);
            check_div_rem(&b, &a);
        }
        6 | 7 => check_gcd(rng, &a, &b, max_bits),
        8 => {
            let base_bits = a.ours.bit_length().max(1);
            let exponent = (rng.below(60) as usize).min(max_bits.max(64) / base_bits);
            agree(
                "pow",
                &[&a],
                &a.ours.pow(exponent),
                &a.dashu.pow(exponent),
                &a.num.pow(exponent as u32),
            );
        }
        9 => {
            let bits = rng
                .range(0, 3 * LIMB_BITS_USIZE + 1)
                .max(rng.below(5000) as usize * usize::from(rng.chance(30)));
            agree(
                "shl",
                &[&a],
                &a.ours.shl(bits),
                &(&a.dashu << bits),
                &(&a.num << bits),
            );
        }
        10 => {
            let bits = rng.range(0, a.ours.bit_length() + 2 * LIMB_BITS_USIZE);
            agree(
                "shr",
                &[&a],
                &a.ours.shr(bits),
                &dashu_floor_shift(&a.dashu, bits),
                &num_floor_shift(&a.num, bits),
            );
        }
        11 => {
            agree_eq(
                "bit_length",
                &[&a],
                a.ours.bit_length() as u64,
                (&a.dashu).unsigned_abs().bit_len() as u64,
                a.num.bits(),
            );
            agree_eq(
                "trailing_zeros",
                &[&a],
                a.ours.trailing_zeros().map(|z| z as u64),
                a.dashu.trailing_zeros().map(|z| z as u64),
                a.num.trailing_zeros(),
            );
            agree_eq(
                "is_odd",
                &[&a],
                a.ours.is_odd(),
                (&a.dashu).unsigned_abs().bit(0),
                a.num.is_odd(),
            );
        }
        12 => {
            let root = a.ours.abs().sqrt_floor().expect("non-negative");
            agree(
                "sqrt",
                &[&a],
                &root,
                &IBig::from((&a.dashu).unsigned_abs().sqrt()),
                &NumInt::from(a.num.magnitude().sqrt()),
            );
            assert_eq!(a.ours.sqrt_floor().is_none(), a.negative());
        }
        13 => {
            agree_eq(
                "compare",
                &[&a, &b],
                a.ours.compare(&b.ours),
                a.dashu.cmp(&b.dashu),
                a.num.cmp(&b.num),
            );
            agree_eq(
                "compare self",
                &[&a],
                a.ours.compare(&a.ours.clone()),
                Ordering::Equal,
                Ordering::Equal,
            );
            agree_eq(
                "eq",
                &[&a, &b],
                a.ours == b.ours,
                a.dashu == b.dashu,
                a.num == b.num,
            );
        }
        14 => {
            agree(
                "abs",
                &[&a],
                &a.ours.abs(),
                &IBig::from((&a.dashu).unsigned_abs()),
                &NumInt::from(a.num.magnitude().clone()),
            );
            agree("neg", &[&a], &a.ours.negated(), &(-&a.dashu), &(-&a.num));
        }
        15 => {
            let zero = NumInt::from(0u8);
            let one = NumInt::from(1u8);
            agree_eq(
                "is_zero",
                &[&a],
                a.ours.is_zero(),
                a.dashu == IBig::ZERO,
                a.num == zero,
            );
            agree_eq(
                "is_one",
                &[&a],
                a.ours.is_one(),
                a.dashu == IBig::ONE,
                a.num == one,
            );
            agree_eq(
                "is_negative",
                &[&a],
                a.ours.is_negative(),
                a.dashu < IBig::ZERO,
                a.num < zero,
            );
            agree_eq(
                "is_positive",
                &[&a],
                a.ours.is_positive(),
                a.dashu > IBig::ZERO,
                a.num > zero,
            );
        }
        16 => {
            let bits = a.ours.bit_length().saturating_sub(rng.range(60, 70));
            let small = a.ours.shr(bits);
            let small_dashu = dashu_floor_shift(&a.dashu, bits);
            let small_num = num_floor_shift(&a.num, bits);
            agree_eq(
                "to_u64",
                &[&a],
                small.to_u64(),
                u64::try_from(&small_dashu).ok(),
                u64::try_from(&small_num).ok(),
            );
        }
        17 => {
            let n = rng.next() as i64;
            let n = match rng.below(6) {
                0 => i64::MIN,
                1 => i64::MAX,
                2 => -1,
                3 => 0,
                _ => n,
            };
            agree(
                "from_i64",
                &[],
                &BigInt::from_i64(n),
                &IBig::from(n),
                &NumInt::from(n),
            );
            let u = if rng.chance(20) {
                u64::MAX
            } else {
                rng.next() >> rng.below(64)
            };
            agree(
                "from_u64",
                &[],
                &BigInt::from_u64(u),
                &IBig::from(u),
                &NumInt::from(u),
            );
            assert_eq!(BigInt::from_u64(u).to_u64(), Some(u));
        }
        18 => check_print_parse(rng, &a),
        _ => check_parse_text(rng, max_bits),
    }
}

fn check_div_rem(a: &Triple, b: &Triple) {
    match a.ours.div_rem(&b.ours) {
        None => assert!(b.ours.is_zero(), "div_rem refused a non-zero divisor"),
        Some((q, r)) => {
            let (dq, dr) = (&a.dashu).div_rem(&b.dashu);
            let (nq, nr) = (&a.num / &b.num, &a.num % &b.num);
            agree("div", &[a, b], &q, &dq, &nq);
            agree("rem", &[a, b], &r, &dr, &nr);
        }
    }
}

/// `div_rem_u64` against both oracles' division by the word: the quotient
/// truncated toward zero, the remainder's magnitude.
fn check_div_rem_u64(a: &Triple, d: u64) {
    match a.ours.div_rem_u64(d) {
        None => assert_eq!(d, 0, "div_rem_u64 refused a non-zero divisor"),
        Some((q, r)) => {
            let (dq, dr) = (&a.dashu).div_rem(&IBig::from(d));
            let (nq, nr) = (&a.num / NumInt::from(d), &a.num % NumInt::from(d));
            agree("div_rem_u64 quotient", &[a], &q, &dq, &nq);
            agree_eq(
                "div_rem_u64 remainder",
                &[a],
                Some(r),
                u64::try_from(dr.unsigned_abs()).ok(),
                u64::try_from(nr.magnitude().clone()).ok(),
            );
        }
    }
}

/// `from_u64_digits_be` of `|a|`'s digits, most significant first and with
/// a leading zero digit, against both oracles.
fn check_from_u64_digits_be(a: &Triple) {
    let digits = a.num.magnitude().to_u64_digits();
    let mut be: Vec<u64> = vec![0];
    be.extend(digits.iter().rev());
    let ours = BigInt::from_u64_digits_be(&be);
    agree(
        "from_u64_digits_be",
        &[a],
        &ours,
        &IBig::from((&a.dashu).unsigned_abs()),
        &NumInt::from(a.num.magnitude().clone()),
    );
}

fn check_gcd(rng: &mut Rng, a: &Triple, b: &Triple, max_bits: usize) {
    let (a, b) = match rng.below(6) {
        // Common factors, small or as large as the operands.
        0 | 1 => {
            let c = rng.value(max_bits / 2);
            (
                a.with(a.ours.mul(&c.ours), &a.dashu * &c.dashu, &a.num * &c.num),
                b.with(b.ours.mul(&c.ours), &b.dashu * &c.dashu, &b.num * &c.num),
            )
        }
        // One a multiple of the other.
        2 => (
            a.with(a.ours.mul(&b.ours), &a.dashu * &b.dashu, &a.num * &b.num),
            b.clone(),
        ),
        // Equal.
        3 => (a.clone(), a.clone()),
        _ => (a.clone(), b.clone()),
    };
    agree(
        "gcd",
        &[&a, &b],
        &a.ours.gcd(&b.ours),
        &gcd_dashu(&a.dashu, &b.dashu),
        &a.num.gcd(&b.num),
    );
}

/// dashu's gcd, which panics when both are zero.
fn gcd_dashu(a: &IBig, b: &IBig) -> IBig {
    if *a == IBig::ZERO {
        return IBig::from(b.unsigned_abs());
    }
    if *b == IBig::ZERO {
        return IBig::from(a.unsigned_abs());
    }
    IBig::from(a.gcd(b))
}

fn check_print_parse(rng: &mut Rng, a: &Triple) {
    let text = a.ours.to_decimal_string();
    agree_eq(
        "print",
        &[a],
        text.clone(),
        a.dashu.to_string(),
        a.num.to_string(),
    );
    let padded = match text.strip_prefix('-') {
        Some(digits) => format!("-{}{digits}", "0".repeat(rng.range(0, 40))),
        None => format!("{}{text}", "0".repeat(rng.range(0, 40))),
    };
    let parsed = BigInt::parse_decimal(&padded).expect("digits");
    agree("parse", &[a], &parsed, &a.dashu, &a.num);
}

/// A digit text of a length near a chunk or split boundary, read by all
/// three.
fn check_parse_text(rng: &mut Rng, max_bits: usize) {
    let max_digits = (max_bits * 30103 / 100_000).max(2);
    let length = match rng.below(4) {
        0 => {
            let boundary = 19 * rng.range(1, 64);
            boundary - 1 + rng.below(3) as usize
        }
        1 => {
            let boundary = 19 << rng.range(0, 9);
            boundary - 1 + rng.below(3) as usize
        }
        _ => rng.range(1, max_digits),
    }
    .min(max_digits)
    .max(1);
    let mut text = String::with_capacity(length + 1);
    let negative = rng.chance(40);
    if negative {
        text.push('-');
    }
    let leading_zeros = if rng.chance(20) {
        rng.range(1, length)
    } else {
        0
    };
    for position in 0..length {
        let digit = if position < leading_zeros {
            0
        } else if rng.chance(10) {
            9
        } else {
            rng.below(10) as u8
        };
        text.push(char::from(b'0' + digit));
    }
    let ours = BigInt::parse_decimal(&text).expect("digits");
    let dashu: IBig = text.parse().expect("digits");
    let num: NumInt = text.parse().expect("digits");
    let operand = Triple {
        ours: ours.clone(),
        dashu: dashu.clone(),
        num: num.clone(),
    };
    agree("parse text", &[&operand], &ours, &dashu, &num);
    agree_eq(
        "print parsed",
        &[&operand],
        ours.to_decimal_string(),
        dashu.to_string(),
        num.to_string(),
    );
}

/// Runs `count` operations of every kind in turn on operands of at most
/// `max_bits` bits.
pub(super) fn run_many(seed: u64, count: usize, max_bits: usize) {
    let mut rng = Rng::new(seed);
    for index in 0..count {
        let operation = index as u64 % OPERATIONS;
        run_one(&mut rng, operation, max_bits);
    }
}

// --- Constructed hard cases --------------------------------------------------------

/// Divisions whose quotient digit needs algorithm D's add-back step: the
/// window is `q·v − δ` with `0 < δ <= q·v_0`, so that the estimate from the
/// top limbs is `q` while the true digit is `q − 1`. Random inputs reach this
/// about once in 2^64 digits.
pub(super) fn add_back_cases(rng: &mut Rng, count: usize) -> usize {
    let mut reached = 0usize;
    for _ in 0..count {
        // Three limbs or more: with two, the estimate from the top three
        // limbs of the window is exact.
        let n = rng.range(3, 12);
        let mut v: Vec<Limb> = (0..n).map(|_| rng.next() as Limb).collect();
        // The top bit set; the low limb large, so that q·v_0 leaves room.
        let top_bit: Limb = 1 << (LIMB_BITS_USIZE - 1);
        if let Some(top) = v.last_mut() {
            *top |= top_bit;
        }
        if let Some(low) = v.first_mut() {
            *low |= top_bit;
        }
        let shift = if rng.chance(50) {
            0
        } else {
            rng.range(1, LIMB_BITS_USIZE - 1)
        };
        if shift > 0
            && let Some(low) = v.first_mut()
        {
            *low &= !((1 << shift) - 1);
        }
        let q = rng.next() as Limb | top_bit;
        let v_num = NumInt::from(num_bigint::BigUint::from_bytes_le(&le_bytes_of_limbs(&v)));
        let delta = NumInt::from(1u8) << shift;
        let window = &v_num * NumInt::from(q) - &delta;
        // Lower limbs below the window, so that the add-back happens in the
        // middle of a longer division.
        let below = rng.range(0, 3);
        let low_bits = NumInt::from(num_bigint::BigUint::from_bytes_le(
            &(0..below * LIMB_BYTES)
                .map(|_| rng.next() as u8)
                .collect::<Vec<_>>(),
        ));
        let low_bits = (low_bits >> shift) << shift;
        let dividend = (window << (LIMB_BITS_USIZE * below)) + low_bits;
        // Undo the normalisation the division will apply.
        let a = num_to_triple(&(dividend >> shift), rng.chance(50));
        let b = num_to_triple(&(v_num >> shift), rng.chance(50));
        check_div_rem(&a, &b);
        let a_limbs = a.ours.magnitude_limbs().to_vec();
        let b_limbs = b.ours.magnitude_limbs().to_vec();
        if b_limbs.len() >= 2 && knuth_add_backs(&a_limbs, &b_limbs) > 0 {
            reached += 1;
        }
    }
    reached
}

pub(super) fn num_to_triple(value: &NumInt, negative: bool) -> Triple {
    let (_, bytes) = value.to_bytes_le();
    Triple::from_bytes(negative && *value != NumInt::from(0u8), &bytes)
}

/// Quotient digits β − 1 and β − 2, where the estimate starts from the top
/// limb of the window equal to the divisor's.
pub(super) fn top_digit_cases(rng: &mut Rng, count: usize) {
    for _ in 0..count {
        let n = rng.range(2, 10);
        let v: Vec<u8> = {
            let mut bytes: Vec<u8> = (0..n * LIMB_BYTES).map(|_| rng.next() as u8).collect();
            if let Some(top) = bytes.last_mut() {
                *top |= 0x80;
            }
            bytes
        };
        let v_num = NumInt::from(num_bigint::BigUint::from_bytes_le(&v));
        let q = Limb::MAX - rng.below(3) as Limb;
        let r = NumInt::from(num_bigint::BigUint::from_bytes_le(
            &(0..n * LIMB_BYTES)
                .map(|_| rng.next() as u8)
                .collect::<Vec<_>>(),
        )) % &v_num;
        let a = num_to_triple(&(&v_num * NumInt::from(q) + r), false);
        let b = num_to_triple(&v_num, false);
        check_div_rem(&a, &b);
    }
}

/// Consecutive Fibonacci numbers (the gcd's worst case: every quotient is
/// one) up to `max_bits` bits, and multiples of them.
pub(super) fn fibonacci_cases(rng: &mut Rng, max_bits: usize, samples: usize) {
    let mut fibonacci: Vec<NumInt> = vec![NumInt::from(0u8), NumInt::from(1u8)];
    while fibonacci.last().map_or(0, |f| f.bits()) < max_bits as u64 {
        let next = &fibonacci[fibonacci.len() - 1] + &fibonacci[fibonacci.len() - 2];
        fibonacci.push(next);
    }
    for _ in 0..samples {
        let index = rng.range(0, fibonacci.len() - 2);
        let a = num_to_triple(&fibonacci[index + 1], rng.chance(30));
        let b = num_to_triple(&fibonacci[index], rng.chance(30));
        agree(
            "gcd fibonacci",
            &[&a, &b],
            &a.ours.gcd(&b.ours),
            &gcd_dashu(&a.dashu, &b.dashu),
            &a.num.gcd(&b.num),
        );
        let c = rng.value(2000.min(max_bits));
        let ac = a.with(a.ours.mul(&c.ours), &a.dashu * &c.dashu, &a.num * &c.num);
        let bc = b.with(b.ours.mul(&c.ours), &b.dashu * &c.dashu, &b.num * &c.num);
        agree(
            "gcd fibonacci·c",
            &[&ac, &bc],
            &ac.ours.gcd(&bc.ours),
            &gcd_dashu(&ac.dashu, &bc.dashu),
            &ac.num.gcd(&bc.num),
        );
        let f = a.with(a.ours.mul(&b.ours), &a.dashu * &b.dashu, &a.num * &b.num);
        check_div_rem(&f, &b);
    }
}

/// Every `2^k` and `2^k ± 1` up to `max_bits`, in every operation that
/// takes two operands, against each other and against random values.
pub(super) fn power_of_two_cases(rng: &mut Rng, max_bits: usize, step: usize) {
    let mut k = 0usize;
    while k <= max_bits {
        for offset in [-1i64, 0, 1] {
            let base = (NumInt::from(1u8) << k) + NumInt::from(offset);
            let a = num_to_triple(&base, rng.chance(40));
            let b = rng.value(max_bits);
            agree(
                "mul 2^k",
                &[&a, &b],
                &a.ours.mul(&b.ours),
                &(&a.dashu * &b.dashu),
                &(&a.num * &b.num),
            );
            agree(
                "add 2^k",
                &[&a, &b],
                &a.ours.add(&b.ours),
                &(&a.dashu + &b.dashu),
                &(&a.num + &b.num),
            );
            agree(
                "sub 2^k",
                &[&a, &b],
                &a.ours.sub(&b.ours),
                &(&a.dashu - &b.dashu),
                &(&a.num - &b.num),
            );
            check_div_rem(&a, &b);
            check_div_rem(&b, &a);
            agree(
                "gcd 2^k",
                &[&a, &b],
                &a.ours.gcd(&b.ours),
                &gcd_dashu(&a.dashu, &b.dashu),
                &a.num.gcd(&b.num),
            );
            let text = a.ours.to_decimal_string();
            agree_eq(
                "print 2^k",
                &[&a],
                text,
                a.dashu.to_string(),
                a.num.to_string(),
            );
        }
        k += if k < 200 { 1 } else { step };
    }
}

// --- The tests -----------------------------------------------------------------------

#[test]
fn every_method_agrees_with_dashu_and_num_bigint() {
    run_many(0x00C0_FFEE_2026_1217, 30_000, 12_000);
    run_many(0x5EED_0000_0000_0002, 600, 40_000);
}

#[test]
fn add_back_is_reached_and_right() {
    let mut rng = Rng::new(0xADDB_ACC0);
    let reached = add_back_cases(&mut rng, 2_000);
    assert!(reached > 1_900, "add-back reached in {reached} of 2000");
    top_digit_cases(&mut rng, 2_000);
}

#[test]
fn hard_gcd_and_power_shapes() {
    let mut rng = Rng::new(0xF1B0);
    fibonacci_cases(&mut rng, 6_000, 300);
    power_of_two_cases(&mut rng, 3_000, 61);
}

#[test]
#[ignore = "the full differential run: minutes in release"]
fn full_differential_run() {
    let mut rng = Rng::new(0xF00D);
    let reached = add_back_cases(&mut rng, 100_000);
    assert!(reached > 95_000, "add-back reached in {reached} of 100000");
    top_digit_cases(&mut rng, 100_000);
    fibonacci_cases(&mut rng, 40_000, 20_000);
    power_of_two_cases(&mut rng, 40_000, 7);
    recursive_division_cases(&mut rng, 20_000);
    in_parts(8, |part| {
        run_many(0xD1FF_0000 + part, 2_000_000 / 8, 40_000)
    });
}

/// Runs `work` on parts `0..parts`: on threads natively, one after the
/// other in WebAssembly (where the same tests run under a WASI host).
pub(super) fn in_parts(parts: u64, work: impl Fn(u64) + Sync) {
    if cfg!(target_family = "wasm") {
        (0..parts).for_each(&work);
    } else {
        std::thread::scope(|scope| {
            for part in 0..parts {
                let work = &work;
                scope.spawn(move || work(part));
            }
        });
    }
}

/// Recursive divisions near the cases that need its corrections: the top
/// half of the dividend equal to the divisor's (the estimate β^half − 1),
/// and estimates one or two too large; checked against algorithm D and the
/// two oracles.
pub(super) fn recursive_division_cases(rng: &mut Rng, count: usize) -> (usize, usize) {
    use super::natural::div_rem_schoolbook;
    use super::recursive_division::{RECURSIVE_DIVISION_THRESHOLD, divide_3n_2n};
    let mut top_equal = 0usize;
    let mut corrected = 0usize;
    for _ in 0..count {
        // A divisor of 2·half limbs, top bit set, in a special shape now and
        // then.
        let half = rng.range(
            RECURSIVE_DIVISION_THRESHOLD / 2,
            3 * RECURSIVE_DIVISION_THRESHOLD,
        );
        let mut b: Vec<Limb> = (0..2 * half)
            .map(|_| match rng.below(4) {
                0 => Limb::MAX,
                1 => 0,
                _ => rng.next() as Limb,
            })
            .collect();
        if rng.chance(60) {
            // The top half as small as normalised allows and the low half
            // near β^half: then b2/b1 is near two, the most the estimate
            // can be off by.
            for (index, limb) in b.iter_mut().enumerate() {
                *limb = if index < half {
                    Limb::MAX - (rng.below(3) as Limb)
                } else {
                    0
                };
            }
        }
        if let Some(top) = b.last_mut() {
            *top |= 1 << (LIMB_BITS_USIZE - 1);
        }
        if b.iter().take(half).all(|limb| *limb == 0)
            && let Some(low) = b.first_mut()
        {
            *low = 1;
        }
        let b_num = NumInt::from(num_bigint::BigUint::from_bytes_le(&le_bytes_of_limbs(&b)));
        // a = b·β^half − δ with 0 < δ <= b2·β^half (b2 the low half of b):
        // the top half of a is b's top half, so the estimate is β^half − 1,
        // and the larger δ the more corrections it needs (up to two).
        let b2_num = NumInt::from(num_bigint::BigUint::from_bytes_le(&le_bytes_of_limbs(
            &b[..half],
        )));
        let span = &b2_num << (LIMB_BITS_USIZE * half);
        let small = NumInt::from(rng.range(1, 1000) as u64);
        let delta = match rng.below(3) {
            0 => small,
            1 => &span / NumInt::from(2u8) + small,
            _ => &span - small + NumInt::from(1u8),
        };
        let a_num = (&b_num << (LIMB_BITS_USIZE * half)) - delta;
        let a = num_to_triple(&a_num, false);
        let b_triple = num_to_triple(&b_num, false);
        let a_limbs = a.ours.magnitude_limbs().to_vec();
        if a_limbs.get(2 * half..) == b.get(half..) {
            top_equal += 1;
        }
        let (q, r) = divide_3n_2n(&a_limbs, &b, half);
        let (q_d, r_d) = div_rem_schoolbook(&a_limbs, &b);
        assert_eq!((&q, &r), (&q_d, &r_d), "3n/2n against algorithm D");
        if q != vec![Limb::MAX; half] {
            corrected += 1;
        }
        check_div_rem(&a, &b_triple);
        // The same shape inside a long division.
        let extra = rng.value(LIMB_BITS_USIZE * 3 * half);
        let long = (&a_num << (LIMB_BITS_USIZE * rng.range(1, 2 * half)))
            + NumInt::from(extra.num.magnitude().clone());
        check_div_rem(
            &num_to_triple(&long, rng.chance(50)),
            &num_to_triple(&b_num, rng.chance(50)),
        );
    }
    (top_equal, corrected)
}

#[test]
fn recursive_division_corrections() {
    let mut rng = Rng::new(0xB2_1998);
    let (top_equal, corrected) = recursive_division_cases(&mut rng, 300);
    assert_eq!(top_equal, 300, "top halves equal in {top_equal} of 300");
    assert!(
        corrected > 50,
        "the estimate corrected in {corrected} of 300"
    );
}
