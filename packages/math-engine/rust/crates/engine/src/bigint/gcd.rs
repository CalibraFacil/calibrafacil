//! The greatest common divisor, by Lehmer's algorithm: the hot path of the
//! engine, since every exact value is reduced by a gcd as it is built.
//!
//! Euclid's algorithm on `(x, y)` runs mostly on its quotients, which the
//! leading bits of `x` and `y` already decide. A step of Lehmer's algorithm
//! runs Euclid on the top limb of each (aligned to the same bit), records the
//! quotients as a 2×2 matrix of single-limb cofactors, and only then touches
//! the full numbers, once, to apply the matrix: about half a limb of both is
//! consumed per pass over them, where Euclid would divide once per quotient.
//!
//! # Which quotients are right
//!
//! Write `x = a·2^h + x'` and `y = b·2^h + y'` with `0 <= x', y' < 2^h`, and
//! run Euclid on `(a, b)`: remainders `r_0 = a`, `r_1 = b`, `r_{i+1} =
//! r_{i-1} − q_i·r_i`, and cofactors with `r_i = u_i·a + v_i·b` (`u_0 = 1`,
//! `v_0 = 0`, `u_1 = 0`, `v_1 = 1`). The signs alternate: `u_i >= 0 >= v_i`
//! for even `i`, the reverse for odd `i`, so `|u_{i+1}| = |u_{i-1}| +
//! q_i·|u_i|`, and the same for `v`.
//!
//! The same cofactors applied to the full numbers give `R_i = u_i·x + v_i·y
//! = 2^h·(r_i + e_i)`, where `e_i = (u_i·x' + v_i·y')/2^h` lies between
//! `−N_i` and `P_i`, the magnitudes of the negative and of the positive
//! cofactor of `R_i`: `−N_i <= e_i <= P_i`, each inequality strict when its
//! cofactor is not zero (as `x', y' < 2^h`). From `i = 2` on both cofactors
//! are non-zero and both are strict; at `i = 0` and `i = 1` one cofactor is
//! zero, `R_i` is `x` or `y` itself, and what the conditions below conclude
//! about it (that it is positive) holds without them. The quotient `q_i` is
//! also the full numbers' quotient when `0 <= R_{i+1} < R_i`, which is so when
//!
//! 1. `r_{i+1} >= N_{i+1}` (then `R_{i+1} > 0`), and
//! 2. `r_i − r_{i+1} >= N'_i + N'_{i+1}`, where `N'` is the magnitude of the
//!    cofactor of the same variable as `N_i`: `|v|` for even `i`, `|u|` for
//!    odd `i` (then `R_i − R_{i+1} > 0`, since `e_i − e_{i+1}` has that
//!    variable's coefficients with the same sign).
//!
//! This is Jebelean's condition ("Improving the multiprecision Euclidean
//! algorithm", 1993), derived here in this form. The inner loop takes
//! quotients while both hold, so every accepted quotient is exact and the
//! pair the matrix produces is a pair of consecutive remainders of Euclid on
//! `(x, y)`: the gcd is unchanged. When not even the first quotient can be
//! accepted (the quotient is larger than the top limb can tell, or `y` is
//! much shorter than `x`), one full division step is taken instead.

use std::cmp::Ordering;

use super::limb::{LIMB_BITS, Limb, Wide, high_limb, low_limb, mul_add, wide};
use super::natural::{compare, div_rem, trim};

/// The greatest common divisor of two normalised magnitudes; zero only when
/// both are zero.
pub(super) fn gcd(a: &[Limb], b: &[Limb]) -> Vec<Limb> {
    if let (Some(a), Some(b)) = (two_limbs(a), two_limbs(b)) {
        return limbs_of_wide(gcd_small(a, b));
    }
    let (mut x, mut y) = if compare(a, b) == Ordering::Less {
        (b.to_vec(), a.to_vec())
    } else {
        (a.to_vec(), b.to_vec())
    };
    // Invariant: x >= y, both normalised. Each pass strictly decreases y
    // (a Lehmer pass replaces (x, y) with later remainders of Euclid; a
    // division with y and x mod y), so the loop ends.
    loop {
        if y.is_empty() {
            return x;
        }
        if let Some(small) = two_limbs(&x) {
            let other = two_limbs(&y).unwrap_or(0);
            return limbs_of_wide(gcd_small(small, other));
        }
        let matrix = top_limbs(&x, &y).and_then(|(a, b)| lehmer_matrix(a, b));
        match matrix {
            Some(matrix) => apply_matrix(&mut x, &mut y, &matrix),
            None => {
                let Some((_, remainder)) = div_rem(&x, &y) else {
                    return x;
                };
                x = std::mem::replace(&mut y, remainder);
            }
        }
    }
}

/// A magnitude of at most two limbs as one double-width integer.
fn two_limbs(a: &[Limb]) -> Option<Wide> {
    match a {
        [] => Some(0),
        [low] => Some(Wide::from(*low)),
        [low, high] => Some(wide(*high, *low)),
        _ => None,
    }
}

/// The normalised limbs of a double-width integer.
fn limbs_of_wide(value: Wide) -> Vec<Limb> {
    let mut limbs = vec![low_limb(value), high_limb(value)];
    trim(&mut limbs);
    limbs
}

/// The gcd of two double-width integers: one division brings a pair whose
/// smaller value fits in a limb down to two limbs, which the binary gcd
/// finishes on single-limb arithmetic.
pub(super) fn gcd_small(a: Wide, b: Wide) -> Wide {
    let (a, b) = if a >= b { (a, b) } else { (b, a) };
    let Some(divisor) = std::num::NonZero::new(b) else {
        return a;
    };
    match (Limb::try_from(a), Limb::try_from(b)) {
        (Ok(a), Ok(b)) => Wide::from(gcd_limb(a, b)),
        (Err(_), Ok(b)) => Wide::from(gcd_limb(b, low_limb(a % divisor))),
        _ => gcd_wide(a, b),
    }
}

/// Stein's binary gcd on single limbs.
fn gcd_limb(mut a: Limb, mut b: Limb) -> Limb {
    if a == 0 {
        return b;
    }
    if b == 0 {
        return a;
    }
    let common = (a | b).trailing_zeros();
    a = a.wrapping_shr(a.trailing_zeros());
    // a is odd; each pass makes b odd and replaces the pair with the smaller
    // and the difference, so a + b strictly decreases.
    loop {
        b = b.wrapping_shr(b.trailing_zeros());
        let smaller = a.min(b);
        b = a.max(b).wrapping_sub(smaller);
        a = smaller;
        if b == 0 {
            return a.wrapping_shl(common);
        }
    }
}

/// Stein's binary gcd on double-width integers.
fn gcd_wide(mut a: Wide, mut b: Wide) -> Wide {
    if a == 0 {
        return b;
    }
    if b == 0 {
        return a;
    }
    let common = (a | b).trailing_zeros();
    a = a.wrapping_shr(a.trailing_zeros());
    // a is odd; each pass makes b odd, subtracts the smaller from the
    // larger and so strictly decreases a + b.
    loop {
        b = b.wrapping_shr(b.trailing_zeros());
        if a > b {
            std::mem::swap(&mut a, &mut b);
        }
        b = b.wrapping_sub(a);
        if b == 0 {
            return a.wrapping_shl(common);
        }
    }
}

/// The top limb of `x` (at least three limbs) with its top bit set, and the
/// bits of `y` at the same positions: `(a, b)` with `x = a·2^h + x'`, `y =
/// b·2^h + y'`. `None` when `b` is zero.
fn top_limbs(x: &[Limb], y: &[Limb]) -> Option<(Limb, Limb)> {
    let &[.., x_next, x_top] = x else {
        return None;
    };
    let length = x.len();
    let y_top = if y.len() == length {
        y.last().copied()
    } else {
        None
    }
    .unwrap_or(0);
    let y_next = y.get(length.saturating_sub(2)).copied().unwrap_or(0);
    let shift = x_top.leading_zeros();
    let a = funnel(x_top, x_next, shift);
    let b = funnel(y_top, y_next, shift);
    if b == 0 { None } else { Some((a, b)) }
}

/// The limb `(high·β + low) >> (LIMB_BITS − shift)`, `shift` in 0..LIMB_BITS.
fn funnel(high: Limb, low: Limb, shift: u32) -> Limb {
    if shift == 0 {
        high
    } else {
        high.wrapping_shl(shift) | low.wrapping_shr(LIMB_BITS.saturating_sub(shift))
    }
}

/// The cofactors after `steps` accepted quotients: `R_steps = ±(u·x − v·y)`
/// and `R_{steps+1} = ±(u'·x − v'·y)`, the signs by the parity of `steps`.
#[derive(Debug)]
struct Matrix {
    u: Limb,
    v: Limb,
    u_next: Limb,
    v_next: Limb,
    odd: bool,
}

/// Euclid on the top limbs `a >= b > 0` while the condition in the module
/// documentation holds; `None` when it fails for the first quotient.
fn lehmer_matrix(a: Limb, b: Limb) -> Option<Matrix> {
    // (r, r_next) = (r_{i-1}, r_i); the cofactor magnitudes likewise; `odd`
    // is the parity of i - 1.
    let (mut r, mut r_next) = (a, b);
    let (mut u, mut u_next): (Limb, Limb) = (1, 0);
    let (mut v, mut v_next): (Limb, Limb) = (0, 1);
    let mut odd = false;
    let mut steps = 0usize;
    while let Some(q) = r.checked_div(r_next) {
        let remainder = r.wrapping_sub(q.wrapping_mul(r_next));
        let Some(u_after) = q.checked_mul(u_next).and_then(|p| p.checked_add(u)) else {
            break;
        };
        let Some(v_after) = q.checked_mul(v_next).and_then(|p| p.checked_add(v)) else {
            break;
        };
        // i = index of r_next. For even i (odd == true here means i - 1 odd)
        // the negative cofactor of R_{i+1} (odd index) is u.
        let i_even = odd;
        let (negative_after, same_now) = if i_even {
            (u_after, v_next)
        } else {
            (v_after, u_next)
        };
        let same_after = if i_even { v_after } else { u_after };
        let gap = r_next.wrapping_sub(remainder);
        let enough_gap = same_now
            .checked_add(same_after)
            .is_some_and(|need| gap >= need);
        if remainder < negative_after || !enough_gap {
            break;
        }
        (r, r_next) = (r_next, remainder);
        (u, u_next) = (u_next, u_after);
        (v, v_next) = (v_next, v_after);
        odd = !odd;
        steps = steps.saturating_add(1);
    }
    if steps == 0 {
        return None;
    }
    Some(Matrix {
        u,
        v,
        u_next,
        v_next,
        odd,
    })
}

/// `(x, y) := (R_k, R_{k+1})` for the matrix's cofactors, in one pass.
fn apply_matrix(x: &mut Vec<Limb>, y: &mut Vec<Limb>, matrix: &Matrix) {
    // R_k = u·x − v·y when k is even, v·y − u·x when odd; R_{k+1} the other
    // way round. `odd` is the parity of k.
    y.resize(x.len(), 0);
    let mut first = Combination::default();
    let mut second = Combination::default();
    for (x_limb, y_limb) in x.iter_mut().zip(y.iter_mut()) {
        let (xs, ys) = (*x_limb, *y_limb);
        let (new_x, new_y) = if matrix.odd {
            (
                first.step(matrix.v, ys, matrix.u, xs),
                second.step(matrix.u_next, xs, matrix.v_next, ys),
            )
        } else {
            (
                first.step(matrix.u, xs, matrix.v, ys),
                second.step(matrix.v_next, ys, matrix.u_next, xs),
            )
        };
        *x_limb = new_x;
        *y_limb = new_y;
    }
    trim(x);
    trim(y);
}

/// The running state of `p·s − q·t` computed limb by limb, the result known
/// to be non-negative and to fit in the length of the inputs.
#[derive(Debug, Default)]
struct Combination {
    plus_carry: Limb,
    minus_carry: Limb,
    borrow: bool,
}

impl Combination {
    /// The next limb of `p·s − q·t`.
    fn step(&mut self, p: Limb, s: Limb, q: Limb, t: Limb) -> Limb {
        let (plus, plus_high) = mul_add(s, p, self.plus_carry, 0);
        let (minus, minus_high) = mul_add(t, q, self.minus_carry, 0);
        let (limb, borrow) = plus.borrowing_sub(minus, self.borrow);
        self.plus_carry = plus_high;
        self.minus_carry = minus_high;
        self.borrow = borrow;
        limb
    }
}
