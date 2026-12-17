//! Port of `src/gum/psd.ts`: the positive-semidefiniteness test for a
//! correlation matrix, shared by the measurement-model covariance validation
//! and the generalized Welch–Satterthwaite helper so both reject the same
//! matrices.
//!
//! The test is a Cholesky factorization run in dimensionless correlation
//! space (unit diagonal). It reports the defect instead of failing: each
//! caller raises its own error code.

use crate::value::JsValue;

/// `CorrelationMatrixDefect`: the first place the factorization breaks down.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum CorrelationMatrixDefect {
    /// `{ kind: "negative_pivot", pivot, value }`: the diagonal of row
    /// `pivot` is below `-tolerance` once the rows above are subtracted.
    NegativePivot { pivot: usize, value: f64 },
    /// `{ kind: "singular_residual", row, column, residual }`: an exactly
    /// collapsed pivot `column` leaves a residual beyond the tolerance.
    SingularResidual {
        row: usize,
        column: usize,
        residual: f64,
    },
}

impl CorrelationMatrixDefect {
    /// The reference's object, keys in its literal's order.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        match *self {
            CorrelationMatrixDefect::NegativePivot { pivot, value } => JsValue::object(vec![
                ("kind".to_owned(), JsValue::from("negative_pivot")),
                ("pivot".to_owned(), JsValue::from_usize(pivot)),
                ("value".to_owned(), JsValue::Number(value)),
            ]),
            CorrelationMatrixDefect::SingularResidual {
                row,
                column,
                residual,
            } => JsValue::object(vec![
                ("kind".to_owned(), JsValue::from("singular_residual")),
                ("row".to_owned(), JsValue::from_usize(row)),
                ("column".to_owned(), JsValue::from_usize(column)),
                ("residual".to_owned(), JsValue::Number(residual)),
            ]),
        }
    }
}

/// `correlationMatrixDefect(normalized, tolerance)`.
///
/// Only the lower triangle is read, `normalized[i][j]` for `j <= i`, as in the
/// reference. An entry a short row does not have reads as NaN: in the
/// reference it is `undefined`, and every use of it (`-=`, `<`, `<=`,
/// `Math.sqrt`, `/`, `Math.abs(…) >`) gives what NaN gives, so the two are
/// indistinguishable in the result.
///
/// The factor `l` is built row by row instead of as a zero-filled square:
/// row `i` holds the columns computed so far, and every read of the reference
/// (`l[i][k]`, `l[j][k]` for `k < j <= i`, `l[j][j]`) falls on a computed
/// entry, so the sums run over the same products in the same order.
#[must_use]
pub fn correlation_matrix_defect<R: AsRef<[f64]>>(
    normalized: &[R],
    tolerance: f64,
) -> Option<CorrelationMatrixDefect> {
    let mut l: Vec<Vec<f64>> = Vec::with_capacity(normalized.len());
    for (i, row) in normalized.iter().enumerate() {
        let row = row.as_ref();
        let mut l_i: Vec<f64> = Vec::with_capacity(i.saturating_add(1));
        for j in 0..=i {
            let mut sum = row.get(j).copied().unwrap_or(f64::NAN);
            if j == i {
                // l_i holds l[i][0..i): Σ_k l[i][k]·l[i][k], k ascending.
                for &value in &l_i {
                    sum -= value * value;
                }
                if sum < -tolerance {
                    return Some(CorrelationMatrixDefect::NegativePivot {
                        pivot: i,
                        value: sum,
                    });
                }
                l_i.push(if sum <= 0.0 { 0.0 } else { sum.sqrt() });
            } else {
                // l_i holds l[i][0..j), l_j holds l[j][0..=j]: the zip stops at
                // k = j. A row j that is missing cannot happen (j < i); it
                // would read as the reference's zero fill.
                let l_j: &[f64] = l.get(j).map_or(&[], Vec::as_slice);
                for (a, b) in l_i.iter().zip(l_j) {
                    sum -= a * b;
                }
                let pivot = l_j.get(j).copied().unwrap_or(0.0);
                if pivot > 0.0 {
                    // Any positive pivot is factored, however small; only an
                    // exactly collapsed one needs the residual test.
                    l_i.push(sum / pivot);
                } else if sum.abs() > tolerance {
                    return Some(CorrelationMatrixDefect::SingularResidual {
                        row: i,
                        column: j,
                        residual: sum,
                    });
                } else {
                    l_i.push(0.0);
                }
            }
        }
        l.push(l_i);
    }
    None
}

#[cfg(test)]
mod tests;
