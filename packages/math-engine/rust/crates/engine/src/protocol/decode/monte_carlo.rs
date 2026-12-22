//! The rules of a Monte Carlo run that relate its options to the model
//! (PROTOCOL.md 4.4). They need no calculation, so they are the reader's; each
//! relates members of `options` and `input`, so each is found where the
//! request object ends and ranks there (PROTOCOL.md 2.2, rule 3), in this
//! order:
//!
//! 1. the run's probability: required when the model fixes its coverage
//!    factor (`ERR_MISSING_FIELD` at `options.monteCarlo.coverageProbability`),
//!    refused when the model states one (`ERR_EXCLUSIVE_FIELDS` at
//!    `options.monteCarlo.coverageProbability`, whatever the order of `input`
//!    and `options`);
//! 2. the probability the run uses (the model's, or the run's own) holds at
//!    most [`MC_MAX_DECIMAL_PLACES`] decimal places (`ERR_INVALID_PROBABILITY`,
//!    `reason: "precision"`, at that probability): the run holds it as a ratio
//!    of 64-bit integers. The run's own probability is checked where it is
//!    read, as a fault of its token;
//! 3. the trials: a fixed run has at least the trials for which the coverage
//!    interval exists, M > 1/(2(1 − p)) (JCGM 101 7.7.2: q + 1 ≤ M with
//!    q = ⌊pM + ½⌋); an adaptive run's cap allows its first
//!    [`MC_MINIMUM_BATCHES`] batches of max(⌈100/(1 − p)⌉,
//!    [`MC_MIN_BATCH_TRIALS`]) trials (7.9.4). Else `ERR_OUT_OF_RANGE` at
//!    `trials` (`maxTrials`) with the trials needed as `min`.

use crate::protocol::decimal::Decimal;
use crate::protocol::error::{ErrorCode, Outcome, Params, ProtocolError};
use crate::protocol::limits::{
    MC_MAX_DECIMAL_PLACES, MC_MAX_TRIALS, MC_MIN_BATCH_TRIALS, MC_MIN_TRIALS, MC_MINIMUM_BATCHES,
};
use crate::protocol::request::{Coverage, JointRequest, ModelRequest, MonteCarlo};

/// Whether the run can hold `p`: at most [`MC_MAX_DECIMAL_PLACES`] decimal
/// places, so that its numerator and denominator are below 10^18.
pub(super) fn holds(p: &Decimal) -> bool {
    i64::from(p.exponent()) >= i64::from(MC_MAX_DECIMAL_PLACES).saturating_neg()
}

/// `ERR_INVALID_PROBABILITY` for a probability the run cannot hold.
pub(super) fn precision(path: String) -> ProtocolError {
    ProtocolError::new(
        ErrorCode::InvalidProbability,
        path,
        Params::new().text("reason", "precision"),
    )
}

/// `p` as `numerator / 10^places`, both below 10^18, for a probability the
/// run holds.
fn fraction(p: &Decimal) -> Option<(u128, u128)> {
    let places = u32::try_from(p.exponent().checked_neg()?).ok()?;
    let mut numerator: u128 = 0;
    for byte in p.digits().bytes() {
        numerator = numerator
            .checked_mul(10)?
            .checked_add(u128::from(byte.checked_sub(b'0')?))?;
    }
    Some((numerator, 10_u128.checked_pow(places)?))
}

/// The fewest trials of a fixed run at probability `p`: the smallest M with
/// M > 1/(2(1 − p)), and at least the request layer's minimum. Exact in
/// 128 bits: the denominator is at most 10^18 (18 decimal places), so the
/// quotient is at most 10^18 / 2 + 1.
pub fn fewest_fixed_trials(numerator: u128, denominator: u128) -> u128 {
    let twice_complement = denominator.saturating_sub(numerator).saturating_mul(2);
    let bound = denominator
        .checked_div(twice_complement)
        .unwrap_or(u128::MAX)
        .saturating_add(1);
    bound.max(u128::from(MC_MIN_TRIALS))
}

/// The fewest trials the cap of an adaptive run allows: its first batches,
/// ten of max(⌈100/(1 − p)⌉, 10 000). Exact in 128 bits: the batch is at
/// most 100 · 10^18 and ten of them 10^21, which does not fit 64 bits (at
/// p = 0.999999999999999999 the minimum is 1 000 000 000 000 000 000 000).
pub fn fewest_adaptive_cap(numerator: u128, denominator: u128) -> u128 {
    let complement = denominator.saturating_sub(numerator);
    let batch = denominator
        .saturating_mul(100)
        .saturating_add(complement.saturating_sub(1))
        .checked_div(complement)
        .unwrap_or(u128::MAX)
        .max(u128::from(MC_MIN_BATCH_TRIALS));
    batch.saturating_mul(u128::from(MC_MINIMUM_BATCHES))
}

/// `ERR_OUT_OF_RANGE` for the trials of a run: `minimum` the trials needed,
/// written as the integer it is (at most 22 digits, so the text rule writes
/// it in full), and `maximum` the cap.
fn out_of_range(path: &str, min: u128) -> ProtocolError {
    ProtocolError::new(
        ErrorCode::OutOfRange,
        path,
        Params::new()
            .text("minimum", min.to_string())
            .big_int("maximum", MC_MAX_TRIALS),
    )
}

/// The rules of the module documentation, for a model read whole. Two
/// probabilities are `ERR_EXCLUSIVE_FIELDS` at the run's, whatever the order
/// of `input` and `options`: a relation between two top-level members, found
/// where the request ends.
pub(super) fn check(model: &ModelRequest) -> Outcome<()> {
    let Some(run) = &model.options.monte_carlo else {
        return Ok(());
    };
    let own = "options.monteCarlo.coverageProbability";
    let p = match (&model.coverage, run.coverage_probability()) {
        (Coverage::Factor(_), None) => {
            return Err(ProtocolError::new(
                ErrorCode::MissingField,
                own,
                Params::new().text("field", "coverageProbability"),
            ));
        }
        (Coverage::Probability(..), Some(_)) => {
            return Err(ProtocolError::new(
                ErrorCode::ExclusiveFields,
                own,
                Params::new().list("fields", ["input.coverageProbability", own]),
            ));
        }
        (Coverage::Probability(p, _), None) => {
            if !holds(p) {
                return Err(precision("input.coverageProbability".to_owned()));
            }
            p
        }
        (Coverage::Factor(_), Some(p)) => p,
    };
    let Some((numerator, denominator)) = fraction(p) else {
        return Err(precision("input.coverageProbability".to_owned()));
    };
    match run {
        MonteCarlo::Fixed { trials, .. } => {
            let fewest = fewest_fixed_trials(numerator, denominator);
            if u128::from(*trials) < fewest {
                return Err(out_of_range("options.monteCarlo.trials", fewest));
            }
        }
        MonteCarlo::Adaptive { max_trials, .. } => {
            // Without a stated cap the run's cap is at most 10 000 000 (the
            // model's own, PROTOCOL.md 4.4): a probability that needs more is
            // refused here; one the model's work cannot afford is the
            // calculation's `ERR_WORK_EXCEEDED`.
            let fewest = fewest_adaptive_cap(numerator, denominator);
            if u128::from(max_trials.unwrap_or(MC_MAX_TRIALS)) < fewest {
                return Err(out_of_range("options.monteCarlo.maxTrials", fewest));
            }
        }
    }
    Ok(())
}

/// The rules of a joint run (PROTOCOL 4.4.1), found where the request ends,
/// in this order: the run is a fixed one (`ERR_UNKNOWN_VARIANT` at
/// `options.monteCarlo.kind`, `allowed` `["fixed"]`); its own probability is
/// required when some measurand fixes its factor and refused when none does
/// (as a model's, rule 1); each measurand's probability holds at most 18
/// decimal places (at its own path, else the request's); the trials hold the
/// interval of every probability the run uses (rule 3), and at most
/// `2^25/m` of them for m measurands (`ERR_OUT_OF_RANGE` at
/// `options.monteCarlo.trials`, `maximum` that).
pub(super) fn check_joint(joint: &JointRequest) -> Outcome<()> {
    let Some(run) = &joint.options.monte_carlo else {
        return Ok(());
    };
    let MonteCarlo::Fixed { trials, .. } = run else {
        return Err(ProtocolError::new(
            ErrorCode::UnknownVariant,
            "options.monteCarlo.kind",
            Params::new()
                .text("value", "adaptive")
                .list("allowed", ["fixed"]),
        ));
    };
    let own = "options.monteCarlo.coverageProbability";
    let fixes = joint
        .measurands
        .iter()
        .any(|measurand| matches!(joint.coverage_of(measurand), Coverage::Factor(_)));
    match (fixes, run.coverage_probability()) {
        (true, None) => {
            return Err(ProtocolError::new(
                ErrorCode::MissingField,
                own,
                Params::new().text("field", "coverageProbability"),
            ));
        }
        (false, Some(_)) => {
            return Err(ProtocolError::new(
                ErrorCode::ExclusiveFields,
                own,
                Params::new().list("fields", ["input.coverageProbability", own]),
            ));
        }
        _ => {}
    }
    let mut fewest = u128::from(MC_MIN_TRIALS);
    for (index, measurand) in joint.measurands.iter().enumerate() {
        let (p, path) = match (&measurand.coverage, &joint.coverage) {
            (Some(Coverage::Probability(p, _)), _) => {
                (p, format!("input.measurands[{index}].coverageProbability"))
            }
            (Some(Coverage::Factor(_)), _) | (None, Coverage::Factor(_)) => {
                match run.coverage_probability() {
                    Some(p) => (p, own.to_owned()),
                    None => continue,
                }
            }
            (None, Coverage::Probability(p, _)) => (p, "input.coverageProbability".to_owned()),
        };
        if !holds(p) {
            return Err(precision(path));
        }
        let Some((numerator, denominator)) = fraction(p) else {
            return Err(precision(path));
        };
        fewest = fewest.max(fewest_fixed_trials(numerator, denominator));
    }
    let count = u64::try_from(joint.measurands.len())
        .unwrap_or(u64::MAX)
        .max(1);
    let most = crate::mc::MAX_JOINT_VALUES.checked_div(count).unwrap_or(0);
    if u128::from(*trials) < fewest || *trials > most {
        return Err(ProtocolError::new(
            ErrorCode::OutOfRange,
            "options.monteCarlo.trials",
            Params::new()
                .text("minimum", fewest.to_string())
                .big_int("maximum", most.min(MC_MAX_TRIALS)),
        ));
    }
    Ok(())
}
