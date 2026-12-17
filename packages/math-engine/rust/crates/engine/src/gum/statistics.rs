//! Port of `src/gum/statistics.ts`, line for line.
//!
//! Every function exists twice:
//!
//! - `name_js` takes the arguments as the reference receives them at run time
//!   (`unknown`, a [`JsValue`]) and reproduces its checks, their order and
//!   their errors. The wire calls these.
//! - `name` takes plain `f64` (and slices of them) and runs the same checks on
//!   numbers. The rest of the engine (the measurement model) calls these.
//!
//! Both share one implementation: the argument checks are written once over
//! [`StatArg`], which `f64` and [`JsValue`] implement, and everything after
//! them is plain `f64` code.
//!
//! These are iterative methods: every expression keeps the reference's
//! association and order, every constant its digits, every loop its bound and
//! its early exit (README rules 1–3). `exp`, `log` and `log1p` come from
//! [`crate::elementary`]; `sqrt` and `abs` are the IEEE operations.
//!
//! Every loop is bounded by a constant: `erfSeries` and
//! `erfcContinuedFraction` 200 terms, the Lanczos sum 8, the beta continued
//! fraction 10 000 (then an error), the bracket of `studentTQuantile` at most
//! 1 024 doublings before `high` overflows (then an error; the loop is
//! capped at 1 100), its bisection 2 200; the array loops run over their
//! input once (the shared-index sum of the generalized Welch–Satterthwaite
//! relation n³/2 times).

#![allow(
    clippy::neg_cmp_op_on_partial_ord,
    clippy::manual_range_contains,
    reason = "the reference's `!(x > 0)` and `!(x >= 0 && x <= 1)` are true for NaN; written as it writes them"
)]

use crate::details;
use crate::elementary::{exp, log, log1p};
use crate::errors::{Details, EngineError, ErrorCode, Failure, Unmodelled, make_error};
use crate::gum::psd::{CorrelationMatrixDefect, correlation_matrix_defect};
use crate::js;
use crate::numeric::number_text::number_to_string;
use crate::validation::shape::{assert_dense_array, value_kind};
use crate::value::JsValue;

/// `Math.PI`.
pub const PI: f64 = std::f64::consts::PI;
/// `Math.SQRT2`.
pub const SQRT_2: f64 = std::f64::consts::SQRT_2;
/// `Number.EPSILON`.
const EPSILON: f64 = js::EPSILON;

/// `CORRELATION_MATRIX_TOLERANCE`: slack for the correlation-matrix checks of
/// the generalized Welch–Satterthwaite helper.
pub const CORRELATION_MATRIX_TOLERANCE: f64 = 1e-12;

#[allow(
    clippy::excessive_precision,
    reason = "digit for digit as the reference writes them"
)]
const LANCZOS_COEFFICIENTS: [f64; 8] = [
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
];

/// `Math.sqrt(Math.PI)`, by its bits (the test computes it).
const SQRT_PI: f64 = f64::from_bits(0x3ffc_5bf8_91b4_ef6a);
/// `Math.sqrt(2 * Math.PI)`, by its bits (the test computes it).
const SQRT_TWO_PI: f64 = f64::from_bits(0x4004_0d93_1ff6_2705);

/// `ERFC_CONTINUED_FRACTION_FROM`.
const ERFC_CONTINUED_FRACTION_FROM: f64 = 2.0;
/// `NORMAL_QUANTILE_REFINEMENT_FROM`.
const NORMAL_QUANTILE_REFINEMENT_FROM: f64 = 1e-300;
/// `BETA_CONTINUED_FRACTION_MAX_ITERATIONS`.
const BETA_CONTINUED_FRACTION_MAX_ITERATIONS: u32 = 10000;
/// `STIRLING_SERIES_FROM`.
const STIRLING_SERIES_FROM: f64 = 10.0;
/// `STUDENT_T_SERIES_FROM`.
const STUDENT_T_SERIES_FROM: f64 = 1e5;
/// `STUDENT_T_SERIES_TAIL_END`.
const STUDENT_T_SERIES_TAIL_END: f64 = 40.0;

const REMEDIATION_RANGE: &str = "Use inputs within a smaller operational numeric range or validate this calculation with a domain-specific numerical method.";

// --- Argument checks ---------------------------------------------------------

/// What a check sees of an argument: a number, or the `valueKind` of
/// anything else.
#[derive(Clone, Copy, Debug)]
pub enum Seen {
    Number(f64),
    Other(&'static str),
}

impl Seen {
    /// `typeof value === "number" ? String(value) : valueKind(value)`.
    fn described(self) -> JsValue {
        match self {
            Seen::Number(n) => JsValue::from(number_to_string(n)),
            Seen::Other(kind) => JsValue::from(kind),
        }
    }
}

/// An argument of a statistics function: an `f64` from the engine, or a
/// [`JsValue`] from the wire.
pub trait StatArg {
    fn seen(&self) -> Seen;
}

impl StatArg for f64 {
    fn seen(&self) -> Seen {
        Seen::Number(*self)
    }
}

impl StatArg for JsValue {
    fn seen(&self) -> Seen {
        match self {
            JsValue::Number(n) => Seen::Number(*n),
            other => Seen::Other(value_kind(other)),
        }
    }
}

fn statistic_error(message: &str, details: Details) -> EngineError {
    make_error(ErrorCode::InvalidStatisticInput, message, Some(details))
}

/// `assertFiniteStatisticNumber(value, path)`.
fn assert_finite_statistic_number<T: StatArg + ?Sized>(
    value: &T,
    path: &str,
) -> Result<f64, EngineError> {
    let seen = value.seen();
    match seen {
        Seen::Number(n) if n.is_finite() => Ok(if js::is_negative_zero(n) { 0.0 } else { n }),
        _ => Err(statistic_error(
            "Statistic helper input must be a finite number.",
            details! { "path" => path, "value" => seen.described() },
        )),
    }
}

/// `assertFiniteStatisticResult(value, path)`.
fn assert_finite_statistic_result(value: f64, path: &str) -> Result<f64, EngineError> {
    if !value.is_finite() {
        return Err(statistic_error(
            "Statistic helper result is outside the finite numeric range supported by this API.",
            details! {
                "path" => path,
                "value" => number_to_string(value),
                "suggestedRemediation" => REMEDIATION_RANGE,
            },
        ));
    }
    Ok(if js::is_negative_zero(value) {
        0.0
    } else {
        value
    })
}

/// `assertProbability(value, path)`.
fn assert_probability<T: StatArg + ?Sized>(value: &T, path: &str) -> Result<f64, EngineError> {
    let seen = value.seen();
    match seen {
        Seen::Number(n) if n.is_finite() && n > 0.0 && n < 1.0 => Ok(n),
        _ => Err(make_error(
            ErrorCode::InvalidProbability,
            "Probability must be finite, greater than 0, and less than 1.",
            Some(details! { "path" => path, "value" => seen.described() }),
        )),
    }
}

/// `assertDegreesOfFreedom(value, path, allowInfinity)`.
fn assert_degrees_of_freedom<T: StatArg + ?Sized>(
    value: &T,
    path: &str,
    allow_infinity: bool,
) -> Result<f64, EngineError> {
    let seen = value.seen();
    match seen {
        Seen::Number(n) if n == f64::INFINITY && allow_infinity => Ok(f64::INFINITY),
        Seen::Number(n) if n.is_finite() && n > 0.0 => Ok(n),
        _ => Err(make_error(
            ErrorCode::InvalidDegreesOfFreedom,
            "Degrees of freedom must be positive and finite unless positive Infinity is explicitly supported by this API.",
            Some(details! {
                "path" => path,
                "value" => seen.described(),
                "allowInfinity" => allow_infinity,
            }),
        )),
    }
}

/// `Array.isArray(values)` and `assertDenseArray`, the first half of
/// `assertFiniteNumberArray`.
fn js_number_array<'a>(values: &'a JsValue, path: &str) -> Result<&'a [JsValue], EngineError> {
    let JsValue::Array(elements) = values else {
        return Err(statistic_error(
            "Statistic helper input must be an array of finite numbers.",
            details! { "path" => path, "valueType" => value_kind(values) },
        ));
    };
    assert_dense_array(elements, path, ErrorCode::InvalidStatisticInput)
}

/// The second half of `assertFiniteNumberArray`: the length, then each
/// element in order.
fn finite_number_array<T: StatArg>(
    values: &[T],
    path: &str,
    min_length: usize,
) -> Result<Vec<f64>, EngineError> {
    if values.len() < min_length {
        return Err(statistic_error(
            &format!("At least {min_length} finite number(s) are required."),
            details! {
                "path" => path,
                "count" => JsValue::from_usize(values.len()),
                "minLength" => JsValue::from_usize(min_length),
            },
        ));
    }
    values
        .iter()
        .enumerate()
        .map(|(index, value)| assert_finite_statistic_number(value, &format!("{path}[{index}]")))
        .collect()
}

// --- mean, sampleStandardDeviation, standardUncertaintyOfMean ---------------

/// `mean` after `assertFiniteNumberArray`: the sum from 0, in order, each
/// partial sum checked.
fn mean_of_checked(checked: &[f64]) -> Result<f64, EngineError> {
    let mut sum = 0.0;
    for &value in checked {
        sum = assert_finite_statistic_result(sum + value, "mean.sum")?;
    }
    assert_finite_statistic_result(sum / js::usize_to_f64(checked.len()), "mean")
}

fn sample_standard_deviation_of_checked(checked: &[f64]) -> Result<f64, EngineError> {
    // `mean(checked)` re-runs the array checks on numbers already checked:
    // they cannot fail and change nothing.
    let avg = mean_of_checked(checked)?;
    let mut sum_of_squares = 0.0;
    for (index, &value) in checked.iter().enumerate() {
        let difference =
            assert_finite_statistic_result(value - avg, &format!("values[{index}]-mean"))?;
        let square = assert_finite_statistic_result(
            difference * difference,
            &format!("values[{index}].squaredDifference"),
        )?;
        sum_of_squares = assert_finite_statistic_result(
            sum_of_squares + square,
            "sampleStandardDeviation.sumOfSquares",
        )?;
    }
    let variance = assert_finite_statistic_result(
        sum_of_squares / (js::usize_to_f64(checked.len()) - 1.0),
        "sampleStandardDeviation.variance",
    )?;
    assert_finite_statistic_result(variance.sqrt(), "sampleStandardDeviation")
}

fn standard_uncertainty_of_mean_of_checked(checked: &[f64]) -> Result<f64, EngineError> {
    assert_finite_statistic_result(
        sample_standard_deviation_of_checked(checked)? / js::usize_to_f64(checked.len()).sqrt(),
        "standardUncertaintyOfMean",
    )
}

/// `mean(values)` on numbers.
pub fn mean(values: &[f64]) -> Result<f64, EngineError> {
    mean_of_checked(&finite_number_array(values, "values", 1)?)
}

/// `mean(values)` on a value from the wire.
pub fn mean_js(values: &JsValue) -> Result<f64, EngineError> {
    mean_of_checked(&finite_number_array(
        js_number_array(values, "values")?,
        "values",
        1,
    )?)
}

/// `sampleStandardDeviation(values)` on numbers.
pub fn sample_standard_deviation(values: &[f64]) -> Result<f64, EngineError> {
    sample_standard_deviation_of_checked(&finite_number_array(values, "values", 2)?)
}

/// `sampleStandardDeviation(values)` on a value from the wire.
pub fn sample_standard_deviation_js(values: &JsValue) -> Result<f64, EngineError> {
    sample_standard_deviation_of_checked(&finite_number_array(
        js_number_array(values, "values")?,
        "values",
        2,
    )?)
}

/// `standardUncertaintyOfMean(values)` on numbers.
pub fn standard_uncertainty_of_mean(values: &[f64]) -> Result<f64, EngineError> {
    standard_uncertainty_of_mean_of_checked(&finite_number_array(values, "values", 2)?)
}

/// `standardUncertaintyOfMean(values)` on a value from the wire.
pub fn standard_uncertainty_of_mean_js(values: &JsValue) -> Result<f64, EngineError> {
    standard_uncertainty_of_mean_of_checked(&finite_number_array(
        js_number_array(values, "values")?,
        "values",
        2,
    )?)
}

// --- erf, erfc, the normal distribution --------------------------------------

/// `erfSeries(x)`: erf(x) for 0 <= x < 2 by the series with positive terms
/// (Abramowitz and Stegun 7.1.6).
fn erf_series(x: f64) -> f64 {
    let two_x_squared = 2.0 * x * x;
    let mut term = x;
    let mut sum = x;
    for n in 1..=200u32 {
        term *= two_x_squared / (2.0 * f64::from(n) + 1.0);
        let next = sum + term;
        if next == sum {
            break;
        }
        sum = next;
    }
    (2.0 / SQRT_PI) * exp(-x * x) * sum
}

/// `erfcContinuedFraction(x)`: erfc(x) for x >= 2 by the continued fraction
/// (Abramowitz and Stegun 7.1.14), modified Lentz.
fn erfc_continued_fraction(x: f64) -> f64 {
    let mut fraction = x;
    let mut c = x;
    let mut d = 0.0;
    for n in 1..=200u32 {
        let numerator = f64::from(n) / 2.0;
        d = 1.0 / (x + numerator * d);
        c = x + numerator / c;
        let delta = c * d;
        fraction *= delta;
        if (delta - 1.0).abs() <= EPSILON {
            break;
        }
    }
    exp(-x * x) / (SQRT_PI * fraction)
}

/// `erfcUnchecked(x)`. It recurses once at most: for x < 0, -x is positive.
fn erfc_unchecked(x: f64) -> f64 {
    if x < 0.0 {
        return 2.0 - erfc_unchecked(-x);
    }
    if x < ERFC_CONTINUED_FRACTION_FROM {
        return 1.0 - erf_series(x);
    }
    erfc_continued_fraction(x)
}

/// `standardNormalCdf(t)`: Φ(t).
fn standard_normal_cdf(t: f64) -> f64 {
    0.5 * erfc_unchecked(-t / SQRT_2)
}

/// `acklamLowerQuantile(probability)`: Acklam's rational approximation of
/// the normal quantile for 0 < p <= 0.5.
#[allow(
    clippy::excessive_precision,
    reason = "digit for digit as the reference writes them"
)]
fn acklam_lower_quantile(probability: f64) -> f64 {
    const A: [f64; 6] = [
        -3.969683028665376e+1,
        2.209460984245205e+2,
        -2.759285104469687e+2,
        1.383577518672690e+2,
        -3.066479806614716e+1,
        2.506628277459239,
    ];
    const B: [f64; 5] = [
        -5.447609879822406e+1,
        1.615858368580409e+2,
        -1.556989798598866e+2,
        6.680131188771972e+1,
        -1.328068155288572e+1,
    ];
    const C: [f64; 6] = [
        -7.784894002430293e-3,
        -3.223964580411365e-1,
        -2.400758277161838,
        -2.549732539343734,
        4.374664141464968,
        2.938163982698783,
    ];
    const D: [f64; 4] = [
        7.784695709041462e-3,
        3.224671290700398e-1,
        2.445134137142996,
        3.754408661907416,
    ];
    let [a0, a1, a2, a3, a4, a5] = A;
    let [b0, b1, b2, b3, b4] = B;
    let [c0, c1, c2, c3, c4, c5] = C;
    let [d0, d1, d2, d3] = D;

    if probability < 0.02425 {
        let q = (-2.0 * log(probability)).sqrt();
        return (((((c0 * q + c1) * q + c2) * q + c3) * q + c4) * q + c5)
            / ((((d0 * q + d1) * q + d2) * q + d3) * q + 1.0);
    }
    let q = probability - 0.5;
    let r = q * q;
    (((((a0 * r + a1) * r + a2) * r + a3) * r + a4) * r + a5) * q
        / (((((b0 * r + b1) * r + b2) * r + b3) * r + b4) * r + 1.0)
}

/// `normalLowerQuantile(probability)`: Acklam and one Halley step.
fn normal_lower_quantile(probability: f64) -> f64 {
    let x = acklam_lower_quantile(probability);
    if probability < NORMAL_QUANTILE_REFINEMENT_FROM {
        return x;
    }
    let error = standard_normal_cdf(x) - probability;
    let step = error * SQRT_TWO_PI * exp((x * x) / 2.0);
    x - step / (1.0 + (x * step) / 2.0)
}

fn normal_quantile_of_checked(probability: f64) -> Result<f64, EngineError> {
    let quantile = if probability > 0.5 {
        -normal_lower_quantile(1.0 - probability)
    } else {
        normal_lower_quantile(probability)
    };
    assert_finite_statistic_result(quantile, "normalQuantile")
}

fn normal_quantile_arg<T: StatArg + ?Sized>(p: &T) -> Result<f64, EngineError> {
    normal_quantile_of_checked(assert_probability(p, "p")?)
}

/// `normalQuantile(p)` on a number.
pub fn normal_quantile(p: f64) -> Result<f64, EngineError> {
    normal_quantile_arg(&p)
}

/// `normalQuantile(p)` on a value from the wire.
pub fn normal_quantile_js(p: &JsValue) -> Result<f64, EngineError> {
    normal_quantile_arg(p)
}

fn erf_arg<T: StatArg + ?Sized>(x: &T) -> Result<f64, EngineError> {
    let checked_x = assert_finite_statistic_number(x, "x")?;
    let abs_x = checked_x.abs();
    let value = if abs_x < ERFC_CONTINUED_FRACTION_FROM {
        erf_series(abs_x)
    } else {
        1.0 - erfc_continued_fraction(abs_x)
    };
    assert_finite_statistic_result(if checked_x < 0.0 { -value } else { value }, "erf")
}

/// `erf(x)` on a number.
pub fn erf(x: f64) -> Result<f64, EngineError> {
    erf_arg(&x)
}

/// `erf(x)` on a value from the wire.
pub fn erf_js(x: &JsValue) -> Result<f64, EngineError> {
    erf_arg(x)
}

// --- ln Γ and the incomplete beta function -----------------------------------

/// `logGamma(z)` after `assertFiniteStatisticNumber`.
fn log_gamma_of_checked(value: f64) -> Result<f64, EngineError> {
    if !(value > 0.0) {
        return Err(statistic_error(
            "logGamma currently supports positive finite arguments only.",
            details! { "path" => "z", "value" => value },
        ));
    }
    if value < 0.5 {
        // Γ(z) = Γ(z + 1)/z. value + 1 is in (1, 1.5): the call recurses no
        // further.
        return assert_finite_statistic_result(
            log_gamma_internal(value + 1.0)? - log(value),
            "logGamma",
        );
    }
    #[allow(
        clippy::excessive_precision,
        reason = "digit for digit as the reference writes it"
    )]
    let mut x = 0.99999999999980993;
    let adjusted = value - 1.0;
    for (i, &coefficient) in (0u32..).zip(LANCZOS_COEFFICIENTS.iter()) {
        x += coefficient / (adjusted + f64::from(i) + 1.0);
    }
    let t = adjusted + 8.0 - 0.5;
    assert_finite_statistic_result(
        0.5 * log(2.0 * PI) + (adjusted + 0.5) * log(t) - t + log(x),
        "logGamma",
    )
}

/// `logGamma(z)` as the reference calls itself internally (from `logBeta`),
/// with its checks.
fn log_gamma_internal(z: f64) -> Result<f64, EngineError> {
    log_gamma_of_checked(assert_finite_statistic_number(&z, "z")?)
}

fn log_gamma_arg<T: StatArg + ?Sized>(z: &T) -> Result<f64, EngineError> {
    log_gamma_of_checked(assert_finite_statistic_number(z, "z")?)
}

/// `logGamma(z)` on a number.
pub fn log_gamma(z: f64) -> Result<f64, EngineError> {
    log_gamma_arg(&z)
}

/// `logGamma(z)` on a value from the wire.
pub fn log_gamma_js(z: &JsValue) -> Result<f64, EngineError> {
    log_gamma_arg(z)
}

/// `betaContinuedFraction(x, a, b)`.
fn beta_continued_fraction(x: f64, a: f64, b: f64) -> Result<f64, EngineError> {
    let epsilon = 3e-14;
    let fp_min = 1e-300;
    let qab = a + b;
    let qap = a + 1.0;
    let qam = a - 1.0;
    let mut c = 1.0;
    let mut d = 1.0 - qab * x / qap;
    if d.abs() < fp_min {
        d = fp_min;
    }
    d = 1.0 / d;
    let mut h = d;

    for m in 1..=BETA_CONTINUED_FRACTION_MAX_ITERATIONS {
        let m = f64::from(m);
        let m2 = 2.0 * m;
        let mut aa = m * (b - m) * x / ((qam + m2) * (a + m2));
        d = 1.0 + aa * d;
        if d.abs() < fp_min {
            d = fp_min;
        }
        c = 1.0 + aa / c;
        if c.abs() < fp_min {
            c = fp_min;
        }
        d = 1.0 / d;
        h *= d * c;

        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
        d = 1.0 + aa * d;
        if d.abs() < fp_min {
            d = fp_min;
        }
        c = 1.0 + aa / c;
        if c.abs() < fp_min {
            c = fp_min;
        }
        d = 1.0 / d;
        let del = d * c;
        h *= del;
        if (del - 1.0).abs() <= epsilon {
            return Ok(h);
        }
    }

    Err(statistic_error(
        "Incomplete beta continued fraction did not converge for these parameters.",
        details! {
            "x" => x,
            "a" => a,
            "b" => b,
            "maxIterations" => f64::from(BETA_CONTINUED_FRACTION_MAX_ITERATIONS),
            "suggestedRemediation" => "Use parameters within a smaller operational range or validate this calculation with a domain-specific numerical method.",
        },
    ))
}

/// `stirlingCorrection(z)`: Stirling's series (Abramowitz and Stegun 6.1.40).
fn stirling_correction(z: f64) -> f64 {
    let w = 1.0 / (z * z);
    (1.0 / 12.0
        - (1.0 / 360.0
            - (1.0 / 1260.0
                - (1.0 / 1680.0 - (1.0 / 1188.0 - (691.0 / 360360.0 - w / 156.0) * w) * w) * w)
                * w)
            * w)
        / z
}

/// `logBeta(a, b)`.
fn log_beta(a: f64, b: f64) -> Result<f64, EngineError> {
    let small = js::math_min(a, b);
    let large = js::math_max(a, b);
    if large < STIRLING_SERIES_FROM {
        return Ok(log_gamma_internal(a)? + log_gamma_internal(b)? - log_gamma_internal(a + b)?);
    }
    let sum = large + small;
    Ok(
        log_gamma_internal(small)? - (large - 0.5) * log1p(small / large) - small * log(sum)
            + small
            + stirling_correction(large)
            - stirling_correction(sum),
    )
}

/// `regularizedIncompleteBetaCore(x, y, logX, logY, a, b)`.
fn regularized_incomplete_beta_core(
    x: f64,
    y: f64,
    log_x: f64,
    log_y: f64,
    a: f64,
    b: f64,
) -> Result<f64, EngineError> {
    let bt = exp(a * log_x + b * log_y - log_beta(a, b)?);
    let value = if x < (a + 1.0) / (a + b + 2.0) {
        bt * beta_continued_fraction(x, a, b)? / a
    } else {
        1.0 - bt * beta_continued_fraction(y, b, a)? / b
    };
    Ok(js::math_min(1.0, js::math_max(0.0, value)))
}

/// `regularizedIncompleteBetaWithComplement(x, y, a, b)`.
fn regularized_incomplete_beta_with_complement(
    x: f64,
    y: f64,
    a: f64,
    b: f64,
) -> Result<f64, EngineError> {
    if x == 0.0 {
        return Ok(0.0);
    }
    if y == 0.0 {
        return Ok(1.0);
    }
    let log_x = if x > 0.5 { log1p(-y) } else { log(x) };
    let log_y = if y > 0.5 { log1p(-x) } else { log(y) };
    regularized_incomplete_beta_core(x, y, log_x, log_y, a, b)
}

fn regularized_incomplete_beta_args<T: StatArg + ?Sized>(
    x: &T,
    a: &T,
    b: &T,
) -> Result<f64, EngineError> {
    let checked_x = assert_finite_statistic_number(x, "x")?;
    let checked_a = assert_finite_statistic_number(a, "a")?;
    let checked_b = assert_finite_statistic_number(b, "b")?;
    if !(checked_x >= 0.0 && checked_x <= 1.0) || !(checked_a > 0.0) || !(checked_b > 0.0) {
        return Err(statistic_error(
            "Invalid parameters for regularized incomplete beta.",
            details! { "x" => checked_x, "a" => checked_a, "b" => checked_b },
        ));
    }
    assert_finite_statistic_result(
        regularized_incomplete_beta_with_complement(
            checked_x,
            1.0 - checked_x,
            checked_a,
            checked_b,
        )?,
        "regularizedIncompleteBeta",
    )
}

/// `regularizedIncompleteBeta(x, a, b)` on numbers.
pub fn regularized_incomplete_beta(x: f64, a: f64, b: f64) -> Result<f64, EngineError> {
    regularized_incomplete_beta_args(&x, &a, &b)
}

/// `regularizedIncompleteBeta(x, a, b)` on values from the wire.
pub fn regularized_incomplete_beta_js(
    x: &JsValue,
    a: &JsValue,
    b: &JsValue,
) -> Result<f64, EngineError> {
    regularized_incomplete_beta_args(x, a, b)
}

// --- Student's t -------------------------------------------------------------

/// `studentTNormalDeviate(absT, degreesOfFreedom)`: the reverted
/// Cornish–Fisher expansion (Abramowitz and Stegun 26.7.5).
fn student_t_normal_deviate(abs_t: f64, degrees_of_freedom: f64) -> f64 {
    let t2 = abs_t * abs_t;
    let e = 1.0 / degrees_of_freedom;
    let h1 = -(t2 + 1.0) / 4.0;
    let h2 = ((13.0 * t2 + 8.0) * t2 + 3.0) / 96.0;
    let h3 = -(((35.0 * t2 + 19.0) * t2 + 1.0) * t2 - 15.0) / 384.0;
    let h4 = ((((6271.0 * t2 + 3224.0) * t2 - 102.0) * t2 - 1680.0) * t2 - 945.0) / 92160.0;
    abs_t * (1.0 + e * (h1 + e * (h2 + e * (h3 + e * h4))))
}

/// `studentTUpperTail(absT, degreesOfFreedom)`: P(T > |t|).
fn student_t_upper_tail(abs_t: f64, degrees_of_freedom: f64) -> Result<f64, EngineError> {
    if degrees_of_freedom > STUDENT_T_SERIES_FROM {
        if abs_t > STUDENT_T_SERIES_TAIL_END {
            return Ok(0.0);
        }
        return Ok(
            0.5 * erfc_unchecked(student_t_normal_deviate(abs_t, degrees_of_freedom) / SQRT_2)
        );
    }
    let a = degrees_of_freedom / 2.0;
    let t_squared = abs_t * abs_t;
    if t_squared.is_finite() {
        let denominator = degrees_of_freedom + t_squared;
        let x = degrees_of_freedom / denominator;
        if x > 0.0 {
            return Ok(0.5
                * regularized_incomplete_beta_with_complement(
                    x,
                    t_squared / denominator,
                    a,
                    0.5,
                )?);
        }
    }
    let log_x = log(degrees_of_freedom) - 2.0 * log(abs_t);
    Ok(0.5 * regularized_incomplete_beta_core(exp(log_x), 1.0, log_x, 0.0, a, 0.5)?)
}

fn student_t_cdf_args<T: StatArg + ?Sized>(
    t: &T,
    degrees_of_freedom: &T,
) -> Result<f64, EngineError> {
    let checked_t = assert_finite_statistic_number(t, "t")?;
    let checked_dof = assert_degrees_of_freedom(degrees_of_freedom, "degreesOfFreedom", true)?;
    let tail = student_t_upper_tail(checked_t.abs(), checked_dof)?;
    assert_finite_statistic_result(
        if checked_t >= 0.0 { 1.0 - tail } else { tail },
        "studentTCdf",
    )
}

/// `studentTCdf(t, degreesOfFreedom)` on numbers.
pub fn student_t_cdf(t: f64, degrees_of_freedom: f64) -> Result<f64, EngineError> {
    student_t_cdf_args(&t, &degrees_of_freedom)
}

/// `studentTCdf(t, degreesOfFreedom)` on values from the wire.
pub fn student_t_cdf_js(t: &JsValue, degrees_of_freedom: &JsValue) -> Result<f64, EngineError> {
    student_t_cdf_args(t, degrees_of_freedom)
}

/// The bracket of `studentTQuantile` doubles `high` from 1; 2^1024 overflows,
/// so the loop ends (in the reference too) by the 1 024th doubling. This cap is
/// never reached; it only makes the bound visible.
const QUANTILE_BRACKET_CAP: u32 = 1100;

fn student_t_quantile_args<T: StatArg + ?Sized>(
    p: &T,
    degrees_of_freedom: &T,
) -> Result<f64, EngineError> {
    let probability = assert_probability(p, "p")?;
    let checked_dof = assert_degrees_of_freedom(degrees_of_freedom, "degreesOfFreedom", true)?;
    if !checked_dof.is_finite() {
        return normal_quantile_arg(&probability);
    }
    if probability == 0.5 {
        return Ok(0.0);
    }

    let tail_probability = if probability < 0.5 {
        probability
    } else {
        1.0 - probability
    };
    let out_of_range = || {
        statistic_error(
            "Student t quantile is outside the finite numeric range supported by this API.",
            details! {
                "path" => "studentTQuantile",
                "p" => number_to_string(probability),
                "degreesOfFreedom" => number_to_string(checked_dof),
            },
        )
    };
    let mut low = 0.0;
    let mut high = 1.0;
    let mut bracketed = false;
    for _ in 0..QUANTILE_BRACKET_CAP {
        if !(student_t_upper_tail(high, checked_dof)? > tail_probability) {
            bracketed = true;
            break;
        }
        low = high;
        high *= 2.0;
        if !high.is_finite() {
            return Err(out_of_range());
        }
    }
    if !bracketed {
        return Err(out_of_range());
    }
    for _ in 0..2200 {
        let mid = low + (high - low) / 2.0;
        if !(mid > low && mid < high) {
            break;
        }
        if student_t_upper_tail(mid, checked_dof)? > tail_probability {
            low = mid;
        } else {
            high = mid;
        }
    }
    assert_finite_statistic_result(
        if probability < 0.5 { -high } else { high },
        "studentTQuantile",
    )
}

/// `studentTQuantile(p, degreesOfFreedom)` on numbers.
pub fn student_t_quantile(p: f64, degrees_of_freedom: f64) -> Result<f64, EngineError> {
    student_t_quantile_args(&p, &degrees_of_freedom)
}

/// `studentTQuantile(p, degreesOfFreedom)` on values from the wire.
pub fn student_t_quantile_js(
    p: &JsValue,
    degrees_of_freedom: &JsValue,
) -> Result<f64, EngineError> {
    student_t_quantile_args(p, degrees_of_freedom)
}

fn coverage_factor_args<T: StatArg + ?Sized>(
    coverage_probability: &T,
    effective_degrees_of_freedom: &T,
) -> Result<f64, EngineError> {
    let probability = assert_probability(coverage_probability, "coverageProbability")?;
    let dof = assert_degrees_of_freedom(
        effective_degrees_of_freedom,
        "effectiveDegreesOfFreedom",
        true,
    )?;
    let cumulative_probability = 0.5 + probability / 2.0;
    // `String(coverageProbability)`: the argument is a number by now.
    let too_small = |message: &str| {
        make_error(
            ErrorCode::InvalidProbability,
            message,
            Some(details! {
                "path" => "coverageProbability",
                "coverageProbability" => number_to_string(probability),
            }),
        )
    };
    if !(cumulative_probability > 0.5 && cumulative_probability < 1.0) {
        return Err(too_small(
            "Coverage probability is outside the numerically supported open interval for this helper.",
        ));
    }
    let coverage_factor = student_t_quantile_args(&cumulative_probability, &dof)?;
    if !(coverage_factor > 0.0) {
        return Err(too_small(
            "Coverage probability is too small to produce a positive coverage factor with this numeric backend.",
        ));
    }
    Ok(coverage_factor)
}

/// `coverageFactorForProbability(coverageProbability, effectiveDegreesOfFreedom)`
/// on numbers: the coverage factor k of a certificate.
pub fn coverage_factor_for_probability(
    coverage_probability: f64,
    effective_degrees_of_freedom: f64,
) -> Result<f64, EngineError> {
    coverage_factor_args(&coverage_probability, &effective_degrees_of_freedom)
}

/// `coverageFactorForProbability(…)` on values from the wire.
pub fn coverage_factor_for_probability_js(
    coverage_probability: &JsValue,
    effective_degrees_of_freedom: &JsValue,
) -> Result<f64, EngineError> {
    coverage_factor_args(coverage_probability, effective_degrees_of_freedom)
}

// --- Welch–Satterthwaite -------------------------------------------------------

/// The two checks on `combinedVariance` both relations start with.
fn checked_combined_variance<T: StatArg + ?Sized>(
    combined_variance: &T,
) -> Result<f64, EngineError> {
    let variance = assert_finite_statistic_number(combined_variance, "combinedVariance")?;
    if variance < 0.0 {
        return Err(statistic_error(
            "Combined variance must be non-negative.",
            details! { "path" => "combinedVariance", "combinedVariance" => variance },
        ));
    }
    Ok(variance)
}

fn too_small_variance(variance: f64, scale: f64) -> EngineError {
    statistic_error(
        "Combined variance is too small relative to its contributions for a finite Welch-Satterthwaite evaluation.",
        details! { "combinedVariance" => variance, "scale" => scale },
    )
}

/// `welchSatterthwaiteDegreesOfFreedom` from the length check on.
fn welch_after_shape<T: StatArg>(
    variance: f64,
    contributions: &[T],
    degrees_of_freedom: &[T],
) -> Result<f64, EngineError> {
    if contributions.len() != degrees_of_freedom.len() {
        return Err(statistic_error(
            "Welch-Satterthwaite input arrays must have matching lengths.",
            details! {
                "contributions" => JsValue::from_usize(contributions.len()),
                "degreesOfFreedom" => JsValue::from_usize(degrees_of_freedom.len()),
            },
        ));
    }
    if variance == 0.0 {
        return Ok(f64::INFINITY);
    }
    let mut checked: Vec<(f64, f64)> = Vec::with_capacity(contributions.len());
    for (index, (contribution, dof)) in contributions.iter().zip(degrees_of_freedom).enumerate() {
        let contribution = assert_finite_statistic_number(
            contribution,
            &format!("diagonalVarianceContributions[{index}]"),
        )?;
        if contribution < 0.0 {
            return Err(statistic_error(
                "Diagonal variance contributions must be non-negative.",
                details! { "index" => JsValue::from_usize(index), "contribution" => contribution },
            ));
        }
        let dof = assert_degrees_of_freedom(dof, &format!("degreesOfFreedom[{index}]"), true)?;
        checked.push((contribution, dof));
    }
    let mut scale = variance;
    for &(contribution, _) in &checked {
        if contribution > scale {
            scale = contribution;
        }
    }
    let mut denominator = 0.0;
    for (index, &(contribution, dof)) in checked.iter().enumerate() {
        if contribution == 0.0 || !dof.is_finite() {
            continue;
        }
        let scaled_contribution = contribution / scale;
        let contribution_term = assert_finite_statistic_result(
            (scaled_contribution * scaled_contribution) / dof,
            &format!("diagonalVarianceContributions[{index}].term"),
        )?;
        denominator = assert_finite_statistic_result(
            denominator + contribution_term,
            "welchSatterthwaite.denominator",
        )?;
    }
    if denominator == 0.0 {
        return Ok(f64::INFINITY);
    }
    let scaled_variance = variance / scale;
    let numerator = scaled_variance * scaled_variance;
    if numerator == 0.0 {
        return Err(too_small_variance(variance, scale));
    }
    assert_finite_statistic_result(
        numerator / denominator,
        "welchSatterthwaiteDegreesOfFreedom",
    )
}

/// `welchSatterthwaiteDegreesOfFreedom(combinedVariance,
/// diagonalVarianceContributions, degreesOfFreedom)` on numbers (GUM G.2b).
/// Infinity when the variance is 0 or every contribution has infinite degrees
/// of freedom.
pub fn welch_satterthwaite_degrees_of_freedom(
    combined_variance: f64,
    diagonal_variance_contributions: &[f64],
    degrees_of_freedom: &[f64],
) -> Result<f64, EngineError> {
    let variance = checked_combined_variance(&combined_variance)?;
    welch_after_shape(
        variance,
        diagonal_variance_contributions,
        degrees_of_freedom,
    )
}

/// `welchSatterthwaiteDegreesOfFreedom(…)` on values from the wire.
pub fn welch_satterthwaite_degrees_of_freedom_js(
    combined_variance: &JsValue,
    diagonal_variance_contributions: &JsValue,
    degrees_of_freedom: &JsValue,
) -> Result<f64, EngineError> {
    let variance = checked_combined_variance(combined_variance)?;
    let (JsValue::Array(contributions), JsValue::Array(dofs)) =
        (diagonal_variance_contributions, degrees_of_freedom)
    else {
        return Err(statistic_error(
            "Welch-Satterthwaite inputs must be arrays.",
            details! {
                "diagonalVarianceContributionsType" => value_kind(diagonal_variance_contributions),
                "degreesOfFreedomType" => value_kind(degrees_of_freedom),
            },
        ));
    };
    assert_dense_array(
        contributions,
        "diagonalVarianceContributions",
        ErrorCode::InvalidStatisticInput,
    )?;
    assert_dense_array(dofs, "degreesOfFreedom", ErrorCode::InvalidStatisticInput)?;
    welch_after_shape(variance, contributions, dofs)
}

/// A row of the correlation matrix of the generalized relation, as the
/// reference checks it: an array of `size` entries, dense.
pub trait CorrelationRow {
    type Entry: StatArg;
    fn checked_row(&self, row: usize, size: usize) -> Result<&[Self::Entry], Failure>;
}

fn not_square(row: usize, columns: JsValue) -> Failure {
    Failure::Engine(statistic_error(
        "Correlation matrix must be square.",
        details! { "row" => JsValue::from_usize(row), "columns" => columns },
    ))
}

impl CorrelationRow for Vec<f64> {
    type Entry = f64;
    fn checked_row(&self, row: usize, size: usize) -> Result<&[f64], Failure> {
        if self.len() != size {
            return Err(not_square(row, JsValue::from_usize(self.len())));
        }
        Ok(self)
    }
}

impl CorrelationRow for JsValue {
    type Entry = JsValue;
    fn checked_row(&self, row: usize, size: usize) -> Result<&[JsValue], Failure> {
        match self {
            JsValue::Array(entries) => {
                if entries.len() != size {
                    return Err(not_square(row, JsValue::from_usize(entries.len())));
                }
                Ok(assert_dense_array(
                    entries,
                    &format!("correlationMatrix[{row}]"),
                    ErrorCode::InvalidStatisticInput,
                )?)
            }
            // `correlationMatrix[i]` is not checked for accessors: the read
            // runs the caller's getter.
            JsValue::Accessor => Err(Failure::Unmodelled(Unmodelled::new(
                "an accessor row of the correlation matrix runs its getter",
            ))),
            other => Err(not_square(row, JsValue::from(value_kind(other)))),
        }
    }
}

/// `rho[i][j]` of a validated square matrix (never out of range).
fn entry(matrix: &[Vec<f64>], i: usize, j: usize) -> f64 {
    matrix
        .get(i)
        .and_then(|row| row.get(j))
        .copied()
        .unwrap_or(f64::NAN)
}

/// `list[i]` of a validated list (never out of range).
fn item(list: &[f64], i: usize) -> f64 {
    list.get(i).copied().unwrap_or(f64::NAN)
}

/// `generalizedWelchSatterthwaiteDegreesOfFreedom` from the dimension check on.
fn generalized_after_shape<T: StatArg, R: CorrelationRow>(
    variance: f64,
    scaled_uncertainties: &[T],
    correlation_matrix: &[R],
    degrees_of_freedom: &[T],
) -> Result<f64, Failure> {
    let size = scaled_uncertainties.len();
    if degrees_of_freedom.len() != size || correlation_matrix.len() != size {
        return Err(statistic_error(
            "Generalized Welch-Satterthwaite input dimensions must agree.",
            details! {
                "scaledUncertainties" => JsValue::from_usize(size),
                "degreesOfFreedom" => JsValue::from_usize(degrees_of_freedom.len()),
                "correlationMatrixRows" => JsValue::from_usize(correlation_matrix.len()),
            },
        )
        .into());
    }
    if variance == 0.0 {
        return Ok(f64::INFINITY);
    }
    let mut b: Vec<f64> = Vec::with_capacity(size);
    let mut inverse_dof: Vec<f64> = Vec::with_capacity(size);
    for (index, (value, dof)) in scaled_uncertainties
        .iter()
        .zip(degrees_of_freedom)
        .enumerate()
    {
        b.push(assert_finite_statistic_number(
            value,
            &format!("scaledUncertainties[{index}]"),
        )?);
        let dof = assert_degrees_of_freedom(dof, &format!("degreesOfFreedom[{index}]"), true)?;
        inverse_dof.push(if dof.is_finite() { 1.0 / dof } else { 0.0 });
    }
    let mut rho: Vec<Vec<f64>> = Vec::with_capacity(size);
    for (i, row) in correlation_matrix.iter().enumerate() {
        let row = row.checked_row(i, size)?;
        let mut checked_row: Vec<f64> = Vec::with_capacity(size);
        for (j, value) in row.iter().enumerate() {
            let value =
                assert_finite_statistic_number(value, &format!("correlationMatrix[{i}][{j}]"))?;
            if value.abs() > 1.0 + 1e-12 || (i == j && (value - 1.0).abs() > 1e-12) {
                return Err(statistic_error(
                    "Correlation coefficients must lie in [-1, 1] with a unit diagonal.",
                    details! {
                        "row" => JsValue::from_usize(i),
                        "column" => JsValue::from_usize(j),
                        "value" => value,
                    },
                )
                .into());
            }
            checked_row.push(value);
        }
        rho.push(checked_row);
    }
    for i in 0..size {
        for j in i.saturating_add(1)..size {
            if (entry(&rho, i, j) - entry(&rho, j, i)).abs() > 1e-12 {
                return Err(statistic_error(
                    "Correlation matrix must be symmetric.",
                    details! { "row" => JsValue::from_usize(i), "column" => JsValue::from_usize(j) },
                )
                .into());
            }
        }
    }
    if let Some(defect) = correlation_matrix_defect(&rho, CORRELATION_MATRIX_TOLERANCE) {
        let details = match defect {
            CorrelationMatrixDefect::NegativePivot { pivot, value } => details! {
                "pivot" => JsValue::from_usize(pivot),
                "value" => value,
            },
            CorrelationMatrixDefect::SingularResidual {
                row,
                column,
                residual,
            } => details! {
                "row" => JsValue::from_usize(row),
                "column" => JsValue::from_usize(column),
                "residual" => residual,
            },
        };
        return Err(
            statistic_error("Correlation matrix is not positive semidefinite.", details).into(),
        );
    }
    let mut scale = variance.sqrt();
    for &value in &b {
        if value.abs() > scale {
            scale = value.abs();
        }
    }
    let s: Vec<f64> = b.iter().map(|&value| value / scale).collect();
    let mut denominator = 0.0;
    for i in 0..size {
        let s_i = item(&s, i);
        let inverse_i = item(&inverse_dof, i);
        let si2 = s_i * s_i;
        denominator = assert_finite_statistic_result(
            denominator + si2 * si2 * inverse_i,
            "generalizedWelchSatterthwaite.denominator",
        )?;
        for j in i.saturating_add(1)..size {
            let r = entry(&rho, i, j);
            let inverse_j = item(&inverse_dof, j);
            if r == 0.0 || (inverse_i == 0.0 && inverse_j == 0.0) {
                continue;
            }
            let s_j = item(&s, j);
            let sj2 = s_j * s_j;
            let squared_term =
                r * r * si2 * sj2 * (inverse_i + inverse_j + 0.5 * inverse_i * inverse_j);
            let cross_term = 2.0 * r * s_i * s_j * (si2 * inverse_i + sj2 * inverse_j);
            denominator = assert_finite_statistic_result(
                denominator + squared_term + cross_term,
                "generalizedWelchSatterthwaite.denominator",
            )?;
        }
    }
    for i in 0..size {
        let inverse = item(&inverse_dof, i);
        if inverse == 0.0 {
            continue;
        }
        let s_i = item(&s, i);
        let si2 = s_i * s_i;
        if si2 == 0.0 {
            continue;
        }
        for j in 0..size {
            if j == i {
                continue;
            }
            let rij = entry(&rho, i, j);
            if rij == 0.0 {
                continue;
            }
            for k in j.saturating_add(1)..size {
                if k == i {
                    continue;
                }
                let rik = entry(&rho, i, k);
                if rik == 0.0 {
                    continue;
                }
                denominator = assert_finite_statistic_result(
                    denominator + 2.0 * rij * rik * si2 * item(&s, j) * item(&s, k) * inverse,
                    "generalizedWelchSatterthwaite.denominator",
                )?;
            }
        }
    }
    if denominator == 0.0 {
        return Ok(f64::INFINITY);
    }
    if denominator < 0.0 {
        return Err(statistic_error(
            "Generalized Welch-Satterthwaite denominator is negative; the correlation matrix is not consistent with the declared uncertainties.",
            details! { "denominator" => denominator },
        )
        .into());
    }
    let scaled_variance = variance / (scale * scale);
    let numerator = scaled_variance * scaled_variance;
    if numerator == 0.0 {
        return Err(too_small_variance(variance, scale).into());
    }
    Ok(assert_finite_statistic_result(
        numerator / denominator,
        "generalizedWelchSatterthwaiteDegreesOfFreedom",
    )?)
}

/// `generalizedWelchSatterthwaiteDegreesOfFreedom(combinedVariance,
/// scaledUncertainties, correlationMatrix, degreesOfFreedom)` on numbers:
/// Welch–Satterthwaite for correlated inputs (Castrup 2010, Eq. 46), with
/// `scaled_uncertainties` the signed c_i·u_i. Checks the matrix (bounds, unit
/// diagonal, symmetry, positive semidefiniteness) as the reference does.
pub fn generalized_welch_satterthwaite_degrees_of_freedom(
    combined_variance: f64,
    scaled_uncertainties: &[f64],
    correlation_matrix: &[Vec<f64>],
    degrees_of_freedom: &[f64],
) -> Result<f64, EngineError> {
    let variance = checked_combined_variance(&combined_variance)?;
    generalized_after_shape(
        variance,
        scaled_uncertainties,
        correlation_matrix,
        degrees_of_freedom,
    )
    .map_err(|failure| match failure {
        Failure::Engine(error) => error,
        // Only a JsValue row can be an accessor; f64 rows never are.
        Failure::Unmodelled(unmodelled) => {
            make_error(ErrorCode::InvalidStatisticInput, unmodelled.reason, None)
        }
    })
}

/// `generalizedWelchSatterthwaiteDegreesOfFreedom(…)` on values from the
/// wire. `unmodelled` when a row of the matrix is an accessor.
pub fn generalized_welch_satterthwaite_degrees_of_freedom_js(
    combined_variance: &JsValue,
    scaled_uncertainties: &JsValue,
    correlation_matrix: &JsValue,
    degrees_of_freedom: &JsValue,
) -> Result<f64, Failure> {
    let variance = checked_combined_variance(combined_variance)?;
    let (JsValue::Array(uncertainties), JsValue::Array(rows), JsValue::Array(dofs)) =
        (scaled_uncertainties, correlation_matrix, degrees_of_freedom)
    else {
        return Err(statistic_error(
            "Generalized Welch-Satterthwaite inputs must be arrays.",
            details! {
                "scaledUncertaintiesType" => value_kind(scaled_uncertainties),
                "correlationMatrixType" => value_kind(correlation_matrix),
                "degreesOfFreedomType" => value_kind(degrees_of_freedom),
            },
        )
        .into());
    };
    assert_dense_array(
        uncertainties,
        "scaledUncertainties",
        ErrorCode::InvalidStatisticInput,
    )?;
    assert_dense_array(dofs, "degreesOfFreedom", ErrorCode::InvalidStatisticInput)?;
    generalized_after_shape(variance, uncertainties, rows, dofs)
}

#[cfg(test)]
mod tests;
