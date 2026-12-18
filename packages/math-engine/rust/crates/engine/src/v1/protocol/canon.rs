//! A small JSON value with no numbers of its own, its writer, and canonical
//! JSON by RFC 8785 (the JSON Canonicalization Scheme).
//!
//! The values the engine fingerprints hold strings, booleans, null, arrays and
//! objects only: every number is decimal text inside a string. A value that
//! carries a JSON number ([`Canon::Number`], used to echo a metadata number
//! the way it came) cannot be canonicalized: [`canonical_json`] refuses it.
//!
//! Both writers walk the value with a stack of their own, so the depth of a
//! value is a cost in heap and never in call frames.

use std::cmp::Ordering;

/// A JSON value without numbers of the engine's own.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Canon {
    Null,
    Bool(bool),
    Str(String),
    /// A JSON number token, written as it came. Not canonicalizable.
    Number(String),
    /// JSON text written by a writer of its own (the tree of `formula.check`,
    /// written without a recursion), placed as it is. Not canonicalizable.
    Raw(String),
    Array(Vec<Canon>),
    /// Members in insertion order; canonical JSON sorts them.
    Object(Vec<(String, Canon)>),
}

/// Why a value cannot be written as canonical JSON.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CanonError {
    /// The value holds a JSON number, or JSON text written elsewhere.
    Number,
    /// An object has two members with one name.
    DuplicateKey(String),
}

impl Canon {
    /// A string value.
    #[must_use]
    pub fn str(text: impl Into<String>) -> Canon {
        Canon::Str(text.into())
    }

    /// An object from `(name, value)` pairs.
    #[must_use]
    pub fn object<N: Into<String>>(members: Vec<(N, Canon)>) -> Canon {
        Canon::Object(
            members
                .into_iter()
                .map(|(name, value)| (name.into(), value))
                .collect(),
        )
    }

    /// An array of strings.
    #[must_use]
    pub fn strings<I, S>(items: I) -> Canon
    where
        I: IntoIterator<Item = S>,
        S: Into<String>,
    {
        Canon::Array(
            items
                .into_iter()
                .map(|item| Canon::Str(item.into()))
                .collect(),
        )
    }
}

/// The order of two strings by UTF-16 code units, as RFC 8785 (section 3.2.3)
/// sorts member names. It differs from the order of code points for the
/// characters above U+FFFF against U+E000 to U+FFFF.
#[must_use]
pub fn cmp_utf16(left: &str, right: &str) -> Ordering {
    left.encode_utf16().cmp(right.encode_utf16())
}

/// Writes `text` as a JSON string the way RFC 8785 (section 3.2.2.2) does:
/// the quote, the backslash and the control characters are escaped (`\b \t \n
/// \f \r` by their letter, the others as `\u00xx` in lower case), and every
/// other character is written as itself.
pub fn write_json_string(text: &str, out: &mut String) {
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
            control if u32::from(control) < 0x20 => {
                let code = u32::from(control);
                out.push_str("\\u00");
                for nibble in [code >> 4, code & 0xf] {
                    let digit = usize::try_from(nibble)
                        .ok()
                        .and_then(|index| HEX.get(index))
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

enum Frame<'a> {
    Array {
        items: std::slice::Iter<'a, Canon>,
        first: bool,
    },
    Object {
        members: std::vec::IntoIter<&'a (String, Canon)>,
        first: bool,
    },
}

enum Step<'a> {
    Value(&'a Canon),
    Close(char),
}

fn open<'a>(
    value: &'a Canon,
    sorted: bool,
    stack: &mut Vec<Frame<'a>>,
    out: &mut String,
) -> Result<(), CanonError> {
    match value {
        Canon::Null => out.push_str("null"),
        Canon::Bool(flag) => out.push_str(if *flag { "true" } else { "false" }),
        Canon::Str(text) => write_json_string(text, out),
        Canon::Number(token) | Canon::Raw(token) => {
            if sorted {
                return Err(CanonError::Number);
            }
            out.push_str(token);
        }
        Canon::Array(items) => {
            out.push('[');
            stack.push(Frame::Array {
                items: items.iter(),
                first: true,
            });
        }
        Canon::Object(members) => {
            let mut ordered: Vec<&(String, Canon)> = members.iter().collect();
            if sorted {
                ordered.sort_by(|left, right| cmp_utf16(&left.0, &right.0));
                for (left, right) in ordered.iter().zip(ordered.iter().skip(1)) {
                    if left.0 == right.0 {
                        return Err(CanonError::DuplicateKey(left.0.clone()));
                    }
                }
            }
            out.push('{');
            stack.push(Frame::Object {
                members: ordered.into_iter(),
                first: true,
            });
        }
    }
    Ok(())
}

fn write(value: &Canon, sorted: bool) -> Result<String, CanonError> {
    let mut out = String::new();
    let mut stack: Vec<Frame<'_>> = Vec::new();
    open(value, sorted, &mut stack, &mut out)?;
    loop {
        let step = match stack.last_mut() {
            None => break,
            Some(Frame::Array { items, first }) => match items.next() {
                Some(item) => {
                    if !*first {
                        out.push(',');
                    }
                    *first = false;
                    Step::Value(item)
                }
                None => Step::Close(']'),
            },
            Some(Frame::Object { members, first }) => match members.next() {
                Some((name, item)) => {
                    if !*first {
                        out.push(',');
                    }
                    *first = false;
                    write_json_string(name, &mut out);
                    out.push(':');
                    Step::Value(item)
                }
                None => Step::Close('}'),
            },
        };
        match step {
            Step::Close(closing) => {
                out.push(closing);
                stack.pop();
            }
            Step::Value(item) => open(item, sorted, &mut stack, &mut out)?,
        }
    }
    Ok(out)
}

/// `value` as canonical JSON (RFC 8785): no whitespace, members sorted by the
/// UTF-16 code units of their names, strings as the RFC writes them. A number
/// or a repeated member name is an error.
pub fn canonical_json(value: &Canon) -> Result<String, CanonError> {
    write(value, true)
}

/// `value` as JSON text with no whitespace and the members in the order they
/// were added. A response is written this way.
#[must_use]
pub fn to_json(value: &Canon) -> String {
    write(value, false).unwrap_or_default()
}
