//! The ops of the `wave-stats` area (gum/statistics.rs and gum/psd.rs). This file belongs to that
//! area alone: add an arm to `dispatch` for each op as it is written. Until
//! then the op is answered by no area and reads as pending.
//!
//! - `mean`
//! - `sampleStandardDeviation`
//! - `standardUncertaintyOfMean`
//! - `erf`
//! - `logGamma`
//! - `normalQuantile`
//! - `regularizedIncompleteBeta`
//! - `studentTCdf`
//! - `studentTQuantile`
//! - `coverageFactorForProbability`
//! - `welchSatterthwaiteDegreesOfFreedom`
//! - `generalizedWelchSatterthwaiteDegreesOfFreedom`
//! - `internal.correlationMatrixDefect`

use super::{Call, OpResult};

/// The `wave-stats` area's [`super::AreaDispatch`]: `None` for an op it does not
/// answer (yet).
pub fn dispatch(call: &Call<'_>) -> Option<OpResult> {
    let _ = call.op;
    None
}
