//! Port of `src/engine/create.ts`: `createCalculationEngine` and the engine's
//! methods. `evaluateMeasurementModel` is compiled with the `wave-model`
//! feature (`gum::measurement`).

use crate::details;
use crate::engine::options::{NormalizedCalculationEngineOptions, normalize_engine_options};
use crate::errors::{EngineError, ErrorCode, Failure, make_error};
use crate::formula::compiled::{
    CompiledFormula, FormulaEvaluationResult, compile_formula_internal, compile_formula_text,
    split_formula_options,
};
#[cfg(feature = "wave-model")]
use crate::gum::measurement::{MeasurementModelResult, evaluate_measurement_model_internal};
use crate::validation::shape::value_kind;
use crate::value::JsValue;

/// The formula argument of `evaluateFormula`: a value as the caller gave it
/// (a string is compiled), or a formula this engine's caller compiled before.
#[derive(Clone, Copy, Debug)]
pub enum FormulaArgument<'a> {
    Value(&'a JsValue),
    Compiled(&'a CompiledFormula),
}

/// `CalculationEngine` (`DefaultCalculationEngine`).
#[derive(Clone, Debug)]
pub struct CalculationEngine {
    options: NormalizedCalculationEngineOptions,
}

/// `createCalculationEngine(options)`: `None` and `undefined` are `{}`.
pub fn create_calculation_engine(
    options: Option<&JsValue>,
) -> Result<CalculationEngine, EngineError> {
    Ok(CalculationEngine {
        options: normalize_engine_options(options)?,
    })
}

impl CalculationEngine {
    /// An engine with options already normalized.
    #[must_use]
    pub fn from_options(options: NormalizedCalculationEngineOptions) -> CalculationEngine {
        CalculationEngine { options }
    }

    /// `options`.
    #[must_use]
    pub fn options(&self) -> &NormalizedCalculationEngineOptions {
        &self.options
    }

    /// `compileFormula(expression, options = {})`.
    pub fn compile_formula(
        &self,
        expression: &JsValue,
        options: Option<&JsValue>,
    ) -> Result<CompiledFormula, Failure> {
        compile_formula_internal(expression, &self.options, options)
    }

    /// `evaluateFormula(expression, inputs, options = {})`. Both kinds of
    /// option hold for both kinds of formula: the options are split and
    /// checked first, then a string is compiled with the compile options, and a
    /// compiled formula is checked against this engine's options and the
    /// allowed variables.
    pub fn evaluate_formula(
        &self,
        expression: FormulaArgument<'_>,
        inputs: &JsValue,
        options: Option<&JsValue>,
    ) -> Result<FormulaEvaluationResult, Failure> {
        let (compile, evaluation) = split_formula_options(options)?;
        let compiled = match expression {
            FormulaArgument::Value(JsValue::String(text)) => {
                return compile_formula_text(text, &self.options, &compile)?
                    .evaluate_with(inputs, evaluation);
            }
            FormulaArgument::Value(other) => {
                return Err(make_error(
                    ErrorCode::InvalidInputShape,
                    "Formula must be a string or a CompiledFormula returned by this package.",
                    Some(details! { "path" => "formula", "valueType" => value_kind(other) }),
                )
                .into());
            }
            FormulaArgument::Compiled(compiled) => compiled,
        };
        compiled.assert_compatible_with_options(&self.options)?;
        if let Some(allowed) = &compile.allowed_variables {
            for variable in compiled.variables() {
                if !allowed.contains(variable) {
                    return Err(make_error(
                        ErrorCode::UnknownIdentifier,
                        "Formula references an unknown identifier.",
                        Some(details! { "identifier" => variable }),
                    )
                    .into());
                }
            }
        }
        compiled.evaluate_with(inputs, evaluation)
    }

    /// `evaluateMeasurementModel(input)`: the model as the caller gave it,
    /// its formula as text.
    #[cfg(feature = "wave-model")]
    pub fn evaluate_measurement_model(
        &self,
        input: &JsValue,
    ) -> Result<MeasurementModelResult, Failure> {
        evaluate_measurement_model_internal(input, &self.options)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::numeric::types::NumericOutput;
    use crate::value::tjson::decode_text;

    fn value(text: &str) -> JsValue {
        decode_text(text).unwrap()
    }

    fn engine(options: &str) -> CalculationEngine {
        create_calculation_engine(Some(&value(options))).unwrap()
    }

    fn code(result: Result<FormulaEvaluationResult, Failure>) -> &'static str {
        match result {
            Err(Failure::Engine(error)) => error.code.as_str(),
            Err(Failure::Unmodelled(_)) => "unmodelled",
            Ok(_) => "ok",
        }
    }

    /// A formula compiled by one engine and evaluated by another with other
    /// options is refused; by its own engine, or by one with the same options,
    /// it is accepted, and the allowed variables of the call are checked.
    #[test]
    fn a_compiled_formula_is_checked_against_the_engine() {
        let decimal = engine(r#"{"numericMode":"decimal"}"#);
        let number = engine(r#"{"numericMode":"number"}"#);
        let compiled = decimal
            .compile_formula(&JsValue::from("a * 2"), None)
            .unwrap();
        let inputs = value(r#"{"a":"1.5"}"#);
        let result = decimal
            .evaluate_formula(FormulaArgument::Compiled(&compiled), &inputs, None)
            .unwrap();
        assert_eq!(result.value, NumericOutput::Text("3".to_owned()));
        let same = engine("{}");
        assert_eq!(
            code(same.evaluate_formula(FormulaArgument::Compiled(&compiled), &inputs, None)),
            "ok"
        );
        assert_eq!(
            code(number.evaluate_formula(FormulaArgument::Compiled(&compiled), &inputs, None)),
            "INCOMPATIBLE_COMPILED_FORMULA"
        );
        assert_eq!(
            code(decimal.evaluate_formula(
                FormulaArgument::Compiled(&compiled),
                &inputs,
                Some(&value(r#"{"allowedVariables":["b"]}"#)),
            )),
            "ERR_UNKNOWN_IDENTIFIER"
        );
        assert_eq!(
            code(decimal.evaluate_formula(
                FormulaArgument::Value(&JsValue::Number(1.0)),
                &inputs,
                None
            )),
            "INVALID_INPUT_SHAPE"
        );
    }
}
