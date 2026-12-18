//! `formula.evaluateSteps`: the values of a worksheet and its named steps.
//!
//! Every name is read once: a value's name and a step's name are one
//! namespace, and the name that repeats one before it in document order is
//! `ERR_DUPLICATE_ITEM` at its own token, whichever of `values` and `steps`
//! comes first.

use std::collections::{BTreeMap, BTreeSet};

use crate::v1::protocol::decimal::Decimal;
use crate::v1::protocol::error::{ErrorCode, Outcome, Params};
use crate::v1::protocol::limits::{FormulaLimits, MAX_FORMULA_BYTES, MAX_STEP_VALUES, MAX_STEPS};
use crate::v1::protocol::reader::Reader;
use crate::v1::protocol::request::{FormulaEvaluateStepsRequest, Request, Step};

use super::common::{check_symbol, required, symbol};

fn duplicate(reader: &Reader<'_>, name: &str) -> crate::v1::protocol::error::ProtocolError {
    reader.error(ErrorCode::DuplicateItem, Params::new().text("item", name))
}

fn step(
    reader: &mut Reader<'_>,
    values: Option<&BTreeMap<String, Decimal>>,
    names: &mut BTreeSet<String>,
) -> Outcome<Step> {
    let mut name = None;
    let mut formula = None;
    reader.object(&["name", "formula"], |reader, member| {
        match member {
            "name" => {
                let text = symbol(reader)?;
                if names.contains(&text) || values.is_some_and(|map| map.contains_key(&text)) {
                    return Err(duplicate(reader, &text));
                }
                names.insert(text.clone());
                name = Some(text);
            }
            "formula" => formula = Some(reader.string(MAX_FORMULA_BYTES)?),
            _ => return Err(reader.internal("decode.step")),
        }
        Ok(())
    })?;
    Ok(Step {
        name: required(reader, name, "name")?,
        formula: required(reader, formula, "formula")?,
    })
}

/// The `input` of `formula.evaluateSteps`, with the default limits.
pub(super) fn formula_evaluate_steps(reader: &mut Reader<'_>) -> Outcome<Request> {
    let mut values: Option<BTreeMap<String, Decimal>> = None;
    let mut steps: Option<Vec<Step>> = None;
    let mut names: BTreeSet<String> = BTreeSet::new();
    reader.object(&["values", "steps"], |reader, member| {
        match member {
            "values" => {
                let map = reader.map(MAX_STEP_VALUES, |reader, key| {
                    check_symbol(reader, key)?;
                    if names.contains(key) {
                        return Err(duplicate(reader, key));
                    }
                    reader.decimal()
                })?;
                values = Some(map);
            }
            "steps" => {
                let list = reader.array(MAX_STEPS, |reader, _| {
                    step(reader, values.as_ref(), &mut names)
                })?;
                if list.is_empty() {
                    return Err(
                        reader.error(ErrorCode::TooFewItems, Params::new().int("minimum", 1))
                    );
                }
                steps = Some(list);
            }
            _ => return Err(reader.internal("decode.formulaEvaluateSteps")),
        }
        Ok(())
    })?;
    Ok(Request::FormulaEvaluateSteps(FormulaEvaluateStepsRequest {
        limits: FormulaLimits::DEFAULT,
        values: required(reader, values, "values")?,
        steps: required(reader, steps, "steps")?,
    }))
}
