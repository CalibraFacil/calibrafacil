//! The tests of the calculation layer, through `handle`.

#![allow(
    clippy::arithmetic_side_effects,
    reason = "test code: offsets into the text of a response"
)]

mod bounds;
mod correlated;
mod coverage_rule;
mod coverage_share;
mod diagnostics;
mod dominant;
mod errors;
mod estimate;
mod fit;
mod fit_shared;
mod fuzz;
mod joint;
mod joint_run;
mod monte_carlo;
mod probe;
mod review;
mod validation;
