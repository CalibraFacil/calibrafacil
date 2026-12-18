//! A probe of the cost of requests: work units, native time and peak memory.
//!
//! ```text
//! PROBE_FILE=requests.jsonl [PROBE_LINE=3] [PROBE_SECONDS=0.5] \
//!   cargo test --release -p calibra-math-engine --features v1 \
//!   v1::calc::tests::probe::probe -- --ignored --nocapture
//! ```
//!
//! For each request (or only line `PROBE_LINE`, counted from 1): the outcome,
//! the units of work the calculation spent (`Engine::evaluate_with_work`),
//! the time of a whole `handle` (read, calculate, seal, write) averaged over
//! as many repetitions as fit in `PROBE_SECONDS` (at least one), and the
//! growth of the process's peak resident memory (`VmHWM`) during the first
//! repetition, which is only meaningful for the first request a process runs
//! (run one line per process to measure it). Time is CPU-independent wall
//! time of one thread.

#![allow(
    clippy::disallowed_types,
    reason = "the probe times requests; the engine itself has no clock"
)]

use std::time::Instant;

use crate::v1::calc::{BUILD, Engine};
use crate::v1::protocol::{decode_request, handle};

fn peak_kib() -> u64 {
    std::fs::read_to_string("/proc/self/status")
        .ok()
        .and_then(|status| {
            status
                .lines()
                .find(|line| line.starts_with("VmHWM:"))
                .and_then(|line| line.split_whitespace().nth(1))
                .and_then(|value| value.parse().ok())
        })
        .unwrap_or(0)
}

#[test]
#[ignore = "a probe: PROBE_FILE=…; see the module documentation"]
fn probe() {
    let file = std::env::var("PROBE_FILE").expect("PROBE_FILE");
    let only: Option<usize> = std::env::var("PROBE_LINE")
        .ok()
        .and_then(|v| v.parse().ok());
    let seconds: f64 = std::env::var("PROBE_SECONDS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(0.5);
    let text = std::fs::read_to_string(file).unwrap();
    let engine = Engine::new();
    for (index, line) in text.lines().enumerate() {
        let number = index + 1;
        if only.is_some_and(|wanted| wanted != number) {
            continue;
        }
        let bytes = line.as_bytes();
        let before = peak_kib();
        let start = Instant::now();
        let response = handle(bytes, &engine, &BUILD);
        let first = start.elapsed().as_secs_f64();
        let grown = peak_kib().saturating_sub(before);
        let mut runs = 1u32;
        let mut total = first;
        while total < seconds && runs < 100_000 {
            let start = Instant::now();
            let again = handle(bytes, &engine, &BUILD);
            total += start.elapsed().as_secs_f64();
            runs += 1;
            assert_eq!(again, response);
        }
        let units = match decode_request(bytes) {
            Ok(request) => engine.evaluate_with_work(&request).1,
            Err(_) => 0,
        };
        let outcome = if response.starts_with(r#"{"ok":true"#) {
            "ok".to_owned()
        } else {
            let at = response.find(r#""code":""#).map_or(0, |at| at + 8);
            response[at..].chars().take_while(|c| *c != '"').collect()
        };
        println!(
            "line {number}: {outcome} | {} bytes | {units} units | {:.1} us/request ({runs} runs) | peak +{} KiB",
            bytes.len(),
            total / f64::from(runs) * 1e6,
            grown
        );
    }
}

/// The time per unit of the Monte Carlo cost (`mc::cost`) for models of
/// different shapes: the weights are right when it varies little.
///
/// ```text
/// cargo test --release -p calibra-math-engine --features v1 \
///   v1::calc::tests::probe::mc_cost -- --ignored --nocapture
/// ```
#[test]
#[ignore = "a probe of the Monte Carlo cost model"]
fn mc_cost() {
    use crate::v1::formula::{Formula, FormulaLimits};
    use crate::v1::mc::{
        Distribution, DomainPolicy, InputSpec, McModel, McOptions, Probability, Procedure,
    };
    let names = |n: usize| (0..n).map(|i| format!("x{i}")).collect::<Vec<_>>();
    let independent = |n: usize, distribution: Distribution| -> Vec<InputSpec> {
        names(n)
            .into_iter()
            .map(|symbol| InputSpec::Independent {
                symbol,
                distribution: distribution.clone(),
            })
            .collect()
    };
    let rect = Distribution::Rectangular {
        lower: 1.0,
        upper: 2.0,
    };
    let gauss = Distribution::Gaussian {
        mean: 1.5,
        standard_deviation: 0.1,
    };
    let joined = |n: usize, op: &str| names(n).join(op);
    let wrap = |n: usize, f: &str| {
        names(n)
            .iter()
            .map(|x| f.replace('X', x))
            .collect::<Vec<_>>()
            .join("+")
    };
    let joint = |n: usize| {
        let mut covariance = vec![0.0; n * n];
        for i in 0..n {
            for j in 0..n {
                covariance[i * n + j] = if i == j { 0.01 } else { 0.005 };
            }
        }
        vec![InputSpec::JointGaussian {
            symbols: names(n),
            means: vec![1.5; n],
            covariance,
        }]
    };
    let shapes: Vec<(&str, String, Vec<InputSpec>)> = vec![
        (
            "arithmetic, 50 rectangular",
            joined(50, "*"),
            independent(50, rect.clone()),
        ),
        (
            "arithmetic, 4 rectangular, long",
            format!(
                "({})*({})+({})",
                joined(4, "+"),
                joined(4, "-"),
                wrap(4, "X*X*X*X/X")
            ),
            independent(4, rect.clone()),
        ),
        (
            "sum of 50 normal",
            joined(50, "+"),
            independent(50, gauss.clone()),
        ),
        (
            "sum of 50 t (nu 7)",
            joined(50, "+"),
            independent(
                50,
                Distribution::StudentT {
                    location: 1.5,
                    scale: 0.1,
                    degrees_of_freedom: 7.0,
                },
            ),
        ),
        (
            "sum of 50 triangular",
            joined(50, "+"),
            independent(
                50,
                Distribution::Triangular {
                    lower: 1.0,
                    upper: 2.0,
                },
            ),
        ),
        (
            "sum of 50 arcsine",
            joined(50, "+"),
            independent(
                50,
                Distribution::Arcsine {
                    lower: 1.0,
                    upper: 2.0,
                },
            ),
        ),
        (
            "50 sin of rectangular",
            wrap(50, "sin(X)"),
            independent(50, rect.clone()),
        ),
        (
            "50 exp/log of rectangular",
            wrap(50, "exp(X)*log(X)"),
            independent(50, rect.clone()),
        ),
        (
            "50 powers of rectangular",
            wrap(50, "X^2.5"),
            independent(50, rect.clone()),
        ),
        (
            "50 sqrt and divisions",
            wrap(50, "sqrt(X)/X"),
            independent(50, rect.clone()),
        ),
        (
            "10 student_t_inverse_2t",
            wrap(10, "student_t_inverse_2t(0.05, X*10)"),
            independent(10, rect.clone()),
        ),
        ("joint normal, 50", joined(50, "+"), joint(50)),
        ("joint normal, 4", joined(4, "+"), joint(4)),
        ("1 normal, a + 1", "x0+1".to_owned(), independent(1, gauss)),
    ];
    for (label, formula, inputs) in shapes {
        let formula = Formula::parse(&formula, &FormulaLimits::CEILING).unwrap();
        let model = McModel::new(&formula, &inputs).unwrap();
        let cost = model.trial_cost();
        let trials = (2_000_000_000 / cost.max(1)).clamp(1_000, 2_000_000);
        let options = McOptions {
            seed: 1,
            coverage_probability: Probability::new(95, 100).unwrap(),
            procedure: Procedure::Fixed { trials },
            domain_policy: DomainPolicy::DiscardUndefined,
            validation: None,
        };
        let start = Instant::now();
        model.run(&options).unwrap();
        let seconds = start.elapsed().as_secs_f64();
        let units = crate::js::u64_to_f64(cost * trials);
        println!(
            "mc_cost: {label}: {cost} units/trial, {trials} trials, {:.2} ns/unit, limit = {:.2} s",
            seconds / units * 1e9,
            seconds / units * crate::js::u64_to_f64(crate::v1::mc::cost::WORK_LIMIT)
        );
    }
}
