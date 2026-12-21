//! The bounds of the second-order assessment against the oracle's exact
//! figures: for every assessment the oracle makes (`oracle/expected/
//! *second-order-stability.jsonl`, `exact30`: each figure right to 30
//! significant digits, at the binary64-rounded inputs), every figure the
//! engine computes is within its bound of the exact one, compared in exact
//! arithmetic. A violation is a defect of the analysis.
//!
//! `BOUNDS_WRITE=<file>` also writes, per assessment, what the engine wrote
//! and the power of ten each figure was written to (the quantum, `null` when
//! the bound is zero), for `oracle/e2e_compare.py`; the test prints the
//! distribution of bound over actual error and the counts of refusals, of
//! figures written with fewer than 6 digits and of figures written as `0`.

use std::collections::BTreeMap;
use std::fmt::Write as _;

use crate::calc::convert::{exact, exact_of_f64, nearest_f64};
use crate::calc::model::evaluate_with_second_order;
use crate::protocol::{Decimal, DiagnosticCode, Request, ResultBody, decode_request};
use crate::real::{Exact, Work};
use crate::second_order::{SecondOrder, imprecision, quantum_at_or_above};

const FIGURES: [&str; 6] = [
    "estimateShift",
    "variance",
    "standardUncertainty",
    "relativeIncrease",
    "varianceIncrement",
    "combinedVariance",
];

/// The members of the `exact30` object of a side-file line: name to text,
/// `None` for null.
fn exact30(line: &str) -> Option<BTreeMap<String, Option<String>>> {
    let start = line.find("\"exact30\":{")? + "\"exact30\":{".len();
    let body = line.get(start..)?;
    let body = body.get(..body.find('}')?)?;
    let mut out = BTreeMap::new();
    for member in body.split(',') {
        let (name, value) = member.split_once(':')?;
        let name = name.trim_matches('"').to_owned();
        let value = if value == "null" {
            None
        } else {
            Some(value.trim_matches('"').to_owned())
        };
        out.insert(name, value);
    }
    Some(out)
}

fn truths_of(map: &BTreeMap<String, Option<String>>, name: &str) -> Option<String> {
    map.get(name).cloned().flatten()
}

fn id_of(line: &str) -> Option<String> {
    let start = line.find("\"id\":\"")? + 6;
    let rest = line.get(start..)?;
    Some(rest.get(..rest.find('"')?)?.to_owned())
}

/// The engine's figure and its bound, by name.
fn figure(numbers: &SecondOrder, name: &str) -> Option<(f64, f64)> {
    let bounds = &numbers.bounds;
    match name {
        "estimateShift" => Some((numbers.estimate_shift, bounds.estimate_shift)),
        "variance" => Some((numbers.variance, bounds.variance)),
        "standardUncertainty" => numbers
            .standard_uncertainty
            .map(|value| (value, bounds.standard_uncertainty)),
        "relativeIncrease" => numbers
            .relative_increase
            .map(|value| (value, bounds.relative_increase)),
        "varianceIncrement" => Some((numbers.variance_increment, bounds.variance_increment)),
        "combinedVariance" => Some((numbers.first_order_variance, bounds.first_order_variance)),
        _ => None,
    }
}

fn significant_digits(text: &str) -> usize {
    let mantissa = text.split(['E', 'e']).next().unwrap_or("");
    let digits: String = mantissa.chars().filter(char::is_ascii_digit).collect();
    let trimmed = digits.trim_start_matches('0');
    if mantissa.contains('.') {
        trimmed.len()
    } else {
        trimmed.trim_end_matches('0').len()
    }
}

#[derive(Default)]
struct Tally {
    assessments: usize,
    figures: usize,
    exact: usize,
    unbounded: usize,
    ratios: Vec<f64>,
    worst: Vec<(f64, String)>,
    refused: Vec<String>,
    written: usize,
    short: usize,
    zero: usize,
    violations: Vec<String>,
    lines: String,
}

fn check_file(cases: &str, expected: &str, side: &str, tally: &mut Tally) {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../oracle");
    let (Ok(cases), Ok(expected), Ok(side)) = (
        std::fs::read_to_string(format!("{root}/cases/{cases}")),
        std::fs::read_to_string(format!("{root}/expected/{expected}")),
        std::fs::read_to_string(format!("{root}/expected/{side}")),
    ) else {
        panic!("the oracle's files are missing");
    };
    let truths: BTreeMap<String, BTreeMap<String, Option<String>>> = side
        .lines()
        .filter_map(|line| Some((id_of(line)?, exact30(line)?)))
        .collect();
    for (case, answer) in cases.lines().zip(expected.lines()) {
        let Some(id) = id_of(answer) else { continue };
        let Some(truth) = truths.get(&id) else {
            continue;
        };
        let Ok(request) = decode_request(case.as_bytes()) else {
            panic!("{id}: the oracle's request does not decode");
        };
        let Request::ModelEvaluate(model) = &request else {
            continue;
        };
        let mut work = Work::new(1 << 40);
        let (outcome, computed) = evaluate_with_second_order(&request, model, &mut work);
        tally.assessments += 1;
        let Some(numbers) = computed else {
            tally.refused.push(format!("{id}: not computed"));
            continue;
        };
        let evaluated = outcome.unwrap_or_else(|error| panic!("{id}: {error:?}"));
        let reason = evaluated.diagnostics.iter().find_map(|diagnostic| {
            (diagnostic.code == DiagnosticCode::SecondOrderUnavailable)
                .then(|| format!("{:?}", diagnostic.params))
        });
        let written = match &evaluated.body {
            ResultBody::Model(result) => result.second_order.clone(),
            _ => None,
        };
        if let Some(reason) = reason {
            let scale = crate::binary64::max(
                numbers.first_order_variance.sqrt(),
                numbers.variance.abs().sqrt(),
            );
            let rule =
                imprecision(&numbers).unwrap_or("the exact check of y and the first-order terms");
            tally.refused.push(format!(
                "{id}: {reason} by {rule}; shift {:e} ± {:e} (limit {:e}), ratio {:?} ± {:e} (limit {:e}), variance {:e} ± {:e}",
                numbers.estimate_shift,
                numbers.bounds.estimate_shift,
                1.0e-3 * scale,
                numbers.relative_increase,
                numbers.bounds.relative_increase,
                1.0e-6 * crate::binary64::max(numbers.relative_increase.unwrap_or(0.0).abs(), 1.0),
                numbers.variance,
                numbers.bounds.variance
            ));
        }
        let mut quanta = String::new();
        let truth_map = truth;
        for name in FIGURES {
            let truth = truth_map.get(name).cloned().flatten();
            let mine = figure(&numbers, name);
            let (Some(truth), Some((value, bound))) = (truth, mine) else {
                continue;
            };
            if !bound.is_finite() {
                tally.unbounded += 1;
                continue;
            }
            let read = |text: &str, work: &mut Work| -> Exact {
                let Ok(decimal) = Decimal::from_text(text) else {
                    panic!("{id}: {name} {text}");
                };
                exact(&decimal, work).unwrap()
            };
            // The oracle's `variance` is not exactly its `combinedVariance`
            // plus its `varianceIncrement` (it differs by up to 1.8e-16 of
            // itself in most assessments): u2^2 is taken as their sum.
            let truth_exact: Exact = match (
                name,
                truths_of(truth_map, "combinedVariance"),
                truths_of(truth_map, "varianceIncrement"),
            ) {
                ("variance", Some(first), Some(increment)) => read(&first, &mut work)
                    .add(&read(&increment, &mut work), &mut work)
                    .unwrap(),
                _ => read(&truth, &mut work),
            };
            let distance = exact_of_f64(value, &mut work)
                .unwrap()
                .sub(&truth_exact, &mut work)
                .unwrap()
                .abs(&mut work)
                .unwrap();
            let limit = exact_of_f64(bound, &mut work).unwrap();
            tally.figures += 1;
            if distance.compare(&limit, &mut work).unwrap() == std::cmp::Ordering::Greater {
                tally.violations.push(format!(
                    "{id} {name}: engine {value:e}, exact {truth}, distance {:e} > bound {bound:e}",
                    nearest_f64(&distance)
                ));
            }
            if distance.is_zero() {
                tally.exact += 1;
            } else {
                let ratio = bound / nearest_f64(&distance);
                tally.ratios.push(ratio);
                tally.worst.push((ratio, format!("{id} {name}")));
            }
            if name != "varianceIncrement" && name != "combinedVariance" {
                let quantum = quantum_at_or_above(bound)
                    .map_or("null".to_owned(), |quantum| quantum.to_string());
                let _ = write!(quanta, "\"{name}\":{quantum},");
            }
        }
        if let Some(written) = written {
            for text in [
                Some(&written.estimate_shift),
                Some(&written.variance),
                written.standard_uncertainty.as_ref(),
                written.relative_increase.as_ref(),
            ]
            .into_iter()
            .flatten()
            {
                tally.written += 1;
                if text == "0" {
                    tally.zero += 1;
                } else if significant_digits(text) < 6 {
                    tally.short += 1;
                }
            }
        }
        let quanta = quanta.trim_end_matches(',');
        let _ = writeln!(tally.lines, "{{\"id\":\"{id}\",\"quanta\":{{{quanta}}}}}");
    }
}

#[test]
#[ignore = "reads the oracle's files: cargo test --release -- --ignored every_second_order_figure_is_within_its_bound"]
fn every_second_order_figure_is_within_its_bound_of_the_oracles_exact_one() {
    let mut tally = Tally::default();
    check_file(
        "generated.jsonl",
        "generated.jsonl",
        "second-order-stability.jsonl",
        &mut tally,
    );
    check_file(
        "published.jsonl",
        "published.jsonl",
        "published-second-order-stability.jsonl",
        &mut tally,
    );
    check_file(
        "sources.jsonl",
        "sources.jsonl",
        "sources-second-order-stability.jsonl",
        &mut tally,
    );
    if let Ok(path) = std::env::var("BOUNDS_WRITE") {
        std::fs::write(path, &tally.lines).unwrap();
    }
    tally.ratios.sort_by(f64::total_cmp);
    let at = |percent: usize| {
        let last = tally.ratios.len().saturating_sub(1);
        tally
            .ratios
            .get(last * percent / 100)
            .copied()
            .unwrap_or(0.0)
    };
    let decades: Vec<String> = (0..10)
        .map(|decade| {
            let low = crate::binary64::pow(10.0, f64::from(decade));
            let count = tally
                .ratios
                .iter()
                .filter(|r| **r >= low && **r < low * 10.0)
                .count();
            format!("[1e{decade}, 1e{}): {count}", decade + 1)
        })
        .collect();
    tally.worst.sort_by(|a, b| b.0.total_cmp(&a.0));
    eprintln!(
        "{} assessments, {} figures within their bounds ({} with no finite bound), {} exact; bound / error: min {:e}, 10% {:e}, median {:e}, 90% {:e}, 99% {:e}, max {:e}",
        tally.assessments,
        tally.figures,
        tally.unbounded,
        tally.exact,
        at(0),
        at(10),
        at(50),
        at(90),
        at(99),
        at(100)
    );
    eprintln!("decades of bound / error: {}", decades.join(", "));
    eprintln!(
        "loosest: {}",
        tally
            .worst
            .iter()
            .take(12)
            .map(|(r, what)| format!("{what} {r:e}"))
            .collect::<Vec<_>>()
            .join("; ")
    );
    eprintln!(
        "written: {} figures, {} with fewer than 6 digits, {} as 0",
        tally.written, tally.short, tally.zero
    );
    eprintln!("refused ({}):", tally.refused.len());
    for line in &tally.refused {
        eprintln!("  {line}");
    }
    assert!(
        tally.violations.is_empty(),
        "{} violations:\n{}",
        tally.violations.len(),
        tally.violations.join("\n")
    );
    assert!(tally.assessments > 2000);
}
