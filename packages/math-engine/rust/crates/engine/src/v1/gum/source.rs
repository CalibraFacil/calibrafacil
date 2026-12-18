//! Sources of uncertainty to variances (SPEC.md 4.1; PROTOCOL.md 4.5, 4.6).
//!
//! | Source | Variance | Degrees of freedom |
//! | --- | --- | --- |
//! | standard uncertainty u | u² | given, else ∞ |
//! | Type A, x_1 … x_n | s²/n | n − 1, unless given |
//! | normal, U with k | (U/k)² | given, else ∞ |
//! | rectangular, half-width a | a²/3 | given, else ∞ |
//! | triangular | a²/6 | given, else ∞ |
//! | U-shaped | a²/2 | given, else ∞ |
//! | custom, a with divisor d | (a/d)² | given, else ∞ |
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

use crate::numeric::bigint::BigInt;
use crate::v1::real::{self, Exact, Work, int};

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

/// The bound of a rectangular, triangular, U-shaped or custom source.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Bound {
    HalfWidth(Exact),
    /// `a = (upper − lower)/2`, `upper >= lower`.
    Limits {
        lower: Exact,
        upper: Exact,
    },
}

/// A Type B source (PROTOCOL 4.5, every kind but `typeA`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum TypeBSource {
    Standard {
        standard_uncertainty: Exact,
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
}

/// The source of a quantity.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Source {
    TypeA {
        observations: Vec<Exact>,
    },
    /// Boxed: a Type B source is ten times the size of a Type A one.
    TypeB(Box<TypeBSource>),
}

impl Source {
    /// The `kind` of the source in a request.
    #[must_use]
    pub fn kind(&self) -> &'static str {
        match self {
            Source::TypeA { .. } => "typeA",
            Source::TypeB(b) => b.kind(),
        }
    }
}

impl TypeBSource {
    /// The `kind` of the source in a request.
    #[must_use]
    pub fn kind(&self) -> &'static str {
        match self {
            TypeBSource::Standard { .. } => "standard",
            TypeBSource::Normal { .. } => "normal",
            TypeBSource::Rectangular { .. } => "rectangular",
            TypeBSource::Triangular { .. } => "triangular",
            TypeBSource::UShaped { .. } => "uShaped",
            TypeBSource::Custom { .. } => "custom",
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
    /// The summary of a Type A source.
    pub type_a: Option<TypeASummary>,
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

fn half_width(bound: &Bound, site: Site, work: &mut Work) -> Result<Exact, GumError> {
    match bound {
        Bound::HalfWidth(a) => {
            require_non_negative(a, site, Field::HalfWidth)?;
            Ok(a.clone())
        }
        Bound::Limits { lower, upper } => {
            if upper.compare(lower, work).at(site)? == Ordering::Less {
                return Err(GumError::InvalidLimits { site });
            }
            let width = upper.sub(lower, work).at(site)?;
            width
                .mul(
                    &Exact::ratio(BigInt::one(), BigInt::from_u64(2), work).at(site)?,
                    work,
                )
                .at(site)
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
    let a = half_width(bound, site, work)?;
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
            let a = half_width(bound, site, work)?;
            require_positive(divisor, site, Field::Divisor)?;
            let u = a.div(divisor, work).at(site)?;
            Ok((Some(a), u.mul(&u, work).at(site)?))
        }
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
            })
        }
        Source::TypeB(b) => {
            let summary = type_b(b, site, work)?;
            Ok(Resolved {
                variance: summary.variance,
                standard_uncertainty: summary.standard_uncertainty,
                degrees_of_freedom: given.cloned().unwrap_or(Dof::Infinite),
                half_width: summary.half_width,
                type_a: None,
            })
        }
    }
}
