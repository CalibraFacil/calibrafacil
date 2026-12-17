#![allow(
    clippy::float_cmp,
    reason = "test code: the bits of each result are the point"
)]

use super::*;

fn bits(result: Result<f64, EngineError>) -> u64 {
    result.unwrap().to_bits()
}

fn error(result: Result<f64, EngineError>) -> EngineError {
    result.unwrap_err()
}

/// `Math.PI`, `Math.SQRT2`, `Number.EPSILON`, `Math.sqrt(Math.PI)` and
/// `Math.sqrt(2 * Math.PI)` in Node 26, by their bits.
#[test]
fn constants_have_the_bits_of_node() {
    assert_eq!(PI.to_bits(), 0x4009_21fb_5444_2d18);
    assert_eq!(SQRT_2.to_bits(), 0x3ff6_a09e_667f_3bcd);
    assert_eq!(EPSILON.to_bits(), 0x3cb0_0000_0000_0000);
    assert_eq!(SQRT_PI.to_bits(), 0x3ffc_5bf8_91b4_ef6a);
    assert_eq!(SQRT_PI.to_bits(), PI.sqrt().to_bits());
    assert_eq!(SQRT_TWO_PI.to_bits(), 0x4004_0d93_1ff6_2705);
    assert_eq!(SQRT_TWO_PI.to_bits(), (2.0 * PI).sqrt().to_bits());
    // 1 + 1e-12, the bound of the correlation checks.
    assert_eq!((1.0f64 + 1e-12).to_bits(), 0x3ff0_0000_0000_1198);
}

/// Each value printed by the reference under tsx (`src/gum/statistics.ts`),
/// with its bits.
#[test]
fn typed_entries_reproduce_the_reference() {
    assert_eq!(
        bits(coverage_factor_for_probability(0.95, 10.0)),
        0x4001_d33a_7661_d305
    );
    assert_eq!(
        bits(coverage_factor_for_probability(0.9545, f64::INFINITY)),
        0x4000_0001_4803_c038
    );
    assert_eq!(
        bits(coverage_factor_for_probability(0.99, 2.5)),
        0x401c_a7a8_5968_e140
    );
    assert_eq!(bits(student_t_quantile(0.975, 1e6)), 0x3fff_5c05_aebc_6e0a);
    assert_eq!(bits(student_t_quantile(1e-300, 1.0)), 0xfe1e_6b6f_220d_d95a);
    assert_eq!(
        bits(welch_satterthwaite_degrees_of_freedom(
            3.0,
            &[1.0, 1.0, 1.0],
            &[10.0, 20.0, f64::INFINITY]
        )),
        0x404e_0000_0000_0002
    );
    // The review's example: three equal components, ν = 10, every ρ = 0.5.
    let equi = vec![
        vec![1.0, 0.5, 0.5],
        vec![0.5, 1.0, 0.5],
        vec![0.5, 0.5, 1.0],
    ];
    assert_eq!(
        bits(generalized_welch_satterthwaite_degrees_of_freedom(
            6.0,
            &[1.0, 1.0, 1.0],
            &equi,
            &[10.0, 10.0, 10.0]
        )),
        0x403d_e813_23e3_4a29
    );
    assert_eq!(bits(log_gamma(0.1)), 0x4002_058e_35f3_deef);
    assert_eq!(bits(erf(-0.5)), 0xbfe0_a7ef_5c18_edd3);
    assert_eq!(bits(mean(&[1.0, 2.0, 3.5])), 0x4001_5555_5555_5555);
    assert_eq!(
        bits(sample_standard_deviation(&[1.0, 2.0, 3.5])),
        0x3ff4_2205_32e4_8a3d
    );
}

#[test]
fn errors_carry_the_reference_details() {
    let not_psd = vec![
        vec![1.0, -0.9, -0.9],
        vec![-0.9, 1.0, -0.9],
        vec![-0.9, -0.9, 1.0],
    ];
    let failure = error(generalized_welch_satterthwaite_degrees_of_freedom(
        1.0,
        &[1.0, 1.0, 1.0],
        &not_psd,
        &[10.0, 10.0, 10.0],
    ));
    assert_eq!(
        failure.message,
        "Correlation matrix is not positive semidefinite."
    );
    assert_eq!(
        crate::value::tjson::encode_to_string(&JsValue::object(failure.details.unwrap())),
        r#"{"pivot":2,"value":-15.200000000000005}"#
    );

    // studentTCdf(1, 5e-324): ν/2 rounds to 0 and the reference's own
    // logGamma refuses it, with its own path (DIVERGENCES.md).
    let tiny = error(student_t_cdf(1.0, 5e-324));
    assert_eq!(tiny.code, ErrorCode::InvalidStatisticInput);
    assert_eq!(
        crate::value::tjson::encode_to_string(&JsValue::object(tiny.details.unwrap())),
        r#"{"path":"z","value":0}"#
    );

    let probability = error(coverage_factor_for_probability(1.0, 10.0));
    assert_eq!(probability.code, ErrorCode::InvalidProbability);
    assert_eq!(
        crate::value::tjson::encode_to_string(&JsValue::object(probability.details.unwrap())),
        r#"{"path":"coverageProbability","value":"1"}"#
    );
    let dof = error(coverage_factor_for_probability(0.95, -0.0));
    assert_eq!(
        crate::value::tjson::encode_to_string(&JsValue::object(dof.details.unwrap())),
        r#"{"path":"effectiveDegreesOfFreedom","value":"0","allowInfinity":true}"#
    );
}

/// The wire entries and the typed ones are one implementation: same bits,
/// same errors.
#[test]
fn wire_and_typed_entries_agree() {
    let n = JsValue::Number;
    for &(p, nu) in &[
        (0.95, 10.0),
        (0.6827, 1.5),
        (0.9973, f64::INFINITY),
        (0.5, 3.0),
    ] {
        assert_eq!(
            coverage_factor_for_probability_js(&n(p), &n(nu))
                .map(f64::to_bits)
                .ok(),
            coverage_factor_for_probability(p, nu)
                .map(f64::to_bits)
                .ok()
        );
    }
    let kind = error(coverage_factor_for_probability_js(
        &JsValue::from("0.95"),
        &n(1.0),
    ));
    assert_eq!(
        crate::value::tjson::encode_to_string(&JsValue::object(kind.details.unwrap())),
        r#"{"path":"coverageProbability","value":"string"}"#
    );
    let accessor_row = generalized_welch_satterthwaite_degrees_of_freedom_js(
        &n(1.0),
        &JsValue::Array(vec![n(1.0)]),
        &JsValue::Array(vec![JsValue::Accessor]),
        &JsValue::Array(vec![n(1.0)]),
    );
    assert!(matches!(accessor_row, Err(Failure::Unmodelled(_))));
    let hole_row = generalized_welch_satterthwaite_degrees_of_freedom_js(
        &n(1.0),
        &JsValue::Array(vec![n(1.0)]),
        &JsValue::Array(vec![JsValue::Hole]),
        &JsValue::Array(vec![n(1.0)]),
    );
    let Err(Failure::Engine(hole)) = hole_row else {
        panic!("a hole row is an error");
    };
    assert_eq!(
        crate::value::tjson::encode_to_string(&JsValue::object(hole.details.unwrap())),
        r#"{"row":0,"columns":"undefined"}"#
    );
}

/// The loops end on any input: NaN and infinities inside the unchecked
/// helpers run to their bounds and return.
#[test]
fn helpers_terminate_on_non_finite_input() {
    assert!(erfc_unchecked(f64::NAN).is_nan());
    // Lentz at x = ∞ forms ∞·0 on its first step, as the reference does;
    // no public function passes it a non-finite argument.
    assert!(erfc_unchecked(f64::INFINITY).is_nan());
    assert!(erfc_unchecked(f64::NEG_INFINITY).is_nan());
    assert!(erf_series(f64::NAN).is_nan());
    assert!(beta_continued_fraction(f64::NAN, 1.0, 1.0).is_err());
    assert!(student_t_quantile(1e-300, 1e-300).is_err());
}
