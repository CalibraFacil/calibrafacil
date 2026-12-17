//! `Number.prototype.toPrecision` (wave-numeric, next wave).
//!
//! To be written here and re-exported from `number_text` as
//! `pub use to_precision::to_precision;`. Its caller is `canonicalNumber` of
//! `src/numeric/backend.ts` (`internal.canonicalNumber` on the wire). Mind the
//! tie rule: ECMAScript picks the larger n on a tie ((0.125).toPrecision(2) is
//! "0.13"), which `format!("{:.*e}")` does not (it rounds to even).
