//! Port of `src/parser/tokenizer.ts`.
//!
//! The reference indexes the expression by UTF-16 code unit, and so do the
//! lengths and positions here (README rule 4). Every character a token is made
//! of is ASCII, and the first character that is not stops the tokenizer with an
//! error, so while the tokenizer is still going every byte it has passed is one
//! code unit, and a byte offset is the reference's `index`.

use crate::details;
use crate::errors::{EngineError, ErrorCode, make_error};
use crate::js;
use crate::numeric::validation::{NumericValidationLimits, validate_numeric_string_text};
use crate::parser::identifiers::assert_safe_identifier;
use crate::parser::options::FormulaLimits;
use crate::value::JsValue;

/// `TokenType`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TokenType {
    Number,
    Identifier,
    Operator,
    Paren,
    Comma,
    Eof,
}

impl TokenType {
    /// The type's name as the reference writes it.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            TokenType::Number => "number",
            TokenType::Identifier => "identifier",
            TokenType::Operator => "operator",
            TokenType::Paren => "paren",
            TokenType::Comma => "comma",
            TokenType::Eof => "eof",
        }
    }
}

/// `Token`: `position` is in UTF-16 code units.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Token {
    pub kind: TokenType,
    pub value: String,
    pub position: usize,
}

impl Token {
    fn new(kind: TokenType, value: &str, position: usize) -> Token {
        Token {
            kind,
            value: value.to_owned(),
            position,
        }
    }

    /// Whether this is the operator, parenthesis or comma `value`.
    #[must_use]
    pub fn is(&self, kind: TokenType, value: &str) -> bool {
        self.kind == kind && self.value == value
    }

    /// The object the reference's tokenizer builds: `type`, `value`, `position`.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        JsValue::object(vec![
            ("type".to_owned(), JsValue::from(self.kind.as_str())),
            ("value".to_owned(), JsValue::from(&self.value)),
            ("position".to_owned(), JsValue::from_usize(self.position)),
        ])
    }
}

fn is_digit(byte: Option<u8>) -> bool {
    byte.is_some_and(|byte| byte.is_ascii_digit())
}

fn is_identifier_start(byte: u8) -> bool {
    byte.is_ascii_alphabetic() || byte == b'_'
}

fn is_identifier_part(byte: Option<u8>) -> bool {
    byte.is_some_and(|byte| is_identifier_start(byte) || byte.is_ascii_digit())
}

fn is_whitespace(byte: u8) -> bool {
    matches!(byte, b' ' | b'\t' | b'\n' | b'\r')
}

/// The limits `validateNumericString` is given for a number literal, by the
/// tokenizer and by the validator alike.
#[must_use]
pub fn number_literal_limits(limits: &FormulaLimits) -> NumericValidationLimits {
    NumericValidationLimits {
        max_exponent_magnitude: limits.max_exponent_magnitude,
        max_input_length: limits.max_number_literal_length,
        max_significant_digits: limits.significant_digits_limit(),
        label: Some("number literal".to_owned()),
        allow_positive_infinity: false,
        require_number_safe_for_double: false,
    }
}

/// `tokenizeFormula`. The tokens end with one of type `eof`, at the length of
/// the expression.
///
/// A character outside the Basic Multilingual Plane reaches the reference's
/// "unsupported token" branch as the first half of its surrogate pair, which a
/// Rust string cannot hold; the error here names the whole character, at the
/// same `position` (DIVERGENCES.md).
pub fn tokenize_formula(
    expression: &str,
    limits: &FormulaLimits,
) -> Result<Vec<Token>, EngineError> {
    let length = js::utf16_len(expression);
    if js::usize_to_f64(length) > limits.max_expression_length {
        return Err(make_error(
            ErrorCode::ExpressionTooLong,
            "Formula exceeds the configured expression length limit.",
            Some(details! {
                "maxExpressionLength" => limits.max_expression_length,
                "actualLength" => JsValue::from_usize(length),
            }),
        ));
    }

    let bytes = expression.as_bytes();
    let at = |index: usize| bytes.get(index).copied();
    let slice = |start: usize, end: usize| expression.get(start..end).unwrap_or_default();
    let literal_limits = number_literal_limits(limits);
    let mut tokens: Vec<Token> = Vec::new();
    let mut index = 0usize;

    while let Some(byte) = at(index) {
        if is_whitespace(byte) {
            index = index.saturating_add(1);
            continue;
        }

        if byte.is_ascii_digit() || (byte == b'.' && is_digit(at(index.saturating_add(1)))) {
            let start = index;
            if byte == b'.' {
                index = index.saturating_add(1);
            }
            while is_digit(at(index)) {
                index = index.saturating_add(1);
            }
            if at(index) == Some(b'.') {
                index = index.saturating_add(1);
                while is_digit(at(index)) {
                    index = index.saturating_add(1);
                }
            }
            if matches!(at(index), Some(b'e' | b'E')) {
                let exponent_start = index;
                index = index.saturating_add(1);
                if matches!(at(index), Some(b'+' | b'-')) {
                    index = index.saturating_add(1);
                }
                let digits_start = index;
                while is_digit(at(index)) {
                    index = index.saturating_add(1);
                }
                if digits_start == index {
                    return Err(make_error(
                        ErrorCode::InvalidToken,
                        "Malformed numeric exponent.",
                        Some(details! { "position" => JsValue::from_usize(exponent_start) }),
                    ));
                }
            }
            let value = slice(start, index);
            if js::usize_to_f64(index.saturating_sub(start)) > limits.max_number_literal_length {
                return Err(make_error(
                    ErrorCode::NumberLiteralTooLong,
                    "Number literal exceeds the configured length limit.",
                    Some(details! {
                        "literal" => value,
                        "maxNumberLiteralLength" => limits.max_number_literal_length,
                    }),
                ));
            }
            validate_numeric_string_text(value, &literal_limits)?;
            tokens.push(Token::new(TokenType::Number, value, start));
            continue;
        }

        if is_identifier_start(byte) {
            let start = index;
            index = index.saturating_add(1);
            while is_identifier_part(at(index)) {
                index = index.saturating_add(1);
            }
            let identifier = slice(start, index);
            assert_safe_identifier(identifier, limits.max_identifier_length)?;
            tokens.push(Token::new(TokenType::Identifier, identifier, start));
            continue;
        }

        let kind = match byte {
            b'+' | b'-' | b'*' | b'/' | b'^' => Some(TokenType::Operator),
            b'(' | b')' => Some(TokenType::Paren),
            b',' => Some(TokenType::Comma),
            _ => None,
        };
        if let Some(kind) = kind {
            tokens.push(Token::new(
                kind,
                slice(index, index.saturating_add(1)),
                index,
            ));
            index = index.saturating_add(1);
            continue;
        }

        let character = expression
            .get(index..)
            .and_then(|rest| rest.chars().next())
            .unwrap_or(char::REPLACEMENT_CHARACTER);
        return Err(make_error(
            ErrorCode::InvalidToken,
            "Formula contains an unsupported token.",
            Some(details! {
                "token" => character.to_string(),
                "position" => JsValue::from_usize(index),
            }),
        ));
    }

    tokens.push(Token::new(TokenType::Eof, "", length));
    Ok(tokens)
}

#[cfg(test)]
mod tests;
