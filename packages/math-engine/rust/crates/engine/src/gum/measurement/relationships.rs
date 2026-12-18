//! `collectRelationships`, `covarianceFromRelationships`,
//! `validateCovarianceMatrix` and `canonicalRelationships`.
//!
//! The reference keeps the relationships of each kind in a `Map` keyed by the
//! pair: iterated in insertion order, the first entry of a pair kept and a
//! later one only compared with it. [`Relationships`] is that map: a list in
//! insertion order and an index by key.

use std::collections::BTreeMap;

use super::{ResolvedQuantity, diagnostic, field, number_text, numeric_input_to_number};
use crate::audit::canonical_json::canonical_json;
use crate::details;
use crate::engine::options::NormalizedCalculationEngineOptions;
use crate::errors::{EngineError, ErrorCode, Failure, make_error};
use crate::formula::diagnostics::{CalculationDiagnostic, DiagnosticSeverity};
use crate::gum::psd::{CorrelationMatrixDefect, correlation_matrix_defect};
use crate::js;
use crate::numeric::number_text::canonical_round_trip_number;
use crate::parser::identifiers::assert_safe_identifier;
use crate::validation::shape::{
    assert_dense_array, assert_no_dangerous_keys, assert_plain_record, value_kind,
};
use crate::value::{JsValue, Record};

/// The identifier length limit a relationship's symbol is checked against
/// (the reference's literal, not the engine's option).
const RELATIONSHIP_SYMBOL_MAX_LENGTH: f64 = 1024.0;

/// `"correlation" | "covariance"`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Source {
    Correlation,
    Covariance,
}

impl Source {
    const fn as_str(self) -> &'static str {
        match self {
            Source::Correlation => "correlation",
            Source::Covariance => "covariance",
        }
    }

    /// `${source}s`: the input field and the root of every path.
    const fn field(self) -> &'static str {
        match self {
            Source::Correlation => "correlations",
            Source::Covariance => "covariances",
        }
    }
}

/// `PairIndexes`.
#[derive(Clone, Debug)]
struct PairIndexes {
    i: usize,
    j: usize,
    key: String,
    symbol_a: String,
    symbol_b: String,
}

/// `RelationshipEntry`.
#[derive(Clone, Debug)]
struct RelationshipEntry {
    i: usize,
    j: usize,
    symbol_a: String,
    symbol_b: String,
    value: f64,
}

/// The `Map<string, RelationshipEntry>` of one kind.
#[derive(Debug, Default)]
struct Relationships {
    entries: Vec<RelationshipEntry>,
    positions: BTreeMap<String, usize>,
}

impl Relationships {
    fn get(&self, key: &str) -> Option<&RelationshipEntry> {
        self.positions
            .get(key)
            .and_then(|&position| self.entries.get(position))
    }

    /// `map.size`: the diagonal entries of a matrix count.
    fn size(&self) -> usize {
        self.entries.len()
    }

    /// `offDiagonalCount(map)`.
    fn off_diagonal_count(&self) -> usize {
        self.entries
            .iter()
            .filter(|entry| entry.i != entry.j)
            .count()
    }
}

/// `CovarianceFromRelationships`.
#[derive(Debug)]
pub(super) struct CovarianceFromRelationships {
    pub covariance: Vec<Vec<f64>>,
    /// The off-diagonal entries declared, of both kinds.
    pub relationship_count: usize,
    /// `None` when the field was not given at all.
    pub canonical_correlations: Option<JsValue>,
    pub canonical_covariances: Option<JsValue>,
}

/// `pairKey(symbolA, symbolB)`: the two names in code-unit order, joined by
/// U+0000.
fn pair_key(symbol_a: &str, symbol_b: &str) -> String {
    if js::utf16_cmp(symbol_a, symbol_b) == std::cmp::Ordering::Less {
        format!("{symbol_a}\u{0}{symbol_b}")
    } else {
        format!("{symbol_b}\u{0}{symbol_a}")
    }
}

/// `assertRelationshipSymbol(value, path, symbolToIndex)`.
fn assert_relationship_symbol<'a>(
    value: &'a JsValue,
    path: &str,
    symbol_to_index: &BTreeMap<String, usize>,
) -> Result<&'a str, EngineError> {
    let JsValue::String(symbol) = value else {
        return Err(make_error(
            ErrorCode::InvalidRelationship,
            "Relationship symbol must be a string.",
            Some(details! { "path" => path, "valueType" => value_kind(value) }),
        ));
    };
    assert_safe_identifier(symbol, RELATIONSHIP_SYMBOL_MAX_LENGTH)?;
    if !symbol_to_index.contains_key(symbol.as_str()) {
        return Err(make_error(
            ErrorCode::UnknownRelationshipSymbol,
            "Correlation or covariance references an unknown quantity.",
            Some(details! { "path" => path, "symbol" => symbol.as_str() }),
        ));
    }
    Ok(symbol)
}

/// `validatePair(symbolA, symbolB, symbolToIndex, path, allowDiagonal)`.
fn validate_pair(
    symbol_a: &JsValue,
    symbol_b: &JsValue,
    symbol_to_index: &BTreeMap<String, usize>,
    path: &str,
    allow_diagonal: bool,
) -> Result<PairIndexes, EngineError> {
    let symbol_a =
        assert_relationship_symbol(symbol_a, &format!("{path}.symbols[0]"), symbol_to_index)?;
    let symbol_b =
        assert_relationship_symbol(symbol_b, &format!("{path}.symbols[1]"), symbol_to_index)?;
    if !allow_diagonal && symbol_a == symbol_b {
        return Err(make_error(
            ErrorCode::InvalidRelationship,
            "Pairwise relationship symbols must reference two different quantities.",
            Some(details! {
                "path" => path,
                "symbols" => JsValue::string_array(&[symbol_a, symbol_b]),
            }),
        ));
    }
    match (symbol_to_index.get(symbol_a), symbol_to_index.get(symbol_b)) {
        (Some(&i), Some(&j)) => Ok(PairIndexes {
            i,
            j,
            key: pair_key(symbol_a, symbol_b),
            symbol_a: symbol_a.to_owned(),
            symbol_b: symbol_b.to_owned(),
        }),
        _ => Err(make_error(
            ErrorCode::UnknownRelationshipSymbol,
            "Correlation or covariance references an unknown quantity.",
            Some(details! { "path" => path, "symbolA" => symbol_a, "symbolB" => symbol_b }),
        )),
    }
}

/// `assertRelationshipSymbols(value, path, symbolToIndex, allowDiagonal)`:
/// the `symbols` of an object entry, an array of exactly two.
fn assert_relationship_symbols(
    value: &JsValue,
    path: &str,
    symbol_to_index: &BTreeMap<String, usize>,
) -> Result<PairIndexes, EngineError> {
    let JsValue::Array(elements) = value else {
        return Err(make_error(
            ErrorCode::InvalidRelationship,
            "Relationship symbols must be an array with exactly two entries.",
            Some(details! {
                "path" => path,
                "valueType" => value_kind(value),
                "actualLength" => JsValue::Undefined,
            }),
        ));
    };
    let [first, second] = elements.as_slice() else {
        return Err(make_error(
            ErrorCode::InvalidRelationship,
            "Relationship symbols must be an array with exactly two entries.",
            Some(details! {
                "path" => path,
                "valueType" => value_kind(value),
                "actualLength" => JsValue::from_usize(elements.len()),
            }),
        ));
    };
    assert_dense_array(elements, path, ErrorCode::InvalidRelationship)?;
    validate_pair(first, second, symbol_to_index, path, false)
}

/// `assertNoUnsupportedRelationshipKeys(record, allowed, path)`.
fn assert_no_unsupported_relationship_keys(
    record: &Record,
    allowed: [&str; 2],
    path: &str,
) -> Result<(), EngineError> {
    match record.keys().find(|key| !allowed.contains(key)) {
        Some(key) => Err(make_error(
            ErrorCode::InvalidRelationship,
            "Relationship object contains an unsupported field.",
            Some(details! { "path" => format!("{path}.{key}"), "field" => key }),
        )),
        None => Ok(()),
    }
}

/// `collectRelationships(input, source, symbolToIndex, options)`, its
/// closures as methods.
struct Collector<'a> {
    source: Source,
    symbol_to_index: &'a BTreeMap<String, usize>,
    options: &'a NormalizedCalculationEngineOptions,
    map: Relationships,
}

impl Collector<'_> {
    /// `apply(pair, valueInput, valuePath)`.
    fn apply(
        &mut self,
        pair: PairIndexes,
        value_input: &JsValue,
        value_path: &str,
    ) -> Result<(), EngineError> {
        let value = numeric_input_to_number(value_input, value_path, self.options, false)?;
        if self.source == Source::Correlation && !(-1.0..=1.0).contains(&value) {
            return Err(make_error(
                ErrorCode::InvalidCorrelation,
                "Correlation coefficients must be between -1 and 1.",
                Some(details! {
                    "path" => value_path,
                    "symbolA" => pair.symbol_a.as_str(),
                    "symbolB" => pair.symbol_b.as_str(),
                    "coefficient" => value,
                }),
            ));
        }
        if !value.is_finite() {
            return Err(make_error(
                ErrorCode::InvalidUncertainty,
                "Covariance/correlation must be finite.",
                Some(details! {
                    "path" => value_path,
                    "symbolA" => pair.symbol_a.as_str(),
                    "symbolB" => pair.symbol_b.as_str(),
                    "value" => value,
                }),
            ));
        }
        if let Some(existing) = self.map.get(&pair.key) {
            // `assertAlmostSame(existing, entry, tolerance)`.
            if (existing.value - value).abs() > self.options.covariance_matrix_tolerance {
                return Err(make_error(
                    ErrorCode::DuplicateRelationship,
                    "Duplicate correlation/covariance relationship has conflicting values.",
                    Some(details! {
                        "path" => format!(
                            "{}({},{})",
                            self.source.as_str(),
                            pair.symbol_a,
                            pair.symbol_b
                        ),
                        "pair" => JsValue::string_array(&[&pair.symbol_a, &pair.symbol_b]),
                        "firstValue" => existing.value,
                        "secondValue" => value,
                        "source" => self.source.as_str(),
                    }),
                ));
            }
            return Ok(());
        }
        let position = self.map.entries.len();
        self.map.positions.insert(pair.key, position);
        self.map.entries.push(RelationshipEntry {
            i: pair.i,
            j: pair.j,
            symbol_a: pair.symbol_a,
            symbol_b: pair.symbol_b,
            value,
        });
        Ok(())
    }

    /// `parseObjectEntry(entry, index)`.
    fn parse_object_entry(&mut self, entry: &JsValue, index: usize) -> Result<(), EngineError> {
        let path = format!("{}[{index}]", self.source.field());
        let record = assert_plain_record(
            entry,
            &path,
            ErrorCode::InvalidRelationship,
            "Relationship entry must be a tuple or plain object.",
        )?;
        assert_no_dangerous_keys(record, &path, ErrorCode::InvalidRelationship)?;
        let pair = assert_relationship_symbols(
            field(record, "symbols"),
            &format!("{path}.symbols"),
            self.symbol_to_index,
        )?;
        if self.source == Source::Correlation {
            if record.has_own("covariance") {
                return Err(make_error(
                    ErrorCode::ConflictingRelationshipFields,
                    "Correlation entries must not contain covariance.",
                    Some(details! { "path" => format!("{path}.covariance") }),
                ));
            }
            let has_coefficient = record.has_own("coefficient");
            let has_correlation = record.has_own("correlation");
            if has_coefficient && has_correlation {
                return Err(make_error(
                    ErrorCode::ConflictingRelationshipFields,
                    "Correlation entry must use exactly one of coefficient or correlation.",
                    Some(details! { "path" => path }),
                ));
            }
            if !has_coefficient && !has_correlation {
                return Err(make_error(
                    ErrorCode::InvalidRelationship,
                    "Correlation entry requires coefficient or correlation.",
                    Some(details! { "path" => path }),
                ));
            }
            let key = if has_coefficient {
                "coefficient"
            } else {
                "correlation"
            };
            assert_no_unsupported_relationship_keys(record, ["symbols", key], &path)?;
            return self.apply(pair, field(record, key), &format!("{path}.{key}"));
        }
        if record.has_own("coefficient") || record.has_own("correlation") {
            return Err(make_error(
                ErrorCode::ConflictingRelationshipFields,
                "Covariance entries must not contain coefficient or correlation.",
                Some(details! { "path" => path }),
            ));
        }
        if !record.has_own("covariance") {
            return Err(make_error(
                ErrorCode::InvalidRelationship,
                "Covariance entry requires covariance.",
                Some(details! { "path" => path }),
            ));
        }
        assert_no_unsupported_relationship_keys(record, ["symbols", "covariance"], &path)?;
        self.apply(
            pair,
            field(record, "covariance"),
            &format!("{path}.covariance"),
        )
    }

    /// The list form: tuples `[a, b, value]` and objects.
    fn collect_list(&mut self, elements: &[JsValue]) -> Result<(), EngineError> {
        let field_name = self.source.field();
        assert_dense_array(elements, field_name, ErrorCode::InvalidRelationship)?;
        for (index, entry) in elements.iter().enumerate() {
            let JsValue::Array(tuple) = entry else {
                self.parse_object_entry(entry, index)?;
                continue;
            };
            let path = format!("{field_name}[{index}]");
            let [symbol_a, symbol_b, value] = tuple.as_slice() else {
                return Err(make_error(
                    ErrorCode::InvalidRelationship,
                    "Tuple relationship entries must have exactly three elements.",
                    Some(details! {
                        "path" => path,
                        "actualLength" => JsValue::from_usize(tuple.len()),
                    }),
                ));
            };
            assert_dense_array(tuple, &path, ErrorCode::InvalidRelationship)?;
            let pair = validate_pair(symbol_a, symbol_b, self.symbol_to_index, &path, false)?;
            self.apply(pair, value, &format!("{path}[2]"))?;
        }
        Ok(())
    }

    /// The matrix form: rows and columns by symbol, each in sorted order; the
    /// diagonal allowed.
    fn collect_matrix(&mut self, input: &JsValue) -> Result<(), EngineError> {
        let field_name = self.source.field();
        let matrix = assert_plain_record(
            input,
            field_name,
            ErrorCode::InvalidRelationship,
            "Relationship matrix must be a plain object.",
        )?;
        assert_no_dangerous_keys(matrix, field_name, ErrorCode::InvalidRelationship)?;
        let mut rows: Vec<&str> = matrix.keys().collect();
        js::sort_strings(&mut rows);
        for symbol_a in rows {
            let row_path = format!("{field_name}.{symbol_a}");
            let symbol_a_value = JsValue::from(symbol_a);
            assert_relationship_symbol(&symbol_a_value, &row_path, self.symbol_to_index)?;
            let row = assert_plain_record(
                field(matrix, symbol_a),
                &row_path,
                ErrorCode::InvalidRelationship,
                "Relationship matrix row must be a plain object.",
            )?;
            assert_no_dangerous_keys(row, &row_path, ErrorCode::InvalidRelationship)?;
            let mut columns: Vec<&str> = row.keys().collect();
            js::sort_strings(&mut columns);
            for symbol_b in columns {
                let cell_path = format!("{row_path}.{symbol_b}");
                let pair = validate_pair(
                    &symbol_a_value,
                    &JsValue::from(symbol_b),
                    self.symbol_to_index,
                    &cell_path,
                    true,
                )?;
                self.apply(pair, field(row, symbol_b), &cell_path)?;
            }
        }
        Ok(())
    }
}

/// `collectRelationships(input, source, symbolToIndex, options)`.
fn collect_relationships(
    input: &JsValue,
    source: Source,
    symbol_to_index: &BTreeMap<String, usize>,
    options: &NormalizedCalculationEngineOptions,
) -> Result<Relationships, EngineError> {
    let mut collector = Collector {
        source,
        symbol_to_index,
        options,
        map: Relationships::default(),
    };
    match input {
        JsValue::Undefined => {}
        JsValue::Array(elements) => collector.collect_list(elements)?,
        other => collector.collect_matrix(other)?,
    }
    Ok(collector.map)
}

/// `quantities[i]!.standardUncertainty`.
fn uncertainty(quantities: &[ResolvedQuantity], index: usize) -> f64 {
    quantities
        .get(index)
        .map_or(f64::NAN, |quantity| quantity.standard_uncertainty)
}

/// `matrix[i][j] = value` on a square matrix.
fn set_cell(matrix: &mut [Vec<f64>], i: usize, j: usize, value: f64) {
    if let Some(cell) = matrix.get_mut(i).and_then(|row| row.get_mut(j)) {
        *cell = value;
    }
}

/// `matrix[i]?.[j] ?? NaN`.
fn cell(matrix: &[Vec<f64>], i: usize, j: usize) -> f64 {
    matrix
        .get(i)
        .and_then(|row| row.get(j))
        .copied()
        .unwrap_or(f64::NAN)
}

/// The diagonal entries checked against the quantities: a correlation of 1, a
/// covariance equal to u² within a relative tolerance.
fn check_diagonal(
    correlations: &Relationships,
    covariances: &Relationships,
    covariance: &[Vec<f64>],
    tolerance: f64,
) -> Result<(), EngineError> {
    for entry in &correlations.entries {
        if entry.i == entry.j && (entry.value - 1.0).abs() > tolerance {
            return Err(make_error(
                ErrorCode::InvalidCorrelation,
                "Correlation matrix diagonal entries must be 1.",
                Some(details! { "symbol" => entry.symbol_a.as_str(), "value" => entry.value }),
            ));
        }
    }
    for entry in &covariances.entries {
        if entry.i != entry.j {
            continue;
        }
        let expected = cell(covariance, entry.i, entry.i);
        if (entry.value - expected).abs() > tolerance * js::math_max(expected.abs(), js::MIN_VALUE)
        {
            return Err(make_error(
                ErrorCode::InvalidCovarianceMatrix,
                "Covariance matrix diagonal contradicts quantity uncertainty.",
                Some(details! {
                    "symbol" => entry.symbol_a.as_str(),
                    "expected" => expected,
                    "actual" => entry.value,
                }),
            ));
        }
    }
    Ok(())
}

/// `covarianceFromRelationships(quantities, input, symbolToIndex, options,
/// diagnostics)`.
pub(super) fn covariance_from_relationships(
    quantities: &[ResolvedQuantity],
    input: &Record,
    symbol_to_index: &BTreeMap<String, usize>,
    options: &NormalizedCalculationEngineOptions,
    diagnostics: &mut Vec<CalculationDiagnostic>,
) -> Result<CovarianceFromRelationships, Failure> {
    let size = quantities.len();
    let mut covariance: Vec<Vec<f64>> = vec![vec![0.0; size]; size];
    for (i, quantity) in quantities.iter().enumerate() {
        let u = quantity.standard_uncertainty;
        set_cell(&mut covariance, i, i, u * u);
    }

    let correlations_input = field(input, "correlations");
    let covariances_input = field(input, "covariances");
    let correlations = collect_relationships(
        correlations_input,
        Source::Correlation,
        symbol_to_index,
        options,
    )?;
    let covariances = collect_relationships(
        covariances_input,
        Source::Covariance,
        symbol_to_index,
        options,
    )?;
    let tolerance = options.covariance_matrix_tolerance;
    check_diagonal(&correlations, &covariances, &covariance, tolerance)?;

    for correlation in &correlations.entries {
        if correlation.i == correlation.j {
            continue;
        }
        let u_i = uncertainty(quantities, correlation.i);
        let u_j = uncertainty(quantities, correlation.j);
        let expected_covariance = correlation.value * u_i * u_j;
        let key = pair_key(&correlation.symbol_a, &correlation.symbol_b);
        if let Some(declared) = covariances.get(&key) {
            // Relative tolerance: a covariance scales as u_i·u_j.
            let scale = u_i * u_j;
            if (declared.value - expected_covariance).abs()
                > tolerance * js::math_max(scale, js::MIN_VALUE)
            {
                return Err(make_error(
                    ErrorCode::InvalidCovarianceMatrix,
                    "Correlation and covariance for the same pair are inconsistent.",
                    Some(details! {
                        "pair" => JsValue::string_array(&[&correlation.symbol_a, &correlation.symbol_b]),
                        "correlation" => correlation.value,
                        "covariance" => declared.value,
                        "expectedCovariance" => expected_covariance,
                    }),
                )
                .into());
            }
            continue;
        }
        set_cell(
            &mut covariance,
            correlation.i,
            correlation.j,
            expected_covariance,
        );
        set_cell(
            &mut covariance,
            correlation.j,
            correlation.i,
            expected_covariance,
        );
    }
    for declared in &covariances.entries {
        if declared.i == declared.j {
            continue;
        }
        set_cell(&mut covariance, declared.i, declared.j, declared.value);
        set_cell(&mut covariance, declared.j, declared.i, declared.value);
    }

    validate_covariance_matrix(&covariance, quantities, tolerance)?;
    if correlations.size() > 0 || covariances.size() > 0 {
        let mut texts = Vec::with_capacity(size);
        for row in &covariance {
            let mut row_texts = Vec::with_capacity(size);
            for value in row {
                row_texts.push(JsValue::from(number_text(*value, options)?));
            }
            texts.push(JsValue::Array(row_texts));
        }
        diagnostics.push(diagnostic(
            "COVARIANCE_TERMS_INCLUDED",
            DiagnosticSeverity::Info,
            "Combined standard uncertainty includes validated covariance/correlation terms.",
            details! {
                "correlations" => JsValue::from_usize(correlations.off_diagonal_count()),
                "covariances" => JsValue::from_usize(covariances.off_diagonal_count()),
                "covarianceMatrix" => JsValue::Array(texts),
            },
        ));
    }
    let relationship_count = correlations
        .off_diagonal_count()
        .saturating_add(covariances.off_diagonal_count());
    Ok(CovarianceFromRelationships {
        covariance,
        relationship_count,
        canonical_correlations: if correlations_input.is_undefined() {
            None
        } else {
            Some(canonical_relationships(&correlations)?)
        },
        canonical_covariances: if covariances_input.is_undefined() {
            None
        } else {
            Some(canonical_relationships(&covariances)?)
        },
    })
}

/// `validateCovarianceMatrix(matrix, quantities, tolerance)`: symmetric,
/// finite, bounded by u_i·u_j, and positive semidefinite in correlation
/// space.
fn validate_covariance_matrix(
    matrix: &[Vec<f64>],
    quantities: &[ResolvedQuantity],
    tolerance: f64,
) -> Result<(), EngineError> {
    let size = matrix.len();
    let mut normalized: Vec<Vec<f64>> = Vec::with_capacity(size);
    for (i, row) in matrix.iter().enumerate() {
        if row.len() != size {
            return Err(make_error(
                ErrorCode::InvalidCovarianceMatrix,
                "Covariance matrix must be square.",
                Some(details! { "row" => JsValue::from_usize(i) }),
            ));
        }
        let mut normalized_row = Vec::with_capacity(size);
        for j in 0..size {
            let a = cell(matrix, i, j);
            let b = cell(matrix, j, i);
            let bound = uncertainty(quantities, i) * uncertainty(quantities, j);
            if !a.is_finite() || !b.is_finite() || (a - b).abs() > tolerance * bound {
                return Err(make_error(
                    ErrorCode::InvalidCovarianceMatrix,
                    "Covariance matrix must be symmetric and finite.",
                    Some(details! {
                        "i" => JsValue::from_usize(i),
                        "j" => JsValue::from_usize(j),
                        "a" => a,
                        "b" => b,
                    }),
                ));
            }
            if (bound == 0.0 && a != 0.0) || a.abs() - bound > tolerance * bound {
                return Err(make_error(
                    ErrorCode::InvalidCovarianceMatrix,
                    "Covariance magnitude exceeds the product of standard uncertainties.",
                    Some(details! {
                        "i" => JsValue::from_usize(i),
                        "j" => JsValue::from_usize(j),
                        "covariance" => a,
                        "bound" => bound,
                    }),
                ));
            }
            normalized_row.push(if bound == 0.0 { 0.0 } else { a / bound });
        }
        normalized.push(normalized_row);
    }
    match correlation_matrix_defect(&normalized, tolerance) {
        None => Ok(()),
        Some(CorrelationMatrixDefect::NegativePivot { pivot, value }) => Err(make_error(
            ErrorCode::InvalidCovarianceMatrix,
            "Covariance matrix is not positive semidefinite.",
            Some(details! { "pivot" => JsValue::from_usize(pivot), "value" => value }),
        )),
        Some(CorrelationMatrixDefect::SingularResidual {
            row,
            column,
            residual,
        }) => Err(make_error(
            ErrorCode::InvalidCovarianceMatrix,
            "Covariance matrix is not positive semidefinite near a singular pivot.",
            Some(details! {
                "i" => JsValue::from_usize(row),
                "j" => JsValue::from_usize(column),
                "residual" => residual,
            }),
        )),
    }
}

/// `canonicalRelationships(relationships)`: the off-diagonal pairs as the
/// calculation used them, `{ symbols: [a, b] sorted, value: text }`, ordered
/// by their canonical JSON (code units; the sort is stable).
fn canonical_relationships(relationships: &Relationships) -> Result<JsValue, Failure> {
    let mut keyed: Vec<(String, JsValue)> = Vec::new();
    for entry in &relationships.entries {
        if entry.i == entry.j {
            continue;
        }
        let mut symbols = [entry.symbol_a.as_str(), entry.symbol_b.as_str()];
        js::sort_strings(&mut symbols);
        let value = JsValue::object(vec![
            ("symbols".to_owned(), JsValue::string_array(&symbols)),
            (
                "value".to_owned(),
                JsValue::from(canonical_round_trip_number(entry.value)?),
            ),
        ]);
        keyed.push((canonical_json(&value)?, value));
    }
    keyed.sort_by(|a, b| js::utf16_cmp(&a.0, &b.0));
    Ok(JsValue::Array(
        keyed.into_iter().map(|(_, value)| value).collect(),
    ))
}
