#![allow(
    clippy::print_stdout,
    clippy::arithmetic_side_effects,
    reason = "test code: the sweep prints its size and counts its lines"
)]

use super::*;

/// Runs `bits precision text` lines (a double by its bit pattern, and
/// `x.toPrecision(precision)` in Node 26.13.1); returns the mismatches.
fn mismatches(lines: &str) -> (usize, Vec<String>) {
    let mut count = 0usize;
    let mut failures = Vec::new();
    for line in lines.lines() {
        let mut parts = line.splitn(3, ' ');
        let bits = parts.next().unwrap();
        let precision: u32 = parts.next().unwrap().parse().unwrap();
        let expected = parts.next().unwrap();
        let x = f64::from_bits(u64::from_str_radix(bits, 16).unwrap());
        let ours = to_precision(x, precision).unwrap();
        if ours != expected {
            failures.push(format!("{bits} p={precision}: node {expected} ours {ours}"));
        }
        count += 1;
    }
    (count, failures)
}

/// 2233 cases from the generator `gen-to-precision.mjs` (kept out of the
/// repository, under `~/.cache/calibra-rust/scratch/numeric`), every third
/// of its hard kinds: exact ties at every precision (`n·10^k + 5·10^(k-1)`
/// that a double holds exactly) and the doubles either side, dyadic values
/// with few bits, values that round up to the next power of ten, powers of
/// ten and their neighbours, subnormals, 0, -0, the extremes, the layout
/// thresholds (e = -7, -6, p - 1, p; 1e21) and integers about 2^53, at
/// precisions 1 to 21 (1 and 21 weighted).
#[test]
fn hard_cases_match_node() {
    let (count, failures) = mismatches(include_str!("hard_cases.txt"));
    assert!(count >= 2000, "{count} cases");
    assert!(
        failures.is_empty(),
        "{:?}",
        &failures[..failures.len().min(20)]
    );
}

/// The whole sweep (140 725 pairs, 5 MB): the file named by
/// `CALIBRA_TO_PRECISION_SWEEP` (`sweep.txt` of the same generator). Run
/// with `--ignored`.
#[test]
#[ignore = "needs the sweep file generated with Node"]
fn sweep_matches_node() {
    let path = std::env::var("CALIBRA_TO_PRECISION_SWEEP").unwrap();
    let text = std::fs::read_to_string(path).unwrap();
    let (count, failures) = mismatches(&text);
    println!(
        "toPrecision sweep: {count} pairs, {} mismatches",
        failures.len()
    );
    assert!(
        failures.is_empty(),
        "{:?}",
        &failures[..failures.len().min(20)]
    );
}

#[test]
fn the_spec_examples_and_the_edges() {
    // In Node: (0.125).toPrecision(2), (2.5).toPrecision(1), (-0).toPrecision(3),
    // (0).toPrecision(1), (1e21).toPrecision(1), (123.456).toPrecision(2),
    // (0.000001).toPrecision(2), (0.0000001).toPrecision(2), NaN, -Infinity.
    let rows: &[(f64, u32, &str)] = &[
        (0.125, 2, "0.13"),
        (2.5, 1, "3"),
        (-2.5, 1, "-3"),
        (-0.0, 3, "0.00"),
        (0.0, 1, "0"),
        (1e21, 1, "1e+21"),
        (123.456, 2, "1.2e+2"),
        (0.000_001, 2, "0.0000010"),
        (0.000_000_1, 2, "1.0e-7"),
        (99.95, 3, "100"),
        (9.995, 3, "9.99"),
        (5e-324, 21, "4.94065645841246544177e-324"),
        (f64::NAN, 5, "NaN"),
        (f64::NEG_INFINITY, 5, "-Infinity"),
    ];
    for &(x, precision, expected) in rows {
        assert_eq!(
            to_precision(x, precision).unwrap(),
            expected,
            "{x} {precision}"
        );
    }
    assert_eq!(to_precision(1.0, 0), None);
    assert_eq!(to_precision(1.0, 101), None);
    assert_eq!(to_precision(f64::INFINITY, 0).unwrap(), "Infinity");
}
