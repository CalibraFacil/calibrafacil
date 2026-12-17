//! Port of `src/numeric/`.

pub mod elementary;
pub mod number_text;
pub mod validation;

#[cfg(feature = "wave-numeric")]
pub mod backend;
#[cfg(feature = "wave-numeric")]
pub mod decimal;
#[cfg(feature = "wave-numeric")]
pub mod types;

/// `NumericMode` of `src/numeric/types.ts`. It lives here, outside the
/// `wave-numeric` area, because `src/engine/options.ts` (the `wave-syntax`
/// area) needs it too and the two areas must build without each other.
/// `numeric::types` re-exports it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NumericMode {
    Number,
    Decimal,
}

impl NumericMode {
    /// `"number"` or `"decimal"`.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            NumericMode::Number => "number",
            NumericMode::Decimal => "decimal",
        }
    }
}
