use super::*;

fn encoded(defect: Option<CorrelationMatrixDefect>) -> String {
    crate::value::tjson::encode_to_string(&defect.map_or(JsValue::Null, |d| d.to_js()))
}

/// `correlationMatrixDefect(m, 1e-12)` in the reference, under tsx.
#[test]
fn defects_follow_the_reference() {
    let equi = [[1.0, -0.9, -0.9], [-0.9, 1.0, -0.9], [-0.9, -0.9, 1.0]];
    assert_eq!(
        encoded(correlation_matrix_defect(&equi, 1e-12)),
        r#"{"kind":"negative_pivot","pivot":2,"value":-15.200000000000005}"#
    );
    let residual = [[1.0, 1.0, 0.5], [1.0, 1.0, 0.6], [0.5, 0.6, 1.0]];
    assert_eq!(
        encoded(correlation_matrix_defect(&residual, 1e-12)),
        r#"{"kind":"singular_residual","row":2,"column":1,"residual":0.09999999999999998}"#
    );
    assert_eq!(
        encoded(correlation_matrix_defect(&[[1.0, 0.5], [0.5, 1.0]], 1e-12)),
        "null"
    );
    let empty: [[f64; 0]; 0] = [];
    assert_eq!(encoded(correlation_matrix_defect(&empty, 1e-12)), "null");
}

/// A short row reads as `undefined` in the reference, NaN here: the same
/// comparisons fail. `correlationMatrixDefect([[], [0.5]], 1e-12)` under tsx:
/// the NaN pivot is not positive, so 0.5 is a residual.
#[test]
fn short_rows_read_as_nan() {
    let short: [&[f64]; 2] = [&[], &[0.5]];
    assert_eq!(
        encoded(correlation_matrix_defect(&short, 1e-12)),
        r#"{"kind":"singular_residual","row":1,"column":0,"residual":0.5}"#
    );
}
