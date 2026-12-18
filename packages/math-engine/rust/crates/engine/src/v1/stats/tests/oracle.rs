//! Comparison with the references of `oracle/stats_sweep.py`.
//!
//! A reference line is `function <TAB> arguments <TAB> expected <TAB> exact
//! <TAB> kind <TAB> hardness`; degrees of freedom `inf` are the normal
//! distribution. The committed tables (`tables/*.tsv`) run in every `cargo
//! test`; the full sweeps are `#[ignore]`d and read the directory named by
//! `V1_STATS_ORACLE_DIR`:
//!
//! ```text
//! uv run --with mpmath python oracle/stats_sweep.py sweep coverage_factor 100000 1 $DIR/coverage_factor.tsv
//! V1_STATS_ORACLE_DIR=$DIR cargo test --release -p calibra-math-engine --features v1-stats \
//!     v1::stats::tests::oracle::sweep -- --ignored --nocapture
//! ```

use std::collections::BTreeMap;

use crate::numeric::bigint::BigInt;
use crate::v1::real::{self, Evaluation, Exact, NumberLimits, RealError, Work};
use crate::v1::stats;

const WIDE: NumberLimits = NumberLimits {
    max_length: 100_000,
    max_digits: 100_000,
    max_exponent: 100_000,
};

pub fn argument(text: &str, work: &mut Work) -> Result<Exact, RealError> {
    if let Some((n, d)) = text.split_once('/') {
        let n = BigInt::parse_decimal(n.trim_start_matches('-')).unwrap();
        let n = if text.starts_with('-') {
            n.negated()
        } else {
            n
        };
        let d = BigInt::parse_decimal(d).unwrap();
        return Exact::ratio(n, d, work);
    }
    real::parse_decimal(text, &WIDE, work)
}

pub fn evaluate(
    name: &str,
    args: &[Option<Exact>],
    work: &mut Work,
) -> Result<Evaluation, RealError> {
    let x = args[0].as_ref().unwrap();
    let nu = args.get(1).and_then(Option::as_ref);
    match name {
        "normal_cdf" => stats::normal_cdf(x, work),
        "student_t_cdf" => stats::student_t_cdf(x, nu, work),
        "normal_quantile" => stats::normal_quantile(x, work),
        "student_t_quantile" => stats::student_t_quantile(x, nu, work),
        "coverage_factor" => stats::coverage_factor(x, nu, work),
        "student_t_inverse_2t" => stats::student_t_inverse_2t(x, nu.unwrap(), work),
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
    pub attempts: BTreeMap<u32, usize>,
    pub max_precision: usize,
    pub max_work: u64,
    pub total_work: u128,
    pub hardest: (u32, String),
    pub costliest: (u64, String),
}

fn bump(count: &mut usize) {
    *count = count.saturating_add(1);
}

pub fn check_line(line: &str, tally: &mut Tally) {
    let fields: Vec<&str> = line.split('\t').collect();
    if fields.len() < 6 {
        return;
    }
    let (name, args_text, expected, exact) = (fields[0], fields[1], fields[2], fields[3]);
    let hardness: u32 = fields[5].parse().unwrap_or(0);
    if expected == "UNDECIDED" {
        bump(&mut tally.oracle_undecided);
        return;
    }
    bump(&mut tally.cases);
    let mut setup = Work::new(u64::MAX);
    let parsed: Result<Vec<Option<Exact>>, RealError> = args_text
        .split(' ')
        .map(|a| {
            if a == "inf" {
                Ok(None)
            } else {
                argument(a, &mut setup).map(Some)
            }
        })
        .collect();
    let args = match parsed {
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
    match evaluate(name, &args, &mut work) {
        Ok(evaluation) => {
            let got = real::to_text(&evaluation.value, &mut Work::new(u64::MAX)).unwrap();
            let exact_got = if evaluation.exact { "1" } else { "0" };
            if got != expected || exact_got != exact {
                tally
                    .mismatches
                    .push(format!("{line}\n    got {got} exact {exact_got}"));
                return;
            }
            if evaluation.exact {
                bump(&mut tally.exact_cases);
            } else {
                bump(tally.attempts.entry(evaluation.attempts).or_default());
                tally.max_precision = tally.max_precision.max(evaluation.precision);
            }
            if hardness > tally.hardest.0 && hardness < 99 {
                tally.hardest = (hardness, line.to_owned());
            }
        }
        Err(error) => {
            if error.code() != expected {
                tally.mismatches.push(format!("{line}\n    got {error:?}"));
                return;
            }
            bump(tally.errors.entry(error.code().to_owned()).or_default());
        }
    }
    tally.max_work = tally.max_work.max(work.spent());
    tally.total_work = tally.total_work.saturating_add(u128::from(work.spent()));
    if work.spent() > tally.costliest.0 {
        tally.costliest = (work.spent(), line.to_owned());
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

pub fn report(tallies: &BTreeMap<String, Tally>) -> usize {
    let mut failures = 0_usize;
    for (name, t) in tallies {
        let mean = t
            .total_work
            .checked_div(u128::try_from(t.cases.max(1)).unwrap())
            .unwrap_or(0);
        println!(
            "{name}: {} cases, {} mismatches, {} exact, oracle undecided {}, errors {:?}, attempts {:?}, max precision {}, mean work {mean}, max work {}, hardest {} digits",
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
        if !t.costliest.1.is_empty() {
            println!("    costliest: {}", t.costliest.1);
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

table!(table_normal_cdf, "normal_cdf.tsv");
table!(table_student_t_cdf, "student_t_cdf.tsv");
table!(table_normal_quantile, "normal_quantile.tsv");
table!(table_student_t_quantile, "student_t_quantile.tsv");
table!(table_coverage_factor, "coverage_factor.tsv");
table!(table_student_t_inverse_2t, "student_t_inverse_2t.tsv");
table!(table_gum_g2, "gum_g2.tsv");

#[test]
#[ignore = "reads the oracle sweeps named by V1_STATS_ORACLE_DIR; see the module documentation"]
fn sweep() {
    let dir = std::env::var("V1_STATS_ORACLE_DIR").expect("V1_STATS_ORACLE_DIR");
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
