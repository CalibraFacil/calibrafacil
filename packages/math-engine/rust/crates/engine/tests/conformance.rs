//! The conformance corpus: every `*.jsonl` under `rust/conformance/vectors/`
//! (when the directory exists) through the engine, compared under the README's
//! rules. A failing case (a protocol error included) fails the test; a
//! pending one does not, nor does one the engine answers `unmodelled`, which
//! is counted in its own column and listed. The summary is printed
//! (`cargo test -- --nocapture` to see it).

#![forbid(unsafe_code)]
#![allow(
    clippy::print_stdout,
    clippy::unwrap_used,
    reason = "test code: the summary is the output, and a missing file is a test failure"
)]

use std::path::{Path, PathBuf};

use calibra_math_engine::conformance::{Summary, run_cases};

fn collect(directory: &Path, into: &mut Vec<PathBuf>) {
    let mut entries: Vec<PathBuf> = std::fs::read_dir(directory)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .collect();
    entries.sort();
    for path in entries {
        if path.is_dir() {
            collect(&path, into);
        } else if path
            .extension()
            .is_some_and(|extension| extension == "jsonl")
        {
            into.push(path);
        }
    }
}

#[test]
fn the_corpus_passes() {
    // A case can be as deep as the reader allows: run on a thread with the
    // stack the deepest request needs.
    std::thread::Builder::new()
        .stack_size(calibra_math_engine::api::DEEPEST_REQUEST_STACK)
        .spawn(run_corpus)
        .unwrap()
        .join()
        .unwrap();
}

fn run_corpus() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../conformance/vectors");
    if !root.is_dir() {
        println!("no corpus at {}", root.display());
        return;
    }
    let mut files = Vec::new();
    collect(&root, &mut files);
    let mut summary = Summary::default();
    for file in &files {
        let text = std::fs::read_to_string(file).unwrap();
        let name = file
            .strip_prefix(&root)
            .unwrap_or(file)
            .display()
            .to_string();
        run_cases(&name, &text, &mut summary);
    }
    let report = summary.report();
    println!("{} files\n{report}", files.len());
    assert_eq!(summary.failed_total, 0, "\n{report}");
}
