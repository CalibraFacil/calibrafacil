//! Natural numbers as little-endian limb vectors: the magnitudes under
//! [`super::BigInt`].
//!
//! A magnitude is *normalised* when its most significant limb is not zero;
//! zero is the empty vector. Every function here takes normalised slices and
//! returns a normalised vector, through [`trim`], the one place that removes
//! leading zero limbs.
//!
//! No function indexes a slice or does unchecked arithmetic on integers: a
//! limb's carries go through `carrying_*`/`borrowing_*`/`overflowing_*`, a
//! position through a slice pattern, `split_at_checked` or an iterator, and a
//! count through `saturating_*` where the invariant written beside it makes
//! the exact value the saturated one. Division by zero is refused with
//! `None`; nothing else can fail.

use std::cmp::Ordering;

use super::limb::{LIMB_BITS, LIMB_BITS_USIZE, Limb, Wide, high_limb, low_limb, mul_add, wide};
use super::recursive_division::{RECURSIVE_DIVISION_THRESHOLD, div_rem_recursive};

/// Removes the leading zero limbs: the one place a magnitude is normalised.
pub(super) fn trim(limbs: &mut Vec<Limb>) {
    while limbs.last() == Some(&0) {
        limbs.pop();
    }
}

/// `limbs`, normalised.
pub(super) fn trimmed(mut limbs: Vec<Limb>) -> Vec<Limb> {
    trim(&mut limbs);
    limbs
}

/// Whether `limbs` is normalised.
#[cfg(test)]
pub(super) fn is_normalised(limbs: &[Limb]) -> bool {
    limbs.last() != Some(&0)
}

// --- Bits ---------------------------------------------------------------------

/// The number of significant bits; 0 for zero.
pub(super) fn bit_length(a: &[Limb]) -> usize {
    match a.split_last() {
        None => 0,
        Some((top, rest)) => rest
            .len()
            .saturating_mul(LIMB_BITS_USIZE)
            .saturating_add(bits_of_limb(*top)),
    }
}

/// The significant bits of one limb.
fn bits_of_limb(limb: Limb) -> usize {
    usize::try_from(LIMB_BITS.saturating_sub(limb.leading_zeros())).unwrap_or(0)
}

/// The number of trailing zero bits; `None` for zero.
pub(super) fn trailing_zeros(a: &[Limb]) -> Option<usize> {
    let zero_limbs = a.iter().take_while(|&&limb| limb == 0).count();
    let first = a.get(zero_limbs)?;
    Some(
        zero_limbs
            .saturating_mul(LIMB_BITS_USIZE)
            .saturating_add(usize::try_from(first.trailing_zeros()).unwrap_or(0)),
    )
}

/// Whether bit 0 is set.
pub(super) fn is_odd(a: &[Limb]) -> bool {
    a.first().is_some_and(|limb| limb & 1 == 1)
}

// --- Comparison ------------------------------------------------------------------

/// The ordering of two normalised magnitudes.
pub(super) fn compare(a: &[Limb], b: &[Limb]) -> Ordering {
    a.len()
        .cmp(&b.len())
        .then_with(|| a.iter().rev().cmp(b.iter().rev()))
}

// --- Addition and subtraction ------------------------------------------------------

/// `a + b`.
pub(super) fn add(a: &[Limb], b: &[Limb]) -> Vec<Limb> {
    let (long, short) = if a.len() >= b.len() { (a, b) } else { (b, a) };
    let mut sum = Vec::with_capacity(long.len().saturating_add(1));
    sum.extend_from_slice(long);
    let carry = add_in_place(&mut sum, short);
    if carry {
        sum.push(1);
    }
    sum
}

/// `acc += b` over the length of `acc` (at least `b.len()`), the carry out
/// returned.
fn add_in_place(acc: &mut [Limb], b: &[Limb]) -> bool {
    let (low, high) = acc.split_at_mut(b.len().min(acc.len()));
    let mut carry = false;
    for (slot, &limb) in low.iter_mut().zip(b) {
        let (sum, next) = slot.carrying_add(limb, carry);
        *slot = sum;
        carry = next;
    }
    propagate_carry(high, carry)
}

/// `acc += carry`, the carry out returned.
fn propagate_carry(acc: &mut [Limb], mut carry: bool) -> bool {
    for slot in acc {
        if !carry {
            break;
        }
        let (sum, next) = slot.overflowing_add(1);
        *slot = sum;
        carry = next;
    }
    carry
}

/// `acc -= b` over the length of `acc` (at least `b.len()`), the borrow out
/// returned.
fn sub_in_place(acc: &mut [Limb], b: &[Limb]) -> bool {
    let (low, high) = acc.split_at_mut(b.len().min(acc.len()));
    let mut borrow = false;
    for (slot, &limb) in low.iter_mut().zip(b) {
        let (difference, next) = slot.borrowing_sub(limb, borrow);
        *slot = difference;
        borrow = next;
    }
    for slot in high {
        if !borrow {
            break;
        }
        let (difference, next) = slot.overflowing_sub(1);
        *slot = difference;
        borrow = next;
    }
    borrow
}

/// `a - b` for `a >= b`.
pub(super) fn sub(a: &[Limb], b: &[Limb]) -> Vec<Limb> {
    let mut difference = a.to_vec();
    sub_in_place(&mut difference, b);
    trimmed(difference)
}

/// `a + 1`.
pub(super) fn increment(a: &[Limb]) -> Vec<Limb> {
    let mut sum = a.to_vec();
    if propagate_carry(&mut sum, true) {
        sum.push(1);
    }
    sum
}

// --- Multiplication ---------------------------------------------------------------

/// Below this many limbs in the shorter operand the schoolbook product is
/// used; above it, Karatsuba's. Measured in `numeric/bigint.rs`.
pub(super) const KARATSUBA_THRESHOLD: usize = 40;

/// `acc[..a.len()] += a · m`, the limb carried out returned (`acc` at least
/// as long as `a`).
fn mul_add_row(acc: &mut [Limb], a: &[Limb], m: Limb) -> Limb {
    let mut carry: Limb = 0;
    for (slot, &limb) in acc.iter_mut().zip(a) {
        let (low, high) = mul_add(limb, m, carry, *slot);
        *slot = low;
        carry = high;
    }
    carry
}

/// `a := a · m + addend`, the limb carried out returned.
pub(super) fn mul_add_limb_in_place(a: &mut [Limb], m: Limb, addend: Limb) -> Limb {
    let mut carry = addend;
    for slot in a.iter_mut() {
        let (low, high) = mul_add(*slot, m, carry, 0);
        *slot = low;
        carry = high;
    }
    carry
}

/// `a · b`.
pub(super) fn mul(a: &[Limb], b: &[Limb]) -> Vec<Limb> {
    if a.is_empty() || b.is_empty() {
        return Vec::new();
    }
    let mut product = vec![0; a.len().saturating_add(b.len())];
    mul_into(&mut product, a, b);
    trimmed(product)
}

/// `out += a · b`, `out` at least `a.len() + b.len()` limbs and the sum known
/// to fit in it.
fn mul_into(out: &mut [Limb], a: &[Limb], b: &[Limb]) {
    let (long, short) = if a.len() >= b.len() { (a, b) } else { (b, a) };
    if short.len() < KARATSUBA_THRESHOLD {
        schoolbook_into(out, long, short);
    } else if short.len().saturating_mul(2) <= long.len() {
        // Unbalanced: the long operand in slices as long as the short one,
        // each a balanced product.
        let mut offset = 0usize;
        for piece in long.chunks(short.len()) {
            let Some(window) = out.get_mut(offset..) else {
                return;
            };
            mul_into(window, piece, short);
            offset = offset.saturating_add(short.len());
        }
    } else {
        karatsuba_into(out, long, short);
    }
}

/// `out += a · b` by rows.
fn schoolbook_into(out: &mut [Limb], a: &[Limb], b: &[Limb]) {
    for (row, &m) in b.iter().enumerate() {
        let Some((head, tail)) = out
            .get_mut(row..)
            .and_then(|window| window.split_at_mut_checked(a.len()))
        else {
            return;
        };
        let carry = mul_add_row(head, a, m);
        add_limb_in_place(tail, carry);
    }
}

/// `acc += limb`, the carry out returned.
fn add_limb_in_place(acc: &mut [Limb], limb: Limb) -> bool {
    let Some((first, rest)) = acc.split_first_mut() else {
        return limb != 0;
    };
    let (sum, carry) = first.overflowing_add(limb);
    *first = sum;
    propagate_carry(rest, carry)
}

/// `out += a · b` by Karatsuba's three half-size products, `a.len() >=
/// b.len() > a.len() / 2`.
fn karatsuba_into(out: &mut [Limb], a: &[Limb], b: &[Limb]) {
    let half = a.len().div_ceil(2);
    let (a0, a1) = a.split_at(half);
    let (b0, b1) = b.split_at(half.min(b.len()));
    let a0 = trimmed_slice(a0);
    let b0 = trimmed_slice(b0);
    let low = mul(a0, b0);
    let high = mul(a1, b1);
    let a_sum = add(a0, a1);
    let b_sum = add(b0, b1);
    let mut middle = mul(&a_sum, &b_sum);
    sub_in_place(&mut middle, &low);
    sub_in_place(&mut middle, &high);
    add_at(out, &low, 0);
    add_at(out, &middle, half);
    add_at(out, &high, half.saturating_mul(2));
}

/// The slice without its leading zero limbs.
fn trimmed_slice(a: &[Limb]) -> &[Limb] {
    let length = a
        .len()
        .saturating_sub(a.iter().rev().take_while(|&&limb| limb == 0).count());
    a.get(..length).unwrap_or_default()
}

/// `out += b · β^offset`, the sum known to fit in `out`.
fn add_at(out: &mut [Limb], b: &[Limb], offset: usize) {
    if let Some(window) = out.get_mut(offset..) {
        add_in_place(window, b);
    }
}

/// `a · a`.
pub(super) fn square(a: &[Limb]) -> Vec<Limb> {
    mul(a, a)
}

/// `base ^ exponent`, by squaring from the exponent's top bit down.
pub(super) fn pow(base: &[Limb], exponent: usize) -> Vec<Limb> {
    if exponent == 0 {
        return vec![1];
    }
    if base.is_empty() {
        return Vec::new();
    }
    let mut result = base.to_vec();
    let top = usize::BITS
        .saturating_sub(exponent.leading_zeros())
        .saturating_sub(1);
    for bit in (0..top).rev() {
        result = square(&result);
        if exponent.checked_shr(bit).is_some_and(|rest| rest & 1 == 1) {
            result = mul(&result, base);
        }
    }
    result
}

// --- Shifts ------------------------------------------------------------------------

/// `a · 2^bits`. The caller bounds `bits`: the result has that many more.
pub(super) fn shl(a: &[Limb], bits: usize) -> Vec<Limb> {
    if a.is_empty() {
        return Vec::new();
    }
    let limbs = bits / LIMB_BITS_USIZE;
    let shift = u32::try_from(bits % LIMB_BITS_USIZE).unwrap_or(0);
    let mut shifted = Vec::with_capacity(limbs.saturating_add(a.len()).saturating_add(1));
    shifted.resize(limbs, 0);
    if shift == 0 {
        shifted.extend_from_slice(a);
        return shifted;
    }
    let carry = shl_bits_into(&mut shifted, a, shift);
    shifted.push(carry);
    trimmed(shifted)
}

/// Appends `a << shift` limb by limb to `out` (`shift` in 1..LIMB_BITS),
/// returning the bits shifted out of the top limb.
fn shl_bits_into(out: &mut Vec<Limb>, a: &[Limb], shift: u32) -> Limb {
    let back = LIMB_BITS.saturating_sub(shift);
    let mut carry: Limb = 0;
    for &limb in a {
        out.push(limb.wrapping_shl(shift) | carry);
        carry = limb.wrapping_shr(back);
    }
    carry
}

/// `floor(a / 2^bits)`.
pub(super) fn shr(a: &[Limb], bits: usize) -> Vec<Limb> {
    let limbs = bits / LIMB_BITS_USIZE;
    let shift = u32::try_from(bits % LIMB_BITS_USIZE).unwrap_or(0);
    let Some(kept) = a.get(limbs..) else {
        return Vec::new();
    };
    if shift == 0 {
        return kept.to_vec();
    }
    trimmed(shr_bits(kept, shift))
}

/// `a >> shift` for `shift` in 1..LIMB_BITS, as long as `a`.
fn shr_bits(a: &[Limb], shift: u32) -> Vec<Limb> {
    let back = LIMB_BITS.saturating_sub(shift);
    let mut shifted = Vec::with_capacity(a.len());
    let mut limbs = a.iter().peekable();
    while let Some(&limb) = limbs.next() {
        let above = limbs.peek().map_or(0, |&&next| next.wrapping_shl(back));
        shifted.push(limb.wrapping_shr(shift) | above);
    }
    shifted
}

// --- Division ---------------------------------------------------------------------

/// The reciprocal of a normalised limb `d` (top bit set): `floor((β² − 1) /
/// d) − β`, which [`div_2by1`] multiplies by instead of dividing (Möller and
/// Granlund, "Improved division by invariant integers", 2011).
pub(super) fn reciprocal(d: Limb) -> Limb {
    let Some(divisor) = std::num::NonZero::new(Wide::from(d)) else {
        return 0;
    };
    // (β − 1 − d)·β + (β − 1) = β² − 1 − β·d.
    low_limb(wide(!d, Limb::MAX) / divisor)
}

/// `(u1·β + u0) / d` and its remainder, for a normalised `d`, its
/// [`reciprocal`] `v`, and `u1 < d` (Möller and Granlund, algorithm 4).
pub(super) fn div_2by1(u1: Limb, u0: Limb, d: Limb, v: Limb) -> (Limb, Limb) {
    let (q0, q1) = mul_add(v, u1, 0, 0);
    let (q0, carry) = q0.overflowing_add(u0);
    let mut q1 = q1
        .wrapping_add(u1)
        .wrapping_add(1)
        .wrapping_add(Limb::from(carry));
    let mut r = u0.wrapping_sub(q1.wrapping_mul(d));
    if r > q0 {
        q1 = q1.wrapping_sub(1);
        r = r.wrapping_add(d);
    }
    if r >= d {
        q1 = q1.wrapping_add(1);
        r = r.wrapping_sub(d);
    }
    (q1, r)
}

/// `[a / d, a % d]` for one non-zero limb `d`.
pub(super) fn div_rem_limb(a: &[Limb], d: Limb) -> Option<(Vec<Limb>, Limb)> {
    if d == 0 {
        return None;
    }
    let shift = d.leading_zeros();
    let normalised = d.wrapping_shl(shift);
    let v = reciprocal(normalised);
    let mut quotient = vec![0; a.len()];
    let mut remainder: Limb = 0;
    if shift == 0 {
        for (slot, &limb) in quotient.iter_mut().zip(a).rev() {
            let (q, r) = div_2by1(remainder, limb, normalised, v);
            *slot = q;
            remainder = r;
        }
    } else {
        let back = LIMB_BITS.saturating_sub(shift);
        // The dividend shifted left by `shift`, its top limb first: the bits
        // above `a` start the remainder.
        remainder = a.last().map_or(0, |&top| top.wrapping_shr(back));
        let mut limbs = a.iter().rev().peekable();
        for slot in quotient.iter_mut().rev() {
            let Some(&limb) = limbs.next() else {
                break;
            };
            let below = limbs.peek().map_or(0, |&&next| next.wrapping_shr(back));
            let (q, r) = div_2by1(remainder, limb.wrapping_shl(shift) | below, normalised, v);
            *slot = q;
            remainder = r;
        }
        remainder = remainder.wrapping_shr(shift);
    }
    Some((trimmed(quotient), remainder))
}

/// `[a / b, a % b]`; `None` when `b` is zero. A long divisor with a long
/// quotient goes to the recursive division, anything else to algorithm D.
pub(super) fn div_rem(a: &[Limb], b: &[Limb]) -> Option<(Vec<Limb>, Vec<Limb>)> {
    if b.is_empty() {
        return None;
    }
    let long = RECURSIVE_DIVISION_THRESHOLD;
    if b.len() >= long && a.len() >= b.len().saturating_add(long) {
        return Some(div_rem_recursive(a, b));
    }
    Some(div_rem_schoolbook(a, b))
}

/// `[a / b, a % b]` by algorithm D, for a non-zero `b` (zero for zero).
pub(super) fn div_rem_schoolbook(a: &[Limb], b: &[Limb]) -> (Vec<Limb>, Vec<Limb>) {
    match b {
        [] => (Vec::new(), a.to_vec()),
        [d] => match div_rem_limb(a, *d) {
            Some((quotient, remainder)) => (quotient, trimmed(vec![remainder])),
            None => (Vec::new(), a.to_vec()),
        },
        _ if compare(a, b) == Ordering::Less => (Vec::new(), trimmed(a.to_vec())),
        _ => div_rem_knuth(a, b),
    }
}

/// Knuth's algorithm D (TAOCP vol. 2, 4.3.1) for `b` of two limbs or more
/// and `a >= b`.
fn div_rem_knuth(a: &[Limb], b: &[Limb]) -> (Vec<Limb>, Vec<Limb>) {
    let (quotient, remainder, _) = div_rem_knuth_counted(a, b);
    (quotient, remainder)
}

/// How many quotient limbs of `a / b` (b of two limbs or more, `a >= b`)
/// needed algorithm D's add-back step, for the tests that construct them.
#[cfg(test)]
pub(super) fn knuth_add_backs(a: &[Limb], b: &[Limb]) -> usize {
    div_rem_knuth_counted(a, b).2
}

/// [`div_rem_knuth`], and the number of add-back steps taken.
fn div_rem_knuth_counted(a: &[Limb], b: &[Limb]) -> (Vec<Limb>, Vec<Limb>, usize) {
    let shift = b.last().map_or(0, |top| top.leading_zeros());
    // D1: normalise, so that the divisor's top limb has its top bit set; the
    // dividend gains a limb.
    let divisor = shl_exact(b, shift);
    let mut remainder = shl_exact(a, shift);
    remainder.push(if shift == 0 {
        0
    } else {
        a.last()
            .map_or(0, |&top| top.wrapping_shr(LIMB_BITS.saturating_sub(shift)))
    });
    let (quotient, remainder, add_backs) = knuth_normalised(remainder, &divisor);
    let remainder = if shift == 0 {
        remainder
    } else {
        shr_bits(&remainder, shift)
    };
    (trimmed(quotient), trimmed(remainder), add_backs)
}

/// `a << shift` for `shift` in 0..LIMB_BITS, as long as `a` (the bits
/// shifted out of the top limb dropped).
fn shl_exact(a: &[Limb], shift: u32) -> Vec<Limb> {
    if shift == 0 {
        return a.to_vec();
    }
    let mut shifted = Vec::with_capacity(a.len().saturating_add(1));
    shl_bits_into(&mut shifted, a, shift);
    shifted
}

/// Algorithm D on a normalised divisor `v` (top bit set, two limbs or more)
/// and a dividend `u` one limb longer than its value needs, whose top
/// `v.len()` limbs are below `v`: the quotient, then the remainder in
/// `v.len()` limbs (neither trimmed), then the number of add-back steps.
fn knuth_normalised(mut u: Vec<Limb>, v: &[Limb]) -> (Vec<Limb>, Vec<Limb>, usize) {
    let &[.., v_next, v_top] = v else {
        return (Vec::new(), u, 0);
    };
    let mut add_backs = 0usize;
    let reciprocal = reciprocal(v_top);
    let n = v.len();
    let mut quotient = Vec::with_capacity(u.len().saturating_sub(n));
    // D2..D7: one quotient limb per step, from the top. The step works on
    // the top n + 1 limbs of `u`; afterwards the top one is zero and is
    // dropped.
    while u.len() > n {
        let start = u.len().saturating_sub(n).saturating_sub(1);
        let Some(window) = u.get_mut(start..) else {
            break;
        };
        let (q, added_back) = knuth_step(window, v, v_top, v_next, reciprocal);
        quotient.push(q);
        add_backs = add_backs.saturating_add(usize::from(added_back));
        u.pop();
    }
    quotient.reverse();
    (quotient, u, add_backs)
}

/// One step of algorithm D: `window` (n + 1 limbs, its top n below `v`)
/// becomes `window − q·v`, which is below `v`; `q` is returned, and
/// whether the estimate needed the add-back correction.
fn knuth_step(
    window: &mut [Limb],
    v: &[Limb],
    v_top: Limb,
    v_next: Limb,
    reciprocal: Limb,
) -> (Limb, bool) {
    let &[.., u0, u1, u2] = &*window else {
        return (0, false);
    };
    // D3: the estimate from the top two limbs, at most two too large after
    // the test against the second limb of the divisor.
    let mut q_hat;
    let mut r_hat;
    let mut r_hat_overflow = false;
    if u2 >= v_top {
        // The top limbs of the window are below v, so u2 == v_top and the
        // quotient digit is β − 1 or β − 2.
        q_hat = Limb::MAX;
        let (sum, overflow) = u1.overflowing_add(v_top);
        r_hat = sum;
        r_hat_overflow = overflow;
    } else {
        (q_hat, r_hat) = div_2by1(u2, u1, v_top, reciprocal);
    }
    while !r_hat_overflow {
        let (low, high) = mul_add(q_hat, v_next, 0, 0);
        if wide(high, low) <= wide(r_hat, u0) {
            break;
        }
        q_hat = q_hat.wrapping_sub(1);
        let (sum, overflow) = r_hat.overflowing_add(v_top);
        r_hat = sum;
        r_hat_overflow = overflow;
    }
    // D4: multiply and subtract.
    let Some((top, low)) = window.split_last_mut() else {
        return (0, false);
    };
    let borrow = sub_mul_row(low, v, q_hat);
    let (difference, negative) = top.overflowing_sub(borrow);
    *top = difference;
    if negative {
        // D6: the estimate was one too large (probability about 2/β): add
        // the divisor back.
        q_hat = q_hat.wrapping_sub(1);
        let carry = add_in_place(low, v);
        *top = top.wrapping_add(Limb::from(carry));
    }
    (q_hat, negative)
}

/// `acc[..v.len()] −= v · q`, the limb to subtract from the next one
/// returned.
fn sub_mul_row(acc: &mut [Limb], v: &[Limb], q: Limb) -> Limb {
    let mut carry: Limb = 0;
    for (slot, &limb) in acc.iter_mut().zip(v) {
        // limb·q + carry <= (β − 1)² + (β − 1) = β(β − 1): when high is
        // β − 1, low is 0 and nothing is borrowed, so the sum below never
        // wraps.
        let (low, high) = mul_add(limb, q, carry, 0);
        let (difference, borrow) = slot.overflowing_sub(low);
        *slot = difference;
        carry = high.wrapping_add(Limb::from(borrow));
    }
    carry
}

// --- Square root -------------------------------------------------------------------

/// `floor(sqrt(a))`.
pub(super) fn sqrt_floor(a: &[Limb]) -> Vec<Limb> {
    match a {
        [] => Vec::new(),
        [only] => trimmed(vec![only.isqrt()]),
        [low, high] => {
            let root = wide(*high, *low).isqrt();
            trimmed(vec![low_limb(root), high_limb(root)])
        }
        _ => newton_sqrt(a),
    }
}

/// Newton's iteration from above: from `x >= floor(sqrt(a))`, `(x + a/x)/2`
/// decreases strictly until it reaches the floor of the root, after which it
/// stops decreasing. Each step at least halves the distance to the root
/// from above, so the loop runs fewer times than `a` has bits.
fn newton_sqrt(a: &[Limb]) -> Vec<Limb> {
    let bits = bit_length(a);
    let mut x = shl(&[1], bits.div_ceil(2));
    loop {
        let Some((q, _)) = div_rem(a, &x) else {
            return x;
        };
        let next = shr(&add(&x, &q), 1);
        if compare(&next, &x) != Ordering::Less {
            return x;
        }
        x = next;
    }
}
