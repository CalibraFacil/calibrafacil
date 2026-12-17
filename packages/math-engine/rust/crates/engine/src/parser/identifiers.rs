//! Port of `src/parser/identifiers.ts`.

use crate::details;
use crate::errors::{EngineError, ErrorCode, make_error};
use crate::js;
use crate::validation::shape::DANGEROUS_KEYS;
use crate::value::Record;

/// The names beyond `DANGEROUS_KEYS` that would read as host capabilities.
const RESERVED_EXTRA: [&str; 8] = [
    "import",
    "require",
    "process",
    "globalThis",
    "eval",
    "Function",
    "random",
    "pickRandom",
];

/// `isReservedIdentifier`.
#[must_use]
pub fn is_reserved_identifier(identifier: &str) -> bool {
    DANGEROUS_KEYS.contains(&identifier) || RESERVED_EXTRA.contains(&identifier)
}

/// `IDENTIFIER_RE`, `/^[A-Za-z_][A-Za-z0-9_]*$/u`.
#[must_use]
pub fn matches_identifier_pattern(identifier: &str) -> bool {
    let mut bytes = identifier.bytes();
    match bytes.next() {
        Some(first) if first.is_ascii_alphabetic() || first == b'_' => {
            bytes.all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
        }
        _ => false,
    }
}

/// `assertSafeIdentifier`: the length limit first (in UTF-16 units, against a
/// number that may be anything the caller gave), then the pattern, then the
/// reserved names.
pub fn assert_safe_identifier(
    identifier: &str,
    max_identifier_length: f64,
) -> Result<(), EngineError> {
    if js::usize_to_f64(js::utf16_len(identifier)) > max_identifier_length {
        return Err(make_error(
            ErrorCode::IdentifierTooLong,
            "Identifier exceeds the configured length limit.",
            Some(details! {
                "identifier" => identifier,
                "maxIdentifierLength" => max_identifier_length,
            }),
        ));
    }
    if !matches_identifier_pattern(identifier) {
        return Err(make_error(
            ErrorCode::InvalidIdentifier,
            "Identifier must match [A-Za-z_][A-Za-z0-9_]*.",
            Some(details! { "identifier" => identifier }),
        ));
    }
    if is_reserved_identifier(identifier) {
        return Err(make_error(
            ErrorCode::ReservedIdentifier,
            "Identifier is reserved and cannot be used.",
            Some(details! { "identifier" => identifier }),
        ));
    }
    Ok(())
}

/// `assertSafeIdentifierRecord`: `Object.keys(record)`, the enumerable keys in
/// the record's order, the first one refused.
pub fn assert_safe_identifier_record(
    record: &Record,
    max_identifier_length: f64,
) -> Result<(), EngineError> {
    for key in record.keys() {
        assert_safe_identifier(key, max_identifier_length)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests;
