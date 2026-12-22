//! The positive-semidefinite decision held to an independent exact one on
//! matrices built to lie just inside and just outside its tolerance, where
//! the ball route (`psd::by_balls`) decides only if its radii are right.
//!
//! Before this test, a ball whose radius every caller read as zero passed
//! the unit suite and the oracle corpus (research report 3): every matrix
//! the suite decides by balls was far enough from the edge that a radius of
//! zero changed nothing.
//!
//! The reference is a plain LDLᵀ on exact rationals of `R + ε·I` (`ε` =
//! 10⁻³⁰), written here: the matrix is positive semidefinite exactly when
//! no pivot is negative and a zero pivot has a zero column below it.

#![allow(
    clippy::arithmetic_side_effects,
    clippy::indexing_slicing,
    clippy::needless_range_loop,
    reason = "test code: the indices of matrices of a few rows, as in the textbook LDLᵀ"
)]

use crate::gum::psd::{self, Entry, Verdict};
use crate::real::{Exact, Work};

fn work() -> Work {
    Work::new(u64::MAX)
}

/// Whether `R + ε·I` is positive semidefinite, `R` of `n` rows with unit
/// diagonal and `entries` off it, by exact LDLᵀ.
fn exact_psd(n: usize, entries: &[Entry]) -> bool {
    let mut w = work();
    let eps = psd::epsilon(&mut w).unwrap();
    let diagonal = Exact::one().add(&eps, &mut w).unwrap();
    let mut a = vec![vec![Exact::zero(); n]; n];
    for (i, row) in a.iter_mut().enumerate() {
        row[i] = diagonal.clone();
    }
    for e in entries {
        a[e.first][e.second] = e.value.clone();
        a[e.second][e.first] = e.value.clone();
    }
    for k in 0..n {
        let pivot = a[k][k].clone();
        if pivot.is_negative() {
            return false;
        }
        if pivot.is_zero() {
            if (k + 1..n).any(|i| !a[i][k].is_zero()) {
                return false;
            }
            continue;
        }
        for i in k + 1..n {
            let l = a[i][k].div(&pivot, &mut w).unwrap();
            for j in k + 1..=i {
                let update = l.mul(&a[j][k], &mut w).unwrap();
                a[i][j] = a[i][j].sub(&update, &mut w).unwrap();
                a[j][i] = a[i][j].clone();
            }
        }
    }
    true
}

/// `n` quantities, every pair at `r`.
fn equicorrelation(n: usize, r: &Exact) -> Vec<Entry> {
    let mut entries = Vec::new();
    for i in 0..n {
        for j in i + 1..n {
            entries.push(Entry {
                first: i,
                second: j,
                value: r.clone(),
            });
        }
    }
    entries
}

/// `10^−k`.
fn tiny(k: u32) -> Exact {
    let mut w = work();
    Exact::ratio(
        crate::bigint::BigInt::one(),
        crate::bigint::BigInt::from_u64(10).pow(usize::try_from(k).unwrap()),
        &mut w,
    )
    .unwrap()
}

#[test]
fn the_decision_at_the_edge_is_the_exact_one() {
    let mut decided_by_balls = 0_usize;
    let mut cases = 0_usize;
    for n in [3_usize, 4, 5, 8, 13, 24, 40] {
        // The edge of the equicorrelation matrix: its smallest eigenvalue
        // 1 + (n − 1)·r reaches −ε at r = −(1 + ε)/(n − 1).
        let mut w = work();
        let eps = psd::epsilon(&mut w).unwrap();
        let edge = Exact::one()
            .add(&eps, &mut w)
            .unwrap()
            .div(&Exact::from_i64(i64::try_from(n - 1).unwrap()), &mut w)
            .unwrap()
            .neg(&mut w)
            .unwrap();
        for k in [20_u32, 28, 31, 33, 36, 40, 50, 64, 90, 130] {
            for sign in [-1_i64, 1] {
                let step = tiny(k).mul(&Exact::from_i64(sign), &mut w).unwrap();
                let r = edge.add(&step, &mut w).unwrap();
                let entries = equicorrelation(n, &r);
                let expected = exact_psd(n, &entries);
                assert_eq!(expected, sign > 0, "the reference at n = {n}, 10^-{k}");
                let (verdict, route) =
                    psd::decide_with_route(n, &entries, &mut Work::default()).unwrap();
                assert_eq!(
                    verdict == Verdict::Accepted,
                    expected,
                    "n = {n}, r = edge {} 10^-{k}: {verdict:?}, {route:?}",
                    if sign > 0 { "+" } else { "−" }
                );
                cases += 1;
                decided_by_balls += route.first_precision + route.second_precision;
            }
        }
    }
    // The point of the family: some of these are decided by balls, so their
    // radii carry the decision.
    assert!(decided_by_balls > 0, "{decided_by_balls} of {cases}");
}

#[test]
fn near_singular_chains_and_blocks_are_decided_as_exactly() {
    // A chain at r just below and above its edge, and blocks of a near-±1
    // correlation, with a few random perturbations.
    let mut state = 0x9e37_79b9_7f4a_7c15_u64;
    let mut next = move || {
        state ^= state >> 12;
        state ^= state << 25;
        state ^= state >> 27;
        state.wrapping_mul(0x2545_F491_4F6C_DD1D)
    };
    let mut w = work();
    for _ in 0..300 {
        let n = 3 + usize::try_from(next() % 10).unwrap();
        let k = 25 + u32::try_from(next() % 40).unwrap();
        let mut entries = Vec::new();
        for i in 0..n {
            for j in i + 1..n {
                if next() % 3 == 0 {
                    continue;
                }
                // ±(1 − 10^−k·m) or a value of a few digits.
                let value = if next() % 2 == 0 {
                    let m = Exact::from_i64(i64::try_from(next() % 9 + 1).unwrap());
                    let near = Exact::one()
                        .sub(&tiny(k).mul(&m, &mut w).unwrap(), &mut w)
                        .unwrap();
                    if next() % 2 == 0 {
                        near
                    } else {
                        near.neg(&mut w).unwrap()
                    }
                } else {
                    Exact::ratio(
                        crate::bigint::BigInt::from_i64(
                            i64::try_from(next() % 2001).unwrap() - 1000,
                        ),
                        crate::bigint::BigInt::from_u64(1000),
                        &mut w,
                    )
                    .unwrap()
                };
                entries.push(Entry {
                    first: i,
                    second: j,
                    value,
                });
            }
        }
        let expected = exact_psd(n, &entries);
        let (verdict, _) = psd::decide_with_route(n, &entries, &mut Work::default()).unwrap();
        assert_eq!(
            verdict == Verdict::Accepted,
            expected,
            "{n} rows: {verdict:?}"
        );
    }
}

/// A 3×3 matrix whose second pivot is about 3·10⁻³⁰, so that the ball route
/// relabels the Schur complement (`by_balls`: the pivot is 98 bits below the
/// precision), and whose last pivot is exactly `τ`: with `c = 2^−50`, `r_13 =
/// r_23 = c` and `r_12 = −(1 + ε) + 2c²/(1 + ε − τ)`, the pivots of `R + ε·I`
/// are `1 + ε`, about `2c²`, and `τ`. Swept over `τ = ±2^−j`, the last pivot
/// passes within a few ulps of zero at the relabelled precision, where only
/// the radii carried through the relabel keep the decision right.
#[test]
fn a_pivot_within_ulps_of_zero_after_a_relabel_is_decided_as_exactly() {
    use crate::bigint::BigInt;
    let mut w = work();
    let eps = psd::epsilon(&mut w).unwrap();
    let one_eps = Exact::one().add(&eps, &mut w).unwrap();
    let c = Exact::ratio(BigInt::one(), BigInt::one().shl(50), &mut w).unwrap();
    let two_c2 = c
        .mul(&c, &mut w)
        .unwrap()
        .mul(&Exact::from_i64(2), &mut w)
        .unwrap();
    for j in 90..=420_usize {
        for sign in [-1_i64, 1] {
            let tau = Exact::ratio(BigInt::from_i64(sign), BigInt::one().shl(j), &mut w).unwrap();
            let delta = two_c2
                .div(&one_eps.sub(&tau, &mut w).unwrap(), &mut w)
                .unwrap();
            let r12 = one_eps.neg(&mut w).unwrap().add(&delta, &mut w).unwrap();
            let entries = vec![
                Entry {
                    first: 0,
                    second: 1,
                    value: r12,
                },
                Entry {
                    first: 0,
                    second: 2,
                    value: c.clone(),
                },
                Entry {
                    first: 1,
                    second: 2,
                    value: c.clone(),
                },
            ];
            let expected = exact_psd(3, &entries);
            assert_eq!(expected, sign > 0, "the reference at 2^-{j}");
            let (verdict, route) =
                psd::decide_with_route(3, &entries, &mut Work::default()).unwrap();
            assert_eq!(
                verdict == Verdict::Accepted,
                expected,
                "τ = {}2^-{j}: {verdict:?}, {route:?}",
                if sign > 0 { "+" } else { "−" }
            );
        }
    }
}

/// Two components that both fail: the refusal names the smallest failing
/// quantity over all of them (SPEC 4.1), here the third quantity of the
/// second component (index 3), not the second quantity of the first (index
/// 5), although the first component starts earlier. The search over the
/// components may stop at one whose first index is at or past the best
/// quantity found so far, and no earlier (cargo-mutants: that `>=` made `<`
/// stopped at the second component and named 5).
#[test]
fn the_smallest_failing_quantity_over_every_component_is_named() {
    let mut w = work();
    let value = |num: i64, den: u64, w: &mut Work| {
        Exact::ratio(
            crate::bigint::BigInt::from_i64(num),
            crate::bigint::BigInt::from_u64(den),
            w,
        )
        .unwrap()
    };
    let entries = vec![
        Entry {
            first: 0,
            second: 5,
            value: value(3, 2, &mut w),
        },
        Entry {
            first: 1,
            second: 2,
            value: value(9, 10, &mut w),
        },
        Entry {
            first: 1,
            second: 3,
            value: value(9, 10, &mut w),
        },
        Entry {
            first: 2,
            second: 3,
            value: value(-9, 10, &mut w),
        },
    ];
    assert!(!exact_psd(6, &entries));
    let (verdict, _) = psd::decide_with_route(6, &entries, &mut w).unwrap();
    assert_eq!(verdict, Verdict::Rejected { quantity: 3 });
}
