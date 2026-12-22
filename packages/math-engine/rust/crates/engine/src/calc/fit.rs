//! `curve.fit` (SPEC 4.5): least squares of a model linear in its
//! parameters, in exact rational arithmetic.
//!
//! # The fit
//!
//! With `φ(x)` the basis of the model (the powers `(x − c)^k` of a
//! polynomial, from 0 or 1 to its degree; `1` and the regressors of a
//! linear model), the points `(x_i, y_i)` and weights `w_i`, the normal
//! equations are `N b = r` with `N = Σ_i w_i φ(x_i) φ(x_i)ᵀ` and `r = Σ_i
//! w_i φ(x_i) y_i`, every entry exact. `N` is inverted exactly by
//! Gauss–Jordan elimination on fractions; a column with no pivot that is not
//! zero means `N` is singular, which is a decision of exact arithmetic, not
//! a tolerance: the points do not determine the parameters
//! (`ERR_SINGULAR_DESIGN`). There is no "ill-conditioned" refusal: the
//! exact inverse of a nearly singular `N` is the inverse, and the figures
//! are its correctly rounded values (NIST's Filip set, which defeats most
//! binary64 packages, to every certified digit).
//!
//! # The two models of the uncertainty of y
//!
//! - **Stated** (every point has a standard uncertainty `u_i`): `w_i =
//!   1/u_i²`, the covariance of the parameters is `N⁻¹` and its degrees of
//!   freedom are infinite. The residual sum of squares `Σ w_i r_i²` is the
//!   observed chi-squared, with `n − p` degrees of freedom, for a test of
//!   the model's consistency with the stated uncertainties, which the method
//!   makes (EURAMET cg-18 v4.0 C2.2; ISO/TS 28037's weighted least squares
//!   with known uncertainties). This is GUM 4.2.3's Type A only in its
//!   arithmetic: the uncertainties are not estimated from the data.
//! - **From the residuals** (no point has one; weights relative, 1 by
//!   default): `σ̂² = Σ w_i r_i²/(n − p)` estimates the variance of unit
//!   weight, the covariance is `σ̂² N⁻¹` and its degrees of freedom are `n −
//!   p` (GUM H.3, G.3.3). Ordinary least squares is this with unit weights.
//!
//! They are different models, not two options of one: the first trusts the
//! stated `u_i` and tests the fit against them, the second trusts the model
//! and estimates the scatter from it.
//!
//! # The figures
//!
//! The data are scaled to integers first (each column of the basis over its
//! own power of ten, `y` over one, the weights over a power of ten or over
//! the least common multiple of the `u_i²`), so that `N` and `r` are
//! integers up to known factors, and `N` is eliminated without a fraction:
//! fraction-free Gauss–Jordan (every division exact) turns `[N | r | I]`
//! into `[d·I | d·N⁻¹r | d·N⁻¹]`, `d = ±det N`, with no greatest common
//! divisor anywhere (on NIST's Filip set the elimination on reduced
//! fractions spends the whole work budget in them). `RSS = yᵀWy − bᵀr`
//! (exact: `(y − Φb)ᵀW(y − Φb) = yᵀWy − 2bᵀr + bᵀNb` and `Nb = r`). Every
//! figure is then a ratio of integers rounded once: each parameter,
//! covariance, residual standard deviation, R², fitted value and standard
//! uncertainty is RN34 of its exact value (a root correctly rounded once,
//! from the ratio itself), and a correlation is `N⁻¹_kl/√(N⁻¹_kk N⁻¹_ll)`,
//! where `σ̂²` cancels. R² is `1 − RSS/TSS` with the weighted total sum of
//! squares about the weighted mean (with an intercept) or about zero
//! (without one), as NIST's reference data define it.
//!
//! # The fit as quantities of a later request
//!
//! `b = A y` with `A = N⁻¹ Φᵀ W`, so the parameters are stated results of
//! the observations (SPEC 4.1): each observation is a quantity (its `y`, its
//! `u_i` or `σ̂²/w_i`, its degrees of freedom), and each parameter a quantity
//! stated by its influences, the row of `A` (written to 34 digits, as stated
//! results pass between requests). A later request that carries them
//! computes the parameters' covariance exactly from the observations, so the
//! curve enters with its correlations. With uncertainties from the
//! residuals, every observation's uncertainty comes from the one `σ̂`, with
//! `n − p` degrees of freedom: a later Welch–Satterthwaite sum that takes
//! them as independent estimates overstates ν_eff, up to `n (n − p)` for a
//! value at the centre of the data (`DIAG_FIT_SHARED_DEGREES_OF_FREEDOM`);
//! the fit's own predictions have the exact `n − p`. Not done: an ensemble
//! of quantities sharing one estimate of variance, whose contributions the
//! Welch–Satterthwaite sum would add before squaring (Willink, Metrologia 44
//! (2007) 340). The form is omitted when the observations and the
//! parameters together pass the 256 quantities of a request
//! (`DIAG_FIT_QUANTITIES_OMITTED`).
//!
//! # Not done
//!
//! Uncertainty in x (errors in variables, ISO/TS 28037's generalized
//! distance regression): the request has no member for it; a model
//! nonlinear in its parameters. Observations that share influences, and so
//! are correlated, are fitted by generalised least squares (`fit_shared`).
//!
//! # The fitted values
//!
//! At each point, `φ(x_i)ᵀb = Σ_k Z_ik G_k/(d 10^s_y)` and its variance
//! `Z_iᵀ H Z_i` times the covariance's scale, with the residual `y_i − ŷ_i`:
//! `O(n p²)` exact operations, as many as forming `N`.
//!
//! # Cost
//!
//! `O(n p²)` exact products to form `N` and `r`, `O(p³)` for the inverse and
//! `O(n p)` for the residuals and the stated form, each charged to the work
//! budget by the sizes of its operands, which grow with the digits of the
//! data and the powers of `x`.

use crate::bigint::BigInt;
use crate::gum;
use crate::protocol::{
    Coverage, Decimal, Diagnostic, DiagnosticCode, DofRule, ErrorCode, Evaluated, FitAt, FitFitted,
    FitModel, FitObservation, FitParameter, FitPrediction, FitRequest, FitResult, FitStated, FitX,
    Outcome, Params, ProtocolError, ResultBody, internal_error,
};
use crate::real::{self, Exact, RealError, Work, int};
use crate::stats;

use super::convert;
use super::errors::{below_one, real_error};

/// The quantities of a request (SPEC 10).
const MAX_QUANTITIES: usize = 256;

fn at_points(error: &RealError) -> ProtocolError {
    real_error(error, "input.points")
}

fn get<T>(slice: &[T], index: usize) -> Outcome<&T> {
    slice
        .get(index)
        .ok_or_else(|| internal_error("calc.fitIndex"))
}

/// An exact ratio of integers, its denominator positive, not reduced: the
/// figures of the fit are each rounded once from one (module documentation).
#[derive(Clone, Debug)]
struct Ratio {
    num: BigInt,
    den: BigInt,
}

impl Ratio {
    fn new(num: BigInt, den: BigInt) -> Ratio {
        if den.is_negative() {
            Ratio {
                num: num.negated(),
                den: den.negated(),
            }
        } else {
            Ratio { num, den }
        }
    }

    /// RN34 of the ratio, as text.
    fn text(&self, work: &mut Work) -> Result<String, RealError> {
        real::rn34::round_ratio(&self.num, &self.den, work)?.to_text(work)
    }

    /// RN34 of its square root (the ratio at least zero), as text.
    fn root_text(&self, work: &mut Work) -> Result<String, RealError> {
        if self.num.is_zero() {
            return Ok("0".to_owned());
        }
        real::sqrt_rn34(&self.num, &self.den, work)?.to_text(work)
    }

    /// RN34 of its square root, as an exact value.
    fn root(&self, work: &mut Work) -> Result<Exact, RealError> {
        if self.num.is_zero() {
            return Ok(Exact::zero());
        }
        real::sqrt_rn34(&self.num, &self.den, work)?.to_exact(work)
    }
}

fn mul(a: &BigInt, b: &BigInt, work: &mut Work) -> Result<BigInt, RealError> {
    int::mul(a, b, work)
}

fn power_of_ten(exponent: i64, work: &mut Work) -> Result<BigInt, RealError> {
    let exponent = usize::try_from(exponent).map_err(|_| RealError::Internal {
        what: "calc.fitScale",
    })?;
    int::pow10(exponent, work)
}

/// Decimals as integers over one power of ten: `value_i = integer_i / 10^s`,
/// `s` at least zero.
fn integers(values: &[&Decimal], work: &mut Work) -> Result<(Vec<BigInt>, i64), RealError> {
    let scale = values
        .iter()
        .map(|value| i64::from(value.exponent()))
        .min()
        .map_or(0, |lowest| lowest.saturating_neg().max(0));
    let mut out = Vec::with_capacity(values.len());
    for value in values {
        let digits = if value.is_zero() {
            BigInt::zero()
        } else {
            int::parse_digits(value.digits(), work)?
        };
        let shift = i64::from(value.exponent()).saturating_add(scale);
        let scaled = mul(&digits, &power_of_ten(shift, work)?, work)?;
        out.push(if value.is_negative() {
            scaled.negated()
        } else {
            scaled
        });
    }
    Ok((out, scale))
}

/// The design in integers: `Z` (n × p) with the basis `φ_ik = Z_ik /
/// 10^σ_k`.
struct Design {
    rows: Vec<Vec<BigInt>>,
    sigma: Vec<i64>,
}

fn design(request: &FitRequest, work: &mut Work) -> Result<Design, RealError> {
    match &request.model {
        FitModel::Polynomial {
            degree,
            intercept,
            center,
        } => {
            let mut values: Vec<&Decimal> =
                Vec::with_capacity(request.points.len().saturating_add(1));
            for point in &request.points {
                match &point.x {
                    FitX::Scalar(x) => values.push(x),
                    FitX::Vector(_) => return Err(RealError::Internal { what: "calc.fitX" }),
                }
            }
            values.push(center);
            let (scaled, s) = integers(&values, work)?;
            let (c, xs) = scaled
                .split_last()
                .ok_or(RealError::Internal { what: "calc.fitX" })?;
            let first = u64::from(!*intercept);
            let mut rows = Vec::with_capacity(xs.len());
            for x in xs {
                let t = int::sub(x, c, work)?;
                let mut row = Vec::new();
                let mut power = BigInt::one();
                for k in 0..=*degree {
                    if k >= first {
                        row.push(power.clone());
                    }
                    if k < *degree {
                        power = mul(&power, &t, work)?;
                    }
                }
                rows.push(row);
            }
            let sigma = (first..=*degree)
                .map(|k| s.saturating_mul(i64::try_from(k).unwrap_or(i64::MAX)))
                .collect();
            Ok(Design { rows, sigma })
        }
        FitModel::Linear {
            regressors,
            intercept,
        } => {
            let mut columns = Vec::with_capacity(*regressors);
            let mut sigma = Vec::with_capacity(regressors.saturating_add(1));
            if *intercept {
                sigma.push(0);
            }
            for j in 0..*regressors {
                let mut values = Vec::with_capacity(request.points.len());
                for point in &request.points {
                    match &point.x {
                        FitX::Vector(x) => {
                            values.push(x.get(j).ok_or(RealError::Internal { what: "calc.fitX" })?)
                        }
                        FitX::Scalar(_) => return Err(RealError::Internal { what: "calc.fitX" }),
                    }
                }
                let (scaled, s) = integers(&values, work)?;
                columns.push(scaled);
                sigma.push(s);
            }
            let mut rows = Vec::with_capacity(request.points.len());
            for i in 0..request.points.len() {
                let mut row = Vec::with_capacity(sigma.len());
                if *intercept {
                    row.push(BigInt::one());
                }
                for column in &columns {
                    row.push(
                        column
                            .get(i)
                            .cloned()
                            .ok_or(RealError::Internal { what: "calc.fitX" })?,
                    );
                }
                rows.push(row);
            }
            Ok(Design { rows, sigma })
        }
    }
}

/// The basis of the model at `x`, in the design's integer coordinates: `z_k
/// = φ_k(x)·10^σ_k`, as integers `a_k` over one common denominator `q`.
fn prediction_row(
    request: &FitRequest,
    sigma: &[i64],
    x: &FitX,
    work: &mut Work,
) -> Result<(Vec<BigInt>, BigInt), RealError> {
    // φ_k(x) exactly, then scaled by 10^σ_k.
    let mut values = Vec::new();
    match (&request.model, x) {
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
        (FitModel::Linear { intercept, .. }, FitX::Vector(x)) => {
            if *intercept {
                values.push(Exact::one());
            }
            for value in x {
                values.push(convert::exact(value, work)?);
            }
        }
        _ => return Err(RealError::Internal { what: "calc.fitX" }),
    }
    let mut scaled = Vec::with_capacity(values.len());
    for (value, s) in values.iter().zip(sigma) {
        scaled.push(value.mul(&Exact::integer(power_of_ten(*s, work)?)?, work)?);
    }
    // One common denominator: their least common multiple (each divides a
    // power of ten, but a reduced fraction's need not divide another's: 1/2
    // and 1/5).
    let mut q = BigInt::one();
    for value in &scaled {
        let den = value.denominator();
        let common = int::gcd(&q, den, work)?;
        q = mul(&int::div(&q, &common, work)?, den, work)?;
    }
    let mut a = Vec::with_capacity(scaled.len());
    for value in &scaled {
        let (factor, rest) = int::div_rem(&q, value.denominator(), work)?;
        if !rest.is_zero() {
            return Err(RealError::Internal {
                what: "calc.fitDenominator",
            });
        }
        a.push(mul(value.numerator(), &factor, work)?);
    }
    Ok((a, q))
}

/// The weights as integers `W'_i` and the factor `D = Dn/Dd` with `w_i =
/// W'_i / D`: unit weights (`D = 1`), relative weights over a power of ten,
/// or `1/u_i²` over the least common multiple of the `U_i²`.
fn weights(
    request: &FitRequest,
    work: &mut Work,
) -> Result<(Vec<BigInt>, BigInt, BigInt), RealError> {
    let count = request.points.len();
    if request.stated() {
        let mut values = Vec::with_capacity(count);
        for point in &request.points {
            values.push(
                point
                    .standard_uncertainty
                    .as_ref()
                    .ok_or(RealError::Internal {
                        what: "calc.fitWeight",
                    })?,
            );
        }
        let (us, s) = integers(&values, work)?;
        let mut squares = Vec::with_capacity(count);
        let mut lcm = BigInt::one();
        for u in &us {
            let square = mul(u, u, work)?;
            let common = int::gcd(&lcm, &square, work)?;
            lcm = mul(&int::div(&lcm, &common, work)?, &square, work)?;
            squares.push(square);
        }
        let mut out = Vec::with_capacity(count);
        for square in &squares {
            out.push(int::div(&lcm, square, work)?);
        }
        Ok((out, lcm, power_of_ten(s.saturating_mul(2), work)?))
    } else if request.points.iter().any(|point| point.weight.is_some()) {
        let mut values = Vec::with_capacity(count);
        for point in &request.points {
            values.push(point.weight.as_ref().ok_or(RealError::Internal {
                what: "calc.fitWeight",
            })?);
        }
        let (ws, s) = integers(&values, work)?;
        Ok((ws, power_of_ten(s, work)?, BigInt::one()))
    } else {
        Ok((vec![BigInt::one(); count], BigInt::one(), BigInt::one()))
    }
}

/// `d` and `d·M⁻¹·extra` (below).
type Eliminated = (BigInt, Vec<Vec<BigInt>>);

/// Fraction-free Gauss–Jordan elimination of the square `matrix` with the
/// columns `extra` beside it: the left becomes `d·I` and the right `d·M⁻¹·
/// extra`, every division exact (the 2 × 2 case: `[a b; c e]` gives `d = ae
/// − bc` and the adjugate `[e −b; −c a]`). A row is swapped up when its
/// pivot is zero; a column with no pivot that is not zero means `M` is
/// singular (`None`). Returns `d` and the right part.
fn eliminate(
    matrix: Vec<Vec<BigInt>>,
    extra: Vec<Vec<BigInt>>,
    work: &mut Work,
) -> Result<Option<Eliminated>, RealError> {
    let p = matrix.len();
    let mut rows: Vec<Vec<BigInt>> = matrix
        .into_iter()
        .zip(extra)
        .map(|(mut left, right)| {
            left.extend(right);
            left
        })
        .collect();
    let mut previous = BigInt::one();
    let internal = || RealError::Internal {
        what: "calc.fitEliminate",
    };
    for k in 0..p {
        let Some(pivot_row) = (k..p).find(|&row| {
            rows.get(row)
                .and_then(|line| line.get(k))
                .is_some_and(|value| !value.is_zero())
        }) else {
            return Ok(None);
        };
        rows.swap(k, pivot_row);
        let pivot_line = rows.get(k).cloned().ok_or_else(internal)?;
        let pivot = pivot_line.get(k).cloned().ok_or_else(internal)?;
        for (i, line) in rows.iter_mut().enumerate() {
            if i == k {
                continue;
            }
            let factor = line.get(k).cloned().ok_or_else(internal)?;
            for (j, entry) in line.iter_mut().enumerate() {
                if j == k {
                    continue;
                }
                let top = pivot_line.get(j).ok_or_else(internal)?;
                let numerator =
                    int::sub(&mul(&pivot, entry, work)?, &mul(&factor, top, work)?, work)?;
                let (quotient, rest) = int::div_rem(&numerator, &previous, work)?;
                if !rest.is_zero() {
                    return Err(internal());
                }
                *entry = quotient;
            }
            if let Some(entry) = line.get_mut(k) {
                *entry = BigInt::zero();
            }
        }
        previous = pivot;
    }
    let right = rows
        .into_iter()
        .map(|line| line.into_iter().skip(p).collect())
        .collect();
    Ok(Some((previous, right)))
}

fn sum_products(a: &[BigInt], b: &[BigInt], work: &mut Work) -> Result<BigInt, RealError> {
    let mut total = BigInt::zero();
    for (x, y) in a.iter().zip(b) {
        total = int::add(&total, &mul(x, y, work)?, work)?;
    }
    Ok(total)
}

/// `aᵀ H a`.
fn quadratic(h: &[Vec<BigInt>], a: &[BigInt], work: &mut Work) -> Result<BigInt, RealError> {
    let mut total = BigInt::zero();
    for (row, left) in h.iter().zip(a) {
        total = int::add(
            &total,
            &mul(left, &sum_products(row, a, work)?, work)?,
            work,
        )?;
    }
    Ok(total)
}

/// `curve.fit`.
pub fn fit(request: &FitRequest, work: &mut Work) -> Outcome<Evaluated> {
    if request.shared() {
        return super::fit_shared::fit(request, work);
    }
    let fail = |error: RealError| at_points(&error);
    let stated = request.stated();
    let count = request.points.len();
    let p = request.model.parameters();
    let Design { rows, sigma } = design(request, work).map_err(fail)?;
    let ys: Vec<&Decimal> = request.points.iter().map(|point| &point.y).collect();
    let (ys, s_y) = integers(&ys, work).map_err(fail)?;
    let (w, dn, dd) = weights(request, work).map_err(fail)?;
    // M = Zᵀ W' Z and R = Zᵀ W' Y, in integers.
    let mut normal = vec![vec![BigInt::zero(); p]; p];
    let mut rhs = vec![BigInt::zero(); p];
    for ((row, y), weight) in rows.iter().zip(&ys).zip(&w) {
        let weighted: Vec<BigInt> = row
            .iter()
            .map(|value| mul(value, weight, work))
            .collect::<Result<_, _>>()
            .map_err(fail)?;
        for k in 0..p {
            let left = get(&weighted, k)?;
            for l in k..p {
                let product = mul(left, get(row, l)?, work).map_err(fail)?;
                let slot = normal
                    .get_mut(k)
                    .and_then(|line| line.get_mut(l))
                    .ok_or_else(|| internal_error("calc.fitIndex"))?;
                *slot = int::add(slot, &product, work).map_err(fail)?;
            }
            let slot = rhs
                .get_mut(k)
                .ok_or_else(|| internal_error("calc.fitIndex"))?;
            *slot = int::add(slot, &mul(left, y, work).map_err(fail)?, work).map_err(fail)?;
        }
    }
    for k in 0..p {
        for l in 0..k {
            let mirrored = get(get(&normal, l)?, k)?.clone();
            if let Some(slot) = normal.get_mut(k).and_then(|line| line.get_mut(l)) {
                *slot = mirrored;
            }
        }
    }
    // [M | R | I] → d·I | d·M⁻¹R (= G) | d·M⁻¹ (= H).
    let extra: Vec<Vec<BigInt>> = (0..p)
        .map(|row| {
            let mut line = Vec::with_capacity(p.saturating_add(1));
            line.push(rhs.get(row).cloned().unwrap_or_else(BigInt::zero));
            line.extend((0..p).map(|column| {
                if row == column {
                    BigInt::one()
                } else {
                    BigInt::zero()
                }
            }));
            line
        })
        .collect();
    let Some((d, right)) = eliminate(normal, extra, work).map_err(fail)? else {
        return Err(ProtocolError::new(
            ErrorCode::SingularDesign,
            "input.points",
            Params::new().int("parameters", p),
        ));
    };
    let g: Vec<BigInt> = right
        .iter()
        .map(|line| line.first().cloned().unwrap_or_else(BigInt::zero))
        .collect();
    let h: Vec<Vec<BigInt>> = right
        .iter()
        .map(|line| line.iter().skip(1).cloned().collect())
        .collect();
    let ten = |exponent: i64, work: &mut Work| power_of_ten(exponent, work).map_err(fail);
    let ten_sy = ten(s_y, work)?;
    let ten_2sy = ten(s_y.saturating_mul(2), work)?;
    // The parameters: b_k = 10^σ_k G_k / (d 10^s_y).
    let names = &request.parameter_names;
    let parameter_ratio = |k: usize, work: &mut Work| -> Outcome<Ratio> {
        let num = mul(get(&g, k)?, &ten(*get(&sigma, k)?, work)?, work).map_err(fail)?;
        Ok(Ratio::new(num, mul(&d, &ten_sy, work).map_err(fail)?))
    };
    // RSS·(d·D·10^2s_y) = d·YᵀW'Y − RᵀG.
    let mut yy = BigInt::zero();
    let mut weight_sum = BigInt::zero();
    let mut weighted_y = BigInt::zero();
    for (y, weight) in ys.iter().zip(&w) {
        let wy = mul(weight, y, work).map_err(fail)?;
        yy = int::add(&yy, &mul(&wy, y, work).map_err(fail)?, work).map_err(fail)?;
        weighted_y = int::add(&weighted_y, &wy, work).map_err(fail)?;
        weight_sum = int::add(&weight_sum, weight, work).map_err(fail)?;
    }
    let rss_num = int::sub(
        &mul(&d, &yy, work).map_err(fail)?,
        &sum_products(&rhs, &g, work).map_err(fail)?,
        work,
    )
    .map_err(fail)?;
    if !(rss_num.is_zero() || (rss_num.is_negative() == d.is_negative())) {
        return Err(internal_error("calc.fitResiduals"));
    }
    let residual_dof = count.saturating_sub(p);
    let nu = BigInt::from_u64(u64::try_from(residual_dof).unwrap_or(u64::MAX));
    // RSS = rss_num·Dd/(d·Dn·10^2s_y).
    let rss = Ratio::new(
        mul(&rss_num, &dd, work).map_err(fail)?,
        mul(&mul(&d, &dn, work).map_err(fail)?, &ten_2sy, work).map_err(fail)?,
    );
    // The covariance: C_kl = 10^(σk+σl) H_kl × (Dn/(Dd d) stated;
    // rss_num/(d² 10^2s_y ν) from the residuals).
    let covariance_scale = if stated {
        Ratio::new(dn.clone(), mul(&dd, &d, work).map_err(fail)?)
    } else {
        Ratio::new(
            rss_num.clone(),
            mul(
                &mul(&mul(&d, &d, work).map_err(fail)?, &ten_2sy, work).map_err(fail)?,
                &nu,
                work,
            )
            .map_err(fail)?,
        )
    };
    let covariance_ratio = |k: usize, l: usize, work: &mut Work| -> Outcome<Ratio> {
        let scale = ten(get(&sigma, k)?.saturating_add(*get(&sigma, l)?), work)?;
        let num = mul(
            &mul(get(get(&h, k)?, l)?, &scale, work).map_err(fail)?,
            &covariance_scale.num,
            work,
        )
        .map_err(fail)?;
        Ok(Ratio::new(num, covariance_scale.den.clone()))
    };
    let mut fitted = Vec::with_capacity(p);
    let mut parameter_texts = Vec::with_capacity(p);
    for k in 0..p {
        let value = parameter_ratio(k, work)?.text(work).map_err(fail)?;
        parameter_texts.push(value.clone());
        fitted.push(FitParameter {
            name: get(names, k)?.clone(),
            value,
            standard_uncertainty: covariance_ratio(k, k, work)?
                .root_text(work)
                .map_err(fail)?,
        });
    }
    let zero_scale = covariance_scale.num.is_zero();
    let mut covariance_text = Vec::with_capacity(p);
    let mut correlation_rows = Vec::with_capacity(p);
    for k in 0..p {
        let mut row = Vec::with_capacity(p);
        let mut correlations = Vec::with_capacity(p);
        for l in 0..p {
            row.push(covariance_ratio(k, l, work)?.text(work).map_err(fail)?);
            let (kk, ll, kl) = (
                get(get(&h, k)?, k)?,
                get(get(&h, l)?, l)?,
                get(get(&h, k)?, l)?,
            );
            correlations.push(if zero_scale || kk.is_zero() || ll.is_zero() {
                None
            } else if k == l {
                Some("1".to_owned())
            } else {
                // r = sign(d)·H_kl/√(H_kk H_ll), H_kk and d of one sign.
                let root = Ratio::new(
                    mul(kl, kl, work).map_err(fail)?,
                    mul(kk, ll, work).map_err(fail)?,
                )
                .root(work)
                .map_err(fail)?;
                let negative = kl.is_negative() != d.is_negative();
                let signed = if negative {
                    root.neg(work).map_err(fail)?
                } else {
                    root
                };
                Some(convert::text(&signed, work).map_err(fail)?)
            });
        }
        covariance_text.push(row);
        correlation_rows.push(correlations);
    }
    // R² = 1 − RSS/TSS (weighted, about the weighted mean with an intercept
    // and about zero without one): the weights' factor cancels.
    let intercept = match &request.model {
        FitModel::Polynomial { intercept, .. } | FitModel::Linear { intercept, .. } => *intercept,
    };
    let r_squared = {
        let (total_num, total_den) = if intercept {
            (
                int::sub(
                    &mul(&weight_sum, &yy, work).map_err(fail)?,
                    &mul(&weighted_y, &weighted_y, work).map_err(fail)?,
                    work,
                )
                .map_err(fail)?,
                weight_sum.clone(),
            )
        } else {
            (yy.clone(), BigInt::one())
        };
        if total_num.is_zero() {
            None
        } else {
            // 1 − rss_num·total_den/(d·total_num).
            let den = mul(&d, &total_num, work).map_err(fail)?;
            let num = int::sub(&den, &mul(&rss_num, &total_den, work).map_err(fail)?, work)
                .map_err(fail)?;
            Some(Ratio::new(num, den).text(work).map_err(fail)?)
        }
    };
    let degrees = if stated {
        gum::Dof::Infinite
    } else {
        gum::Dof::Finite(Exact::integer(nu.clone()).map_err(fail)?)
    };
    let degrees_text = convert::dof_text(&degrees, work).map_err(fail)?;
    // The predictions: value = Σ a_k G_k/(q d 10^s_y); u² = aᵀHa × (Dn/(Dd
    // q² d) stated; rss_num/(q² d² 10^2s_y ν) from the residuals).
    let coverage = prediction_coverage(request.coverage.as_ref(), &degrees, work)?;
    let mut predictions = Vec::with_capacity(request.evaluate_at.len());
    for (index, x) in request.evaluate_at.iter().enumerate() {
        let path = match x {
            FitX::Scalar(_) => format!("input.evaluateAt[{index}]"),
            FitX::Vector(_) => format!("input.evaluateAtRegressors[{index}]"),
        };
        let at_path = |error: RealError| real_error(&error, &path);
        let (a, q) = prediction_row(request, &sigma, x, work).map_err(at_path)?;
        let value = Ratio::new(
            sum_products(&a, &g, work).map_err(at_path)?,
            mul(&mul(&q, &d, work).map_err(at_path)?, &ten_sy, work).map_err(at_path)?,
        );
        let quad = quadratic(&h, &a, work).map_err(at_path)?;
        let q2 = mul(&q, &q, work).map_err(at_path)?;
        let variance = Ratio::new(
            mul(&quad, &covariance_scale.num, work).map_err(at_path)?,
            mul(&q2, &covariance_scale.den, work).map_err(at_path)?,
        );
        let standard = variance.root(work).map_err(at_path)?;
        let at = match x {
            FitX::Scalar(value) => FitAt::Scalar(value.to_canonical_text()),
            FitX::Vector(values) => {
                FitAt::Vector(values.iter().map(Decimal::to_canonical_text).collect())
            }
        };
        let (coverage_factor, coverage_degrees_of_freedom, expanded_uncertainty) = match &coverage {
            Some((k, taken)) => {
                let expanded = k.mul(&standard, work).map_err(at_path)?;
                (
                    Some(convert::text(k, work).map_err(at_path)?),
                    taken.clone(),
                    Some(convert::text(&expanded, work).map_err(at_path)?),
                )
            }
            None => (None, None, None),
        };
        predictions.push(FitPrediction {
            at,
            value: value.text(work).map_err(at_path)?,
            standard_uncertainty: convert::text(&standard, work).map_err(at_path)?,
            coverage_factor,
            coverage_degrees_of_freedom,
            expanded_uncertainty,
        });
    }
    // The fitted values at the points: Σ Z_ik G_k/(d 10^s_y) and
    // ZᵀHZ × the covariance scale, the residual y_i − ŷ_i.
    let mut fitted_values = Vec::with_capacity(count);
    for (row, y) in rows.iter().zip(&ys) {
        let value_num = sum_products(row, &g, work).map_err(fail)?;
        let den = mul(&d, &ten_sy, work).map_err(fail)?;
        let residual = Ratio::new(
            int::sub(&mul(y, &d, work).map_err(fail)?, &value_num, work).map_err(fail)?,
            den.clone(),
        );
        let value = Ratio::new(value_num, den);
        let quad = quadratic(&h, row, work).map_err(fail)?;
        let variance = Ratio::new(
            mul(&quad, &covariance_scale.num, work).map_err(fail)?,
            covariance_scale.den.clone(),
        );
        let standard = variance.root(work).map_err(fail)?;
        let (coverage_factor, coverage_degrees_of_freedom, expanded_uncertainty) = match &coverage {
            Some((k, taken)) => {
                let expanded = k.mul(&standard, work).map_err(fail)?;
                (
                    Some(convert::text(k, work).map_err(fail)?),
                    taken.clone(),
                    Some(convert::text(&expanded, work).map_err(fail)?),
                )
            }
            None => (None, None, None),
        };
        fitted_values.push(FitFitted {
            value: value.text(work).map_err(fail)?,
            standard_uncertainty: convert::text(&standard, work).map_err(fail)?,
            residual: residual.text(work).map_err(fail)?,
            coverage_factor,
            coverage_degrees_of_freedom,
            expanded_uncertainty,
        });
    }
    // The fit as quantities of a later request.
    let mut diagnostics = Vec::new();
    let (observations, stated_form) = if count.saturating_add(p) > MAX_QUANTITIES {
        diagnostics.push(Diagnostic::new(
            DiagnosticCode::FitQuantitiesOmitted,
            Params::new()
                .int("points", count)
                .int("maximum", MAX_QUANTITIES.saturating_sub(p)),
        ));
        (None, None)
    } else {
        let observation_names: Vec<String> = (1..=count)
            .map(|index| format!("{}{index}", request.observation_prefix))
            .collect();
        let mut observations = Vec::with_capacity(count);
        for (index, point) in request.points.iter().enumerate() {
            let uncertainty = match &point.standard_uncertainty {
                Some(u) => Ok(u.to_canonical_text()),
                None => {
                    // σ̂²/w_i = rss_num/(d·10^2s_y·ν·W'_i).
                    let den = mul(
                        &mul(&mul(&d, &ten_2sy, work).map_err(fail)?, &nu, work).map_err(fail)?,
                        get(&w, index)?,
                        work,
                    )
                    .map_err(fail)?;
                    Err(Ratio::new(rss_num.clone(), den).text(work).map_err(fail)?)
                }
            };
            observations.push(FitObservation {
                name: get(&observation_names, index)?.clone(),
                estimate: point.y.to_canonical_text(),
                uncertainty,
                degrees_of_freedom: degrees_text.clone(),
            });
        }
        let mut stated_parameters = Vec::with_capacity(p);
        for k in 0..p {
            // A_ki = 10^σ_k W'_i Σ_l H_kl Z_il / d.
            let scale = ten(*get(&sigma, k)?, work)?;
            let line = get(&h, k)?;
            let mut sensitivities = Vec::with_capacity(count);
            for (index, (row, weight)) in rows.iter().zip(&w).enumerate() {
                let num = mul(
                    &mul(&sum_products(line, row, work).map_err(fail)?, weight, work)
                        .map_err(fail)?,
                    &scale,
                    work,
                )
                .map_err(fail)?;
                sensitivities.push((
                    get(&observation_names, index)?.clone(),
                    Ratio::new(num, d.clone()).text(work).map_err(fail)?,
                ));
            }
            stated_parameters.push(FitStated {
                name: get(names, k)?.clone(),
                estimate: get(&parameter_texts, k)?.clone(),
                sensitivities,
            });
        }
        if !stated {
            diagnostics.push(Diagnostic::new(
                DiagnosticCode::FitSharedDegreesOfFreedom,
                Params::new()
                    .int("degreesOfFreedom", residual_dof)
                    .int("observations", count),
            ));
        }
        (Some(observations), Some(stated_parameters))
    };
    Ok(Evaluated {
        normal_form: None,
        diagnostics,
        body: ResultBody::Fit(Box::new(FitResult {
            parameters: fitted,
            covariance: covariance_text,
            correlation: correlation_rows,
            degrees_of_freedom: degrees_text,
            residual_degrees_of_freedom: u64::try_from(residual_dof).unwrap_or(u64::MAX),
            residual_sum_of_squares: rss.text(work).map_err(fail)?,
            residual_standard_deviation: if stated {
                None
            } else {
                Some(
                    Ratio::new(rss.num.clone(), mul(&rss.den, &nu, work).map_err(fail)?)
                        .root_text(work)
                        .map_err(fail)?,
                )
            },
            r_squared,
            predictions,
            fitted: fitted_values,
            observations,
            stated: stated_form,
        })),
    })
}

/// The coverage factor of the predictions and the degrees of freedom it was
/// taken at (`None` for a fixed factor), from the request's coverage and the
/// fit's degrees of freedom; `None` when no coverage is asked.
fn prediction_coverage(
    coverage: Option<&Coverage>,
    degrees: &gum::Dof,
    work: &mut Work,
) -> Outcome<Option<(Exact, Option<String>)>> {
    match coverage {
        None => Ok(None),
        Some(Coverage::Factor(k)) => Ok(Some((
            convert::exact(k, work).map_err(|error| real_error(&error, "input.coverageFactor"))?,
            None,
        ))),
        Some(Coverage::Probability(probability, rule)) => {
            let path = "input.coverageProbability";
            let p = convert::exact(probability, work).map_err(|error| real_error(&error, path))?;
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
            let k = stats::coverage_factor(&p, taken.finite(), work)
                .map_err(|error| real_error(&error, path))?;
            let text = convert::dof_text(&taken, work).map_err(|error| real_error(&error, path))?;
            Ok(Some((k.value, Some(text))))
        }
    }
}
