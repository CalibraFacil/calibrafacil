//! `curve.fit` (PROTOCOL.md 4.8): the model, the points, where to predict,
//! the coverage of the predictions and the names of what the fit states.
//!
//! The members of `input` may come in any order, so whatever relates two of
//! them is found where `input` ends (PROTOCOL 2.2, rule 3), in this order:
//! the missing members (`model`, `points`); each point against the model
//! (`x` for a polynomial, `regressors` of the model's length for a linear
//! one, the other an unknown field), point by point; the uncertainties of
//! `y`, all or none (the first point decides); enough points for the
//! parameters; the predictions against the model; the parameter names
//! against the model and against the observations' names.

use std::collections::{BTreeMap, BTreeSet};

use crate::protocol::decimal::{Decimal, Spelling};
use crate::protocol::error::{ErrorCode, Outcome, Params, ProtocolError};
use crate::protocol::limits::{
    MAX_FIT_DEGREE, MAX_FIT_EVALUATIONS, MAX_FIT_POINTS, MAX_FIT_PREFIX_BYTES, MAX_FIT_REGRESSORS,
};
use crate::protocol::limits::{MAX_QUANTITIES, MAX_RELATIONSHIPS};
use crate::protocol::path::{field_path, index_path};
use crate::protocol::reader::Reader;
use crate::protocol::request::{
    Coverage, FitModel, FitPoint, FitRequest, FitX, Quantity, Relationship, Request, Uncertainty,
};

use super::common::{
    Budget, check_symbol, dof_rule, exclusive, open_probability, positive, required, symbol,
    variant,
};

/// A point as read, before it is checked against the model.
struct ReadPoint {
    x: Option<Decimal>,
    regressors: Option<Vec<Decimal>>,
    y: Option<Decimal>,
    weight: Option<Decimal>,
    standard_uncertainty: Option<Decimal>,
    influences: Option<BTreeMap<String, Decimal>>,
}

const FIELDS: &[&str] = &[
    "model",
    "points",
    "evaluateAt",
    "evaluateAtRegressors",
    "coverageProbability",
    "degreesOfFreedomRule",
    "coverageFactor",
    "parameterNames",
    "observationPrefix",
    "quantities",
    "relationships",
];

fn model(reader: &mut Reader<'_>) -> Outcome<FitModel> {
    let kind = variant(reader, &["polynomial", "linear"])?;
    let mut degree = None;
    let mut regressors = None;
    let mut intercept = true;
    let mut center = None;
    let fields: &'static [&'static str] = if kind == "polynomial" {
        &["kind", "degree", "intercept", "center"]
    } else {
        &["kind", "regressors", "intercept"]
    };
    reader.object(fields, |reader, name| {
        match name {
            "kind" => {
                reader.string(crate::protocol::limits::MAX_TAG_BYTES)?;
            }
            "degree" => degree = Some(reader.integer(0, MAX_FIT_DEGREE)?),
            "regressors" => {
                let count = reader.integer(1, u64::try_from(MAX_FIT_REGRESSORS).unwrap_or(0))?;
                regressors = Some(usize::try_from(count).unwrap_or(MAX_FIT_REGRESSORS));
            }
            "intercept" => intercept = reader.boolean()?,
            "center" => center = Some(reader.decimal()?),
            _ => return Err(reader.internal("decode.fitModel")),
        }
        Ok(())
    })?;
    if kind == "polynomial" {
        let degree = required(reader, degree, "degree")?;
        if degree == 0 && !intercept {
            // No parameter at all: a polynomial without an intercept starts
            // at degree 1.
            return Err(ProtocolError::new(
                ErrorCode::OutOfRange,
                field_path(&reader.current_path(), "degree"),
                Params::new()
                    .int("minimum", 1)
                    .int("maximum", usize::try_from(MAX_FIT_DEGREE).unwrap_or(0)),
            ));
        }
        Ok(FitModel::Polynomial {
            degree,
            intercept,
            center: center.unwrap_or_else(|| Decimal::zero(Spelling::Text)),
        })
    } else {
        Ok(FitModel::Linear {
            regressors: required(reader, regressors, "regressors")?,
            intercept,
        })
    }
}

fn decimals(reader: &mut Reader<'_>, maximum: usize) -> Outcome<Vec<Decimal>> {
    reader.array(maximum, |reader, _| reader.decimal())
}

fn point(reader: &mut Reader<'_>) -> Outcome<ReadPoint> {
    let mut read = ReadPoint {
        x: None,
        regressors: None,
        y: None,
        weight: None,
        standard_uncertainty: None,
        influences: None,
    };
    reader.object(
        &[
            "x",
            "regressors",
            "y",
            "weight",
            "standardUncertainty",
            "influences",
        ],
        |reader, name| {
            match name {
                "x" => read.x = Some(reader.decimal()?),
                "regressors" => read.regressors = Some(decimals(reader, MAX_FIT_REGRESSORS)?),
                "y" => read.y = Some(reader.decimal()?),
                "weight" => {
                    if read.standard_uncertainty.is_some() {
                        return Err(exclusive(reader, ["standardUncertainty", "weight"]));
                    }
                    read.weight = Some(positive(reader)?);
                }
                "standardUncertainty" => {
                    if read.weight.is_some() {
                        return Err(exclusive(reader, ["weight", "standardUncertainty"]));
                    }
                    read.standard_uncertainty = Some(positive(reader)?);
                }
                "influences" => {
                    let map = reader.map(MAX_QUANTITIES, |reader, key| {
                        check_symbol(reader, key)?;
                        reader.decimal()
                    })?;
                    if map.is_empty() {
                        return Err(
                            reader.error(ErrorCode::TooFewItems, Params::new().int("minimum", 1))
                        );
                    }
                    read.influences = Some(map);
                }
                _ => return Err(reader.internal("decode.fitPoint")),
            }
            Ok(())
        },
    )?;
    if read.y.is_none() {
        return Err(reader.missing("y"));
    }
    Ok(read)
}

fn at(base: &str, list: &str, index: usize, member: &str) -> String {
    field_path(&index_path(&field_path(base, list), index), member)
}

/// The `input` of `curve.fit`.
pub(super) fn fit(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut fitted = None;
    let mut points: Option<Vec<ReadPoint>> = None;
    let mut evaluate_at = None;
    let mut evaluate_at_regressors = None;
    let mut probability = None;
    let mut rule = None;
    let mut factor = None;
    let mut names: Option<Vec<String>> = None;
    let mut prefix = None;
    let mut quantities: BTreeMap<String, Quantity> = BTreeMap::new();
    let mut relationships: Vec<Relationship> = Vec::new();
    let mut budget = Budget::default();
    reader.object(FIELDS, |reader, name| {
        match name {
            "model" => fitted = Some(model(reader)?),
            "points" => {
                let list = reader.array(MAX_FIT_POINTS, |reader, _| point(reader))?;
                if list.len() < 2 {
                    return Err(
                        reader.error(ErrorCode::TooFewItems, Params::new().int("minimum", 2))
                    );
                }
                points = Some(list);
            }
            "evaluateAt" => evaluate_at = Some(decimals(reader, MAX_FIT_EVALUATIONS)?),
            "evaluateAtRegressors" => {
                evaluate_at_regressors = Some(reader.array(MAX_FIT_EVALUATIONS, |reader, _| {
                    decimals(reader, MAX_FIT_REGRESSORS)
                })?);
            }
            "coverageProbability" => {
                if factor.is_some() {
                    return Err(exclusive(reader, ["coverageProbability", "coverageFactor"]));
                }
                probability = Some(open_probability(reader)?);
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
            "parameterNames" => {
                let mut seen = BTreeSet::new();
                names = Some(
                    reader.array(MAX_FIT_REGRESSORS.saturating_add(1), |reader, _| {
                        let text = symbol(reader)?;
                        if !seen.insert(text.clone()) {
                            return Err(reader.error(
                                ErrorCode::DuplicateItem,
                                Params::new().text("item", text),
                            ));
                        }
                        Ok(text)
                    })?,
                );
            }
            "observationPrefix" => {
                let text = symbol(reader)?;
                if text.len() > MAX_FIT_PREFIX_BYTES {
                    return Err(reader.error(
                        ErrorCode::InvalidIdentifier,
                        Params::new()
                            .text("reason", "too_long")
                            .int("maximum", MAX_FIT_PREFIX_BYTES),
                    ));
                }
                prefix = Some(text);
            }
            "quantities" => quantities = super::model::quantities(reader, &mut budget, true)?,
            "relationships" => {
                relationships = super::common::relationships(
                    reader,
                    MAX_RELATIONSHIPS,
                    Some(super::model::RELATIONSHIP_KINDS),
                )?;
            }
            _ => return Err(reader.internal("decode.fit")),
        }
        Ok(())
    })?;
    let base = reader.current_path();
    let fitted = required(reader, fitted, "model")?;
    let read = required(reader, points, "points")?;
    let error =
        |code: ErrorCode, path: String, params: Params| ProtocolError::new(code, path, params);
    // Each point against the model.
    let mut checked = Vec::with_capacity(read.len());
    for (index, point) in read.into_iter().enumerate() {
        let x = match &fitted {
            FitModel::Polynomial { .. } => {
                if point.regressors.is_some() {
                    return Err(error(
                        ErrorCode::UnknownField,
                        at(&base, "points", index, "regressors"),
                        Params::new().text("field", "regressors"),
                    ));
                }
                match point.x {
                    Some(x) => FitX::Scalar(x),
                    None => {
                        return Err(error(
                            ErrorCode::MissingField,
                            at(&base, "points", index, "x"),
                            Params::new().text("field", "x"),
                        ));
                    }
                }
            }
            FitModel::Linear { regressors, .. } => {
                if point.x.is_some() {
                    return Err(error(
                        ErrorCode::UnknownField,
                        at(&base, "points", index, "x"),
                        Params::new().text("field", "x"),
                    ));
                }
                let Some(values) = point.regressors else {
                    return Err(error(
                        ErrorCode::MissingField,
                        at(&base, "points", index, "regressors"),
                        Params::new().text("field", "regressors"),
                    ));
                };
                length(
                    &values,
                    *regressors,
                    at(&base, "points", index, "regressors"),
                )?;
                FitX::Vector(values)
            }
        };
        checked.push(FitPoint {
            x,
            y: point.y.ok_or_else(|| reader.internal("decode.fitY"))?,
            weight: point.weight,
            standard_uncertainty: point.standard_uncertainty,
            influences: point.influences.unwrap_or_default(),
        });
    }
    // The uncertainties of y: all or none, the first point deciding.
    let weighted = checked.first().is_some_and(|point| point.weight.is_some());
    let stated = checked
        .first()
        .is_some_and(|point| point.standard_uncertainty.is_some());
    for (index, point) in checked.iter().enumerate() {
        for (name, present, wanted) in [
            ("weight", point.weight.is_some(), weighted),
            (
                "standardUncertainty",
                point.standard_uncertainty.is_some(),
                stated,
            ),
        ] {
            if present && !wanted {
                return Err(error(
                    ErrorCode::UnknownField,
                    at(&base, "points", index, name),
                    Params::new().text("field", name),
                ));
            }
            if wanted && !present {
                return Err(error(
                    ErrorCode::MissingField,
                    at(&base, "points", index, name),
                    Params::new().text("field", name),
                ));
            }
        }
    }
    // Influences belong to stated uncertainties: a point that has them
    // states its own part (SPEC 4.5).
    if !stated
        && let Some(index) = checked
            .iter()
            .position(|point| !point.influences.is_empty())
    {
        return Err(error(
            ErrorCode::MissingField,
            at(&base, "points", index, "standardUncertainty"),
            Params::new().text("field", "standardUncertainty"),
        ));
    }
    // Weights that are all exactly 1 are the unweighted fit: one input.
    if weighted
        && checked.iter().all(|point| {
            point
                .weight
                .as_ref()
                .is_some_and(|weight| weight.same_value(&one()))
        })
    {
        for point in &mut checked {
            point.weight = None;
        }
    }
    // Enough points: the parameters, and one more when the uncertainty is
    // estimated from the residuals (n − p degrees of freedom, at least 1).
    let parameters = fitted.parameters();
    let needed = parameters.saturating_add(usize::from(!stated));
    if checked.len() < needed {
        return Err(error(
            ErrorCode::TooFewItems,
            field_path(&base, "points"),
            Params::new().int("minimum", needed),
        ));
    }
    // The predictions against the model.
    let evaluate = match (&fitted, evaluate_at, evaluate_at_regressors) {
        (FitModel::Polynomial { .. }, list, None) => list
            .unwrap_or_default()
            .into_iter()
            .map(FitX::Scalar)
            .collect(),
        (FitModel::Linear { regressors, .. }, None, list) => {
            let list = list.unwrap_or_default();
            for (index, values) in list.iter().enumerate() {
                length(
                    values,
                    *regressors,
                    index_path(&field_path(&base, "evaluateAtRegressors"), index),
                )?;
            }
            list.into_iter().map(FitX::Vector).collect()
        }
        (FitModel::Polynomial { .. }, _, Some(_)) => {
            return Err(error(
                ErrorCode::UnknownField,
                field_path(&base, "evaluateAtRegressors"),
                Params::new().text("field", "evaluateAtRegressors"),
            ));
        }
        (FitModel::Linear { .. }, Some(_), _) => {
            return Err(error(
                ErrorCode::UnknownField,
                field_path(&base, "evaluateAt"),
                Params::new().text("field", "evaluateAt"),
            ));
        }
    };
    let coverage = match (probability, factor) {
        (_, Some(factor)) => Some(Coverage::Factor(factor)),
        (Some(probability), None) => Some(Coverage::Probability(
            probability,
            required(reader, rule, "degreesOfFreedomRule")?,
        )),
        (None, None) => {
            if rule.is_some() {
                return Err(error(
                    ErrorCode::MissingField,
                    field_path(&base, "coverageProbability"),
                    Params::new().text("field", "coverageProbability"),
                ));
            }
            None
        }
    };
    let prefix = prefix.unwrap_or_else(|| "y".to_owned());
    let names = match names {
        Some(names) => {
            if names.len() != parameters {
                let path = field_path(&base, "parameterNames");
                return Err(if names.len() < parameters {
                    error(
                        ErrorCode::TooFewItems,
                        path,
                        Params::new().int("minimum", parameters),
                    )
                } else {
                    error(
                        ErrorCode::CollectionTooLarge,
                        index_path(&path, parameters),
                        Params::new()
                            .int("maximum", parameters)
                            .text("scope", "array"),
                    )
                });
            }
            names
        }
        None => default_names(&fitted),
    };
    // A parameter named like an observation (`y1` beside the prefix `y`)
    // would make the stated form name one quantity twice.
    for (index, name) in names.iter().enumerate() {
        if is_observation_name(name, &prefix, checked.len()) {
            return Err(error(
                ErrorCode::DuplicateItem,
                index_path(&field_path(&base, "parameterNames"), index),
                Params::new().text("item", name.as_str()),
            ));
        }
    }
    // The shared quantities: the relationships' symbols (as a model's), then
    // each point's influences name a quantity with a source of its own, then
    // no quantity is named like an observation or a parameter.
    super::model::cross_references(reader, &quantities, &relationships)?;
    for (index, point) in checked.iter().enumerate() {
        for key in point.influences.keys() {
            let code = match quantities.get(key) {
                None => ErrorCode::UnknownSymbol,
                Some(quantity)
                    if matches!(quantity.uncertainty, Uncertainty::Influences { .. }) =>
                {
                    ErrorCode::DerivedQuantity
                }
                Some(_) => continue,
            };
            return Err(error(
                code,
                field_path(&at(&base, "points", index, "influences"), key),
                Params::new().text("symbol", key.as_str()),
            ));
        }
    }
    for symbol in quantities.keys() {
        if is_observation_name(symbol, &prefix, checked.len()) || names.contains(symbol) {
            return Err(error(
                ErrorCode::DuplicateItem,
                field_path(&field_path(&base, "quantities"), symbol),
                Params::new().text("item", symbol.as_str()),
            ));
        }
    }
    Ok(Request::CurveFit(Box::new(FitRequest {
        model: fitted,
        points: checked,
        evaluate_at: evaluate,
        coverage,
        parameter_names: names,
        observation_prefix: prefix,
        quantities,
        relationships,
    })))
}

/// A list of regressors of exactly `count` values.
fn length(values: &[Decimal], count: usize, path: String) -> Outcome<()> {
    if values.len() < count {
        return Err(ProtocolError::new(
            ErrorCode::TooFewItems,
            path,
            Params::new().int("minimum", count),
        ));
    }
    if values.len() > count {
        return Err(ProtocolError::new(
            ErrorCode::CollectionTooLarge,
            index_path(&path, count),
            Params::new().int("maximum", count).text("scope", "array"),
        ));
    }
    Ok(())
}

/// `b0`, `b1`, … by the power of each term (`b1`, … without an intercept);
/// `b0` for the intercept of a linear model and `b1`, … for its regressors.
fn default_names(model: &FitModel) -> Vec<String> {
    let (first, last) = match model {
        FitModel::Polynomial {
            degree, intercept, ..
        } => (u64::from(!*intercept), *degree),
        FitModel::Linear {
            regressors,
            intercept,
        } => (
            u64::from(!*intercept),
            u64::try_from(*regressors).unwrap_or(0),
        ),
    };
    (first..=last).map(|index| format!("b{index}")).collect()
}

/// Whether `name` is one of the observations' names, `prefix` and an index
/// from 1 to `count`.
fn is_observation_name(name: &str, prefix: &str, count: usize) -> bool {
    name.strip_prefix(prefix)
        .and_then(|digits| {
            (!digits.starts_with('0'))
                .then(|| digits.parse::<usize>().ok())
                .flatten()
        })
        .is_some_and(|index| (1..=count).contains(&index))
}

/// The decimal 1.
fn one() -> Decimal {
    Decimal::from_text("1").unwrap_or_else(|_| Decimal::zero(Spelling::Text))
}
