//! The GUM measurement-uncertainty engine of Calibra Fácil, ported from the
//! TypeScript reference in `packages/math-engine/src` (0.7.0). The modules
//! mirror the reference file for file; read the two side by side. The rules the
//! port follows are in `rust/README.md`.
//!
//! The areas still being written are compiled only under their cargo feature
//! (`wave-formula`, `wave-uncertainty`, `wave-model`, all on by default), so
//! that each can be written without breaking the build of the others.

#![forbid(unsafe_code)]

pub mod api;
pub mod audit;
pub mod conformance;
pub mod errors;
pub mod js;
pub mod numeric;
#[cfg(any(
    feature = "v1-real",
    feature = "v1-mc",
    feature = "v1-protocol",
    feature = "v1-second-order"
))]
pub mod v1;
pub mod validation;
pub mod value;

pub mod engine;
#[cfg(feature = "wave-formula")]
pub mod evaluator;
#[cfg(feature = "wave-formula")]
pub mod formula;
pub mod gum;
pub mod parser;
#[cfg(feature = "wave-uncertainty")]
pub mod uncertainty;

/// `crate::elementary` is where every function beyond `+ − × ÷ sqrt` comes
/// from (README rule 1). The file is `numeric/elementary.rs`, beside the
/// reference's `numeric/elementary.ts`.
pub use numeric::elementary;

/// The reference's `ENGINE_VERSION` this implementation reproduces.
pub const REFERENCE_ENGINE_VERSION: &str = "0.7.0";
