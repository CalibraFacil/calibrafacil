//! Expected values come from the reference under tsx (Node 26.13.1), by
//! `tokenizeFormula` with `mergeFormulaLimits(...)`; the wire cases of
//! `api/syntax/reference_cases.jsonl` cover the rest, limit by limit.

use super::*;
use crate::parser::options::{DEFAULT_FORMULA_LIMITS, FormulaLimits};
use crate::value::tjson;

fn limits(update: impl FnOnce(&mut FormulaLimits)) -> FormulaLimits {
    let mut limits = DEFAULT_FORMULA_LIMITS;
    update(&mut limits);
    limits
}

fn big() -> FormulaLimits {
    limits(|limits| limits.max_expression_length = 100_000.0)
}

fn tokens_text(tokens: &[Token]) -> String {
    tjson::encode_to_string(&JsValue::Array(tokens.iter().map(Token::to_js).collect()))
}

fn error_text(error: &EngineError) -> String {
    format!(
        "{} {} {}",
        error.code.as_str(),
        error.message,
        error
            .details
            .as_ref()
            .map_or(String::new(), |details| tjson::encode_to_string(
                &JsValue::object(details.clone())
            ))
    )
}

#[test]
fn tokens_carry_their_type_value_and_utf16_position() {
    let tokens = tokenize_formula("a + 1.5e3*(b,2) ^ .5", &DEFAULT_FORMULA_LIMITS).unwrap();
    assert_eq!(
        tokens_text(&tokens),
        r#"[{"type":"identifier","value":"a","position":0},{"type":"operator","value":"+","position":2},{"type":"number","value":"1.5e3","position":4},{"type":"operator","value":"*","position":9},{"type":"paren","value":"(","position":10},{"type":"identifier","value":"b","position":11},{"type":"comma","value":",","position":12},{"type":"number","value":"2","position":13},{"type":"paren","value":")","position":14},{"type":"operator","value":"^","position":16},{"type":"number","value":".5","position":18},{"type":"eof","value":"","position":20}]"#
    );
    let tokens = tokenize_formula("  x\t\n\r+ 5.", &DEFAULT_FORMULA_LIMITS).unwrap();
    assert_eq!(
        tokens_text(&tokens),
        r#"[{"type":"identifier","value":"x","position":2},{"type":"operator","value":"+","position":6},{"type":"number","value":"5.","position":8},{"type":"eof","value":"","position":10}]"#
    );
    let tokens = tokenize_formula("", &DEFAULT_FORMULA_LIMITS).unwrap();
    assert_eq!(
        tokens_text(&tokens),
        r#"[{"type":"eof","value":"","position":0}]"#
    );
}

#[test]
fn a_literal_takes_every_dot_it_can_and_the_validator_decides() {
    let values = |text: &str| -> Result<Vec<String>, String> {
        tokenize_formula(text, &DEFAULT_FORMULA_LIMITS)
            .map(|tokens| tokens.iter().map(|token| token.value.clone()).collect())
            .map_err(|error| error.code.as_str().to_owned())
    };
    assert_eq!(values("1.2.3").unwrap(), ["1.2", ".3", ""]);
    assert_eq!(values("1e5e5").unwrap(), ["1e5", "e5", ""]);
    assert_eq!(values("1..2").unwrap(), ["1.", ".2", ""]);
    assert_eq!(values(".5.5"), Err("INVALID_NUMERIC_INPUT".to_owned()));
    assert_eq!(values("5.e1").unwrap(), ["5.e1", ""]);
    assert_eq!(values("1e"), Err("ERR_INVALID_TOKEN".to_owned()));
    assert_eq!(values("."), Err("ERR_INVALID_TOKEN".to_owned()));
}

#[test]
fn the_length_limit_counts_utf16_units_and_comes_first() {
    let at = |text: &str, max: f64| {
        tokenize_formula(text, &limits(|limits| limits.max_expression_length = max))
    };
    assert_eq!(
        error_text(&at("\u{e9}", 0.0).unwrap_err()),
        r#"ERR_EXPRESSION_TOO_LONG Formula exceeds the configured expression length limit. {"maxExpressionLength":0,"actualLength":1}"#
    );
    assert_eq!(
        error_text(&at("\u{e9}", 1.0).unwrap_err()),
        r#"ERR_INVALID_TOKEN Formula contains an unsupported token. {"token":"é","position":0}"#
    );
    assert_eq!(
        error_text(&at("x😀", 2.0).unwrap_err()),
        r#"ERR_EXPRESSION_TOO_LONG Formula exceeds the configured expression length limit. {"maxExpressionLength":2,"actualLength":3}"#
    );
    assert_eq!(
        error_text(&at("$$$$", 3.0).unwrap_err()),
        r#"ERR_EXPRESSION_TOO_LONG Formula exceeds the configured expression length limit. {"maxExpressionLength":3,"actualLength":4}"#
    );
    assert!(at("", 0.0).is_ok());
    assert!(at("x", f64::NAN).is_ok());
    assert!(at("xx", 1.5).is_err());
}

#[test]
fn a_character_outside_the_basic_multilingual_plane_is_reported_whole() {
    // The reference reports `token: "\ud83d"`, the first half of the pair, at
    // position 1: DIVERGENCES.md.
    let error = tokenize_formula("x😀", &DEFAULT_FORMULA_LIMITS).unwrap_err();
    assert_eq!(
        error_text(&error),
        r#"ERR_INVALID_TOKEN Formula contains an unsupported token. {"token":"😀","position":1}"#
    );
    let error = tokenize_formula("😀x", &DEFAULT_FORMULA_LIMITS).unwrap_err();
    assert_eq!(
        error.detail("position").and_then(JsValue::as_number),
        Some(0.0)
    );
    let error = tokenize_formula("1 + 𝟘", &DEFAULT_FORMULA_LIMITS).unwrap_err();
    assert_eq!(
        error_text(&error),
        r#"ERR_INVALID_TOKEN Formula contains an unsupported token. {"token":"𝟘","position":4}"#
    );
}

#[test]
fn the_first_error_in_reading_order_wins() {
    let error = tokenize_formula("1e + $", &DEFAULT_FORMULA_LIMITS).unwrap_err();
    assert_eq!(
        error_text(&error),
        r#"ERR_INVALID_TOKEN Malformed numeric exponent. {"position":1}"#
    );
    let error = tokenize_formula("$ + 1e", &DEFAULT_FORMULA_LIMITS).unwrap_err();
    assert_eq!(error.message, "Formula contains an unsupported token.");
    let small = limits(|limits| {
        limits.max_identifier_length = 1.0;
        limits.max_number_literal_length = 2.0;
    });
    let error = tokenize_formula("ab 123", &small).unwrap_err();
    assert_eq!(error.code, ErrorCode::IdentifierTooLong);
    let error = tokenize_formula("123 ab", &small).unwrap_err();
    assert_eq!(error.code, ErrorCode::NumberLiteralTooLong);
    let error = tokenize_formula(
        "eval 123",
        &limits(|limits| limits.max_number_literal_length = 2.0),
    )
    .unwrap_err();
    assert_eq!(error.code, ErrorCode::ReservedIdentifier);
}

#[test]
fn a_hundred_thousand_characters_are_tokenized_within_the_limit_and_refused_beyond() {
    let chain = format!("x{}", "+x".repeat(49_999));
    assert_eq!(chain.len(), 99_999);
    let tokens = tokenize_formula(&chain, &big()).unwrap();
    assert_eq!(tokens.len(), 100_000);
    assert_eq!(tokens.last().unwrap().position, 99_999);
    assert_eq!(
        error_text(&tokenize_formula(&chain, &DEFAULT_FORMULA_LIMITS).unwrap_err()),
        r#"ERR_EXPRESSION_TOO_LONG Formula exceeds the configured expression length limit. {"maxExpressionLength":2000,"actualLength":99999}"#
    );
    let past = format!("{chain}xx");
    assert_eq!(
        error_text(&tokenize_formula(&past, &big()).unwrap_err()),
        r#"ERR_EXPRESSION_TOO_LONG Formula exceeds the configured expression length limit. {"maxExpressionLength":100000,"actualLength":100001}"#
    );
    assert_eq!(
        tokenize_formula(&"(".repeat(100_000), &big())
            .unwrap()
            .len(),
        100_001
    );
    let spaces = format!("{}x", " ".repeat(99_999));
    let tokens = tokenize_formula(&spaces, &big()).unwrap();
    assert_eq!(tokens.first().unwrap().position, 99_999);
    let bad_at_the_end = format!("{}$", "x ".repeat(49_999));
    assert_eq!(
        error_text(&tokenize_formula(&bad_at_the_end, &big()).unwrap_err()),
        r#"ERR_INVALID_TOKEN Formula contains an unsupported token. {"token":"$","position":99998}"#
    );
}

#[test]
fn a_hundred_thousand_digits_or_letters_meet_their_own_limit() {
    let digits = "1".repeat(100_000);
    let error = tokenize_formula(&digits, &big()).unwrap_err();
    assert_eq!(error.code, ErrorCode::NumberLiteralTooLong);
    assert_eq!(
        error.message,
        "Number literal exceeds the configured length limit."
    );
    assert_eq!(
        error
            .detail("literal")
            .and_then(JsValue::as_str)
            .map(str::len),
        Some(100_000)
    );
    assert_eq!(
        error
            .detail("maxNumberLiteralLength")
            .and_then(JsValue::as_number),
        Some(128.0)
    );
    let allowed = limits(|limits| {
        limits.max_expression_length = 100_000.0;
        limits.max_number_literal_length = 100_000.0;
        limits.max_significant_digits = Some(10.0);
    });
    let error = tokenize_formula(&digits, &allowed).unwrap_err();
    assert_eq!(error.code, ErrorCode::InvalidNumericInput);
    assert_eq!(
        error
            .detail("significantDigits")
            .and_then(JsValue::as_number),
        Some(100_000.0)
    );
    let all = limits(|limits| {
        limits.max_expression_length = 100_000.0;
        limits.max_number_literal_length = 100_000.0;
        limits.max_significant_digits = Some(100_000.0);
    });
    assert_eq!(tokenize_formula(&digits, &all).unwrap().len(), 2);

    let letters = "a".repeat(100_000);
    let error = tokenize_formula(&letters, &big()).unwrap_err();
    assert_eq!(error.code, ErrorCode::IdentifierTooLong);
    assert_eq!(
        error
            .detail("identifier")
            .and_then(JsValue::as_str)
            .map(str::len),
        Some(100_000)
    );
    let long_names = limits(|limits| {
        limits.max_expression_length = 100_000.0;
        limits.max_identifier_length = 100_000.0;
    });
    assert_eq!(tokenize_formula(&letters, &long_names).unwrap().len(), 2);
}
