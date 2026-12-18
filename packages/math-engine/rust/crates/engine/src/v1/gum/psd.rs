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
//! # Larger components: one elimination order
//!
//! A component is eliminated symmetrically (LDLᵀ, no pivoting) in an order
//! chosen for cost: greedy minimum degree on the graph of its non-zero
//! entries, with the fill each elimination creates, keyed by (the size
//! class of the row's longest denominator, in classes of 2^9 bits; the
//! degree; the index). Long rows go last, so that their length reaches the
//! fewest entries; within a class the elimination that creates the least
//! fill goes first, so a star loses its leaves before its hub and a chain is
//! eliminated without fill. Any order decides the same thing: `A` is
//! positive semidefinite or not whatever the order of its rows, and the
//! elimination only works on the non-zero entries of each pivot's column.
//! The order does not name the quantity; see the last section.
//!
//! # Balls first
//!
//! The elimination runs on balls (`real::ball`: fixed point with a rigorous
//! radius) at 192, then 640 bits. With `d_t` the t-th pivot and `P_t` the
//! first t + 1 quantities of the order, `det A[P_t] = d_0·…·d_t` gives:
//!
//! - every pivot's ball positive: every `A[P_t]` has a positive
//!   determinant, `A` is positive definite (Sylvester's criterion, in this
//!   order), so positive semidefinite: **accepted**;
//! - pivots `d_0 … d_{t−1}` certainly positive and `d_t` certainly
//!   negative: `det A[P_t] < 0`, and a positive semidefinite matrix has no
//!   negative principal minor: **refused**, with the witness that the
//!   leading block ending at the largest index of `P_t` contains `A[P_t]`;
//! - a pivot whose ball contains zero: undecided at this precision.
//!
//! The pivots of a positive definite `A` are at least its smallest
//! eigenvalue (`d_t = 1/(A[P_t]⁻¹)_tt >= λ_min(A[P_t]) >= λ_min(A)`), so an
//! exactly singular `R` (`r = ±1`, three or 256 quantities fully
//! correlated) has pivots of at least ε ≈ 2^−99.7, which 192 bits resolve
//! with about 90 bits to spare. Measured on equicorrelation matrices placed
//! at `λ_min(R) = −ε ± δ` (`tests/properties.rs`, `psd_at_the_threshold`):
//! δ = 10⁻⁴⁰ is decided at 192 bits for small sizes and at 640 bits for the
//! rest, δ = 10⁻¹⁰⁰ at 640 bits, δ = 10⁻²⁵⁰ and δ = 0 only exactly.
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
//! same elimination runs on exact fractions, each entry in lowest terms with
//! its own denominator (no common denominator: one long entry stays in the
//! entries it reaches). On the Schur complement `C` of the pivots taken so
//! far (all positive):
//!
//! - `c_kk < 0`: not positive semidefinite;
//! - `c_kk = 0`: positive semidefinite only if `c_ik = 0` for every `i`
//!   (a 2×2 principal minor `c_kk c_ii − c_ik²` would be negative), and then
//!   exactly when `C` without `k` is: `k` is passed over. If some `c_ik ≠ 0`
//!   the principal submatrix on the quantities taken so far, `k` and `i` is
//!   not positive semidefinite, which is the witness;
//! - `c_kk > 0`: `C` is positive semidefinite exactly when its Schur
//!   complement after `k` is (the Schur complement criterion).
//!
//! By induction this decides exactly, singular matrices included.
//!
//! A tolerance argument cannot take the place of this. An entry of size δ
//! moves each eigenvalue by at most the row sum of the perturbation (Weyl),
//! but a matrix exactly at the threshold has its smallest eigenvalue at
//! −ε, so any δ ≠ 0 can move it either way: the bound only moves the band
//! that cannot be decided, and where the rest of the matrix has a margin the
//! balls already decide it with the small entry in it.
//!
//! # Naming the quantity
//!
//! A refusal from either route comes with a witness `w`: the leading block
//! `A[0..=w]` (in the component's index order) contains a principal
//! submatrix that is not positive semidefinite, so it is not. Whether a
//! leading block is positive semidefinite can only go from true to false as
//! it grows (a principal submatrix of a positive semidefinite matrix is
//! one), and the block of one quantity is (`1 + ε > 0`). So the smallest
//! failing block `m` is found by bisection between 0 and `w`, each step a
//! decision (balls, then exactly, in that block's own order) on a leading
//! block, which tightens `w` when it refuses: at most `⌈log2 s⌉` further
//! decisions, made only for a refusal.
//!
//! # Cost
//!
//! The graph and the order: `O(n + E)` unit charges and, for the order,
//! `O(s²·⌈s/64⌉)` word operations per component of size `s` (2.6·10⁵ for
//! 256). Each elimination costs `Σ_t z_t (z_t + 1)/2` updates, `z_t` the
//! non-zero entries below pivot t, fill included: about `s³/6` for a dense
//! component, `s` for a chain or a star. A ball update is about 160 units
//! at 192 bits. Measured, the decision alone (`tests/hostile.rs`): every
//! pair of 20 at r = 1, 2.8·10⁵ units; of 64, 7.0·10⁶; of 128, 5.2·10⁷; of
//! 256, 4.0·10⁸ (r = 1) and 4.4·10⁸ (r = 0.5), 37 % to 41 % of the default
//! budget. A chain of 256: 5.9·10⁵.
//!
//! In the exact route the sizes are bounded through the rows' own
//! denominators. Let `d_t` be the least common multiple of the denominators
//! of row t of `A` (its diagonal `1 + ε` included) and `b_t = bits(d_t)`.
//! After the set `S` has been eliminated, an entry of the Schur complement
//! is `c_ij = det A[S∪i, S∪j] / det A[S]`. With `Δ = diag(d_t)`, `ΔAΔ` is an
//! integer matrix, so `det A[S∪i, S∪j] = N₁ / (Π_S d_t² · d_i d_j)` and
//! `det A[S] = N₂ / Π_S d_t²` with integers `N₁`, `N₂` bounded by Hadamard's
//! inequality (every entry of `A` is at most `1 + ε` in magnitude for the
//! matrices this layer builds). Then `c_ij = N₁ / (N₂ d_i d_j)`, and in
//! lowest terms its numerator and its denominator each have at most
//!
//! `2·Σ_{t∈S} b_t + b_i + b_j + (|S| + 1)·(½·log2(|S| + 1) + 1)` bits.
//!
//! A long denominator `d_t` reaches only the entries of row and column t
//! and those computed after t is eliminated, which is why long rows go last.
//! The bound grows with `|S|·b`, so a dense exact elimination costs about
//! `s⁵·b²`: it is what the budget refuses first. Measured
//! (`tests/hostile.rs`): exactly singular dense components (every pair at
//! r = −(1 + ε)/(s − 1), `b` about 107) are decided for s = 32 in 2.1·10⁷
//! units, 64 in 1.6·10⁸, 80 in 3.1·10⁸, and refused with `ERR_WORK_EXCEEDED`
//! (site `Correlations`) at 128; a dense singular block whose entries have
//! 500 digits (`b` about 3 700) is decided for 12 in 6.3·10⁷, 24 in
//! 4.6·10⁸ and 32 in 1.06·10⁹ units, just inside the budget. The shapes of
//! the review (a singular block of 26 coupled at ±10⁻¹⁰⁰⁰, its refused
//! variant, a star of 256 at the threshold) cost 1.1·10⁷, 2.4·10⁷ and
//! 1.8·10⁶ units.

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
    /// Leading blocks decided to name the quantity of a refusal.
    pub searches: usize,
}

/// The precisions of the ball eliminations, in bits.
pub const PRECISIONS: [usize; 2] = [192, 640];

/// A pivot below `2^−RELABEL_BELOW` has its Schur complement relabelled.
const RELABEL_BELOW: usize = 64;

/// A relabelling that would leave fewer bits than this gives up the
/// precision (undecided).
const MIN_PRECISION: usize = 64;

/// Rows are ordered by the bit length of their longest denominator in
/// classes of 2^9 bits (about 154 digits): an entry of 34 digits and ε's 30
/// places is in class 0, `1e-1000` in class 6.
const SIZE_CLASS_BITS: usize = 9;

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

/// A principal submatrix of a component: its first `indices.len()`
/// quantities, whose entries are a prefix of the component's lower triangle.
#[derive(Clone, Copy)]
struct View<'a> {
    indices: &'a [usize],
    lower: &'a [Option<Exact>],
}

impl<'a> View<'a> {
    fn of(component: &'a Component) -> View<'a> {
        View {
            indices: &component.indices,
            lower: &component.lower,
        }
    }

    fn size(&self) -> usize {
        self.indices.len()
    }

    /// The leading block of `size` quantities.
    fn prefix(&self, size: usize) -> Result<View<'a>, GumError> {
        Ok(View {
            indices: self
                .indices
                .get(..size)
                .ok_or(internal("a prefix beyond the component"))?,
            lower: self
                .lower
                .get(..triangle_len(size)?)
                .ok_or(internal("a prefix beyond the triangle"))?,
        })
    }

    /// The entry `(a, b)`, `a != b`, of local positions; `None` for zero.
    fn entry(&self, a: usize, b: usize) -> Result<Option<&'a Exact>, GumError> {
        let (i, j) = if a >= b { (a, b) } else { (b, a) };
        Ok(self
            .lower
            .get(tri(i, j)?)
            .ok_or(internal("an entry beyond the triangle"))?
            .as_ref())
    }
}

/// The decision about a view, before the quantity is named.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Outcome {
    Accepted,
    /// The leading block of the view's positions `0..=witness` is not
    /// positive semidefinite (it contains a principal submatrix that is
    /// not).
    Rejected {
        witness: usize,
    },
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
    let view = View::of(component);
    let Outcome::Rejected { witness } = decide_view(view, one_eps, Some(route), work)? else {
        return Ok(Verdict::Accepted);
    };
    // The smallest failing leading block, by bisection: the block of
    // positions 0..=lo is positive semidefinite (one quantity always is),
    // the block 0..=hi is not, and whether a leading block is does not
    // increase with its size (a principal submatrix of a positive
    // semidefinite matrix is positive semidefinite).
    let (mut lo, mut hi) = (0_usize, witness);
    while hi.saturating_sub(lo) > 1 {
        let mid = lo.saturating_add(hi.saturating_sub(lo) / 2);
        route.searches = route.searches.saturating_add(1);
        match decide_view(view.prefix(mid.saturating_add(1))?, one_eps, None, work)? {
            Outcome::Accepted => lo = mid,
            Outcome::Rejected { witness } => hi = witness.min(mid),
        }
    }
    Ok(Verdict::Rejected {
        quantity: component.global(hi)?,
    })
}

/// Balls at each precision, then integers, all in one elimination order.
fn decide_view(
    view: View<'_>,
    one_eps: &Exact,
    route: Option<&mut Route>,
    work: &mut Work,
) -> Result<Outcome, GumError> {
    let order = elimination_order(view, work)?;
    let mut decided_by = None;
    for (attempt, &prec) in PRECISIONS.iter().enumerate() {
        if let Some(outcome) = by_balls(view, &order, one_eps, prec, work)? {
            decided_by = Some((attempt, outcome));
            break;
        }
    }
    let (attempt, outcome) = match decided_by {
        Some(found) => found,
        None => (PRECISIONS.len(), exactly(view, &order, one_eps, work)?),
    };
    if let Some(route) = route {
        let slot = match attempt {
            0 => &mut route.first_precision,
            1 => &mut route.second_precision,
            _ => &mut route.exact,
        };
        *slot = slot.saturating_add(1);
    }
    Ok(outcome)
}

/// The place of bit `j` of row `i` in a bit matrix of `words` words a row.
fn bit_place(i: usize, j: usize, words: usize) -> Result<(usize, u64), GumError> {
    let word = i
        .checked_mul(words)
        .and_then(|x| x.checked_add(j / 64))
        .ok_or(internal("a bit beyond usize"))?;
    let mask = 1_u64
        .checked_shl(u32::try_from(j % 64).map_err(|_| internal("a bit beyond u32"))?)
        .ok_or(internal("a bit beyond the word"))?;
    Ok((word, mask))
}

fn row_of(bits: &[u64], i: usize, words: usize) -> Result<&[u64], GumError> {
    let start = i.checked_mul(words).ok_or(internal("a row beyond usize"))?;
    let end = start
        .checked_add(words)
        .ok_or(internal("a row beyond usize"))?;
    bits.get(start..end)
        .ok_or(internal("a row beyond the bit matrix"))
}

/// The elimination order of a view: greedy minimum degree on the graph of
/// its non-zero entries, with the fill each elimination creates, keyed by
/// (size class of the row's denominators, degree, position). Rows whose
/// entries have long denominators come last, so that their size reaches
/// the fewest entries; among rows of one size class, the one that creates
/// the least fill comes first (a star loses its leaves before its hub, a
/// chain is eliminated without fill).
fn elimination_order(view: View<'_>, work: &mut Work) -> Result<Vec<usize>, GumError> {
    let size = view.size();
    let words = size.div_ceil(64);
    let cells = size
        .checked_mul(words)
        .ok_or(internal("a bit matrix beyond usize"))?;
    let mut adjacency = vec![0_u64; cells];
    let mut class = vec![0_usize; size];
    for i in 0..size {
        for j in 0..i {
            work.charge(1).at(SITE)?;
            let Some(x) = view.entry(i, j)? else {
                continue;
            };
            for (a, b) in [(i, j), (j, i)] {
                let (word, mask) = bit_place(a, b, words)?;
                let slot = adjacency
                    .get_mut(word)
                    .ok_or(internal("a bit beyond the matrix"))?;
                *slot |= mask;
                let c = class.get_mut(a).ok_or(internal("a row beyond the view"))?;
                *c = (*c).max(x.denominator().bit_length() >> SIZE_CLASS_BITS);
            }
        }
    }
    let mut alive = vec![0_u64; words];
    for i in 0..size {
        let (word, mask) = bit_place(0, i, words)?;
        let slot = alive
            .get_mut(word)
            .ok_or(internal("a bit beyond the set"))?;
        *slot |= mask;
    }
    let mut order = Vec::with_capacity(size);
    let unit = u64::try_from(words).unwrap_or(u64::MAX);
    for _ in 0..size {
        let mut best: Option<(usize, u32, usize)> = None;
        for v in 0..size {
            let (word, mask) = bit_place(0, v, words)?;
            if alive.get(word).is_none_or(|w| w & mask == 0) {
                continue;
            }
            work.charge(unit).at(SITE)?;
            let degree = row_of(&adjacency, v, words)?
                .iter()
                .zip(&alive)
                .fold(0_u32, |d, (a, b)| d.saturating_add((a & b).count_ones()));
            let key = (
                class
                    .get(v)
                    .copied()
                    .ok_or(internal("a row beyond the view"))?,
                degree,
                v,
            );
            if best.is_none_or(|b| key < b) {
                best = Some(key);
            }
        }
        let (_, _, v) = best.ok_or(internal("no quantity left to eliminate"))?;
        order.push(v);
        let (word, mask) = bit_place(0, v, words)?;
        let slot = alive
            .get_mut(word)
            .ok_or(internal("a bit beyond the set"))?;
        *slot &= !mask;
        // The neighbours of v that remain become a clique.
        let neighbours: Vec<u64> = row_of(&adjacency, v, words)?
            .iter()
            .zip(&alive)
            .map(|(a, b)| a & b)
            .collect();
        for u in 0..size {
            let (word, mask) = bit_place(0, u, words)?;
            if neighbours.get(word).is_none_or(|w| w & mask == 0) {
                continue;
            }
            work.charge(unit).at(SITE)?;
            let start = u.checked_mul(words).ok_or(internal("a row beyond usize"))?;
            for (offset, n) in neighbours.iter().enumerate() {
                let place = start
                    .checked_add(offset)
                    .ok_or(internal("a row beyond usize"))?;
                let slot = adjacency
                    .get_mut(place)
                    .ok_or(internal("a row beyond the bit matrix"))?;
                *slot |= n;
            }
            let (own, own_mask) = bit_place(u, u, words)?;
            let slot = adjacency
                .get_mut(own)
                .ok_or(internal("a bit beyond the matrix"))?;
            *slot &= !own_mask;
        }
    }
    Ok(order)
}

/// `order[k]`, checked.
fn at(order: &[usize], k: usize) -> Result<usize, GumError> {
    order
        .get(k)
        .copied()
        .ok_or(internal("a position beyond the order"))
}

fn zero_ball(prec: usize) -> Result<Ball, GumError> {
    Ball::from_parts(BigInt::zero(), BigInt::zero(), prec).at(SITE)
}

fn is_zero_ball(ball: &Ball) -> bool {
    ball.mid().is_zero() && ball.rad().is_zero()
}

/// LDLᵀ on balls in the given order; `None` when a pivot's ball contains
/// zero.
fn by_balls(
    view: View<'_>,
    order: &[usize],
    one_eps: &Exact,
    prec: usize,
    work: &mut Work,
) -> Result<Option<Outcome>, GumError> {
    let size = view.size();
    let diagonal = Ball::exact(one_eps, prec, work).at(SITE)?;
    let mut a: Vec<Ball> = Vec::with_capacity(view.lower.len());
    for t in 0..size {
        for u in 0..=t {
            let value = if t == u {
                diagonal.clone()
            } else {
                match view.entry(at(order, t)?, at(order, u)?)? {
                    Some(x) => Ball::exact(x, prec, work).at(SITE)?,
                    None => zero_ball(prec)?,
                }
            };
            a.push(value);
        }
    }
    let mut prec = prec;
    let mut reach = 0_usize;
    for k in 0..size {
        reach = reach.max(at(order, k)?);
        let mut pivot = a
            .get(tri(k, k)?)
            .cloned()
            .ok_or(internal("a pivot beyond the triangle"))?;
        if pivot.is_negative(work).at(SITE)? {
            return Ok(Some(Outcome::Rejected { witness: reach }));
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
    Ok(Some(Outcome::Accepted))
}

/// A fraction in lowest terms with a positive denominator, for the
/// integer route: its parts may grow to `real::work::MAX_INTERNAL_BITS`
/// (2^18 bits), the cap of the number layer's intermediate integers, where
/// an [`Exact`] stops at 2^14. The entries of the matrix are exact values;
/// the Schur complements built from them may be longer (see the bound in
/// the module documentation), and are never part of a result.
#[derive(Clone, Debug)]
struct Frac {
    num: BigInt,
    den: BigInt,
}

impl Frac {
    fn of(x: &Exact) -> Frac {
        Frac {
            num: x.numerator().clone(),
            den: x.denominator().clone(),
        }
    }

    fn is_zero(&self) -> bool {
        self.num.is_zero()
    }

    fn is_negative(&self) -> bool {
        self.num.is_negative()
    }

    /// `(a/b)·(c/d)` with the cross gcds first, so that the product needs
    /// no further reduction. `d` may be negative (a quotient); the sign is
    /// moved to the numerator.
    fn product(
        a: &BigInt,
        b: &BigInt,
        c: &BigInt,
        d: &BigInt,
        work: &mut Work,
    ) -> Result<Frac, GumError> {
        if a.is_zero() || c.is_zero() {
            return Ok(Frac {
                num: BigInt::zero(),
                den: BigInt::one(),
            });
        }
        let g1 = int::gcd(a, d, work).at(SITE)?;
        let g2 = int::gcd(c, b, work).at(SITE)?;
        let num = int::mul(
            &int::div(a, &g1, work).at(SITE)?,
            &int::div(c, &g2, work).at(SITE)?,
            work,
        )
        .at(SITE)?;
        let den = int::mul(
            &int::div(b, &g2, work).at(SITE)?,
            &int::div(d, &g1, work).at(SITE)?,
            work,
        )
        .at(SITE)?;
        Ok(if den.is_negative() {
            Frac {
                num: num.negated(),
                den: den.negated(),
            }
        } else {
            Frac { num, den }
        })
    }

    fn mul(&self, other: &Frac, work: &mut Work) -> Result<Frac, GumError> {
        Frac::product(&self.num, &self.den, &other.num, &other.den, work)
    }

    /// `self / other`, `other` not zero.
    fn div(&self, other: &Frac, work: &mut Work) -> Result<Frac, GumError> {
        if other.is_zero() {
            return Err(internal("a division by a zero pivot"));
        }
        Frac::product(&self.num, &self.den, &other.den, &other.num, work)
    }

    /// `a/b − c/d` by Henrici's method (Knuth, TAOCP 4.5.1): with `g =
    /// gcd(b, d)`, `t = a·(d/g) − c·(b/g)` and `g₂ = gcd(t, g)`, the result
    /// is `(t/g₂) / ((b/g)·(d/g₂))` in lowest terms. The gcds are taken on
    /// `b, d` and on `g`, not on the full cross products: the denominators
    /// of a Schur complement share the long factor of the leading minor.
    fn sub(&self, other: &Frac, work: &mut Work) -> Result<Frac, GumError> {
        let (a, b, c, d) = (&self.num, &self.den, &other.num, &other.den);
        let g = int::gcd(b, d, work).at(SITE)?;
        if g.is_one() {
            let left = int::mul(a, d, work).at(SITE)?;
            let right = int::mul(c, b, work).at(SITE)?;
            return Ok(Frac {
                num: int::sub(&left, &right, work).at(SITE)?,
                den: int::mul(b, d, work).at(SITE)?,
            });
        }
        let b1 = int::div(b, &g, work).at(SITE)?;
        let d1 = int::div(d, &g, work).at(SITE)?;
        let left = int::mul(a, &d1, work).at(SITE)?;
        let right = int::mul(c, &b1, work).at(SITE)?;
        let t = int::sub(&left, &right, work).at(SITE)?;
        if t.is_zero() {
            return Ok(Frac {
                num: t,
                den: BigInt::one(),
            });
        }
        let g2 = int::gcd(&t, &g, work).at(SITE)?;
        let (num, d2) = if g2.is_one() {
            (t, d.clone())
        } else {
            (
                int::div(&t, &g2, work).at(SITE)?,
                int::div(d, &g2, work).at(SITE)?,
            )
        };
        Ok(Frac {
            num,
            den: int::mul(&b1, &d2, work).at(SITE)?,
        })
    }

    fn neg(&self) -> Frac {
        Frac {
            num: self.num.negated(),
            den: self.den.clone(),
        }
    }
}

/// LDLᵀ of `R + ε·I` on exact fractions in the given order, zero pivots
/// handled; only the non-zero entries of each pivot's column are touched.
fn exactly(
    view: View<'_>,
    order: &[usize],
    one_eps: &Exact,
    work: &mut Work,
) -> Result<Outcome, GumError> {
    let size = view.size();
    let mut c: Vec<Option<Frac>> = Vec::with_capacity(view.lower.len());
    for t in 0..size {
        for u in 0..=t {
            work.charge(1).at(SITE)?;
            c.push(if t == u {
                Some(Frac::of(one_eps))
            } else {
                view.entry(at(order, t)?, at(order, u)?)?.map(Frac::of)
            });
        }
    }
    let get = |c: &[Option<Frac>], i: usize, j: usize| -> Result<Option<Frac>, GumError> {
        Ok(c.get(tri(i, j)?)
            .ok_or(internal("an entry beyond the triangle"))?
            .clone())
    };
    let mut reach = 0_usize;
    for k in 0..size {
        reach = reach.max(at(order, k)?);
        let pivot = get(&c, k, k)?;
        if pivot.as_ref().is_some_and(Frac::is_negative) {
            return Ok(Outcome::Rejected { witness: reach });
        }
        let mut column: Vec<(usize, Frac)> = Vec::new();
        for i in k.saturating_add(1)..size {
            work.charge(1).at(SITE)?;
            if let Some(x) = get(&c, i, k)? {
                column.push((i, x));
            }
        }
        let Some(pivot) = pivot.filter(|p| !p.is_zero()) else {
            // A zero pivot: the column must be zero; otherwise the principal
            // submatrix of the positions eliminated so far, k and i is not
            // positive semidefinite (its Schur complement holds [[0, c],
            // [c, ·]]), and the smallest such i gives the smallest bound.
            let mut first: Option<usize> = None;
            for (i, _) in &column {
                let global = at(order, *i)?;
                first = Some(first.map_or(global, |f| f.min(global)));
            }
            if let Some(i) = first {
                return Ok(Outcome::Rejected {
                    witness: reach.max(i),
                });
            }
            continue;
        };
        let mut multipliers = Vec::with_capacity(column.len());
        for (_, x) in &column {
            multipliers.push(x.div(&pivot, work)?);
        }
        // c_ij -= l_ik · c_jk for k < j <= i, both non-zero in column k.
        for (s, ((i, _), l)) in column.iter().zip(&multipliers).enumerate() {
            for (j, cjk) in column.iter().take(s.saturating_add(1)) {
                let product = l.mul(cjk, work)?;
                let slot = c
                    .get_mut(tri(*i, *j)?)
                    .ok_or(internal("an entry beyond the triangle"))?;
                let updated = match slot.as_ref() {
                    Some(value) => value.sub(&product, work)?,
                    None => product.neg(),
                };
                *slot = if updated.is_zero() {
                    None
                } else {
                    Some(updated)
                };
            }
        }
    }
    Ok(Outcome::Accepted)
}
