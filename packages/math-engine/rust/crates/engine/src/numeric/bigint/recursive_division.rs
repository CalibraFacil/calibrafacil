//! Division of large numbers by Burnikel and Ziegler's recursion ("Fast
//! recursive division", MPI-I-98-1-022, 1998): a quotient of `2n` limbs by
//! `n` is found as two quotients of `3n/2` by `n`, each of which is one
//! division of `n` by `n/2` limbs and one product of `n/2` limbs. With
//! Karatsuba's products the cost is a constant times a product, where
//! algorithm D's grows with the square of the length.
//!
//! The recursion halves the block length at each level until it is odd or
//! below [`RECURSIVE_DIVISION_THRESHOLD`], where algorithm D takes over, so
//! its depth is the logarithm of the divisor's length.

use std::cmp::Ordering;

use super::limb::{LIMB_BITS_USIZE, Limb};
use super::natural::{add, bit_length, compare, div_rem_schoolbook, mul, shl, shr, sub, trimmed};

/// A divisor of fewer limbs than this, or a quotient of fewer limbs, is
/// divided by algorithm D. Measured in `numeric/bigint.rs`.
pub(super) const RECURSIVE_DIVISION_THRESHOLD: usize = 40;

/// `[a / b, a % b]` for `b` of at least [`RECURSIVE_DIVISION_THRESHOLD`]
/// limbs and `a >= b`.
pub(super) fn div_rem_recursive(a: &[Limb], b: &[Limb]) -> (Vec<Limb>, Vec<Limb>) {
    let s = b.len();
    // The block length n = j·m, m a power of two with m·threshold > s, so
    // that halving n reaches the threshold through even lengths.
    let mut m = 1usize;
    while m.saturating_mul(RECURSIVE_DIVISION_THRESHOLD) <= s {
        m = m.saturating_mul(2);
    }
    let j = s.div_ceil(m);
    let n = j.saturating_mul(m);
    // Normalise: the divisor fills n limbs with its top bit set.
    let sigma = n
        .saturating_mul(LIMB_BITS_USIZE)
        .saturating_sub(bit_length(b));
    let divisor = shl(b, sigma);
    let dividend = shl(a, sigma);
    // t blocks of n limbs hold the dividend with its top bit clear, so that
    // the first two blocks are below β^n times the divisor.
    let block_bits = n.saturating_mul(LIMB_BITS_USIZE);
    let t = bit_length(&dividend)
        .saturating_add(1)
        .div_ceil(block_bits)
        .max(2);
    let block = |index: usize| -> &[Limb] {
        let start = index.saturating_mul(n);
        let end = start.saturating_add(n).min(dividend.len());
        dividend.get(start..end).unwrap_or_default()
    };
    let mut quotient: Vec<Limb> = vec![0; t.saturating_sub(1).saturating_mul(n)];
    let mut z = join(block(t.saturating_sub(1)), block(t.saturating_sub(2)), n);
    let mut remainder = Vec::new();
    for index in (0..t.saturating_sub(1)).rev() {
        let (q, r) = divide_2n_1n(&z, &divisor, n);
        if let Some(slot) = quotient.get_mut(index.saturating_mul(n)..) {
            for (target, limb) in slot.iter_mut().zip(&q) {
                *target = *limb;
            }
        }
        match index.checked_sub(1) {
            Some(below) => z = join(&r, block(below), n),
            None => remainder = r,
        }
    }
    (trimmed(quotient), shr(&remainder, sigma))
}

/// `high·β^n + low` for `low` below β^n.
fn join(high: &[Limb], low: &[Limb], n: usize) -> Vec<Limb> {
    let mut joined = Vec::with_capacity(n.saturating_add(high.len()));
    joined.extend_from_slice(low);
    if !high.is_empty() {
        joined.resize(n, 0);
        joined.extend_from_slice(high);
    }
    trimmed(joined)
}

/// The value of limbs `from..` of `a` (`a / β^from`).
fn above(a: &[Limb], from: usize) -> &[Limb] {
    a.get(from..).unwrap_or_default()
}

/// The value of limbs `..to` of `a` (`a mod β^to`), without leading zeros.
fn below(a: &[Limb], to: usize) -> Vec<Limb> {
    trimmed(a.get(..to).unwrap_or(a).to_vec())
}

/// `[a / b, a % b]` for `b` of exactly `n` limbs with its top bit set and
/// `a < β^n·b`.
fn divide_2n_1n(a: &[Limb], b: &[Limb], n: usize) -> (Vec<Limb>, Vec<Limb>) {
    if n % 2 == 1 || n < RECURSIVE_DIVISION_THRESHOLD {
        return div_rem_schoolbook(a, b);
    }
    let half = n / 2;
    let (q1, r) = divide_3n_2n(above(a, half), b, half);
    let (q2, s) = divide_3n_2n(&join(&r, &below(a, half), half), b, half);
    (join(&q1, &q2, half), s)
}

/// `[a / b, a % b]` for `b` of exactly `2·half` limbs with its top bit set
/// and `a < β^half·b`: the quotient fits in `half` limbs.
pub(super) fn divide_3n_2n(a: &[Limb], b: &[Limb], half: usize) -> (Vec<Limb>, Vec<Limb>) {
    let b1 = above(b, half);
    let b2 = below(b, half);
    let a12 = above(a, half);
    let a1 = above(a, half.saturating_mul(2));
    let (mut q, r1) = if compare(a1, b1) == Ordering::Less {
        divide_2n_1n(a12, b1, half)
    } else {
        // a1 == b1 (a < β^half·b): the estimate is β^half − 1, and
        // a12 − (β^half − 1)·b1 = (a12 − b1·β^half) + b1.
        let q = vec![Limb::MAX; half];
        let r1 = add(
            &sub(a12, &shl(b1, half.saturating_mul(LIMB_BITS_USIZE))),
            b1,
        );
        (q, r1)
    };
    let d = mul(&q, &b2);
    let mut r = join(&r1, &below(a, half), half);
    // The estimate is at most two too large. Each pass lowers it by one; at
    // zero, d is zero and the loop ends whatever the input.
    while compare(&r, &d) == Ordering::Less {
        q = sub(&q, &[1]);
        r = add(&r, b);
        if q.is_empty() {
            break;
        }
    }
    (q, sub(&r, &d))
}
