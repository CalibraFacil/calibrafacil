//! The measurement-uncertainty engine of Calibra Fácil, version 1.0.
//!
//! What it computes is `rust/SPEC.md`; the requests it answers and the
//! responses it writes are `rust/PROTOCOL.md`; the rules its code follows are
//! in `rust/README.md`. [`calc::call`] is the whole engine: request bytes in,
//! response text out.
//!
//! ```text
//! protocol      the request read and typed, the response written, the fingerprints
//! calc          one request through the layers below, under one work budget
//!   formula       the formula: grammar, exact evaluation, sensitivities
//!   gum           variances, relationships, u_c, the degrees of freedom, the budget
//!   stats         the normal and Student's t distributions, exact and correctly rounded
//!   second_order  the binary64 assessment of the second-order terms (SPEC section 6)
//!   mc            Monte Carlo in binary64 (JCGM 101, SPEC section 5)
//! real          exact values, correctly rounded functions, RN34, the work budget
//! tree          the formula tree the exact and binary64 layers share
//! bigint        the big integers every exact value is made of
//! binary64      the elementary functions and helpers of the binary64 layers
//! sha256        SHA-256, for the fingerprints
//! ```
//!
//! The engine has no dependency and no `unsafe` code (`tests/no_dependencies.rs`
//! and `crates/module/tests/no_unsafe.rs` hold both).

#![forbid(unsafe_code)]

// What the crate exports, and what only its own layers see.
//
// The program (`crates/module`) needs `calc` and `protocol`; the tools built
// outside the crate need `real`, `bigint` and `stats` (the oracle drivers of
// `oracle/`) and `formula`, `mc` and `second_order` (the cost probes of
// `mc/probe` and `second_order/probe`). Nothing outside needs `gum`, `tree`,
// `binary64` or `sha256`: they are the crate's own, so the compiler's
// dead-code lint sees every item in them.
//
// The other modules are public for those tools, which hides their dead code
// from the lint. Built with `--cfg engine_dead_code` (the weekly workflow:
// `RUSTFLAGS="--cfg engine_dead_code -D dead_code" cargo check --lib
// --profile test`), every module but the program's two is private, and an
// item that neither the crate nor its tests use is an error.
pub mod calc;
pub mod protocol;

#[cfg(not(engine_dead_code))]
pub mod bigint;
#[cfg(not(engine_dead_code))]
pub mod formula;
#[cfg(not(engine_dead_code))]
pub mod mc;
#[cfg(not(engine_dead_code))]
pub mod real;
#[cfg(not(engine_dead_code))]
pub mod second_order;
#[cfg(not(engine_dead_code))]
pub mod stats;

// The same modules, private, for the dead-code check. Declared through a
// macro so that tools that walk the module declarations (cargo-mutants)
// see each file once.
macro_rules! private_for_the_dead_code_check {
    ($($name:ident),*) => {
        $(
            #[cfg(engine_dead_code)]
            pub(crate) mod $name;
        )*
    };
}
private_for_the_dead_code_check!(bigint, formula, mc, real, second_order, stats);

pub(crate) mod binary64;
pub(crate) mod gum;
pub(crate) mod sha256;
pub(crate) mod tree;
