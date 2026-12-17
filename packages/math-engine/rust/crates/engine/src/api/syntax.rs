//! The ops of the `wave-syntax` area (parser/* and engine/options.rs). This file belongs to that
//! area alone: add an arm to `dispatch` for each op as it is written. Until
//! then the op is answered by no area and reads as pending.
//!
//! - `normalizeEngineOptions`
//! - `internal.tokenizeFormula`
//! - `internal.parseFormula`
//! - `internal.validateAst`

use super::{Call, OpResult};

/// The `wave-syntax` area's [`super::AreaDispatch`]: `None` for an op it does not
/// answer (yet).
pub fn dispatch(call: &Call<'_>) -> Option<OpResult> {
    let _ = call.op;
    None
}
