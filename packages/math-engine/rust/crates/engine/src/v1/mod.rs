//! The 1.0 engine, as specified in `rust/SPEC.md`. Written beside the modules
//! that reproduce 0.7.0, which it replaces when complete. Each area is behind
//! its own cargo feature.

#[cfg(feature = "v1-mc")]
pub mod mc;
#[cfg(feature = "v1-protocol")]
pub mod protocol;
#[cfg(feature = "v1-real")]
pub mod real;
