//! The ops of the `wave-uncertainty` area, answered as `rust/conformance/dispatch.ts`
//! does: the function of that name called with the positional `args` (a
//! missing one is `undefined`, an extra one ignored).
//!
//! - `typeAFromRepeatedObservations [observations, options?]`
//! - `typeBStandardUncertainty [input, options?]`
//! - `assertSupportedTypeBDistribution [value, path?]`: the distribution's
//!   name, `path` quoted as the caller gave it.

use super::{Call, OpError, OpResult};
use crate::uncertainty::type_a::type_a_from_repeated_observations_js;
use crate::uncertainty::type_b::{
    assert_supported_type_b_distribution_js, type_b_standard_uncertainty_js,
};

/// The `wave-uncertainty` area's [`super::AreaDispatch`]: `None` for an op it does not
/// answer.
pub fn dispatch(call: &Call<'_>) -> Option<OpResult> {
    let result = match call.op {
        "typeAFromRepeatedObservations" => {
            type_a_from_repeated_observations_js(call.arg(0), call.optional_arg(1))
                .map_err(OpError::from)
        }
        "typeBStandardUncertainty" => {
            type_b_standard_uncertainty_js(call.arg(0), call.optional_arg(1)).map_err(OpError::from)
        }
        "assertSupportedTypeBDistribution" => {
            assert_supported_type_b_distribution_js(call.arg(0), call.optional_arg(1))
                .map_err(OpError::from)
        }
        _ => return None,
    };
    Some(result)
}

#[cfg(test)]
mod tests;
