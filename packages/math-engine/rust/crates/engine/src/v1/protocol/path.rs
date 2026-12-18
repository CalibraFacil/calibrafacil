//! The path of a field in a request: `input.quantities.x.uncertainty.halfWidth`.
//!
//! A path is a string, so that an error carries it without a type of its own.
//! A name that is an identifier follows a dot; any other name is written as a
//! quoted JSON string in brackets (`input.metadata["a.b"]`), so that a path
//! reads back one way. An array index is `[3]`.

use super::canon::write_json_string;

/// One step of a path while the reader is inside the request.
#[derive(Clone, Debug)]
pub(super) enum Seg {
    Field(&'static str),
    Key(String),
    Index(usize),
}

/// Whether `name` is written after a dot: `[A-Za-z_][A-Za-z0-9_]*`.
pub(super) fn is_plain_name(name: &str) -> bool {
    let mut bytes = name.bytes();
    match bytes.next() {
        Some(first) if first.is_ascii_alphabetic() || first == b'_' => {
            bytes.all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
        }
        _ => false,
    }
}

fn push_name(out: &mut String, name: &str) {
    if is_plain_name(name) {
        if !out.is_empty() {
            out.push('.');
        }
        out.push_str(name);
    } else {
        out.push('[');
        write_json_string(name, out);
        out.push(']');
    }
}

fn push_index(out: &mut String, index: usize) {
    out.push('[');
    out.push_str(&index.to_string());
    out.push(']');
}

/// The path text of `segments`; the empty path is the empty string.
pub(super) fn render(segments: &[Seg]) -> String {
    let mut out = String::new();
    for segment in segments {
        match segment {
            Seg::Field(name) => push_name(&mut out, name),
            Seg::Key(name) => push_name(&mut out, name),
            Seg::Index(index) => push_index(&mut out, *index),
        }
    }
    out
}

/// `base` followed by the member `name`, written as a request path is.
#[must_use]
pub fn field_path(base: &str, name: &str) -> String {
    let mut out = base.to_owned();
    push_name(&mut out, name);
    out
}

/// `base` followed by the array index `index`.
#[must_use]
pub fn index_path(base: &str, index: usize) -> String {
    let mut out = base.to_owned();
    push_index(&mut out, index);
    out
}
