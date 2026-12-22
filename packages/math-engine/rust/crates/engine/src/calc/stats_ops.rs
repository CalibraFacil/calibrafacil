//! `uncertainty.typeA`, `uncertainty.typeB` and the five `statistics.*`
//! operations: the uncertainty and statistics layers behind the protocol.

use crate::gum::{self, Site, Term, TermCorrelation, TypeBSource};
use crate::protocol::{
    CdfResult, CoverageFactorRequest, CoverageFactorResult, Deviation, Dof, DofRule,
    DominantCoverageFactorRequest, DominantCoverageFactorResult, DominantDistribution, Evaluated,
    NormalQuantileRequest, Outcome, QuantileResult, ResultBody, StudentTCdfRequest,
    StudentTQuantileRequest, TypeARequest, TypeAResult, TypeBRequest, TypeBResult, Uncertainty,
    WelchSatterthwaiteRequest, WelchSatterthwaiteResult, field_path, index_path, internal_error,
};
use crate::real::{Exact, Work};
use crate::stats;

use super::convert;
use super::errors::{Base, below_one, gum_diagnostic, gum_error, real_error};

fn exact_at(value: &crate::protocol::Decimal, path: &str, work: &mut Work) -> Outcome<Exact> {
    convert::exact(value, work).map_err(|error| real_error(&error, path))
}

fn text_at(value: &Exact, path: &str, work: &mut Work) -> Outcome<String> {
    convert::text(value, work).map_err(|error| real_error(&error, path))
}

/// A bound as the uncertainty layer reads it: its half-width, always (the
/// fingerprint holds the half-width whichever way the bound was given). The
/// half-width of two limits is computed exactly by the request layer and can
/// be too large or too fine to be an exact value: `ERR_RESULT_RANGE` at
/// `limits`.
fn bound(value: &crate::protocol::Bound, base: &str, work: &mut Work) -> Outcome<gum::Bound> {
    let path = match value {
        crate::protocol::Bound::HalfWidth(_) => field_path(base, "halfWidth"),
        crate::protocol::Bound::Limits { .. } => field_path(base, "limits"),
    };
    let half_width = convert::computed_exact(&value.half_width(), work)
        .map_err(|error| real_error(&error, &path))?;
    Ok(gum::Bound::HalfWidth(half_width))
}

/// A source other than Type A, its fields at `base`.
pub fn type_b_source(
    uncertainty: &Uncertainty,
    base: &str,
    work: &mut Work,
) -> Outcome<TypeBSource> {
    let at = |name: &str| field_path(base, name);
    Ok(match uncertainty {
        Uncertainty::Standard(Deviation::Root(standard_uncertainty)) => TypeBSource::Standard {
            standard_uncertainty: exact_at(standard_uncertainty, &at("standardUncertainty"), work)?,
        },
        Uncertainty::Standard(Deviation::Square(variance)) => TypeBSource::StandardVariance {
            variance: exact_at(variance, &at("variance"), work)?,
        },
        Uncertainty::Normal {
            expanded_uncertainty,
            coverage_factor,
        } => TypeBSource::Normal {
            expanded_uncertainty: exact_at(expanded_uncertainty, &at("expandedUncertainty"), work)?,
            coverage_factor: exact_at(coverage_factor, &at("coverageFactor"), work)?,
        },
        Uncertainty::Rectangular(value) => TypeBSource::Rectangular {
            bound: bound(value, base, work)?,
        },
        Uncertainty::Triangular(value) => TypeBSource::Triangular {
            bound: bound(value, base, work)?,
        },
        Uncertainty::UShaped(value) => TypeBSource::UShaped {
            bound: bound(value, base, work)?,
        },
        Uncertainty::Custom {
            bound: value,
            divisor,
        } => TypeBSource::Custom {
            bound: bound(value, base, work)?,
            divisor: exact_at(divisor, &at("divisor"), work)?,
        },
        Uncertainty::Trapezoidal { bound: value, beta } => TypeBSource::Trapezoidal {
            bound: bound(value, base, work)?,
            beta: exact_at(beta, &at("beta"), work)?,
        },
        Uncertainty::CurvilinearTrapezoid {
            bound: value,
            limit_half_width,
        } => TypeBSource::CurvilinearTrapezoid {
            bound: bound(value, base, work)?,
            limit_half_width: exact_at(limit_half_width, &at("limitHalfWidth"), work)?,
        },
        Uncertainty::TypeA { .. }
        | Uncertainty::TypeASummary { .. }
        | Uncertainty::Influences { .. } => return Err(internal_error("calc.typeAasTypeB")),
    })
}

/// Observations at `base` (`input.observations`, or a quantity's).
/// The observations of a Type A source as exact values. An error of reading
/// them (the work budget) is at the `observations` field itself, `path`, as
/// is every error of their summary (PROTOCOL 6): a series is one input.
pub fn observations(
    values: &[crate::protocol::Decimal],
    path: &str,
    work: &mut Work,
) -> Outcome<Vec<Exact>> {
    values
        .iter()
        .map(|value| exact_at(value, path, work))
        .collect()
}

fn evaluated(body: ResultBody) -> Evaluated {
    Evaluated {
        normal_form: None,
        diagnostics: Vec::new(),
        body,
    }
}

/// `uncertainty.typeA`.
pub fn type_a(request: &TypeARequest, work: &mut Work) -> Outcome<Evaluated> {
    let path = "input.observations";
    let values = observations(&request.observations, path, work)?;
    let summary = gum::type_a(&values, work).map_err(|error| match &error {
        gum::GumError::Real { error, .. } => real_error(error, path),
        other => gum_error(other, Base::Source),
    })?;
    let count = u64::try_from(summary.count).map_err(|_| internal_error("calc.count"))?;
    // The mean of `m` readings now, when not the series itself: s²/m and
    // its root (SPEC 4.1).
    let (variance_of_mean, standard_uncertainty) = match request.averaged_readings {
        None => (summary.variance_of_mean, summary.standard_uncertainty),
        Some(readings) => {
            let at = |error| real_error(&error, path);
            let m = Exact::integer(crate::bigint::BigInt::from_u64(readings)).map_err(at)?;
            let variance = summary.sample_variance.div(&m, work).map_err(at)?;
            let root = crate::real::sqrt(&variance, work).map_err(at)?.value;
            (variance, root)
        }
    };
    Ok(evaluated(ResultBody::TypeA(TypeAResult {
        count,
        mean: text_at(&summary.mean, path, work)?,
        sample_variance: text_at(&summary.sample_variance, path, work)?,
        sample_standard_deviation: text_at(&summary.sample_standard_deviation, path, work)?,
        variance_of_mean: text_at(&variance_of_mean, path, work)?,
        standard_uncertainty: text_at(&standard_uncertainty, path, work)?,
        degrees_of_freedom: text_at(&summary.degrees_of_freedom, path, work)?,
    })))
}

/// `uncertainty.typeB`.
pub fn type_b(request: &TypeBRequest, work: &mut Work) -> Outcome<Evaluated> {
    let source = type_b_source(&request.uncertainty, "input", work)?;
    let summary = gum::type_b(&source, work).map_err(|error| gum_error(&error, Base::Source))?;
    let path = "input";
    let half_width = match &summary.half_width {
        Some(value) => Some(text_at(value, path, work)?),
        None => None,
    };
    Ok(evaluated(ResultBody::TypeB(TypeBResult {
        half_width,
        variance: text_at(&summary.variance, path, work)?,
        standard_uncertainty: text_at(&summary.standard_uncertainty, path, work)?,
    })))
}

/// Degrees of freedom as the statistics layer takes them: `None` is infinite.
fn nu(value: &Dof, path: &str, work: &mut Work) -> Outcome<Option<Exact>> {
    match value {
        Dof::Infinite => Ok(None),
        Dof::Finite(number) => Ok(Some(exact_at(number, path, work)?)),
    }
}

const NU: &str = "input.degreesOfFreedom";

/// `statistics.coverageFactor`.
pub fn coverage_factor(request: &CoverageFactorRequest, work: &mut Work) -> Outcome<Evaluated> {
    let path = "input.coverageProbability";
    let p = exact_at(&request.coverage_probability, path, work)?;
    let given = match nu(&request.degrees_of_freedom, NU, work)? {
        Some(value) => gum::Dof::Finite(value),
        None => gum::Dof::Infinite,
    };
    let rule = match request.rule {
        DofRule::Truncated => gum::DofRule::Truncated,
        DofRule::Fractional => gum::DofRule::Fractional,
    };
    let degrees = match gum::coverage_dof(&given, rule, work) {
        Ok(degrees) => degrees,
        Err(gum::GumError::DegreesOfFreedomBelowOne { degrees_of_freedom }) => {
            return Err(below_one(&degrees_of_freedom, work));
        }
        Err(gum::GumError::Real { error, .. }) => return Err(real_error(&error, NU)),
        Err(_) => return Err(internal_error("calc.coverageDegreesOfFreedom")),
    };
    let k = super::quantiles::coverage_factor(&p, degrees.finite(), work)
        .map_err(|error| real_error(&error, path))?;
    let coverage_degrees_of_freedom =
        convert::dof_text(&degrees, work).map_err(|error| real_error(&error, NU))?;
    Ok(evaluated(ResultBody::CoverageFactor(
        CoverageFactorResult {
            coverage_factor: text_at(&k.value, path, work)?,
            coverage_degrees_of_freedom,
        },
    )))
}

/// The statistics layer's shape of a dominant distribution.
#[must_use]
pub fn shape_of(distribution: DominantDistribution) -> stats::Shape {
    match distribution {
        DominantDistribution::Rectangular => stats::Shape::Rectangular,
        DominantDistribution::Triangular => stats::Shape::Triangular,
        DominantDistribution::UShaped => stats::Shape::UShaped,
    }
}

/// The convolution's coverage factor, the distribution's own and the
/// coverage the own factor (as written) gives under the convolution, at the
/// exact ratio `u_R/u_1` (SPEC.md 5).
pub fn dominant_figures(
    shape: stats::Shape,
    p: &Exact,
    ratio: &Exact,
    work: &mut Work,
) -> Result<(Exact, Exact, Exact), crate::real::RealError> {
    let convolution = stats::convolution_coverage_factor(shape, p, ratio, work)?.value;
    let own = stats::bounded_coverage_factor(shape, p, work)?.value;
    let coverage = stats::convolution_coverage(shape, &own, ratio, work)?.value;
    Ok((convolution, own, coverage))
}

/// `statistics.dominantCoverageFactor`.
pub fn dominant_coverage_factor(
    request: &DominantCoverageFactorRequest,
    work: &mut Work,
) -> Outcome<Evaluated> {
    let path = "input.coverageProbability";
    let p = exact_at(&request.coverage_probability, path, work)?;
    let ratio = exact_at(&request.ratio, "input.ratio", work)?;
    let (convolution, own, coverage) =
        dominant_figures(shape_of(request.distribution), &p, &ratio, work)
            .map_err(|error| real_error(&error, path))?;
    Ok(evaluated(ResultBody::DominantCoverageFactor(
        DominantCoverageFactorResult {
            convolution_coverage_factor: text_at(&convolution, path, work)?,
            distribution_coverage_factor: text_at(&own, path, work)?,
            distribution_factor_coverage: text_at(&coverage, path, work)?,
        },
    )))
}

/// `statistics.studentTQuantile`.
pub fn student_t_quantile(
    request: &StudentTQuantileRequest,
    work: &mut Work,
) -> Outcome<Evaluated> {
    let path = "input.cumulativeProbability";
    let p = exact_at(&request.cumulative_probability, path, work)?;
    let degrees = nu(&request.degrees_of_freedom, NU, work)?;
    let quantile = stats::student_t_quantile(&p, degrees.as_ref(), work)
        .map_err(|error| real_error(&error, path))?;
    Ok(evaluated(ResultBody::Quantile(QuantileResult {
        quantile: text_at(&quantile.value, path, work)?,
    })))
}

/// `statistics.studentTCdf`.
pub fn student_t_cdf(request: &StudentTCdfRequest, work: &mut Work) -> Outcome<Evaluated> {
    let path = "input.t";
    let t = exact_at(&request.t, path, work)?;
    let degrees = nu(&request.degrees_of_freedom, NU, work)?;
    let cdf = stats::student_t_cdf(&t, degrees.as_ref(), work)
        .map_err(|error| real_error(&error, path))?;
    Ok(evaluated(ResultBody::Cdf(CdfResult {
        cdf: text_at(&cdf.value, path, work)?,
    })))
}

/// `statistics.normalQuantile`.
pub fn normal_quantile(request: &NormalQuantileRequest, work: &mut Work) -> Outcome<Evaluated> {
    let path = "input.cumulativeProbability";
    let p = exact_at(&request.cumulative_probability, path, work)?;
    let quantile = stats::normal_quantile(&p, work).map_err(|error| real_error(&error, path))?;
    Ok(evaluated(ResultBody::Quantile(QuantileResult {
        quantile: text_at(&quantile.value, path, work)?,
    })))
}

/// `statistics.welchSatterthwaite`: the terms in UTF-16 order of their
/// symbols, the correlations by the terms' indices.
pub fn welch_satterthwaite(
    request: &WelchSatterthwaiteRequest,
    work: &mut Work,
) -> Outcome<Evaluated> {
    let symbols: Vec<String> = request.terms.keys().cloned().collect();
    let mut terms = Vec::with_capacity(symbols.len());
    for (symbol, term) in &request.terms {
        let base = field_path("input.terms", symbol);
        terms.push(Term {
            scaled_uncertainty: exact_at(
                &term.scaled_uncertainty,
                &field_path(&base, "scaledUncertainty"),
                work,
            )?,
            degrees_of_freedom: convert::dof(&term.degrees_of_freedom, work)
                .map_err(|error| real_error(&error, &field_path(&base, "degreesOfFreedom")))?,
        });
    }
    let position = |symbol: &str| {
        symbols
            .iter()
            .position(|known| known == symbol)
            .ok_or_else(|| internal_error("calc.termSymbol"))
    };
    let mut correlations = Vec::with_capacity(request.correlations.len());
    for (index, correlation) in request.correlations.iter().enumerate() {
        let [first, second] = &correlation.between;
        correlations.push(TermCorrelation {
            first: position(first)?,
            second: position(second)?,
            value: exact_at(
                &correlation.value,
                &field_path(&index_path("input.correlations", index), "value"),
                work,
            )?,
        });
    }
    let base = Base::Terms { symbols: &symbols };
    let result = gum::welch_satterthwaite(&terms, &correlations, work)
        .map_err(|error| gum_error(&error, base))?;
    let path = base.site(Site::Combination);
    let mut diagnostics = Vec::with_capacity(result.diagnostics.len());
    for diagnostic in &result.diagnostics {
        diagnostics.push(
            gum_diagnostic(diagnostic, &symbols, work)
                .map_err(|error| real_error(&error, &path))?,
        );
    }
    let combined_variance = text_at(&result.combined.combined_variance, &path, work)?;
    let effective = convert::dof_text(&result.combined.effective_degrees_of_freedom, work)
        .map_err(|error| real_error(&error, &path))?;
    Ok(Evaluated {
        normal_form: None,
        diagnostics,
        body: ResultBody::WelchSatterthwaite(WelchSatterthwaiteResult {
            combined_variance,
            effective_degrees_of_freedom: effective,
        }),
    })
}
