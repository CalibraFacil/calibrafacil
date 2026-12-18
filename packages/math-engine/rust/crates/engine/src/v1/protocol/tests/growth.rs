//! Growth laws. The deterministic ones count the bytes the reader looks at
//! (the request once, and the stretch before a tag a second time), so they
//! hold on any machine. The wall-clock and peak-memory laws are measured by
//! the ignored `probe` below, run one shape and size at a time.

use crate::v1::protocol::{ErrorCode, decode_request, decode_request_scanned};

use super::shapes::{
    ModelShape, evaluate_values, formula_check, metadata_wide, model, spaces, type_a, worksheet,
};
use super::support::Rng;

fn linear(bytes: &[u8]) -> usize {
    let (outcome, scanned) = decode_request_scanned(bytes);
    if let Err(error) = outcome {
        panic!("refused: {error}");
    }
    assert!(
        scanned <= bytes.len().saturating_mul(3).saturating_add(64),
        "{scanned} bytes scanned of {}",
        bytes.len()
    );
    scanned
}

fn doubles(small: usize, large: usize) -> bool {
    large.saturating_mul(100) <= small.saturating_mul(230).saturating_add(20_000)
}

fn shape(quantities: usize, observations: usize, pairs: bool, op_last: bool) -> ModelShape {
    ModelShape {
        quantities,
        observations,
        metadata: 4,
        all_pairs: pairs,
        op_last,
    }
}

#[test]
fn reading_is_linear_in_the_quantities() {
    let mut rng = Rng(1);
    let mut previous = 0usize;
    for quantities in [32usize, 64, 128, 256] {
        for op_last in [false, true] {
            let text = model(&shape(quantities, 0, false, op_last), &mut rng);
            let scanned = linear(text.as_bytes());
            if !op_last && previous > 0 {
                assert!(doubles(previous, scanned));
            }
            if !op_last {
                previous = scanned;
            }
        }
    }
}

#[test]
fn reading_is_linear_in_the_observations() {
    let mut rng = Rng(2);
    let mut previous = 0usize;
    for observations in [1250usize, 2500, 5000, 10_000] {
        let text = type_a(observations, &mut rng);
        let scanned = linear(text.as_bytes());
        if previous > 0 {
            assert!(doubles(previous, scanned));
        }
        previous = scanned;
    }
    let text = model(&shape(10, 10_000, false, true), &mut rng);
    linear(text.as_bytes());
}

#[test]
fn reading_is_linear_in_the_relationships() {
    let mut rng = Rng(3);
    let mut previous = 0usize;
    for quantities in [64usize, 128, 256] {
        let text = model(&shape(quantities, 0, true, true), &mut rng);
        let scanned = linear(text.as_bytes());
        if previous > 0 {
            assert!(
                scanned <= previous.saturating_mul(5),
                "pairs grow with the square of the quantities"
            );
        }
        previous = scanned;
    }
}

#[test]
fn reading_is_linear_in_metadata_formula_and_whitespace() {
    let mut rng = Rng(4);
    linear(metadata_wide(256, 32, &mut rng).as_bytes());
    linear(formula_check(20_000).as_bytes());
    let blank = spaces(16_777_216);
    let scanned = linear(&blank);
    assert!(scanned <= blank.len().saturating_add(64));
}

#[test]
fn reading_is_linear_in_the_values_and_the_steps_of_a_worksheet() {
    let mut rng = Rng(5);
    let mut previous = 0usize;
    for (values, steps) in [
        (1024usize, 256usize),
        (2048, 512),
        (4096, 1024),
        (8192, 2048),
        (16_384, 4096),
    ] {
        for op_last in [false, true] {
            let text = worksheet(values, steps, 24, op_last, &mut rng);
            let scanned = linear(text.as_bytes());
            if op_last {
                assert!(scanned <= text.len().saturating_mul(2).saturating_add(64));
            } else {
                if previous > 0 {
                    assert!(doubles(previous, scanned));
                }
                previous = scanned;
            }
        }
    }
    // At its caps a worksheet of long formulas is bounded by the request
    // size: 800 formulas of 20 000 bytes and 16 384 values are 16.3 MB.
    let largest = worksheet(16_384, 800, 20_000, true, &mut rng);
    assert!(largest.len() > 16_000_000 && largest.len() < 16_777_216);
    let scanned = linear(largest.as_bytes());
    assert!(scanned <= largest.len().saturating_mul(2).saturating_add(64));
}

#[test]
fn a_worksheet_beyond_its_caps_is_refused_at_the_first_excess_item() {
    let mut rng = Rng(6);
    let text = worksheet(1, 100_000, 8, false, &mut rng);
    let (outcome, scanned) = decode_request_scanned(text.as_bytes());
    let error = outcome.unwrap_err();
    assert_eq!(error.code, ErrorCode::CollectionTooLarge);
    assert_eq!(error.path, "input.steps[4096]");
    assert!(scanned < 192_000, "{scanned} of {}", text.len());

    let text = worksheet(100_000, 1, 8, false, &mut rng);
    let (outcome, scanned) = decode_request_scanned(text.as_bytes());
    let error = outcome.unwrap_err();
    assert_eq!(error.code, ErrorCode::CollectionTooLarge);
    assert_eq!(error.path, "input.values.v16384");
    assert!(scanned < 640_000, "{scanned} of {}", text.len());

    let mut repeated = String::from(
        r#"{"op":"formula.evaluateSteps","input":{"values":{},"steps":[{"name":"a","formula":"1"}"#,
    );
    for _ in 0..200_000 {
        repeated.push_str(r#",{"name":"a","formula":"1"}"#);
    }
    repeated.push_str("]}}");
    let (outcome, scanned) = decode_request_scanned(repeated.as_bytes());
    assert_eq!(outcome.unwrap_err().code, ErrorCode::DuplicateItem);
    assert!(scanned < 200, "{scanned}");
}

#[test]
fn the_requests_that_must_fail_fail_after_a_bounded_prefix() {
    let (outcome, scanned) = decode_request_scanned(evaluate_values(100_000).as_bytes());
    assert_eq!(outcome.unwrap_err().code, ErrorCode::CollectionTooLarge);
    assert!(scanned < 6000, "{scanned}");

    let mut repeated =
        String::from(r#"{"op":"formula.evaluate","input":{"formula":"x","values":{"#);
    for _ in 0..200_000 {
        repeated.push_str(r#""a":1,"#);
    }
    repeated.push_str(r#""z":1}}}"#);
    let (outcome, scanned) = decode_request_scanned(repeated.as_bytes());
    assert_eq!(outcome.unwrap_err().code, ErrorCode::DuplicateKey);
    assert!(scanned < 200, "{scanned}");

    let deep = "[".repeat(2_000_000);
    let (outcome, scanned) = decode_request_scanned(deep.as_bytes());
    assert!(outcome.is_err());
    assert!(scanned < 100, "{scanned}");

    let nested = format!(
        r#"{{"input":{}{},"op":"info"}}"#,
        "[".repeat(2_000_000),
        "]".repeat(2_000_000)
    );
    let (outcome, scanned) = decode_request_scanned(nested.as_bytes());
    assert_eq!(outcome.unwrap_err().code, ErrorCode::NestingTooDeep);
    assert!(scanned < 100, "{scanned}");

    let long_number = format!(
        r#"{{"op":"formula.evaluate","input":{{"formula":"x","values":{{"x":{}}}}}}}"#,
        "9".repeat(2_000_000)
    );
    let (outcome, scanned) = decode_request_scanned(long_number.as_bytes());
    assert_eq!(outcome.unwrap_err().code, ErrorCode::InvalidNumber);
    assert!(scanned < long_number.len().saturating_add(64));
}

#[test]
fn a_wide_object_of_unknown_keys_is_refused_at_the_first() {
    let mut wide = String::from(r#"{"op":"info""#);
    for index in 0..50_000 {
        wide.push_str(&format!(r#","k{index}":1"#));
    }
    wide.push('}');
    let (outcome, scanned) = decode_request_scanned(wide.as_bytes());
    assert_eq!(outcome.unwrap_err().code, ErrorCode::UnknownField);
    assert!(scanned < 200, "{scanned}");
    let found = decode_request(br#"{"op":"info"}"#);
    assert!(found.is_ok());
}

fn proc_value(file: &str, key: &str) -> u64 {
    let text = std::fs::read_to_string(file).unwrap_or_default();
    text.lines()
        .find(|line| line.starts_with(key))
        .and_then(|line| line.split_whitespace().nth(1))
        .and_then(|value| value.parse().ok())
        .unwrap_or(0)
}

fn cpu_ms() -> u64 {
    let text = std::fs::read_to_string("/proc/self/stat").unwrap_or_default();
    let after = text.rsplit(')').next().unwrap_or("");
    let fields: Vec<&str> = after.split_whitespace().collect();
    let ticks = |index: usize| -> u64 {
        fields
            .get(index)
            .and_then(|field| field.parse::<u64>().ok())
            .unwrap_or(0)
    };
    ticks(11).saturating_add(ticks(12)).saturating_mul(10)
}

fn probe_request(shape_name: &str, n: usize) -> Vec<u8> {
    let mut rng = Rng(77);
    match shape_name {
        "quantities" => model(&shape(n, 0, false, true), &mut rng).into_bytes(),
        "observations" => type_a(n, &mut rng).into_bytes(),
        "series" => model(&shape(10, n, false, true), &mut rng).into_bytes(),
        "pairs" => model(&shape(n, 0, true, true), &mut rng).into_bytes(),
        "metadata" => metadata_wide(256, n, &mut rng).into_bytes(),
        "formula" => formula_check(n).into_bytes(),
        "spaces" => spaces(n),
        "values" => evaluate_values(n).into_bytes(),
        "worksheet" => worksheet(16_384, n, 24, true, &mut rng).into_bytes(),
        "worksheet_long" => worksheet(16_384, n, 20_000, true, &mut rng).into_bytes(),
        "nesting" => format!(
            r#"{{"input":{}{},"op":"info"}}"#,
            "[".repeat(n),
            "]".repeat(n)
        )
        .into_bytes(),
        "tiny" => {
            let series = vec!["1"; n].join(",");
            let quantities: Vec<String> = (0..10)
                .map(|index| {
                    format!(r#""q{index}":{{"uncertainty":{{"kind":"typeA","observations":[{series}]}}}}"#)
                })
                .collect();
            format!(
                r#"{{"op":"model.evaluate","input":{{"formula":"q0","coverageFactor":2,"quantities":{{{}}}}}}}"#,
                quantities.join(",")
            )
            .into_bytes()
        }
        "repeated" => {
            let mut text =
                String::from(r#"{"op":"formula.evaluate","input":{"formula":"x","values":{"#);
            for _ in 0..n {
                text.push_str(r#""a":1,"#);
            }
            text.push_str(r#""z":1}}}"#);
            text.into_bytes()
        }
        other => panic!("unknown shape {other}"),
    }
}

/// `PROBE_SHAPE=… PROBE_N=… PROBE_REPEAT=… cargo test … probe -- --ignored --exact --nocapture --test-threads=1`
#[test]
#[ignore = "measurement, run by hand: see the doc comment"]
fn probe() {
    let shape_name = std::env::var("PROBE_SHAPE").unwrap_or_default();
    let n: usize = std::env::var("PROBE_N")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    let repeat: usize = std::env::var("PROBE_REPEAT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(1);
    let bytes = probe_request(&shape_name, n);
    let baseline = proc_value("/proc/self/status", "VmRSS:");
    let _ = std::fs::write("/proc/self/clear_refs", "5");
    let reset = proc_value("/proc/self/status", "VmHWM:");
    let (outcome, scanned) = decode_request_scanned(&bytes);
    let accepted = outcome.is_ok();
    let peak = proc_value("/proc/self/status", "VmHWM:");
    drop(outcome);
    let started = cpu_ms();
    for _ in 0..repeat {
        let _ = decode_request(&bytes);
    }
    let spent = cpu_ms().saturating_sub(started);
    println!(
        "PROBE shape={shape_name} n={n} bytes={} scanned={scanned} accepted={accepted} repeat={repeat} cpu_ms={spent} rss_base_kb={baseline} hwm_reset_kb={reset} hwm_kb={peak}",
        bytes.len()
    );
}
