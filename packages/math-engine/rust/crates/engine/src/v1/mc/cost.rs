//! The work of a Monte Carlo run (SPEC 7, "Bounded like everything else").
//!
//! A run costs its trials times the work of one trial: the deviates of every
//! input the formula reads, and one run of the compiled program. The work is
//! counted in units of one arithmetic instruction (about 3 ns of one native
//! core), by weights of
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
//! | Student t quantile | 17 000 | `student_t_inverse_2t`: an iteration on the incomplete beta function |
//! | uniform deviate | 13 | a Philox stream for the input and one draw |
//! | two uniforms | 15 | triangular, trapezoidal |
//! | normal deviate | 23 | one draw and Wichura's AS 241 |
//! | arcsine deviate | 23 | one draw and a sine |
//! | t deviate | 53 | two draws, Bailey's polar method (a logarithm, an exponential, a cosine, a root) |
//!
//! A multivariate Gaussian of n inputs is n normal deviates and the
//! n(n + 1)/2 products of its triangular factor ([`FACTOR_PRODUCT`] each).
//! A unit is about 3 ns of one native core (the probe's table is in
//! `calc::monte_carlo`), so [`WORK_LIMIT`] is about 1.5 s natively.

/// The most work a run may cost: about 1.5 s of one native core (PROTOCOL.md
/// section 10, `monteCarloWork`; the time it means is in `calc::monte_carlo`).
pub const WORK_LIMIT: u64 = 500_000_000;

/// The work of a trial besides its instructions and deviates: the loop, the
/// value kept in the sample, and its share of sorting the sample.
pub const TRIAL: u64 = 33;

/// One product of the triangular factor of a multivariate Gaussian.
pub const FACTOR_PRODUCT: u64 = 1;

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
        Instruction::StudentTQuantile => 17_000,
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
