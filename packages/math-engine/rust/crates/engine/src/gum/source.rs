//! Sources of uncertainty to variances (SPEC.md 4.1; PROTOCOL.md 4.5, 4.6).
//!
//! | Source | Variance | Degrees of freedom |
//! | --- | --- | --- |
//! | standard uncertainty u, or its square v | u², or v | given, else ∞ |
//! | Type A, x_1 … x_n | s²/n | n − 1, unless given |
//! | Type A, x_1 … x_n, mean of m readings now | s²/m | n − 1, unless given |
//! | Type A, s² of one reading stated, mean of m readings | s²/m | given (required) |
//! | normal, U with k | (U/k)² | given, else ∞ |
//! | rectangular, half-width a | a²/3 | given, else ∞ |
//! | triangular | a²/6 | given, else ∞ |
//! | U-shaped | a²/2 | given, else ∞ |
//! | custom, a with divisor d | (a/d)² | given, else ∞ |
//! | trapezoidal, a with β | a²(1 + β²)/6 | given, else ∞ |
//! | curvilinear trapezoid, a with d | a²/3 + d²/9 | given, else ∞ |
//!
//! The trapezoid is JCGM 101 6.4.4.3 with `(b − a)²/24 = a²/6` for a
//! half-width `a` (GUM 4.3.9, Eq. 9a); the curvilinear trapezoid is JCGM 101
//! 6.4.3.3, `(b − a)²/12 + d²/9 = a²/3 + d²/9`. A Type A source over `m`
//! readings now is EURAMET cg-18 7.1.1 (the standard deviation of a
//! repeatability test, divided by √N for an indication that is the mean of N
//! readings) and JCGM 101 6.4.9.6 (a pooled standard deviation `s_p` with
//! `ν_p`, for the mean of the `n` readings now: `s_p²/n`).
//!
//! Every variance is exact. The standard uncertainty is `sqrt` of the number
//! layer: the exact root when the variance is a perfect rational square,
//! RN34 of the root otherwise.
//!
//! # Type A on integers
//!
//! With `D` the least common multiple of the observations' denominators and
//! `A_i = x_i·D` (integers), `S = Σ A_i`:
//!
//! - the mean is `S / (n·D)`;
//! - `e_i = n·A_i − S = n·D·(x_i − mean)`, an integer, so
//!   `Σ (x_i − mean)² = Σ e_i² / (n·D)²` and
//!   `s² = Σ e_i² / (n²·D²·(n − 1))`, `s²/n = Σ e_i² / (n³·D²·(n − 1))`.
//!
//! Every step is an integer product or sum; the one reduction to lowest
//! terms is made when each result is built. This is the same rational as
//! `Σ (x_i − x̄)²/(n − 1)` computed fraction by fraction (each step of which
//! would take a gcd), and the deviations are formed before they are squared,
//! so observations of 10^4000 that differ by little stay small.
//!
//! Cost: `n` charged unit steps, at most `n` gcds for `D` (none when the
//! denominators are equal, as for decimals of one scale), then 2 products,
//! 2 sums and one quotient per observation, on integers of the size of
//! `n·A_i`; the sum of squares grows to `2·bits(n·A) + bits(n)`.

use std::cmp::Ordering;

use crate::bigint::BigInt;
use crate::real::{self, Exact, Work, int};

use super::error::{At, Field, GumError, Site};

/// Degrees of freedom: a positive number or infinite.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Dof {
    Finite(Exact),
    Infinite,
}

impl Dof {
    /// The number, when finite.
    #[must_use]
    pub fn finite(&self) -> Option<&Exact> {
        match self {
            Dof::Finite(x) => Some(x),
            Dof::Infinite => None,
        }
    }
}

/// The bound of a rectangular, triangular, U-shaped or custom source: its
/// half-width. Limits are turned into their half-width `(upper − lower)/2`,
/// exactly, by the request layer, which also refuses `upper < lower`
/// (`ERR_INVALID_LIMITS`): a bound and the limits that give it are one input
/// (SPEC 9), and this layer sees only the half-width.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Bound {
    HalfWidth(Exact),
}

/// A Type B source (PROTOCOL 4.5, every kind but `typeA`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum TypeBSource {
    Standard {
        standard_uncertainty: Exact,
    },
    /// A standard uncertainty given as its square.
    StandardVariance {
        variance: Exact,
    },
    Normal {
        expanded_uncertainty: Exact,
        coverage_factor: Exact,
    },
    Rectangular {
        bound: Bound,
    },
    Triangular {
        bound: Bound,
    },
    UShaped {
        bound: Bound,
    },
    Custom {
        bound: Bound,
        divisor: Exact,
    },
    /// β is in [0, 1] (the request layer checks it).
    Trapezoidal {
        bound: Bound,
        beta: Exact,
    },
    /// `limit_half_width` is in [0, a] (the request layer checks it).
    CurvilinearTrapezoid {
        bound: Bound,
        limit_half_width: Exact,
    },
}

/// What the variance of one reading of a Type A source averaged over `m`
/// readings comes from.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ReadingVariance {
    /// The sample variance s² of this series.
    Observations(Vec<Exact>),
    /// s² as stated (of an earlier or a pooled series).
    Stated(Exact),
}

/// The source of a quantity.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Source {
    TypeA {
        observations: Vec<Exact>,
    },
    /// A Type A evaluation of the mean of `averaged_readings` readings made
    /// now, whose variance of one reading is `reading` (SPEC 4.1).
    TypeAAveraged {
        reading: ReadingVariance,
        averaged_readings: u64,
    },
    /// Boxed: a Type B source is ten times the size of a Type A one.
    TypeB(Box<TypeBSource>),
}

impl Source {
    /// The `kind` of the source in a request.
    #[must_use]
    pub fn kind(&self) -> &'static str {
        match self {
            Source::TypeA { .. } | Source::TypeAAveraged { .. } => "typeA",
            Source::TypeB(b) => b.kind(),
        }
    }
}

impl TypeBSource {
    /// The `kind` of the source in a request.
    #[must_use]
    pub fn kind(&self) -> &'static str {
        match self {
            TypeBSource::Standard { .. } | TypeBSource::StandardVariance { .. } => "standard",
            TypeBSource::Normal { .. } => "normal",
            TypeBSource::Rectangular { .. } => "rectangular",
            TypeBSource::Triangular { .. } => "triangular",
            TypeBSource::UShaped { .. } => "uShaped",
            TypeBSource::Custom { .. } => "custom",
            TypeBSource::Trapezoidal { .. } => "trapezoidal",
            TypeBSource::CurvilinearTrapezoid { .. } => "curvilinearTrapezoid",
        }
    }
}

/// The result of `uncertainty.typeA` (PROTOCOL 5).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TypeASummary {
    pub count: usize,
    /// The exact mean.
    pub mean: Exact,
    /// The exact sample variance s².
    pub sample_variance: Exact,
    /// `sqrt(s²)`.
    pub sample_standard_deviation: Exact,
    /// The exact variance of the mean, s²/n.
    pub variance_of_mean: Exact,
    /// `sqrt(s²/n)`.
    pub standard_uncertainty: Exact,
    /// n − 1.
    pub degrees_of_freedom: Exact,
}

/// The result of `uncertainty.typeB` (PROTOCOL 5).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TypeBSummary {
    /// The half-width, for a source that has one (not `standard`, not
    /// `normal`).
    pub half_width: Option<Exact>,
    pub variance: Exact,
    pub standard_uncertainty: Exact,
}

/// What a source gives a quantity.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Resolved {
    pub variance: Exact,
    pub standard_uncertainty: Exact,
    pub degrees_of_freedom: Dof,
    pub half_width: Option<Exact>,
    /// The summary of a Type A source whose mean is its estimate by
    /// default (the series averaged now).
    pub type_a: Option<TypeASummary>,
    /// The kurtosis `μ₄/σ⁴` of a trapezoidal or curvilinear trapezoidal
    /// source, exact (`None` for the other sources, whose kurtosis the
    /// calculation layer knows from their kind, and for a variance of zero).
    pub kurtosis: Option<Exact>,
}

fn require_positive(x: &Exact, site: Site, field: Field) -> Result<(), GumError> {
    if x.is_positive() {
        Ok(())
    } else {
        Err(GumError::NotPositive { site, field })
    }
}

fn require_non_negative(x: &Exact, site: Site, field: Field) -> Result<(), GumError> {
    if x.is_negative() {
        Err(GumError::NegativeValue { site, field })
    } else {
        Ok(())
    }
}

/// `sqrt` of a variance: exact for a perfect square, RN34 otherwise.
pub(super) fn root(variance: &Exact, site: Site, work: &mut Work) -> Result<Exact, GumError> {
    Ok(real::sqrt(variance, work).at(site)?.value)
}

fn usize_integer(n: usize) -> BigInt {
    int::of_usize(n)
}

/// The summary of a Type A series.
pub fn type_a(
    observations: &[Exact],
    site: Site,
    work: &mut Work,
) -> Result<TypeASummary, GumError> {
    let n = observations.len();
    if n < 2 {
        return Err(GumError::TooFewObservations { site, found: n });
    }
    // D, the lcm of the denominators.
    let mut common = BigInt::one();
    for x in observations {
        work.charge(1).at(site)?;
        let den = x.denominator();
        if int::compare(den, &common, work).at(site)? == Ordering::Equal || den.is_one() {
            continue;
        }
        let g = int::gcd(&common, den, work).at(site)?;
        let reduced = int::div(&common, &g, work).at(site)?;
        common = int::mul(&reduced, den, work).at(site)?;
    }
    // A_i = num_i · (D / den_i) and S = Σ A_i.
    let mut scaled = Vec::with_capacity(n);
    let mut sum = BigInt::zero();
    for x in observations {
        let factor = int::div(&common, x.denominator(), work).at(site)?;
        let a = int::mul(x.numerator(), &factor, work).at(site)?;
        sum = int::add(&sum, &a, work).at(site)?;
        scaled.push(a);
    }
    let count = usize_integer(n);
    let n_d = int::mul(&count, &common, work).at(site)?;
    let mean = Exact::ratio(sum.clone(), n_d.clone(), work).at(site)?;
    // Σ e_i², e_i = n·A_i − S.
    let mut squares = BigInt::zero();
    for a in &scaled {
        let e = int::sub(&int::mul(&count, a, work).at(site)?, &sum, work).at(site)?;
        let e2 = int::mul(&e, &e, work).at(site)?;
        squares = int::add(&squares, &e2, work).at(site)?;
    }
    let dof = usize_integer(
        n.checked_sub(1)
            .ok_or(GumError::internal("n − 1 below zero"))?,
    );
    // (n·D)²·(n − 1) and n·(n·D)²·(n − 1).
    let n_d2 = int::mul(&n_d, &n_d, work).at(site)?;
    let den_s2 = int::mul(&n_d2, &dof, work).at(site)?;
    let den_mean = int::mul(&den_s2, &count, work).at(site)?;
    let sample_variance = Exact::ratio(squares.clone(), den_s2, work).at(site)?;
    let variance_of_mean = Exact::ratio(squares, den_mean, work).at(site)?;
    let sample_standard_deviation = root(&sample_variance, site, work)?;
    let standard_uncertainty = root(&variance_of_mean, site, work)?;
    Ok(TypeASummary {
        count: n,
        mean,
        sample_variance,
        sample_standard_deviation,
        variance_of_mean,
        standard_uncertainty,
        degrees_of_freedom: Exact::integer(dof).at(site)?,
    })
}

fn half_width(bound: &Bound, site: Site) -> Result<Exact, GumError> {
    match bound {
        Bound::HalfWidth(a) => {
            require_non_negative(a, site, Field::HalfWidth)?;
            Ok(a.clone())
        }
    }
}

/// `a² / divisor`.
fn bound_variance(
    bound: &Bound,
    divisor: u64,
    site: Site,
    work: &mut Work,
) -> Result<(Exact, Exact), GumError> {
    let a = half_width(bound, site)?;
    let a2 = a.mul(&a, work).at(site)?;
    let d = Exact::integer(BigInt::from_u64(divisor)).at(site)?;
    Ok((a.clone(), a2.div(&d, work).at(site)?))
}

/// The variance of a Type B source and its half-width.
fn type_b_variance(
    source: &TypeBSource,
    site: Site,
    work: &mut Work,
) -> Result<(Option<Exact>, Exact), GumError> {
    match source {
        TypeBSource::Standard {
            standard_uncertainty: u,
        } => {
            require_non_negative(u, site, Field::StandardUncertainty)?;
            Ok((None, u.mul(u, work).at(site)?))
        }
        TypeBSource::StandardVariance { variance } => {
            require_non_negative(variance, site, Field::Variance)?;
            Ok((None, variance.clone()))
        }
        TypeBSource::Normal {
            expanded_uncertainty,
            coverage_factor,
        } => {
            require_non_negative(expanded_uncertainty, site, Field::ExpandedUncertainty)?;
            require_positive(coverage_factor, site, Field::SourceCoverageFactor)?;
            let u = expanded_uncertainty.div(coverage_factor, work).at(site)?;
            Ok((None, u.mul(&u, work).at(site)?))
        }
        TypeBSource::Rectangular { bound } => {
            let (a, v) = bound_variance(bound, 3, site, work)?;
            Ok((Some(a), v))
        }
        TypeBSource::Triangular { bound } => {
            let (a, v) = bound_variance(bound, 6, site, work)?;
            Ok((Some(a), v))
        }
        TypeBSource::UShaped { bound } => {
            let (a, v) = bound_variance(bound, 2, site, work)?;
            Ok((Some(a), v))
        }
        TypeBSource::Custom { bound, divisor } => {
            let a = half_width(bound, site)?;
            require_positive(divisor, site, Field::Divisor)?;
            let u = a.div(divisor, work).at(site)?;
            Ok((Some(a), u.mul(&u, work).at(site)?))
        }
        TypeBSource::Trapezoidal { bound, beta } => {
            // a²(1 + β²)/6 (GUM 4.3.9, Eq. 9a; JCGM 101 6.4.4.3).
            let a = half_width(bound, site)?;
            let a2 = a.mul(&a, work).at(site)?;
            let b2 = beta.mul(beta, work).at(site)?;
            let factor = Exact::one().add(&b2, work).at(site)?;
            let six = Exact::from_i64(6);
            let v = a2.mul(&factor, work).at(site)?.div(&six, work).at(site)?;
            Ok((Some(a), v))
        }
        TypeBSource::CurvilinearTrapezoid {
            bound,
            limit_half_width: d,
        } => {
            // a²/3 + d²/9 (JCGM 101 6.4.3.3, (b − a)²/12 + d²/9).
            let a = half_width(bound, site)?;
            require_non_negative(d, site, Field::LimitHalfWidth)?;
            let a2 = a.mul(&a, work).at(site)?;
            let d2 = d.mul(d, work).at(site)?;
            let v = a2
                .div(&Exact::from_i64(3), work)
                .at(site)?
                .add(&d2.div(&Exact::from_i64(9), work).at(site)?, work)
                .at(site)?;
            Ok((Some(a), v))
        }
    }
}

/// The kurtosis `μ₄/σ⁴` of a trapezoidal or curvilinear trapezoidal source,
/// exactly; `None` for every other source and for a variance of zero.
///
/// **Trapezoid.** It is the sum of two independent rectangular variables of
/// half-widths `a₁ = a(1 + β)/2` and `a₂ = a(1 − β)/2` (GUM 4.3.9, Note 2).
/// A rectangular variable of half-width `aᵢ` has variance `aᵢ²/3`, fourth
/// moment `aᵢ⁴/5` and so fourth cumulant `aᵢ⁴/5 − 3(aᵢ²/3)² = −2aᵢ⁴/15`;
/// cumulants add, so `κ = 3 + κ₄/σ⁴ = 3 − (6/5)(a₁⁴ + a₂⁴)/(a₁² + a₂²)²`,
/// and with `a₁² + a₂² = a²(1 + β²)/2`, `a₁⁴ + a₂⁴ = a⁴(1 + 6β² + β⁴)/8`:
/// `κ = 3 − (3/5)(1 + 6β² + β⁴)/(1 + β²)²`, which is 9/5 at β = 1
/// (rectangular) and 12/5 at β = 0 (triangular).
///
/// **Curvilinear trapezoid.** JCGM 101 6.4.3.4 samples it as `x + H·U` with
/// `H` rectangular on `[a − d, a + d]` and `U` rectangular on `[−1, 1]`,
/// independent. So `σ² = E[H²]·E[U²] = (a² + d²/3)/3` (Eq. 4) and `μ₄ =
/// E[H⁴]·E[U⁴]` with `E[U⁴] = 1/5` and `E[H⁴] = ((a + d)⁵ − (a − d)⁵)/(10d)
/// = a⁴ + 2a²d² + d⁴/5`: `κ = (a⁴ + 2a²d² + d⁴/5)/(5σ⁴)`, 9/5 at d = 0.
fn kurtosis(
    source: &TypeBSource,
    variance: &Exact,
    site: Site,
    work: &mut Work,
) -> Result<Option<Exact>, GumError> {
    if variance.is_zero() {
        return Ok(None);
    }
    let int = |n: i64| Exact::from_i64(n);
    match source {
        TypeBSource::Trapezoidal { beta, .. } => {
            let b2 = beta.mul(beta, work).at(site)?;
            let b4 = b2.mul(&b2, work).at(site)?;
            let numerator = int(1)
                .add(&int(6).mul(&b2, work).at(site)?, work)
                .at(site)?
                .add(&b4, work)
                .at(site)?;
            let one_b2 = int(1).add(&b2, work).at(site)?;
            let denominator = one_b2.mul(&one_b2, work).at(site)?;
            let ratio = numerator.div(&denominator, work).at(site)?;
            let three_fifths = int(3).div(&int(5), work).at(site)?;
            let excess = three_fifths.mul(&ratio, work).at(site)?;
            Ok(Some(int(3).sub(&excess, work).at(site)?))
        }
        TypeBSource::CurvilinearTrapezoid {
            bound,
            limit_half_width: d,
        } => {
            let a = half_width(bound, site)?;
            let a2 = a.mul(&a, work).at(site)?;
            let d2 = d.mul(d, work).at(site)?;
            let fourth = a2
                .mul(&a2, work)
                .at(site)?
                .add(
                    &int(2).mul(&a2, work).at(site)?.mul(&d2, work).at(site)?,
                    work,
                )
                .at(site)?
                .add(
                    &d2.mul(&d2, work).at(site)?.div(&int(5), work).at(site)?,
                    work,
                )
                .at(site)?;
            let mu4 = fourth.div(&int(5), work).at(site)?;
            let v2 = variance.mul(variance, work).at(site)?;
            Ok(Some(mu4.div(&v2, work).at(site)?))
        }
        _ => Ok(None),
    }
}

/// `uncertainty.typeB`: the half-width when the source has one, the
/// variance and the standard uncertainty.
pub fn type_b(source: &TypeBSource, site: Site, work: &mut Work) -> Result<TypeBSummary, GumError> {
    let (half_width, variance) = type_b_variance(source, site, work)?;
    let standard_uncertainty = root(&variance, site, work)?;
    Ok(TypeBSummary {
        half_width,
        variance,
        standard_uncertainty,
    })
}

/// Checks given degrees of freedom: positive or infinite.
pub(super) fn check_dof(dof: &Dof, site: Site) -> Result<(), GumError> {
    match dof {
        Dof::Finite(x) => require_positive(x, site, Field::DegreesOfFreedom),
        Dof::Infinite => Ok(()),
    }
}

/// A source with its degrees of freedom (`None`: the source's default, n − 1
/// for Type A and infinite for every other source).
pub fn resolve_source(
    source: &Source,
    given: Option<&Dof>,
    site: Site,
    work: &mut Work,
) -> Result<Resolved, GumError> {
    if let Some(dof) = given {
        check_dof(dof, site)?;
    }
    match source {
        Source::TypeA { observations } => {
            let summary = type_a(observations, site, work)?;
            let degrees_of_freedom = given
                .cloned()
                .unwrap_or_else(|| Dof::Finite(summary.degrees_of_freedom.clone()));
            Ok(Resolved {
                variance: summary.variance_of_mean.clone(),
                standard_uncertainty: summary.standard_uncertainty.clone(),
                degrees_of_freedom,
                half_width: None,
                type_a: Some(summary),
                kurtosis: None,
            })
        }
        Source::TypeAAveraged {
            reading,
            averaged_readings,
        } => {
            let (one, default_dof) = match reading {
                ReadingVariance::Observations(observations) => {
                    let summary = type_a(observations, site, work)?;
                    (summary.sample_variance, Some(summary.degrees_of_freedom))
                }
                ReadingVariance::Stated(variance) => {
                    require_non_negative(variance, site, Field::Variance)?;
                    (variance.clone(), None)
                }
            };
            if *averaged_readings == 0 {
                return Err(GumError::NotPositive {
                    site,
                    field: Field::AveragedReadings,
                });
            }
            let m = Exact::integer(BigInt::from_u64(*averaged_readings)).at(site)?;
            let variance = one.div(&m, work).at(site)?;
            let degrees_of_freedom = match (given, default_dof) {
                (Some(dof), _) => dof.clone(),
                (None, Some(dof)) => Dof::Finite(dof),
                (None, None) => {
                    return Err(GumError::internal(
                        "a stated Type A variance without its degrees of freedom",
                    ));
                }
            };
            let standard_uncertainty = root(&variance, site, work)?;
            Ok(Resolved {
                variance,
                standard_uncertainty,
                degrees_of_freedom,
                half_width: None,
                type_a: None,
                kurtosis: None,
            })
        }
        Source::TypeB(b) => {
            let summary = type_b(b, site, work)?;
            let kurtosis = kurtosis(b, &summary.variance, site, work)?;
            Ok(Resolved {
                variance: summary.variance,
                standard_uncertainty: summary.standard_uncertainty,
                degrees_of_freedom: given.cloned().unwrap_or(Dof::Infinite),
                half_width: summary.half_width,
                type_a: None,
                kurtosis,
            })
        }
    }
}
