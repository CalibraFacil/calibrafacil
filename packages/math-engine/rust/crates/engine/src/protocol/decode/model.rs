//! `model.evaluate`: the quantities, their uncertainty sources, the
//! relationships and the coverage.

use crate::protocol::decimal::Decimal;
use crate::protocol::error::{ErrorCode, Outcome, Params};
use std::collections::BTreeMap;

use crate::protocol::limits::{
    FormulaLimits, Limit, MAX_AVERAGED_READINGS, MAX_FORMULA_BYTES, MAX_MEASURANDS,
    MAX_OBSERVATIONS, MAX_QUANTITIES, MAX_RELATIONSHIPS, MAX_SHORT_TEXT_BYTES, MAX_TEXT_BYTES,
};
use crate::protocol::path::field_path;
use crate::protocol::reader::Reader;
use crate::protocol::request::{
    Bound, Coverage, Deviation, Dof, JointOptions, JointRequest, Measurand, ModelOptions,
    ModelRequest, Quantity, QuantityMeta, Relationship, Request, Uncertainty,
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
    "trapezoidal",
    "curvilinearTrapezoid",
    "influences",
];

pub(super) const KINDS_B: &[&str] = &[
    "standard",
    "normal",
    "rectangular",
    "triangular",
    "uShaped",
    "custom",
    "trapezoidal",
    "curvilinearTrapezoid",
];

const KIND_LENGTH: usize = 64;

fn standard(reader: &mut Reader<'_>) -> Outcome<Uncertainty> {
    let mut value = None;
    reader.object(
        &["kind", "standardUncertainty", "variance"],
        |reader, name| {
            match name {
                "kind" => {
                    reader.string(KIND_LENGTH)?;
                }
                "standardUncertainty" => {
                    if value.is_some() {
                        return Err(exclusive(reader, ["standardUncertainty", "variance"]));
                    }
                    value = Some(Deviation::Root(non_negative(reader)?));
                }
                "variance" => {
                    if value.is_some() {
                        return Err(exclusive(reader, ["standardUncertainty", "variance"]));
                    }
                    value = Some(Deviation::Square(non_negative(reader)?));
                }
                _ => return Err(reader.internal("decode.standard")),
            }
            Ok(())
        },
    )?;
    match value {
        Some(deviation) => Ok(Uncertainty::Standard(deviation)),
        None => Err(reader.error(
            ErrorCode::MissingOneOf,
            Params::new().list("fields", ["standardUncertainty", "variance"]),
        )),
    }
}

/// What a Type A source states its spread by: its series, or the standard
/// deviation of one reading or its variance.
enum Spread {
    Observations(Vec<Decimal>),
    Deviation(Deviation),
}

impl Spread {
    fn member(&self) -> &'static str {
        match self {
            Spread::Observations(_) => "observations",
            Spread::Deviation(Deviation::Root(_)) => "standardDeviation",
            Spread::Deviation(Deviation::Square(_)) => "variance",
        }
    }
}

/// A Type A source (PROTOCOL 4.5): exactly one of `observations`,
/// `standardDeviation` and `variance` (the second given is
/// `ERR_EXCLUSIVE_FIELDS`, none is `ERR_MISSING_ONE_OF` where the source
/// ends), and `averagedReadings`, the readings averaged now: required with a
/// standard deviation or a variance, which say nothing of it, and with a
/// series `n` by default, resolved to absent when it is `n`.
fn type_a(reader: &mut Reader<'_>, budget: &mut Budget) -> Outcome<Uncertainty> {
    let mut spread: Option<Spread> = None;
    let mut averaged = None;
    reader.object(
        &[
            "kind",
            "observations",
            "standardDeviation",
            "variance",
            "averagedReadings",
        ],
        |reader, name| {
            if matches!(name, "observations" | "standardDeviation" | "variance")
                && let Some(first) = &spread
            {
                let first = first.member();
                return Err(reader.error(
                    ErrorCode::ExclusiveFields,
                    Params::new().list("fields", [first, name]),
                ));
            }
            match name {
                "kind" => {
                    reader.string(KIND_LENGTH)?;
                }
                "observations" => {
                    spread = Some(Spread::Observations(observation_series(reader, budget)?));
                }
                "standardDeviation" => {
                    spread = Some(Spread::Deviation(Deviation::Root(non_negative(reader)?)));
                }
                "variance" => {
                    spread = Some(Spread::Deviation(Deviation::Square(non_negative(reader)?)));
                }
                "averagedReadings" => {
                    averaged = Some(reader.integer(1, MAX_AVERAGED_READINGS)?);
                }
                _ => return Err(reader.internal("decode.typeA")),
            }
            Ok(())
        },
    )?;
    match spread {
        Some(Spread::Observations(observations)) => {
            let count = u64::try_from(observations.len()).unwrap_or(u64::MAX);
            Ok(Uncertainty::TypeA {
                observations,
                averaged_readings: averaged.filter(|readings| *readings != count),
            })
        }
        Some(Spread::Deviation(deviation)) => Ok(Uncertainty::TypeASummary {
            deviation,
            averaged_readings: required(reader, averaged, "averagedReadings")?,
        }),
        None => Err(reader.error(
            ErrorCode::MissingOneOf,
            Params::new().list("fields", ["observations", "standardDeviation", "variance"]),
        )),
    }
}

/// The `sensitivities` of an `influences` source: symbol → decimal, 1 to
/// [`MAX_QUANTITIES`] entries. Whether each symbol is an elementary quantity
/// is checked where `input` ends.
fn influences(reader: &mut Reader<'_>) -> Outcome<Uncertainty> {
    let mut sensitivities = None;
    reader.object(&["kind", "sensitivities"], |reader, name| {
        match name {
            "kind" => {
                reader.string(KIND_LENGTH)?;
            }
            "sensitivities" => {
                let map = reader.map(MAX_QUANTITIES, |reader, key| {
                    check_symbol(reader, key)?;
                    reader.decimal()
                })?;
                if map.is_empty() {
                    return Err(
                        reader.error(ErrorCode::TooFewItems, Params::new().int("minimum", 1))
                    );
                }
                sensitivities = Some(map);
            }
            _ => return Err(reader.internal("decode.influences")),
        }
        Ok(())
    })?;
    Ok(Uncertainty::Influences {
        sensitivities: required(reader, sensitivities, "sensitivities")?,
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

/// The ratio `β` of a trapezoid: a number from 0 to 1, else
/// `ERR_OUT_OF_RANGE` at the member.
fn ratio(reader: &mut Reader<'_>) -> Outcome<Decimal> {
    let value = reader.decimal()?;
    if value.is_negative() || !value.abs_at_most_one() {
        return Err(reader.error(
            ErrorCode::OutOfRange,
            Params::new().text("minimum", "0").text("maximum", "1"),
        ));
    }
    Ok(value)
}

fn bounded(reader: &mut Reader<'_>, kind: &str) -> Outcome<Uncertainty> {
    let fields: &'static [&'static str] = match kind {
        "custom" => &["kind", "halfWidth", "limits", "divisor"],
        "trapezoidal" => &["kind", "halfWidth", "limits", "beta"],
        "curvilinearTrapezoid" => &["kind", "halfWidth", "limits", "limitHalfWidth"],
        _ => &["kind", "halfWidth", "limits"],
    };
    let mut half_width = None;
    let mut limits = None;
    let mut divisor = None;
    let mut beta = None;
    let mut limit_half_width = None;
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
            "beta" => beta = Some(ratio(reader)?),
            "limitHalfWidth" => limit_half_width = Some(non_negative(reader)?),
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
        "trapezoidal" => Uncertainty::Trapezoidal {
            bound,
            beta: required(reader, beta, "beta")?,
        },
        "curvilinearTrapezoid" => {
            let d = required(reader, limit_half_width, "limitHalfWidth")?;
            // JCGM 101 6.4.3.1: the limits' own intervals a ± d and b ± d do
            // not cross, a + d ≤ b − d, that is d is at most the half-width.
            let a = bound.half_width();
            if d.cmp_value(&a).is_gt() {
                return Err(reader.error_at_member(
                    "limitHalfWidth",
                    ErrorCode::OutOfRange,
                    Params::new()
                        .text("minimum", "0")
                        .text("maximum", a.to_canonical_text()),
                ));
            }
            Uncertainty::CurvilinearTrapezoid {
                bound,
                limit_half_width: d,
            }
        }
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
        "rectangular"
        | "triangular"
        | "uShaped"
        | "custom"
        | "trapezoidal"
        | "curvilinearTrapezoid" => bounded(reader, kind),
        "influences" => influences(reader),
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

/// The members of a quantity of `model.evaluateJoint`: no explicit
/// sensitivity, which belongs to one formula and not to a table that several
/// share.
const JOINT_QUANTITY_FIELDS: &[&str] = &[
    "estimate",
    "uncertainty",
    "degreesOfFreedom",
    "unit",
    "source",
    "certificateId",
    "calibrationDate",
    "notes",
    "metadata",
];

/// A quantity (PROTOCOL 4.1). The rules found where it ends, in this order:
/// the estimate (required unless the source is a Type A series whose
/// readings are the ones averaged), the source; for an `influences` source,
/// `degreesOfFreedom` and `sensitivity` are unknown members (its degrees of
/// freedom are its influences', its sensitivity the formula's); for a Type A
/// source stated by its standard deviation or variance, the degrees of
/// freedom are required.
fn quantity(reader: &mut Reader<'_>, budget: &mut Budget, joint: bool) -> Outcome<Quantity> {
    let mut estimate = None;
    let mut source = None;
    let mut degrees_of_freedom = None;
    let mut sensitivity = None;
    let mut meta = QuantityMeta::default();
    let fields = if joint {
        JOINT_QUANTITY_FIELDS
    } else {
        QUANTITY_FIELDS
    };
    reader.object(fields, |reader, name| {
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
    let own_mean = source.as_ref().is_some_and(Uncertainty::has_own_mean);
    if estimate.is_none() && !own_mean {
        return Err(reader.missing("estimate"));
    }
    let uncertainty = required(reader, source, "uncertainty")?;
    if matches!(uncertainty, Uncertainty::Influences { .. }) {
        for (present, member) in [
            (degrees_of_freedom.is_some(), "degreesOfFreedom"),
            (sensitivity.is_some(), "sensitivity"),
        ] {
            if present {
                return Err(reader.error_at_member(
                    member,
                    ErrorCode::UnknownField,
                    Params::new().text("field", member),
                ));
            }
        }
        return Ok(Quantity {
            estimate,
            uncertainty,
            degrees_of_freedom: None,
            sensitivity: None,
            meta,
        });
    }
    // Every default is resolved here (PROTOCOL 1), so that a request that
    // spells it out is the same input: n − 1 for a Type A series (it has at
    // least two observations, so n − 1 is at least 1), infinite for every
    // other source but a Type A one stated by its standard deviation, which
    // has no default.
    let degrees_of_freedom = match (degrees_of_freedom, &uncertainty) {
        (None, Uncertainty::TypeA { observations, .. }) => {
            let count = observations.len().saturating_sub(1);
            Some(Dof::Finite(
                Decimal::from_text(&count.to_string())
                    .map_err(|_| reader.internal("decode.typeADegrees"))?,
            ))
        }
        (None, Uncertainty::TypeASummary { .. }) => {
            return Err(reader.missing("degreesOfFreedom"));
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

/// The quantities of a model: 1 to [`MAX_QUANTITIES`].
pub(super) fn quantities(
    reader: &mut Reader<'_>,
    budget: &mut Budget,
    joint: bool,
) -> Outcome<BTreeMap<String, Quantity>> {
    let map = reader.map(MAX_QUANTITIES, |reader, key| {
        check_symbol(reader, key)?;
        quantity(reader, budget, joint)
    })?;
    if map.is_empty() {
        return Err(reader.error(ErrorCode::TooFewItems, Params::new().int("minimum", 1)));
    }
    Ok(map)
}

/// The cross-references of a model's quantities, found where `input` ends
/// (PROTOCOL 2.2, rule 3), in this order: each symbol of each relationship
/// (in the order of the list) names a quantity, and one with a source of its
/// own; then each symbol of each `influences` source (quantities in budget
/// order, symbols in UTF-16 order) names a quantity, and one with a source of
/// its own.
pub(super) fn cross_references(
    reader: &Reader<'_>,
    quantities: &BTreeMap<String, Quantity>,
    relationships: &[Relationship],
) -> Outcome<()> {
    let base = reader.current_path();
    let derived = |name: &str| matches!(quantities.get(name), Some(q) if matches!(q.uncertainty, Uncertainty::Influences { .. }));
    for (index, relationship) in relationships.iter().enumerate() {
        for (which, name) in relationship.between.iter().enumerate() {
            let code = if !quantities.contains_key(name) {
                ErrorCode::UnknownSymbol
            } else if derived(name) {
                ErrorCode::DerivedQuantity
            } else {
                continue;
            };
            return Err(crate::protocol::error::ProtocolError::new(
                code,
                symbol_path(&base, "relationships", index, which),
                Params::new().text("symbol", name.as_str()),
            ));
        }
    }
    for (symbol, quantity) in quantities {
        let Uncertainty::Influences { sensitivities } = &quantity.uncertainty else {
            continue;
        };
        for name in sensitivities.keys() {
            let code = if !quantities.contains_key(name) {
                ErrorCode::UnknownSymbol
            } else if derived(name) {
                ErrorCode::DerivedQuantity
            } else {
                continue;
            };
            let path = field_path(
                &field_path(
                    &field_path(
                        &field_path(&field_path(&base, "quantities"), symbol),
                        "uncertainty",
                    ),
                    "sensitivities",
                ),
                name,
            );
            return Err(crate::protocol::error::ProtocolError::new(
                code,
                path,
                Params::new().text("symbol", name.as_str()),
            ));
        }
    }
    Ok(())
}

const MODEL_FIELDS: &[&str] = &[
    "formula",
    "quantities",
    "relationships",
    "coverageProbability",
    "degreesOfFreedomRule",
    "coverageFactor",
];

const JOINT_FIELDS: &[&str] = &[
    "quantities",
    "relationships",
    "measurands",
    "coverageProbability",
    "degreesOfFreedomRule",
    "coverageFactor",
];

pub(super) const RELATIONSHIP_KINDS: &[&str] = &["correlation", "covariance"];

/// The measurands of `model.evaluateJoint`: 1 to [`MAX_MEASURANDS`] objects
/// `{ name, formula }`. A name repeated is `ERR_DUPLICATE_ITEM` at the second
/// (found when it is read); a name that is a quantity's is the same error,
/// found where `input` ends.
fn measurands(reader: &mut Reader<'_>) -> Outcome<Vec<Measurand>> {
    let mut seen: std::collections::BTreeSet<String> = std::collections::BTreeSet::new();
    let list = reader.array(MAX_MEASURANDS, |reader, _| {
        let mut name = None;
        let mut formula = None;
        let mut probability = None;
        let mut rule = None;
        let mut factor = None;
        reader.object(
            &[
                "name",
                "formula",
                "coverageProbability",
                "degreesOfFreedomRule",
                "coverageFactor",
            ],
            |reader, member| {
                match member {
                    "name" => {
                        let text = super::common::symbol(reader)?;
                        if !seen.insert(text.clone()) {
                            return Err(reader.error(
                                ErrorCode::DuplicateItem,
                                Params::new().text("item", text),
                            ));
                        }
                        name = Some(text);
                    }
                    "formula" => formula = Some(reader.string(MAX_FORMULA_BYTES)?),
                    "coverageProbability" => {
                        if factor.is_some() {
                            return Err(exclusive(
                                reader,
                                ["coverageProbability", "coverageFactor"],
                            ));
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
                            return Err(exclusive(
                                reader,
                                ["coverageProbability", "coverageFactor"],
                            ));
                        }
                        if rule.is_some() {
                            return Err(exclusive(
                                reader,
                                ["coverageFactor", "degreesOfFreedomRule"],
                            ));
                        }
                        factor = Some(positive(reader)?);
                    }
                    _ => return Err(reader.internal("decode.measurand")),
                }
                Ok(())
            },
        )?;
        let name = required(reader, name, "name")?;
        let formula = required(reader, formula, "formula")?;
        // The measurand's own coverage, as a model's: the rule with a
        // probability (required there), refused beside a factor (where the
        // second is read); the rule alone is a missing probability.
        let coverage = match (probability, factor) {
            (_, Some(factor)) => Some(Coverage::Factor(factor)),
            (Some(probability), None) => Some(Coverage::Probability(
                probability,
                required(reader, rule, "degreesOfFreedomRule")?,
            )),
            (None, None) => {
                if rule.is_some() {
                    return Err(reader.missing("coverageProbability"));
                }
                None
            }
        };
        Ok(Measurand {
            name,
            formula,
            coverage,
        })
    })?;
    if list.is_empty() {
        return Err(reader.error(ErrorCode::TooFewItems, Params::new().int("minimum", 1)));
    }
    Ok(list)
}

/// The `input` of `model.evaluate` (`joint` false) or `model.evaluateJoint`
/// (`joint` true), with the default options.
fn model_like(reader: &mut Reader<'_>, joint: bool) -> Outcome<Request> {
    let mut budget = Budget::default();
    let mut formula = None;
    let mut measurand_list = None;
    let mut quantities = None;
    let mut relationships = Vec::new();
    let mut probability = None;
    let mut rule = None;
    let mut factor = None;
    let fields = if joint { JOINT_FIELDS } else { MODEL_FIELDS };
    reader.object(fields, |reader, name| {
        match name {
            "formula" => formula = Some(reader.string(MAX_FORMULA_BYTES)?),
            "measurands" => measurand_list = Some(measurands(reader)?),
            "quantities" => quantities = Some(self::quantities(reader, &mut budget, joint)?),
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
    let formula = if joint {
        None
    } else {
        Some(required(reader, formula, "formula")?)
    };
    let quantities = required(reader, quantities, "quantities")?;
    let measurand_list = if joint {
        required(reader, measurand_list, "measurands")?
    } else {
        Vec::new()
    };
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
    cross_references(reader, &quantities, &relationships)?;
    let base = reader.current_path();
    for (index, measurand) in measurand_list.iter().enumerate() {
        if quantities.contains_key(&measurand.name) {
            return Err(crate::protocol::error::ProtocolError::new(
                ErrorCode::DuplicateItem,
                field_path(
                    &crate::protocol::path::index_path(&field_path(&base, "measurands"), index),
                    "name",
                ),
                Params::new().text("item", measurand.name.as_str()),
            ));
        }
    }
    Ok(match formula {
        Some(formula) => Request::ModelEvaluate(Box::new(ModelRequest {
            options: ModelOptions::default(),
            formula,
            quantities,
            relationships,
            coverage,
        })),
        None => Request::ModelEvaluateJoint(Box::new(JointRequest {
            options: JointOptions::default(),
            quantities,
            relationships,
            measurands: measurand_list,
            coverage,
        })),
    })
}

/// The `input` of `model.evaluate`, with the default options.
pub(super) fn model_input(reader: &mut Reader<'_>) -> Outcome<Request> {
    model_like(reader, false)
}

/// The `input` of `model.evaluateJoint`, with the default options.
pub(super) fn joint_input(reader: &mut Reader<'_>) -> Outcome<Request> {
    model_like(reader, true)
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
