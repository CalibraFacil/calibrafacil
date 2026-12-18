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
//! FUZZ_N=20000 FUZZ_SEED=1 cargo test --release -p calibra-math-engine --features v1 \
//!     v1::calc::tests::fuzz::fuzz_engine_long -- --ignored --nocapture
//! ```
//!
//! `FUZZ_WRITE=<dir>` also writes the requests, one per line (a newline byte
//! of a mutated request replaced by a space, so that the line framing of the
//! module holds), and the native answers, for the run through the
//! WebAssembly module (`oracle/e2e_fuzz_wasm.sh`).

#![allow(
    clippy::disallowed_types,
    reason = "the fuzzer times each request; the engine itself has no clock"
)]

use std::collections::BTreeMap;
use std::io::Write;
use std::time::Instant;

use crate::v1::calc::{BUILD, Engine};
use crate::v1::protocol::tests::fuzz::generate;
use crate::v1::protocol::tests::support::{J, check_response};
use crate::v1::protocol::{ErrorCode, Layer, decode_request, handle};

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
    generate(iterations, seed, |bytes| {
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
