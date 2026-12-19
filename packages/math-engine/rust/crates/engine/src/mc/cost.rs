//! The work of a Monte Carlo run (SPEC 7, "Bounded like everything else").
//!
//! A run costs its trials times the work of one trial: the deviates of every
//! input the formula reads, and one run of the compiled program. The work is
//! counted in units of one arithmetic instruction (about a nanosecond of one
//! native core), by weights of
//! the kind of each instruction and each deviate, so that the time a limit
//! allows does not depend much on the shape of the model. The weights were
//! fitted by `calc/tests/probe.rs` (`mc_cost`): the time per unit of the
//! shapes measured is in the table of `McModel::trial_cost`'s caller,
//! `calc::monte_carlo`.
//!
//! | kind | units | what it is |
//! | --- | --- | --- |
//! | a trial | 33 | the loop, the value kept, its share of sorting the sample |
//! | arithmetic | 1 | `+ − × neg`, moves, jumps, `abs floor ceil round min max` |
//! | divide | 4 | `/`, `sqrt` |
//! | elementary | 13 | `sin cos tan asin acos atan log log10 exp` (the engine's own binary64 functions) |
//! | power | 43 | `x ^ y` |
//! | Student t quantile | 970 | `student_t_inverse_2t` (`mc::student`): the closed forms and the series, or seven steps of the iteration of thirty terms each; more is counted as it is spent ([`student_extra`]) |
//! | long reduction | 150 more | `sin cos tan` of an argument of `2^20 pi/2` or more: counted as it is spent ([`LARGE_REDUCTION`]) |
//! | uniform deviate | 13 | a Philox stream for the input and one draw |
//! | two uniforms | 15 | triangular, trapezoidal |
//! | normal deviate | 23 | one draw and Wichura's AS 241 |
//! | arcsine deviate | 23 | one draw and a sine |
//! | t deviate | 53 | two draws, Bailey's polar method (a logarithm, an exponential, a cosine, a root) |
//!
//! A multivariate Gaussian of n inputs is n normal deviates and the
//! n(n + 1)/2 products of its triangular factor ([`FACTOR_PRODUCT`] each).
//!
//! # What only the draws decide
//!
//! The weights above are a trial's static cost: a function of the compiled
//! model, priced before the first draw. Two paths of the binary64 functions
//! cost more for some arguments, and only the draws decide which: the long
//! argument reduction of `sin`, `cos` and `tan` (a fixed number of 24-bit
//! pieces of 2/pi, whatever the exponent: [`LARGE_REDUCTION`] more), and the
//! iteration of the Student t inverse beyond the seven steps of thirty terms
//! its weight covers (each term [`STUDENT_TERM`], each step
//! [`STUDENT_ITERATION`]; the most a call can do is bounded by
//! `mc::student::MAX_ITERATIONS` and `MAX_FRACTION_TERMS`). The program adds
//! them to a counter as it runs (`McModel::trial`), a function of the draws
//! and never of time, and the procedure stops the run at the trial that
//! takes the static work of the trials so far plus that counter past the
//! limit (`McModel::run_within`, SPEC 7). Every other function (`exp`,
//! `log`, `pow`, the inverse trigonometric functions, every deviate) runs a
//! fixed sequence of operations whatever its argument.
//!
//! A unit is 0.7 to 1.1 ns of one native core on a quiet machine (the
//! probe's table is in `calc::monte_carlo`; 1.7 to 3.3 ns under a load of
//! twelve on sixteen cores, 2026-12-18, the long reductions included), so
//! [`WORK_LIMIT`] is about half a second natively, 1.7 s at the most loaded.

/// The most work a run may cost: about half a second of one native core
/// (PROTOCOL.md section 10, `monteCarloWork`; the time it means is in
/// `calc::monte_carlo`).
pub const WORK_LIMIT: u64 = 500_000_000;

/// The work of a trial besides its instructions and deviates: the loop, the
/// value kept in the sample, and its share of sorting the sample.
pub const TRIAL: u64 = 33;

/// One product of the triangular factor of a multivariate Gaussian.
pub const FACTOR_PRODUCT: u64 = 1;

/// What a `sin`, `cos` or `tan` costs beyond [`Instruction::Elementary`]
/// when its argument takes the long reduction (`|x| >= 2^20 pi/2`,
/// `program::reduces_long`): counted as it is spent, since only the draws
/// decide it (SPEC 7).
pub const LARGE_REDUCTION: u64 = 150;

/// What the Student t inverse costs per term of its continued fraction and
/// per step of its iteration (`mc::student::Spent`), and the work its static
/// weight covers: a call that does more is charged the rest as it is spent
/// ([`student_extra`]).
pub const STUDENT_TERM: u64 = 3;
pub const STUDENT_ITERATION: u64 = 40;
/// The work of the methods without an iteration (the closed forms at 1 and 2
/// degrees of freedom, the series) and of the start of the iteration.
pub const STUDENT_BASE: u64 = 60;
/// The iteration work the static weight covers: seven steps of thirty terms,
/// the most the tests' grid needs (`mc::student`).
pub const STUDENT_COVERED: u64 = 7 * STUDENT_ITERATION + 7 * 30 * STUDENT_TERM;

/// The work of one Student t inverse beyond its static weight.
#[must_use]
pub fn student_extra(spent: super::student::Spent) -> u64 {
    spent
        .terms
        .saturating_mul(STUDENT_TERM)
        .saturating_add(spent.iterations.saturating_mul(STUDENT_ITERATION))
        .saturating_sub(STUDENT_COVERED)
}

/// The kind of an instruction of the compiled program.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Instruction {
    Arithmetic,
    Divide,
    Elementary,
    Power,
    StudentTQuantile,
}

/// The kind of a deviate.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Draw {
    Uniform,
    TwoUniforms,
    Normal,
    Arcsine,
    StudentT,
}

/// The units of an instruction.
#[must_use]
pub const fn instruction(kind: Instruction) -> u64 {
    match kind {
        Instruction::Arithmetic => 1,
        Instruction::Divide => 4,
        Instruction::Elementary => 13,
        Instruction::Power => 43,
        Instruction::StudentTQuantile => STUDENT_BASE + STUDENT_COVERED,
    }
}

/// The units of a deviate.
#[must_use]
pub const fn draw(kind: Draw) -> u64 {
    match kind {
        Draw::Uniform => 13,
        Draw::TwoUniforms => 15,
        Draw::Normal => 23,
        Draw::Arcsine => 23,
        Draw::StudentT => 53,
    }
}
