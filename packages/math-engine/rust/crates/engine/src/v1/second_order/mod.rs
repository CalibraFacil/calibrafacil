//! The second-order assessment of GUM Amendment 1:2026 (SPEC.md, section 6),
//! in binary64, by Taylor-mode automatic differentiation.
//!
//! ```text
//! jet           truncated bivariate Taylor polynomials of degree 3 and their arithmetic
//! coefficients  the Taylor coefficients of each elementary function at a point
//! scalar        the model's operations on numbers (the semantics of v1::mc)
//! program       the formula as a flat program; what each node depends on
//! passes        the model on jets, one pass per pair of active inputs
//! summation     compensated summation
//! text          a double as decimal text to a stated number of significant digits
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
//! node per pass (a pass of the compiled program on the estimates, one at each
//! of the `4 A` shifted points of the domain check, one per pair of active
//! inputs, or one for a single input): `nodes * (1 + 4 A + P)` with `A` the
//! number of active inputs and `P = A (A - 1) / 2` for `A >= 2`, 1 for
//! `A = 1`, 0 for none. A request whose work exceeds [`Options::work_limit`]
//! is refused before any pass. The charge is the cost of the dense case; the
//! passes themselves skip the nodes that do not depend on the pair.
//!
//! ### What it costs
//!
//! Measured with `probe/` (release build, one core; `wasm32-wasip1` under
//! Node 26 in brackets), one assessment of:
//!
//! | model | nodes | inputs | work charged | time |
//! | --- | --- | --- | --- | --- |
//! | typical, `(a b + c/d) exp(e/10) + sin(a) b` | 17 | 5 | 527 | 5 us (15 us) |
//! | default limits: `sqrt` of a balanced sum | 512 | 256 | 17 236 480 | 69 ms (84 ms) |
//! | default limits, dense: a product chain | 511 | 256 | 17 202 815 | 92 ms (117 ms) |
//! | ceiling: `log` of a sum of 2 499 products | 9 996 | 256 | 336 515 340 | 1.4 s (1.7 s) |
//! | ceiling, dense: eleven nested chains `p x_a + x_b` | 9 921 | 256 | 333 990 465 | 2.1 s (2.9 s) |
//! | ceiling, `atan` chains (a composition per node) | 9 687 | 256 | 326 112 855 | 2.8 s (3.1 s) |
//!
//! That is 4 to 10 ns per unit charged natively, because the passes skip the
//! nodes that do not depend on the pair; the unit stands for at most one jet
//! operation (about 60 flops for a product), so the charge bounds the time
//! from above. [`DEFAULT_WORK_LIMIT`] (20 million) admits the default-limit
//! model, about a tenth of a second; the ceiling model needs a limit of 340
//! million and about three seconds.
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
//! JCGM 101 Table 8 and F.1), the agreement with `v1::mc` at 10^6 trials, and
//! a fuzzer (`cargo test --release -- --ignored fuzz_million`); `probe/`
//! checks the bits natively against `wasm32-wasip1`.

mod coefficients;
mod error;
mod jet;
mod passes;
mod program;
mod scalar;
mod summation;
mod text;

use crate::js;
use crate::v1::tree::FormulaTree;

use passes::{Coefficients, Passes, build_tables};
use program::Program;
use summation::Sum;

pub use error::{Reason, SecondOrderError};
pub use jet::Jet;
pub use program::MAX_NODES;
pub use text::{
    PLAIN_INTEGER_DIGITS, SIGNIFICANT_DIGITS, significant_text, six_significant_digits,
};

use error::Fail;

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

/// The work, in units of one node in one pass, an assessment may do by
/// default: the model of the default limits (512 nodes, 256 inputs) needs
/// 17 million.
pub const DEFAULT_WORK_LIMIT: u64 = 20_000_000;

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

/// How an assessment is made.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Options {
    /// The most work an assessment may need (see the module documentation).
    pub work_limit: u64,
    /// The first-order variance the left-out quantities contribute (their
    /// explicit sensitivities times their standard uncertainties, squared and
    /// summed): it is part of `u_c^2` and so of `u2^2`, and not differentiated.
    pub left_out_variance: f64,
}

impl Default for Options {
    fn default() -> Options {
        Options {
            work_limit: DEFAULT_WORK_LIMIT,
            left_out_variance: 0.0,
        }
    }
}

/// The numbers of an assessment.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SecondOrder {
    /// `y2 - y`.
    pub estimate_shift: f64,
    /// `u_c^2`: the first-order variance of the included inputs plus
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
        .and_then(|scalar| scalar.checked_add(jet_passes))
        .ok_or(overflow.clone())?;
    nodes.checked_mul(passes).ok_or(overflow)
}

fn validate(inputs: &[Input], options: &Options) -> Result<(), SecondOrderError> {
    if !(options.left_out_variance.is_finite() && options.left_out_variance >= 0.0) {
        return Err(SecondOrderError::InvalidOptions {
            reason: "the left-out variance is not a finite non-negative number",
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

fn checked(value: f64) -> Result<f64, Fail> {
    if value.is_finite() {
        Ok(value + 0.0)
    } else {
        Err(Fail::Unavailable(Reason::Overflow))
    }
}

fn combine(
    coefficients: &Coefficients,
    inputs: &[Input],
    left_out_variance: f64,
) -> Result<SecondOrder, Fail> {
    let missing = Fail::Internal("an active input is missing");
    let mut first = Sum::default();
    let mut shift = Sum::default();
    let mut increment = Sum::default();
    for (position, &input) in coefficients.active.iter().enumerate() {
        let kurtosis = inputs.get(input).ok_or(missing)?.kurtosis;
        let c10 = *coefficients.c10.get(position).ok_or(missing)?;
        let c20 = *coefficients.c20.get(position).ok_or(missing)?;
        let c30 = *coefficients.c30.get(position).ok_or(missing)?;
        first.add(c10 * c10);
        shift.add(c20);
        increment.add((kurtosis - 1.0) * (c20 * c20));
        increment.add((2.0 * kurtosis) * (c10 * c30));
    }
    for pair in &coefficients.pairs {
        let c10_a = *coefficients.c10.get(pair.a).ok_or(missing)?;
        let c10_b = *coefficients.c10.get(pair.b).ok_or(missing)?;
        increment.add(pair.c11 * pair.c11);
        increment.add(2.0 * (c10_a * pair.c12));
        increment.add(2.0 * (c10_b * pair.c21));
    }
    let estimate_shift = checked(shift.total())?;
    let first_order_variance = checked(first.total() + left_out_variance)?;
    let variance_increment = checked(increment.total())?;
    let variance = checked(first_order_variance + variance_increment)?;
    let (standard_uncertainty, relative_increase) = if variance < 0.0 {
        (None, None)
    } else {
        let second = variance.sqrt();
        let relative = if first_order_variance == 0.0 {
            None
        } else {
            let ratio = variance_increment / first_order_variance;
            let relative = if ratio.is_finite() {
                let root = js::math_max(1.0 + ratio, 0.0).sqrt();
                ratio / (1.0 + root)
            } else {
                second / first_order_variance.sqrt() - 1.0
            };
            Some(checked(relative)?)
        };
        (Some(second), relative)
    };
    Ok(SecondOrder {
        estimate_shift,
        first_order_variance,
        variance_increment,
        variance,
        standard_uncertainty,
        relative_increase,
    })
}

/// The assessment and, when the passes ran, the scaled coefficients they
/// produced (for the tests).
fn run<T: FormulaTree + ?Sized>(
    tree: &T,
    inputs: &[Input],
    options: &Options,
) -> Result<(Assessment, Option<Coefficients>), SecondOrderError> {
    validate(inputs, options)?;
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
    let needed = work_needed(program.ops.len(), active.len())?;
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
    let finish = |near_domain_edge: Vec<String>, outcome: Outcome| Assessment {
        left_out: left_out.clone(),
        near_domain_edge,
        outcome,
        work: needed,
    };
    let estimates: Vec<f64> = inputs.iter().map(|input| input.estimate).collect();
    let mut values = Vec::new();
    match program.run(&estimates, &mut values) {
        Ok(_) => {}
        Err(Fail::Unavailable(reason)) => {
            return Ok((finish(Vec::new(), Outcome::Unavailable(reason)), None));
        }
        Err(Fail::Internal(what)) => return Err(SecondOrderError::Internal { what }),
    }
    let tables = match build_tables(&program, &values) {
        Ok(tables) => tables,
        Err(Fail::Unavailable(reason)) => {
            let mut scratch = Vec::new();
            let near = near_domain_edge(&program, inputs, &active, &mut scratch)?;
            return Ok((finish(near, Outcome::Unavailable(reason)), None));
        }
        Err(Fail::Internal(what)) => return Err(SecondOrderError::Internal { what }),
    };
    let scales: Vec<f64> = inputs
        .iter()
        .map(|input| input.standard_uncertainty)
        .collect();
    let passes = Passes {
        program: &program,
        values: &values,
        tables: &tables,
        estimates: &estimates,
        scales: &scales,
    };
    let computed = passes.coefficients(&active).and_then(|coefficients| {
        combine(&coefficients, inputs, options.left_out_variance)
            .map(|numbers| (coefficients, numbers))
    });
    let mut scratch = Vec::new();
    let near = near_domain_edge(&program, inputs, &active, &mut scratch)?;
    match computed {
        Ok((coefficients, numbers)) => Ok((
            finish(near, Outcome::Available(numbers)),
            Some(coefficients),
        )),
        Err(Fail::Unavailable(reason)) => Ok((finish(near, Outcome::Unavailable(reason)), None)),
        Err(Fail::Internal(what)) => Err(SecondOrderError::Internal { what }),
    }
}

/// The second-order assessment of `tree` at `inputs`.
///
/// # Errors
/// A request the module cannot carry out: an unknown or duplicate symbol, an
/// input outside its domain, a function without a derivative with an included
/// quantity among its arguments, a formula it cannot compile, a work limit
/// exceeded. A model that cannot be assessed at these estimates is not an
/// error; see [`Outcome::Unavailable`].
pub fn assess<T: FormulaTree + ?Sized>(
    tree: &T,
    inputs: &[Input],
    options: &Options,
) -> Result<Assessment, SecondOrderError> {
    run(tree, inputs, options).map(|(assessment, _)| assessment)
}

#[cfg(test)]
mod tests;
