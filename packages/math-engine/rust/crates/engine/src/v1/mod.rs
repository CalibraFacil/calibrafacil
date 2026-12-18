//! The 1.0 engine, as specified in `rust/SPEC.md`. Written beside the modules
//! that reproduce 0.7.0, which it replaces when complete. Each area is behind
//! its own cargo feature.

pub mod tree;

#[cfg(feature = "v1-calc")]
pub mod calc;
#[cfg(feature = "v1-formula")]
pub mod formula;
#[cfg(feature = "v1-gum")]
pub mod gum;
#[cfg(feature = "v1-mc")]
pub mod mc;
#[cfg(feature = "v1-protocol")]
pub mod protocol;
#[cfg(feature = "v1-real")]
pub mod real;
#[cfg(feature = "v1-second-order")]
pub mod second_order;
#[cfg(feature = "v1-stats")]
pub mod stats;
