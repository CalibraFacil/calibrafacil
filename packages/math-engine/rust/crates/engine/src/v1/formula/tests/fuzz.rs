//! A fuzzer over arbitrary text and mutated formulas.
//!
//! Each input is parsed under limits drawn at random (the defaults, the
//! ceilings, or values between the minimum and the ceiling); a formula that
//! parses is evaluated and differentiated at values drawn at random under a
//! work budget drawn at random. It asserts: no panic; every error has a code
//! of PROTOCOL.md section 6 and none is `ERR_INTERNAL`; an accepted formula
//! respects its limits and its normal form reads back as the same tree; the
//! value of a differentiation is the evaluation's when both succeed.
//!
//! The short run is part of the suite; the long one is
//! `V1_FORMULA_FUZZ_N=1000000 cargo test --release … fuzz_long -- --ignored --nocapture`.

use std::collections::BTreeMap;

use crate::v1::formula::{EvalError, Formula, FormulaError, FormulaLimits, Limit, Quantiles};
use crate::v1::real::{Exact, RealError, Work};

use super::properties::{Shape, generate, render};
use super::support::{Rng, exact};

const CODES: [&str; 12] = [
    "ERR_DERIVATIVE_UNDEFINED",
    "ERR_FORMULA_SYNTAX",
    "ERR_FORMULA_LIMIT",
    "ERR_UNKNOWN_FUNCTION",
    "ERR_WRONG_ARITY",
    "ERR_RESULT_RANGE",
    "ERR_DOMAIN",
    "ERR_DIVISION_BY_ZERO",
    "ERR_WORK_EXCEEDED",
    "ERR_ROUNDING_UNDECIDED",
    "ERR_NON_DIFFERENTIABLE_MODEL",
    "ERR_ARGUMENT_RANGE",
];

/// Any quantile: a fixed value, or a domain error for `alpha` = 1/2.
struct AnyQuantiles;

impl Quantiles for AnyQuantiles {
    fn student_t_inverse_2t(
        &self,
        alpha: &Exact,
        _: &Exact,
        _: &mut Work,
    ) -> Result<Exact, RealError> {
        if *alpha == exact("0.5") {
            return Err(RealError::Domain {
                function: crate::v1::real::Function::Sqrt,
                arguments: Vec::new(),
            });
        }
        Ok(exact("2.5"))
    }
}

const ALPHABET: &[&str] = &[
    "x",
    "y",
    "z",
    "q",
    "_",
    "1",
    "0",
    ".",
    "e",
    "E",
    "+",
    "-",
    "*",
    "/",
    "^",
    "(",
    ")",
    ",",
    " ",
    "\t",
    "\n",
    "9",
    "5",
    "sqrt(",
    "min(",
    "max(",
    "if_zero(",
    "pi()",
    "student_t_inverse_2t(",
    "log(",
    "exp(",
    "abs(",
    "floor(",
    "round(",
    "tan(",
    "asin(",
    "acos(",
    "e-",
    "e+",
    "1e12",
    "1e13",
    "é",
    "😀",
    "\u{0}",
    "\u{a0}",
    "$",
    "#",
    "1e4931",
    ".5",
    "0.0000001",
    ")(",
    ",,",
    "^-",
    "--",
];

fn random_limits(rng: &mut Rng) -> FormulaLimits {
    match rng.below(4) {
        0 => FormulaLimits::DEFAULT,
        1 => FormulaLimits::CEILING,
        _ => {
            let mut limits = FormulaLimits::DEFAULT;
            for limit in Limit::ALL {
                if rng.chance(1, 3) {
                    let span = u64::from(limit.ceiling() - limit.minimum()) + 1;
                    let offset = if rng.chance(1, 2) {
                        rng.below(span.min(16))
                    } else {
                        rng.below(span)
                    };
                    let value = u64::from(limit.minimum()) + offset;
                    limits.set(limit, value).unwrap();
                }
            }
            limits
        }
    }
}

fn hostile(rng: &mut Rng) -> String {
    let n = 1 + rng.index(30_000);
    match rng.below(10) {
        0 => format!("{}x{}", "(".repeat(n), ")".repeat(n)),
        1 => format!("{}x", "-".repeat(n)),
        2 => format!("{}x", "+".repeat(n)),
        3 => vec!["x"; n].join("+"),
        4 => format!("min({})", vec!["x"; n].join(",")),
        5 => "9".repeat(n),
        6 => format!("x{}", "^x".repeat(n)),
        7 => format!("{}x", "sqrt(".repeat(n)),
        8 => format!("1e{}", "9".repeat(n)),
        _ => "abs(".repeat(n),
    }
}

fn mutate(text: &str, rng: &mut Rng) -> String {
    let mut chars: Vec<char> = text.chars().collect();
    for _ in 0..1 + rng.below(4) {
        let at = if chars.is_empty() {
            0
        } else {
            rng.index(chars.len() + 1)
        };
        match rng.below(6) {
            0 if at < chars.len() => {
                chars.remove(at);
            }
            1 => {
                let piece: Vec<char> = rng.pick(ALPHABET).chars().collect();
                chars.splice(at..at, piece);
            }
            2 if !chars.is_empty() => {
                let to = (at + 1 + rng.index(8)).min(chars.len());
                let from = at.min(to);
                let range: Vec<char> = chars[from..to].to_vec();
                chars.splice(from..from, range);
            }
            3 => chars.truncate(at),
            4 if at < chars.len() => {
                let piece = rng.pick(ALPHABET).chars().next().unwrap_or('x');
                chars[at] = piece;
            }
            _ => {
                let from = at.min(chars.len());
                let to = (from + rng.index(6)).min(chars.len());
                chars.drain(from..to);
            }
        }
    }
    chars.into_iter().collect()
}

fn random_text(rng: &mut Rng) -> String {
    match rng.below(10) {
        0 => {
            let count = rng.index(80);
            let bytes: Vec<u8> = (0..count)
                .map(|_| u8::try_from(rng.below(256)).unwrap())
                .collect();
            String::from_utf8_lossy(&bytes).into_owned()
        }
        1 => {
            let count = rng.index(40);
            (0..count).map(|_| *rng.pick(ALPHABET)).collect()
        }
        2 => hostile(rng),
        _ => {
            let shape = Shape {
                irrational: true,
                smooth_in_names: rng.chance(1, 2),
            };
            let depth = 1 + u32::try_from(rng.below(6)).unwrap();
            let g = generate(rng, depth, shape, false);
            let text = render(&g, rng);
            if rng.chance(1, 4) {
                text
            } else {
                mutate(&text, rng)
            }
        }
    }
}

fn random_value(rng: &mut Rng) -> Exact {
    let choices = [
        "0",
        "1",
        "-1",
        "2",
        "0.5",
        "-0.5",
        "1e300",
        "-1e-300",
        "3.14159",
        "1e12",
        "123456789.123456789",
        "0.9999999999999999999999999999999999",
        "1e-4931",
        "7",
        "1/3",
        "-2/7",
    ];
    let text = *rng.pick(&choices);
    exact(text)
}

fn check_formula_error(error: &FormulaError, limits: &FormulaLimits) {
    assert!(CODES.contains(&error.code()), "{error}");
    if let FormulaError::Limit { limit, maximum } = error {
        assert_eq!(limits.get(*limit), *maximum);
    }
}

fn check_eval_error(error: &EvalError, source: &str) {
    assert!(CODES.contains(&error.code()), "{source:?}: {error}");
    assert!(
        !error.params().iter().any(|(_, v)| v == "?"),
        "{source:?}: {error}"
    );
}

/// What one run saw.
#[derive(Debug, Default)]
pub struct Tally {
    pub inputs: u64,
    pub parsed: u64,
    pub evaluated: u64,
    pub differentiated: u64,
    pub codes: BTreeMap<&'static str, u64>,
    pub max_text: usize,
    pub max_nodes: usize,
}

pub fn one(rng: &mut Rng, tally: &mut Tally) {
    let text = random_text(rng);
    let limits = random_limits(rng);
    tally.inputs += 1;
    tally.max_text = tally.max_text.max(text.len());
    let formula = match Formula::parse(&text, &limits) {
        Ok(f) => f,
        Err(error) => {
            check_formula_error(&error, &limits);
            *tally.codes.entry(error.code()).or_default() += 1;
            return;
        }
    };
    tally.parsed += 1;
    tally.max_nodes = tally.max_nodes.max(formula.node_count());
    assert!(formula.node_count() <= usize::try_from(limits.get(Limit::AstNodes)).unwrap());
    assert!(formula.depth() <= usize::try_from(limits.get(Limit::AstDepth)).unwrap());
    let back = Formula::parse(formula.normal_form(), &FormulaLimits::UNBOUNDED)
        .unwrap_or_else(|e| panic!("{text:?} → {:?}: {e}", formula.normal_form()));
    assert_eq!(back, formula, "{text:?}");
    assert_eq!(back.normal_form(), formula.normal_form());
    let values: BTreeMap<String, Exact> = formula
        .variables()
        .map(|name| (name.to_owned(), random_value(rng)))
        .collect();
    let budget = 10_u64.pow(4 + u32::try_from(rng.below(4)).unwrap());
    let mut work = Work::new(budget);
    let value = formula.evaluate(&values, &AnyQuantiles, &mut work);
    match &value {
        Ok(_) => tally.evaluated += 1,
        Err(error) => {
            check_eval_error(error, &text);
            *tally.codes.entry(error.code()).or_default() += 1;
        }
    }
    let wanted: Vec<&str> = formula.variables().filter(|_| rng.chance(1, 2)).collect();
    let mut work = Work::new(budget.saturating_mul(4));
    match formula.differentiate(&values, &wanted, &AnyQuantiles, &mut work) {
        Ok(result) => {
            tally.differentiated += 1;
            if let Ok(value) = &value {
                assert_eq!(&result.value, value, "{text:?}");
            }
            assert_eq!(result.sensitivities.len(), {
                let mut w = wanted.clone();
                w.sort_unstable();
                w.dedup();
                w.len()
            });
        }
        Err(error) => {
            check_eval_error(&error, &text);
            *tally.codes.entry(error.code()).or_default() += 1;
        }
    }
}

#[test]
fn fuzz_short() {
    let mut rng = Rng(0xF022_0001);
    let mut tally = Tally::default();
    for _ in 0..4000 {
        one(&mut rng, &mut tally);
    }
    assert!(tally.parsed > 400, "{tally:?}");
    assert!(tally.evaluated > 100, "{tally:?}");
}

/// The process's peak resident memory, in KiB (Linux).
fn peak_kib() -> u64 {
    std::fs::read_to_string("/proc/self/status")
        .ok()
        .and_then(|s| {
            s.lines()
                .find(|l| l.starts_with("VmHWM:"))
                .and_then(|l| l.split_whitespace().nth(1).and_then(|v| v.parse().ok()))
        })
        .unwrap_or(0)
}

#[test]
#[ignore = "the long run: V1_FORMULA_FUZZ_N inputs (default 1 000 000), release"]
#[allow(clippy::disallowed_types, reason = "the test measures time")]
fn fuzz_long() {
    let n: u64 = std::env::var("V1_FORMULA_FUZZ_N")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(1_000_000);
    let seed: u64 = std::env::var("V1_FORMULA_FUZZ_SEED")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(0xF022_0002);
    let mut rng = Rng(seed);
    let mut tally = Tally::default();
    let start = std::time::Instant::now();
    let mut slowest = (std::time::Duration::ZERO, 0_u64);
    let peak_before = peak_kib();
    for i in 0..n {
        let t = std::time::Instant::now();
        let state = rng.0;
        one(&mut rng, &mut tally);
        let took = t.elapsed();
        if took > slowest.0 {
            slowest = (took, state);
        }
        if i % 100_000 == 99_999 {
            println!(
                "{} inputs, {:?}, peak {} KiB",
                i + 1,
                start.elapsed(),
                peak_kib()
            );
        }
    }
    println!("{tally:#?}");
    println!(
        "elapsed {:?}; slowest input {:?} (rng state {:#x}); peak memory {} KiB (before the run {} KiB)",
        start.elapsed(),
        slowest.0,
        slowest.1,
        peak_kib(),
        peak_before
    );
}
