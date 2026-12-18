//! `calibra-math-engine-cli`
//!
//! - With no arguments: reads requests as JSON Lines on stdin and writes one
//!   response line each to stdout (the differential fuzzer's peer).
//! - `check <dir>…`: runs every `*.jsonl` under the directories through the
//!   engine and prints, per op, how many cases passed, failed and are pending,
//!   with the first failures in full. Exits non-zero on any failure.
//! - `check-responses <responses.jsonl> <dir>…`: the same verdicts, on responses
//!   made elsewhere (the WebAssembly module under a JavaScript host): line `n`
//!   of the responses answers case `n` of the directories, in the order `check`
//!   reads them, and repeats the case's id as its `id` member.

#![forbid(unsafe_code)]
#![allow(
    clippy::print_stdout,
    clippy::print_stderr,
    reason = "a command-line tool: its output is its interface"
)]

use std::io::{BufRead, BufWriter, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use calibra_math_engine::value::json::{self, Json};
use calibra_math_engine::{api, conformance};

fn main() -> ExitCode {
    // The engine recurses on the depth of its input: run it on a thread with
    // the stack the deepest request needs.
    let worker = std::thread::Builder::new()
        .stack_size(api::DEEPEST_REQUEST_STACK)
        .spawn(run);
    match worker.map(std::thread::JoinHandle::join) {
        Ok(Ok(code)) => code,
        _ => {
            eprintln!("the engine thread failed");
            ExitCode::from(3)
        }
    }
}

fn run() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.split_first() {
        None => serve(),
        Some((command, directories)) if command == "check" && !directories.is_empty() => {
            check(directories)
        }
        Some((command, rest)) if command == "check-responses" => match rest.split_first() {
            Some((responses, directories)) if !directories.is_empty() => {
                check_responses(responses, directories)
            }
            _ => usage(),
        },
        _ => usage(),
    }
}

fn usage() -> ExitCode {
    eprintln!(
        "usage: calibra-math-engine-cli                                (JSON Lines on stdin)\n       calibra-math-engine-cli check <dir>…\n       calibra-math-engine-cli check-responses <responses.jsonl> <dir>…"
    );
    ExitCode::from(2)
}

fn serve() -> ExitCode {
    let stdin = std::io::stdin();
    let mut out = BufWriter::new(std::io::stdout().lock());
    for line in stdin.lock().lines() {
        let Ok(line) = line else {
            eprintln!("stdin is not valid UTF-8");
            return ExitCode::from(2);
        };
        if line.trim().is_empty() {
            continue;
        }
        if writeln!(out, "{}", api::call(&line))
            .and_then(|()| out.flush())
            .is_err()
        {
            return ExitCode::from(2);
        }
    }
    ExitCode::SUCCESS
}

/// Every `*.jsonl` under `directory`, sorted, so the run is the same every time.
fn collect(directory: &Path, into: &mut Vec<PathBuf>) -> std::io::Result<()> {
    let mut entries: Vec<PathBuf> = std::fs::read_dir(directory)?
        .map(|entry| entry.map(|entry| entry.path()))
        .collect::<Result<_, _>>()?;
    entries.sort();
    for path in entries {
        if path.is_dir() {
            collect(&path, into)?;
        } else if path
            .extension()
            .is_some_and(|extension| extension == "jsonl")
        {
            into.push(path);
        }
    }
    Ok(())
}

fn collect_all(directories: &[String]) -> Result<Vec<PathBuf>, ExitCode> {
    let mut files = Vec::new();
    for directory in directories {
        if let Err(error) = collect(Path::new(directory), &mut files) {
            eprintln!("{directory}: {error}");
            return Err(ExitCode::from(2));
        }
    }
    Ok(files)
}

fn finish(files: usize, summary: &conformance::Summary) -> ExitCode {
    println!("{files} files");
    print!("{}", summary.report());
    if summary.failed_total == 0 {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    }
}

fn check_responses(responses: &str, directories: &[String]) -> ExitCode {
    let files = match collect_all(directories) {
        Ok(files) => files,
        Err(code) => return code,
    };
    let response_text = match std::fs::read_to_string(responses) {
        Ok(text) => text,
        Err(error) => {
            eprintln!("{responses}: {error}");
            return ExitCode::from(2);
        }
    };
    let mut response_lines = response_text.lines();
    let mut summary = conformance::Summary::default();
    for file in &files {
        let text = match std::fs::read_to_string(file) {
            Ok(text) => text,
            Err(error) => {
                eprintln!("{}: {error}", file.display());
                return ExitCode::from(2);
            }
        };
        for (index, line) in text.lines().enumerate() {
            if line.trim().is_empty() {
                continue;
            }
            let place = format!("{}:{}", file.display(), index.saturating_add(1));
            let case = match conformance::parse_case(line) {
                Ok(case) => case,
                Err(message) => {
                    summary.fail(&place, "a well-formed case".to_owned(), message);
                    continue;
                }
            };
            let Some(response) = response_lines.next() else {
                summary.fail(
                    &place,
                    "a response".to_owned(),
                    "the responses end before the cases do".to_owned(),
                );
                continue;
            };
            let id_prefix = format!(
                "{{\"id\":{},",
                json::to_text(&Json::String(case.id.clone()))
            );
            if !response.starts_with(&id_prefix) {
                summary.fail(
                    &place,
                    format!("a response to {}", case.id),
                    format!("a response of another case: {response}"),
                );
                continue;
            }
            let verdict = conformance::judge_response_text(&case, response);
            summary.record(&case.request.op, &format!("{} ({place})", case.id), verdict);
        }
    }
    if response_lines.next().is_some() {
        summary.fail(
            responses,
            "as many responses as cases".to_owned(),
            "more responses than cases".to_owned(),
        );
    }
    finish(files.len(), &summary)
}

fn check(directories: &[String]) -> ExitCode {
    let files = match collect_all(directories) {
        Ok(files) => files,
        Err(code) => return code,
    };
    let mut summary = conformance::Summary::default();
    for file in &files {
        match std::fs::read_to_string(file) {
            Ok(text) => conformance::run_cases(&file.display().to_string(), &text, &mut summary),
            Err(error) => {
                eprintln!("{}: {error}", file.display());
                return ExitCode::from(2);
            }
        }
    }
    finish(files.len(), &summary)
}
