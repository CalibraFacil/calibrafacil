//! A strict JSON text reader and writer (RFC 8259).
//!
//! The reader refuses what `JSON.parse` would take but the wire must not
//! carry: duplicate keys (which `JSON.parse` resolves silently, last one
//! winning), lone surrogates (`"\ud800"`), and anything after the value. It
//! refuses nesting deeper than [`MAX_DEPTH`], so hostile input cannot exhaust
//! the stack of this reader or of anything that walks the tree it returns.
//! Numbers are read by `numeric::number_text::parse_number`, the one place a
//! text becomes a number (rule 5), and written by `number_to_string`, as
//! `JSON.stringify` writes them.

use std::collections::BTreeSet;

use crate::numeric::number_text::{number_to_string, parse_number};

/// The deepest nesting of arrays and objects accepted. A formula's tree is at
/// most `maxAstDepth` deep (500 at most, `src/engine/options.ts`) and takes at
/// most two JSON levels per AST level.
pub const MAX_DEPTH: usize = 1200;

/// A JSON value. Object members keep their order.
#[derive(Clone, Debug)]
pub enum Json {
    Null,
    Bool(bool),
    Number(f64),
    String(String),
    Array(Vec<Json>),
    Object(Vec<(String, Json)>),
}

impl Json {
    /// The member `key` of an object.
    #[must_use]
    pub fn get(&self, key: &str) -> Option<&Json> {
        match self {
            Json::Object(members) => members
                .iter()
                .find(|(name, _)| name == key)
                .map(|(_, value)| value),
            _ => None,
        }
    }

    /// The text of a string.
    #[must_use]
    pub fn as_str(&self) -> Option<&str> {
        match self {
            Json::String(text) => Some(text),
            _ => None,
        }
    }
}

/// Why a text is not accepted, and the byte offset where that was found.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct JsonError {
    pub offset: usize,
    pub message: &'static str,
}

impl std::fmt::Display for JsonError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(formatter, "{} at byte {}", self.message, self.offset)
    }
}

/// Reads one JSON value that is the whole of `text` (whitespace around it allowed).
pub fn parse(text: &str) -> Result<Json, JsonError> {
    let mut parser = Parser {
        text,
        bytes: text.as_bytes(),
        position: 0,
    };
    parser.skip_whitespace();
    let value = parser.value(0)?;
    parser.skip_whitespace();
    if parser.position < parser.bytes.len() {
        return Err(parser.error("unexpected data after the value"));
    }
    Ok(value)
}

struct Parser<'a> {
    text: &'a str,
    bytes: &'a [u8],
    position: usize,
}

impl Parser<'_> {
    fn error(&self, message: &'static str) -> JsonError {
        JsonError {
            offset: self.position,
            message,
        }
    }

    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.position).copied()
    }

    fn advance(&mut self) {
        // position never exceeds bytes.len(), so this cannot saturate.
        self.position = self.position.saturating_add(1);
    }

    fn skip_whitespace(&mut self) {
        while let Some(b' ' | b'\t' | b'\n' | b'\r') = self.peek() {
            self.advance();
        }
    }

    fn expect_literal(&mut self, literal: &'static str, value: Json) -> Result<Json, JsonError> {
        let end = self.position.saturating_add(literal.len());
        if self.bytes.get(self.position..end) == Some(literal.as_bytes()) {
            self.position = end;
            Ok(value)
        } else {
            Err(self.error("invalid literal"))
        }
    }

    fn value(&mut self, depth: usize) -> Result<Json, JsonError> {
        match self.peek() {
            None => Err(self.error("unexpected end of input")),
            Some(b'n') => self.expect_literal("null", Json::Null),
            Some(b't') => self.expect_literal("true", Json::Bool(true)),
            Some(b'f') => self.expect_literal("false", Json::Bool(false)),
            Some(b'"') => self.string().map(Json::String),
            Some(b'[') => self.array(depth),
            Some(b'{') => self.object(depth),
            Some(b'-' | b'0'..=b'9') => self.number(),
            Some(_) => Err(self.error("unexpected character")),
        }
    }

    fn enter(&self, depth: usize) -> Result<usize, JsonError> {
        let deeper = depth.saturating_add(1);
        if deeper > MAX_DEPTH {
            Err(self.error("nesting too deep"))
        } else {
            Ok(deeper)
        }
    }

    fn array(&mut self, depth: usize) -> Result<Json, JsonError> {
        let depth = self.enter(depth)?;
        self.advance();
        let mut elements = Vec::new();
        self.skip_whitespace();
        if self.peek() == Some(b']') {
            self.advance();
            return Ok(Json::Array(elements));
        }
        loop {
            self.skip_whitespace();
            elements.push(self.value(depth)?);
            self.skip_whitespace();
            match self.peek() {
                Some(b',') => self.advance(),
                Some(b']') => {
                    self.advance();
                    return Ok(Json::Array(elements));
                }
                _ => return Err(self.error("expected ',' or ']'")),
            }
        }
    }

    fn object(&mut self, depth: usize) -> Result<Json, JsonError> {
        let depth = self.enter(depth)?;
        self.advance();
        let mut members = Vec::new();
        let mut seen = BTreeSet::new();
        self.skip_whitespace();
        if self.peek() == Some(b'}') {
            self.advance();
            return Ok(Json::Object(members));
        }
        loop {
            self.skip_whitespace();
            if self.peek() != Some(b'"') {
                return Err(self.error("expected a string key"));
            }
            let key_offset = self.position;
            let key = self.string()?;
            if !seen.insert(key.clone()) {
                return Err(JsonError {
                    offset: key_offset,
                    message: "duplicate key",
                });
            }
            self.skip_whitespace();
            if self.peek() != Some(b':') {
                return Err(self.error("expected ':'"));
            }
            self.advance();
            self.skip_whitespace();
            let value = self.value(depth)?;
            members.push((key, value));
            self.skip_whitespace();
            match self.peek() {
                Some(b',') => self.advance(),
                Some(b'}') => {
                    self.advance();
                    return Ok(Json::Object(members));
                }
                _ => return Err(self.error("expected ',' or '}'")),
            }
        }
    }

    fn hex4(&mut self) -> Result<u32, JsonError> {
        let mut value = 0u32;
        for _ in 0..4 {
            let digit = match self.peek() {
                Some(byte @ b'0'..=b'9') => byte.wrapping_sub(b'0'),
                Some(byte @ b'a'..=b'f') => byte.wrapping_sub(b'a').wrapping_add(10),
                Some(byte @ b'A'..=b'F') => byte.wrapping_sub(b'A').wrapping_add(10),
                _ => return Err(self.error("invalid \\u escape")),
            };
            // Four hex digits: value stays below 2^16.
            value = (value << 4) | u32::from(digit);
            self.advance();
        }
        Ok(value)
    }

    fn string(&mut self) -> Result<String, JsonError> {
        self.advance();
        let mut out = String::new();
        let mut run_start = self.position;
        loop {
            match self.peek() {
                None => return Err(self.error("unterminated string")),
                Some(b'"') => {
                    out.push_str(self.text.get(run_start..self.position).unwrap_or_default());
                    self.advance();
                    return Ok(out);
                }
                Some(b'\\') => {
                    out.push_str(self.text.get(run_start..self.position).unwrap_or_default());
                    self.advance();
                    let escaped = match self.peek() {
                        Some(b'"') => '"',
                        Some(b'\\') => '\\',
                        Some(b'/') => '/',
                        Some(b'b') => '\u{8}',
                        Some(b'f') => '\u{c}',
                        Some(b'n') => '\n',
                        Some(b'r') => '\r',
                        Some(b't') => '\t',
                        Some(b'u') => {
                            self.advance();
                            let unit = self.hex4()?;
                            let character = self.unicode_escape(unit)?;
                            out.push(character);
                            run_start = self.position;
                            continue;
                        }
                        _ => return Err(self.error("invalid escape")),
                    };
                    out.push(escaped);
                    self.advance();
                    run_start = self.position;
                }
                Some(0x00..=0x1f) => return Err(self.error("control character in string")),
                Some(_) => self.advance(),
            }
        }
    }

    fn unicode_escape(&mut self, unit: u32) -> Result<char, JsonError> {
        match unit {
            0xD800..=0xDBFF => {
                if self
                    .bytes
                    .get(self.position..self.position.saturating_add(2))
                    != Some(b"\\u".as_slice())
                {
                    return Err(self.error("lone surrogate"));
                }
                self.position = self.position.saturating_add(2);
                let low = self.hex4()?;
                if !(0xDC00..=0xDFFF).contains(&low) {
                    return Err(self.error("lone surrogate"));
                }
                // high in [D800, DBFF], low in [DC00, DFFF]: the scalar is in [10000, 10FFFF].
                let scalar = 0x10000u32.saturating_add(((unit & 0x3FF) << 10) | (low & 0x3FF));
                char::from_u32(scalar).ok_or_else(|| self.error("lone surrogate"))
            }
            0xDC00..=0xDFFF => Err(self.error("lone surrogate")),
            _ => char::from_u32(unit).ok_or_else(|| self.error("invalid \\u escape")),
        }
    }

    fn digits(&mut self) -> usize {
        let start = self.position;
        while let Some(b'0'..=b'9') = self.peek() {
            self.advance();
        }
        self.position.saturating_sub(start)
    }

    fn number(&mut self) -> Result<Json, JsonError> {
        let start = self.position;
        if self.peek() == Some(b'-') {
            self.advance();
        }
        match self.peek() {
            Some(b'0') => self.advance(),
            Some(b'1'..=b'9') => {
                self.digits();
            }
            _ => return Err(self.error("invalid number")),
        }
        if self.peek() == Some(b'.') {
            self.advance();
            if self.digits() == 0 {
                return Err(self.error("invalid number"));
            }
        }
        if let Some(b'e' | b'E') = self.peek() {
            self.advance();
            if let Some(b'+' | b'-') = self.peek() {
                self.advance();
            }
            if self.digits() == 0 {
                return Err(self.error("invalid number"));
            }
        }
        let text = self.text.get(start..self.position).unwrap_or_default();
        Ok(Json::Number(parse_number(text)))
    }
}

/// `JSON.stringify(text)`: the string quoted, with `"`, `\` and the control
/// characters escaped (`\b \t \n \f \r`, the others as `\u00xx`), and every
/// other character as itself.
pub fn quote(text: &str, out: &mut String) {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    out.push('"');
    for character in text.chars() {
        match character {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\u{8}' => out.push_str("\\b"),
            '\t' => out.push_str("\\t"),
            '\n' => out.push_str("\\n"),
            '\u{c}' => out.push_str("\\f"),
            '\r' => out.push_str("\\r"),
            control @ '\u{0}'..='\u{1f}' => {
                let code = u32::from(control);
                out.push_str("\\u00");
                for nibble in [code >> 4, code & 0xF] {
                    let digit = HEX
                        .get(usize::try_from(nibble).unwrap_or(0))
                        .copied()
                        .unwrap_or(b'0');
                    out.push(char::from(digit));
                }
            }
            other => out.push(other),
        }
    }
    out.push('"');
}

/// Writes `value` as JSON text with no whitespace. A non-finite number, which
/// JSON cannot carry, is written `null`, as `JSON.stringify` does.
pub fn write(value: &Json, out: &mut String) {
    match value {
        Json::Null => out.push_str("null"),
        Json::Bool(flag) => out.push_str(if *flag { "true" } else { "false" }),
        Json::Number(number) => {
            if number.is_finite() {
                out.push_str(&number_to_string(*number));
            } else {
                out.push_str("null");
            }
        }
        Json::String(text) => quote(text, out),
        Json::Array(elements) => {
            out.push('[');
            for (index, element) in elements.iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                write(element, out);
            }
            out.push(']');
        }
        Json::Object(members) => {
            out.push('{');
            for (index, (key, member)) in members.iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                quote(key, out);
                out.push(':');
                write(member, out);
            }
            out.push('}');
        }
    }
}

/// `value` as JSON text.
#[must_use]
pub fn to_text(value: &Json) -> String {
    let mut out = String::new();
    write(value, &mut out);
    out
}

#[cfg(test)]
#[allow(
    clippy::float_cmp,
    reason = "test code: exact float comparison is the point"
)]
mod tests {
    use super::*;

    fn round_trip(text: &str) -> String {
        to_text(&parse(text).unwrap())
    }

    #[test]
    fn reads_and_writes_what_json_stringify_writes() {
        // JSON.stringify(JSON.parse(text)) in Node for each text.
        let rows = [
            (
                r#" {"a" : [1, -0, 1e21, 0.1, 1E-7, -1.5e+300, true, false, null]} "#,
                r#"{"a":[1,0,1e+21,0.1,1e-7,-1.5e+300,true,false,null]}"#,
            ),
            (
                r#""\u0000\u001f\b\f\n\r\t\"\\\/""#,
                r#""\u0000\u001f\b\f\n\r\t\"\\/""#,
            ),
            (r#""\ud83d\ude00 é \u00e9 \u2028""#, "\"😀 é é \u{2028}\""),
            ("[]", "[]"),
            ("{}", "{}"),
            ("[[[]],{}]", "[[[]],{}]"),
            ("123456789012345678901234567890", "1.2345678901234568e+29"),
            ("0.30000000000000004", "0.30000000000000004"),
            ("5e-324", "5e-324"),
            ("2e-324", "0"),
        ];
        for (input, expected) in rows {
            assert_eq!(round_trip(input), expected, "{input}");
        }
        // JSON.stringify writes -0 as 0; the number read is still -0.
        assert!(matches!(parse("-0"), Ok(Json::Number(n)) if n.to_bits() == (-0.0f64).to_bits()));
        assert!(matches!(parse("1e400"), Ok(Json::Number(n)) if n == f64::INFINITY));
    }

    #[test]
    fn refuses_what_the_wire_must_not_carry() {
        for bad in [
            "",
            " ",
            "{",
            "[1,]",
            "[,1]",
            "{\"a\":1,}",
            "{\"a\":1,\"a\":2}",
            "\"\\ud800\"",
            "\"\\udc00\"",
            "\"\\ud800\\u0041\"",
            "\"\u{1}\"",
            "\"\\x\"",
            "01",
            "1.",
            ".5",
            "+1",
            "1e",
            "-",
            "NaN",
            "Infinity",
            "tru",
            "nul",
            "1 2",
            "[1] x",
            "'a'",
            "{a:1}",
        ] {
            assert!(parse(bad).is_err(), "{bad:?} must be refused");
        }
    }

    #[test]
    fn nesting_is_bounded() {
        let ok = format!("{}{}", "[".repeat(MAX_DEPTH), "]".repeat(MAX_DEPTH));
        assert!(parse(&ok).is_ok());
        let too_deep = format!("{}{}", "[".repeat(MAX_DEPTH + 1), "]".repeat(MAX_DEPTH + 1));
        assert_eq!(parse(&too_deep).unwrap_err().message, "nesting too deep");
        let hostile = "[".repeat(1_000_000);
        assert!(parse(&hostile).is_err());
        let objects = format!(
            "{}1{}",
            "{\"a\":".repeat(MAX_DEPTH + 1),
            "}".repeat(MAX_DEPTH + 1)
        );
        assert!(parse(&objects).is_err());
    }

    #[test]
    fn quote_escapes_like_json_stringify() {
        // JSON.stringify("\u007f\u0085\u00a0\u2028\u2029\ud83d\ude00\u0001\u001b") in Node.
        let mut out = String::new();
        quote("\u{7f}\u{85}\u{a0}\u{2028}\u{2029}😀\u{1}\u{1b}", &mut out);
        assert_eq!(
            out,
            "\"\u{7f}\u{85}\u{a0}\u{2028}\u{2029}😀\\u0001\\u001b\""
        );
    }
}
