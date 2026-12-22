//! The second-order assessment of a model (SPEC 6), from its GUM result.
//!
//! The inputs are the quantities in budget order: the estimate and the
//! standard uncertainty as the binary64 numbers nearest to their exact
//! values, and the kurtosis of the distribution the source states:
//!
//! | source | kurtosis |
//! | --- | --- |
//! | rectangular, triangular, U-shaped (any ν) | 9/5, 12/5, 3/2 |
//! | trapezoidal, curvilinear trapezoid (any ν) | the uncertainty layer's exact kurtosis (`gum::source`), then the nearest double |
//! | standard, normal, Type A with ν infinite | 3 |
//! | standard, normal, Type A with a finite ν above 4 | 3 + 6/(ν − 4), exact, then the nearest double |
//! | standard, normal, Type A with ν of 4 or fewer; custom | 3, and `DIAG_SECOND_ORDER_KURTOSIS_ASSUMED` |
//!
//! A quantity with an explicit sensitivity is a constant of the assessment
//! (it cannot be inside a non-smooth function without one: that model is
//! refused before): it enters with its first-order variance only.
//!
//! The first-order variance of the assessment is the GUM result's exact u_c²
//! (read as the nearest double; `Options::first_order_variance`), the left-out
//! quantities' contributions included, so that u₂² = u_c² + Δ holds with the
//! certificate's u_c² and only Δ is binary64; `relativeIncrease` is null
//! exactly when that u_c² is zero.
//!
//! Quantities joined by relationships are one group each, taken as jointly
//! normal: their covariance matrix (each entry the double nearest to the
//! exact covariance, with its distance as its bound) goes to the
//! second-order layer, which whitens them (`second_order::whiten`, SPEC 6).
//! Those whose own distribution is not normal are named in
//! `DIAG_SECOND_ORDER_CORRELATED_INPUTS`, and their kurtoses are not used.
//!
//! The error of every elementary call the bounds read is proved by the exact
//! layer (`second_order::ExactCertificates`), charged to the request's work
//! budget: spending it is `ERR_WORK_EXCEEDED` at `options.secondOrder`.
//!
//! Two checks guard the figures (PROTOCOL section 7), and the assessment is
//! reported only when both pass. The second-order layer's bounds
//! ([`second_order::imprecision`]) bound every figure, the second and third
//! derivatives included, so they see a cancellation inside the Taylor passes
//! that nothing else can; but they bound the binary64 program, not its
//! agreement with the exact model. [`believed`] compares y and the
//! first-order terms with the exact ones, so it sees a binary64 program that
//! computes something else (a step whose jump the binary64 argument crosses, a
//! sum that loses a term); but it sees nothing beyond the first derivatives. Each figure is then written
//! through its bound ([`second_order::bounded_text`]).

use std::cmp::Ordering;

use crate::gum::Dof;
use crate::protocol::{
    Diagnostic, DiagnosticCode, ErrorCode, Outcome, Params, ProtocolError, SecondOrderResult,
    UncertaintyKind, internal_error,
};
use crate::real::{Exact, RealError, Work};
use crate::second_order::{
    self, ARCSINE_KURTOSIS, Bounded, ExactCertificates, Group, Input, NORMAL_KURTOSIS, Options,
    Outcome as Assessed, RECTANGULAR_KURTOSIS, SecondOrder, SecondOrderError, TRIANGULAR_KURTOSIS,
};

use super::convert::{self, nearest_f64};
use super::errors::real_error;
use super::model::Solved;

/// What the assessment gives the result and Monte Carlo.
pub struct Assessment {
    /// The result's `secondOrder`; `None` when it could not be made.
    pub result: Option<SecondOrderResult>,
    /// The numbers, for the validation of a Monte Carlo run.
    pub numbers: Option<SecondOrder>,
    /// The numbers the second-order layer computed, with their bounds,
    /// whether or not they are reported (for the tests: the bound of every
    /// figure is checked against the oracle's exact figures).
    pub computed: Option<SecondOrder>,
}

/// A double at least the distance between the exact value `exact` and the
/// double `binary` nearest to it: the exact distance, rounded up (zero when
/// the double is the value).
pub fn distance_bound(exact: &Exact, binary: f64, work: &mut Work) -> Result<f64, RealError> {
    let distance = convert::exact_of_f64(binary, work)?
        .sub(exact, work)?
        .abs(work)?;
    let nearest = nearest_f64(&distance);
    let below = convert::exact_of_f64(nearest, work)?.compare(&distance, work)? == Ordering::Less;
    Ok(if below {
        f64::from_bits(nearest.to_bits().saturating_add(1))
    } else {
        nearest
    })
}

/// The kurtosis of a quantity, and whether it was assumed. `exact` is the
/// uncertainty layer's exact kurtosis of a trapezoidal or curvilinear
/// trapezoidal source (`None` at a variance of zero, where none is needed).
fn kurtosis(
    kind: UncertaintyKind,
    dof: &Dof,
    exact: Option<&Exact>,
    work: &mut Work,
) -> Result<(f64, bool), RealError> {
    match kind {
        UncertaintyKind::Rectangular => return Ok((RECTANGULAR_KURTOSIS, false)),
        UncertaintyKind::Triangular => return Ok((TRIANGULAR_KURTOSIS, false)),
        UncertaintyKind::UShaped => return Ok((ARCSINE_KURTOSIS, false)),
        UncertaintyKind::Custom | UncertaintyKind::Influences => {
            return Ok((NORMAL_KURTOSIS, true));
        }
        UncertaintyKind::Trapezoidal | UncertaintyKind::CurvilinearTrapezoid => {
            return Ok((exact.map_or(NORMAL_KURTOSIS, nearest_f64), false));
        }
        UncertaintyKind::Standard | UncertaintyKind::Normal | UncertaintyKind::TypeA => {}
    }
    let Dof::Finite(nu) = dof else {
        return Ok((NORMAL_KURTOSIS, false));
    };
    let four = Exact::from_i64(4);
    if nu.compare(&four, work)? != Ordering::Greater {
        return Ok((NORMAL_KURTOSIS, true));
    }
    let excess = Exact::from_i64(6).div(&nu.sub(&four, work)?, work)?;
    let value = Exact::from_i64(3).add(&excess, work)?;
    Ok((nearest_f64(&value), false))
}

fn unavailable(reason: second_order::Reason, diagnostics: &mut Vec<Diagnostic>) -> Assessment {
    not_reported(reason.as_str(), diagnostics)
}

/// `DIAG_SECOND_ORDER_UNAVAILABLE` with its reason, and no assessment.
fn not_reported(reason: &str, diagnostics: &mut Vec<Diagnostic>) -> Assessment {
    diagnostics.push(Diagnostic::new(
        DiagnosticCode::SecondOrderUnavailable,
        Params::new().text("reason", reason),
    ));
    Assessment {
        result: None,
        numbers: None,
        computed: None,
    }
}

/// The covariance matrix of each group of correlated quantities, each entry
/// the double nearest to the exact covariance (the variance on the
/// diagonal) with a bound on its distance to it; `None` when an entry is
/// beyond binary64.
fn covariance_groups(
    solved: &Solved<'_>,
    joined: &[Vec<usize>],
    work: &mut Work,
) -> Result<Option<Vec<Group>>, RealError> {
    let pairs: std::collections::BTreeMap<(usize, usize), &Exact> = solved
        .prepared
        .covariances
        .entries
        .iter()
        .map(|entry| {
            let pair = (entry.first.min(entry.second), entry.first.max(entry.second));
            (pair, &entry.value)
        })
        .collect();
    let mut groups = Vec::with_capacity(joined.len());
    for members in joined {
        let mut covariance = Vec::with_capacity(members.len().saturating_mul(members.len()));
        for &row in members {
            for &column in members {
                let exact = if row == column {
                    solved
                        .prepared
                        .quantities
                        .get(row)
                        .map(|quantity| quantity.resolved.variance.clone())
                } else {
                    Some(
                        pairs
                            .get(&(row.min(column), row.max(column)))
                            .map_or_else(Exact::zero, |value| (*value).clone()),
                    )
                };
                let exact = exact.ok_or(RealError::Internal {
                    what: "calc.secondOrderGroup",
                })?;
                let value = nearest_f64(&exact);
                if !value.is_finite() {
                    return Ok(None);
                }
                let bound = distance_bound(&exact, value, work)?;
                covariance.push(Bounded { value, bound });
            }
        }
        groups.push(Group {
            members: members.clone(),
            covariance,
        });
    }
    Ok(Some(groups))
}

/// The reason of `DIAG_SECOND_ORDER_UNAVAILABLE` when binary64 does not hold
/// the model (SPEC 6).
pub const PRECISION: &str = "precision";

/// The relative tolerance of the check of SPEC 6: one part in 10⁹.
const TOLERANCE: (u64, u64) = (1, 1_000_000_000);

/// Whether the binary64 assessment agrees with the exact result where both
/// are known (SPEC 6), compared exactly. With y the exact value, g_i = c_i u_i
/// the exact first-order terms of the quantities the assessment
/// differentiates (c_i the computed sensitivity, u_i the standard
/// uncertainty), y₆₄ and g₆₄ the binary64 ones (the program's value at the
/// estimates and the Taylor coefficients c10 = f_i u_i), G = max_i |g_i| and
/// S = max(|y|, G):
///
/// - the value: |y₆₄ − y| ≤ 10⁻⁹ S;
/// - the terms: max_i |g₆₄,i − g_i| ≤ 10⁻⁹ G.
///
/// Where S or G is zero the bound is zero: the binary64 number must be
/// exactly zero too. An exact first-order part of zero (`x·((π/x)/k)`, whose
/// sensitivity cancels) leaves u₂² entirely to the second-order terms, so a
/// binary64 first-order term that is not exactly zero is rounding noise of an
/// unbounded relative size, and the derivatives of the same passes cannot be
/// believed to six digits; a first-order term that binary64 also finds to be
/// exactly zero (`x²` at 0) passes. A quantity the formula cancels while
/// others do not (`x2/(x1 x2 x1)`) leaves noise in its term relative to G and
/// fails the second bound.
fn believed(
    solved: &Solved<'_>,
    assessment: &second_order::Assessment,
    work: &mut Work,
) -> Result<bool, RealError> {
    let Some(value) = assessment.value else {
        return Ok(false);
    };
    agrees(solved, value, &assessment.first_order_terms, work)
}

/// The check of [`believed`] on a binary64 value `value` and first-order
/// terms `terms` (by symbol), whoever computed them: also the check of a
/// Monte Carlo run (SPEC 7, `monte_carlo::binary64_holds`).
pub fn agrees(
    solved: &Solved<'_>,
    value: f64,
    terms: &[(String, f64)],
    work: &mut Work,
) -> Result<bool, RealError> {
    match agrees_exactly(solved, value, terms, work) {
        Err(error) if is_size(&error) => Ok(false),
        other => other,
    }
}

/// Whether a number error is the size limit of exact values (SPEC 10). The
/// exact differences of [`agrees`] are made for a binary64 purpose: a
/// subnormal binary64 number has a denominator of 2^1074, and its difference
/// with an exact value whose denominator is already near 2^16384 (`(1/3)^9600`
/// added to the model) does not fit. That is binary64 failing to hold the
/// model, `precision`, never `ERR_RESULT_RANGE` of the request.
pub fn is_size(error: &RealError) -> bool {
    matches!(
        error,
        RealError::ResultRange { .. } | RealError::ValueSize { .. }
    )
}

fn agrees_exactly(
    solved: &Solved<'_>,
    value: f64,
    terms: &[(String, f64)],
    work: &mut Work,
) -> Result<bool, RealError> {
    use crate::bigint::BigInt;
    let tolerance = Exact::ratio(
        BigInt::from_u64(TOLERANCE.0),
        BigInt::from_u64(TOLERANCE.1),
        work,
    )?;
    let mut exact_terms = Vec::with_capacity(terms.len());
    let mut largest = Exact::zero();
    for (symbol, binary) in terms {
        let Ok(index) = solved.symbols.binary_search(symbol) else {
            return Err(RealError::Internal {
                what: "calc.secondOrderSymbol",
            });
        };
        let (Some(line), Some(quantity)) = (
            solved.gum.budget.get(index),
            solved.prepared.quantities.get(index),
        ) else {
            return Err(RealError::Internal {
                what: "calc.secondOrderSymbol",
            });
        };
        let term = line
            .sensitivity
            .mul(&quantity.resolved.standard_uncertainty, work)?;
        let size = term.abs(work)?;
        if size.compare(&largest, work)? == Ordering::Greater {
            largest = size;
        }
        exact_terms.push((term, *binary));
    }
    let y = &solved.value;
    let scale = {
        let size = y.abs(work)?;
        if size.compare(&largest, work)? == Ordering::Greater {
            size
        } else {
            largest.clone()
        }
    };
    let within = |difference: &Exact, bound: &Exact, work: &mut Work| -> Result<bool, RealError> {
        let limit = tolerance.mul(bound, work)?;
        Ok(difference.abs(work)?.compare(&limit, work)? != Ordering::Greater)
    };
    if !value.is_finite() {
        return Ok(false);
    }
    let difference = convert::exact_of_f64(value, work)?.sub(y, work)?;
    if !within(&difference, &scale, work)? {
        return Ok(false);
    }
    for (term, binary) in &exact_terms {
        if !binary.is_finite() {
            return Ok(false);
        }
        let difference = convert::exact_of_f64(*binary, work)?.sub(term, work)?;
        if !within(&difference, &largest, work)? {
            return Ok(false);
        }
    }
    Ok(true)
}

/// A figure of the assessment as written: to 6 significant digits and no
/// finer than the power of ten at or above its bound, `0` when it is no
/// larger than its bound (SPEC 6), by the second-order layer's text.
fn written(value: f64, bound: f64, site: &'static str) -> Outcome<String> {
    second_order::bounded_text(value, bound, second_order::SIGNIFICANT_DIGITS)
        .ok_or_else(|| internal_error(site))
}

/// The assessment, its diagnostics pushed onto `diagnostics`, charged to
/// `work_left` (the work left of the request's second-order limit; an
/// assessment that needs more is refused).
pub fn assess(
    solved: &Solved<'_>,
    work: &mut Work,
    work_left: &mut u64,
    diagnostics: &mut Vec<Diagnostic>,
) -> Outcome<Assessment> {
    let mut inputs = Vec::with_capacity(solved.symbols.len());
    let mut assumed = Vec::new();
    let mut finite = true;
    // The quantities joined by relationships: one group each, taken as
    // jointly normal (`second_order::whiten`); their own kurtoses are not
    // used, and those whose own distribution is not normal are named.
    let joined: Vec<Vec<usize>> = super::monte_carlo::groups(solved)
        .into_iter()
        .filter(|group| group.len() > 1)
        .collect();
    let in_group = |index: usize| joined.iter().any(|group| group.contains(&index));
    let mut taken_normal = Vec::new();
    let lines = solved
        .symbols
        .iter()
        .zip(&solved.prepared.quantities)
        .zip(&solved.explicit)
        .enumerate();
    for (index, ((symbol, quantity), given)) in lines {
        let path = solved.quantity_path(index);
        let included = given.is_none();
        let source = solved
            .request
            .quantities
            .get(symbol)
            .ok_or_else(|| internal_error("calc.quantity"))?;
        let (value, kurtosis_assumed) = kurtosis(
            source.uncertainty.kind(),
            &quantity.resolved.degrees_of_freedom,
            quantity.resolved.kurtosis.as_ref(),
            work,
        )
        .map_err(|error| real_error(&error, &path))?;
        let grouped = in_group(index);
        if included && !quantity.resolved.variance.is_zero() {
            if grouped {
                let normal = matches!(
                    source.uncertainty.kind(),
                    UncertaintyKind::Standard
                        | UncertaintyKind::Normal
                        | UncertaintyKind::TypeA
                        | UncertaintyKind::Custom
                ) && (value == NORMAL_KURTOSIS || kurtosis_assumed);
                if !normal {
                    taken_normal.push(symbol.clone());
                }
            } else if kurtosis_assumed {
                assumed.push(symbol.clone());
            }
        }
        let estimate = nearest_f64(&quantity.estimate);
        let uncertainty = nearest_f64(&quantity.resolved.standard_uncertainty);
        let distance = |exact: &Exact, binary: f64, work: &mut Work| {
            distance_bound(exact, binary, work).map_err(|error| real_error(&error, &path))
        };
        let (estimate_bound, uncertainty_bound) = if estimate.is_finite() && uncertainty.is_finite()
        {
            (
                Some(distance(&quantity.estimate, estimate, work)?),
                Some(distance(
                    &quantity.resolved.standard_uncertainty,
                    uncertainty,
                    work,
                )?),
            )
        } else {
            (None, None)
        };
        finite = finite && estimate.is_finite() && uncertainty.is_finite();
        inputs.push(Input {
            symbol: symbol.clone(),
            estimate,
            standard_uncertainty: uncertainty,
            kurtosis: value,
            included,
            estimate_bound,
            uncertainty_bound,
        });
    }
    let left_out_names: Vec<String> = inputs
        .iter()
        .filter(|input| !input.included)
        .map(|input| input.symbol.clone())
        .collect();
    if !left_out_names.is_empty() {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::SecondOrderQuantitiesLeftOut,
            Params::new().list("quantities", left_out_names),
        ));
    }
    if !assumed.is_empty() {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::SecondOrderKurtosisAssumed,
            Params::new().list("quantities", assumed),
        ));
    }
    if solved.prepared.covariances.declared > 0 {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::SecondOrderCorrelatedInputs,
            Params::new()
                .int("count", solved.prepared.covariances.declared)
                .list("quantities", taken_normal),
        ));
    }
    let groups = match covariance_groups(solved, &joined, work) {
        Ok(Some(groups)) => groups,
        Ok(None) => return Ok(unavailable(second_order::Reason::Overflow, diagnostics)),
        Err(error) if is_size(&error) => return Ok(not_reported(PRECISION, diagnostics)),
        Err(error) => return Err(real_error(&error, "input.relationships")),
    };
    let first_order_variance = nearest_f64(&solved.gum.combined.combined_variance);
    if !finite || !first_order_variance.is_finite() {
        return Ok(unavailable(second_order::Reason::Overflow, diagnostics));
    }
    // A u_c that is not zero but whose binary64 square (or itself) is zero
    // or subnormal: binary64 cannot hold the first-order variance the
    // assessment is formed from, and would report u_c as zero
    // (`DIAG_SECOND_ORDER_RATIO_UNDEFINED`). That is a failure of precision,
    // not a zero uncertainty.
    let combined = &solved.gum.combined;
    if !combined.combined_variance.is_zero() {
        let uncertainty = nearest_f64(&combined.combined_standard_uncertainty);
        if !first_order_variance.is_normal() || !uncertainty.is_normal() {
            return Ok(not_reported(PRECISION, diagnostics));
        }
    }
    let options = Options {
        work_limit: *work_left,
        left_out_variance: 0.0,
        first_order_variance: Some(first_order_variance),
        groups,
    };
    let mut certificates = ExactCertificates::new(work);
    let assessed = second_order::assess(solved.formula, &inputs, &options, &mut certificates);
    let assessment = match assessed {
        Ok(assessment) => {
            *work_left = work_left.saturating_sub(assessment.work);
            assessment
        }
        Err(SecondOrderError::WorkExceeded { .. } | SecondOrderError::BudgetSpent) => {
            return Err(ProtocolError::new(
                ErrorCode::WorkExceeded,
                "options.secondOrder",
                Params::new(),
            ));
        }
        // A model binary64 cannot write (a literal beyond its range) or an
        // input it cannot hold: the assessment is unavailable, never an
        // error of the request (SPEC 6).
        Err(SecondOrderError::LiteralOverflow | SecondOrderError::InvalidInput { .. }) => {
            return Ok(unavailable(second_order::Reason::Overflow, diagnostics));
        }
        // Every other error is a request the layer cannot carry out that the
        // calculation has already refused (an unknown or repeated symbol, a
        // non-smooth function of an included quantity, more inputs than 256,
        // a formula beyond 10 000 nodes or of the wrong arity): reaching one
        // is a defect, named by its variant.
        Err(SecondOrderError::Formula(_)) => return Err(internal_error("calc.secondOrderFormula")),
        Err(SecondOrderError::UnknownSymbol { .. } | SecondOrderError::DuplicateSymbol { .. }) => {
            return Err(internal_error("calc.secondOrderSymbol"));
        }
        Err(SecondOrderError::NonSmooth { .. }) => {
            return Err(internal_error("calc.secondOrderNonSmooth"));
        }
        Err(
            SecondOrderError::InvalidOptions { .. }
            | SecondOrderError::TooManyInputs { .. }
            | SecondOrderError::InvalidFormula { .. }
            | SecondOrderError::Internal { .. },
        ) => return Err(internal_error("calc.secondOrder")),
    };
    for symbol in &assessment.near_domain_edge {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::SecondOrderNearDomainEdge,
            Params::new().text("quantity", symbol.as_str()),
        ));
    }
    let computed = assessment.computed;
    let numbers = match assessment.outcome {
        Assessed::Unavailable(reason) => {
            return Ok(Assessment {
                computed,
                ..unavailable(reason, diagnostics)
            });
        }
        Assessed::Available(numbers) => numbers,
    };
    if !believed(solved, &assessment, work).map_err(|error| real_error(&error, "input"))? {
        return Ok(Assessment {
            computed,
            ..not_reported(PRECISION, diagnostics)
        });
    }
    let bounds = numbers.bounds;
    let variance = written(
        numbers.variance,
        bounds.variance,
        "calc.secondOrderVariance",
    )?;
    let standard_uncertainty = match numbers.standard_uncertainty {
        Some(value) => Some(written(
            value,
            bounds.standard_uncertainty,
            "calc.secondOrderUncertainty",
        )?),
        None => None,
    };
    let relative_increase = match numbers.relative_increase {
        Some(value) => Some(written(
            value,
            bounds.relative_increase,
            "calc.secondOrderRatio",
        )?),
        None => None,
    };
    let estimate_shift = written(
        numbers.estimate_shift,
        bounds.estimate_shift,
        "calc.secondOrderShift",
    )?;
    if numbers.variance < 0.0 {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::SecondOrderVarianceNegative,
            Params::new().text("variance", variance.as_str()),
        ));
    } else if relative_increase.is_none() {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::SecondOrderRatioUndefined,
            Params::new(),
        ));
    }
    if let (true, Some(ratio)) = (numbers.is_significant(), &relative_increase) {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::SecondOrderSignificant,
            Params::new().text("relativeIncrease", ratio.as_str()),
        ));
    }
    Ok(Assessment {
        result: Some(SecondOrderResult {
            estimate_shift,
            variance,
            standard_uncertainty,
            relative_increase,
        }),
        numbers: Some(numbers),
        computed,
    })
}
