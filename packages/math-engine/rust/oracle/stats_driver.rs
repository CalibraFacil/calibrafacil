//! A stdin → stdout driver of `v1::stats`, for the timings and the work
//! units (natively and in WebAssembly). Not part of the engine crate (it
//! reads a clock); built from a throwaway manifest kept outside the
//! repository, `$DIR/Cargo.toml`:
//!
//! ```toml
//! [package]
//! name = "v1-stats-driver"
//! version = "0.0.0"
//! edition = "2024"
//! publish = false
//! [[bin]]
//! name = "v1-stats-driver"
//! path = "<rust>/oracle/stats_driver.rs"
//! [dependencies]
//! calibra-math-engine = { path = "<rust>/crates/engine", default-features = false, features = ["v1-stats"] }
//! [profile.release]
//! opt-level = 3
//! codegen-units = 1
//! lto = "fat"
//! panic = "abort"
//! overflow-checks = true
//! [workspace]
//! ```
//!
//! ```text
//! cargo build --release --offline                          # native
//! cargo build --release --offline --target wasm32-wasip1   # then: node <rust>/oracle/run-wasi.mjs driver.wasm < cases
//! ```
//!
//! One case per line; degrees of freedom `inf` are the normal distribution:
//!
//! ```text
//! coverage_factor 0.95 10        → 2.228138851986274748395490663201807 0 1 144 <units>
//! bench 200 coverage_factor 0.95 10   → ns per call over 200 calls, and the units of one
//! ```
//!
//! An error is written `ERR <code>`.

use std::io::{BufRead, Write};
use std::time::Instant;

use calibra_math_engine::numeric::bigint::BigInt;
use calibra_math_engine::v1::real::{self, Evaluation, Exact, NumberLimits, RealError, Work};
use calibra_math_engine::v1::stats;

const WIDE: NumberLimits = NumberLimits {
    max_length: 100_000,
    max_digits: 100_000,
    max_exponent: 100_000,
};

fn argument(text: &str, work: &mut Work) -> Result<Option<Exact>, RealError> {
    if text == "inf" {
        return Ok(None);
    }
    if let Some((n, d)) = text.split_once('/') {
        let negative = n.starts_with('-');
        let n = BigInt::parse_decimal(n.trim_start_matches('-')).ok_or(RealError::NumberSyntax { at: 0 })?;
        let n = if negative { n.negated() } else { n };
        let d = BigInt::parse_decimal(d).ok_or(RealError::NumberSyntax { at: 0 })?;
        return Exact::ratio(n, d, work).map(Some);
    }
    real::parse_decimal(text, &WIDE, work).map(Some)
}

fn evaluate(name: &str, args: &[Option<Exact>], work: &mut Work) -> Result<Evaluation, RealError> {
    let missing = || RealError::NumberSyntax { at: 0 };
    let x = args.first().and_then(Option::as_ref).ok_or_else(missing)?;
    let nu = args.get(1).and_then(Option::as_ref);
    match name {
        "normal_cdf" => stats::normal_cdf(x, work),
        "student_t_cdf" => stats::student_t_cdf(x, nu, work),
        "normal_quantile" => stats::normal_quantile(x, work),
        "student_t_quantile" => stats::student_t_quantile(x, nu, work),
        "coverage_factor" => stats::coverage_factor(x, nu, work),
        "student_t_inverse_2t" => stats::student_t_inverse_2t(x, nu.ok_or_else(missing)?, work),
        _ => Err(missing()),
    }
}

fn run(line: &str) -> String {
    let mut parts = line.split_whitespace();
    let Some(name) = parts.next() else {
        return String::new();
    };
    let (reps, name) = if name == "bench" {
        let reps: u32 = parts.next().and_then(|r| r.parse().ok()).unwrap_or(1);
        let Some(name) = parts.next() else {
            return "ERR bench".into();
        };
        (Some(reps), name)
    } else {
        (None, name)
    };
    let mut setup = Work::new(u64::MAX);
    let args: Vec<Option<Exact>> = match parts.map(|t| argument(t, &mut setup)).collect() {
        Ok(args) => args,
        Err(e) => return format!("ERR {}", e.code()),
    };
    if let Some(reps) = reps {
        let start = Instant::now();
        let mut units = 0_u64;
        for _ in 0..reps {
            let mut work = Work::default();
            if let Err(e) = evaluate(name, &args, &mut work) {
                return format!("ERR {}", e.code());
            }
            units = work.spent();
        }
        let ns = start.elapsed().as_nanos() / u128::from(reps.max(1));
        return format!("{ns} {units}");
    }
    let mut work = Work::default();
    match evaluate(name, &args, &mut work) {
        Ok(e) => match real::to_text(&e.value, &mut Work::new(u64::MAX)) {
            Ok(text) => format!(
                "{text} {} {} {} {}",
                u8::from(e.exact),
                e.attempts,
                e.precision,
                work.spent()
            ),
            Err(err) => format!("ERR {}", err.code()),
        },
        Err(e) => format!("ERR {}", e.code()),
    }
}

fn main() {
    let stdin = std::io::stdin();
    let stdout = std::io::stdout();
    let mut out = std::io::BufWriter::new(stdout.lock());
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        let _ = writeln!(out, "{}", run(&line));
        let _ = out.flush();
    }
}
