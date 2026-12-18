use std::io::{Read, Write};

use calibra_math_engine::parser::options::DEFAULT_FORMULA_LIMITS;
use calibra_math_engine::parser::parser::parse_formula;
use calibra_math_engine::v1::mc::*;

fn gaussian(symbol: &str, mean: f64, standard_deviation: f64) -> InputSpec {
    InputSpec::Independent {
        symbol: symbol.to_owned(),
        distribution: Distribution::Gaussian { mean, standard_deviation },
    }
}

fn dist(symbol: &str, distribution: Distribution) -> InputSpec {
    InputSpec::Independent { symbol: symbol.to_owned(), distribution }
}

fn t(symbol: &str, location: f64, scale: f64, nu: f64) -> InputSpec {
    dist(symbol, Distribution::StudentT { location, scale, degrees_of_freedom: nu })
}

fn scenario(name: &str) -> Option<(&'static str, Vec<InputSpec>)> {
    Some(match name {
        "additive" => (
            "x1 + x2 + x3 + x4",
            (1..=4).map(|i| gaussian(&format!("x{i}"), 0.0, 1.0)).collect(),
        ),
        "six" => (
            "(a * b + sin(c)) / (1 + d * d) + exp(e / 10) * f",
            vec![
                gaussian("a", 2.0, 0.1),
                dist("b", Distribution::Rectangular { lower: 0.9, upper: 1.1 }),
                dist("c", Distribution::Arcsine { lower: -0.5, upper: 0.5 }),
                t("d", 0.0, 0.2, 7.0),
                dist("e", Distribution::Triangular { lower: -1.0, upper: 1.0 }),
                dist("f", Distribution::CurvilinearTrapezoid { lower: -1.0, upper: 1.0, d: 0.1 }),
            ],
        ),
        "mass" => (
            "(mR + dmR) * (1 + (ra - 1.2) * (1 / rW - 1 / rR)) - 100000",
            vec![
                gaussian("mR", 100000.0, 0.05),
                gaussian("dmR", 1.234, 0.02),
                dist("ra", Distribution::Rectangular { lower: 1.1, upper: 1.3 }),
                dist("rW", Distribution::Rectangular { lower: 7000.0, upper: 9000.0 }),
                dist("rR", Distribution::Rectangular { lower: 7950.0, upper: 8050.0 }),
            ],
        ),
        "gauge37" | "gauge36" => (
            if name == "gauge37" {
                "Ls + D + d1 + d2 - Ls * (dal * (th0 + De) + als * dth) - 50000000"
            } else {
                "(Ls * (1 + als * (th0 + De - dth)) + D + d1 + d2) / (1 + (als + dal) * (th0 + De)) - 50000000"
            },
            vec![
                t("Ls", 50000623.0, 25.0, 18.0),
                t("D", 215.0, 6.0, 24.0),
                t("d1", 0.0, 4.0, 5.0),
                t("d2", 0.0, 7.0, 8.0),
                dist("als", Distribution::Rectangular { lower: 9.5e-6, upper: 13.5e-6 }),
                gaussian("th0", -0.1, 0.2),
                dist("De", Distribution::Arcsine { lower: -0.5, upper: 0.5 }),
                dist("dal", Distribution::CurvilinearTrapezoid { lower: -1.0e-6, upper: 1.0e-6, d: 0.1e-6 }),
                dist("dth", Distribution::CurvilinearTrapezoid { lower: -0.05, upper: 0.05, d: 0.025 }),
            ],
        ),
        "comparison" => (
            "x1 * x1 + x2 * x2",
            vec![InputSpec::JointGaussian {
                symbols: vec!["x1".to_owned(), "x2".to_owned()],
                means: vec![0.01, 0.0],
                covariance: vec![0.000025, 0.0000225, 0.0000225, 0.000025],
            }],
        ),
        "failing" => (
            "sqrt(x)",
            vec![gaussian("x", 0.1, 0.1)],
        ),
        _ => return None,
    })
}

fn bits(value: Option<f64>) -> String {
    match value {
        Some(v) => format!("{:016x}", v.to_bits()),
        None => "absent".to_owned(),
    }
}

fn describe(report: &McReport) -> String {
    let (batches, stabilized) = match report.procedure {
        ProcedureOutcome::Adaptive(o) => (o.batches, o.stabilized),
        ProcedureOutcome::Fixed => (0, true),
    };
    format!(
        "trials={} valid={} batches={} stabilized={} mean={} sd={} median={:016x} min={:016x} max={:016x} sym={:016x},{:016x} short={:016x},{:016x} skew={} kurt={}",
        report.trials,
        report.valid_trials,
        batches,
        stabilized,
        bits(report.mean),
        bits(report.standard_uncertainty),
        report.median.to_bits(),
        report.minimum.to_bits(),
        report.maximum.to_bits(),
        report.symmetric.low.to_bits(),
        report.symmetric.high.to_bits(),
        report.shortest.low.to_bits(),
        report.shortest.high.to_bits(),
        bits(report.skewness),
        bits(report.excess_kurtosis)
    )
}

fn main() {
    let mut input = String::new();
    if std::io::stdin().read_to_string(&mut input).is_err() {
        std::process::exit(2);
    }
    let mut out = std::io::stdout().lock();
    for line in input.lines() {
        let fields: Vec<&str> = line.split_whitespace().collect();
        if fields.len() < 4 || fields.first() != Some(&"run") {
            continue;
        }
        let (name, mode, seed): (&str, &str, u64) = (fields[1], fields[2], fields[3].parse().unwrap_or(0));
        let Some((formula, inputs)) = scenario(name) else {
            let _ = writeln!(out, "unknown scenario {name}");
            continue;
        };
        let tree = parse_formula(formula, &DEFAULT_FORMULA_LIMITS).expect("formula");
        let p = Probability::from_decimal_f64(0.95).expect("p");
        let model = McModel::new(&tree, &inputs).expect("model");
        let options = match mode {
            "fixed" => {
                let trials: u64 = fields.get(4).and_then(|v| v.parse().ok()).unwrap_or(100_000);
                McOptions::fixed(seed, p, trials)
            }
            "adaptive" => McOptions::adaptive(seed, p),
            "capped" => McOptions {
                procedure: Procedure::Adaptive(AdaptiveOptions { ndig: 15, ..AdaptiveOptions::default() }),
                ..McOptions::adaptive(seed, p)
            },
            "discard" => McOptions { domain_policy: DomainPolicy::DiscardUndefined, ..McOptions::fixed(seed, p, 100_000) },
            _ => {
                let _ = writeln!(out, "unknown mode {mode}");
                continue;
            }
        };
        let started = std::time::Instant::now();
        match model.run(&options) {
            Ok(report) => {
                let elapsed = started.elapsed().as_secs_f64();
                let _ = writeln!(out, "{name} {mode} {seed} {}", describe(&report));
                if fields.get(5) == Some(&"time") {
                    let rate = report.trials as f64 / elapsed;
                    let _ = writeln!(out, "# {name} {mode}: {} trials in {elapsed:.3} s = {rate:.0} trials/s", report.trials);
                }
            }
            Err(error) => {
                let _ = writeln!(out, "{name} {mode} {seed} error {error}");
            }
        }
    }
}
