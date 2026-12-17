//! The ops of the `wave-stats` area (`gum/statistics.rs` and `gum/psd.rs`),
//! answered as `rust/conformance/dispatch.ts` does: the function of that name
//! called with the positional `args` (a missing one is `undefined`, an extra
//! one ignored), the result a number (`Infinity` included, which TJSON tags).
//!
//! - the twelve statistics functions, through their `_js` entries;
//! - `internal.correlationMatrixDefect [matrix, tolerance]`: the defect object
//!   or `null`. The matrix is an array of arrays of numbers and the tolerance
//!   a number; anything else is a protocol error (the op is internal, and the
//!   reference does not check its arguments).

use super::{Call, OpError, OpResult};
use crate::errors::EngineError;
use crate::gum::psd::correlation_matrix_defect;
use crate::gum::statistics as s;
use crate::value::JsValue;

/// The `wave-stats` area's [`super::AreaDispatch`].
pub fn dispatch(call: &Call<'_>) -> Option<OpResult> {
    let a = |index: usize| call.arg(index);
    let result: Result<f64, OpError> = match call.op {
        "mean" => number(s::mean_js(a(0))),
        "sampleStandardDeviation" => number(s::sample_standard_deviation_js(a(0))),
        "standardUncertaintyOfMean" => number(s::standard_uncertainty_of_mean_js(a(0))),
        "erf" => number(s::erf_js(a(0))),
        "logGamma" => number(s::log_gamma_js(a(0))),
        "normalQuantile" => number(s::normal_quantile_js(a(0))),
        "regularizedIncompleteBeta" => number(s::regularized_incomplete_beta_js(a(0), a(1), a(2))),
        "studentTCdf" => number(s::student_t_cdf_js(a(0), a(1))),
        "studentTQuantile" => number(s::student_t_quantile_js(a(0), a(1))),
        "coverageFactorForProbability" => number(s::coverage_factor_for_probability_js(a(0), a(1))),
        "welchSatterthwaiteDegreesOfFreedom" => number(
            s::welch_satterthwaite_degrees_of_freedom_js(a(0), a(1), a(2)),
        ),
        "generalizedWelchSatterthwaiteDegreesOfFreedom" => {
            s::generalized_welch_satterthwaite_degrees_of_freedom_js(a(0), a(1), a(2), a(3))
                .map_err(OpError::from)
        }
        "internal.correlationMatrixDefect" => return Some(correlation_matrix_defect_op(call)),
        _ => return None,
    };
    Some(result.map(JsValue::Number))
}

fn number(result: Result<f64, EngineError>) -> Result<f64, OpError> {
    result.map_err(OpError::from)
}

fn protocol(message: &str) -> OpError {
    OpError::Protocol(format!("internal.correlationMatrixDefect: {message}"))
}

fn correlation_matrix_defect_op(call: &Call<'_>) -> OpResult {
    let JsValue::Array(rows) = call.arg(0) else {
        return Err(protocol("the matrix is an array of arrays of numbers"));
    };
    let matrix = rows
        .iter()
        .map(|row| match row {
            JsValue::Array(entries) => entries
                .iter()
                .map(JsValue::as_number)
                .collect::<Option<Vec<f64>>>()
                .ok_or_else(|| protocol("a matrix entry is not a number")),
            _ => Err(protocol("a matrix row is not an array")),
        })
        .collect::<Result<Vec<Vec<f64>>, OpError>>()?;
    let tolerance = call
        .arg(1)
        .as_number()
        .ok_or_else(|| protocol("the tolerance is a number"))?;
    Ok(
        correlation_matrix_defect(&matrix, tolerance)
            .map_or(JsValue::Null, |defect| defect.to_js()),
    )
}
