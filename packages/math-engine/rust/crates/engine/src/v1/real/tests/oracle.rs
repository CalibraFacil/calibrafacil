//! Comparison with the references of `oracle/real_sweep.py`.
//!
//! A reference line is `function <TAB> arguments <TAB> expected <TAB> exact
//! <TAB> kind <TAB> hardness`. The committed tables (`tables/*.tsv`) run in
//! every `cargo test`; the full sweeps are `#[ignore]`d and read the
//! directory named by `V1_REAL_ORACLE_DIR`:
//!
//! ```text
//! uv run --with mpmath python oracle/real_sweep.py sweep exp 100000 1 $DIR/exp.tsv   # each function
//! uv run --with mpmath python oracle/real_sweep.py rn34 100000 1 $DIR/rn34.tsv
//! uv run --with mpmath python oracle/real_sweep.py extreme all 300 1 $DIR/extreme.tsv
//! uv run --with mpmath python oracle/real_sweep.py extreme-deep all 6 1 $DIR/extreme-deep.tsv
//! V1_REAL_ORACLE_DIR=$DIR cargo test --release -p calibra-math-engine --features v1-real \
//!     v1::real::tests::oracle::sweep -- --ignored --nocapture
//! ```

use std::collections::BTreeMap;

use crate::numeric::bigint::BigInt;
use crate::v1::real::{self, Evaluation, Exact, NumberLimits, RealError, Work};

const WIDE: NumberLimits = NumberLimits {
    max_length: 100_000,
    max_digits: 100_000,
    max_exponent: 100_000,
};

pub fn argument(text: &str, work: &mut Work) -> Result<Exact, RealError> {
    if let Some((n, d)) = text.split_once('/') {
        let n = BigInt::parse_decimal(n).unwrap();
        let d = BigInt::parse_decimal(d).unwrap();
        return Exact::ratio(n, d, work);
    }
    real::parse_decimal(text, &WIDE, work)
}

pub fn evaluate(name: &str, args: &[Exact], work: &mut Work) -> Result<Evaluation, RealError> {
    let x = &args[0];
    match name {
        "sqrt" => real::sqrt(x, work),
        "exp" => real::exp(x, work),
        "ln" | "log" => real::log(x, work),
        "log10" => real::log10(x, work),
        "sin" => real::sin(x, work),
        "cos" => real::cos(x, work),
        "tan" => real::tan(x, work),
        "asin" => real::asin(x, work),
        "acos" => real::acos(x, work),
        "atan" => real::atan(x, work),
        "pow" => real::pow(x, &args[1], work),
        _ => panic!("unknown function {name}"),
    }
}

/// What one function's cases gave.
#[derive(Debug, Default)]
pub struct Tally {
    pub cases: usize,
    pub mismatches: Vec<String>,
    pub oracle_undecided: usize,
    pub exact_cases: usize,
    pub errors: BTreeMap<String, usize>,
    /// Attempts of Ziv's loop → cases.
    pub attempts: BTreeMap<u32, usize>,
    pub max_precision: usize,
    pub max_work: u64,
    /// The hardest case decided: (hardness, line).
    pub hardest: (u32, String),
}

fn bump(count: &mut usize) {
    *count = count.saturating_add(1);
}

/// Runs one reference line; `None` for a line that is not one.
pub fn check_line(line: &str, tally: &mut Tally) {
    let fields: Vec<&str> = line.split('\t').collect();
    if fields.len() < 6 {
        return;
    }
    let (name, args_text, expected, exact) = (fields[0], fields[1], fields[2], fields[3]);
    let hardness: u32 = fields[5].parse().unwrap_or(0);
    if expected == "UNDECIDED" || expected.starts_with("DISAGREE") {
        tally.oracle_undecided = tally.oracle_undecided.saturating_add(1);
        return;
    }
    tally.cases = tally.cases.saturating_add(1);
    let mut work = Work::default();
    let args: Result<Vec<Exact>, RealError> = args_text
        .split(' ')
        .map(|a| argument(a, &mut work))
        .collect();
    let args = match args {
        Ok(args) => args,
        Err(error) => {
            if error.code() != expected {
                tally
                    .mismatches
                    .push(format!("{line}\n    argument {}", error.code()));
            }
            return;
        }
    };
    let mut work = Work::default();
    if name == "rn34" {
        let got = real::to_text(&args[0], &mut work).unwrap();
        if got != expected {
            tally.mismatches.push(format!("{line}\n    got {got}"));
        }
        return;
    }
    match evaluate(name, &args, &mut work) {
        Ok(evaluation) => {
            let got = real::to_text(&evaluation.value, &mut work).unwrap();
            let exact_got = if evaluation.exact { "1" } else { "0" };
            if got != expected || exact_got != exact {
                tally
                    .mismatches
                    .push(format!("{line}\n    got {got} exact {exact_got}"));
                return;
            }
            if evaluation.exact {
                tally.exact_cases = tally.exact_cases.saturating_add(1);
            } else {
                bump(tally.attempts.entry(evaluation.attempts).or_default());
                tally.max_precision = tally.max_precision.max(evaluation.precision);
            }
            tally.max_work = tally.max_work.max(work.spent());
            if hardness > tally.hardest.0 {
                tally.hardest = (hardness, line.to_owned());
            }
        }
        Err(error) => {
            if error.code() != expected {
                tally
                    .mismatches
                    .push(format!("{line}\n    got {}", error.code()));
                return;
            }
            bump(tally.errors.entry(error.code().to_owned()).or_default());
        }
    }
}

pub fn check_text(text: &str) -> BTreeMap<String, Tally> {
    let mut tallies: BTreeMap<String, Tally> = BTreeMap::new();
    for line in text.lines() {
        let name = line.split('\t').next().unwrap_or("").to_owned();
        if name.is_empty() {
            continue;
        }
        check_line(line, tallies.entry(name).or_default());
    }
    tallies
}

fn report(tallies: &BTreeMap<String, Tally>) -> usize {
    let mut failures = 0_usize;
    for (name, t) in tallies {
        println!(
            "{name}: {} cases, {} mismatches, {} exact, oracle undecided {}, errors {:?}, attempts {:?}, max precision {}, max work {}, hardest {} digits",
            t.cases,
            t.mismatches.len(),
            t.exact_cases,
            t.oracle_undecided,
            t.errors,
            t.attempts,
            t.max_precision,
            t.max_work,
            t.hardest.0
        );
        if !t.hardest.1.is_empty() {
            println!("    hardest: {}", t.hardest.1);
        }
        for m in t.mismatches.iter().take(20) {
            println!("  MISMATCH {m}");
        }
        failures = failures.saturating_add(t.mismatches.len());
    }
    failures
}

macro_rules! table {
    ($name:ident, $file:literal) => {
        #[test]
        fn $name() {
            let tallies = check_text(include_str!(concat!("../tables/", $file)));
            assert!(!tallies.is_empty());
            assert_eq!(report(&tallies), 0);
        }
    };
}

table!(table_sqrt, "sqrt.tsv");
table!(table_exp, "exp.tsv");
table!(table_ln, "ln.tsv");
table!(table_log10, "log10.tsv");
table!(table_sin, "sin.tsv");
table!(table_cos, "cos.tsv");
table!(table_tan, "tan.tsv");
table!(table_asin, "asin.tsv");
table!(table_acos, "acos.tsv");
table!(table_atan, "atan.tsv");
table!(table_pow, "pow.tsv");
table!(table_rn34, "rn34.tsv");
// Hard cases at extreme magnitudes (`oracle/real_sweep.py extreme`): results
// or arguments far from 1 decided above the 640 bits where `ln` and `atan`
// switch to correction steps. The `ln`, `log10` and `pow` rows include
// cases that the correction step of `ln` once refused at every precision
// (`ERR_ROUNDING_UNDECIDED`).
table!(table_extreme, "extreme.tsv");

#[test]
#[ignore = "reads the oracle sweeps named by V1_REAL_ORACLE_DIR; see the module documentation"]
fn sweep() {
    let dir = std::env::var("V1_REAL_ORACLE_DIR").expect("V1_REAL_ORACLE_DIR");
    let mut paths: Vec<_> = std::fs::read_dir(&dir)
        .unwrap()
        .map(|e| e.unwrap().path())
        .filter(|p| p.extension().is_some_and(|e| e == "tsv"))
        .collect();
    paths.sort();
    let mut failures = 0_usize;
    for path in paths {
        println!("== {}", path.display());
        let text = std::fs::read_to_string(&path).unwrap();
        failures = failures.saturating_add(report(&check_text(&text)));
    }
    assert_eq!(failures, 0);
}

/// The independent review's hardest legal arguments: for a random 34-digit
/// midpoint `m`, the best continued-fraction convergent of `f^−1(m)` with
/// numerator and denominator below `2^16383`, so that `f(x)` lies about
/// `2^−32 700` from a rounding boundary and needs about 42 000 bits
/// (`oracle/real_sweep.py maxhard all 16383 9`; the worst case of each of
/// seven functions). Each must be right and take less than a quarter of the
/// default budget. Release only: a debug build takes minutes.
#[test]
#[ignore = "about 0.2 s a case in release, minutes in debug; run with --release -- --ignored"]
fn hardest_legal_arguments_within_a_quarter_of_the_budget() {
    use crate::v1::real::DEFAULT_WORK_LIMIT;
    let text = include_str!("../tables/maxhard.tsv");
    let mut checked = 0_usize;
    for line in text.lines() {
        let fields: Vec<&str> = line.split('\t').collect();
        let (name, args_text, expected) = (fields[0], fields[1], fields[2]);
        let mut setup = Work::new(u64::MAX);
        let args: Vec<Exact> = args_text
            .split(' ')
            .map(|a| argument(a, &mut setup).unwrap())
            .collect();
        let mut work = Work::new(DEFAULT_WORK_LIMIT / 4);
        let evaluation = evaluate(name, &args, &mut work)
            .unwrap_or_else(|e| panic!("{name}: {e} after {} units", work.spent()));
        let got = real::to_text(&evaluation.value, &mut Work::new(u64::MAX)).unwrap();
        assert_eq!(got, expected, "{name}");
        println!(
            "{name}: {} units ({} % of the budget), {} attempts, {} bits",
            work.spent(),
            work.spent().saturating_mul(100) / DEFAULT_WORK_LIMIT,
            evaluation.attempts,
            evaluation.precision
        );
        checked = checked.saturating_add(1);
    }
    assert_eq!(checked, 7);
}
