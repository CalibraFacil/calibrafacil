//! What the decoders of every operation share: the checks on one value, tagged
//! objects, the symbol rule, and the relationship entries.

use std::collections::{BTreeMap, BTreeSet};

use crate::protocol::decimal::Decimal;
use crate::protocol::error::{ErrorCode, Outcome, Params};
use crate::protocol::limits::{MAX_IDENTIFIER_BYTES, MAX_TOTAL_OBSERVATIONS};
use crate::protocol::path::{field_path, index_path};
use crate::protocol::reader::Reader;
use crate::protocol::request::{Dof, DofRule, Relationship, RelationshipKind, ordered};

/// The number of observations read so far in one request.
#[derive(Debug, Default)]
pub(super) struct Budget {
    observations: usize,
}

impl Budget {
    /// Counts one observation; the one that passes the cap is the error.
    pub(super) fn take(&mut self, reader: &Reader<'_>) -> Outcome<()> {
        if self.observations >= MAX_TOTAL_OBSERVATIONS {
            return Err(reader.error(
                ErrorCode::CollectionTooLarge,
                Params::new()
                    .int("maximum", MAX_TOTAL_OBSERVATIONS)
                    .text("scope", "request"),
            ));
        }
        self.observations = self.observations.saturating_add(1);
        Ok(())
    }
}

/// A number above zero.
pub(super) fn positive(reader: &mut Reader<'_>) -> Outcome<Decimal> {
    let value = reader.decimal()?;
    if value.is_positive() {
        Ok(value)
    } else {
        Err(reader.error(ErrorCode::NotPositive, Params::new()))
    }
}

/// Degrees of freedom: a number above zero, or the text `Infinity`.
pub(super) fn dof(reader: &mut Reader<'_>) -> Outcome<Dof> {
    match reader.decimal_or_word("Infinity")? {
        None => Ok(Dof::Infinite),
        Some(value) if value.is_positive() => Ok(Dof::Finite(value)),
        Some(_) => Err(reader.error(ErrorCode::NotPositive, Params::new())),
    }
}

/// The rule for the degrees of freedom of a coverage factor: one of
/// [`DofRule::NAMES`], else `ERR_UNKNOWN_VARIANT` at the member.
pub(super) fn dof_rule(reader: &mut Reader<'_>) -> Outcome<DofRule> {
    let text = reader.string(crate::protocol::limits::MAX_TAG_BYTES)?;
    match DofRule::from_name(&text) {
        Some(rule) => Ok(rule),
        None => Err(reader.error(
            ErrorCode::UnknownVariant,
            Params::new()
                .text("value", text)
                .list("allowed", DofRule::NAMES.iter().copied()),
        )),
    }
}

/// A number that is not below zero.
pub(super) fn non_negative(reader: &mut Reader<'_>) -> Outcome<Decimal> {
    let value = reader.decimal()?;
    if value.is_negative() {
        Err(reader.error(ErrorCode::NegativeValue, Params::new()))
    } else {
        Ok(value)
    }
}

/// A number strictly between 0 and 1.
pub(super) fn open_probability(reader: &mut Reader<'_>) -> Outcome<Decimal> {
    let value = reader.decimal()?;
    if value.is_open_probability() {
        Ok(value)
    } else {
        Err(reader.error(ErrorCode::InvalidProbability, Params::new()))
    }
}

/// A required member that was not given: an error at the member, found at the
/// close of the object that should have held it.
pub(super) fn required<T>(reader: &Reader<'_>, value: Option<T>, name: &str) -> Outcome<T> {
    value.ok_or_else(|| reader.missing(name))
}

/// The error for two members of which only one may be given, at the second.
pub(super) fn exclusive(
    reader: &Reader<'_>,
    names: [&'static str; 2],
) -> crate::protocol::error::ProtocolError {
    reader.error(
        ErrorCode::ExclusiveFields,
        Params::new().list("fields", names),
    )
}

/// The value of the `kind` member of the object about to be read, one of
/// `allowed`. The object is left unread.
pub(super) fn variant(
    reader: &mut Reader<'_>,
    allowed: &'static [&'static str],
) -> Outcome<&'static str> {
    let Some(tag) = reader.find_tag("kind")? else {
        return Err(reader.missing("kind"));
    };
    match allowed.iter().find(|name| **name == tag.as_ref()) {
        Some(name) => Ok(name),
        None => Err(reader.error_at_member(
            "kind",
            ErrorCode::UnknownVariant,
            Params::new()
                .text("value", tag.to_string())
                .list("allowed", allowed.iter().copied()),
        )),
    }
}

/// The error if `name` is not a symbol: `[A-Za-z_][A-Za-z0-9_]*`, at most
/// [`MAX_IDENTIFIER_BYTES`] bytes. It is reported at the path being read.
pub(super) fn check_symbol(reader: &Reader<'_>, name: &str) -> Outcome<()> {
    let reason = if name.is_empty() {
        Some("empty")
    } else if name.len() > MAX_IDENTIFIER_BYTES {
        Some("too_long")
    } else if !name
        .bytes()
        .next()
        .is_some_and(|first| first.is_ascii_alphabetic() || first == b'_')
    {
        Some("first_character")
    } else if !name
        .bytes()
        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
    {
        Some("character")
    } else {
        None
    };
    match reason {
        None => Ok(()),
        Some("too_long") => Err(reader.error(
            ErrorCode::InvalidIdentifier,
            Params::new()
                .text("reason", "too_long")
                .int("maximum", MAX_IDENTIFIER_BYTES),
        )),
        Some(reason) => Err(reader.error(
            ErrorCode::InvalidIdentifier,
            Params::new().text("reason", reason),
        )),
    }
}

/// A symbol read as a string value.
pub(super) fn symbol(reader: &mut Reader<'_>) -> Outcome<String> {
    let name = reader.string(MAX_IDENTIFIER_BYTES.saturating_mul(4))?;
    check_symbol(reader, &name)?;
    Ok(name)
}

/// Reads the list of relationships `kinds` allows (`None`: the entries have no
/// kind, as in a Welch-Satterthwaite request, and every value is a correlation).
/// Checked here, at the entry: both symbols differ, the pair is new, a
/// correlation is within [-1, 1]. Whether the symbols exist is checked by the
/// caller at the end of the enclosing object.
pub(super) fn relationships(
    reader: &mut Reader<'_>,
    max: usize,
    kinds: Option<&'static [&'static str]>,
) -> Outcome<Vec<Relationship>> {
    let mut ids: BTreeMap<String, u32> = BTreeMap::new();
    let mut pairs: BTreeSet<(u32, u32)> = BTreeSet::new();
    reader.array(max, |reader, _| {
        let mut kind: Option<&'static str> = None;
        let mut between: Option<[String; 2]> = None;
        let mut value: Option<Decimal> = None;
        let fields: &'static [&'static str] = if kinds.is_some() {
            &["kind", "between", "value"]
        } else {
            &["between", "value"]
        };
        reader.object(fields, |reader, name| {
            match name {
                "kind" => {
                    let text = reader.string(crate::protocol::limits::MAX_TAG_BYTES)?;
                    let allowed = kinds.unwrap_or_default();
                    match allowed.iter().find(|candidate| **candidate == text) {
                        Some(found) => kind = Some(found),
                        None => {
                            return Err(reader.error(
                                ErrorCode::UnknownVariant,
                                Params::new()
                                    .text("value", text)
                                    .list("allowed", allowed.iter().copied()),
                            ));
                        }
                    }
                }
                "between" => {
                    let items = reader.array(2, |reader, _| symbol(reader))?;
                    let mut items = items.into_iter();
                    match (items.next(), items.next()) {
                        (Some(first), Some(second)) => between = Some([first, second]),
                        _ => {
                            return Err(reader
                                .error(ErrorCode::TooFewItems, Params::new().int("minimum", 2)));
                        }
                    }
                }
                "value" => value = Some(reader.decimal()?),
                _ => return Err(reader.internal("decode.relationship")),
            }
            Ok(())
        })?;
        if kinds.is_some() {
            kind = Some(required(reader, kind, "kind")?);
        }
        let between = required(reader, between, "between")?;
        let value = required(reader, value, "value")?;
        let [first, second] = &between;
        if first == second {
            return Err(reader.error_at_member(
                "between",
                ErrorCode::SelfRelationship,
                Params::new().text("symbol", first.as_str()),
            ));
        }
        let kind = if kind == Some("covariance") {
            RelationshipKind::Covariance
        } else {
            RelationshipKind::Correlation
        };
        if kind == RelationshipKind::Correlation && !value.abs_at_most_one() {
            return Err(reader.error_at_member(
                "value",
                ErrorCode::InvalidCorrelation,
                Params::new(),
            ));
        }
        let low = intern(&mut ids, first);
        let high = intern(&mut ids, second);
        let key = if low <= high {
            (low, high)
        } else {
            (high, low)
        };
        if !pairs.insert(key) {
            let (low, high) = ordered(first, second);
            return Err(reader.error(
                ErrorCode::DuplicateRelationship,
                Params::new().text("first", low).text("second", high),
            ));
        }
        Ok(Relationship {
            kind,
            between,
            value,
        })
    })
}

fn intern(ids: &mut BTreeMap<String, u32>, symbol: &str) -> u32 {
    if let Some(id) = ids.get(symbol) {
        return *id;
    }
    let id = u32::try_from(ids.len()).unwrap_or(u32::MAX);
    ids.insert(symbol.to_owned(), id);
    id
}

/// The path of symbol `which` of entry `index` of the list `list`, found
/// inside the object at `base`.
pub(super) fn symbol_path(base: &str, list: &str, index: usize, which: usize) -> String {
    index_path(
        &field_path(&index_path(&field_path(base, list), index), "between"),
        which,
    )
}
