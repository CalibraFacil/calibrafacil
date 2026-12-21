//! Tests of the formula layer.
//!
//! - `support.rs`: helpers, a SplitMix64 generator, a table-backed quantile.
//! - `grammar.rs`: every grammar rule, limit, error and position.
//! - `evaluation.rs`: SPEC 2 and 3 on exact values.
//! - `derivatives.rs`: every row of SPEC 4.2, the zero-factor rule, `u ^ v`
//!   at `u = 0`, the non-smooth check.
//! - `properties.rs`: generated formulas: the normal form's round trip, a
//!   recursive-descent parser of the grammar, an independent evaluator and
//!   symbolic derivative on `num-bigint` rationals.
//! - `oracle.rs`: the oracle's function tables and generated derivatives
//!   (`#[ignore]`d where they need files outside the repository).
//! - `fuzz.rs`: arbitrary and mutated formulas (a short run here; the long
//!   one is `#[ignore]`d).
//! - `cost.rs`: the work of typical formulas as a bound on the budget, and of
//!   worst-case ones (`#[ignore]`d, prints).
//! - `integration.rs`: the Monte Carlo model and the second-order assessment
//!   on this layer's tree.
//! - `compose.rs`: formulas written into formulas (a measurand that names an
//!   earlier one, a stated result).

#![allow(
    clippy::arithmetic_side_effects,
    reason = "test code: overflow checks are on in every test profile, and a panic is a failure"
)]

mod compose;
mod cost;
mod derivatives;
mod evaluation;
mod fuzz;
mod grammar;
mod integration;
mod oracle;
mod properties;
mod support;
