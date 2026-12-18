//! The positive-semidefinite decision of SPEC 4.1.
//!
//! # The statement
//!
//! `R` is the matrix of correlations over the quantities whose variance is
//! not zero: unit diagonal, and off the diagonal the coefficient as given or
//! RN34(u(x_i, x_j)/√(u_i² u_j²)). Every entry is an exact rational. The
//! model is accepted when no eigenvalue of `R` is below −ε, ε = 10⁻³⁰, that
//! is, exactly when
//!
//! > `A = R + ε·I` is positive semidefinite,
//!
//! a statement about a symmetric matrix of rationals, which is decidable.
//! This module decides it, and when it is false it names a quantity: the
//! smallest index `m` such that the leading block `A[0..=m, 0..=m]` (in the
//! order of the quantities as the caller numbers them) is not positive
//! semidefinite. That index depends only on `A` and on the numbering, not on
//! the method, so every route below that refuses names the same quantity.
//!
//! # Components
//!
//! Let the graph have an edge `i — j` wherever `A_ij ≠ 0`. Ordered by
//! components, `A` is block diagonal, and a block-diagonal matrix is
//! positive semidefinite exactly when each block is. The leading block
//! `A[0..=m]` is the direct sum of the blocks `A[C ∩ [0..=m]]`, so the index
//! `m` named for `A` is the smallest of those named for the components, each
//! taken in increasing order of its own indices. A quantity related to no
//! other is a block `(1 + ε) > 0`, and needs nothing. Components are taken
//! in order of their smallest index, and once one has named `m`, no
//! component whose smallest index is `m` or more can name a smaller one.
//!
//! A component of two is decided in closed form: `[[1+ε, ρ], [ρ, 1+ε]]` has
//! eigenvalues `1 + ε ± ρ`, so it is positive semidefinite exactly when
//! `|ρ| <= 1 + ε` (always, for a correlation in [−1, 1] and for the rounded
//! ratio of a covariance within its bound); otherwise the leading block that
//! fails is the whole of it, and `m` is its larger index.
//!
//! # Larger components: balls first
//!
//! Symmetric Gaussian elimination without pivoting (LDLᵀ) of a component
//! in index order, on balls (`real::ball`: fixed point with a rigorous
//! radius) at 192, then 640 bits. With `d_k` the k-th pivot, Sylvester's
//! criterion in the form `det A[0..=k] = d_0·…·d_k` gives:
//!
//! - every pivot's ball positive: every leading minor is positive, `A` is
//!   positive definite, so positive semidefinite: **accepted**;
//! - pivots `d_0 … d_{k−1}` certainly positive and `d_k` certainly negative:
//!   `det A[0..=k] < 0`, and a positive semidefinite matrix has no negative
//!   principal minor: **refused**, and since the blocks before are positive
//!   definite, `m = k`;
//! - a pivot whose ball contains zero: undecided at this precision.
//!
//! The pivots of a positive definite `A` are at least its smallest
//! eigenvalue (`d_k = 1/(A_k⁻¹)_kk >= λ_min(A_k) >= λ_min(A)`), so an
//! exactly singular `R` (`r = ±1`, three or 256 quantities fully
//! correlated) has pivots of at least ε ≈ 2^−99.7, which 192 bits resolve
//! with about 90 bits to spare. Measured on equicorrelation matrices placed
//! at `λ_min(R) = −ε ± δ` (`tests/properties.rs`, `psd_at_the_threshold`):
//! δ = 10⁻⁴⁰ is decided at 192 bits for small sizes and at 640 bits for the
//! rest, δ = 10⁻¹⁰⁰ at 640 bits, δ = 10⁻²⁵⁰ and δ = 0 only in integers.
//!
//! A pivot below 2⁻⁶⁴ has the Schur complement it heads *relabelled*: the
//! integers of the remaining entries are kept and their precision label
//! lowered to the pivot's bit length, which multiplies the complement by a
//! positive power of two, exactly, and so changes neither the signs of the
//! later pivots nor whether it is positive semidefinite. It keeps the
//! quotients `l_ik = a_ik / d_k` at a scale where their radius is a few
//! ulps: near a singular matrix the pivots are about ε, and at the original
//! label `l_ik` would carry a radius of about 2^100 ulps, which takes every
//! product of the update off the machine-word path of `Ball::mul` (three
//! times the cost: 256 quantities with every pair at r = 1 took 1.3·10⁹
//! units without it, 4.0·10⁸ with it). A relabelling that would leave fewer
//! than 64 bits gives the precision up.
//!
//! # Then exactly
//!
//! When the balls do not decide (`λ_min(R)` within a hair of −ε, or exactly
//! −ε, where `A` is singular and no enclosure can ever exclude zero), the
//! component is decided in integers. `M = D·A`, `D` the least common
//! multiple of the denominators, is an integer matrix with the same answer.
//! Fraction-free (Bareiss) elimination keeps, after a set `S` of indices has
//! been eliminated, the integers `a_ij = det M[S∪{i}, S∪{j}]`; Sylvester's
//! determinant identity
//!
//! `det M[S∪{k,i}, S∪{k,j}] · det M[S,S] = a_kk·a_ij − a_ik·a_kj`
//!
//! makes the update `a_ij ← (a_kk·a_ij − a_ik·a_kj) / det M[S,S]` an exact
//! division, for any `S` whose determinant is not zero. The entries of the
//! Schur complement of `M[S,S]` are `a_ij / det M[S,S]`, which have the
//! signs of `a_ij` because `det M[S,S] > 0`. On that Schur complement `C`:
//!
//! - `c_kk < 0`: not positive semidefinite (`m = k`);
//! - `c_kk = 0`: positive semidefinite only if `c_ik = 0` for every `i`
//!   (a 2×2 principal minor `c_kk c_ii − c_ik²` would be negative), and then
//!   exactly when `C` without `k` is; `k` is left out of `S`. If some `c_ik ≠
//!   0`, the first leading block that fails ends at the smallest such `i`;
//!   the elimination continues (leaving `k` out is still valid for the
//!   blocks that end before that `i`, where row `k` is zero) while `k` is
//!   below the best index found, so that an earlier failure is not missed;
//! - `c_kk > 0`: `C` is positive semidefinite exactly when its Schur
//!   complement after `k` is (the Schur complement criterion).
//!
//! By induction this decides exactly, singular matrices included, and names
//! the same `m` as the definition.
//!
//! # Cost
//!
//! The graph: `O(n + E)` unit charges. Per component of size `s` with `z_k`
//! non-zero entries below the diagonal of pivot k's column: the ball
//! elimination costs `Σ_k z_k (z_k + 1)/2` ball products and differences
//! (dense: about `s³/6`; a chain in index order: `s`), each about 160 units
//! at 192 bits, plus `z_k` quotients per pivot. Measured, the decision alone
//! (`tests/hostile.rs`): every pair of 20 at r = 1, 2.8·10⁵ units; of 64,
//! 7.0·10⁶; of 128, 5.2·10⁷; of 256, 4.0·10⁸ (r = 1) and 4.4·10⁸ (r = 0.5),
//! 37 % to 41 % of the default budget. A chain of 256: 4.3·10⁵.
//!
//! The integer elimination is dense, `s³/3` products of integers that grow
//! to `s·b` bits (`b` the bits of `D·A`'s entries: about 100 to 230), so its
//! cost grows as `s⁵`, and it runs after both ball attempts have failed. It
//! is what the budget refuses first: an exactly singular dense component
//! (every pair at r = −(1 + ε)/(s − 1)) is decided for s = 16 in 1.0·10⁶
//! units, 32 in 1.4·10⁷, 64 in 3.1·10⁸, 80 in 8.9·10⁸, and refused with
//! `ERR_WORK_EXCEEDED` (site `Correlations`) from s = 128 on.

use std::cmp::Ordering;

use crate::numeric::bigint::BigInt;
use crate::v1::real::ball::Ball;
use crate::v1::real::{Exact, Fail, RealError, Work, int};

use super::error::{At, GumError, Site};

/// An off-diagonal entry of the matrix of correlations: `R_ij = R_ji`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Entry {
    pub first: usize,
    pub second: usize,
    pub value: Exact,
}

/// The decision.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Verdict {
    /// `R + ε·I` is positive semidefinite.
    Accepted,
    /// It is not; `quantity` is the smallest index whose leading block is
    /// not.
    Rejected { quantity: usize },
}

/// How a component was decided, for the measurements.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Route {
    /// Components of three or more.
    pub components: usize,
    /// The largest of them.
    pub largest: usize,
    /// Decided by balls at the first precision.
    pub first_precision: usize,
    /// Decided by balls at the second precision.
    pub second_precision: usize,
    /// Decided in integers.
    pub exact: usize,
}

/// The precisions of the ball eliminations, in bits.
pub const PRECISIONS: [usize; 2] = [192, 640];

/// A pivot below `2^−RELABEL_BELOW` has its Schur complement relabelled.
const RELABEL_BELOW: usize = 64;

/// A relabelling that would leave fewer bits than this gives up the
/// precision (undecided).
const MIN_PRECISION: usize = 64;

const SITE: Site = Site::Correlations;

fn internal(what: &'static str) -> GumError {
    GumError::internal(what)
}

/// ε = 10⁻³⁰.
pub fn epsilon(work: &mut Work) -> Result<Exact, RealError> {
    Exact::ratio(BigInt::one(), int::pow10(30, work)?, work)
}

/// `i(i+1)/2 + j`, the place of `(i, j)`, `j <= i`, in a lower triangle.
fn tri(i: usize, j: usize) -> Result<usize, GumError> {
    i.checked_add(1)
        .and_then(|i1| i.checked_mul(i1))
        .map(|x| x / 2)
        .and_then(|x| x.checked_add(j))
        .ok_or(internal("an index beyond usize"))
}

fn triangle_len(size: usize) -> Result<usize, GumError> {
    tri(size, 0)
}

/// One component: its indices (increasing) and its entries, lower triangle,
/// `None` for zero.
struct Component {
    indices: Vec<usize>,
    lower: Vec<Option<Exact>>,
}

impl Component {
    fn size(&self) -> usize {
        self.indices.len()
    }

    fn global(&self, local: usize) -> Result<usize, GumError> {
        self.indices
            .get(local)
            .copied()
            .ok_or(internal("a local index out of range"))
    }
}

/// Decides that `R + ε·I` is positive semidefinite, `R` the matrix of `n`
/// quantities with unit diagonal and the given entries (each pair at most
/// once; a zero entry is no relationship).
pub fn decide(n: usize, entries: &[Entry], work: &mut Work) -> Result<Verdict, GumError> {
    decide_with_route(n, entries, work).map(|(verdict, _)| verdict)
}

/// [`decide`], with how each component was decided.
pub fn decide_with_route(
    n: usize,
    entries: &[Entry],
    work: &mut Work,
) -> Result<(Verdict, Route), GumError> {
    let mut route = Route::default();
    let components = components(n, entries, work)?;
    let eps = epsilon(work).at(SITE)?;
    let one_eps = Exact::one().add(&eps, work).at(SITE)?;
    let mut best: Option<usize> = None;
    for component in &components {
        let first = component.global(0)?;
        if best.is_some_and(|b| first >= b) {
            break;
        }
        let verdict = decide_component(component, &one_eps, &mut route, work)?;
        if let Verdict::Rejected { quantity } = verdict {
            best = Some(best.map_or(quantity, |b| b.min(quantity)));
        }
    }
    Ok((
        best.map_or(Verdict::Accepted, |quantity| Verdict::Rejected { quantity }),
        route,
    ))
}

/// The components of two or more quantities, in order of their smallest
/// index, by breadth-first search.
fn components(n: usize, entries: &[Entry], work: &mut Work) -> Result<Vec<Component>, GumError> {
    let mut adjacency: Vec<Vec<usize>> = vec![Vec::new(); n];
    for entry in entries {
        work.charge(1).at(SITE)?;
        if entry.first == entry.second {
            return Err(internal("a diagonal entry among the correlations"));
        }
        if entry.value.is_zero() {
            continue;
        }
        adjacency
            .get_mut(entry.first)
            .ok_or(internal("an entry beyond the quantities"))?
            .push(entry.second);
        adjacency
            .get_mut(entry.second)
            .ok_or(internal("an entry beyond the quantities"))?
            .push(entry.first);
    }
    // The component of each quantity, and the members of each.
    let mut label: Vec<Option<usize>> = vec![None; n];
    let mut members: Vec<Vec<usize>> = Vec::new();
    for start in 0..n {
        work.charge(1).at(SITE)?;
        if label.get(start).copied().flatten().is_some() {
            continue;
        }
        let id = members.len();
        let mut list = vec![start];
        if let Some(slot) = label.get_mut(start) {
            *slot = Some(id);
        }
        let mut head = 0;
        while let Some(&node) = list.get(head) {
            head = head.saturating_add(1);
            for &next in adjacency.get(node).map_or(&[][..], Vec::as_slice) {
                work.charge(1).at(SITE)?;
                let slot = label
                    .get_mut(next)
                    .ok_or(internal("a neighbour beyond the quantities"))?;
                if slot.is_none() {
                    *slot = Some(id);
                    list.push(next);
                }
            }
        }
        members.push(list);
    }
    // Components of two or more, each sorted; `kept[id]` is its place in
    // `out`. A component's smallest index is the start of its search, and
    // searches start in increasing order, so `out` is in that order.
    let mut out = Vec::new();
    let mut kept: Vec<Option<usize>> = Vec::with_capacity(members.len());
    for mut list in members {
        if list.len() < 2 {
            kept.push(None);
            continue;
        }
        let size = list.len();
        let log = u64::from(usize::BITS.saturating_sub(size.leading_zeros()));
        work.charge(
            u64::try_from(size)
                .unwrap_or(u64::MAX)
                .saturating_mul(log.saturating_add(1)),
        )
        .at(SITE)?;
        list.sort_unstable();
        kept.push(Some(out.len()));
        out.push(Component {
            indices: list,
            lower: vec![None; triangle_len(size)?],
        });
    }
    // The position of each quantity inside its component.
    let mut local: Vec<usize> = vec![0; n];
    for component in &out {
        for (position, &global) in component.indices.iter().enumerate() {
            work.charge(1).at(SITE)?;
            if let Some(slot) = local.get_mut(global) {
                *slot = position;
            }
        }
    }
    // Each entry into its component's lower triangle.
    for entry in entries {
        work.charge(1).at(SITE)?;
        if entry.value.is_zero() {
            continue;
        }
        let id = label
            .get(entry.first)
            .copied()
            .flatten()
            .ok_or(internal("an entry without a component"))?;
        let place = kept
            .get(id)
            .copied()
            .flatten()
            .ok_or(internal("an entry in a component that was not kept"))?;
        let (a, b) = (
            local
                .get(entry.first)
                .copied()
                .ok_or(internal("an entry beyond the quantities"))?,
            local
                .get(entry.second)
                .copied()
                .ok_or(internal("an entry beyond the quantities"))?,
        );
        let (i, j) = if a >= b { (a, b) } else { (b, a) };
        let component = out
            .get_mut(place)
            .ok_or(internal("a component out of range"))?;
        let slot = component
            .lower
            .get_mut(tri(i, j)?)
            .ok_or(internal("an entry beyond its triangle"))?;
        if slot.is_some() {
            return Err(internal("a pair given twice among the correlations"));
        }
        *slot = Some(entry.value.clone());
    }
    Ok(out)
}

fn decide_component(
    component: &Component,
    one_eps: &Exact,
    route: &mut Route,
    work: &mut Work,
) -> Result<Verdict, GumError> {
    let size = component.size();
    if size == 2 {
        // |ρ| <= 1 + ε.
        let rho = component
            .lower
            .get(tri(1, 0)?)
            .cloned()
            .flatten()
            .unwrap_or_else(Exact::zero);
        let magnitude = rho.abs(work).at(SITE)?;
        return Ok(
            if magnitude.compare(one_eps, work).at(SITE)? == Ordering::Greater {
                Verdict::Rejected {
                    quantity: component.global(1)?,
                }
            } else {
                Verdict::Accepted
            },
        );
    }
    route.components = route.components.saturating_add(1);
    route.largest = route.largest.max(size);
    for (attempt, &prec) in PRECISIONS.iter().enumerate() {
        if let Some(verdict) = by_balls(component, one_eps, prec, work)? {
            if attempt == 0 {
                route.first_precision = route.first_precision.saturating_add(1);
            } else {
                route.second_precision = route.second_precision.saturating_add(1);
            }
            return Ok(verdict);
        }
    }
    route.exact = route.exact.saturating_add(1);
    exactly(component, one_eps, work)
}

fn zero_ball(prec: usize) -> Result<Ball, GumError> {
    Ball::from_parts(BigInt::zero(), BigInt::zero(), prec).at(SITE)
}

fn is_zero_ball(ball: &Ball) -> bool {
    ball.mid().is_zero() && ball.rad().is_zero()
}

/// LDLᵀ on balls; `None` when a pivot's ball contains zero.
fn by_balls(
    component: &Component,
    one_eps: &Exact,
    prec: usize,
    work: &mut Work,
) -> Result<Option<Verdict>, GumError> {
    let size = component.size();
    let diagonal = Ball::exact(one_eps, prec, work).at(SITE)?;
    let mut a: Vec<Ball> = Vec::with_capacity(component.lower.len());
    for i in 0..size {
        for j in 0..=i {
            let value = if i == j {
                diagonal.clone()
            } else {
                match component
                    .lower
                    .get(tri(i, j)?)
                    .ok_or(internal("a triangle too short"))?
                {
                    Some(x) => Ball::exact(x, prec, work).at(SITE)?,
                    None => zero_ball(prec)?,
                }
            };
            a.push(value);
        }
    }
    let mut prec = prec;
    for k in 0..size {
        let mut pivot = a
            .get(tri(k, k)?)
            .cloned()
            .ok_or(internal("a pivot beyond the triangle"))?;
        if pivot.is_negative(work).at(SITE)? {
            return Ok(Some(Verdict::Rejected {
                quantity: component.global(k)?,
            }));
        }
        if !pivot.is_positive(work).at(SITE)? {
            return Ok(None);
        }
        // Relabel a small Schur complement: the integers of every remaining
        // entry are kept and the precision label lowered from `prec` to
        // `bits(m_pivot)`, which multiplies the whole complement by the
        // positive 2^t (t the difference) exactly. A positive multiple of a
        // matrix has the same pivots' signs and is positive semidefinite
        // exactly when the matrix is, so the decision is unchanged. What
        // changes is the scale the quotients l_ik are kept at: near a
        // singular matrix the pivots are about ε, l_ik's error is about
        // 2^100 ulps at the original label and a few at the new one, so its
        // radius stays a machine word and every product of the update takes
        // the short path of `Ball::mul`.
        let bits = pivot.mid().bit_length();
        if bits.saturating_add(RELABEL_BELOW) < prec {
            if bits < MIN_PRECISION {
                return Ok(None);
            }
            prec = bits;
            for i in k..size {
                for j in k..=i {
                    work.charge(1).at(SITE)?;
                    let slot = a
                        .get_mut(tri(i, j)?)
                        .ok_or(internal("an entry beyond the triangle"))?;
                    *slot =
                        Ball::from_parts(slot.mid().clone(), slot.rad().clone(), prec).at(SITE)?;
                }
            }
            pivot = a
                .get(tri(k, k)?)
                .cloned()
                .ok_or(internal("a pivot beyond the triangle"))?;
        }
        // The non-zero entries of column k below the pivot, with l_ik = a_ik / d_k.
        let mut column: Vec<(usize, Ball, Ball)> = Vec::new();
        for i in k.saturating_add(1)..size {
            work.charge(1).at(SITE)?;
            let x = a
                .get(tri(i, k)?)
                .ok_or(internal("an entry beyond the triangle"))?;
            if is_zero_ball(x) {
                continue;
            }
            let l = match x.div(&pivot, work) {
                Ok(l) => l,
                Err(Fail::Imprecise) => return Ok(None),
                Err(Fail::Error(e)) => {
                    return Err(GumError::Real {
                        site: SITE,
                        error: e,
                    });
                }
            };
            column.push((i, x.clone(), l));
        }
        // a_ij -= l_ik · a_jk for k < j <= i.
        for (s, (i, _, l)) in column.iter().enumerate() {
            for (j, ajk, _) in column.iter().take(s.saturating_add(1)) {
                let place = tri(*i, *j)?;
                let product = l.mul(ajk, work).at(SITE)?;
                let slot = a
                    .get_mut(place)
                    .ok_or(internal("an entry beyond the triangle"))?;
                *slot = slot.sub(&product, work).at(SITE)?;
            }
        }
    }
    Ok(Some(Verdict::Accepted))
}

/// Fraction-free elimination of `D·(R + ε·I)` with zero pivots handled.
fn exactly(component: &Component, one_eps: &Exact, work: &mut Work) -> Result<Verdict, GumError> {
    let size = component.size();
    // D = lcm of the denominators.
    let mut common = one_eps.denominator().clone();
    for x in component.lower.iter().flatten() {
        work.charge(1).at(SITE)?;
        let den = x.denominator();
        if den.is_one() || int::compare(den, &common, work).at(SITE)? == Ordering::Equal {
            continue;
        }
        let g = int::gcd(&common, den, work).at(SITE)?;
        common = int::mul(&int::div(&common, &g, work).at(SITE)?, den, work).at(SITE)?;
    }
    let scale = |x: &Exact, work: &mut Work| -> Result<BigInt, GumError> {
        let factor = int::div(&common, x.denominator(), work).at(SITE)?;
        int::mul(x.numerator(), &factor, work).at(SITE)
    };
    let diagonal = scale(one_eps, work)?;
    let mut m: Vec<BigInt> = Vec::with_capacity(component.lower.len());
    for i in 0..size {
        for j in 0..=i {
            let value = if i == j {
                diagonal.clone()
            } else {
                match component
                    .lower
                    .get(tri(i, j)?)
                    .ok_or(internal("a triangle too short"))?
                {
                    Some(x) => scale(x, work)?,
                    None => BigInt::zero(),
                }
            };
            m.push(value);
        }
    }
    let get = |m: &[BigInt], i: usize, j: usize| -> Result<BigInt, GumError> {
        m.get(tri(i, j)?)
            .cloned()
            .ok_or(internal("an entry beyond the triangle"))
    };
    let mut divisor = BigInt::one();
    let mut dropped = vec![false; size];
    let mut best: Option<usize> = None;
    for k in 0..size {
        if best.is_some_and(|b| k >= b) {
            break;
        }
        let pivot = get(&m, k, k)?;
        if pivot.is_negative() {
            best = Some(best.map_or(k, |b| b.min(k)));
            break;
        }
        if pivot.is_zero() {
            if let Some(flag) = dropped.get_mut(k) {
                *flag = true;
            }
            for i in k.saturating_add(1)..size {
                work.charge(1).at(SITE)?;
                if dropped.get(i).copied().unwrap_or(true) {
                    continue;
                }
                if !get(&m, i, k)?.is_zero() {
                    best = Some(best.map_or(i, |b| b.min(i)));
                    break;
                }
            }
            continue;
        }
        for i in k.saturating_add(1)..size {
            work.charge(1).at(SITE)?;
            if dropped.get(i).copied().unwrap_or(true) {
                continue;
            }
            let aik = get(&m, i, k)?;
            for j in k.saturating_add(1)..=i {
                work.charge(1).at(SITE)?;
                if dropped.get(j).copied().unwrap_or(true) {
                    continue;
                }
                let ajk = get(&m, j, k)?;
                let place = tri(i, j)?;
                let aij = m
                    .get(place)
                    .ok_or(internal("an entry beyond the triangle"))?;
                let left = int::mul(&pivot, aij, work).at(SITE)?;
                let right = int::mul(&aik, &ajk, work).at(SITE)?;
                let numerator = int::sub(&left, &right, work).at(SITE)?;
                let (quotient, remainder) = int::div_rem(&numerator, &divisor, work).at(SITE)?;
                if !remainder.is_zero() {
                    return Err(internal("a Bareiss step that does not divide"));
                }
                let slot = m
                    .get_mut(place)
                    .ok_or(internal("an entry beyond the triangle"))?;
                *slot = quotient;
            }
        }
        divisor = pivot;
    }
    match best {
        Some(local) => Ok(Verdict::Rejected {
            quantity: component.global(local)?,
        }),
        None => Ok(Verdict::Accepted),
    }
}
