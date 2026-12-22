//! The statistics operations and the two uncertainty helpers.

use crate::protocol::decimal::Decimal;
use crate::protocol::error::{ErrorCode, Outcome, Params, ProtocolError};
use crate::protocol::limits::{MAX_RELATIONSHIPS, MAX_TERMS};
use crate::protocol::reader::Reader;
use crate::protocol::request::{
    CoverageFactorRequest, Dof, DominantCoverageFactorRequest, DominantDistribution,
    NormalQuantileRequest, Request, StudentTCdfRequest, StudentTQuantileRequest, TypeARequest,
    TypeBRequest, WelchSatterthwaiteRequest, WelchTerm,
};

use super::common::{
    Budget, check_symbol, dof, dof_rule, non_negative, open_probability, relationships, required,
    symbol_path,
};
use super::model::{observation_series, uncertainty};

/// `uncertainty.typeA`.
pub(super) fn type_a(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut budget = Budget::default();
    let mut observations = None;
    let mut averaged = None;
    reader.object(&["observations", "averagedReadings"], |reader, name| {
        match name {
            "observations" => observations = Some(observation_series(reader, &mut budget)?),
            "averagedReadings" => {
                averaged = Some(reader.integer(1, crate::protocol::limits::MAX_AVERAGED_READINGS)?);
            }
            _ => return Err(reader.internal("decode.typeA")),
        }
        Ok(())
    })?;
    let observations: Vec<_> = required(reader, observations, "observations")?;
    let count = u64::try_from(observations.len()).unwrap_or(u64::MAX);
    Ok(Request::UncertaintyTypeA(TypeARequest {
        observations,
        averaged_readings: averaged.filter(|readings| *readings != count),
    }))
}

/// `uncertainty.typeB`: the input is the source itself.
pub(super) fn type_b(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut budget = Budget::default();
    Ok(Request::UncertaintyTypeB(TypeBRequest {
        uncertainty: uncertainty(reader, false, &mut budget)?,
    }))
}

/// `statistics.coverageFactor`.
pub(super) fn coverage_factor(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut probability = None;
    let mut degrees_of_freedom = None;
    let mut rule = None;
    reader.object(
        &[
            "coverageProbability",
            "degreesOfFreedom",
            "degreesOfFreedomRule",
        ],
        |reader, name| {
            match name {
                "coverageProbability" => probability = Some(open_probability(reader)?),
                "degreesOfFreedom" => degrees_of_freedom = Some(dof(reader)?),
                "degreesOfFreedomRule" => rule = Some(dof_rule(reader)?),
                _ => return Err(reader.internal("decode.coverageFactor")),
            }
            Ok(())
        },
    )?;
    Ok(Request::StatisticsCoverageFactor(CoverageFactorRequest {
        coverage_probability: required(reader, probability, "coverageProbability")?,
        degrees_of_freedom: degrees_of_freedom.unwrap_or(Dof::Infinite),
        rule: required(reader, rule, "degreesOfFreedomRule")?,
    }))
}

/// `statistics.dominantCoverageFactor`.
pub(super) fn dominant_coverage_factor(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut distribution = None;
    let mut probability = None;
    let mut ratio = None;
    reader.object(
        &["distribution", "coverageProbability", "ratio"],
        |reader, name| {
            match name {
                "distribution" => {
                    let value = reader.string(crate::protocol::limits::MAX_TAG_BYTES)?;
                    let Some(shape) = DominantDistribution::from_name(&value) else {
                        return Err(reader.error(
                            ErrorCode::UnknownVariant,
                            Params::new()
                                .text("value", value)
                                .list("allowed", DominantDistribution::NAMES.iter().copied()),
                        ));
                    };
                    distribution = Some(shape);
                }
                "coverageProbability" => probability = Some(open_probability(reader)?),
                "ratio" => ratio = Some(non_negative(reader)?),
                _ => return Err(reader.internal("decode.dominantCoverageFactor")),
            }
            Ok(())
        },
    )?;
    Ok(Request::StatisticsDominantCoverageFactor(
        DominantCoverageFactorRequest {
            distribution: required(reader, distribution, "distribution")?,
            coverage_probability: required(reader, probability, "coverageProbability")?,
            ratio: required(reader, ratio, "ratio")?,
        },
    ))
}

/// `statistics.studentTQuantile`.
pub(super) fn student_t_quantile(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut probability = None;
    let mut degrees_of_freedom = None;
    reader.object(
        &["cumulativeProbability", "degreesOfFreedom"],
        |reader, name| {
            match name {
                "cumulativeProbability" => probability = Some(open_probability(reader)?),
                "degreesOfFreedom" => degrees_of_freedom = Some(dof(reader)?),
                _ => return Err(reader.internal("decode.studentTQuantile")),
            }
            Ok(())
        },
    )?;
    Ok(Request::StatisticsStudentTQuantile(
        StudentTQuantileRequest {
            cumulative_probability: required(reader, probability, "cumulativeProbability")?,
            degrees_of_freedom: required(reader, degrees_of_freedom, "degreesOfFreedom")?,
        },
    ))
}

/// `statistics.studentTCdf`.
pub(super) fn student_t_cdf(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut t = None;
    let mut degrees_of_freedom = None;
    reader.object(&["t", "degreesOfFreedom"], |reader, name| {
        match name {
            "t" => t = Some(reader.decimal()?),
            "degreesOfFreedom" => degrees_of_freedom = Some(dof(reader)?),
            _ => return Err(reader.internal("decode.studentTCdf")),
        }
        Ok(())
    })?;
    Ok(Request::StatisticsStudentTCdf(StudentTCdfRequest {
        t: required(reader, t, "t")?,
        degrees_of_freedom: required(reader, degrees_of_freedom, "degreesOfFreedom")?,
    }))
}

/// `statistics.normalQuantile`.
pub(super) fn normal_quantile(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut probability = None;
    reader.object(&["cumulativeProbability"], |reader, name| {
        match name {
            "cumulativeProbability" => probability = Some(open_probability(reader)?),
            _ => return Err(reader.internal("decode.normalQuantile")),
        }
        Ok(())
    })?;
    Ok(Request::StatisticsNormalQuantile(NormalQuantileRequest {
        cumulative_probability: required(reader, probability, "cumulativeProbability")?,
    }))
}

fn term(reader: &mut Reader<'_>) -> Outcome<WelchTerm> {
    let mut scaled: Option<Decimal> = None;
    let mut degrees_of_freedom = None;
    reader.object(
        &["scaledUncertainty", "degreesOfFreedom"],
        |reader, name| {
            match name {
                "scaledUncertainty" => scaled = Some(reader.decimal()?),
                "degreesOfFreedom" => degrees_of_freedom = Some(dof(reader)?),
                _ => return Err(reader.internal("decode.term")),
            }
            Ok(())
        },
    )?;
    Ok(WelchTerm {
        scaled_uncertainty: required(reader, scaled, "scaledUncertainty")?,
        degrees_of_freedom: degrees_of_freedom.unwrap_or(Dof::Infinite),
    })
}

/// `statistics.welchSatterthwaite`.
pub(super) fn welch_satterthwaite(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut terms = None;
    let mut correlations = Vec::new();
    reader.object(&["terms", "correlations"], |reader, name| {
        match name {
            "terms" => {
                let map = reader.map(MAX_TERMS, |reader, key| {
                    check_symbol(reader, key)?;
                    term(reader)
                })?;
                if map.is_empty() {
                    return Err(
                        reader.error(ErrorCode::TooFewItems, Params::new().int("minimum", 1))
                    );
                }
                terms = Some(map);
            }
            "correlations" => correlations = relationships(reader, MAX_RELATIONSHIPS, None)?,
            _ => return Err(reader.internal("decode.welch")),
        }
        Ok(())
    })?;
    let terms = required(reader, terms, "terms")?;
    let base = reader.current_path();
    for (index, correlation) in correlations.iter().enumerate() {
        for (which, name) in correlation.between.iter().enumerate() {
            if !terms.contains_key(name) {
                return Err(ProtocolError::new(
                    ErrorCode::UnknownSymbol,
                    symbol_path(&base, "correlations", index, which),
                    Params::new().text("symbol", name.as_str()),
                ));
            }
        }
    }
    Ok(Request::StatisticsWelchSatterthwaite(
        WelchSatterthwaiteRequest {
            terms,
            correlations,
        },
    ))
}
