//! Port of `src/formula/diagnostics.ts`: the diagnostic a calculation reports
//! beside its result (`CalculationDiagnostic`).

use crate::errors::Details;
use crate::value::JsValue;

/// `DiagnosticSeverity`: `"info" | "warning" | "error"`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DiagnosticSeverity {
    Info,
    Warning,
    Error,
}

impl DiagnosticSeverity {
    /// The severity's text.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            DiagnosticSeverity::Info => "info",
            DiagnosticSeverity::Warning => "warning",
            DiagnosticSeverity::Error => "error",
        }
    }
}

/// `CalculationDiagnostic`: a code, a severity, a message, and details when
/// the reference's object literal has them (in the order it writes them).
#[derive(Clone, Debug)]
pub struct CalculationDiagnostic {
    pub code: String,
    pub severity: DiagnosticSeverity,
    pub message: String,
    pub details: Option<Details>,
}

impl CalculationDiagnostic {
    /// The object the reference builds: `code`, `severity`, `message`, then
    /// `details` when there are some (absent, not `undefined`, otherwise).
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        let mut entries = vec![
            ("code".to_owned(), JsValue::from(self.code.as_str())),
            ("severity".to_owned(), JsValue::from(self.severity.as_str())),
            ("message".to_owned(), JsValue::from(self.message.as_str())),
        ];
        if let Some(details) = &self.details {
            entries.push(("details".to_owned(), JsValue::object(details.clone())));
        }
        JsValue::object(entries)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::value::tjson::encode_to_string;

    #[test]
    fn encodes_in_the_reference_key_order() {
        let diagnostic = CalculationDiagnostic {
            code: "MEASUREMENT_MODEL_AUDIT_CONTEXT".to_owned(),
            severity: DiagnosticSeverity::Info,
            message: "Measurement model audit context captured.".to_owned(),
            details: Some(crate::details! { "variables" => JsValue::string_array(&["x"]) }),
        };
        assert_eq!(
            encode_to_string(&diagnostic.to_js()),
            r#"{"code":"MEASUREMENT_MODEL_AUDIT_CONTEXT","severity":"info","message":"Measurement model audit context captured.","details":{"variables":["x"]}}"#
        );
        let bare = CalculationDiagnostic {
            details: None,
            severity: DiagnosticSeverity::Warning,
            ..diagnostic
        };
        assert_eq!(
            encode_to_string(&bare.to_js()),
            r#"{"code":"MEASUREMENT_MODEL_AUDIT_CONTEXT","severity":"warning","message":"Measurement model audit context captured."}"#
        );
    }
}
