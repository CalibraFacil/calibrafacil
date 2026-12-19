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

pub mod bigint;
pub mod binary64;
pub mod calc;
pub mod formula;
pub mod gum;
pub mod mc;
pub mod protocol;
pub mod real;
pub mod second_order;
pub mod sha256;
pub mod stats;
pub mod tree;
