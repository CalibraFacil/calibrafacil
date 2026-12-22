//! What share of the product's requests the coverage factor is (the 1.4
//! research question of the factor's cost): an ignored probe. Its input is
//! a directory of files of the product's engine batches, one request a line
//! and an empty line between batches (`PROFILE_DIR`), recorded from the method templates'
//! previews, a 200-row table, a joint request and a Monte Carlo validation.
//! For every request it measures the work and the time of the whole
//! answer, and the work and time of the coverage factors that answer
//! holds (each model's, each measurand's, each distinct one of a fit's
//! predictions), computed alone by `stats::coverage_factor`; and how many
//! of those factors repeat a (probability, degrees of freedom) already met
//! in the same batch, which a cache per batch would not recompute.
//!
//! ```text
//! PROFILE_DIR=… cargo test --release -p calibra-math-engine -- --ignored coverage_share --nocapture
//! ```

#![allow(
    clippy::disallowed_types,
    reason = "a probe measures time, which the engine itself never reads"
)]

use std::collections::BTreeSet;
use std::time::Instant;

use crate::calc::Engine;
use crate::protocol::{ResultBody, decode_request};
use crate::real::{self, Exact, NumberLimits, Work};

const WIDE: NumberLimits = NumberLimits {
    max_length: 100_000,
    max_digits: 100_000,
    max_exponent: 100_000,
};

fn exact(text: &str) -> Exact {
    real::parse_decimal(text, &WIDE, &mut Work::default()).unwrap()
}

/// The (probability, degrees of freedom) of every coverage factor a result
/// holds, as text.
fn factors(body: &ResultBody, out: &mut Vec<(String, String)>) {
    let mut model = |result: &crate::protocol::ModelResult| {
        if let (Some(p), Some(nu)) = (
            &result.coverage_probability,
            &result.coverage_degrees_of_freedom,
        ) {
            out.push((p.clone(), nu.clone()));
        }
    };
    match body {
        ResultBody::Model(result) => model(result),
        ResultBody::Joint(result) => {
            for measurand in &result.measurands {
                model(&measurand.result);
            }
        }
        _ => {}
    }
}

#[test]
#[ignore = "a probe: reads PROFILE_DIR"]
fn coverage_share() {
    let directory = std::env::var("PROFILE_DIR").expect("PROFILE_DIR");
    let mut entries: Vec<_> = std::fs::read_dir(&directory)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .collect();
    entries.sort();
    println!(
        "file | requests | work | coverage work | share | time ms | coverage ms | factors | repeated in batch | time with the batch's cache ms"
    );
    for path in entries {
        let text = std::fs::read_to_string(&path).unwrap();
        let (mut requests, mut work, mut coverage_work, mut factors_count, mut repeated) =
            (0u64, 0u64, 0u64, 0u64, 0u64);
        let (mut time, mut coverage_time, mut cached_time) = (0.0f64, 0.0f64, 0.0f64);
        for batch in text.split("\n\n") {
            let mut seen = BTreeSet::new();
            let batch_engine = Engine::new();
            for raw in batch.lines().filter(|line| !line.trim().is_empty()) {
                let Ok(decoded) = decode_request(raw.as_bytes()) else {
                    continue;
                };
                requests += 1;
                let start = Instant::now();
                let (cached, cached_work) = batch_engine.evaluate_with_work(&decoded);
                cached_time += start.elapsed().as_secs_f64() * 1000.0;
                let engine = Engine::new();
                let start = Instant::now();
                let (outcome, spent) = engine.evaluate_with_work(&decoded);
                assert_eq!(cached, outcome, "the cache changed an answer");
                assert_eq!(cached_work, spent, "the cache changed the work");
                time += start.elapsed().as_secs_f64() * 1000.0;
                work += spent;
                let Ok(evaluated) = outcome else { continue };
                let mut found = Vec::new();
                factors(&evaluated.body, &mut found);
                for (p, nu) in found {
                    factors_count += 1;
                    if !seen.insert((p.clone(), nu.clone())) {
                        repeated += 1;
                    }
                    let degrees = (nu != "Infinity").then(|| exact(&nu));
                    let mut alone = Work::default();
                    let start = Instant::now();
                    crate::stats::coverage_factor(&exact(&p), degrees.as_ref(), &mut alone)
                        .unwrap();
                    coverage_time += start.elapsed().as_secs_f64() * 1000.0;
                    coverage_work += alone.spent();
                }
            }
        }
        let name = path.file_name().unwrap().to_string_lossy().into_owned();
        let share = if work == 0 {
            0.0
        } else {
            crate::binary64::u64_to_f64(coverage_work) / crate::binary64::u64_to_f64(work)
        };
        println!(
            "{name} | {requests} | {work} | {coverage_work} | {:.1} % | {time:.1} | {coverage_time:.1} | {factors_count} | {repeated} | {cached_time:.1}",
            share * 100.0
        );
    }
}

/// A batch's coverage factors are given back and charged again: every
/// answer and its work are what they are alone, whatever came before it,
/// including a factor of another probability at the same degrees of freedom
/// and of the same probability at others.
#[test]
fn the_batchs_factors_change_no_answer_and_no_work() {
    let requests = [
        r#"{"op":"model.evaluate","input":{"formula":"a+b","quantities":{"a":{"estimate":"1","uncertainty":{"kind":"typeA","observations":["1","1.1","0.9","1.05"]}},"b":{"estimate":"2","uncertainty":{"kind":"standard","standardUncertainty":"0.01"}}},"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}"#,
        r#"{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedom":"3","degreesOfFreedomRule":"truncated"}}"#,
        r#"{"op":"model.evaluate","input":{"formula":"a*b","quantities":{"a":{"estimate":"1","uncertainty":{"kind":"typeA","observations":["1","1.2","0.9","1.05"]}},"b":{"estimate":"2","uncertainty":{"kind":"standard","standardUncertainty":"0.01"}}},"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}"#,
        r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":1,"y":1},{"x":2,"y":3},{"x":3,"y":2},{"x":4,"y":4},{"x":5,"y":5}],"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}"#,
        r#"{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.99","degreesOfFreedom":"3","degreesOfFreedomRule":"truncated"}}"#,
        r#"{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedom":"4","degreesOfFreedomRule":"truncated"}}"#,
        r#"{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.99","degreesOfFreedom":"4","degreesOfFreedomRule":"truncated"}}"#,
        r#"{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.95","degreesOfFreedom":"3","degreesOfFreedomRule":"truncated"}}"#,
    ];
    let batch = Engine::new();
    for request in requests {
        let decoded = decode_request(request.as_bytes()).unwrap();
        let together = batch.evaluate_with_work(&decoded);
        let alone = Engine::new().evaluate_with_work(&decoded);
        assert_eq!(together, alone, "{request}");
    }
    // A budget that a reused factor's charge passes is refused as it would
    // be alone.
    let small = Engine::with_work_limit(200_000);
    for request in requests {
        let decoded = decode_request(request.as_bytes()).unwrap();
        assert_eq!(
            small.evaluate_with_work(&decoded),
            Engine::with_work_limit(200_000).evaluate_with_work(&decoded),
            "{request}"
        );
    }
}
