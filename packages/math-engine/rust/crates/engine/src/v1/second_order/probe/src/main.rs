use std::io::{Read, Write};
use std::time::Instant;

use calibra_math_engine::parser::options::{DEFAULT_FORMULA_LIMITS, FormulaLimits};
use calibra_math_engine::parser::parser::parse_formula;
use calibra_math_engine::v1::second_order::*;

const MODELS: &str = include_str!("../../tables/models.tsv");

struct Model {
    id: String,
    formula: String,
    inputs: Vec<Input>,
}

fn models() -> Vec<Model> {
    let mut models = Vec::new();
    for line in MODELS.lines() {
        let fields: Vec<&str> = line.split('\t').collect();
        if fields.first() == Some(&"M") {
            let inputs = fields[3]
                .split(';')
                .map(|entry| {
                    let parts: Vec<&str> = entry.split(',').collect();
                    Input {
                        symbol: parts[0].to_owned(),
                        estimate: parts[1].parse().unwrap(),
                        standard_uncertainty: parts[2].parse().unwrap(),
                        kurtosis: parts[3].parse().unwrap(),
                        included: parts[4] == "1",
                        estimate_bound: None,
                        uncertainty_bound: None,
                    }
                })
                .collect();
            models.push(Model {
                id: fields[1].to_owned(),
                formula: fields[2].to_owned(),
                inputs,
            });
        }
    }
    models
}

fn bits(value: f64) -> String {
    format!("{:016x}", value.to_bits())
}

fn optional(value: Option<f64>) -> String {
    value.map_or_else(|| "-".to_owned(), bits)
}

fn text(value: Option<f64>) -> String {
    value
        .and_then(six_significant_digits)
        .unwrap_or_else(|| "-".to_owned())
}

fn describe(label: &str, formula: &str, inputs: &[Input], limits: &FormulaLimits) -> String {
    let tree = parse_formula(formula, limits).unwrap();
    let options = Options {
        work_limit: u64::MAX,
        ..Options::default()
    };
    match assess(&tree, inputs, &options) {
        Err(error) => format!("{label} error {error}"),
        Ok(assessment) => {
            let outcome = match &assessment.outcome {
                Outcome::Unavailable(reason) => format!("unavailable={}", reason.as_str()),
                Outcome::Available(n) => format!(
                    "shift={} uc2={} delta={} var={} u2={} rel={} text={},{},{}",
                    bits(n.estimate_shift),
                    bits(n.first_order_variance),
                    bits(n.variance_increment),
                    bits(n.variance),
                    optional(n.standard_uncertainty),
                    optional(n.relative_increase),
                    text(Some(n.variance)),
                    text(n.standard_uncertainty),
                    text(n.relative_increase),
                ),
            };
            format!(
                "{label} work={} left={} near={} {outcome}",
                assessment.work,
                assessment.left_out.join(","),
                assessment.near_domain_edge.join(","),
            )
        }
    }
}

fn balanced(terms: &[String]) -> String {
    match terms {
        [] => "0".to_owned(),
        [only] => only.clone(),
        _ => {
            let (left, right) = terms.split_at(terms.len() / 2);
            format!("({} + {})", balanced(left), balanced(right))
        }
    }
}

fn big_limits() -> FormulaLimits {
    FormulaLimits {
        max_expression_length: 1.0e7,
        max_ast_depth: 10_000.0,
        max_ast_nodes: 100_000.0,
        ..DEFAULT_FORMULA_LIMITS
    }
}

fn spread(count: usize) -> Vec<Input> {
    (0..count)
        .map(|i| Input::normal(&format!("x{i}"), 1.0 + 0.001 * i as f64, 0.01))
        .collect()
}

fn scenario(name: &str) -> Option<(String, Vec<Input>, FormulaLimits)> {
    Some(match name {
        "typical" => (
            "(a * b + c / d) * exp(e / 10) + sin(a) * b".to_owned(),
            vec![
                Input::normal("a", 1.5, 0.1),
                Input::normal("b", 2.0, 0.2),
                Input::normal("c", 3.0, 0.3),
                Input::normal("d", 4.0, 0.25),
                Input::normal("e", 0.5, 0.4),
            ],
            DEFAULT_FORMULA_LIMITS,
        ),
        "default" => {
            let terms: Vec<String> = (0..256).map(|i| format!("x{i}")).collect();
            (
                format!("sqrt({})", balanced(&terms)),
                spread(256),
                FormulaLimits {
                    max_expression_length: 20_000.0,
                    ..DEFAULT_FORMULA_LIMITS
                },
            )
        }
        "ceiling" => {
            let terms: Vec<String> = (0..2499_usize)
                .map(|k| format!("(x{} * x{})", k % 256, (k * 37 + 11) % 256))
                .collect();
            (
                format!("log({})", balanced(&terms)),
                spread(256),
                big_limits(),
            )
        }
        "dense-default" => {
            let factors: Vec<String> = (0..256).map(|i| format!("x{i}")).collect();
            (
                factors.join(" * "),
                spread(256),
                FormulaLimits {
                    max_expression_length: 20_000.0,
                    max_ast_depth: 10_000.0,
                    ..DEFAULT_FORMULA_LIMITS
                },
            )
        }
        "dense-ceiling" => {
            let chains: Vec<String> = (0..11_usize)
                .map(|c| {
                    let mut formula = format!("x{c}");
                    for k in 0..225_usize {
                        formula = format!(
                            "({formula} * x{} + x{})",
                            (k + 7 * c) % 256,
                            (k * 37 + 11 + c) % 256
                        );
                    }
                    formula
                })
                .collect();
            (chains.join(" + "), spread(256), big_limits())
        }
        "dense-compose" => {
            let chains: Vec<String> = (0..14_usize)
                .map(|c| {
                    let mut formula = format!("x{c}");
                    for k in 0..230_usize {
                        formula = format!("atan({formula} + x{})", (k * 37 + 11 + c) % 256);
                    }
                    formula
                })
                .collect();
            (chains.join(" + "), spread(256), big_limits())
        }
        "gauge" => (
            "ls + d - ls * (da * th + als * dth)".to_owned(),
            vec![
                Input::normal("ls", 50_000_623.0, 25.0),
                Input::normal("d", 215.0, 93.0_f64.sqrt()),
                Input::normal("als", 11.5e-6, 2.0e-6 / 3.0_f64.sqrt()),
                Input::normal("th", -0.1, 0.165_f64.sqrt()),
                Input::normal("da", 0.0, 1.0e-6 / 3.0_f64.sqrt()),
                Input::normal("dth", 0.0, 0.05 / 3.0_f64.sqrt()),
            ],
            DEFAULT_FORMULA_LIMITS,
        ),
        "squares" => (
            "x1 ^ 2 + x2 ^ 2".to_owned(),
            vec![
                Input::normal("x1", 0.0, 0.005),
                Input::normal("x2", 0.0, 0.005),
            ],
            DEFAULT_FORMULA_LIMITS,
        ),
        "undefined" => (
            "log(x) / y".to_owned(),
            vec![Input::normal("x", -1.0, 0.1), Input::normal("y", 2.0, 0.1)],
            DEFAULT_FORMULA_LIMITS,
        ),
        "overflow" => (
            "exp(x) + sqrt(y)".to_owned(),
            vec![Input::normal("x", 1.0, 0.1), Input::normal("y", 0.0, 0.1)],
            DEFAULT_FORMULA_LIMITS,
        ),
        "edge" => (
            "log(a) + asin(b) + 1 / (c - 1)".to_owned(),
            vec![
                Input::normal("a", 1.0, 0.9),
                Input::normal("b", 0.9, 0.2),
                Input::normal("c", 3.0, 1.9),
            ],
            DEFAULT_FORMULA_LIMITS,
        ),
        "leftout" => (
            "a * abs(b) + if_zero(c, a, 3) * d".to_owned(),
            vec![
                Input::normal("a", 2.0, 0.2).left_out(),
                Input::normal("b", -3.0, 0.1).left_out(),
                Input {
                    estimate_bound: Some(0.0),
                    ..Input::normal("c", 0.0, 0.1).left_out()
                },
                Input::normal("d", 4.0, 0.3).with_kurtosis(RECTANGULAR_KURTOSIS),
            ],
            DEFAULT_FORMULA_LIMITS,
        ),
        _ => return None,
    })
}

fn timed(name: &str, repetitions: u32) -> String {
    let Some((formula, inputs, limits)) = scenario(name) else {
        return format!("{name} unknown");
    };
    let tree = parse_formula(&formula, &limits).unwrap();
    let options = Options {
        work_limit: u64::MAX,
        ..Options::default()
    };
    let start = Instant::now();
    let mut work = 0;
    for _ in 0..repetitions {
        work = assess(&tree, &inputs, &options).unwrap().work;
    }
    let per_run = start.elapsed().as_secs_f64() / f64::from(repetitions);
    format!(
        "{name}: {:.6} s per assessment, work {work} units ({:.2} ns per unit charged)",
        per_run,
        per_run * 1.0e9 / work as f64
    )
}

fn main() {
    let mut input = String::new();
    std::io::stdin().read_to_string(&mut input).unwrap();
    let mut out = std::io::stdout().lock();
    let all = models();
    for line in input.lines() {
        let words: Vec<&str> = line.split_whitespace().collect();
        match words.as_slice() {
            ["models", from, count] => {
                let from: usize = from.parse().unwrap();
                let count: usize = count.parse().unwrap();
                for model in all.iter().skip(from).take(count) {
                    let label = format!("{} {}", model.id, model.formula);
                    writeln!(
                        out,
                        "{}",
                        describe(
                            &label,
                            &model.formula,
                            &model.inputs,
                            &DEFAULT_FORMULA_LIMITS
                        )
                    )
                    .unwrap();
                }
            }
            ["scenario", name] => {
                let (formula, inputs, limits) = scenario(name).unwrap();
                let label = format!("scenario {name}");
                writeln!(out, "{}", describe(&label, &formula, &inputs, &limits)).unwrap();
            }
            ["time", name, repetitions] => {
                eprintln!("{}", timed(name, repetitions.parse().unwrap()));
            }
            [] => {}
            other => panic!("unknown line {other:?}"),
        }
    }
}
