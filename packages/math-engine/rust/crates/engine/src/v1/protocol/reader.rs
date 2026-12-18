//! The reader: request text to typed data in one pass.
//!
//! There is no generic tree. The decoders (`decode.rs`) call the readers below
//! for exactly the value the schema expects at that place, and what is read is
//! the typed value itself. The reader is RFC 8259, strict: duplicate keys,
//! lone surrogates, trailing data, control characters in strings, invalid
//! UTF-8, a number that is not the number grammar, and nesting beyond
//! [`MAX_NESTING_DEPTH`] are errors.
//!
//! Nothing here recurses on the input. Object and array structure is walked by
//! loops, and the only recursion in the decoders follows the schema, whose
//! depth is fixed. The one place that has to skip a value it does not decode
//! (to find the tag of a tagged object, see [`Reader::find_tag`]) does it with
//! a loop and a bit mask of the open containers.
//!
//! The path of the field being read is kept as a stack, so that an error names
//! the place it was found at.

use std::borrow::Cow;
use std::collections::BTreeMap;

use super::decimal::{Decimal, DecimalFault, NumberParts, Spelling, scan_number};
use super::error::{ErrorCode, Outcome, Params, ProtocolError};
use super::limits::{
    MAX_ANY_STRING_BYTES, MAX_DECIMAL_EXPONENT, MAX_KEY_BYTES, MAX_NESTING_DEPTH,
    MAX_NUMBER_TOKEN_BYTES, MAX_TEXT_BYTES, MIN_LAST_DIGIT_EXPONENT,
};
use super::path::{Seg, field_path, render};
use super::request::MetaValue;

const MAX_TAG_BYTES: usize = 64;

/// What a string that is too long was being read as.
#[derive(Clone, Copy)]
enum Kind {
    Value,
    Key,
    Number,
}

/// An object being read.
#[derive(Debug)]
pub(super) struct Obj {
    started: bool,
    open: bool,
}

/// An array being read.
#[derive(Debug)]
pub(super) struct Arr {
    started: bool,
    open: bool,
    index: usize,
}

/// The reader over one request.
#[derive(Debug)]
pub(super) struct Reader<'a> {
    bytes: &'a [u8],
    pos: usize,
    depth: usize,
    path: Vec<Seg>,
    rescanned: usize,
}

impl<'a> Reader<'a> {
    pub(super) fn new(bytes: &'a [u8]) -> Reader<'a> {
        Reader {
            bytes,
            pos: 0,
            depth: 0,
            path: Vec::new(),
            rescanned: 0,
        }
    }

    /// The bytes looked at so far, counting a stretch read twice twice.
    pub(super) fn scanned(&self) -> usize {
        self.pos.saturating_add(self.rescanned)
    }

    pub(super) fn error(&self, code: ErrorCode, params: Params) -> ProtocolError {
        ProtocolError::new(code, render(&self.path), params)
    }

    /// An error about the member `name` of the object being read, which is not
    /// on the path stack (an absent member, or one that cannot be entered).
    pub(super) fn error_at_member(
        &self,
        name: &str,
        code: ErrorCode,
        params: Params,
    ) -> ProtocolError {
        ProtocolError::new(code, field_path(&render(&self.path), name), params)
    }

    pub(super) fn missing(&self, name: &str) -> ProtocolError {
        self.error_at_member(
            name,
            ErrorCode::MissingField,
            Params::new().text("field", name),
        )
    }

    pub(super) fn internal(&self, site: &'static str) -> ProtocolError {
        self.error(ErrorCode::Internal, Params::new().text("site", site))
    }

    fn syntax(&self, reason: &'static str) -> ProtocolError {
        self.error(
            ErrorCode::JsonSyntax,
            Params::new().int("offset", self.pos).text("reason", reason),
        )
    }

    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.pos).copied()
    }

    fn bump(&mut self) {
        self.pos = self.pos.saturating_add(1);
    }

    pub(super) fn ws(&mut self) {
        while let Some(b' ' | b'\t' | b'\n' | b'\r') = self.peek() {
            self.bump();
        }
    }

    /// The path of the place being read, as text.
    pub(super) fn current_path(&self) -> String {
        render(&self.path)
    }

    /// A value of the wrong type. The type of a literal or a number is known
    /// only once its token is read: a token that is not a valid literal or
    /// number is a syntax error at the token (`tru` is not a boolean), which
    /// comes before its type.
    fn wrong_type(&self, expected: &'static str) -> ProtocolError {
        let rest = self.bytes.get(self.pos..).unwrap_or_default();
        let literal = |word: &[u8]| rest.starts_with(word);
        let found = match self.peek() {
            None => return self.syntax("unexpected_end"),
            Some(b'{') => "object",
            Some(b'[') => "array",
            Some(b'"') => "string",
            Some(b't') if literal(b"true") => "boolean",
            Some(b'f') if literal(b"false") => "boolean",
            Some(b'n') if literal(b"null") => "null",
            Some(b't' | b'f' | b'n') => return self.syntax("invalid_literal"),
            Some(b'-' | b'0'..=b'9') if scan_number(rest).is_some() => "number",
            Some(b'-' | b'0'..=b'9') => return self.syntax("invalid_number"),
            Some(_) => return self.syntax("unexpected_character"),
        };
        self.error(
            ErrorCode::WrongType,
            Params::new()
                .text("expected", expected)
                .text("found", found),
        )
    }

    fn enter(&mut self) -> Outcome<()> {
        if self.depth >= MAX_NESTING_DEPTH {
            return Err(self.error(
                ErrorCode::NestingTooDeep,
                Params::new().int("maximum", MAX_NESTING_DEPTH),
            ));
        }
        self.depth = self.depth.saturating_add(1);
        Ok(())
    }

    fn leave(&mut self) {
        self.depth = self.depth.saturating_sub(1);
    }

    fn too_long(&self, max: usize, kind: Kind) -> ProtocolError {
        match kind {
            Kind::Value => self.error(ErrorCode::StringTooLong, Params::new().int("maximum", max)),
            Kind::Key => self.error(ErrorCode::KeyTooLong, Params::new().int("maximum", max)),
            Kind::Number => self.error(
                ErrorCode::InvalidNumber,
                Params::new()
                    .text("reason", "too_long")
                    .int("maximum", MAX_NUMBER_TOKEN_BYTES),
            ),
        }
    }

    fn hex4(&mut self) -> Outcome<u32> {
        let mut unit = 0u32;
        for _ in 0..4 {
            let digit = match self.peek() {
                Some(byte @ b'0'..=b'9') => byte.wrapping_sub(b'0'),
                Some(byte @ b'a'..=b'f') => byte.wrapping_sub(b'a').wrapping_add(10),
                Some(byte @ b'A'..=b'F') => byte.wrapping_sub(b'A').wrapping_add(10),
                _ => return Err(self.syntax("invalid_escape")),
            };
            unit = (unit << 4) | u32::from(digit);
            self.bump();
        }
        Ok(unit)
    }

    fn lone_surrogate(&self, at: usize) -> ProtocolError {
        self.error(ErrorCode::LoneSurrogate, Params::new().int("offset", at))
    }

    fn unicode_escape(&mut self) -> Outcome<char> {
        let start = self.pos.saturating_sub(2);
        let unit = self.hex4()?;
        match unit {
            0xD800..=0xDBFF => {
                let next = self.pos.saturating_add(2);
                if self.bytes.get(self.pos..next) != Some(b"\\u".as_slice()) {
                    return Err(self.lone_surrogate(start));
                }
                self.pos = next;
                let low = self.hex4()?;
                if !(0xDC00..=0xDFFF).contains(&low) {
                    return Err(self.lone_surrogate(start));
                }
                let scalar = 0x1_0000u32.wrapping_add(((unit & 0x3ff) << 10) | (low & 0x3ff));
                char::from_u32(scalar).ok_or_else(|| self.lone_surrogate(start))
            }
            0xDC00..=0xDFFF => Err(self.lone_surrogate(start)),
            _ => char::from_u32(unit).ok_or_else(|| self.syntax("invalid_escape")),
        }
    }

    fn escape(&mut self) -> Outcome<char> {
        let Some(byte) = self.peek() else {
            return Err(self.syntax("unterminated_string"));
        };
        let simple = match byte {
            b'"' => '"',
            b'\\' => '\\',
            b'/' => '/',
            b'b' => '\u{8}',
            b'f' => '\u{c}',
            b'n' => '\n',
            b'r' => '\r',
            b't' => '\t',
            b'u' => {
                self.bump();
                return self.unicode_escape();
            }
            _ => return Err(self.syntax("invalid_escape")),
        };
        self.bump();
        Ok(simple)
    }

    fn utf8_run(&mut self, start: usize) -> Outcome<&'a str> {
        let bytes: &'a [u8] = self.bytes;
        let run = bytes.get(start..self.pos).unwrap_or_default();
        match std::str::from_utf8(run) {
            Ok(text) => Ok(text),
            Err(fault) => {
                self.pos = start.saturating_add(fault.valid_up_to());
                Err(self.error(
                    ErrorCode::InvalidUtf8,
                    Params::new().int("offset", self.pos),
                ))
            }
        }
    }

    fn string_cow(&mut self, max: usize, kind: Kind) -> Outcome<Cow<'a, str>> {
        let bytes: &'a [u8] = self.bytes;
        self.bump();
        let mut owned: Option<String> = None;
        let mut run_start = self.pos;
        loop {
            let rest = bytes.get(self.pos..).unwrap_or_default();
            let Some(step) = rest
                .iter()
                .position(|byte| *byte == b'"' || *byte == b'\\' || *byte < 0x20)
            else {
                self.pos = bytes.len();
                return Err(self.syntax("unterminated_string"));
            };
            self.pos = self.pos.saturating_add(step);
            let run = self.utf8_run(run_start)?;
            match bytes.get(self.pos) {
                Some(b'"') => {
                    let result = match owned {
                        None => {
                            if run.len() > max {
                                return Err(self.too_long(max, kind));
                            }
                            Cow::Borrowed(run)
                        }
                        Some(mut text) => {
                            if text.len().saturating_add(run.len()) > max {
                                return Err(self.too_long(max, kind));
                            }
                            text.push_str(run);
                            Cow::Owned(text)
                        }
                    };
                    self.bump();
                    return Ok(result);
                }
                Some(b'\\') => {
                    let current = owned.get_or_insert_with(String::new);
                    if current.len().saturating_add(run.len()) > max {
                        return Err(self.too_long(max, kind));
                    }
                    current.push_str(run);
                    self.bump();
                    let character = self.escape()?;
                    let current = owned.get_or_insert_with(String::new);
                    if current.len().saturating_add(character.len_utf8()) > max {
                        return Err(self.too_long(max, kind));
                    }
                    current.push(character);
                    run_start = self.pos;
                }
                _ => return Err(self.syntax("control_character")),
            }
        }
    }

    fn number_fault(&self, fault: DecimalFault) -> ProtocolError {
        match fault {
            DecimalFault::Syntax => self.error(
                ErrorCode::InvalidNumber,
                Params::new().text("reason", "syntax"),
            ),
            DecimalFault::TooLong => self.too_long(MAX_NUMBER_TOKEN_BYTES, Kind::Number),
            DecimalFault::Exponent => self.error(
                ErrorCode::InvalidNumber,
                Params::new()
                    .text("reason", "exponent")
                    .text("maximum", MAX_DECIMAL_EXPONENT.to_string()),
            ),
            DecimalFault::LastDigitExponent => self.error(
                ErrorCode::InvalidNumber,
                Params::new()
                    .text("reason", "exponent")
                    .text("minimum", MIN_LAST_DIGIT_EXPONENT.to_string()),
            ),
        }
    }

    fn number_token(&mut self) -> Outcome<NumberParts<'a>> {
        let bytes: &'a [u8] = self.bytes;
        let rest = bytes.get(self.pos..).unwrap_or_default();
        let Some((parts, used)) = scan_number(rest) else {
            return Err(self.syntax("invalid_number"));
        };
        if used > MAX_NUMBER_TOKEN_BYTES {
            return Err(self.too_long(MAX_NUMBER_TOKEN_BYTES, Kind::Number));
        }
        self.pos = self.pos.saturating_add(used);
        Ok(parts)
    }

    fn literal(&mut self, word: &'static [u8]) -> Outcome<()> {
        let end = self.pos.saturating_add(word.len());
        if self.bytes.get(self.pos..end) == Some(word) {
            self.pos = end;
            Ok(())
        } else {
            Err(self.syntax("invalid_literal"))
        }
    }

    /// A string of at most `max` bytes.
    pub(super) fn string(&mut self, max: usize) -> Outcome<String> {
        self.ws();
        if self.peek() != Some(b'"') {
            return Err(self.wrong_type("string"));
        }
        Ok(self.string_cow(max, Kind::Value)?.into_owned())
    }

    /// `true` or `false`.
    pub(super) fn boolean(&mut self) -> Outcome<bool> {
        self.ws();
        match self.peek() {
            Some(b't') => self.literal(b"true").map(|()| true),
            Some(b'f') => self.literal(b"false").map(|()| false),
            _ => Err(self.wrong_type("boolean")),
        }
    }

    /// A number: a JSON number or a string of decimal text.
    pub(super) fn decimal(&mut self) -> Outcome<Decimal> {
        self.ws();
        match self.peek() {
            Some(b'"') => {
                let text = self.string_cow(MAX_NUMBER_TOKEN_BYTES, Kind::Number)?;
                Decimal::from_text_spelled(&text, Spelling::Text)
                    .map_err(|fault| self.number_fault(fault))
            }
            Some(b'-' | b'0'..=b'9') => {
                let parts = self.number_token()?;
                Decimal::from_parts(&parts, Spelling::Number)
                    .map_err(|fault| self.number_fault(fault))
            }
            _ => Err(self.wrong_type("decimal")),
        }
    }

    /// A value of the free metadata of a quantity: a string, a number (kept as
    /// its token), a boolean or `null`.
    pub(super) fn meta_value(&mut self) -> Outcome<MetaValue> {
        self.ws();
        let bytes: &'a [u8] = self.bytes;
        match self.peek() {
            Some(b'"') => Ok(MetaValue::Text(
                self.string_cow(MAX_TEXT_BYTES, Kind::Value)?.into_owned(),
            )),
            Some(b'-' | b'0'..=b'9') => {
                let start = self.pos;
                self.number_token()?;
                let token = bytes.get(start..self.pos).unwrap_or_default();
                Ok(MetaValue::Number(
                    std::str::from_utf8(token).unwrap_or_default().to_owned(),
                ))
            }
            Some(b't') => self.literal(b"true").map(|()| MetaValue::Bool(true)),
            Some(b'f') => self.literal(b"false").map(|()| MetaValue::Bool(false)),
            Some(b'n') => self.literal(b"null").map(|()| MetaValue::Null),
            _ => Err(self.wrong_type("metadata value")),
        }
    }

    /// A number, or the string `word` (None). Anything else is as for [`Reader::decimal`].
    pub(super) fn decimal_or_word(&mut self, word: &'static str) -> Outcome<Option<Decimal>> {
        self.ws();
        if self.peek() != Some(b'"') {
            return self.decimal().map(Some);
        }
        let text = self.string_cow(MAX_NUMBER_TOKEN_BYTES, Kind::Number)?;
        if text == word {
            return Ok(None);
        }
        Decimal::from_text_spelled(&text, Spelling::Text)
            .map(Some)
            .map_err(|fault| self.number_fault(fault))
    }

    /// A whole number in `min..=max`, written as a number or as decimal text.
    pub(super) fn integer(&mut self, min: u64, max: u64) -> Outcome<u64> {
        let value = self.decimal()?;
        if !value.is_zero() && value.exponent() < 0 {
            return Err(self.error(ErrorCode::NotAnInteger, Params::new()));
        }
        match value.to_u64() {
            Some(whole) if whole >= min && whole <= max => Ok(whole),
            _ => Err(self.error(
                ErrorCode::OutOfRange,
                Params::new()
                    .big_int("minimum", min)
                    .big_int("maximum", max),
            )),
        }
    }

    fn begin_object(&mut self) -> Outcome<Obj> {
        self.ws();
        if self.peek() != Some(b'{') {
            return Err(self.wrong_type("object"));
        }
        self.enter()?;
        self.bump();
        Ok(Obj {
            started: false,
            open: false,
        })
    }

    fn next_key(&mut self, obj: &mut Obj) -> Outcome<Option<Cow<'a, str>>> {
        if obj.open {
            self.path.pop();
            obj.open = false;
        }
        self.ws();
        if obj.started {
            match self.peek() {
                Some(b',') => {
                    self.bump();
                    self.ws();
                }
                Some(b'}') => {
                    self.bump();
                    self.leave();
                    return Ok(None);
                }
                Some(_) => return Err(self.syntax("expected_comma_or_brace")),
                None => return Err(self.syntax("unexpected_end")),
            }
        } else {
            if self.peek() == Some(b'}') {
                self.bump();
                self.leave();
                return Ok(None);
            }
            obj.started = true;
        }
        match self.peek() {
            Some(b'"') => {}
            Some(_) => return Err(self.syntax("expected_key")),
            None => return Err(self.syntax("unexpected_end")),
        }
        let key = self.string_cow(MAX_KEY_BYTES, Kind::Key)?;
        self.ws();
        if self.peek() != Some(b':') {
            return Err(self.syntax("expected_colon"));
        }
        self.bump();
        self.ws();
        Ok(Some(key))
    }

    /// Reads an object whose members are `fields`. `member` is called, with the
    /// path of the member on the stack, for each member in the request, and
    /// reads its value. An unknown or repeated member is an error.
    pub(super) fn object(
        &mut self,
        fields: &'static [&'static str],
        mut member: impl FnMut(&mut Self, &'static str) -> Outcome<()>,
    ) -> Outcome<()> {
        let mut obj = self.begin_object()?;
        let mut seen: u64 = 0;
        while let Some(key) = self.next_key(&mut obj)? {
            let Some(index) = fields.iter().position(|field| *field == key.as_ref()) else {
                self.path.push(Seg::Key(key.to_string()));
                return Err(self.error(
                    ErrorCode::UnknownField,
                    Params::new().text("field", key.to_string()),
                ));
            };
            let Some(name) = fields.get(index).copied() else {
                return Err(self.internal("reader.object"));
            };
            let bit = u32::try_from(index)
                .ok()
                .and_then(|shift| 1u64.checked_shl(shift))
                .unwrap_or(0);
            self.path.push(Seg::Field(name));
            obj.open = true;
            if seen & bit != 0 {
                return Err(self.error(ErrorCode::DuplicateKey, Params::new().text("key", name)));
            }
            seen |= bit;
            member(self, name)?;
        }
        Ok(())
    }

    /// Reads an object whose member names are data (quantity symbols, metadata
    /// keys). `entry` reads the value of the member `key`, with its path on
    /// the stack. At most `max_entries` members; a repeated name is an error.
    pub(super) fn map<V>(
        &mut self,
        max_entries: usize,
        mut entry: impl FnMut(&mut Self, &str) -> Outcome<V>,
    ) -> Outcome<BTreeMap<String, V>> {
        let mut obj = self.begin_object()?;
        let mut out: BTreeMap<String, V> = BTreeMap::new();
        while let Some(key) = self.next_key(&mut obj)? {
            self.path.push(Seg::Key(key.to_string()));
            obj.open = true;
            if out.contains_key(key.as_ref()) {
                return Err(self.error(
                    ErrorCode::DuplicateKey,
                    Params::new().text("key", key.to_string()),
                ));
            }
            if out.len() >= max_entries {
                return Err(self.error(
                    ErrorCode::CollectionTooLarge,
                    Params::new()
                        .int("maximum", max_entries)
                        .text("scope", "object"),
                ));
            }
            let value = entry(self, &key)?;
            out.insert(key.into_owned(), value);
        }
        Ok(out)
    }

    fn begin_array(&mut self) -> Outcome<Arr> {
        self.ws();
        if self.peek() != Some(b'[') {
            return Err(self.wrong_type("array"));
        }
        self.enter()?;
        self.bump();
        Ok(Arr {
            started: false,
            open: false,
            index: 0,
        })
    }

    fn next_element(&mut self, arr: &mut Arr) -> Outcome<bool> {
        if arr.open {
            self.path.pop();
            arr.open = false;
        }
        self.ws();
        if arr.started {
            match self.peek() {
                Some(b',') => {
                    self.bump();
                    self.ws();
                }
                Some(b']') => {
                    self.bump();
                    self.leave();
                    return Ok(false);
                }
                Some(_) => return Err(self.syntax("expected_comma_or_bracket")),
                None => return Err(self.syntax("unexpected_end")),
            }
        } else {
            if self.peek() == Some(b']') {
                self.bump();
                self.leave();
                return Ok(false);
            }
            arr.started = true;
        }
        self.path.push(Seg::Index(arr.index));
        arr.index = arr.index.saturating_add(1);
        arr.open = true;
        Ok(true)
    }

    /// Reads an array of at most `max` elements; `element` reads the element
    /// at the index it is given, with its path on the stack.
    pub(super) fn array<T>(
        &mut self,
        max: usize,
        mut element: impl FnMut(&mut Self, usize) -> Outcome<T>,
    ) -> Outcome<Vec<T>> {
        let mut arr = self.begin_array()?;
        let mut out: Vec<T> = Vec::new();
        while self.next_element(&mut arr)? {
            if out.len() >= max {
                return Err(self.error(
                    ErrorCode::CollectionTooLarge,
                    Params::new().int("maximum", max).text("scope", "array"),
                ));
            }
            let index = out.len();
            out.push(element(self, index)?);
        }
        Ok(out)
    }

    fn skip_key(&mut self) -> Outcome<()> {
        self.ws();
        match self.peek() {
            Some(b'"') => {}
            Some(_) => return Err(self.syntax("expected_key")),
            None => return Err(self.syntax("unexpected_end")),
        }
        self.string_cow(MAX_KEY_BYTES, Kind::Key)?;
        self.ws();
        if self.peek() != Some(b':') {
            return Err(self.syntax("expected_colon"));
        }
        self.bump();
        Ok(())
    }

    /// Reads past one value, checking it is well formed and within the limits.
    /// A loop with a bit mask of the open containers (bit `d` set when the
    /// container at depth `d + 1` is an object), not a recursion.
    fn skip_value(&mut self) -> Outcome<()> {
        let base = self.depth;
        let mut objects: u64 = 0;
        loop {
            self.ws();
            match self.peek() {
                Some(b'{') => {
                    self.enter()?;
                    self.bump();
                    objects |= self.container_bit();
                    self.ws();
                    if self.peek() == Some(b'}') {
                        self.bump();
                        objects &= !self.container_bit();
                        self.leave();
                    } else {
                        self.skip_key()?;
                        continue;
                    }
                }
                Some(b'[') => {
                    self.enter()?;
                    self.bump();
                    objects &= !self.container_bit();
                    self.ws();
                    if self.peek() == Some(b']') {
                        self.bump();
                        self.leave();
                    } else {
                        continue;
                    }
                }
                Some(b'"') => {
                    self.string_cow(MAX_ANY_STRING_BYTES, Kind::Value)?;
                }
                Some(b't') => self.literal(b"true")?,
                Some(b'f') => self.literal(b"false")?,
                Some(b'n') => self.literal(b"null")?,
                Some(b'-' | b'0'..=b'9') => {
                    self.number_token()?;
                }
                Some(_) => return Err(self.syntax("unexpected_character")),
                None => return Err(self.syntax("unexpected_end")),
            }
            loop {
                if self.depth <= base {
                    return Ok(());
                }
                self.ws();
                let in_object = objects & self.container_bit() != 0;
                match self.peek() {
                    Some(b',') => {
                        self.bump();
                        if in_object {
                            self.skip_key()?;
                        }
                        break;
                    }
                    Some(b'}') if in_object => {
                        self.bump();
                        objects &= !self.container_bit();
                        self.leave();
                    }
                    Some(b']') if !in_object => {
                        self.bump();
                        self.leave();
                    }
                    Some(_) if in_object => return Err(self.syntax("expected_comma_or_brace")),
                    Some(_) => return Err(self.syntax("expected_comma_or_bracket")),
                    None => return Err(self.syntax("unexpected_end")),
                }
            }
        }
    }

    fn container_bit(&self) -> u64 {
        u32::try_from(self.depth.saturating_sub(1))
            .ok()
            .and_then(|shift| 1u64.checked_shl(shift))
            .unwrap_or(0)
    }

    /// The string value of the member `tag` of the object that starts here, or
    /// `None` when the object has no such member. The reader is left where it
    /// was: the object is read again, by the decoder that knows its tag. Only
    /// the members before the tag are read past, and what is read past is
    /// checked for syntax and limits. A tag that is not a string is an error at
    /// the tag.
    pub(super) fn find_tag(&mut self, tag: &'static str) -> Outcome<Option<Cow<'a, str>>> {
        self.ws();
        if self.peek() != Some(b'{') {
            return Err(self.wrong_type("object"));
        }
        let start = self.pos;
        let depth = self.depth;
        let mut obj = self.begin_object()?;
        let mut found = None;
        while let Some(key) = self.next_key(&mut obj)? {
            if key == tag {
                self.path.push(Seg::Field(tag));
                if self.peek() != Some(b'"') {
                    return Err(self.wrong_type("string"));
                }
                found = Some(self.string_cow(MAX_TAG_BYTES, Kind::Value)?);
                self.path.pop();
                break;
            }
            self.path.push(Seg::Key(key.to_string()));
            self.skip_value()?;
            self.path.pop();
        }
        self.rescanned = self
            .rescanned
            .saturating_add(self.pos.saturating_sub(start));
        self.pos = start;
        self.depth = depth;
        Ok(found)
    }

    /// After the whole value: nothing but whitespace may follow.
    pub(super) fn finish(&mut self) -> Outcome<()> {
        self.ws();
        if self.pos < self.bytes.len() {
            return Err(self.error(
                ErrorCode::TrailingData,
                Params::new().int("offset", self.pos),
            ));
        }
        Ok(())
    }
}
