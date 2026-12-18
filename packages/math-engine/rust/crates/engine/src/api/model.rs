//! The ops of the `wave-model` area, answered as `rust/conformance/dispatch.ts`
//! does:
//!
//! - `engine.evaluateMeasurementModel [input]` → the result as it is (numbers
//!   in number mode, texts in decimal mode). The engine is
//!   `createCalculationEngine(engine)`, or `createCalculationEngine()` when the
//!   request has no `engine` key; its failure is the answer. A missing `input`
//!   is `undefined`, which the model refuses as it refuses any non-object.

use super::{Call, OpResult};
use crate::engine::create::create_calculation_engine;

/// The `wave-model` area's [`super::AreaDispatch`]: `None` for an op it does
/// not answer.
pub fn dispatch(call: &Call<'_>) -> Option<OpResult> {
    match call.op {
        "engine.evaluateMeasurementModel" => Some(evaluate_op(call)),
        _ => None,
    }
}

fn evaluate_op(call: &Call<'_>) -> OpResult {
    let engine = create_calculation_engine(call.engine)?;
    let result = engine.evaluate_measurement_model(call.arg(0))?;
    Ok(result.to_js())
}
