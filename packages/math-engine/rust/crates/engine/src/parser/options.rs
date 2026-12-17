//! Port of `src/parser/options.ts`.
//!
//! The limits are numbers as JavaScript has them (`f64`), not counts: the
//! internal operations of the reference take whatever limits the caller gives
//! (`NaN`, a fraction, a negative number), and a comparison against one behaves
//! as JavaScript's does. Through the engine's options they are integers in
//! range (`engine::options`).

use crate::value::JsValue;

/// `FormulaLimits`.
#[derive(Clone, Debug, PartialEq)]
pub struct FormulaLimits {
    pub max_expression_length: f64,
    pub max_ast_depth: f64,
    pub max_ast_nodes: f64,
    pub max_identifier_length: f64,
    pub max_number_literal_length: f64,
    pub max_exponent_magnitude: f64,
    /// `maxSignificantDigits?`: `None` is "not given", and a number literal is
    /// then held to `max_number_literal_length` digits.
    pub max_significant_digits: Option<f64>,
}

/// `DEFAULT_FORMULA_LIMITS`.
pub const DEFAULT_FORMULA_LIMITS: FormulaLimits = FormulaLimits {
    max_expression_length: 2000.0,
    max_ast_depth: 256.0,
    max_ast_nodes: 512.0,
    max_identifier_length: 96.0,
    max_number_literal_length: 128.0,
    max_exponent_magnitude: 12.0,
    max_significant_digits: None,
};

impl FormulaLimits {
    /// `limits.maxSignificantDigits ?? limits.maxNumberLiteralLength`, the digit
    /// limit of a number literal.
    #[must_use]
    pub fn significant_digits_limit(&self) -> f64 {
        self.max_significant_digits
            .unwrap_or(self.max_number_literal_length)
    }

    /// The object the reference's `mergeFormulaLimits` returns, in its key
    /// order (`maxSignificantDigits` last, and only when given).
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        let mut entries = vec![
            (
                "maxExpressionLength".to_owned(),
                JsValue::from(self.max_expression_length),
            ),
            ("maxAstDepth".to_owned(), JsValue::from(self.max_ast_depth)),
            ("maxAstNodes".to_owned(), JsValue::from(self.max_ast_nodes)),
            (
                "maxIdentifierLength".to_owned(),
                JsValue::from(self.max_identifier_length),
            ),
            (
                "maxNumberLiteralLength".to_owned(),
                JsValue::from(self.max_number_literal_length),
            ),
            (
                "maxExponentMagnitude".to_owned(),
                JsValue::from(self.max_exponent_magnitude),
            ),
        ];
        if let Some(digits) = self.max_significant_digits {
            entries.push(("maxSignificantDigits".to_owned(), JsValue::from(digits)));
        }
        JsValue::object(entries)
    }
}

/// `Partial<FormulaLimits>`: a field that is `None` is absent, `undefined` or
/// `null`, which `??` reads alike.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct FormulaLimitOverrides {
    pub max_expression_length: Option<f64>,
    pub max_ast_depth: Option<f64>,
    pub max_ast_nodes: Option<f64>,
    pub max_identifier_length: Option<f64>,
    pub max_number_literal_length: Option<f64>,
    pub max_exponent_magnitude: Option<f64>,
    pub max_significant_digits: Option<f64>,
}

/// `mergeFormulaLimits`: each limit the overrides give, the default otherwise.
/// `maxSignificantDigits` has no default and is kept only when given (dropping
/// it made `parseFormula` accept a literal that `compileFormula` then refused).
#[must_use]
pub fn merge_formula_limits(overrides: &FormulaLimitOverrides) -> FormulaLimits {
    FormulaLimits {
        max_expression_length: overrides
            .max_expression_length
            .unwrap_or(DEFAULT_FORMULA_LIMITS.max_expression_length),
        max_ast_depth: overrides
            .max_ast_depth
            .unwrap_or(DEFAULT_FORMULA_LIMITS.max_ast_depth),
        max_ast_nodes: overrides
            .max_ast_nodes
            .unwrap_or(DEFAULT_FORMULA_LIMITS.max_ast_nodes),
        max_identifier_length: overrides
            .max_identifier_length
            .unwrap_or(DEFAULT_FORMULA_LIMITS.max_identifier_length),
        max_number_literal_length: overrides
            .max_number_literal_length
            .unwrap_or(DEFAULT_FORMULA_LIMITS.max_number_literal_length),
        max_exponent_magnitude: overrides
            .max_exponent_magnitude
            .unwrap_or(DEFAULT_FORMULA_LIMITS.max_exponent_magnitude),
        max_significant_digits: overrides.max_significant_digits,
    }
}

#[cfg(test)]
mod tests;
