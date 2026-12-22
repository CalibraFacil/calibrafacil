//! `curve.fit` with observations that share influences (SPEC 4.5, contract
//! 1.4): generalised least squares in exact arithmetic.
//!
//! # The model of the observations
//!
//! Each observation is `y_i = y_i⁰ + Σ_a c_ia·(X_a − x_a) + e_i`: its own part
//! `e_i`, of the standard uncertainty the point states (`u_i > 0`), and its
//! sensitivities `c_ia` to elementary quantities `X_a` of the request
//! (`quantities`, with their sources and `relationships`), which several
//! points share: the reference standard, the air buoyancy, a resolution. So
//! the covariance of the observations is
//!
//! `V = D + C U Cᵀ`, `D = diag(u_i²)`, `U` the covariance of the `X_a`,
//!
//! exact. EURAMET cg-18 v4.0 C2.2 writes `U(e) = U(m_ref) + U(I_Cal) +
//! U(mod)` with `U(m_ref) = s s ᵀ` for reference values fully correlated
//! (C2.2-3b): one quantity of unit variance with sensitivities `s_i`.
//!
//! # Generalised least squares
//!
//! `N = Φᵀ V⁻¹ Φ`, `b = N⁻¹ Φᵀ V⁻¹ y`, `U(b) = N⁻¹` (cg-18 C2.2-4 to C2.2-9;
//! Aitken's estimator, ISO/TS 28037's generalised least squares with known
//! uncertainties), and the observed chi-squared `rᵀ V⁻¹ r = yᵀV⁻¹y − bᵀN b`
//! for the method's test of consistency (C2.2-8). `V⁻¹` is never formed: by
//! Woodbury's identity in the form that needs no inverse of `U` (which may
//! be singular, a correlation of one),
//!
//! `V⁻¹ = D⁻¹ − D⁻¹ C (I + U K)⁻¹ U Cᵀ D⁻¹`, `K = Cᵀ D⁻¹ C`,
//!
//! and `I + U K` is invertible for every positive semidefinite `U` (its
//! eigenvalues are `1 +` those of `U^½ K U^½ >= 0`): `m × m` for `m` shared
//! quantities, `O(n (p + m)²)` exact operations for `n` points.
//!
//! **What is refused.** `V` is positive definite whatever the shared part,
//! because every point states an own part above zero: a singular covariance
//! of the observations cannot be asked for. `N` singular in exact arithmetic
//! is `ERR_SINGULAR_DESIGN`, as for the uncorrelated fit.
//!
//! **No estimate from the residuals.** With a stated covariance the scatter
//! is not estimated: GUM H.3 estimates σ from the residuals only where the
//! uncertainties of y are unknown, and ISO/TS 28037 scales a covariance by
//! the residuals only where it is known up to a factor. Here the shared part
//! is physical (the standard's certificate, the air density) and a factor on
//! it would rescale the certificate by the data's scatter: so a fit with
//! shared influences states every point's own uncertainty, and the observed
//! chi-squared is reported for the test of consistency, as C2.2-2a has it.
//!
//! # The uncorrelated limit
//!
//! With `C U Cᵀ = 0` (no influence, or influences of zero variance) the
//! formulas are those of the weighted fit with `w_i = 1/u_i²`, and every
//! exact value is the same, so every figure is the same text: this path
//! is checked against the 1.3 fit byte for byte.
//!
//! # The fit in a later evaluation
//!
//! `b = A y`, `A = N⁻¹ Φᵀ V⁻¹`, so each parameter is a stated result of the
//! observations' own parts (sensitivity `A_ki`) and of the shared
//! quantities (sensitivity `(A C)_ka`), down to the elementary quantities: a
//! later request that also uses one of them (the same standard under the
//! same symbol) keeps the correlation. The shared quantities are the
//! request's own; the later request carries them as this one states them.
//!
//! # Degrees of freedom
//!
//! The own parts have infinite degrees of freedom; a shared quantity may
//! state finite ones (a Type A repeatability). A prediction `φᵀb` is then
//! `Σ_i (φᵀA)_i e_i + Σ_a (φᵀAC)_a X_a`, and its ν_eff is Welch–Satterthwaite
//! over those contributions (the correlated form among the shared ones):
//! the own parts enter only `u_c²`, so `ν_eff = ν_shared·(u_c²/u_shared²)²`
//! with `ν_shared` the shared contributions' own. Each prediction's
//! coverage factor is taken at its own ν_eff (`coverageDegreesOfFreedom`);
//! the fit's `degreesOfFreedom` is that of the observations' own parts,
//! infinite.

use std::collections::BTreeMap;

use crate::gum;
use crate::protocol::{
    Coverage, Decimal, Diagnostic, DiagnosticCode, DofRule, ErrorCode, Evaluated, FitAt, FitFitted,
    FitModel, FitObservation, FitParameter, FitPrediction, FitRequest, FitResult, FitStated, FitX,
    ModelOptions, ModelRequest, Outcome, Params, ProtocolError, ResultBody, field_path,
    internal_error,
};
use crate::real::{Exact, RealError, Work};
use crate::stats;

use super::convert;
use super::errors::{below_one, real_error};

/// The quantities of a request (SPEC 10).
const MAX_QUANTITIES: usize = 256;

type Matrix = Vec<Vec<Exact>>;

fn at_points(error: &RealError) -> ProtocolError {
    real_error(error, "input.points")
}

fn cell(matrix: &Matrix, row: usize, column: usize) -> Outcome<&Exact> {
    matrix
        .get(row)
        .and_then(|line| line.get(column))
        .ok_or_else(|| internal_error("calc.fitSharedIndex"))
}

fn item<T>(slice: &[T], index: usize) -> Outcome<&T> {
    slice
        .get(index)
        .ok_or_else(|| internal_error("calc.fitSharedIndex"))
}

fn dot(a: &[Exact], b: &[Exact], work: &mut Work) -> Result<Exact, RealError> {
    let mut total = Exact::zero();
    for (x, y) in a.iter().zip(b) {
        if x.is_zero() || y.is_zero() {
            continue;
        }
        total = total.add(&x.mul(y, work)?, work)?;
    }
    Ok(total)
}

/// `aᵀ M b`.
fn bilinear(a: &[Exact], m: &Matrix, b: &[Exact], work: &mut Work) -> Result<Exact, RealError> {
    let mut total = Exact::zero();
    for (x, row) in a.iter().zip(m) {
        if x.is_zero() {
            continue;
        }
        total = total.add(&x.mul(&dot(row, b, work)?, work)?, work)?;
    }
    Ok(total)
}

/// The inverse of a square matrix by Gauss–Jordan elimination with exact
/// pivots (the first non-zero one of a column); `None` when it is singular.
fn inverse(matrix: &Matrix, work: &mut Work) -> Result<Option<Matrix>, RealError> {
    let size = matrix.len();
    let mut rows: Matrix = matrix
        .iter()
        .enumerate()
        .map(|(index, line)| {
            let mut extended = line.clone();
            extended.extend((0..size).map(|column| {
                if column == index {
                    Exact::one()
                } else {
                    Exact::zero()
                }
            }));
            extended
        })
        .collect();
    let internal = || RealError::Internal {
        what: "calc.fitSharedInverse",
    };
    for k in 0..size {
        let Some(pivot_row) = (k..size).find(|&row| {
            rows.get(row)
                .and_then(|line| line.get(k))
                .is_some_and(|value| !value.is_zero())
        }) else {
            return Ok(None);
        };
        rows.swap(k, pivot_row);
        let pivot = rows
            .get(k)
            .and_then(|line| line.get(k))
            .cloned()
            .ok_or_else(internal)?;
        let line = rows.get_mut(k).ok_or_else(internal)?;
        for entry in line.iter_mut() {
            if !entry.is_zero() {
                *entry = entry.div(&pivot, work)?;
            }
        }
        let pivot_line = rows.get(k).cloned().ok_or_else(internal)?;
        for (i, line) in rows.iter_mut().enumerate() {
            if i == k {
                continue;
            }
            let factor = line.get(k).cloned().ok_or_else(internal)?;
            if factor.is_zero() {
                continue;
            }
            for (entry, top) in line.iter_mut().zip(&pivot_line) {
                if top.is_zero() {
                    continue;
                }
                *entry = entry.sub(&factor.mul(top, work)?, work)?;
            }
        }
    }
    Ok(Some(
        rows.into_iter()
            .map(|line| line.into_iter().skip(size).collect())
            .collect(),
    ))
}

/// The basis `φ(x)` of the model, exactly.
fn basis(model: &FitModel, x: &FitX, work: &mut Work) -> Result<Vec<Exact>, RealError> {
    let mut values = Vec::new();
    match (model, x) {
        (
            FitModel::Polynomial {
                degree,
                intercept,
                center,
            },
            FitX::Scalar(value),
        ) => {
            let t = convert::exact(value, work)?.sub(&convert::exact(center, work)?, work)?;
            let first = u64::from(!*intercept);
            let mut power = Exact::one();
            for k in 0..=*degree {
                if k >= first {
                    values.push(power.clone());
                }
                if k < *degree {
                    power = power.mul(&t, work)?;
                }
            }
        }
        (FitModel::Linear { intercept, .. }, FitX::Vector(regressors)) => {
            if *intercept {
                values.push(Exact::one());
            }
            for value in regressors {
                values.push(convert::exact(value, work)?);
            }
        }
        _ => return Err(RealError::Internal { what: "calc.fitX" }),
    }
    Ok(values)
}

/// The shared quantities resolved by the uncertainty layer, as a table of
/// `model.evaluate`'s (the same paths for their errors).
fn shared_table(request: &FitRequest, work: &mut Work) -> Outcome<super::model::Table> {
    let table_request = ModelRequest {
        options: ModelOptions::default(),
        formula: String::new(),
        quantities: request.quantities.clone(),
        relationships: request.relationships.clone(),
        coverage: request.coverage.clone().unwrap_or_else(|| {
            Coverage::Factor(Decimal::zero(crate::protocol::DecimalSpelling::Text))
        }),
    };
    super::model::table(&table_request, work)
}

/// The covariance matrix of the shared quantities, exact.
fn shared_covariance(prepared: &gum::Prepared, work: &mut Work) -> Outcome<Matrix> {
    let m = prepared.quantities.len();
    let mut u = vec![vec![Exact::zero(); m]; m];
    for (index, quantity) in prepared.quantities.iter().enumerate() {
        if let Some(slot) = u.get_mut(index).and_then(|line| line.get_mut(index)) {
            *slot = quantity.resolved.variance.clone();
        }
    }
    for entry in &prepared.covariances.entries {
        for (row, column) in [(entry.first, entry.second), (entry.second, entry.first)] {
            let slot = u
                .get_mut(row)
                .and_then(|line| line.get_mut(column))
                .ok_or_else(|| internal_error("calc.fitSharedCovariance"))?;
            *slot = entry.value.clone();
        }
    }
    let _ = work;
    Ok(u)
}

/// The figures of a value read from the fit: its standard uncertainty and,
/// with a coverage, the factor, the degrees of freedom it was taken at and
/// the expanded uncertainty.
struct Read {
    value: String,
    standard_uncertainty: String,
    coverage_factor: Option<String>,
    coverage_degrees_of_freedom: Option<String>,
    expanded_uncertainty: Option<String>,
}

/// The coverage factors of the request's coverage by the degrees of freedom
/// they were taken at, within one fit: each is a pure function of the
/// probability and the degrees of freedom, so a value read at degrees of
/// freedom met before costs nothing more.
#[derive(Default)]
struct Factors {
    known: BTreeMap<String, (Exact, String)>,
}

impl Factors {
    fn factor(
        &mut self,
        coverage: &Coverage,
        degrees: &gum::Dof,
        path: &str,
        work: &mut Work,
    ) -> Outcome<(Exact, Option<String>)> {
        match coverage {
            Coverage::Factor(k) => Ok((
                convert::exact(k, work)
                    .map_err(|error| real_error(&error, "input.coverageFactor"))?,
                None,
            )),
            Coverage::Probability(probability, rule) => {
                let rule = match rule {
                    DofRule::Truncated => gum::DofRule::Truncated,
                    DofRule::Fractional => gum::DofRule::Fractional,
                };
                let taken = match gum::coverage_dof(degrees, rule, work) {
                    Ok(taken) => taken,
                    Err(gum::GumError::DegreesOfFreedomBelowOne { degrees_of_freedom }) => {
                        return Err(below_one(&degrees_of_freedom, work));
                    }
                    Err(gum::GumError::Real { error, .. }) => return Err(real_error(&error, path)),
                    Err(_) => return Err(internal_error("calc.fitCoverage")),
                };
                let key =
                    convert::dof_text(&taken, work).map_err(|error| real_error(&error, path))?;
                if let Some((k, text)) = self.known.get(&key) {
                    return Ok((k.clone(), Some(text.clone())));
                }
                let p = convert::exact(probability, work)
                    .map_err(|error| real_error(&error, "input.coverageProbability"))?;
                let k = stats::coverage_factor(&p, taken.finite(), work)
                    .map_err(|error| real_error(&error, "input.coverageProbability"))?
                    .value;
                self.known.insert(key.clone(), (k.clone(), key.clone()));
                Ok((k, Some(key)))
            }
        }
    }
}

/// `curve.fit` when some point states influences.
#[allow(
    clippy::too_many_lines,
    reason = "one fit, step by step as the module documentation lists them"
)]
pub fn fit(request: &FitRequest, work: &mut Work) -> Outcome<Evaluated> {
    let fail = |error: RealError| at_points(&error);
    let n = request.points.len();
    let p = request.model.parameters();
    // Every shared quantity is used by some point.
    for symbol in request.quantities.keys() {
        if !request
            .points
            .iter()
            .any(|point| point.influences.contains_key(symbol))
        {
            return Err(ProtocolError::new(
                ErrorCode::UnusedQuantity,
                field_path("input.quantities", symbol),
                Params::new().text("symbol", symbol.as_str()),
            ));
        }
    }
    let table = shared_table(request, work)?;
    let u = shared_covariance(&table.prepared, work)?;
    let m = table.symbols.len();
    // Φ, the own variances D, the sensitivities C, y.
    let mut phi: Matrix = Vec::with_capacity(n);
    let mut own = Vec::with_capacity(n);
    let mut c: Matrix = Vec::with_capacity(n);
    let mut y = Vec::with_capacity(n);
    for point in &request.points {
        phi.push(basis(&request.model, &point.x, work).map_err(fail)?);
        let u_i = point
            .standard_uncertainty
            .as_ref()
            .ok_or_else(|| internal_error("calc.fitSharedOwn"))?;
        let u_i = convert::exact(u_i, work).map_err(fail)?;
        own.push(u_i.mul(&u_i, work).map_err(fail)?);
        let mut row = vec![Exact::zero(); m];
        for (symbol, value) in &point.influences {
            let index = table
                .symbols
                .binary_search(symbol)
                .map_err(|_| internal_error("calc.fitSharedSymbol"))?;
            if let Some(slot) = row.get_mut(index) {
                *slot = convert::exact(value, work).map_err(fail)?;
            }
        }
        c.push(row);
        y.push(convert::exact(&point.y, work).map_err(fail)?);
    }
    // D⁻¹Φ, D⁻¹C, D⁻¹y.
    let mut d_phi: Matrix = Vec::with_capacity(n);
    let mut d_c: Matrix = Vec::with_capacity(n);
    let mut d_y = Vec::with_capacity(n);
    for i in 0..n {
        let d = item(&own, i)?;
        let scale = |values: &[Exact], work: &mut Work| -> Result<Vec<Exact>, RealError> {
            values.iter().map(|value| value.div(d, work)).collect()
        };
        d_phi.push(scale(item(&phi, i)?, work).map_err(fail)?);
        d_c.push(scale(item(&c, i)?, work).map_err(fail)?);
        d_y.push(item(&y, i)?.div(d, work).map_err(fail)?);
    }
    // K = CᵀD⁻¹C, T = CᵀD⁻¹Φ, t = CᵀD⁻¹y.
    let mut k = vec![vec![Exact::zero(); m]; m];
    let mut t = vec![vec![Exact::zero(); p]; m];
    let mut t_y = vec![Exact::zero(); m];
    for i in 0..n {
        let c_row = item(&c, i)?;
        for a in 0..m {
            let c_ia = item(c_row, a)?;
            if c_ia.is_zero() {
                continue;
            }
            for b in 0..m {
                let add = c_ia.mul(cell(&d_c, i, b)?, work).map_err(fail)?;
                let slot = k
                    .get_mut(a)
                    .and_then(|line| line.get_mut(b))
                    .ok_or_else(|| internal_error("calc.fitSharedIndex"))?;
                *slot = slot.add(&add, work).map_err(fail)?;
            }
            for l in 0..p {
                let add = c_ia.mul(cell(&d_phi, i, l)?, work).map_err(fail)?;
                let slot = t
                    .get_mut(a)
                    .and_then(|line| line.get_mut(l))
                    .ok_or_else(|| internal_error("calc.fitSharedIndex"))?;
                *slot = slot.add(&add, work).map_err(fail)?;
            }
            let add = c_ia.mul(item(&d_y, i)?, work).map_err(fail)?;
            let slot = t_y
                .get_mut(a)
                .ok_or_else(|| internal_error("calc.fitSharedIndex"))?;
            *slot = slot.add(&add, work).map_err(fail)?;
        }
    }
    // M = (I + U K)⁻¹ U.
    let mut i_uk = vec![vec![Exact::zero(); m]; m];
    for a in 0..m {
        for b in 0..m {
            let mut value = Exact::zero();
            for e in 0..m {
                let factor = cell(&u, a, e)?;
                if factor.is_zero() {
                    continue;
                }
                value = value
                    .add(&factor.mul(cell(&k, e, b)?, work).map_err(fail)?, work)
                    .map_err(fail)?;
            }
            if a == b {
                value = value.add(&Exact::one(), work).map_err(fail)?;
            }
            if let Some(slot) = i_uk.get_mut(a).and_then(|line| line.get_mut(b)) {
                *slot = value;
            }
        }
    }
    let inverse_i_uk = inverse(&i_uk, work)
        .map_err(fail)?
        .ok_or_else(|| internal_error("calc.fitSharedWoodbury"))?;
    let mut mm = vec![vec![Exact::zero(); m]; m];
    for a in 0..m {
        for b in 0..m {
            let mut value = Exact::zero();
            for e in 0..m {
                let factor = cell(&inverse_i_uk, a, e)?;
                if factor.is_zero() {
                    continue;
                }
                value = value
                    .add(&factor.mul(cell(&u, e, b)?, work).map_err(fail)?, work)
                    .map_err(fail)?;
            }
            if let Some(slot) = mm.get_mut(a).and_then(|line| line.get_mut(b)) {
                *slot = value;
            }
        }
    }
    // MT (m × p) and Mt (m): then WΦ = D⁻¹Φ − D⁻¹C·MT, Wy = D⁻¹y − D⁻¹C·Mt.
    let mut mt = vec![vec![Exact::zero(); p]; m];
    let mut mt_y = vec![Exact::zero(); m];
    for a in 0..m {
        for l in 0..p {
            let column: Vec<Exact> = (0..m)
                .map(|e| cell(&t, e, l).cloned())
                .collect::<Outcome<_>>()?;
            let value = dot(item(&mm, a)?, &column, work).map_err(fail)?;
            if let Some(slot) = mt.get_mut(a).and_then(|line| line.get_mut(l)) {
                *slot = value;
            }
        }
        let value = dot(item(&mm, a)?, &t_y, work).map_err(fail)?;
        if let Some(slot) = mt_y.get_mut(a) {
            *slot = value;
        }
    }
    let mut w_phi: Matrix = Vec::with_capacity(n);
    let mut w_y = Vec::with_capacity(n);
    for i in 0..n {
        let dc = item(&d_c, i)?;
        let mut row = item(&d_phi, i)?.clone();
        for (l, slot) in row.iter_mut().enumerate() {
            let column: Vec<Exact> = (0..m)
                .map(|a| cell(&mt, a, l).cloned())
                .collect::<Outcome<_>>()?;
            let correction = dot(dc, &column, work).map_err(fail)?;
            *slot = slot.sub(&correction, work).map_err(fail)?;
        }
        w_phi.push(row);
        let correction = dot(dc, &mt_y, work).map_err(fail)?;
        w_y.push(item(&d_y, i)?.sub(&correction, work).map_err(fail)?);
    }
    // N = Φᵀ WΦ, r = Φᵀ Wy, N⁻¹, b.
    let mut normal = vec![vec![Exact::zero(); p]; p];
    let mut r = vec![Exact::zero(); p];
    for i in 0..n {
        let phi_row = item(&phi, i)?;
        let w_row = item(&w_phi, i)?;
        for k_index in 0..p {
            let left = item(phi_row, k_index)?;
            if left.is_zero() {
                continue;
            }
            for l in 0..p {
                let add = left.mul(item(w_row, l)?, work).map_err(fail)?;
                let slot = normal
                    .get_mut(k_index)
                    .and_then(|line| line.get_mut(l))
                    .ok_or_else(|| internal_error("calc.fitSharedIndex"))?;
                *slot = slot.add(&add, work).map_err(fail)?;
            }
            let add = left.mul(item(&w_y, i)?, work).map_err(fail)?;
            let slot = r
                .get_mut(k_index)
                .ok_or_else(|| internal_error("calc.fitSharedIndex"))?;
            *slot = slot.add(&add, work).map_err(fail)?;
        }
    }
    let Some(covariance) = inverse(&normal, work).map_err(fail)? else {
        return Err(ProtocolError::new(
            ErrorCode::SingularDesign,
            "input.points",
            Params::new().int("parameters", p),
        ));
    };
    let b: Vec<Exact> = covariance
        .iter()
        .map(|row| dot(row, &r, work))
        .collect::<Result<_, _>>()
        .map_err(fail)?;
    // χ² = yᵀWy − bᵀr.
    let chi_squared = dot(&y, &w_y, work)
        .map_err(fail)?
        .sub(&dot(&b, &r, work).map_err(fail)?, work)
        .map_err(fail)?;
    let text = |value: &Exact, work: &mut Work| convert::text(value, work).map_err(fail);
    let root = |value: &Exact, work: &mut Work| -> Outcome<Exact> {
        if value.is_zero() {
            return Ok(Exact::zero());
        }
        crate::real::sqrt(value, work)
            .map(|e| e.value)
            .map_err(fail)
    };
    // R² = 1 − χ²/TSS, TSS = (y − ȳ)ᵀW(y − ȳ) about the generalised mean
    // ȳ = 1ᵀWy/1ᵀW1 with an intercept (yᵀWy − (1ᵀWy)²/1ᵀW1), yᵀWy without
    // one: with W diagonal it is the weighted R² of the uncorrelated fit.
    let intercept = match &request.model {
        FitModel::Polynomial { intercept, .. } | FitModel::Linear { intercept, .. } => *intercept,
    };
    let yy = dot(&y, &w_y, work).map_err(fail)?;
    let total = if intercept {
        // W1 = D⁻¹1 − D⁻¹C·M·(CᵀD⁻¹1).
        let mut t_one = vec![Exact::zero(); m];
        for i in 0..n {
            for (a, slot) in t_one.iter_mut().enumerate() {
                *slot = slot.add(cell(&d_c, i, a)?, work).map_err(fail)?;
            }
        }
        let m_one: Vec<Exact> = (0..m)
            .map(|a| dot(item(&mm, a)?, &t_one, work).map_err(fail))
            .collect::<Outcome<_>>()?;
        let mut weight_sum = Exact::zero();
        let mut weighted_y = Exact::zero();
        for i in 0..n {
            let w_one = Exact::one()
                .div(item(&own, i)?, work)
                .map_err(fail)?
                .sub(&dot(item(&d_c, i)?, &m_one, work).map_err(fail)?, work)
                .map_err(fail)?;
            weight_sum = weight_sum.add(&w_one, work).map_err(fail)?;
            weighted_y = weighted_y
                .add(&w_one.mul(item(&y, i)?, work).map_err(fail)?, work)
                .map_err(fail)?;
        }
        yy.sub(
            &weighted_y
                .mul(&weighted_y, work)
                .and_then(|square| square.div(&weight_sum, work))
                .map_err(fail)?,
            work,
        )
        .map_err(fail)?
    } else {
        yy.clone()
    };
    let r_squared = if total.is_zero() {
        None
    } else {
        Some(text(
            &Exact::one()
                .sub(&chi_squared.div(&total, work).map_err(fail)?, work)
                .map_err(fail)?,
            work,
        )?)
    };
    // A = N⁻¹ (WΦ)ᵀ (p × n), AC (p × m).
    let mut a_matrix: Matrix = vec![Vec::with_capacity(n); p];
    for (k_index, line) in a_matrix.iter_mut().enumerate() {
        let c_row = item(&covariance, k_index)?;
        for i in 0..n {
            line.push(dot(c_row, item(&w_phi, i)?, work).map_err(fail)?);
        }
    }
    let mut ac: Matrix = vec![vec![Exact::zero(); m]; p];
    for (k_index, line) in ac.iter_mut().enumerate() {
        let a_row = item(&a_matrix, k_index)?;
        for (a, slot) in line.iter_mut().enumerate() {
            let column: Vec<Exact> = (0..n)
                .map(|i| cell(&c, i, a).cloned())
                .collect::<Outcome<_>>()?;
            *slot = dot(a_row, &column, work).map_err(fail)?;
        }
    }
    // The parameters and their covariance and correlation.
    let names = &request.parameter_names;
    let mut parameters = Vec::with_capacity(p);
    let mut parameter_texts = Vec::with_capacity(p);
    for k_index in 0..p {
        let value = text(item(&b, k_index)?, work)?;
        parameter_texts.push(value.clone());
        let deviation = root(cell(&covariance, k_index, k_index)?, work)?;
        parameters.push(FitParameter {
            name: item(names, k_index)?.clone(),
            value,
            standard_uncertainty: text(&deviation, work)?,
        });
    }
    let mut covariance_text = Vec::with_capacity(p);
    let mut correlation = Vec::with_capacity(p);
    for k_index in 0..p {
        let mut row = Vec::with_capacity(p);
        let mut coefficients = Vec::with_capacity(p);
        for l in 0..p {
            let value = cell(&covariance, k_index, l)?;
            row.push(text(value, work)?);
            let (kk, ll) = (
                cell(&covariance, k_index, k_index)?,
                cell(&covariance, l, l)?,
            );
            coefficients.push(if kk.is_zero() || ll.is_zero() {
                None
            } else if k_index == l {
                Some("1".to_owned())
            } else {
                let squared = value
                    .mul(value, work)
                    .and_then(|square| square.div(&kk.mul(ll, work)?, work))
                    .map_err(fail)?;
                let magnitude = root(&squared, work)?;
                let signed = if value.is_negative() {
                    magnitude.neg(work).map_err(fail)?
                } else {
                    magnitude
                };
                Some(text(&signed, work)?)
            });
        }
        covariance_text.push(row);
        correlation.push(coefficients);
    }
    // A value read from the fit at the basis φ: φᵀb, φᵀN⁻¹φ, and its ν_eff
    // through the shared contributions.
    let shared_finite = table
        .prepared
        .quantities
        .iter()
        .any(|quantity| matches!(quantity.resolved.degrees_of_freedom, gum::Dof::Finite(_)));
    let mut factors = Factors::default();
    let mut read = |basis_row: &[Exact], path: &str, work: &mut Work| -> Outcome<Read> {
        let at_path = |error: RealError| real_error(&error, path);
        let value = dot(basis_row, &b, work).map_err(at_path)?;
        let variance = bilinear(basis_row, &covariance, basis_row, work).map_err(at_path)?;
        let standard = if variance.is_zero() {
            Exact::zero()
        } else {
            crate::real::sqrt(&variance, work).map_err(at_path)?.value
        };
        let degrees = if shared_finite && !variance.is_zero() {
            // The shared contributions: (φᵀAC)_a, with the quantities' own
            // variances, degrees of freedom and covariances.
            let mut sensitivities = Vec::with_capacity(m);
            for a in 0..m {
                let column: Vec<Exact> = (0..p)
                    .map(|k_index| cell(&ac, k_index, a).cloned())
                    .collect::<Outcome<_>>()?;
                sensitivities.push(dot(basis_row, &column, work).map_err(at_path)?);
            }
            let variances: Vec<Exact> = table
                .prepared
                .quantities
                .iter()
                .map(|quantity| quantity.resolved.variance.clone())
                .collect();
            let dofs: Vec<gum::Dof> = table
                .prepared
                .quantities
                .iter()
                .map(|quantity| quantity.resolved.degrees_of_freedom.clone())
                .collect();
            let combined = gum::combine(
                &variances,
                &dofs,
                &sensitivities,
                &table.prepared.covariances,
                work,
            )
            .map_err(|_| internal_error("calc.fitSharedDegrees"))?;
            match combined.effective_degrees_of_freedom_exact {
                gum::Dof::Finite(nu) if !combined.combined_variance.is_zero() => {
                    let ratio = variance
                        .div(&combined.combined_variance, work)
                        .map_err(at_path)?;
                    let exact = nu
                        .mul(&ratio.mul(&ratio, work).map_err(at_path)?, work)
                        .map_err(at_path)?;
                    let rounded = crate::real::rn34::round_exact(&exact, work)
                        .and_then(|value| value.to_exact(work))
                        .map_err(at_path)?;
                    gum::Dof::Finite(rounded)
                }
                _ => gum::Dof::Infinite,
            }
        } else {
            gum::Dof::Infinite
        };
        let (coverage_factor, coverage_degrees_of_freedom, expanded_uncertainty) =
            match &request.coverage {
                Some(coverage) => {
                    let (k, taken) = factors.factor(coverage, &degrees, path, work)?;
                    let expanded = k.mul(&standard, work).map_err(at_path)?;
                    (
                        Some(convert::text(&k, work).map_err(at_path)?),
                        taken,
                        Some(convert::text(&expanded, work).map_err(at_path)?),
                    )
                }
                None => (None, None, None),
            };
        Ok(Read {
            value: convert::text(&value, work).map_err(at_path)?,
            standard_uncertainty: convert::text(&standard, work).map_err(at_path)?,
            coverage_factor,
            coverage_degrees_of_freedom,
            expanded_uncertainty,
        })
    };
    let mut predictions = Vec::with_capacity(request.evaluate_at.len());
    for (index, x) in request.evaluate_at.iter().enumerate() {
        let path = match x {
            FitX::Scalar(_) => format!("input.evaluateAt[{index}]"),
            FitX::Vector(_) => format!("input.evaluateAtRegressors[{index}]"),
        };
        let basis_row =
            basis(&request.model, x, work).map_err(|error| real_error(&error, &path))?;
        let figures = read(&basis_row, &path, work)?;
        predictions.push(FitPrediction {
            at: match x {
                FitX::Scalar(value) => FitAt::Scalar(value.to_canonical_text()),
                FitX::Vector(values) => {
                    FitAt::Vector(values.iter().map(Decimal::to_canonical_text).collect())
                }
            },
            value: figures.value,
            standard_uncertainty: figures.standard_uncertainty,
            coverage_factor: figures.coverage_factor,
            coverage_degrees_of_freedom: figures.coverage_degrees_of_freedom,
            expanded_uncertainty: figures.expanded_uncertainty,
        });
    }
    let mut fitted = Vec::with_capacity(n);
    for i in 0..n {
        let figures = read(item(&phi, i)?, "input.points", work)?;
        let value = dot(item(&phi, i)?, &b, work).map_err(fail)?;
        let residual = item(&y, i)?.sub(&value, work).map_err(fail)?;
        fitted.push(FitFitted {
            value: figures.value,
            standard_uncertainty: figures.standard_uncertainty,
            residual: text(&residual, work)?,
            coverage_factor: figures.coverage_factor,
            coverage_degrees_of_freedom: figures.coverage_degrees_of_freedom,
            expanded_uncertainty: figures.expanded_uncertainty,
        });
    }
    // The fit as quantities of a later request: the observations' own parts
    // and the parameters stated by their influences (the observations and
    // the shared quantities, which the later request carries as this one
    // states them).
    let mut diagnostics = Vec::new();
    let total = n.saturating_add(p).saturating_add(m);
    let (observations, stated) = if total > MAX_QUANTITIES {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::FitQuantitiesOmitted,
            Params::new().int("points", n).int(
                "maximum",
                MAX_QUANTITIES.saturating_sub(p).saturating_sub(m),
            ),
        ));
        (None, None)
    } else {
        let observation_names: Vec<String> = (1..=n)
            .map(|index| format!("{}{index}", request.observation_prefix))
            .collect();
        let mut observations = Vec::with_capacity(n);
        for (index, point) in request.points.iter().enumerate() {
            observations.push(FitObservation {
                name: item(&observation_names, index)?.clone(),
                estimate: point.y.to_canonical_text(),
                uncertainty: Ok(point
                    .standard_uncertainty
                    .as_ref()
                    .map(Decimal::to_canonical_text)
                    .unwrap_or_default()),
                degrees_of_freedom: "Infinity".to_owned(),
            });
        }
        let mut stated = Vec::with_capacity(p);
        for k_index in 0..p {
            let mut sensitivities = Vec::with_capacity(n.saturating_add(m));
            let a_row = item(&a_matrix, k_index)?;
            for (index, name) in observation_names.iter().enumerate() {
                sensitivities.push((name.clone(), text(item(a_row, index)?, work)?));
            }
            for (a, symbol) in table.symbols.iter().enumerate() {
                sensitivities.push((symbol.clone(), text(cell(&ac, k_index, a)?, work)?));
            }
            stated.push(FitStated {
                name: item(names, k_index)?.clone(),
                estimate: item(&parameter_texts, k_index)?.clone(),
                sensitivities,
            });
        }
        (Some(observations), Some(stated))
    };
    Ok(Evaluated {
        normal_form: None,
        diagnostics,
        body: ResultBody::Fit(Box::new(FitResult {
            parameters,
            covariance: covariance_text,
            correlation,
            degrees_of_freedom: "Infinity".to_owned(),
            residual_degrees_of_freedom: u64::try_from(n.saturating_sub(p)).unwrap_or(u64::MAX),
            residual_sum_of_squares: text(&chi_squared, work)?,
            residual_standard_deviation: None,
            r_squared,
            predictions,
            fitted,
            observations,
            stated,
        })),
    })
}
