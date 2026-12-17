//! The conformance corpus: reading cases, running them, comparing the result
//! with the recorded one (README, "Conformance"). Shared by the integration
//! test and the CLI's `check`.
//!
//! A case is one JSON line: `id`, `op`, `args`, `engine` (optional), `expect`
//! and `class` (optional, `"libm"`). It passes when the response equals
//! `expect`: same `ok`, and the same `value`, or the same `code`, `message`
//! and `details`. Equality is structural: object key order does not count,
//! array order does, a number equals a number with the same bits (NaN equals
//! NaN), a property that is `undefined` equals an absent one. A `"libm"` case
//! passes when `ok` agrees, the error code agrees, and every number in the
//! result is within [`LIBM_ULPS`] units in the last place of the expected one;
//! a text that is a decimal number (JavaScript's `StrDecimalLiteral`, the
//! value of a decimal-mode result) is compared as the double it reads as,
//! under the same tolerance, and other texts are not compared.
//!
//! A case the engine answers `unmodelled` (README, "Wire protocol") is
//! neither passed nor failed: it is counted in its own column and listed. A
//! `pending` op is counted as pending; a protocol error is a failure.

use std::fmt::Write as _;

use crate::api::{self, Request, Response};
use crate::numeric::number_text::{is_decimal_literal, parse_number};
use crate::value::json::{self, Json};
use crate::value::{JsValue, Record, tjson};

/// The tolerance of a `"libm"` case, in units in the last place.
pub const LIBM_ULPS: u64 = 4;

/// How a case is compared.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Class {
    Exact,
    Libm,
}

/// The recorded outcome of a case.
#[derive(Clone, Debug)]
pub enum Expected {
    Value(JsValue),
    Error {
        code: String,
        message: String,
        details: Option<JsValue>,
    },
}

/// One case of the corpus.
#[derive(Debug)]
pub struct Case {
    pub id: String,
    pub request: Request,
    pub expect: Expected,
    pub class: Class,
}

/// The verdict on one case.
#[derive(Debug)]
pub enum Verdict {
    Passed,
    Pending,
    /// The engine declined, with this reason (a row of `DIVERGENCES.md`).
    Unmodelled(String),
    Failed {
        expected: String,
        actual: String,
    },
}

/// Reads a case from its JSON line.
pub fn parse_case(line: &str) -> Result<Case, String> {
    let tree = json::parse(line).map_err(|error| error.to_string())?;
    let Json::Object(members) = &tree else {
        return Err("a case is a JSON object".to_owned());
    };
    if let Some((key, _)) = members.iter().find(|(key, _)| {
        !matches!(
            key.as_str(),
            "id" | "op" | "args" | "engine" | "expect" | "class"
        )
    }) {
        return Err(format!("unexpected case field {key:?}"));
    }
    let id = tree
        .get("id")
        .and_then(Json::as_str)
        .ok_or("\"id\" must be a string")?
        .to_owned();
    let class = match tree.get("class") {
        None => Class::Exact,
        Some(Json::String(name)) if name == "libm" => Class::Libm,
        Some(_) => return Err("\"class\" must be \"libm\"".to_owned()),
    };
    let request_members: Vec<(String, Json)> = members
        .iter()
        .filter(|(key, _)| matches!(key.as_str(), "op" | "args" | "engine"))
        .cloned()
        .collect();
    let request = api::parse_request(&Json::Object(request_members))?;
    let expect = parse_expected(tree.get("expect").ok_or("\"expect\" is missing")?)?;
    Ok(Case {
        id,
        request,
        expect,
        class,
    })
}

fn parse_expected(expect: &Json) -> Result<Expected, String> {
    match expect.get("ok") {
        Some(Json::Bool(true)) => {
            let value = expect
                .get("value")
                .ok_or("an ok expectation needs \"value\"")?;
            Ok(Expected::Value(tjson::decode(value)?))
        }
        Some(Json::Bool(false)) => {
            let error = expect
                .get("error")
                .ok_or("a failed expectation needs \"error\"")?;
            let text = |key: &str| {
                error
                    .get(key)
                    .and_then(Json::as_str)
                    .map(str::to_owned)
                    .ok_or_else(|| format!("error.{key} must be a string"))
            };
            Ok(Expected::Error {
                code: text("code")?,
                message: text("message")?,
                details: error.get("details").map(tjson::decode).transpose()?,
            })
        }
        _ => Err("\"expect.ok\" must be a boolean".to_owned()),
    }
}

/// The distance between two doubles in units in the last place, counting
/// across zero; `u64::MAX` when one is NaN and the other is not.
#[must_use]
pub fn ulps_between(a: f64, b: f64) -> u64 {
    if a.is_nan() || b.is_nan() {
        return if a.is_nan() && b.is_nan() {
            0
        } else {
            u64::MAX
        };
    }
    // The bit patterns in a monotonic order: negative doubles below zero.
    let ordered = |x: f64| {
        let bits = x.to_bits();
        let magnitude = i128::from(bits & !(1u64 << 63));
        if bits >> 63 == 1 {
            magnitude.saturating_neg()
        } else {
            magnitude
        }
    };
    let distance = ordered(a).saturating_sub(ordered(b)).unsigned_abs();
    u64::try_from(distance).unwrap_or(u64::MAX)
}

/// Structural equality of two values under the corpus rules.
#[must_use]
pub fn values_equal(expected: &JsValue, actual: &JsValue, class: Class) -> bool {
    match (expected, actual) {
        (JsValue::Number(a), JsValue::Number(b)) => match class {
            Class::Exact => a.to_bits() == b.to_bits() || (a.is_nan() && b.is_nan()),
            Class::Libm => ulps_between(*a, *b) <= LIBM_ULPS,
        },
        (JsValue::String(a), JsValue::String(b)) => match class {
            Class::Exact => a == b,
            Class::Libm => libm_texts_equal(a, b),
        },
        (JsValue::Array(a), JsValue::Array(b)) => {
            a.len() == b.len() && a.iter().zip(b).all(|(x, y)| values_equal(x, y, class))
        }
        (JsValue::Object(a), JsValue::Object(b)) => {
            entries_equal(
                &a.entries().collect::<Vec<_>>(),
                &b.entries().collect::<Vec<_>>(),
                class,
            ) && hidden_keys(a) == hidden_keys(b)
        }
        (
            JsValue::Exotic {
                tag: a,
                entries: a_entries,
            },
            JsValue::Exotic {
                tag: b,
                entries: b_entries,
            },
        ) => a == b && entries_equal(&entry_view(a_entries), &entry_view(b_entries), class),
        (JsValue::Undefined, JsValue::Undefined)
        | (JsValue::Null, JsValue::Null)
        | (JsValue::Function, JsValue::Function)
        | (JsValue::Accessor, JsValue::Accessor)
        | (JsValue::Hole, JsValue::Hole) => true,
        (JsValue::Symbol(a), JsValue::Symbol(b)) => a == b,
        (JsValue::Bool(a), JsValue::Bool(b)) => a == b,
        (JsValue::BigInt(a), JsValue::BigInt(b)) => a == b,
        _ => false,
    }
}

/// Two texts of a `"libm"` case: equal within [`LIBM_ULPS`] when both are
/// decimal numbers, not compared when neither is, different when only one is.
#[must_use]
pub fn libm_texts_equal(expected: &str, actual: &str) -> bool {
    match (is_decimal_literal(expected), is_decimal_literal(actual)) {
        (true, true) => ulps_between(parse_number(expected), parse_number(actual)) <= LIBM_ULPS,
        (false, false) => true,
        _ => false,
    }
}

/// Key-order-insensitive equality of two lists of entries, an `undefined`
/// value counting as absent.
fn entries_equal(a: &[(&str, &JsValue)], b: &[(&str, &JsValue)], class: Class) -> bool {
    let defined = |entries: &[(&str, &JsValue)]| {
        entries
            .iter()
            .filter(|(_, value)| !matches!(value, JsValue::Undefined))
            .count()
    };
    defined(a) == defined(b)
        && a.iter()
            .filter(|(_, value)| !matches!(value, JsValue::Undefined))
            .all(|(key, value)| {
                b.iter()
                    .find(|(other, _)| other == key)
                    .is_some_and(|(_, other)| values_equal(value, other, class))
            })
}

fn entry_view(entries: &[(String, JsValue)]) -> Vec<(&str, &JsValue)> {
    entries
        .iter()
        .map(|(key, value)| (key.as_str(), value))
        .collect()
}

/// The non-enumerable properties of a record, sorted.
fn hidden_keys(record: &Record) -> Vec<&str> {
    let mut keys: Vec<&str> = record
        .own_properties()
        .filter(|own| !own.enumerable)
        .map(|own| own.key)
        .collect();
    keys.sort_unstable();
    keys
}

fn expected_text(expected: &Expected) -> String {
    match expected {
        Expected::Value(value) => format!(
            "{{\"ok\":true,\"value\":{}}}",
            tjson::encode_to_string(value)
        ),
        Expected::Error {
            code,
            message,
            details,
        } => {
            let mut members = vec![
                ("code".to_owned(), Json::String(code.clone())),
                ("message".to_owned(), Json::String(message.clone())),
            ];
            if let Some(details) = details {
                members.push(("details".to_owned(), tjson::encode(details)));
            }
            format!(
                "{{\"ok\":false,\"error\":{}}}",
                json::to_text(&Json::Object(members))
            )
        }
    }
}

/// Runs a case and judges it.
#[must_use]
pub fn run_case(case: &Case) -> Verdict {
    let response = api::run(&case.request);
    let passed = match (&case.expect, &response) {
        (_, Response::Pending(_)) => return Verdict::Pending,
        (_, Response::Unmodelled(reason)) => return Verdict::Unmodelled(reason.clone()),
        (_, Response::Protocol(_)) => false,
        (Expected::Value(expected), Response::Value(actual)) => {
            values_equal(expected, actual, case.class)
        }
        (
            Expected::Error {
                code,
                message,
                details,
            },
            Response::Error(actual),
        ) => {
            let actual_details = actual.details.clone().map(JsValue::object);
            code == actual.code.as_str()
                && (case.class == Class::Libm
                    || (*message == actual.message
                        && match (details, &actual_details) {
                            (None, None) => true,
                            (Some(a), Some(b)) => values_equal(a, b, case.class),
                            _ => false,
                        }))
        }
        (Expected::Value(_), Response::Error(_)) | (Expected::Error { .. }, Response::Value(_)) => {
            false
        }
    };
    if passed {
        Verdict::Passed
    } else {
        Verdict::Failed {
            expected: expected_text(&case.expect),
            actual: json::to_text(&api::response_to_json(&response, None)),
        }
    }
}

/// The verdicts on one op's cases.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct OpCounts {
    pub op: String,
    pub passed: usize,
    pub failed: usize,
    pub pending: usize,
    pub unmodelled: usize,
}

/// Counts per op, the first failures in full, and every unmodelled case.
#[derive(Debug, Default)]
pub struct Summary {
    /// One row per op, in the order first seen.
    pub per_op: Vec<OpCounts>,
    /// `(where, expected, actual)` of the first [`Summary::KEPT_FAILURES`] failures.
    pub failures: Vec<(String, String, String)>,
    /// Every failure, malformed lines included.
    pub failed_total: usize,
    /// `(where, reason)` of every case the engine answered `unmodelled`.
    pub unmodelled: Vec<(String, String)>,
}

#[derive(Clone, Copy)]
enum Column {
    Passed,
    Failed,
    Pending,
    Unmodelled,
}

impl Summary {
    /// How many failures are kept in full.
    pub const KEPT_FAILURES: usize = 10;

    fn bump(&mut self, op: &str, column: Column) {
        let index = match self.per_op.iter().position(|row| row.op == op) {
            Some(index) => index,
            None => {
                self.per_op.push(OpCounts {
                    op: op.to_owned(),
                    ..OpCounts::default()
                });
                self.per_op.len().saturating_sub(1)
            }
        };
        if let Some(row) = self.per_op.get_mut(index) {
            let counter = match column {
                Column::Passed => &mut row.passed,
                Column::Failed => &mut row.failed,
                Column::Pending => &mut row.pending,
                Column::Unmodelled => &mut row.unmodelled,
            };
            *counter = counter.saturating_add(1);
        }
    }

    /// Records the verdict on case `id` of `op`.
    pub fn record(&mut self, op: &str, id: &str, verdict: Verdict) {
        match verdict {
            Verdict::Passed => self.bump(op, Column::Passed),
            Verdict::Pending => self.bump(op, Column::Pending),
            Verdict::Unmodelled(reason) => {
                self.bump(op, Column::Unmodelled);
                self.unmodelled.push((id.to_owned(), reason));
            }
            Verdict::Failed { expected, actual } => {
                self.bump(op, Column::Failed);
                self.fail(id, expected, actual);
            }
        }
    }

    /// Records a failure that is not a case's verdict (a malformed line).
    pub fn fail(&mut self, place: &str, expected: String, actual: String) {
        self.failed_total = self.failed_total.saturating_add(1);
        if self.failures.len() < Self::KEPT_FAILURES {
            self.failures.push((place.to_owned(), expected, actual));
        }
    }

    /// The sum of every op's row; `failed` counts malformed lines too.
    #[must_use]
    pub fn totals(&self) -> OpCounts {
        let mut totals = OpCounts {
            op: "total".to_owned(),
            ..OpCounts::default()
        };
        for row in &self.per_op {
            totals.passed = totals.passed.saturating_add(row.passed);
            totals.pending = totals.pending.saturating_add(row.pending);
            totals.unmodelled = totals.unmodelled.saturating_add(row.unmodelled);
        }
        totals.failed = self.failed_total;
        totals
    }

    /// The summary as text: one line per op and the totals, then every
    /// unmodelled case, then the kept failures.
    #[must_use]
    pub fn report(&self) -> String {
        let mut out = String::new();
        let totals = self.totals();
        for row in self.per_op.iter().chain(std::iter::once(&totals)) {
            let _ = writeln!(
                out,
                "{:<48} passed {:>7}  failed {:>6}  pending {:>6}  unmodelled {:>5}",
                row.op, row.passed, row.failed, row.pending, row.unmodelled
            );
        }
        for (place, reason) in &self.unmodelled {
            let _ = writeln!(out, "\nUNMODELLED {place}\n  {reason}");
        }
        for (place, expected, actual) in &self.failures {
            let _ = writeln!(
                out,
                "\nFAILED {place}\n  expected {expected}\n  actual   {actual}"
            );
        }
        out
    }
}

/// Runs every case of a `.jsonl` text into `summary`; `source` names the file.
pub fn run_cases(source: &str, text: &str, summary: &mut Summary) {
    for (index, line) in text.lines().enumerate() {
        if line.trim().is_empty() {
            continue;
        }
        let place = format!("{source}:{}", index.saturating_add(1));
        match parse_case(line) {
            Ok(case) => {
                let verdict = run_case(&case);
                summary.record(&case.request.op, &format!("{} ({place})", case.id), verdict);
            }
            Err(message) => summary.fail(&place, "a well-formed case".to_owned(), message),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn value(text: &str) -> JsValue {
        tjson::decode_text(text).unwrap()
    }

    #[test]
    fn equality_follows_the_rules() {
        let exact = Class::Exact;
        assert!(values_equal(
            &value(r#"{"a":1,"b":[2]}"#),
            &value(r#"{"b":[2],"a":1}"#),
            exact
        ));
        assert!(values_equal(
            &value(r#"{"a":{"$js":"undefined"}}"#),
            &value("{}"),
            exact
        ));
        assert!(values_equal(
            &value("{}"),
            &value(r#"{"a":{"$js":"undefined"}}"#),
            exact
        ));
        assert!(!values_equal(&value("[1,2]"), &value("[2,1]"), exact));
        assert!(!values_equal(&value(r#"{"$js":"-0"}"#), &value("0"), exact));
        assert!(values_equal(
            &value(r#"{"$js":"NaN"}"#),
            &value(r#"{"$js":"NaN"}"#),
            exact
        ));
        assert!(!values_equal(
            &value("0.30000000000000004"),
            &value("0.3"),
            exact
        ));
        assert!(!values_equal(
            &value(r#"{"a":1}"#),
            &value(r#"{"a":1,"b":2}"#),
            exact
        ));
        assert!(!values_equal(&value(r#""x""#), &value(r#""y""#), exact));
        assert!(values_equal(
            &value(r#""x""#),
            &value(r#""y""#),
            Class::Libm
        ));
        assert!(!values_equal(
            &value(r#"{"$js":"symbol","description":"a"}"#),
            &value(r#"{"$js":"symbol"}"#),
            exact
        ));
        assert!(values_equal(
            &value(r#"{"$js":"object","tag":"Object","entries":[["a",1],["b",2]]}"#),
            &value(r#"{"$js":"object","tag":"Object","entries":[["b",2],["a",1]]}"#),
            exact
        ));
        assert!(!values_equal(
            &value(r#"{"$js":"object","tag":"Object","entries":[["a",1]]}"#),
            &value(r#"{"$js":"object","tag":"Date","entries":[["a",1]]}"#),
            exact
        ));
        assert!(!values_equal(
            &value(r#"{"a":1,"h":{"$js":"accessor","enumerable":false}}"#),
            &value(r#"{"a":1}"#),
            exact
        ));
        let one = 1.0f64;
        let four_up = f64::from_bits(one.to_bits() + 4);
        let five_up = f64::from_bits(one.to_bits() + 5);
        assert!(values_equal(
            &JsValue::Number(one),
            &JsValue::Number(four_up),
            Class::Libm
        ));
        assert!(!values_equal(
            &JsValue::Number(one),
            &JsValue::Number(five_up),
            Class::Libm
        ));
        assert_eq!(ulps_between(5e-324, -5e-324), 2);
        assert_eq!(ulps_between(0.0, -0.0), 0);
        assert_eq!(ulps_between(f64::NAN, 1.0), u64::MAX);
    }

    /// Texts of a `"libm"` case: decimal numbers within 4 ulps of each other
    /// (0.1 + 4 ulps is 0.10000000000000006, + 5 is 0.10000000000000007).
    #[test]
    fn libm_compares_decimal_texts_as_doubles() {
        let libm = Class::Libm;
        let text = |s: &str| JsValue::from(s);
        assert!(values_equal(
            &text("0.1"),
            &text("0.10000000000000006"),
            libm
        ));
        assert!(!values_equal(
            &text("0.1"),
            &text("0.10000000000000007"),
            libm
        ));
        assert!(values_equal(&text("-1.5e-3"), &text("-0.0015"), libm));
        assert!(values_equal(
            &text("0.1000000000000000000000000000001"),
            &text("0.1"),
            libm
        ));
        assert!(!values_equal(&text("1"), &text("-1"), libm));
        assert!(values_equal(&text("sha256:ab"), &text("sha256:cd"), libm));
        assert!(!values_equal(&text("1.5"), &text("sha256:cd"), libm));
        assert!(!values_equal(&text("x"), &text("2"), libm));
        assert!(!values_equal(&text(" 1"), &text("1"), libm));
        assert!(!values_equal(
            &text("0.1"),
            &text("0.10000000000000006"),
            Class::Exact
        ));
    }

    #[test]
    fn unmodelled_and_protocol_answers_are_told_apart() {
        let mut summary = Summary::default();
        run_cases(
            "inline",
            concat!(
                r#"{"id":"u","op":"canonicalJson","args":[{"a":{"$js":"accessor"}}],"expect":{"ok":true,"value":"{\"a\":1}"}}"#,
                "\n",
                r#"{"id":"p","op":"internal.numberInputText","args":["x"],"expect":{"ok":true,"value":"x"}}"#,
                "\n",
                r#"{"id":"q","op":"engine.evaluateMeasurementModel","args":[{}],"expect":{"ok":true,"value":1}}"#,
                "\n",
            ),
            &mut summary,
        );
        assert_eq!(summary.failed_total, 1);
        assert_eq!(summary.unmodelled.len(), 1);
        assert!(summary.unmodelled[0].0.starts_with("u (inline:1)"));
        let totals = summary.totals();
        assert_eq!(
            (
                totals.passed,
                totals.failed,
                totals.pending,
                totals.unmodelled
            ),
            (0, 1, 1, 1)
        );
        let report = summary.report();
        assert!(report.contains("UNMODELLED u (inline:1)"));
        assert!(report.contains("FAILED p (inline:2)"));
    }

    #[test]
    fn cases_pass_fail_and_pend() {
        let mut summary = Summary::default();
        run_cases(
            "inline",
            concat!(
                r#"{"id":"a","op":"stableHash","args":["abc"],"expect":{"ok":true,"value":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}}"#,
                "\n",
                r#"{"id":"b","op":"stableHash","args":["abc"],"expect":{"ok":true,"value":"x"}}"#,
                "\n",
                r#"{"id":"c","op":"mean","args":[[1,2]],"expect":{"ok":true,"value":1.5}}"#,
                "\n",
                r#"{"id":"d","op":"stableHash","args":[1],"expect":{"ok":false,"error":{"code":"ERR_INVALID_INPUT","message":"A fingerprint is taken over a string.","details":{"valueType":"number"}}}}"#,
                "\n",
                "not json\n",
            ),
            &mut summary,
        );
        assert_eq!(summary.failed_total, 2);
        let stable = summary
            .per_op
            .iter()
            .find(|row| row.op == "stableHash")
            .unwrap();
        assert_eq!((stable.passed, stable.failed, stable.pending), (2, 1, 0));
        let report = summary.report();
        assert!(report.contains("FAILED b (inline:2)"));
        assert!(report.contains("inline:5"));
    }
}
