//! Expected values come from the reference under tsx (Node 26.13.1):
//! `JSON.stringify(mergeFormulaLimits(...))`.

use super::*;
use crate::value::tjson;

fn text(limits: &FormulaLimits) -> String {
    tjson::encode_to_string(&limits.to_js())
}

#[test]
fn the_defaults_are_the_references() {
    assert_eq!(
        text(&merge_formula_limits(&FormulaLimitOverrides::default())),
        r#"{"maxExpressionLength":2000,"maxAstDepth":256,"maxAstNodes":512,"maxIdentifierLength":96,"maxNumberLiteralLength":128,"maxExponentMagnitude":12}"#
    );
    assert_eq!(
        merge_formula_limits(&FormulaLimitOverrides::default()),
        DEFAULT_FORMULA_LIMITS
    );
}

#[test]
fn an_override_replaces_its_default_and_significant_digits_are_kept_when_given() {
    let overrides = FormulaLimitOverrides {
        max_ast_depth: Some(3.0),
        max_significant_digits: Some(5.0),
        ..FormulaLimitOverrides::default()
    };
    assert_eq!(
        text(&merge_formula_limits(&overrides)),
        r#"{"maxExpressionLength":2000,"maxAstDepth":3,"maxAstNodes":512,"maxIdentifierLength":96,"maxNumberLiteralLength":128,"maxExponentMagnitude":12,"maxSignificantDigits":5}"#
    );
}

#[test]
fn a_number_literal_is_held_to_its_length_when_no_digit_limit_is_given() {
    assert_eq!(DEFAULT_FORMULA_LIMITS.significant_digits_limit(), 128.0);
    let limits = FormulaLimits {
        max_significant_digits: Some(24.0),
        ..DEFAULT_FORMULA_LIMITS
    };
    assert_eq!(limits.significant_digits_limit(), 24.0);
}
