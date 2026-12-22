//! The second-order assessment of GUM Amendment 1:2026 (SPEC.md, section 6),
//! in binary64, by Taylor-mode automatic differentiation; correlated inputs
//! as jointly normal, whitened by the Cholesky factor of their covariance
//! matrix (`whiten.rs`).
//!
//! ```text
//! jet           truncated bivariate Taylor polynomials of degree 3 and their arithmetic
//! coefficients  the Taylor coefficients of each elementary function at a point
//! scalar        the model's operations on numbers (the semantics of mc)
//! program       the formula as a flat program; what each node depends on
//! passes        the model on jets, one pass per pair of active inputs
//! summation     compensated summation
//! text          a double as decimal text to a stated number of significant digits
//! certify       the proved error of each call of an elementary function
//! whiten        correlated inputs as independent directions
//! error         the error and reason types
//! ```
//!
//! ## What it computes
//!
//! For `Y = f(X_1, ..., X_N)` with independent inputs of estimates `x_i` and
//! standard uncertainties `u_i`, and with the derivatives of `f` at `x`
//! written `f_i`, `f_ij`, `f_ijk`:
//!
//! ```text
//! y2 - y  = (1/2) sum_i f_ii u_i^2
//! u2^2    = sum_i f_i^2 u_i^2
//!         + sum_i [ (1/4) f_ii^2 (k_i - 1) + (k_i/3) f_i f_iii ] u_i^4
//!         + sum_{i != j} [ (1/2) f_ij^2 + f_i f_ijj ] u_i^2 u_j^2
//! ```
//!
//! where `k_i` is the kurtosis of input `i` (its fourth central moment over
//! `u_i^4`: 3 for a normal input, 9/5 for a rectangular one, 6/5 for a
//! triangular one, 3/2 for an arcsine one). With `k_i = 3` the second line
//! is `(1/2) f_ii^2 + f_i f_iii`, the `i = j` terms of the double sum of the
//! note to GUM 5.1.2, and the whole is the formula of that note and of
//! Amendment 1 (4.1.4, note 1, and H.1.7). The standard uncertainty is `u2`,
//! absent when `u2^2 < 0`; the relative increase is `u2/u_c - 1`, absent when
//! `u_c = 0` or `u2^2 < 0`, with `u_c^2 = sum_i f_i^2 u_i^2` the first-order
//! variance.
//!
//! ## Derivation (independent inputs, zero odd central moments, kurtosis `k_i`)
//!
//! Let `d_i = X_i - x_i`: independent, `E d_i = 0`, `E d_i^2 = u_i^2`,
//! `E d_i^4 = k_i u_i^4`, and every odd central moment zero (a symmetric
//! distribution: normal, rectangular, triangular, arcsine all qualify). Write
//! `Y - y = A + B + C + D4 + ...` by the Taylor series, with
//!
//! ```text
//! A = sum_i f_i d_i              (order 1 in the d)
//! B = (1/2) sum_ij f_ij d_i d_j  (order 2)
//! C = (1/6) sum_ijl f_ijl d_i d_j d_l  (order 3)
//! ```
//!
//! *Estimate.* `E A = 0`; `E B = (1/2) sum_i f_ii u_i^2` (cross terms have a
//! zero factor `E d_i`); `E C = (1/6) sum_i f_iii E d_i^3 = 0`; the next term,
//! `E D4`, is of order `u^4`. So `y2 - y = (1/2) sum_i f_ii u_i^2` and the
//! error is of order `u^4`.
//!
//! *Variance.* `Var Y = E[(A + B + C + ...)^2] - (E B + ...)^2`. By order in
//! `u` (a product of `m` of the `d` has an expectation of order `u^m`, and an
//! odd `m` vanishes since every factor must then occur at least twice and some
//! odd central moment would be needed):
//!
//! * order 2: `E A^2 = sum_i f_i^2 u_i^2` (the cross terms have a factor
//!   `E d_i E d_j`), which is `u_c^2`;
//! * order 3: `2 E[A B]` and 0: three `d` factors, zero;
//! * order 4: `E B^2 - (E B)^2 + 2 E[A C]`.
//!
//! `Var B`: write `2B = D + O` with `D = sum_i f_ii d_i^2` and
//! `O = 2 sum_{i<j} f_ij d_i d_j`. `Var D = sum_i f_ii^2 (E d_i^4 - u_i^4) =
//! sum_i f_ii^2 (k_i - 1) u_i^4`; `Var O = 4 sum_{i<j} f_ij^2 u_i^2 u_j^2`
//! (the products `d_i d_j` of different pairs are uncorrelated, and each has
//! variance `u_i^2 u_j^2`); `Cov(D, O) = 0` (a term `E[d_i^2 d_k d_l]` with
//! `k != l` has a factor that occurs once). So
//!
//! ```text
//! Var B = (1/4) sum_i f_ii^2 (k_i - 1) u_i^4 + (1/2) sum_{i != j} f_ij^2 u_i^2 u_j^2.
//! ```
//!
//! `E[A C] = (1/6) sum_k sum_ijl f_k f_ijl E[d_k d_i d_j d_l]`. The fourth
//! moment of independent zero-mean variables is nonzero only if the four
//! indices are all equal (`k_k u_k^4`) or form two different equal pairs
//! (`u^2 u^2`). With `i = j = l = k` the term is `f_k f_kkk k_k u_k^4`. With
//! `k` equal to one of `i, j, l` (three choices, all giving the same term
//! because `f_ijl` is symmetric) and the other two equal to each other and
//! different from `k` (`= m`): `3 f_k f_kmm u_k^2 u_m^2`. So
//!
//! ```text
//! 2 E[A C] = (1/3) sum_k k_k f_k f_kkk u_k^4 + sum_{k != m} f_k f_kmm u_k^2 u_m^2.
//! ```
//!
//! Adding `Var B` and `2 E[A C]` gives the formula above. The terms left out
//! are of order `u^6` (`E C^2`, `2 E[A D5]`, `2 E[B D4] - 2 E B E D4`; the
//! order-5 products `E[A D4]`, `E[B C]` vanish with the odd moments). For
//! `k_i = 3` the diagonal coefficients are `(1/2) f_ii^2` and `f_i f_iii`, so
//! the formula is the one printed in the Amendment. It was also checked
//! symbolically for a rectangular input (`k = 9/5`): `reference.py` computes
//! the exact variance of polynomial models of mixed normal and rectangular
//! inputs from their exact moments and compares its `u^4` coefficient with
//! the formula (see `Validation` below).
//!
//! ## How the derivatives are found
//!
//! With `X_i = x_i + u_i s` and `X_j = x_j + u_j t`, the Taylor polynomial of
//! `f` in `(s, t)` has the *scaled* derivatives as coefficients
//! (`c10 = f_i u_i`, `c20 = f_ii u_i^2 / 2`, `c30 = f_iii u_i^3 / 6`,
//! `c11 = f_ij u_i u_j`, `c21 = f_iij u_i^2 u_j / 2`,
//! `c12 = f_ijj u_i u_j^2 / 2`, see `passes.rs`), and in them the result is
//!
//! ```text
//! y2 - y  = sum_i c20_i
//! u_c^2   = sum_i c10_i^2
//! u2^2 - u_c^2 = sum_i [ (k_i - 1) c20_i^2 + 2 k_i c10_i c30_i ]
//!              + sum_{i<j} [ c11^2 + 2 c10_i c12 + 2 c10_j c21 ]
//! ```
//!
//! (the products `u_i^2 u_j^2` never form, so the extremes of scale cannot
//! underflow them). The polynomial is propagated through the formula by the
//! arithmetic of `jet.rs`; there are no finite differences and no symbolic
//! tree. Inputs that are not included, have a zero standard uncertainty, or
//! are not in the formula are constants and cost nothing; so is every node of
//! the formula that depends on neither input of a pass.
//!
//! The increment `u2^2 - u_c^2` is summed directly (compensated), so the
//! relative increase `(u2 - u_c)/u_c = r / (1 + sqrt(1 + r))` with
//! `r = (u2^2 - u_c^2)/u_c^2` keeps its digits when the increase is small.
//!
//! ## How well the figures are known
//!
//! Every number of the assessment is computed together with a bound on its
//! error: a running error analysis through the run at the estimates, the
//! tables of the functions, the passes and the sums (`bounded.rs` has the
//! rules and why they hold, `jet.rs`, `coefficients.rs`, `program.rs` and
//! `summation.rs` how they are applied). The error bounded is the distance
//! to what exact arithmetic would give at the exact inputs: the estimates and
//! standard uncertainties are taken as the doubles nearest to their exact
//! values (half a unit in the last place each), the literals of the formula
//! likewise unless they are exact, the kurtoses likewise, `u_c^2` from
//! [`Options::first_order_variance`] likewise (the nearest double of the
//! exact first-order variance), and each call of an elementary function
//! within the distance to its exact value that the exact layer proves for
//! that call (`certify.rs`: no accuracy is assumed of any function). The
//! figures are therefore enclosures: each exact figure lies within its bound
//! of the computed one. The figures leave with their bounds
//! ([`Bounds`]); [`bounded_text`] writes a figure no finer than its bound
//! allows. When the bound on the relative increase exceeds
//! [`RATIO_BOUND_LIMIT`] (times the ratio when the ratio is above one), or the bound on the shift exceeds
//! [`SHIFT_BOUND_FRACTION`] of the larger of `u_c` and `sqrt|u2^2|` (when
//! that is not zero), or a bound is
//! not finite, or `u2^2` is negative by less than its bound (its sign is
//! undecided), the figures cannot support a judgement and the assessment is
//! [`Outcome::Unavailable`] with [`Reason::Precision`].
//!
//! ## What is refused, what is unavailable, what is reported
//!
//! * The caller names the quantities to leave out (an explicit sensitivity, or
//!   inside a function without a derivative). They are constants here and the
//!   assessment lists them. A function without a derivative (`abs`, `floor`,
//!   `ceil`, `round`, `min`, `max`, `if_zero`, `student_t_inverse_2t`) is
//!   evaluated as a constant when it depends on no active input; when it does,
//!   the request is an error ([`SecondOrderError::NonSmooth`]).
//! * A formula undefined at the estimates, or a value or a derivative that is
//!   not finite, is not an error: the assessment is [`Outcome::Unavailable`]
//!   with its [`Reason`]. There is no NaN and no infinity in any result.
//! * An input is *near the domain edge* when the model, with the other inputs
//!   at their estimates, is undefined or not finite at `x_i + t u_i` for
//!   `t` in [`EDGE_OFFSETS`] (SPEC section 6 names `t = -1, +1`; the two
//!   half-way points also find a hole in the domain narrower than `u_i`).
//!
//! ## Work
//!
//! The work of an assessment is counted before it is done, as one unit per
//! node per scalar pass (a pass of the compiled program on the estimates, one
//! at each of the `4 A` shifted points of the domain check) and
//! [`JET_PASS_UNITS`] (4) per node per pass on jets (one per pair of active
//! inputs, or one for a single input): `nodes * (1 + 4 A + 4 P)` with `A` the
//! number of active inputs and `P = A (A - 1) / 2` for `A >= 2`, 1 for
//! `A = 1`, 0 for none. A request whose work exceeds [`Options::work_limit`]
//! is refused before any pass. The charge is the cost of the dense case; the
//! passes themselves skip the nodes that do not depend on the pair.
//!
//! ### What it costs
//!
//! Measured with `probe/` (release build, one core; `wasm32-wasip1` under
//! Node 26 in brackets), one assessment of, before the bounds and with them:
//!
//! | model | nodes | inputs | work charged | time without bounds | time with bounds |
//! | --- | --- | --- | --- | --- | --- |
//! | typical, `(a b + c/d) exp(e/10) + sin(a) b` | 17 | 5 | 1 037 | 9 us (14 us) | 21 us (30 us) |
//! | default limits: `sqrt` of a balanced sum | 512 | 256 | 67 371 520 | 142 ms (182 ms) | 146 ms (170 ms) |
//! | default limits, dense: a product chain | 511 | 256 | 67 239 935 | 194 ms (264 ms) | 643 ms (973 ms) |
//! | ceiling: `log` of a sum of 2 499 products | 9 996 | 256 | 1 315 323 660 | 2.8 s (3.6 s) | 2.9 s (3.4 s) |
//! | ceiling, dense: eleven nested chains `p x_a + x_b` | 9 921 | 256 | 1 305 454 785 | 4.1 s (6.1 s) | 13.8 s (19.7 s) |
//! | ceiling, `atan` chains (a composition per node) | 9 687 | 256 | 1 274 663 895 | 5.6 s (6.9 s) | 28.8 s (23.5 s) |
//!
//! The bounds cost little where the passes skip most nodes and three to five
//! times the plain arithmetic where every node of a pass is a product or a
//! composition of two varying jets: a coefficient's bound takes about as many
//! operations again as its value (`dot`), and the jets are twice the size.
//! That is 2 to 23 ns per unit charged, natively and in WebAssembly.
//! [`DEFAULT_WORK_LIMIT`] (80 million) admits the default-limit model, at
//! most two thirds of a second natively and one second in WebAssembly; the
//! ceiling models need a limit of 1.32 billion.
//!
//! ## Validation
//!
//! `reference.py` (sympy and mpmath, 50 digits) writes the tables the tests
//! read: the Taylor coefficients of every function at many points, 420 random
//! models with every derivative `f_i f_ii f_iii f_ij f_iij f_ijj` and the two
//! results, 2 301 text rounding cases (including exact half-way doubles and
//! their neighbours), and it runs the exact-moment check of the kurtosis
//! formula (60 polynomial models of normal, rectangular, triangular and
//! arcsine inputs). The tests also hold the published examples (GUM H.1.7,
//! JCGM 101 Table 8 and F.1), the agreement with `mc` at 10^6 trials, and
//! a fuzzer (`cargo test --release -- --ignored fuzz_million`); `probe/`
//! checks the bits natively against `wasm32-wasip1`.

mod bounded;
mod certify;
mod coefficients;
mod error;
mod jet;
mod passes;
mod program;
mod scalar;
mod summation;
mod text;
mod whiten;

use crate::binary64;
use crate::tree::FormulaTree;

use passes::{Coefficients, Direction, Passes, build_tables};
use program::Program;
use summation::Sum;

pub use bounded::Bounded;
pub use certify::{Certified, Certify, ExactCertificates, Uncertified};
pub use error::{Fail, Reason, SecondOrderError};
pub use jet::Jet;
pub use program::MAX_NODES;
pub use text::{
    PLAIN_INTEGER_DIGITS, SIGNIFICANT_DIGITS, bounded_text, quantum_at_or_above, resolution_text,
    significant_text, six_significant_digits,
};

/// The kurtosis of a normal input: its fourth central moment over `u^4`.
pub const NORMAL_KURTOSIS: f64 = 3.0;
/// The kurtosis of a rectangular input.
pub const RECTANGULAR_KURTOSIS: f64 = 1.8;
/// The kurtosis of a triangular input.
pub const TRIANGULAR_KURTOSIS: f64 = 2.4;
/// The kurtosis of an arcsine (U-shaped) input.
pub const ARCSINE_KURTOSIS: f64 = 1.5;

/// The most inputs (SPEC section 10).
pub const MAX_INPUTS: usize = 256;

/// The relative increase of the standard uncertainty above which the
/// second-order terms are significant: 5 %, the most EA-4/02 (6.3) lets
/// rounding take from an uncertainty (SPEC section 6).
pub const SIGNIFICANCE_THRESHOLD: f64 = 0.05;

/// The most the bound on `u2/u_c - 1` may be for the assessment to be
/// reported (SPEC section 6): a millionth, of the ratio itself when it is
/// above one (a model whose second-order terms multiply `u_c` many times
/// over is judged by the ratio's own digits, not by its millionths).
pub const RATIO_BOUND_LIMIT: f64 = 1.0e-6;

/// The most the bound on `y2 - y` may be, as a fraction of the larger of
/// `u_c` and `u2`, for the assessment to be reported (SPEC section 6): a
/// thousandth.
pub const SHIFT_BOUND_FRACTION: f64 = 1.0e-3;

/// The work of one node in one pass on jets, in units of one node in one
/// scalar pass: a jet operation carries ten coefficients and their bounds.
pub const JET_PASS_UNITS: u64 = 4;

/// The work, in units of one node in one scalar pass, an assessment may do by
/// default: the model of the default limits (512 nodes, 256 inputs) needs
/// 67 million.
pub const DEFAULT_WORK_LIMIT: u64 = 80_000_000;

/// Where, in units of the standard uncertainty, the domain check evaluates
/// the model around an estimate.
pub const EDGE_OFFSETS: [f64; 4] = [-1.0, -0.5, 0.5, 1.0];

/// Whether a relative increase of the standard uncertainty is significant:
/// the second-order terms raise `u_c` by more than [`SIGNIFICANCE_THRESHOLD`].
#[must_use]
pub fn is_significant(relative_increase: f64) -> bool {
    relative_increase > SIGNIFICANCE_THRESHOLD
}

/// One input quantity.
#[derive(Clone, Debug, PartialEq)]
pub struct Input {
    pub symbol: String,
    pub estimate: f64,
    pub standard_uncertainty: f64,
    /// The fourth central moment over `u^4`: at least 1; 3 for a normal input.
    pub kurtosis: f64,
    /// Whether the input takes part. A quantity with an explicit sensitivity,
    /// or inside a function without a derivative, is passed as not included:
    /// it is a constant here and is listed as left out.
    pub included: bool,
    /// A bound on the distance from `estimate` to the exact estimate; `None`
    /// for half a unit in its last place (the double nearest to a decimal).
    pub estimate_bound: Option<f64>,
    /// A bound on the distance from `standard_uncertainty` to the exact one;
    /// `None` for half a unit in its last place.
    pub uncertainty_bound: Option<f64>,
}

impl Input {
    /// A normal input, included.
    #[must_use]
    pub fn normal(symbol: &str, estimate: f64, standard_uncertainty: f64) -> Input {
        Input {
            symbol: symbol.to_owned(),
            estimate,
            standard_uncertainty,
            kurtosis: NORMAL_KURTOSIS,
            included: true,
            estimate_bound: None,
            uncertainty_bound: None,
        }
    }

    /// The same input, left out.
    #[must_use]
    pub fn left_out(mut self) -> Input {
        self.included = false;
        self
    }

    /// The same input with another kurtosis.
    #[must_use]
    pub fn with_kurtosis(mut self, kurtosis: f64) -> Input {
        self.kurtosis = kurtosis;
        self
    }
}

/// Inputs joined by relationships: their positions in the input list (in
/// increasing order) and their covariance matrix row by row, each entry the
/// double nearest to the exact covariance (the variance on the diagonal)
/// with a bound on its distance to it. The assessment takes them as jointly
/// normal (`whiten.rs`); a member that is not active (left out, of zero
/// uncertainty, or not read by the formula) is dropped with its row and
/// column.
#[derive(Clone, Debug, PartialEq)]
pub struct Group {
    pub members: Vec<usize>,
    pub covariance: Vec<Bounded>,
}

/// How an assessment is made.
#[derive(Clone, Debug, PartialEq)]
pub struct Options {
    /// The most work an assessment may need (see the module documentation).
    pub work_limit: u64,
    /// The first-order variance the left-out quantities contribute (their
    /// explicit sensitivities times their standard uncertainties, squared and
    /// summed): it is part of `u_c^2` and so of `u2^2`, and not differentiated.
    /// Taken as the double nearest to the exact one.
    pub left_out_variance: f64,
    /// The first-order variance `u_c^2`, when the caller has it from an exact
    /// calculation (the GUM result of SPEC 4.3), as the double nearest to it
    /// (its bound is half a unit in the last place): it then replaces the binary64
    /// sum `sum_i c10_i^2 + left_out_variance`, so that `u2^2 = u_c^2 +
    /// increment` holds with the certificate's `u_c^2`, and the relative
    /// increase is formed from it. Only the increment is binary64. Without it
    /// a quantity that the formula cancels symbolically (`x2/(x1 x2 x1)`)
    /// leaves rounding noise in its `c10` that reaches the fourth digit of
    /// `u_c^2`, and a zero `u_c^2` becomes a tiny positive one.
    pub first_order_variance: Option<f64>,
    /// The groups of correlated inputs (none: every input independent).
    pub groups: Vec<Group>,
}

impl Default for Options {
    fn default() -> Options {
        Options {
            work_limit: DEFAULT_WORK_LIMIT,
            left_out_variance: 0.0,
            first_order_variance: None,
            groups: Vec::new(),
        }
    }
}

/// The numbers of an assessment.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SecondOrder {
    /// `y2 - y`.
    pub estimate_shift: f64,
    /// `u_c^2`: [`Options::first_order_variance`] when given, else the
    /// first-order variance of the included inputs plus
    /// [`Options::left_out_variance`].
    pub first_order_variance: f64,
    /// `u2^2 - u_c^2`, summed directly.
    pub variance_increment: f64,
    /// `u2^2`.
    pub variance: f64,
    /// `u2`; `None` when `u2^2 < 0`.
    pub standard_uncertainty: Option<f64>,
    /// `u2 / u_c - 1`; `None` when `u_c = 0` or `u2^2 < 0`.
    pub relative_increase: Option<f64>,
    /// The bounds on the errors of these numbers.
    pub bounds: Bounds,
}

/// Bounds on the errors of the numbers of an assessment: each is at least
/// the distance between the computed number and the exact one (see the
/// module documentation).
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Bounds {
    pub estimate_shift: f64,
    pub first_order_variance: f64,
    pub variance_increment: f64,
    pub variance: f64,
    /// Zero when there is no standard uncertainty.
    pub standard_uncertainty: f64,
    /// Zero when there is no relative increase.
    pub relative_increase: f64,
}

impl Bounds {
    fn all(&self) -> [f64; 6] {
        [
            self.estimate_shift,
            self.first_order_variance,
            self.variance_increment,
            self.variance,
            self.standard_uncertainty,
            self.relative_increase,
        ]
    }
}

impl SecondOrder {
    /// Whether the second-order terms are significant (see [`is_significant`]).
    #[must_use]
    pub fn is_significant(&self) -> bool {
        self.relative_increase.is_some_and(is_significant)
    }
}

/// What the assessment could and could not do.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Outcome {
    Available(SecondOrder),
    Unavailable(Reason),
}

/// The result of [`assess`].
#[derive(Clone, Debug, PartialEq)]
pub struct Assessment {
    /// The symbols of the inputs passed as not included, in input order.
    pub left_out: Vec<String>,
    /// The symbols of the included inputs near the domain edge, in input
    /// order. Empty when the formula is undefined at the estimates.
    pub near_domain_edge: Vec<String>,
    pub outcome: Outcome,
    /// The work charged for the request (see the module documentation), in
    /// units of one node in one pass.
    pub work: u64,
    /// The value of the model at the estimates, in binary64; `None` when it
    /// could not be computed there.
    pub value: Option<f64>,
    /// The first-order terms `c10 = f_i u_i` (their computed values) of the included inputs with a
    /// standard uncertainty that the formula reads, by symbol, in input
    /// order; empty when the passes did not run. With [`Assessment::value`]
    /// they are what a caller that has the exact result compares with it
    /// before believing the binary64 assessment (SPEC 6).
    pub first_order_terms: Vec<(String, f64)>,
    /// The numbers the passes computed, with their bounds, whether or not
    /// they were precise enough to report (the outcome says that); `None`
    /// when they could not be computed.
    pub computed: Option<SecondOrder>,
}

impl Assessment {
    /// The numbers, when they could be computed.
    #[must_use]
    pub fn second_order(&self) -> Option<&SecondOrder> {
        match &self.outcome {
            Outcome::Available(numbers) => Some(numbers),
            Outcome::Unavailable(_) => None,
        }
    }

    /// Why they could not.
    #[must_use]
    pub fn unavailable(&self) -> Option<Reason> {
        match self.outcome {
            Outcome::Available(_) => None,
            Outcome::Unavailable(reason) => Some(reason),
        }
    }
}

fn units(value: usize) -> Result<u64, SecondOrderError> {
    u64::try_from(value).map_err(|_| SecondOrderError::Internal {
        what: "a count does not fit in 64 bits",
    })
}

/// The work of an assessment of a program of `nodes` nodes with `active`
/// active inputs (see the module documentation).
///
/// # Errors
/// Only if the count does not fit in 64 bits (never in practice).
pub fn work_needed(nodes: usize, active: usize) -> Result<u64, SecondOrderError> {
    let overflow = SecondOrderError::Internal {
        what: "the work does not fit in 64 bits",
    };
    let nodes = units(nodes)?;
    let active = units(active)?;
    let jet_passes = match active {
        0 => 0,
        1 => 1,
        _ => {
            active
                .checked_mul(active.checked_sub(1).ok_or(overflow.clone())?)
                .ok_or(overflow.clone())?
                / 2
        }
    };
    let passes = active
        .checked_mul(4)
        .and_then(|shifted| shifted.checked_add(1))
        .and_then(|scalar| {
            jet_passes
                .checked_mul(JET_PASS_UNITS)
                .and_then(|jets| scalar.checked_add(jets))
        })
        .ok_or(overflow.clone())?;
    nodes.checked_mul(passes).ok_or(overflow)
}

fn validate(inputs: &[Input], options: &Options) -> Result<(), SecondOrderError> {
    if !(options.left_out_variance.is_finite() && options.left_out_variance >= 0.0) {
        return Err(SecondOrderError::InvalidOptions {
            reason: "the left-out variance is not a finite non-negative number",
        });
    }
    if let Some(variance) = options.first_order_variance
        && !(variance.is_finite() && variance >= 0.0)
    {
        return Err(SecondOrderError::InvalidOptions {
            reason: "the first-order variance is not a finite non-negative number",
        });
    }
    if inputs.len() > MAX_INPUTS {
        return Err(SecondOrderError::TooManyInputs {
            count: inputs.len(),
            maximum: MAX_INPUTS,
        });
    }
    for (position, input) in inputs.iter().enumerate() {
        let invalid = |reason: &'static str| SecondOrderError::InvalidInput {
            symbol: input.symbol.clone(),
            reason,
        };
        if !input.estimate.is_finite() {
            return Err(invalid("the estimate is not a finite number"));
        }
        if !(input.standard_uncertainty.is_finite() && input.standard_uncertainty >= 0.0) {
            return Err(invalid(
                "the standard uncertainty is not a finite non-negative number",
            ));
        }
        let bad_bound = |bound: Option<f64>| bound.is_some_and(|b| !(b.is_finite() && b >= 0.0));
        if bad_bound(input.estimate_bound) || bad_bound(input.uncertainty_bound) {
            return Err(invalid("a bound is not a finite non-negative number"));
        }
        if !(input.kurtosis.is_finite() && input.kurtosis >= 1.0) {
            return Err(invalid("the kurtosis is not a finite number of at least 1"));
        }
        if inputs
            .iter()
            .skip(position.saturating_add(1))
            .any(|other| other.symbol == input.symbol)
        {
            return Err(SecondOrderError::DuplicateSymbol {
                name: input.symbol.clone(),
            });
        }
    }
    Ok(())
}

fn near_domain_edge(
    program: &Program,
    inputs: &[Input],
    active: &[usize],
    values: &mut Vec<f64>,
) -> Result<Vec<String>, SecondOrderError> {
    let mut point: Vec<f64> = inputs.iter().map(|input| input.estimate).collect();
    let mut near = Vec::new();
    for &position in active {
        let input = inputs.get(position).ok_or(SecondOrderError::Internal {
            what: "an active input is missing",
        })?;
        let mut listed = false;
        for offset in EDGE_OFFSETS {
            if let Some(slot) = point.get_mut(position) {
                *slot = input.estimate + offset * input.standard_uncertainty;
            }
            match program.run(&point, values) {
                Ok(_) => {}
                Err(Fail::Unavailable(_)) => {
                    listed = true;
                    break;
                }
                Err(Fail::Internal(what)) => return Err(SecondOrderError::Internal { what }),
                Err(Fail::WorkSpent) => return Err(SecondOrderError::BudgetSpent),
            }
        }
        if let Some(slot) = point.get_mut(position) {
            *slot = input.estimate;
        }
        if listed {
            near.push(input.symbol.clone());
        }
    }
    Ok(near)
}

fn checked(value: Bounded) -> Result<Bounded, Fail> {
    if value.value.is_finite() {
        Ok(Bounded {
            value: value.value + 0.0,
            bound: value.bound,
        })
    } else {
        Err(Fail::Unavailable(Reason::Overflow))
    }
}

fn combine(
    coefficients: &Coefficients,
    directions: &[Direction],
    options: &Options,
) -> Result<SecondOrder, Fail> {
    let missing = Fail::Internal("a direction is missing");
    let one = Bounded::exact(1.0);
    let mut first = Sum::default();
    let mut shift = Sum::default();
    let mut increment = Sum::default();
    for (position, direction) in directions.iter().enumerate() {
        let kurtosis = Bounded::rounded(direction.kurtosis);
        let c10 = *coefficients.c10.get(position).ok_or(missing)?;
        let c20 = *coefficients.c20.get(position).ok_or(missing)?;
        let c30 = *coefficients.c30.get(position).ok_or(missing)?;
        first.add(c10.times(c10));
        shift.add(c20);
        increment.add(kurtosis.minus(one).times(c20.times(c20)));
        increment.add(kurtosis.times_exact(2.0).times(c10.times(c30)));
    }
    for pair in &coefficients.pairs {
        let c10_a = *coefficients.c10.get(pair.a).ok_or(missing)?;
        let c10_b = *coefficients.c10.get(pair.b).ok_or(missing)?;
        increment.add(pair.c11.times(pair.c11));
        increment.add(c10_a.times(pair.c12).times_exact(2.0));
        increment.add(c10_b.times(pair.c21).times_exact(2.0));
    }
    let estimate_shift = checked(shift.total())?;
    let first_order_variance = match options.first_order_variance {
        Some(given) => checked(Bounded::rounded(given))?,
        None => checked(
            first
                .total()
                .plus(Bounded::rounded(options.left_out_variance)),
        )?,
    };
    let variance_increment = checked(increment.total())?;
    let variance = checked(first_order_variance.plus(variance_increment))?;
    let (standard_uncertainty, relative_increase) = if variance.value < 0.0 {
        (None, None)
    } else {
        let second = variance.sqrt();
        let relative = if first_order_variance.value == 0.0 {
            None
        } else {
            let ratio = variance_increment.over(first_order_variance);
            let relative = if ratio.value.is_finite() {
                let root = one.plus(ratio).at_least_zero().sqrt();
                ratio.over(one.plus(root))
            } else {
                second.over(first_order_variance.sqrt()).minus(one)
            };
            Some(checked(relative)?)
        };
        (Some(second), relative)
    };
    let safe = |value: Bounded| value.bound * bounded::SAFETY;
    Ok(SecondOrder {
        estimate_shift: estimate_shift.value,
        first_order_variance: first_order_variance.value,
        variance_increment: variance_increment.value,
        variance: variance.value,
        standard_uncertainty: standard_uncertainty.map(|value| value.value),
        relative_increase: relative_increase.map(|value| value.value),
        bounds: Bounds {
            estimate_shift: safe(estimate_shift),
            first_order_variance: safe(first_order_variance),
            variance_increment: safe(variance_increment),
            variance: safe(variance),
            standard_uncertainty: standard_uncertainty.map_or(0.0, safe),
            relative_increase: relative_increase.map_or(0.0, safe),
        },
    })
}

/// Why the bounds of an assessment leave its figures unable to support a
/// judgement (see the module documentation), or `None` when they do not.
#[must_use]
pub fn imprecision(numbers: &SecondOrder) -> Option<&'static str> {
    let bounds = &numbers.bounds;
    if !bounds.all().iter().all(|bound| bound.is_finite()) {
        return Some("a bound is not finite");
    }
    if numbers.variance < 0.0 && -numbers.variance <= bounds.variance {
        return Some("the sign of u2^2 is undecided");
    }
    if let Some(ratio) = numbers.relative_increase
        && bounds.relative_increase > RATIO_BOUND_LIMIT * binary64::max(1.0, ratio.abs())
    {
        return Some("the bound on u2/u_c - 1");
    }
    // The size of the uncertainty the shift is judged against: u_c, or the
    // size of the second-order terms when they are larger, whatever the sign
    // of u2^2 (a negative one has no u2, but its terms are as large).
    let scale = binary64::max(
        numbers.first_order_variance.sqrt(),
        numbers.variance.abs().sqrt(),
    );
    // With no uncertainty to measure it against (every term cancels,
    // `x - x`, or a two-point input at a minimum, `x^2` at 0 with kurtosis
    // 1), there is no judgement for the shift to support: it is written
    // through its bound.
    if scale > 0.0 && bounds.estimate_shift > SHIFT_BOUND_FRACTION * scale {
        return Some("the bound on y2 - y");
    }
    None
}

/// The directions of the assessment (`passes.rs`): one per active input
/// that is in no group, in input order, and those of each group's factor
/// (`whiten.rs`) where its first active member stands; and, for the check
/// of SPEC 6, the inputs of the groups whose own first-order terms need a
/// pass of their own.
fn directions(
    program: &Program,
    inputs: &[Input],
    active: &[usize],
    scales: &[Bounded],
    options: &Options,
) -> Result<(Vec<Direction>, Vec<usize>), Fail> {
    let mut group_of = vec![None; inputs.len()];
    for (index, group) in options.groups.iter().enumerate() {
        for &member in &group.members {
            if let Some(slot) = group_of.get_mut(member) {
                *slot = Some(index);
            }
        }
    }
    let is_active = |position: usize| active.binary_search(&position).is_ok();
    let mut found = Vec::new();
    let mut grouped = Vec::new();
    let mut done = vec![false; options.groups.len()];
    for &position in active {
        let input = inputs
            .get(position)
            .ok_or(Fail::Internal("an active input is missing"))?;
        let scale = *scales
            .get(position)
            .ok_or(Fail::Internal("an active input is missing"))?;
        match group_of.get(position).copied().flatten() {
            None => found.push(Direction::single(program, position, scale, input.kurtosis)),
            Some(index) => {
                grouped.push(position);
                if done.get(index).copied().unwrap_or(true) {
                    continue;
                }
                if let Some(slot) = done.get_mut(index) {
                    *slot = true;
                }
                let group = options
                    .groups
                    .get(index)
                    .ok_or(Fail::Internal("a group is missing"))?;
                let count = group.members.len();
                let kept: Vec<usize> = (0..count)
                    .filter(|&row| group.members.get(row).is_some_and(|&m| is_active(m)))
                    .collect();
                let mut covariance = Vec::with_capacity(kept.len().saturating_mul(kept.len()));
                for &row in &kept {
                    for &column in &kept {
                        covariance.push(
                            *group
                                .covariance
                                .get(row.saturating_mul(count).saturating_add(column))
                                .ok_or(Fail::Internal("a covariance is missing"))?,
                        );
                    }
                }
                let positions: Vec<usize> = kept
                    .iter()
                    .filter_map(|&row| group.members.get(row).copied())
                    .collect();
                found.extend(whiten::directions(program, &positions, &covariance)?);
            }
        }
    }
    Ok((found, grouped))
}

/// The members of the groups that are active, and the work of factoring
/// their groups.
fn group_work(options: &Options, active: &[usize]) -> (usize, u64) {
    let mut members = 0_usize;
    let mut work = 0_u64;
    for group in &options.groups {
        let kept = group
            .members
            .iter()
            .filter(|member| active.binary_search(member).is_ok())
            .count();
        members = members.saturating_add(kept);
        work = work.saturating_add(whiten::work(kept));
    }
    (members, work)
}

fn validate_groups(inputs: &[Input], options: &Options) -> Result<(), SecondOrderError> {
    let mut seen = vec![false; inputs.len()];
    for group in &options.groups {
        let count = group.members.len();
        if group.covariance.len() != count.saturating_mul(count)
            || group
                .members
                .windows(2)
                .any(|pair| pair.first() >= pair.last())
        {
            return Err(SecondOrderError::InvalidOptions {
                reason: "a group's members are not increasing or its matrix is not square",
            });
        }
        for &member in &group.members {
            match seen.get_mut(member) {
                Some(slot) if !*slot => *slot = true,
                _ => {
                    return Err(SecondOrderError::InvalidOptions {
                        reason: "a group names an input twice or one that does not exist",
                    });
                }
            }
        }
        if group.covariance.iter().any(|entry| {
            !(entry.value.is_finite() && entry.bound.is_finite() && entry.bound >= 0.0)
        }) {
            return Err(SecondOrderError::InvalidOptions {
                reason: "a covariance is not a finite number with a finite bound",
            });
        }
    }
    Ok(())
}

/// The assessment and, when the passes ran, the scaled coefficients they
/// produced (for the tests).
fn run<T: FormulaTree + ?Sized>(
    tree: &T,
    inputs: &[Input],
    options: &Options,
    certify: &mut dyn Certify,
) -> Result<(Assessment, Option<Coefficients>), SecondOrderError> {
    validate(inputs, options)?;
    validate_groups(inputs, options)?;
    let symbols: Vec<&str> = inputs.iter().map(|input| input.symbol.as_str()).collect();
    let candidate: Vec<bool> = inputs
        .iter()
        .map(|input| input.included && input.standard_uncertainty > 0.0)
        .collect();
    let program = Program::compile(tree, &symbols, &candidate)?;
    let active: Vec<usize> = candidate
        .iter()
        .zip(&program.referenced)
        .enumerate()
        .filter(|(_, (candidate, referenced))| **candidate && **referenced)
        .map(|(position, _)| position)
        .collect();
    // A group of m inputs gives at most m directions, so the dense count of
    // the passes over the active inputs bounds that over the directions; the
    // group members' own first-order passes (the check of SPEC 6) and the
    // factors are charged beside it.
    let (grouped, factoring) = group_work(options, &active);
    let overflow = SecondOrderError::Internal {
        what: "the work does not fit in 64 bits",
    };
    let needed = work_needed(program.ops.len(), active.len())?
        .checked_add(
            units(program.ops.len())?
                .checked_mul(JET_PASS_UNITS)
                .and_then(|pass| pass.checked_mul(units(grouped).ok()?))
                .ok_or(overflow.clone())?,
        )
        .and_then(|total| total.checked_add(factoring))
        .ok_or(overflow)?;
    if needed > options.work_limit {
        return Err(SecondOrderError::WorkExceeded {
            needed,
            limit: options.work_limit,
        });
    }
    let left_out: Vec<String> = inputs
        .iter()
        .filter(|input| !input.included)
        .map(|input| input.symbol.clone())
        .collect();
    let finish = |near_domain_edge: Vec<String>,
                  outcome: Outcome,
                  value: Option<f64>,
                  first_order_terms: Vec<(String, f64)>,
                  computed: Option<SecondOrder>| Assessment {
        left_out: left_out.clone(),
        near_domain_edge,
        outcome,
        work: needed,
        value,
        first_order_terms,
        computed,
    };
    let fatal = |error: Fail| match error {
        Fail::WorkSpent => SecondOrderError::BudgetSpent,
        Fail::Internal(what) => SecondOrderError::Internal { what },
        Fail::Unavailable(_) => SecondOrderError::Internal {
            what: "an unavailable outcome taken as fatal",
        },
    };
    let estimates: Vec<f64> = inputs.iter().map(|input| input.estimate).collect();
    let estimate_bounds: Vec<f64> = inputs
        .iter()
        .map(|input| {
            input
                .estimate_bound
                .unwrap_or_else(|| bounded::rounding(input.estimate))
        })
        .collect();
    let mut values = Vec::new();
    let mut bounds = Vec::new();
    let value = match program.run_bounded(
        &estimates,
        &estimate_bounds,
        &mut values,
        &mut bounds,
        certify,
    ) {
        Ok(value) => value,
        Err(Fail::Unavailable(reason)) => {
            return Ok((
                finish(
                    Vec::new(),
                    Outcome::Unavailable(reason),
                    None,
                    Vec::new(),
                    None,
                ),
                None,
            ));
        }
        Err(error) => return Err(fatal(error)),
    };
    let tables = match build_tables(&program, &values, &bounds, certify) {
        Ok(tables) => tables,
        Err(Fail::Unavailable(reason)) => {
            let mut scratch = Vec::new();
            let near = near_domain_edge(&program, inputs, &active, &mut scratch)?;
            return Ok((
                finish(
                    near,
                    Outcome::Unavailable(reason),
                    Some(value),
                    Vec::new(),
                    None,
                ),
                None,
            ));
        }
        Err(error) => return Err(fatal(error)),
    };
    let scales: Vec<Bounded> = inputs
        .iter()
        .map(|input| Bounded {
            value: input.standard_uncertainty,
            bound: input
                .uncertainty_bound
                .unwrap_or_else(|| bounded::rounding(input.standard_uncertainty)),
        })
        .collect();
    let bounded_estimates: Vec<Bounded> = estimates
        .iter()
        .zip(&estimate_bounds)
        .map(|(&value, &bound)| Bounded { value, bound })
        .collect();
    let passes = Passes {
        program: &program,
        values: &values,
        bounds: &bounds,
        tables: &tables,
        estimates: &bounded_estimates,
    };
    let (directions, grouped) = match directions(&program, inputs, &active, &scales, options) {
        Ok(found) => found,
        Err(error) => return Err(fatal(error)),
    };
    let computed = passes.coefficients(&directions).and_then(|coefficients| {
        combine(&coefficients, &directions, options).map(|numbers| (coefficients, numbers))
    });
    // The first-order terms of the check of SPEC 6, input by input: a
    // direction of one input gives its own; a group's members have a pass of
    // their own.
    let terms = computed.as_ref().ok().map(|(coefficients, _)| {
        let mut terms: Vec<(usize, f64)> = directions
            .iter()
            .zip(&coefficients.c10)
            .filter(|(direction, _)| {
                direction
                    .entries
                    .first()
                    .is_some_and(|(position, _)| grouped.binary_search(position).is_err())
            })
            .filter_map(|(direction, c10)| {
                direction
                    .entries
                    .first()
                    .map(|(position, _)| (*position, c10.value))
            })
            .collect();
        let singles: Vec<Direction> = grouped
            .iter()
            .filter_map(|&position| {
                let input = inputs.get(position)?;
                Some(Direction::single(
                    &program,
                    position,
                    *scales.get(position)?,
                    input.kurtosis,
                ))
            })
            .collect();
        passes.first_order(&singles).map(|own| {
            terms.extend(
                grouped
                    .iter()
                    .copied()
                    .zip(own.iter().map(|term| term.value)),
            );
            terms.sort_by_key(|(position, _)| *position);
            terms
                .into_iter()
                .filter_map(|(position, term)| {
                    inputs
                        .get(position)
                        .map(|input| (input.symbol.clone(), term))
                })
                .collect::<Vec<(String, f64)>>()
        })
    });
    let mut scratch = Vec::new();
    let near = near_domain_edge(&program, inputs, &active, &mut scratch)?;
    match (computed, terms) {
        (Ok((coefficients, numbers)), Some(Ok(terms))) => {
            let outcome = if imprecision(&numbers).is_none() {
                Outcome::Available(numbers)
            } else {
                Outcome::Unavailable(Reason::Precision)
            };
            Ok((
                finish(near, outcome, Some(value), terms, Some(numbers)),
                Some(coefficients),
            ))
        }
        (Err(Fail::Unavailable(reason)), _) | (Ok(_), Some(Err(Fail::Unavailable(reason)))) => {
            Ok((
                finish(
                    near,
                    Outcome::Unavailable(reason),
                    Some(value),
                    Vec::new(),
                    None,
                ),
                None,
            ))
        }
        (Err(error), _) | (Ok(_), Some(Err(error))) => Err(fatal(error)),
        (Ok(_), None) => Err(SecondOrderError::Internal {
            what: "the terms of a computed assessment are missing",
        }),
    }
}

/// The value of a model at the estimates and its first-order terms, in
/// binary64: what a caller that holds the exact result compares with it
/// before it believes a binary64 computation of the model (the Monte Carlo
/// run, SPEC 7).
#[derive(Clone, Debug, PartialEq)]
pub struct FirstOrder {
    /// The value of the program at the estimates, or why it has none.
    pub value: Result<f64, Reason>,
    /// `c10 = f_i u_i` of every included input with a standard uncertainty
    /// above zero that the formula reads, by symbol, in input order; or why
    /// a pass could not be made. A pass carries the jets of degree three, so
    /// a function whose third derivative leaves binary64 at the estimates
    /// (`sqrt` below about `1e-123`) makes it `Overflow` even where its first
    /// derivative is finite.
    pub terms: Result<Vec<(String, f64)>, Reason>,
    /// The work it took, in the units of the module documentation.
    pub work: u64,
}

/// The work of [`first_order`] for a program of `nodes` nodes with `active`
/// active inputs: one scalar pass and one pass on jets per active input,
/// `nodes * (1 + JET_PASS_UNITS * active)`.
///
/// # Errors
/// Only if the count does not fit in 64 bits (never in practice).
pub fn first_order_work(nodes: usize, active: usize) -> Result<u64, SecondOrderError> {
    let overflow = SecondOrderError::Internal {
        what: "the work does not fit in 64 bits",
    };
    units(active)?
        .checked_mul(JET_PASS_UNITS)
        .and_then(|jets| jets.checked_add(1))
        .and_then(|passes| units(nodes).ok()?.checked_mul(passes))
        .ok_or(overflow)
}

/// The value of `tree` at the estimates of `inputs` and its first-order
/// terms, in binary64 (see [`FirstOrder`]). The kurtoses of `inputs` are not
/// read; their bounds are, as in [`assess`].
///
/// # Errors
/// As [`assess`]: a request the module cannot carry out (a literal beyond
/// binary64 is [`SecondOrderError::LiteralOverflow`]), or more work than
/// `work_limit`.
pub fn first_order<T: FormulaTree + ?Sized>(
    tree: &T,
    inputs: &[Input],
    work_limit: u64,
) -> Result<FirstOrder, SecondOrderError> {
    validate(inputs, &Options::default())?;
    let symbols: Vec<&str> = inputs.iter().map(|input| input.symbol.as_str()).collect();
    let candidate: Vec<bool> = inputs
        .iter()
        .map(|input| input.included && input.standard_uncertainty > 0.0)
        .collect();
    let program = Program::compile(tree, &symbols, &candidate)?;
    let active: Vec<usize> = candidate
        .iter()
        .zip(&program.referenced)
        .enumerate()
        .filter(|(_, (candidate, referenced))| **candidate && **referenced)
        .map(|(position, _)| position)
        .collect();
    let work = first_order_work(program.ops.len(), active.len())?;
    if work > work_limit {
        return Err(SecondOrderError::WorkExceeded {
            needed: work,
            limit: work_limit,
        });
    }
    let estimates: Vec<f64> = inputs.iter().map(|input| input.estimate).collect();
    let estimate_bounds: Vec<f64> = inputs
        .iter()
        .map(|input| {
            input
                .estimate_bound
                .unwrap_or_else(|| bounded::rounding(input.estimate))
        })
        .collect();
    let mut values = Vec::new();
    let mut bounds = Vec::new();
    let unavailable = |reason| FirstOrder {
        value: Err(reason),
        terms: Err(reason),
        work,
    };
    let mut certify = Uncertified;
    let value = match program.run_bounded(
        &estimates,
        &estimate_bounds,
        &mut values,
        &mut bounds,
        &mut certify,
    ) {
        Ok(value) => value,
        Err(Fail::Unavailable(reason)) => return Ok(unavailable(reason)),
        Err(Fail::Internal(what)) => return Err(SecondOrderError::Internal { what }),
        Err(Fail::WorkSpent) => return Err(SecondOrderError::BudgetSpent),
    };
    let fail = |error: Fail| match error {
        Fail::Unavailable(reason) => Ok(FirstOrder {
            value: Ok(value),
            terms: Err(reason),
            work,
        }),
        Fail::Internal(what) => Err(SecondOrderError::Internal { what }),
        Fail::WorkSpent => Err(SecondOrderError::BudgetSpent),
    };
    let tables = match build_tables(&program, &values, &bounds, &mut certify) {
        Ok(tables) => tables,
        Err(error) => return fail(error),
    };
    let scales: Vec<Bounded> = inputs
        .iter()
        .map(|input| Bounded {
            value: input.standard_uncertainty,
            bound: input
                .uncertainty_bound
                .unwrap_or_else(|| bounded::rounding(input.standard_uncertainty)),
        })
        .collect();
    let bounded_estimates: Vec<Bounded> = estimates
        .iter()
        .zip(&estimate_bounds)
        .map(|(&value, &bound)| Bounded { value, bound })
        .collect();
    let passes = Passes {
        program: &program,
        values: &values,
        bounds: &bounds,
        tables: &tables,
        estimates: &bounded_estimates,
    };
    let singles: Vec<Direction> = active
        .iter()
        .filter_map(|&position| {
            Some(Direction::single(
                &program,
                position,
                *scales.get(position)?,
                NORMAL_KURTOSIS,
            ))
        })
        .collect();
    let terms = match passes.first_order(&singles) {
        Ok(terms) => terms,
        Err(error) => return fail(error),
    };
    let named = active
        .iter()
        .zip(&terms)
        .filter_map(|(&position, term)| {
            inputs
                .get(position)
                .map(|input| (input.symbol.clone(), term.value))
        })
        .collect();
    Ok(FirstOrder {
        value: Ok(value),
        terms: Ok(named),
        work,
    })
}

/// The second-order assessment of `tree` at `inputs`.
///
/// # Errors
/// A request the module cannot carry out: an unknown or duplicate symbol, an
/// input outside its domain, a function without a derivative with an included
/// quantity among its arguments, a formula it cannot compile, a work limit
/// exceeded. A model that cannot be assessed at these estimates is not an
/// error; see [`Outcome::Unavailable`].
///
/// The error of every elementary function the bounds read is taken from
/// `certify` (`certify.rs`): [`ExactCertificates`] proves each, charged to
/// the request's work budget ([`SecondOrderError::BudgetSpent`] when it is
/// spent).
pub fn assess<T: FormulaTree + ?Sized>(
    tree: &T,
    inputs: &[Input],
    options: &Options,
    certify: &mut dyn Certify,
) -> Result<Assessment, SecondOrderError> {
    run(tree, inputs, options, certify).map(|(assessment, _)| assessment)
}

#[cfg(test)]
mod tests;
