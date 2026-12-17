//! The GUM measurement-uncertainty engine of Calibra Fácil, ported from the
//! TypeScript reference in `packages/math-engine/src` (0.7.0). The modules
//! mirror the reference file for file; read the two side by side. The rules the
//! port follows are in `rust/README.md`.
//!
//! Three areas are compiled only under their cargo feature (`wave-numeric`,
//! `wave-stats`, `wave-syntax`, all on by default), so that each can be written
//! without breaking the build of the others.

#![forbid(unsafe_code)]

pub mod api;
pub mod audit;
pub mod conformance;
pub mod errors;
pub mod js;
pub mod numeric;
pub mod validation;
pub mod value;

#[cfg(feature = "wave-syntax")]
pub mod engine;
#[cfg(feature = "wave-stats")]
pub mod gum;
#[cfg(feature = "wave-syntax")]
pub mod parser;

/// `crate::elementary` is where every function beyond `+ − × ÷ sqrt` comes
/// from (README rule 1). The file is `numeric/elementary.rs`, beside the
/// reference's `numeric/elementary.ts`.
pub use numeric::elementary;

/// The reference's `ENGINE_VERSION` this implementation reproduces.
pub const REFERENCE_ENGINE_VERSION: &str = "0.7.0";
