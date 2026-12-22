//! The request layer's fuzzer (`protocol/tests/fuzz.rs`: valid requests of
//! every operation mutated one to five times, and hostile ones generated from
//! scratch) sent to the real engine instead of a mock. Every request must be
//! answered with a well-formed response, never `ERR_INTERNAL`; a request the
//! reader refuses gets the reader's error; a request it accepts gets a result
//! or a calculation error (or one of the refusals of a Monte Carlo run that
//! depend on two fields, PROTOCOL.md 4.4).
//!
//! The short run is part of the suite. The long one, with the time of every
//! request and the slowest ten:
//!
//! ```text
//! FUZZ_N=20000 FUZZ_SEED=1 cargo test --release -p calibra-math-engine \
//!     calc::tests::fuzz::fuzz_engine_long -- --ignored --nocapture
//! ```
//!
//! `FUZZ_WRITE=<dir>` also writes the requests, one per line (a newline byte
//! of a mutated request replaced by a space, so that the line framing of the
//! module holds), and the native answers, as `requests-<seed>.jsonl` and
//! `native-<seed>.jsonl`, for the run through the WebAssembly module, whose
//! answers must be the same bytes:
//!
//! ```text
//! node oracle/e2e_run-wasi.mjs ../wasm/calibra_math_engine.wasm < $DIR/requests-1.jsonl > $DIR/module-1.jsonl
//! cmp $DIR/native-1.jsonl $DIR/module-1.jsonl
//! ```

#![allow(
    clippy::disallowed_types,
    reason = "the fuzzer times each request; the engine itself has no clock"
)]

use std::collections::BTreeMap;
use std::io::Write;
use std::time::Instant;

use crate::calc::{BUILD, Engine};
use crate::protocol::tests::fuzz::generate;
use crate::protocol::tests::support::{J, Rng, check_response};
use crate::protocol::{ErrorCode, Layer, decode_request, handle};

#[derive(Default, Debug)]
struct Tally {
    requests: u64,
    accepted: u64,
    succeeded: u64,
    codes: BTreeMap<String, u64>,
    operations: BTreeMap<String, u64>,
    slowest: Vec<(u128, String, usize, String)>,
}

/// The refusals of the calculation side that use a request code: the
/// Monte Carlo rules of PROTOCOL.md 4.4, which depend on two fields.
fn calculation_may_raise(code: ErrorCode) -> bool {
    code.layer() == Layer::Calculation
        || matches!(code, ErrorCode::ExclusiveFields | ErrorCode::OutOfRange)
}

fn text_of(value: Option<&J>) -> String {
    match value {
        Some(J::Str(text)) => text.clone(),
        _ => String::new(),
    }
}

fn one(engine: &Engine, bytes: &[u8], tally: &mut Tally) -> String {
    let decoded = decode_request(bytes);
    let start = Instant::now();
    let response = handle(bytes, engine, &BUILD);
    let elapsed = start.elapsed().as_micros();
    let parsed = check_response(&response);
    tally.requests += 1;
    let ok = matches!(parsed.get("ok"), Some(J::Bool(true)));
    let operation = match &decoded {
        Ok(request) => request.operation().name().to_owned(),
        Err(_) => "refused by the reader".to_owned(),
    };
    match &decoded {
        Ok(_) => {
            tally.accepted += 1;
            *tally.operations.entry(operation.clone()).or_insert(0) += 1;
        }
        Err(error) => {
            assert!(!ok, "{response}");
            let code = text_of(parsed.get("error").and_then(|e| e.get("code")));
            assert_eq!(code, error.code.as_str(), "{response}");
        }
    }
    if ok {
        tally.succeeded += 1;
        if let Some(J::Arr(steps)) = parsed.get("result").and_then(|r| r.get("steps")) {
            for step in steps {
                if let Some(error) = step.get("error") {
                    let code = text_of(error.get("code"));
                    assert_ne!(code, "ERR_INTERNAL", "{response}");
                    *tally.codes.entry(format!("step {code}")).or_insert(0) += 1;
                }
            }
        }
    } else {
        let code = text_of(parsed.get("error").and_then(|e| e.get("code")));
        assert_ne!(
            code,
            "ERR_INTERNAL",
            "{}\n{response}",
            String::from_utf8_lossy(bytes)
        );
        if decoded.is_ok() {
            let known = ErrorCode::from_text(&code).unwrap();
            assert!(calculation_may_raise(known), "{code}: {response}");
        }
        *tally.codes.entry(code).or_insert(0) += 1;
    }
    let preview: String = String::from_utf8_lossy(bytes).chars().take(160).collect();
    tally
        .slowest
        .push((elapsed, operation, bytes.len(), preview));
    tally
        .slowest
        .sort_by_key(|entry| std::cmp::Reverse(entry.0));
    tally.slowest.truncate(10);
    response
}

/// Numbers at the edges of binary64 and of the engine: beyond binary64's
/// range on both sides (a literal of `1e400` or `1e-400` has no double, or
/// rounds to zero), at the engine's own limits (`9.99e4931`, `1e-4932`), at
/// binary64's (`1.7976931348623157e308`, `5e-324`, `2.2250738585072014e-308`)
/// and ordinary ones. Finding H3 of the review of 2026-12-18 was a literal
/// beyond binary64 that the second-order layer refused as a malformed
/// formula, `ERR_INTERNAL`.
const EXTREMES: [&str; 18] = [
    "1e400",
    "1e-400",
    "1e4800",
    "1e-4800",
    "9.99e4931",
    "1e-4931",
    "1.7976931348623157e308",
    "1.8e308",
    "5e-324",
    "2e-324",
    "2.2250738585072014e-308",
    "1e300",
    "1e-300",
    "1e22",
    "0",
    "1",
    "0.5",
    "123.456",
];

/// A function the formula layer knows, with its arity.
const CALLS: [(&str, usize); 18] = [
    ("sqrt", 1),
    ("abs", 1),
    ("sin", 1),
    ("cos", 1),
    ("tan", 1),
    ("asin", 1),
    ("acos", 1),
    ("atan", 1),
    ("log", 1),
    ("log10", 1),
    ("exp", 1),
    ("floor", 1),
    ("ceil", 1),
    ("round", 1),
    ("min", 2),
    ("max", 3),
    ("if_zero", 3),
    ("student_t_inverse_2t", 2),
];

fn extreme(rng: &mut Rng) -> &'static str {
    EXTREMES
        .get(rng.below(EXTREMES.len()))
        .copied()
        .unwrap_or("1")
}

/// A random formula over `x0 … x{n-1}` with extreme literals, at most
/// `depth` levels.
fn formula(rng: &mut Rng, symbols: usize, depth: usize) -> String {
    if depth == 0 || rng.chance(3) {
        return if rng.chance(2) {
            format!("x{}", rng.below(symbols))
        } else {
            extreme(rng).to_owned()
        };
    }
    match rng.below(3) {
        0 => {
            let op = ["+", "-", "*", "/", "^"][rng.below(5)];
            format!(
                "({}{op}{})",
                formula(rng, symbols, depth - 1),
                formula(rng, symbols, depth - 1)
            )
        }
        1 => format!("-{}", formula(rng, symbols, depth - 1)),
        _ => {
            let (name, arity) = CALLS[rng.below(CALLS.len())];
            let arguments: Vec<String> = (0..arity)
                .map(|_| formula(rng, symbols, depth - 1))
                .collect();
            format!("{name}({})", arguments.join(","))
        }
    }
}

/// A model whose formula and numbers sit at the edges of binary64 and of the
/// engine, with or without explicit sensitivities, correlations, the
/// second-order assessment and a Monte Carlo run, the formula limits at
/// their ceilings.
pub fn model_with_extremes(rng: &mut Rng) -> Vec<u8> {
    let symbols = 1 + rng.below(3);
    let text = formula(rng, symbols, 4);
    let mut quantities = Vec::new();
    for index in 0..symbols {
        let estimate = if rng.chance(2) { extreme(rng) } else { "1.5" };
        let uncertainty = if rng.chance(2) { extreme(rng) } else { "0.1" };
        let source = match rng.below(4) {
            0 => format!(r#"{{"kind":"rectangular","halfWidth":"{uncertainty}"}}"#),
            1 => format!(
                r#"{{"kind":"typeA","observations":["{estimate}","{}","{uncertainty}"]}}"#,
                extreme(rng)
            ),
            2 => format!(
                r#"{{"kind":"normal","expandedUncertainty":"{uncertainty}","coverageFactor":2}}"#
            ),
            _ => format!(r#"{{"kind":"standard","standardUncertainty":"{uncertainty}"}}"#),
        };
        let estimate_member = if source.contains("typeA") && rng.chance(2) {
            String::new()
        } else {
            format!(r#""estimate":"{estimate}","#)
        };
        // A quantity the formula does not use, or uses inside a function
        // without a derivative, needs an explicit sensitivity: give it one
        // (most of the time), so that most models reach the calculation.
        let unused = !text.contains(&format!("x{index}"));
        let non_smooth = [
            "abs", "floor", "ceil", "round", "min", "max", "if_zero", "student",
        ]
        .iter()
        .any(|name| text.contains(name));
        let sensitivity = if (unused || non_smooth) && !rng.chance(8) || rng.chance(4) {
            format!(r#","sensitivity":"{}""#, extreme(rng))
        } else {
            String::new()
        };
        let degrees = if rng.chance(4) {
            format!(r#","degreesOfFreedom":"{}""#, 1 + rng.below(8))
        } else {
            String::new()
        };
        quantities.push(format!(
            r#""x{index}":{{{estimate_member}"uncertainty":{source}{sensitivity}{degrees}}}"#
        ));
    }
    let relationships = if symbols > 1 && rng.chance(4) {
        r#","relationships":[{"kind":"correlation","between":["x0","x1"],"value":"0.5"}]"#
    } else {
        ""
    };
    let second = if rng.chance(3) { "false" } else { "true" };
    let run = match rng.below(4) {
        0 => r#","monteCarlo":{"kind":"fixed","trials":1000,"seed":1}"#,
        1 => {
            r#","monteCarlo":{"kind":"adaptive","significantDigits":1,"maxTrials":100000,"seed":2}"#
        }
        _ => "",
    };
    format!(
        r#"{{"op":"model.evaluate","options":{{"formulaLimits":{{"maxExponentMagnitude":4931,"maxSignificantDigits":512,"maxNumberLiteralLength":512}},"secondOrder":{second}{run}}},"input":{{"formula":"{text}","quantities":{{{}}}{relationships},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#,
        quantities.join(",")
    )
    .into_bytes()
}

fn run(iterations: u64, seed: u64, write: Option<&str>) -> Tally {
    let engine = Engine::new();
    let mut tally = Tally::default();
    let mut files = write.map(|dir| {
        std::fs::create_dir_all(dir).unwrap();
        (
            std::fs::File::create(format!("{dir}/requests-{seed}.jsonl")).unwrap(),
            std::fs::File::create(format!("{dir}/native-{seed}.jsonl")).unwrap(),
        )
    });
    let mut extremes = Rng(seed ^ 0x00E5_7E3E);
    let mut each = |bytes: &[u8]| {
        let line: Vec<u8> = if files.is_some() {
            bytes
                .iter()
                .map(|&byte| if byte == b'\n' { b' ' } else { byte })
                .collect()
        } else {
            bytes.to_vec()
        };
        let response = one(&engine, &line, &mut tally);
        if let Some((requests, answers)) = files.as_mut() {
            requests.write_all(&line).unwrap();
            requests.write_all(b"\n").unwrap();
            answers.write_all(response.as_bytes()).unwrap();
            answers.write_all(b"\n").unwrap();
        }
    };
    // One request in four is a model at the edges of binary64 (H3); the
    // rest are the request layer's fuzzer's.
    generate(iterations, seed, |bytes| {
        if extremes.chance(4) {
            let model = model_with_extremes(&mut extremes);
            each(&model);
        } else {
            each(bytes);
        }
    });
    tally
}

#[test]
fn a_short_fuzz_run_through_the_engine() {
    let tally = run(2_000, 20_261_218, None);
    assert_eq!(tally.requests, 2_000);
    assert!(tally.succeeded > 0);
}

#[test]
#[ignore = "long: FUZZ_N requests from FUZZ_SEED; see the module documentation"]
fn fuzz_engine_long() {
    let count = std::env::var("FUZZ_N")
        .ok()
        .and_then(|text| text.parse().ok())
        .unwrap_or(20_000);
    let seed = std::env::var("FUZZ_SEED")
        .ok()
        .and_then(|text| text.parse().ok())
        .unwrap_or(1);
    let write = std::env::var("FUZZ_WRITE").ok();
    let start = Instant::now();
    let tally = run(count, seed, write.as_deref());
    println!(
        "seed {seed}: {} requests in {:.1} s, {} accepted by the reader, {} answered with a result",
        tally.requests,
        start.elapsed().as_secs_f64(),
        tally.accepted,
        tally.succeeded
    );
    println!("operations: {:?}", tally.operations);
    println!("codes: {:?}", tally.codes);
    for (micros, operation, size, preview) in &tally.slowest {
        println!("slow: {micros} us {operation} {size} B {preview}");
    }
}
