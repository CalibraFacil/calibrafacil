//! A probe of the cost of requests: work units, native time and peak memory.
//!
//! ```text
//! PROBE_FILE=requests.jsonl [PROBE_LINE=3] [PROBE_SECONDS=0.5] \
//!   cargo test --release -p calibra-math-engine \
//!   calc::tests::probe::probe -- --ignored --nocapture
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

use crate::calc::{BUILD, Engine};
use crate::protocol::{decode_request, handle};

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
/// cargo test --release -p calibra-math-engine \
///   calc::tests::probe::mc_cost -- --ignored --nocapture
/// ```
#[test]
#[ignore = "a probe of the Monte Carlo cost model"]
fn mc_cost() {
    use crate::formula::{Formula, FormulaLimits};
    use crate::mc::{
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
        (
            "10 student_t_inverse_2t, small tails",
            wrap(10, "student_t_inverse_2t(X*1e-200, 3 + X)"),
            independent(10, rect.clone()),
        ),
        (
            "50 sin of rectangular times 1e22 (long reduction)",
            wrap(50, "sin(X*1e22)"),
            independent(50, rect.clone()),
        ),
        (
            "50 tan of rectangular times 1e300 (long reduction)",
            wrap(50, "tan(X*1e300)"),
            independent(50, rect.clone()),
        ),
        ("joint normal, 50", joined(50, "+"), joint(50)),
        ("joint normal, 4", joined(4, "+"), joint(4)),
        ("1 normal, a + 1", "x0+1".to_owned(), independent(1, gauss)),
    ];
    for (label, formula, inputs) in shapes {
        let formula = Formula::parse(&formula, &FormulaLimits::CEILING).unwrap();
        let model = McModel::new(&formula, &inputs).unwrap();
        let cost = model.trial_cost();
        let trials = (500_000_000 / cost.max(1)).clamp(1_000, 2_000_000);
        let options = McOptions {
            seed: 1,
            coverage_probability: Probability::new(95, 100).unwrap(),
            procedure: Procedure::Fixed { trials },
            domain_policy: DomainPolicy::DiscardUndefined,
            validation: None,
        };
        let start = Instant::now();
        let report = model.run(&options).unwrap();
        let seconds = start.elapsed().as_secs_f64();
        let units = crate::binary64::u64_to_f64(report.work);
        println!(
            "mc_cost: {label}: {cost} units/trial static, {:.0} spent, {trials} trials, {:.2} ns/unit, limit = {:.2} s",
            units / crate::binary64::u64_to_f64(trials),
            seconds / units * 1e9,
            seconds / units * crate::binary64::u64_to_f64(crate::mc::cost::WORK_LIMIT)
        );
    }
}

/// Where the work of a `statistics.welchSatterthwaite` request goes: the
/// relationships (with the positive-semidefinite decision) and the
/// combination, each with its units and time on an unlimited budget. The
/// request is the file `WELCH_FILE` (the review of 2026-12-18 used 256 terms
/// with all 32 640 correlations).
///
/// ```text
/// WELCH_FILE=… cargo test --release -p calibra-math-engine \
///   calc::tests::probe::welch_cost -- --ignored --nocapture
/// ```
#[test]
#[ignore = "a probe of the cost of the Welch-Satterthwaite operation"]
fn welch_cost() {
    use crate::gum::{self, Relationship, RelationshipKind};
    use crate::protocol::{Request, decode_request};
    use crate::real::Work;
    let Ok(path) = std::env::var("WELCH_FILE") else {
        eprintln!("no WELCH_FILE");
        return;
    };
    let text = std::fs::read(path).unwrap();
    let Ok(Request::StatisticsWelchSatterthwaite(request)) = decode_request(&text) else {
        panic!("not a Welch-Satterthwaite request");
    };
    let mut work = Work::new(u64::MAX);
    let symbols: Vec<&String> = request.terms.keys().collect();
    let mut variances = Vec::new();
    let mut signs = Vec::new();
    let mut dofs = Vec::new();
    for term in request.terms.values() {
        let b = crate::calc::convert::exact(&term.scaled_uncertainty, &mut work).unwrap();
        variances.push(b.mul(&b, &mut work).unwrap());
        signs.push(crate::real::Exact::from_i64(if b.is_negative() {
            -1
        } else {
            1
        }));
        dofs.push(match &term.degrees_of_freedom {
            crate::protocol::Dof::Infinite => gum::Dof::Infinite,
            crate::protocol::Dof::Finite(nu) => {
                gum::Dof::Finite(crate::calc::convert::exact(nu, &mut work).unwrap())
            }
        });
    }
    let relationships: Vec<Relationship> = request
        .correlations
        .iter()
        .map(|c| Relationship {
            kind: RelationshipKind::Correlation,
            first: symbols.iter().position(|s| **s == c.between[0]).unwrap(),
            second: symbols.iter().position(|s| **s == c.between[1]).unwrap(),
            value: crate::calc::convert::exact(&c.value, &mut Work::new(u64::MAX)).unwrap(),
        })
        .collect();
    let read = work.spent();
    let start = Instant::now();
    let covariances = gum::relate(&variances, &relationships, &mut work).unwrap();
    let relate_units = work.spent() - read;
    let relate_time = start.elapsed().as_secs_f64();
    let start = Instant::now();
    let combined = gum::combine(&variances, &dofs, &signs, &covariances, &mut work);
    let combine_units = work.spent() - read - relate_units;
    let combine_time = start.elapsed().as_secs_f64();
    println!(
        "welch_cost: {} terms, {} correlations: reading {read} units; relate (with the PSD decision) {relate_units} units, {relate_time:.3} s; combine {combine_units} units, {combine_time:.3} s, ok {}; total {} of the budget {}",
        variances.len(),
        relationships.len(),
        combined.is_ok(),
        work.spent(),
        crate::real::DEFAULT_WORK_LIMIT
    );
}

/// The machine-word paths of the big integers, against their charges
/// (`real/work.rs`: `DIV_SMALL`, `GCD_SMALL_BIT`, `GCD_SMALL`): a division
/// of operands of at most 128 bits, and gcds from 2 to 128 bits on random
/// pairs, consecutive Fibonacci numbers and Stein's slowest shape
/// (`2^k − 1` and 1), with the ns per unit of each.
///
/// ```text
/// cargo test --release -p calibra-math-engine \
///   calc::tests::probe::small_operations -- --ignored --nocapture
/// ```
#[test]
#[ignore = "a probe of the charges of the machine-word operations"]
fn small_operations() {
    use crate::bigint::BigInt;
    use crate::real::{Work, int};
    fn time(mut op: impl FnMut(&mut Work)) -> (f64, f64) {
        let mut repetitions = 1_u64;
        loop {
            let mut work = Work::new(u64::MAX);
            let start = Instant::now();
            for _ in 0..repetitions {
                op(&mut work);
            }
            let elapsed = start.elapsed().as_secs_f64() * 1e9;
            if elapsed > 3e7 || repetitions > 1 << 24 {
                let count = crate::binary64::u64_to_f64(repetitions);
                return (
                    elapsed / count,
                    crate::binary64::u64_to_f64(work.spent()) / count,
                );
            }
            repetitions *= 4;
        }
    }
    let mut state = 0x9e37_79b9_7f4a_7c15_u64;
    let mut random = |bits: usize| -> BigInt {
        let mut value = BigInt::zero();
        let mut have = 0;
        while have < bits {
            state = state.wrapping_add(0x9e37_79b9_7f4a_7c15);
            let mut z = state;
            z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
            z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
            value = value.shl(64).add(&BigInt::from_u64(z ^ (z >> 31)));
            have += 64;
        }
        value.shr(have - bits)
    };
    let fibonacci = |bits: usize| -> (BigInt, BigInt) {
        let (mut a, mut b) = (BigInt::one(), BigInt::one());
        while b.bit_length() < bits {
            let c = a.add(&b);
            a = b;
            b = c;
        }
        (b, a)
    };
    for bits in [2_usize, 8, 16, 32, 48, 64, 80, 96, 128] {
        let (fa, fb) = fibonacci(bits);
        let pairs = [
            ("random", random(bits), random(bits)),
            ("fibonacci", fa, fb),
            (
                "stein",
                BigInt::one().shl(bits).sub(&BigInt::one()),
                BigInt::one(),
            ),
        ];
        for (shape, a, b) in pairs {
            let (ns, units) = time(|work| {
                let _ = std::hint::black_box(int::gcd(&a, &b, work));
            });
            println!(
                "gcd {bits:3} bits {shape:9}: {ns:6.1} ns, {units:4.0} units, {:.2} ns/unit",
                ns / units
            );
        }
    }
    for (a_bits, b_bits) in [
        (8_usize, 4_usize),
        (64, 32),
        (64, 64),
        (128, 64),
        (128, 128),
    ] {
        let (a, b) = (random(a_bits), random(b_bits).add(&BigInt::one()));
        let (ns, units) = time(|work| {
            let _ = std::hint::black_box(int::div(&a, &b, work));
        });
        println!(
            "div {a_bits}/{b_bits} bits: {ns:6.1} ns, {units:4.0} units, {:.2} ns/unit",
            ns / units
        );
    }
}
