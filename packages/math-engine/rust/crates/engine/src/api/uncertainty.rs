//! The ops of the `wave-uncertainty` area, answered as `rust/conformance/dispatch.ts`
//! does. Nothing yet: every op of the area is pending.

use super::{Call, OpResult};

/// The `wave-uncertainty` area's [`super::AreaDispatch`]: `None` for an op it does not
/// answer.
pub fn dispatch(_call: &Call<'_>) -> Option<OpResult> {
    None
}
