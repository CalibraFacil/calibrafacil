//! The positive-semidefinite decision on the shapes that stress its exact
//! route, sizes 2 to 12, against two independent exact references: all
//! principal minors (up to 8) and the classical dense elimination in index
//! order with its zero-pivot rule (every size). Each matrix is also shown
//! under a random renumbering, since the quantity named by a refusal
//! depends on the numbering and the elimination order must not.

use super::support::{SplitMix, after, minus, plus, small, upto};
use crate::numeric::bigint::BigInt;
use crate::v1::gum::psd::{self, Entry, Route, Verdict};
use crate::v1::real::{Exact, Work};

fn w() -> Work {
    Work::new(u64::MAX / 4)
}
fn add(a: &Exact, b: &Exact) -> Exact {
    a.add(b, &mut w()).unwrap()
}
fn sub(a: &Exact, b: &Exact) -> Exact {
    a.sub(b, &mut w()).unwrap()
}
fn mul(a: &Exact, b: &Exact) -> Exact {
    a.mul(b, &mut w()).unwrap()
}
fn div(a: &Exact, b: &Exact) -> Exact {
    a.div(b, &mut w()).unwrap()
}
fn int(n: i64) -> Exact {
    Exact::from_i64(n)
}
fn ten_to(e: usize) -> Exact {
    Exact::integer(BigInt::from_u64(10).pow(e)).unwrap()
}
fn eps() -> Exact {
    psd::epsilon(&mut w()).unwrap()
}

pub type Matrix = Vec<Vec<Exact>>;

pub fn unit(n: usize) -> Matrix {
    upto(n)
        .map(|i| {
            upto(n)
                .map(|j| if i == j { int(1) } else { Exact::zero() })
                .collect()
        })
        .collect()
}

pub fn set(r: &mut Matrix, i: usize, j: usize, v: &Exact) {
    r[i][j] = v.clone();
    r[j][i] = v.clone();
}

/// A fraction on the big integers alone, with no size cap: the references'
/// own arithmetic, independent of `Exact` and of `psd.rs`.
#[derive(Clone, Debug, PartialEq, Eq)]
struct Q {
    n: BigInt,
    d: BigInt,
}

impl Q {
    fn of(x: &Exact) -> Q {
        Q {
            n: x.numerator().clone(),
            d: x.denominator().clone(),
        }
    }
    fn new(n: BigInt, d: BigInt) -> Q {
        let (n, d) = if d.is_negative() {
            (n.negated(), d.negated())
        } else {
            (n, d)
        };
        if n.is_zero() {
            return Q {
                n,
                d: BigInt::one(),
            };
        }
        let g = n.gcd(&d);
        Q {
            n: n.div_rem(&g).unwrap().0,
            d: d.div_rem(&g).unwrap().0,
        }
    }
    fn zero() -> Q {
        Q::new(BigInt::zero(), BigInt::one())
    }
    fn is_zero(&self) -> bool {
        self.n.is_zero()
    }
    fn is_negative(&self) -> bool {
        self.n.is_negative()
    }
    fn add(&self, o: &Q) -> Q {
        Q::new(self.n.mul(&o.d).add(&o.n.mul(&self.d)), self.d.mul(&o.d))
    }
    fn sub(&self, o: &Q) -> Q {
        Q::new(self.n.mul(&o.d).sub(&o.n.mul(&self.d)), self.d.mul(&o.d))
    }
    fn mul(&self, o: &Q) -> Q {
        Q::new(self.n.mul(&o.n), self.d.mul(&o.d))
    }
    fn div(&self, o: &Q) -> Q {
        Q::new(self.n.mul(&o.d), self.d.mul(&o.n))
    }
}

type QMatrix = Vec<Vec<Q>>;

/// The classical test: dense elimination in index order; a negative pivot,
/// or a zero pivot with a non-zero entry below it, is not positive
/// semidefinite.
fn psd_by_elimination(a: &[Vec<Q>]) -> bool {
    let n = a.len();
    let mut m = a.to_vec();
    for k in upto(n) {
        let p = m[k][k].clone();
        if p.is_negative() {
            return false;
        }
        if p.is_zero() {
            if after(k, n).any(|i| !m[i][k].is_zero()) {
                return false;
            }
            continue;
        }
        for i in after(k, n) {
            if m[i][k].is_zero() {
                continue;
            }
            let f = m[i][k].div(&p);
            for j in upto(n).skip(k) {
                let t = f.mul(&m[k][j]);
                m[i][j] = m[i][j].sub(&t);
            }
        }
    }
    true
}

fn determinant(mut m: QMatrix) -> Q {
    let n = m.len();
    let mut det = Q::new(BigInt::one(), BigInt::one());
    for k in upto(n) {
        let Some(p) = upto(n).skip(k).find(|&i| !m[i][k].is_zero()) else {
            return Q::zero();
        };
        if p != k {
            m.swap(p, k);
            det = Q::zero().sub(&det);
        }
        let pivot = m[k][k].clone();
        det = det.mul(&pivot);
        for i in after(k, n) {
            if m[i][k].is_zero() {
                continue;
            }
            let f = m[i][k].div(&pivot);
            for j in upto(n).skip(k) {
                let t = f.mul(&m[k][j]);
                m[i][j] = m[i][j].sub(&t);
            }
        }
    }
    det
}

fn psd_by_minors(a: &[Vec<Q>]) -> bool {
    let n = a.len();
    for mask in 1_u32..1_u32.checked_shl(u32::try_from(n).unwrap()).unwrap() {
        let idx: Vec<usize> = upto(n)
            .filter(|&i| mask & 1_u32.checked_shl(u32::try_from(i).unwrap()).unwrap() != 0)
            .collect();
        let sub: QMatrix = idx
            .iter()
            .map(|&i| idx.iter().map(|&j| a[i][j].clone()).collect())
            .collect();
        if determinant(sub).is_negative() {
            return false;
        }
    }
    true
}

/// The smallest m whose leading block of R + εI is not positive
/// semidefinite, by the given test.
fn first_failing(r: &[Vec<Exact>], test: fn(&[Vec<Q>]) -> bool) -> Verdict {
    let e = Q::of(&eps());
    let n = r.len();
    let a: QMatrix = upto(n)
        .map(|i| {
            upto(n)
                .map(|j| {
                    let x = Q::of(&r[i][j]);
                    if i == j { x.add(&e) } else { x }
                })
                .collect()
        })
        .collect();
    for m in upto(n) {
        let block: QMatrix = a[..=m].iter().map(|row| row[..=m].to_vec()).collect();
        if !test(&block) {
            return Verdict::Rejected { quantity: m };
        }
    }
    Verdict::Accepted
}

pub fn entries(r: &[Vec<Exact>]) -> Vec<Entry> {
    let mut out = Vec::new();
    for i in upto(r.len()) {
        for j in after(i, r.len()) {
            if !r[i][j].is_zero() {
                out.push(Entry {
                    first: i,
                    second: j,
                    value: r[i][j].clone(),
                });
            }
        }
    }
    out
}

/// `r` renumbered: quantity i becomes `p[i]`.
fn permuted(r: &[Vec<Exact>], p: &[usize]) -> Matrix {
    let n = r.len();
    let mut out = unit(n);
    for i in upto(n) {
        for j in upto(n) {
            out[p[i]][p[j]] = r[i][j].clone();
        }
    }
    out
}

fn permutation(rng: &mut SplitMix, n: usize) -> Vec<usize> {
    let mut p: Vec<usize> = upto(n).collect();
    for i in super::support::span(1, n).rev() {
        let j = usize::try_from(rng.below(u64::try_from(plus(i, 1)).unwrap())).unwrap();
        p.swap(i, j);
    }
    p
}

/// A decimal in (−1, 1) of `digits` digits, scaled by 10^−shift.
fn long_decimal(rng: &mut SplitMix, digits: usize, shift: usize) -> Exact {
    let mut text = String::new();
    for _ in upto(digits) {
        text.push(char::from(
            b'0'.checked_add(u8::try_from(rng.below(10)).unwrap())
                .unwrap(),
        ));
    }
    let n = Exact::integer(BigInt::parse_decimal(&text).unwrap()).unwrap();
    let v = div(&n, &ten_to(plus(digits, shift)));
    if rng.below(2) == 0 {
        v
    } else {
        sub(&Exact::zero(), &v)
    }
}

/// Short correlations (3 digits) with a quarter of them replaced by a long
/// one: 100 to 500 digits, or a lone digit at 10^−200 … 10^−1000.
fn random_with_long_entries(rng: &mut SplitMix, n: usize) -> Matrix {
    let mut r = unit(n);
    for i in upto(n) {
        for j in after(i, n) {
            if rng.below(3) == 0 {
                continue;
            }
            let v = match rng.below(8) {
                0 => {
                    let digits = plus(100, usize::try_from(rng.below(400)).unwrap());
                    long_decimal(rng, digits, 0)
                }
                1 => {
                    let e = plus(200, usize::try_from(rng.below(800)).unwrap());
                    div(&int(rng.range(-9, 9)), &ten_to(e))
                }
                _ => div(
                    &int(rng.range(-1000, 1000)),
                    &int(small(n).checked_mul(1000).unwrap()),
                ),
            };
            set(&mut r, i, j, &v);
        }
    }
    r
}

/// Every entry `r0 + δ_ij` with δ a 500-digit decimal at 10^−3, 10^−30 or
/// 10^−35 and r0 the equicorrelation of the threshold or near it.
fn dense_500_digits(rng: &mut SplitMix, n: usize) -> Matrix {
    let mut r = unit(n);
    let nm1 = int(small(minus(n, 1)));
    let r0 = match rng.below(3) {
        0 => sub(&Exact::zero(), &div(&add(&int(1), &eps()), &nm1)),
        1 => div(&int(1), &int(2)),
        _ => sub(&Exact::zero(), &div(&int(1), &nm1)),
    };
    let shift = [3, 30, 35][usize::try_from(rng.below(3)).unwrap()];
    for i in upto(n) {
        for j in after(i, n) {
            let v = add(&r0, &long_decimal(rng, 500, shift));
            set(&mut r, i, j, &v);
        }
    }
    r
}

/// A hub related to m² leaves at ρ = ±(1 + ε)/m · (1 + τ): exactly at the
/// threshold for τ = 0; the other quantities form a chain.
fn star(rng: &mut SplitMix, n: usize) -> Matrix {
    let mut r = unit(n);
    let root: usize = if n >= 10 {
        3
    } else if n >= 5 {
        2
    } else {
        1
    };
    let leaves = root.checked_mul(root).unwrap();
    let tau = match rng.below(5) {
        0 | 1 => Exact::zero(),
        2 => div(&int(1), &ten_to(40)),
        3 => sub(&Exact::zero(), &div(&int(1), &ten_to(40))),
        _ => div(&int(1), &ten_to(5)),
    };
    let rho = mul(
        &div(&add(&int(1), &eps()), &int(small(root))),
        &add(&int(1), &tau),
    );
    for leaf in upto(leaves) {
        let v = if rng.below(2) == 0 {
            rho.clone()
        } else {
            sub(&Exact::zero(), &rho)
        };
        set(&mut r, 0, plus(leaf, 1), &v);
    }
    for i in upto(n).skip(plus(leaves, 1)) {
        if plus(i, 1) < n {
            set(
                &mut r,
                i,
                plus(i, 1),
                &div(&int(rng.range(-500, 500)), &int(1000)),
            );
        }
    }
    r
}

/// A chain near its own threshold (r about 1/2), some links long.
fn chain(rng: &mut SplitMix, n: usize) -> Matrix {
    let mut r = unit(n);
    for i in upto(minus(n, 1)) {
        let v = if rng.below(4) == 0 {
            add(&div(&int(1), &int(2)), &long_decimal(rng, 300, 2))
        } else {
            div(&int(rng.range(400, 520)), &int(1000))
        };
        set(&mut r, i, plus(i, 1), &v);
    }
    r
}

/// An equicorrelation block exactly at the threshold (singular), and one
/// quantity coupled to it by t: to two members as (t, −t), orthogonal to
/// the block's null vector (positive semidefinite for small t), or to one
/// member only (not).
fn block_and_coupling(rng: &mut SplitMix, n: usize) -> Matrix {
    let mut r = unit(n);
    let b = minus(n, 1);
    if b < 2 {
        return r;
    }
    let rb = sub(
        &Exact::zero(),
        &div(&add(&int(1), &eps()), &int(small(minus(b, 1)))),
    );
    for i in upto(b) {
        for j in after(i, b) {
            set(&mut r, i, j, &rb);
        }
    }
    let t = match rng.below(4) {
        0 => div(&int(1), &ten_to(1000)),
        1 => div(&int(1), &ten_to(30)),
        2 => long_decimal(rng, 400, 1),
        _ => div(&int(3), &int(10)),
    };
    set(&mut r, b, 0, &t);
    if rng.below(3) != 0 {
        set(&mut r, b, 1, &sub(&Exact::zero(), &t));
    }
    r
}

type Shape = fn(&mut SplitMix, usize) -> Matrix;

fn check(r: &Matrix, label: &str, minors_up_to: usize, tally: &mut (usize, usize, Route)) {
    let n = r.len();
    let reference = first_failing(r, psd_by_elimination);
    if n <= minors_up_to {
        assert_eq!(
            reference,
            first_failing(r, psd_by_minors),
            "{label}: the two references"
        );
    }
    let mut work = Work::default();
    let (got, route) = psd::decide_with_route(n, &entries(r), &mut work).unwrap();
    assert_eq!(got, reference, "{label}");
    assert!(work.spent() < 60_000_000, "{label}: {} units", work.spent());
    match got {
        Verdict::Accepted => tally.0 = plus(tally.0, 1),
        Verdict::Rejected { .. } => tally.1 = plus(tally.1, 1),
    }
    tally.2.first_precision = plus(tally.2.first_precision, route.first_precision);
    tally.2.second_precision = plus(tally.2.second_precision, route.second_precision);
    tally.2.exact = plus(tally.2.exact, route.exact);
    tally.2.searches = plus(tally.2.searches, route.searches);
}

/// `cases` matrices of each shape, of 2 to `largest` quantities, each also
/// renumbered; the minors are
/// taken up to `minors_up_to` quantities (2^n − 1 determinants a block).
fn run_shapes(cases: u32, largest: usize, minors_up_to: usize) {
    let shapes: [(&str, Shape, u64); 5] = [
        ("long entries", random_with_long_entries, 1),
        ("500 digits", dense_500_digits, 2),
        ("star", star, 3),
        ("chain", chain, 4),
        ("block and coupling", block_and_coupling, 5),
    ];
    let mut refused = 0;
    for (name, shape, seed) in shapes {
        let mut rng = SplitMix(0x5EED_5A00_u64.checked_add(seed).unwrap());
        let mut tally = (0, 0, Route::default());
        for case in 0..cases {
            let span = u64::try_from(minus(largest, 1)).unwrap();
            let n = plus(2, usize::try_from(rng.below(span)).unwrap());
            let r = shape(&mut rng, n);
            check(
                &r,
                &format!("{name} {case} (n {n})"),
                minors_up_to,
                &mut tally,
            );
            let p = permutation(&mut rng, n);
            let label = format!("{name} {case} renumbered (n {n})");
            check(&permuted(&r, &p), &label, minors_up_to, &mut tally);
        }
        println!(
            "{name}: {} accepted, {} refused; routes {:?}",
            tally.0, tally.1, tally.2
        );
        assert!(tally.0 > 0, "{name}");
        refused = plus(refused, tally.1);
    }
    assert!(refused > 0);
}

#[test]
fn psd_on_hard_shapes_against_exact_references() {
    run_shapes(6, 8, 6);
}

#[test]
#[ignore = "slow outside a release build: cargo test --release … -- --ignored --nocapture"]
fn psd_on_hard_shapes_against_exact_references_long() {
    run_shapes(120, 12, 8);
}
