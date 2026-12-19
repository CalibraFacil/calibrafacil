//! `model.evaluate`: the quantities, their uncertainty sources, the
//! relationships and the coverage.

use crate::protocol::decimal::Decimal;
use crate::protocol::error::{ErrorCode, Outcome, Params};
use crate::protocol::limits::{
    FormulaLimits, Limit, MAX_FORMULA_BYTES, MAX_OBSERVATIONS, MAX_QUANTITIES, MAX_RELATIONSHIPS,
    MAX_SHORT_TEXT_BYTES, MAX_TEXT_BYTES,
};
use crate::protocol::reader::Reader;
use crate::protocol::request::{
    Bound, Coverage, Dof, ModelOptions, ModelRequest, Quantity, QuantityMeta, Request, Uncertainty,
};

use super::common::{
    Budget, check_symbol, dof, dof_rule, exclusive, non_negative, positive, relationships as list,
    required, symbol_path, variant,
};

pub(super) const KINDS_ALL: &[&str] = &[
    "standard",
    "typeA",
    "normal",
    "rectangular",
    "triangular",
    "uShaped",
    "custom",
];

pub(super) const KINDS_B: &[&str] = &[
    "standard",
    "normal",
    "rectangular",
    "triangular",
    "uShaped",
    "custom",
];

const KIND_LENGTH: usize = 64;

fn standard(reader: &mut Reader<'_>) -> Outcome<Uncertainty> {
    let mut value = None;
    reader.object(&["kind", "standardUncertainty"], |reader, name| {
        match name {
            "kind" => {
                reader.string(KIND_LENGTH)?;
            }
            "standardUncertainty" => value = Some(non_negative(reader)?),
            _ => return Err(reader.internal("decode.standard")),
        }
        Ok(())
    })?;
    Ok(Uncertainty::Standard {
        standard_uncertainty: required(reader, value, "standardUncertainty")?,
    })
}

fn type_a(reader: &mut Reader<'_>, budget: &mut Budget) -> Outcome<Uncertainty> {
    let mut observations = None;
    reader.object(&["kind", "observations"], |reader, name| {
        match name {
            "kind" => {
                reader.string(KIND_LENGTH)?;
            }
            "observations" => observations = Some(observation_series(reader, budget)?),
            _ => return Err(reader.internal("decode.typeA")),
        }
        Ok(())
    })?;
    Ok(Uncertainty::TypeA {
        observations: required(reader, observations, "observations")?,
    })
}

/// A series of at least two observations, each counted against the request.
pub(super) fn observation_series(
    reader: &mut Reader<'_>,
    budget: &mut Budget,
) -> Outcome<Vec<Decimal>> {
    let series = reader.array(MAX_OBSERVATIONS, |reader, _| {
        budget.take(reader)?;
        reader.decimal()
    })?;
    if series.len() < 2 {
        return Err(reader.error(ErrorCode::TooFewItems, Params::new().int("minimum", 2)));
    }
    Ok(series)
}

fn normal(reader: &mut Reader<'_>) -> Outcome<Uncertainty> {
    let mut expanded = None;
    let mut factor = None;
    reader.object(
        &["kind", "expandedUncertainty", "coverageFactor"],
        |reader, name| {
            match name {
                "kind" => {
                    reader.string(KIND_LENGTH)?;
                }
                "expandedUncertainty" => expanded = Some(non_negative(reader)?),
                "coverageFactor" => factor = Some(positive(reader)?),
                _ => return Err(reader.internal("decode.normal")),
            }
            Ok(())
        },
    )?;
    Ok(Uncertainty::Normal {
        expanded_uncertainty: required(reader, expanded, "expandedUncertainty")?,
        coverage_factor: required(reader, factor, "coverageFactor")?,
    })
}

fn limits_pair(reader: &mut Reader<'_>) -> Outcome<(Decimal, Decimal)> {
    let mut lower = None;
    let mut upper = None;
    reader.object(&["lower", "upper"], |reader, name| {
        match name {
            "lower" => lower = Some(reader.decimal()?),
            "upper" => upper = Some(reader.decimal()?),
            _ => return Err(reader.internal("decode.limits")),
        }
        Ok(())
    })?;
    let lower = required(reader, lower, "lower")?;
    let upper = required(reader, upper, "upper")?;
    if upper.cmp_value(&lower).is_lt() {
        return Err(reader.error(ErrorCode::InvalidLimits, Params::new()));
    }
    Ok((lower, upper))
}

fn bounded(reader: &mut Reader<'_>, kind: &str) -> Outcome<Uncertainty> {
    let custom = kind == "custom";
    let fields: &'static [&'static str] = if custom {
        &["kind", "halfWidth", "limits", "divisor"]
    } else {
        &["kind", "halfWidth", "limits"]
    };
    let mut half_width = None;
    let mut limits = None;
    let mut divisor = None;
    reader.object(fields, |reader, name| {
        match name {
            "kind" => {
                reader.string(KIND_LENGTH)?;
            }
            "halfWidth" => {
                if limits.is_some() {
                    return Err(exclusive(reader, ["halfWidth", "limits"]));
                }
                half_width = Some(non_negative(reader)?);
            }
            "limits" => {
                if half_width.is_some() {
                    return Err(exclusive(reader, ["halfWidth", "limits"]));
                }
                limits = Some(limits_pair(reader)?);
            }
            "divisor" => divisor = Some(positive(reader)?),
            _ => return Err(reader.internal("decode.bounded")),
        }
        Ok(())
    })?;
    let bound = match (half_width, limits) {
        (Some(half), None) => Bound::HalfWidth(half),
        (None, Some((lower, upper))) => Bound::Limits { lower, upper },
        _ => {
            return Err(reader.error(
                ErrorCode::MissingOneOf,
                Params::new().list("fields", ["halfWidth", "limits"]),
            ));
        }
    };
    Ok(match kind {
        "rectangular" => Uncertainty::Rectangular(bound),
        "triangular" => Uncertainty::Triangular(bound),
        "uShaped" => Uncertainty::UShaped(bound),
        _ => Uncertainty::Custom {
            bound,
            divisor: required(reader, divisor, "divisor")?,
        },
    })
}

/// An uncertainty source: the object that starts here, by its `kind`.
pub(super) fn uncertainty(
    reader: &mut Reader<'_>,
    allow_type_a: bool,
    budget: &mut Budget,
) -> Outcome<Uncertainty> {
    let allowed = if allow_type_a { KINDS_ALL } else { KINDS_B };
    let kind = variant(reader, allowed)?;
    match kind {
        "standard" => standard(reader),
        "typeA" => type_a(reader, budget),
        "normal" => normal(reader),
        "rectangular" | "triangular" | "uShaped" | "custom" => bounded(reader, kind),
        _ => Err(reader.internal("decode.uncertainty")),
    }
}

const QUANTITY_FIELDS: &[&str] = &[
    "estimate",
    "uncertainty",
    "degreesOfFreedom",
    "sensitivity",
    "unit",
    "source",
    "certificateId",
    "calibrationDate",
    "notes",
    "metadata",
];

fn quantity(reader: &mut Reader<'_>, budget: &mut Budget) -> Outcome<Quantity> {
    let mut estimate = None;
    let mut source = None;
    let mut degrees_of_freedom = None;
    let mut sensitivity = None;
    let mut meta = QuantityMeta::default();
    reader.object(QUANTITY_FIELDS, |reader, name| {
        match name {
            "estimate" => estimate = Some(reader.decimal()?),
            "uncertainty" => source = Some(uncertainty(reader, true, budget)?),
            "degreesOfFreedom" => degrees_of_freedom = Some(dof(reader)?),
            "sensitivity" => sensitivity = Some(reader.decimal()?),
            "unit" => meta.unit = Some(reader.string(MAX_SHORT_TEXT_BYTES)?),
            "source" => meta.source = Some(reader.string(MAX_SHORT_TEXT_BYTES)?),
            "certificateId" => meta.certificate_id = Some(reader.string(MAX_SHORT_TEXT_BYTES)?),
            "calibrationDate" => {
                meta.calibration_date = Some(reader.string(MAX_SHORT_TEXT_BYTES)?);
            }
            "notes" => meta.notes = Some(reader.string(MAX_TEXT_BYTES)?),
            "metadata" => {
                meta.metadata = reader.map(
                    crate::protocol::limits::MAX_METADATA_ENTRIES,
                    |reader, _| reader.meta_value(),
                )?;
            }
            _ => return Err(reader.internal("decode.quantity")),
        }
        Ok(())
    })?;
    let from_observations = matches!(source, Some(Uncertainty::TypeA { .. }));
    if estimate.is_none() && !from_observations {
        return Err(reader.missing("estimate"));
    }
    let uncertainty = required(reader, source, "uncertainty")?;
    // Every default is resolved here (PROTOCOL 1), so that a request that
    // spells it out is the same input: n − 1 for a Type A source (its series
    // has at least two observations, so n − 1 is at least 1), infinite for
    // every other.
    let degrees_of_freedom = match (degrees_of_freedom, &uncertainty) {
        (None, Uncertainty::TypeA { observations }) => {
            let count = observations.len().saturating_sub(1);
            Some(Dof::Finite(
                Decimal::from_text(&count.to_string())
                    .map_err(|_| reader.internal("decode.typeADegrees"))?,
            ))
        }
        (None, _) => Some(Dof::Infinite),
        (given, _) => given,
    };
    Ok(Quantity {
        estimate,
        uncertainty,
        degrees_of_freedom,
        sensitivity,
        meta,
    })
}

const MODEL_FIELDS: &[&str] = &[
    "formula",
    "quantities",
    "relationships",
    "coverageProbability",
    "degreesOfFreedomRule",
    "coverageFactor",
];

const RELATIONSHIP_KINDS: &[&str] = &["correlation", "covariance"];

/// The `input` of `model.evaluate`, with the default options.
pub(super) fn model_input(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut budget = Budget::default();
    let mut formula = None;
    let mut quantities = None;
    let mut relationships = Vec::new();
    let mut probability = None;
    let mut rule = None;
    let mut factor = None;
    reader.object(MODEL_FIELDS, |reader, name| {
        match name {
            "formula" => formula = Some(reader.string(MAX_FORMULA_BYTES)?),
            "quantities" => {
                let map = reader.map(MAX_QUANTITIES, |reader, key| {
                    check_symbol(reader, key)?;
                    quantity(reader, &mut budget)
                })?;
                if map.is_empty() {
                    return Err(
                        reader.error(ErrorCode::TooFewItems, Params::new().int("minimum", 1))
                    );
                }
                quantities = Some(map);
            }
            "relationships" => {
                relationships = list(reader, MAX_RELATIONSHIPS, Some(RELATIONSHIP_KINDS))?;
            }
            "coverageProbability" => {
                if factor.is_some() {
                    return Err(exclusive(reader, ["coverageProbability", "coverageFactor"]));
                }
                probability = Some(super::common::open_probability(reader)?);
            }
            "degreesOfFreedomRule" => {
                if factor.is_some() {
                    return Err(exclusive(
                        reader,
                        ["coverageFactor", "degreesOfFreedomRule"],
                    ));
                }
                rule = Some(dof_rule(reader)?);
            }
            "coverageFactor" => {
                if probability.is_some() {
                    return Err(exclusive(reader, ["coverageProbability", "coverageFactor"]));
                }
                if rule.is_some() {
                    return Err(exclusive(
                        reader,
                        ["coverageFactor", "degreesOfFreedomRule"],
                    ));
                }
                factor = Some(positive(reader)?);
            }
            _ => return Err(reader.internal("decode.model")),
        }
        Ok(())
    })?;
    // The rules of the end of `input` (PROTOCOL 2.2, rule 3), in their
    // order: the missing members in the order of the schema, then the
    // missing alternative, then the cross-references.
    let formula = required(reader, formula, "formula")?;
    let quantities = required(reader, quantities, "quantities")?;
    // The rule belongs to a probability (SPEC 4.3): required with one, and
    // refused with a fixed factor where the reader meets the second of the
    // two (above).
    let coverage = match (probability, factor) {
        (_, Some(factor)) => Coverage::Factor(factor),
        (Some(probability), None) => {
            Coverage::Probability(probability, required(reader, rule, "degreesOfFreedomRule")?)
        }
        (None, None) => {
            return Err(reader.error(
                ErrorCode::MissingOneOf,
                Params::new().list("fields", ["coverageProbability", "coverageFactor"]),
            ));
        }
    };
    let base = reader.current_path();
    for (index, relationship) in relationships.iter().enumerate() {
        for (which, name) in relationship.between.iter().enumerate() {
            if !quantities.contains_key(name) {
                return Err(crate::protocol::error::ProtocolError::new(
                    ErrorCode::UnknownSymbol,
                    symbol_path(&base, "relationships", index, which),
                    Params::new().text("symbol", name.as_str()),
                ));
            }
        }
    }
    Ok(Request::ModelEvaluate(Box::new(ModelRequest {
        options: ModelOptions::default(),
        formula,
        quantities,
        relationships,
        coverage,
    })))
}

/// The limits a request may name, in `options.formulaLimits`.
pub(super) fn formula_limits(reader: &mut Reader<'_>) -> Outcome<FormulaLimits> {
    let mut limits = FormulaLimits::DEFAULT;
    reader.object(&FormulaLimits::FIELDS, |reader, name| {
        let Some(limit) = Limit::from_name(name) else {
            return Err(reader.internal("decode.limits"));
        };
        let value = reader.integer(u64::from(limit.minimum()), u64::from(limit.ceiling()))?;
        limits
            .set(limit, value)
            .map_err(|_| reader.internal("decode.limits"))
    })?;
    Ok(limits)
}
