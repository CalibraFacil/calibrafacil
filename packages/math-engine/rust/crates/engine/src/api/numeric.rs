//! The ops of the `wave-numeric` area (numeric/decimal.rs, numeric/backend.rs, numeric/types.rs and toPrecision). This file belongs to that
//! area alone: add an arm to `dispatch` for each op as it is written. Until
//! then the op is answered by no area and reads as pending.
//!
//! - `internal.canonicalNumber`
//! - `internal.decimal.parse`
//! - `internal.decimal.fromNumber`
//! - `internal.decimal.op`

use super::{Call, OpResult};

/// The `wave-numeric` area's [`super::AreaDispatch`]: `None` for an op it does not
/// answer (yet).
pub fn dispatch(call: &Call<'_>) -> Option<OpResult> {
    let _ = call.op;
    None
}
