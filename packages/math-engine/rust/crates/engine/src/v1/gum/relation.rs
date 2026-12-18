//! Relationships between quantities (SPEC 4.1; PROTOCOL 4.4, 4.7).
//!
//! A relationship is a correlation coefficient r or a covariance, given for
//! a pair. Its covariance is
//!
//! - for a correlation, `r · sqrt(u_i² u_j²)`, `sqrt` being the number
//!   layer's (exact for a perfect square, RN34 otherwise);
//! - for a covariance, the value, refused (`ERR_INVALID_COVARIANCE`) when
//!   its square exceeds `u_i² u_j²` or when it is not zero while one of the
//!   variances is (the second follows from the first; both are tested).
//!
//! The matrix of correlations is then decided positive semidefinite to
//! within 10⁻³⁰ (`psd.rs`) over the quantities whose variance is not zero,
//! with the entry `r` as given, or `RN34(c / sqrt(u_i² u_j²))` for a
//! covariance `c`. That quotient is one rounding of an irrational number in
//! general; it is computed as `sign(c) · RN34(sqrt(c² / (u_i² u_j²)))`,
//! which is the same number because RN34 is odd (`RN34(−x) = −RN34(x)`)
//! and `|c| / sqrt(q) = sqrt(c²/q)`. When `c²/q` is a perfect square the
//! root is exact and is rounded once, as the definition asks.

use std::cmp::Ordering;
use std::collections::BTreeSet;

use crate::v1::real::{self, Exact, Work};

use super::error::{At, GumError, Site};
use super::psd::{self, Entry, Route, Verdict};

/// What a relationship gives.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RelationshipKind {
    Correlation,
    Covariance,
}

/// A relationship between the quantities `first` and `second` (indices).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Relationship {
    pub kind: RelationshipKind,
    pub first: usize,
    pub second: usize,
    pub value: Exact,
}

/// The covariance of a pair, `first < second`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Covariance {
    pub first: usize,
    pub second: usize,
    pub value: Exact,
    /// The relationship it came from.
    pub relationship: usize,
}

/// The validated covariances of a model.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Covariances {
    /// The number of quantities.
    pub quantities: usize,
    /// The non-zero covariances, sorted by pair.
    pub entries: Vec<Covariance>,
    /// How many relationships were declared.
    pub declared: usize,
    /// How the positive-semidefinite decision went.
    pub route: Route,
}

impl Covariances {
    /// No relationship.
    #[must_use]
    pub fn none(quantities: usize) -> Covariances {
        Covariances {
            quantities,
            entries: Vec::new(),
            declared: 0,
            route: Route::default(),
        }
    }
}

/// The structural checks a request layer makes too, in the order of
/// PROTOCOL 2.2 (5): both indices are quantities, the pair is two different
/// quantities, a correlation is within [−1, 1], the pair is new.
fn check_structure(
    n: usize,
    relationships: &[Relationship],
    work: &mut Work,
) -> Result<(), GumError> {
    let mut seen = BTreeSet::new();
    let one = Exact::one();
    let minus_one = Exact::from_i64(-1);
    for (r, rel) in relationships.iter().enumerate() {
        work.charge(1).at(Site::Relationship(r))?;
        for index in [rel.first, rel.second] {
            if index >= n {
                return Err(GumError::UnknownQuantity {
                    relationship: r,
                    index,
                });
            }
        }
        if rel.first == rel.second {
            return Err(GumError::SelfRelationship {
                relationship: r,
                quantity: rel.first,
            });
        }
        if rel.kind == RelationshipKind::Correlation {
            let site = Site::Relationship(r);
            let above = rel.value.compare(&one, work).at(site)? == Ordering::Greater;
            let below = rel.value.compare(&minus_one, work).at(site)? == Ordering::Less;
            if above || below {
                return Err(GumError::InvalidCorrelation { relationship: r });
            }
        }
        let pair = (rel.first.min(rel.second), rel.first.max(rel.second));
        if !seen.insert(pair) {
            return Err(GumError::DuplicateRelationship {
                relationship: r,
                first: pair.0,
                second: pair.1,
            });
        }
    }
    Ok(())
}

/// `RN34(c / sqrt(q))` for `q > 0`.
fn rounded_ratio(c: &Exact, q: &Exact, site: Site, work: &mut Work) -> Result<Exact, GumError> {
    if c.is_zero() {
        return Ok(Exact::zero());
    }
    let c2 = c.mul(c, work).at(site)?;
    let ratio = c2.div(q, work).at(site)?;
    let root = real::sqrt(&ratio, work).at(site)?;
    let magnitude = if root.exact {
        real::round_exact(&root.value, work)
            .at(site)?
            .to_exact(work)
            .at(site)?
    } else {
        root.value
    };
    if c.is_negative() {
        magnitude.neg(work).at(site)
    } else {
        Ok(magnitude)
    }
}

/// Validates the relationships against the variances, computes the
/// covariances, and decides the matrix of correlations.
pub fn relate(
    variances: &[Exact],
    relationships: &[Relationship],
    work: &mut Work,
) -> Result<Covariances, GumError> {
    let n = variances.len();
    check_structure(n, relationships, work)?;
    let mut entries = Vec::with_capacity(relationships.len());
    let mut matrix = Vec::with_capacity(relationships.len());
    for (r, rel) in relationships.iter().enumerate() {
        let site = Site::Relationship(r);
        let (first, second) = (rel.first.min(rel.second), rel.first.max(rel.second));
        let va = variances
            .get(first)
            .ok_or(GumError::internal("a checked index"))?;
        let vb = variances
            .get(second)
            .ok_or(GumError::internal("a checked index"))?;
        let active = !va.is_zero() && !vb.is_zero();
        let q = va.mul(vb, work).at(site)?;
        let (covariance, rho) = match rel.kind {
            RelationshipKind::Correlation => {
                if rel.value.is_zero() || !active {
                    (Exact::zero(), Exact::zero())
                } else {
                    let scale = real::sqrt(&q, work).at(site)?.value;
                    (rel.value.mul(&scale, work).at(site)?, rel.value.clone())
                }
            }
            RelationshipKind::Covariance => {
                let c = &rel.value;
                if !c.is_zero() {
                    let invalid = GumError::InvalidCovariance {
                        relationship: r,
                        first,
                        second,
                    };
                    if !active {
                        return Err(invalid);
                    }
                    let c2 = c.mul(c, work).at(site)?;
                    if c2.compare(&q, work).at(site)? == Ordering::Greater {
                        return Err(invalid);
                    }
                }
                let rho = if active {
                    rounded_ratio(c, &q, site, work)?
                } else {
                    Exact::zero()
                };
                (c.clone(), rho)
            }
        };
        if !rho.is_zero() {
            matrix.push(Entry {
                first,
                second,
                value: rho,
            });
        }
        if !covariance.is_zero() {
            entries.push(Covariance {
                first,
                second,
                value: covariance,
                relationship: r,
            });
        }
    }
    let (verdict, route) = psd::decide_with_route(n, &matrix, work)?;
    if let Verdict::Rejected { quantity } = verdict {
        return Err(GumError::CovarianceNotPsd { quantity });
    }
    let len = u64::try_from(entries.len()).unwrap_or(u64::MAX);
    let log = u64::from(usize::BITS.saturating_sub(entries.len().leading_zeros()));
    work.charge(len.saturating_mul(log.saturating_add(1)))
        .at(Site::Correlations)?;
    entries.sort_unstable_by_key(|c| (c.first, c.second));
    Ok(Covariances {
        quantities: n,
        entries,
        declared: relationships.len(),
        route,
    })
}
