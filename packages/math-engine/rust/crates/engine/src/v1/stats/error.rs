//! The errors of the statistics layer are the number layer's
//! ([`RealError`]), naming the statistic with its own [`Function`] variant
//! and carrying its arguments: the probability or abscissa, then the degrees
//! of freedom when they are finite. Only the codes of PROTOCOL.md section 6
//! occur: `ERR_DOMAIN`, `ERR_RESULT_RANGE`, `ERR_ROUNDING_UNDECIDED`,
//! `ERR_WORK_EXCEEDED` and `ERR_INTERNAL`.

use crate::v1::real::{Exact, Function, RealError};

/// The arguments of a statistic as an error carries them.
fn arguments(argument: &Exact, nu: Option<&Exact>) -> Vec<Exact> {
    let mut out = vec![argument.clone()];
    if let Some(nu) = nu {
        out.push(nu.clone());
    }
    out
}

/// `ERR_DOMAIN`.
pub(super) fn domain(function: Function, argument: &Exact, nu: Option<&Exact>) -> RealError {
    RealError::Domain {
        function,
        arguments: arguments(argument, nu),
    }
}

/// `ERR_RESULT_RANGE`.
pub(super) fn result_range(function: Function, argument: &Exact, nu: Option<&Exact>) -> RealError {
    RealError::ResultRange {
        function,
        arguments: arguments(argument, nu),
    }
}

/// `ERR_ROUNDING_UNDECIDED`.
pub(super) fn undecided(
    function: Function,
    argument: &Exact,
    nu: Option<&Exact>,
    precision_bits: usize,
) -> RealError {
    RealError::RoundingUndecided {
        function,
        arguments: arguments(argument, nu),
        precision_bits,
    }
}

/// An internal error: an invariant of this layer that does not hold.
pub(super) fn internal(what: &'static str) -> RealError {
    RealError::Internal { what }
}
