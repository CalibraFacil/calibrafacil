//! A seeded fuzzer of the whole call: valid requests of every operation,
//! mutated byte by byte, and hostile requests generated from scratch (huge,
//! deep, wide, repeated keys, long numbers, invalid UTF-8). Every request must
//! be answered with a well-formed success or a well-formed error with a path,
//! without a panic, and the reader must look at no more than three times the
//! request. The small run is part of the suite; the long one is
//! `cargo test --release … fuzz_long -- --ignored --nocapture`.

use std::collections::BTreeMap;

use crate::protocol::{
    ErrorCode, Operation, Request, decode_request_scanned, handle, input_fingerprint,
    steps_input_fingerprint,
};

use super::shapes::{ModelShape, model};
use super::support::{BUILD, J, Mock, Rng, check_response, valid_requests};

const TOKENS: &[&str] = &[
    "{",
    "}",
    "[",
    "]",
    ",",
    ":",
    "\"",
    "\\",
    "\\u",
    "\\ud800",
    "\\udc00",
    "\\u0000",
    "0",
    "-0",
    "1",
    "01",
    "1.",
    ".5",
    "1e999999999",
    "1E-99999",
    "-",
    "+",
    "NaN",
    "Infinity",
    "true",
    "false",
    "null",
    "tru",
    "\"op\"",
    "\"input\"",
    "\"options\"",
    "\"kind\"",
    "\"info\"",
    "\"formula\"",
    "\"quantities\"",
    "\"estimate\"",
    "\"uncertainty\"",
    "\"standard\"",
    "\"typeA\"",
    "\"observations\"",
    "\"between\"",
    "\"value\"",
    "\"relationships\"",
    "\"metadata\"",
    "\"halfWidth\"",
    "\"limits\"",
    "\"steps\"",
    "\"name\"",
    "\"values\"",
    "\"formula.evaluateSteps\"",
    "\"lower\"",
    "\"upper\"",
    "\u{e9}",
    "\u{1f600}",
    " ",
    "\n",
    "\t",
    "\r",
    "\u{b}",
];

const NUMBERS: &[&str] = &[
    "0",
    "-0",
    "1",
    "-1",
    "0.5",
    "1e999999",
    "1e-999999",
    "123456789012345678901234567890",
    "0.00000000000000000000000000000000000001",
    "18446744073709551615",
    "18446744073709551616",
    "1e4931",
    "1e4932",
    "00",
    "1.",
    "NaN",
    "\"NaN\"",
    "\"1e5\"",
    "\"\"",
    "null",
    "true",
    "[]",
    "{}",
];

fn pick<'a>(rng: &mut Rng, items: &'a [&'a str]) -> &'a str {
    items.get(rng.below(items.len())).copied().unwrap_or("")
}

fn mutate(seed: &[u8], rng: &mut Rng) -> Vec<u8> {
    let mut bytes = seed.to_vec();
    for _ in 0..=rng.below(4) {
        let len = bytes.len();
        let at = rng.below(len.saturating_add(1));
        match rng.below(12) {
            0 => {
                if let Some(byte) = bytes.get_mut(at) {
                    *byte ^= 1u8
                        .checked_shl(u32::try_from(rng.below(8)).unwrap_or(0))
                        .unwrap_or(1);
                }
            }
            1 => {
                let end = at.saturating_add(rng.below(16)).min(len);
                bytes.drain(at..end);
            }
            2 => {
                let end = at.saturating_add(rng.below(64)).min(len);
                let copy: Vec<u8> = bytes.get(at..end).unwrap_or_default().to_vec();
                let to = rng.below(len.saturating_add(1));
                let tail = bytes.split_off(to.min(bytes.len()));
                bytes.extend_from_slice(&copy);
                bytes.extend_from_slice(&tail);
            }
            3 => {
                let byte = u8::try_from(rng.below(256)).unwrap_or(0);
                bytes.insert(at.min(bytes.len()), byte);
            }
            4 => {
                let token = pick(rng, TOKENS);
                let tail = bytes.split_off(at.min(bytes.len()));
                bytes.extend_from_slice(token.as_bytes());
                bytes.extend_from_slice(&tail);
            }
            5 => {
                let start = bytes
                    .iter()
                    .skip(at)
                    .position(|byte| byte.is_ascii_digit() || *byte == b'-')
                    .map(|offset| offset.saturating_add(at));
                if let Some(start) = start {
                    let mut end = start;
                    while bytes.get(end).is_some_and(|b| {
                        b.is_ascii_digit() || matches!(b, b'.' | b'e' | b'E' | b'-' | b'+')
                    }) {
                        end = end.saturating_add(1);
                    }
                    let replacement = pick(rng, NUMBERS).as_bytes().to_vec();
                    bytes.splice(start..end, replacement);
                }
            }
            6 => bytes.truncate(at),
            7 => {
                let byte = [0x80u8, 0xbf, 0xc0, 0xc1, 0xe0, 0xed, 0xf4, 0xf5, 0xff][rng.below(9)];
                bytes.insert(at.min(bytes.len()), byte);
            }
            8 => {
                let key = pick(rng, TOKENS);
                if let Some(quote) = bytes.iter().skip(at).position(|b| *b == b'"') {
                    let place = quote.saturating_add(at);
                    let tail = bytes.split_off(place);
                    bytes.extend_from_slice(key.as_bytes());
                    bytes.extend_from_slice(&tail);
                }
            }
            9 => {
                if let Some(byte) = bytes.get_mut(at) {
                    *byte = byte.to_ascii_uppercase();
                }
            }
            10 => {
                let end = at.saturating_add(rng.below(200)).min(len);
                let swap = rng.below(len.saturating_add(1));
                let part: Vec<u8> = bytes.drain(at.min(end)..end).collect();
                let place = swap.min(bytes.len());
                let tail = bytes.split_off(place);
                bytes.extend_from_slice(&part);
                bytes.extend_from_slice(&tail);
            }
            _ => {
                let word = pick(rng, TOKENS);
                bytes.splice(at.min(bytes.len())..at.min(bytes.len()), word.bytes());
            }
        }
    }
    bytes
}

fn wrap(inner: &str, rng: &mut Rng) -> String {
    let wrappers = [
        |s: &str| format!(r#"{{"op":"formula.check","input":{{"formula":"x","z":{s}}}}}"#),
        |s: &str| {
            format!(
                r#"{{"op":"uncertainty.typeB","input":{{"z":{s},"kind":"standard","standardUncertainty":1}}}}"#
            )
        },
        |s: &str| format!(r#"{{"z":{s},"op":"info"}}"#),
        |s: &str| {
            format!(r#"{{"op":"formula.evaluate","input":{{"formula":"x","values":{{"x":{s}}}}}}}"#)
        },
        |s: &str| {
            format!(
                r#"{{"op":"model.evaluate","input":{{"formula":"a","coverageFactor":2,"quantities":{{"a":{{"estimate":{s},"uncertainty":{{"kind":"standard","standardUncertainty":1}}}}}}}}}}"#
            )
        },
        |s: &str| format!(r#"{{"op":"uncertainty.typeA","input":{{"observations":[{s},{s}]}}}}"#),
    ];
    let pick = rng.below(wrappers.len());
    wrappers.get(pick).map_or_else(String::new, |w| w(inner))
}

/// A worksheet at and around its limits: 16 384 values, 4 096 steps, names
/// repeated among the steps or between a step and a value (either first),
/// and formulas of 20 000 bytes in every step up to the request limit.
pub fn hostile_steps(rng: &mut Rng) -> String {
    let value_count = match rng.below(4) {
        0 => 16_380usize.saturating_add(rng.below(10)),
        1 => 0,
        _ => rng.below(40),
    };
    let step_count = match rng.below(5) {
        0 => 4_090usize.saturating_add(rng.below(12)),
        1 => 0,
        _ => 1usize.saturating_add(rng.below(30)),
    };
    let formula_length = if rng.chance(60) {
        [19_999usize, 20_000, 20_001][rng.below(3)]
    } else {
        1usize.saturating_add(rng.below(40))
    };
    let step_count = if formula_length > 1_000 {
        [1usize, 255, 256, 257, 840][rng.below(5)]
    } else {
        step_count
    };
    let clash = rng.below(4);
    let values: Vec<String> = (0..value_count)
        .map(|index| format!("\"v{index}\":{}", rng.below(1000)))
        .collect();
    let steps: Vec<String> = (0..step_count)
        .map(|index| {
            let name = match clash {
                0 if index > 0 && rng.chance(8) => format!("s{}", rng.below(index)),
                1 if value_count > 0 && rng.chance(8) => format!("v{}", rng.below(value_count)),
                _ => format!("s{index}"),
            };
            let formula = if formula_length > 40 {
                "x".repeat(formula_length)
            } else if index > 0 && rng.chance(3) {
                format!("s{} + v0", rng.below(index))
            } else if rng.chance(10) {
                "v0 ?".to_owned()
            } else {
                "v0 * 2".to_owned()
            };
            if rng.chance(2) {
                format!(r#"{{"name":"{name}","formula":"{formula}"}}"#)
            } else {
                format!(r#"{{"formula":"{formula}","name":"{name}"}}"#)
            }
        })
        .collect();
    let values = format!(r#""values":{{{}}}"#, values.join(","));
    let steps = format!(r#""steps":[{}]"#, steps.join(","));
    let input = if rng.chance(2) {
        format!("{values},{steps}")
    } else {
        format!("{steps},{values}")
    };
    format!(r#"{{"op":"formula.evaluateSteps","input":{{{input}}}}}"#)
}

fn hostile(rng: &mut Rng) -> Vec<u8> {
    match rng.below(12) {
        11 => hostile_steps(rng).into_bytes(),
        0 => {
            let depth = if rng.chance(40) {
                100_000usize.saturating_add(rng.below(1_000_000))
            } else {
                1usize.saturating_add(rng.below(80))
            };
            let (open, close) = if rng.chance(2) {
                ("[", "]")
            } else {
                ("{\"a\":", "}")
            };
            let inner = format!("{}1{}", open.repeat(depth), close.repeat(depth));
            wrap(&inner, rng).into_bytes()
        }
        1 => {
            let count = if rng.chance(40) {
                100_000
            } else {
                1usize.saturating_add(rng.below(600))
            };
            let mut text =
                String::from(r#"{"op":"formula.evaluate","input":{"formula":"x","values":{"#);
            for index in 0..count {
                if index > 0 {
                    text.push(',');
                }
                text.push_str(&format!(
                    "\"v{}\":{}",
                    index.checked_rem(3000).unwrap_or(0),
                    rng.below(100)
                ));
            }
            text.push_str("}}}");
            text.into_bytes()
        }
        2 => {
            let count = 2usize.saturating_add(rng.below(50));
            let key = pick(rng, &["op", "input", "formula", "kind", "a", "estimate"]);
            let body = vec![format!("\"{key}\":1"); count].join(",");
            let level = rng.below(3);
            match level {
                0 => format!("{{{body}}}"),
                1 => format!(r#"{{"op":"info",{body}}}"#),
                _ => format!(r#"{{"op":"formula.check","input":{{{body}}}}}"#),
            }
            .into_bytes()
        }
        3 => {
            let lengths = [1usize, 17, 511, 512, 513, 514, 1000, 10_000, 100_000];
            let len = lengths[rng.below(lengths.len())];
            let digits = "7".repeat(len);
            let shaped = match rng.below(5) {
                0 => digits,
                1 => format!("\"{digits}\""),
                2 => format!("0.{digits}"),
                3 => format!("1e{digits}"),
                _ => format!("-{digits}e-{digits}"),
            };
            wrap(&shaped, rng).into_bytes()
        }
        4 => {
            let lengths = [
                0usize, 63, 64, 65, 255, 256, 257, 4095, 4096, 4097, 19_999, 20_000, 20_001,
                1_000_000,
            ];
            let len = lengths[rng.below(lengths.len())];
            let text = "s".repeat(len);
            let piece = match rng.below(4) {
                0 => format!(r#"{{"op":"formula.check","input":{{"formula":"{text}"}}}}"#),
                1 => format!(r#"{{"op":"{text}"}}"#),
                2 => format!(
                    r#"{{"op":"formula.evaluate","input":{{"formula":"x","values":{{"{text}":1}}}}}}"#
                ),
                _ => format!(
                    r#"{{"op":"model.evaluate","input":{{"formula":"a","coverageFactor":2,"quantities":{{"a":{{"estimate":1,"unit":"{text}","uncertainty":{{"kind":"standard","standardUncertainty":1}}}}}}}}}}"#
                ),
            };
            piece.into_bytes()
        }
        5 => {
            let mut bytes = br#"{"op":"formula.check","input":{"formula":""#.to_vec();
            for _ in 0..=rng.below(40) {
                let byte = if rng.chance(3) {
                    u8::try_from(0x80usize.saturating_add(rng.below(128))).unwrap_or(0xff)
                } else {
                    b'a'
                };
                bytes.push(byte);
            }
            bytes.extend_from_slice(b"\"}}");
            bytes
        }
        6 => {
            let len = rng.below(4096);
            (0..len)
                .map(|_| u8::try_from(rng.below(256)).unwrap_or(0))
                .collect()
        }
        7 => {
            let mut text = String::new();
            for _ in 0..rng.below(120) {
                text.push_str(pick(rng, TOKENS));
            }
            text.into_bytes()
        }
        8 => {
            let count = if rng.chance(30) {
                100_000
            } else {
                9_990usize.saturating_add(rng.below(30))
            };
            let items = vec!["1.5"; count].join(",");
            format!(r#"{{"op":"uncertainty.typeA","input":{{"observations":[{items}]}}}}"#)
                .into_bytes()
        }
        9 => {
            let quantities = 250usize.saturating_add(rng.below(12));
            model(
                &ModelShape {
                    quantities,
                    observations: 0,
                    metadata: rng.below(40),
                    all_pairs: false,
                    op_last: rng.chance(2),
                },
                rng,
            )
            .into_bytes()
        }
        _ => {
            let mut text = String::from(
                r#"{"op":"model.evaluate","input":{"formula":"a+b","coverageFactor":2,"quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}},"b":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}},"relationships":["#,
            );
            for index in 0..rng.below(40) {
                if index > 0 {
                    text.push(',');
                }
                let first = pick(rng, &["a", "b", "c", "a"]);
                let second = pick(rng, &["a", "b", "c", "b"]);
                let value = pick(rng, NUMBERS);
                let kind = pick(rng, &["correlation", "covariance", "x"]);
                text.push_str(&format!(
                    r#"{{"kind":"{kind}","between":["{first}","{second}"],"value":{value}}}"#
                ));
            }
            text.push_str("]}}");
            text.into_bytes()
        }
    }
}

fn add(map: &mut BTreeMap<String, u64>, key: &str, count: u64) {
    let slot = map.entry(key.to_owned()).or_insert(0);
    *slot = slot.saturating_add(count);
}

#[derive(Default, Debug)]
pub struct Tally {
    pub requests: u64,
    pub accepted: u64,
    pub codes: BTreeMap<String, u64>,
    pub operations: BTreeMap<String, u64>,
    pub bytes: u64,
}

fn one(bytes: &[u8], tally: &mut Tally) {
    let (outcome, scanned) = decode_request_scanned(bytes);
    assert!(
        scanned <= bytes.len().saturating_mul(3).saturating_add(256),
        "scanned {scanned} of {}",
        bytes.len()
    );
    tally.requests = tally.requests.saturating_add(1);
    tally.bytes = tally
        .bytes
        .saturating_add(u64::try_from(bytes.len()).unwrap_or(0));
    match &outcome {
        Ok(request) => {
            tally.accepted = tally.accepted.saturating_add(1);
            add(&mut tally.operations, request.operation().name(), 1);
            if let Request::FormulaEvaluateSteps(worksheet) = request {
                let forms: Vec<Option<&str>> = worksheet
                    .steps
                    .iter()
                    .enumerate()
                    .map(|(index, step)| (index % 2 == 0).then_some(step.formula.as_str()))
                    .collect();
                let first = steps_input_fingerprint(worksheet, &forms).unwrap();
                let second = steps_input_fingerprint(worksheet, &forms).unwrap();
                assert_eq!(first, second);
                assert!(input_fingerprint(request, Some("n")).is_err());
                assert!(
                    !worksheet.steps.is_empty()
                        && worksheet.steps.len() <= crate::protocol::limits::MAX_STEPS
                );
                assert!(worksheet.values.len() <= crate::protocol::limits::MAX_STEP_VALUES);
            } else if let Request::ModelEvaluateJoint(joint) = request {
                let forms: Vec<&str> = joint
                    .measurands
                    .iter()
                    .map(|measurand| measurand.formula.as_str())
                    .collect();
                let first = crate::protocol::joint_input_canonical_json(joint, &forms).unwrap();
                let second = crate::protocol::joint_input_canonical_json(joint, &forms).unwrap();
                assert_eq!(first, second);
                assert!(input_fingerprint(request, Some("n")).is_err());
                assert!(
                    !joint.measurands.is_empty()
                        && joint.measurands.len() <= crate::protocol::limits::MAX_MEASURANDS
                );
            } else if request.operation() != Operation::Info {
                let first = input_fingerprint(request, Some("n")).unwrap();
                let second = input_fingerprint(request, Some("n")).unwrap();
                assert_eq!(first, second);
            }
            if let Request::ModelEvaluate(model) = request {
                assert!(model.quantities.len() <= 256);
                assert!(!model.quantities.is_empty());
            }
        }
        Err(error) => {
            assert!(ErrorCode::from_text(error.code.as_str()).is_some());
            add(&mut tally.codes, error.code.as_str(), 1);
        }
    }
    let response = handle(bytes, &Mock, &BUILD);
    let parsed = check_response(&response);
    assert_eq!(
        matches!(parsed.get("ok"), Some(J::Bool(true))),
        outcome.is_ok(),
        "{response}"
    );
}

/// The requests of a run: `iterations` of them from `seed`, each handed to
/// `each`. The calculation layer's fuzzer sends the same requests to the real
/// engine.
pub fn generate(iterations: u64, seed: u64, mut each: impl FnMut(&[u8])) {
    let mut rng = Rng(seed);
    let seeds: Vec<Vec<u8>> = {
        let mut list: Vec<Vec<u8>> = valid_requests()
            .into_iter()
            .map(|(_, text)| text.into_bytes())
            .collect();
        let mut extra = Rng(seed ^ 0xABCD);
        for pairs in [false, true] {
            list.push(
                model(
                    &ModelShape {
                        quantities: 5,
                        observations: 6,
                        metadata: 3,
                        all_pairs: pairs,
                        op_last: pairs,
                    },
                    &mut extra,
                )
                .into_bytes(),
            );
        }
        list
    };
    for _ in 0..iterations {
        let bytes = if rng.chance(5) {
            hostile(&mut rng)
        } else {
            let seed_text = seeds
                .get(rng.below(seeds.len()))
                .cloned()
                .unwrap_or_default();
            mutate(&seed_text, &mut rng)
        };
        each(&bytes);
    }
}

pub fn run(iterations: u64, seed: u64) -> Tally {
    let mut tally = Tally::default();
    generate(iterations, seed, |bytes| one(bytes, &mut tally));
    tally
}

#[test]
fn every_prefix_of_every_valid_request_is_answered() {
    let mut tally = Tally::default();
    let mut accepted_prefixes = 0u64;
    for (_, text) in valid_requests() {
        let bytes = text.as_bytes();
        for end in 0..bytes.len() {
            one(bytes.get(..end).unwrap_or_default(), &mut tally);
        }
        one(bytes, &mut tally);
        accepted_prefixes = accepted_prefixes.saturating_add(1);
    }
    assert!(tally.accepted >= accepted_prefixes);
    assert!(tally.codes.contains_key("ERR_JSON_SYNTAX"));
}

#[test]
fn the_hostile_worksheets_reach_every_refusal_of_a_worksheet_and_success() {
    let mut rng = Rng(0x57E9);
    let mut codes: BTreeMap<String, u64> = BTreeMap::new();
    let mut accepted = 0u64;
    let mut large = 0u64;
    for _ in 0..4_000 {
        let text = hostile_steps(&mut rng);
        if text.len() > 1_000_000 {
            large = large.saturating_add(1);
        }
        match crate::protocol::decode_request(text.as_bytes()) {
            Ok(_) => accepted = accepted.saturating_add(1),
            Err(error) => add(&mut codes, error.code.as_str(), 1),
        }
    }
    for code in [
        "ERR_DUPLICATE_ITEM",
        "ERR_COLLECTION_TOO_LARGE",
        "ERR_TOO_FEW_ITEMS",
        "ERR_STRING_TOO_LONG",
        "ERR_REQUEST_TOO_LARGE",
    ] {
        assert!(codes.contains_key(code), "{code}: {codes:?}");
    }
    assert!(accepted > 500 && large > 20, "{accepted} {large} {codes:?}");
}

#[test]
fn a_short_fuzz_run() {
    let tally = run(6_000, 0x5EED_0001);
    assert_eq!(tally.requests, 6_000);
    assert!(tally.accepted > 100, "{tally:?}");
    assert!(tally.codes.len() >= 12, "{:?}", tally.codes);
}

#[test]
#[ignore = "a million requests: cargo test --release -p calibra-math-engine protocol::tests::fuzz::fuzz_long -- --ignored --nocapture"]
fn fuzz_long() {
    let mut total = Tally::default();
    for round in 0..12u64 {
        let tally = run(100_000, 0xF0F0_0000u64.wrapping_add(round));
        total.requests = total.requests.saturating_add(tally.requests);
        total.accepted = total.accepted.saturating_add(tally.accepted);
        total.bytes = total.bytes.saturating_add(tally.bytes);
        for (code, count) in tally.codes {
            add(&mut total.codes, &code, count);
        }
        for (operation, count) in tally.operations {
            add(&mut total.operations, &operation, count);
        }
    }
    println!(
        "FUZZ requests={} accepted={} bytes={}",
        total.requests, total.accepted, total.bytes
    );
    for (code, count) in &total.codes {
        println!("FUZZ code {code} {count}");
    }
    for (operation, count) in &total.operations {
        println!("FUZZ accepted {operation} {count}");
    }
    assert!(total.requests >= 1_200_000);
    assert!(total.codes.len() >= 25, "{:?}", total.codes);
}
