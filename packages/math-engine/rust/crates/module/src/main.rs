//! The math engine as a program: JSON Lines on standard input, one response
//! line each on standard output.
//!
//! Built for `wasm32-wasip1` this is the shipped WebAssembly module, a WASI
//! command that a host runs once per batch of requests in a fresh instance;
//! built natively it is the same program, the driver the conformance proofs
//! compare the module with. The program has no `unsafe`, no `extern` and no
//! exported symbol of its own: the standard library makes the host calls, and
//! a module that needs anything beyond `fd_read`, `fd_write`, `environ_get`,
//! `environ_sizes_get` and `proc_exit` does not pass the build
//! (`rust/build-wasm.mjs`). It reads no file, no argument, no variable of the
//! environment, no clock and no randomness.
//!
//! # The protocol
//!
//! Standard input is a sequence of lines, each separated from the next by
//! `\n`. Every line is one request (README, "Wire protocol"), and standard
//! output gets exactly one line per request, in the same order, each ending in
//! `\n`: line `n` of the output answers line `n` of the input.
//!
//! - **An empty line is a request** like any other, and is answered with a
//!   protocol error (it is not JSON). Nothing is skipped, so a host that sent
//!   `n` lines gets `n` lines back.
//! - **An empty input** has no lines and writes nothing.
//! - **A last line without its `\n`** is a request too, answered the same way.
//!   `a\nb` and `a\nb\n` are the same two requests; `a\n\n` is two, the second
//!   empty.
//! - **A line that is not UTF-8** is answered with
//!   `{"protocolError":"the request is not UTF-8"}`. The lines around it are
//!   unaffected: `\n` never occurs inside a multi-byte UTF-8 sequence, so the
//!   split does not depend on the text being valid.
//! - **A line longer than [`MAX_REQUEST_BYTES`]** (the line without its `\n`)
//!   is not read into memory beyond that, is not parsed, and is answered with a
//!   protocol error that names the limit. Its remaining bytes are skipped up
//!   to the next `\n`, so the following requests are answered normally.
//! - **Output is buffered** in chunks of [`WRITE_BUFFER_BYTES`] and flushed at
//!   the end, so a batch of many small responses costs a few host calls, not
//!   one each, and a response larger than the buffer is written at once. The
//!   memory the program holds is bounded by one request, one response and two
//!   buffers; it does not grow with the number of requests.
//! - **The exit code** is 0 when every line was read and answered, and 2 when
//!   standard input or output failed (a closed pipe). A host treats any other
//!   code, and a trap (a failed allocation under the module's memory ceiling,
//!   a stack overflow), as the whole batch having failed: a partial output is
//!   never a result.
//!
//! The engine recurses on the depth of its input. Natively the work runs on a
//! thread with [`api::DEEPEST_REQUEST_STACK`] bytes of stack; in WebAssembly
//! there are no threads and the module's own stack, linked at 1 MiB, holds the
//! deepest request (`rust/js/stack-probe.ts` measures it).

//!
//! # The 1.0 engine (feature `v1`)
//!
//! Built with the feature `v1`, the program answers the requests of
//! `rust/PROTOCOL.md` instead, with the same framing: one request per line, one
//! response line each, a fresh calculation per line (`v1::calc::call`: the
//! request is read, answered and dropped before the next line is read; nothing
//! is kept between lines). What differs:
//!
//! - **The line is handed over as bytes**: a line that is not UTF-8 is
//!   answered by the request layer (`ERR_INVALID_UTF8`, or `ERR_JSON_SYNTAX`
//!   for a byte outside a string), not by the program.
//! - **The longest line** is the protocol's `requestBytes`
//!   (`MAX_REQUEST_BYTES`, 16 MiB). A longer one is skipped unread and answered
//!   with `ERR_REQUEST_TOO_LARGE` (path empty, `maximum` the bytes), the
//!   protocol's own error for it, exactly as the request layer answers a
//!   request it is handed that is too long.
//! - **Memory**: the typed data of the largest request is at most about 18
//!   times the request for a request of tiny tokens, and 2 to 3 times for
//!   realistic ones (PROTOCOL.md section 12), so 16 MiB needs at most about
//!   300 MiB; Monte Carlo holds 8 bytes a trial, at most 10^7 trials (160 MiB
//!   while the adaptive procedure grows its sample). Both fit the module's
//!   1 GiB ceiling with room.
//! - **The stack**: no layer of the 1.0 engine recurses on its input
//!   (PROTOCOL.md section 1; the formula, the trees and the binary64 programs
//!   are walked with stacks of their own), so the native driver's thread gets
//!   [`V1_STACK_BYTES`], a margin over the main thread's default, and the
//!   module its linked 1 MiB.

#![forbid(unsafe_code)]

use std::io::{self, BufRead, BufReader, BufWriter, Write};
use std::process::ExitCode;

#[cfg(not(feature = "v1"))]
use calibra_math_engine::api;

/// The longest request, in bytes of UTF-8 and without its line end, that the
/// program reads. The engine's working memory is up to about 95 times the size
/// of a request made of many small nested values (rust/js/README.md has the
/// measurements), so 4 MiB needs at most about 400 MiB, and this is what the
/// module's memory ceiling (1 GiB, rust/.cargo/config.toml) is sized for. The
/// largest request of the conformance corpus is 210 KB.
#[cfg(not(feature = "v1"))]
pub const MAX_REQUEST_BYTES: usize = 4 * 1024 * 1024;

/// The longest request of the 1.0 engine: PROTOCOL.md's `requestBytes`.
#[cfg(feature = "v1")]
pub const MAX_REQUEST_BYTES: usize = calibra_math_engine::v1::protocol::limits::MAX_REQUEST_BYTES;

/// The stack of the native driver's thread for the 1.0 engine.
#[cfg(all(feature = "v1", not(target_os = "wasi")))]
pub const V1_STACK_BYTES: usize = 16 * 1024 * 1024;

/// The size of the buffer standard input is read through.
pub const READ_BUFFER_BYTES: usize = 64 * 1024;

/// The size of the buffer standard output is written through.
pub const WRITE_BUFFER_BYTES: usize = 64 * 1024;

#[cfg(not(feature = "v1"))]
const NOT_UTF8: &str = r#"{"protocolError":"the request is not UTF-8"}"#;

/// What reading one line gave.
#[derive(Debug, PartialEq, Eq)]
enum Line {
    /// No more input, and no byte of a line pending.
    End,
    /// A line, in the buffer, without its `\n`.
    Complete,
    /// A line longer than the limit: its bytes were skipped, the buffer is empty.
    TooLong,
}

/// Reads the next line into `buffer` (cleared first), keeping at most `limit`
/// bytes of it: a longer line is consumed to its end and reported as
/// [`Line::TooLong`], never held in memory.
fn read_line(reader: &mut impl BufRead, limit: usize, buffer: &mut Vec<u8>) -> io::Result<Line> {
    buffer.clear();
    let mut too_long = false;
    let mut started = false;
    loop {
        let available = reader.fill_buf()?;
        if available.is_empty() {
            return Ok(match (started, too_long) {
                (false, _) => Line::End,
                (true, true) => Line::TooLong,
                (true, false) => Line::Complete,
            });
        }
        started = true;
        let newline = available.iter().position(|&byte| byte == b'\n');
        let take = newline.unwrap_or(available.len());
        if !too_long {
            if buffer.len().saturating_add(take) > limit {
                too_long = true;
                buffer.clear();
                buffer.shrink_to_fit();
            } else if let Some(part) = available.get(..take) {
                buffer.extend_from_slice(part);
            }
        }
        let consumed = match newline {
            Some(_) => take.saturating_add(1),
            None => take,
        };
        reader.consume(consumed);
        if newline.is_some() {
            return Ok(if too_long {
                Line::TooLong
            } else {
                Line::Complete
            });
        }
    }
}

/// The response to one line of input.
#[cfg(not(feature = "v1"))]
fn answer(line: &[u8]) -> String {
    match std::str::from_utf8(line) {
        Ok(text) => api::call(text),
        Err(_) => NOT_UTF8.to_owned(),
    }
}

#[cfg(not(feature = "v1"))]
fn too_long_answer(limit: usize) -> String {
    format!(r#"{{"protocolError":"the request is longer than {limit} bytes"}}"#)
}

/// The response to one line of input: the 1.0 engine's, a fresh calculation.
#[cfg(feature = "v1")]
fn answer(line: &[u8]) -> String {
    calibra_math_engine::v1::calc::call(line)
}

/// The answer to a line longer than `limit`: the protocol's own error.
#[cfg(feature = "v1")]
fn too_long_answer(limit: usize) -> String {
    use calibra_math_engine::v1::protocol::{ErrorCode, Params, ProtocolError, error_json};
    error_json(&ProtocolError::new(
        ErrorCode::RequestTooLarge,
        "",
        Params::new().int("maximum", limit),
    ))
}

/// Answers every line of `reader` on `writer` (the protocol above).
fn serve(reader: &mut impl BufRead, writer: &mut impl Write, limit: usize) -> io::Result<()> {
    let mut line = Vec::new();
    loop {
        let response = match read_line(reader, limit, &mut line)? {
            Line::End => return Ok(()),
            Line::Complete => answer(&line),
            Line::TooLong => too_long_answer(limit),
        };
        writer.write_all(response.as_bytes())?;
        writer.write_all(b"\n")?;
    }
}

fn run() -> ExitCode {
    let mut reader = BufReader::with_capacity(READ_BUFFER_BYTES, io::stdin().lock());
    let mut writer = BufWriter::with_capacity(WRITE_BUFFER_BYTES, io::stdout().lock());
    let served = serve(&mut reader, &mut writer, MAX_REQUEST_BYTES);
    if served.and_then(|()| writer.flush()).is_ok() {
        ExitCode::SUCCESS
    } else {
        ExitCode::from(2)
    }
}

#[cfg(target_os = "wasi")]
fn main() -> ExitCode {
    run()
}

#[cfg(all(not(target_os = "wasi"), not(feature = "v1")))]
const STACK_BYTES: usize = api::DEEPEST_REQUEST_STACK;

#[cfg(all(not(target_os = "wasi"), feature = "v1"))]
const STACK_BYTES: usize = V1_STACK_BYTES;

#[cfg(not(target_os = "wasi"))]
fn main() -> ExitCode {
    let worker = std::thread::Builder::new()
        .stack_size(STACK_BYTES)
        .spawn(run);
    match worker.map(std::thread::JoinHandle::join) {
        Ok(Ok(code)) => code,
        _ => ExitCode::from(3),
    }
}

#[cfg(test)]
#[cfg(not(feature = "v1"))]
mod tests {
    use super::*;

    fn lines(input: &[u8], limit: usize) -> Vec<String> {
        let mut output = Vec::new();
        serve(&mut io::Cursor::new(input), &mut output, limit).unwrap();
        let text = String::from_utf8(output).unwrap();
        assert!(text.is_empty() || text.ends_with('\n'));
        text.lines().map(str::to_owned).collect()
    }

    const HASH_ABC: &str =
        r#"{"ok":true,"value":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}"#;
    const ABC: &str = r#"{"op":"stableHash","args":["abc"]}"#;

    #[test]
    fn an_empty_input_has_no_lines_and_writes_nothing() {
        assert!(lines(b"", 100).is_empty());
    }

    #[test]
    fn a_last_line_without_a_newline_is_a_request() {
        let with = lines(format!("{ABC}\n{ABC}\n").as_bytes(), 1000);
        let without = lines(format!("{ABC}\n{ABC}").as_bytes(), 1000);
        assert_eq!(with, [HASH_ABC, HASH_ABC]);
        assert_eq!(without, with);
    }

    #[test]
    fn an_empty_line_is_a_request_answered_with_a_protocol_error() {
        let out = lines(format!("\n{ABC}\n\n").as_bytes(), 1000);
        assert_eq!(out.len(), 3);
        assert!(out[0].starts_with(r#"{"protocolError":"#));
        assert_eq!(out[1], HASH_ABC);
        assert_eq!(out[0], out[2]);
        assert_eq!(lines(b"\n", 10).len(), 1);
    }

    #[test]
    fn a_line_that_is_not_utf8_is_answered_and_its_neighbours_are_not_affected() {
        let mut input = Vec::new();
        input.extend_from_slice(ABC.as_bytes());
        input.extend_from_slice(b"\n\xff\xfe{\n");
        input.extend_from_slice(b"{\"op\":\"\xc0\xaf\"}\n");
        input.extend_from_slice(b"\xed\xa0\x80\n");
        input.extend_from_slice(b"{\"op\":\"\xe2\x82");
        input.extend_from_slice(b"\n");
        input.extend_from_slice(ABC.as_bytes());
        let out = lines(&input, 1000);
        assert_eq!(out.len(), 6);
        assert_eq!(out[0], HASH_ABC);
        for refused in &out[1..5] {
            assert_eq!(refused, NOT_UTF8);
        }
        assert_eq!(out[5], HASH_ABC);
    }

    #[test]
    fn a_line_over_the_limit_is_refused_unread_and_the_next_line_is_answered() {
        let long = format!(r#"{{"op":"stableHash","args":["{}"]}}"#, "x".repeat(200));
        let input = format!("{ABC}\n{long}\n{ABC}\n{long}");
        let out = lines(input.as_bytes(), 100);
        assert_eq!(out.len(), 4);
        assert_eq!(out[0], HASH_ABC);
        assert_eq!(out[1], too_long_answer(100));
        assert_eq!(out[2], HASH_ABC);
        assert_eq!(out[3], too_long_answer(100));
        assert_eq!(
            out[1],
            r#"{"protocolError":"the request is longer than 100 bytes"}"#
        );
    }

    #[test]
    fn the_limit_is_exact_and_counts_bytes_not_characters() {
        let exact = format!(r#"{{"op":"stableHash","args":["{}"]}}"#, "€".repeat(10));
        let limit = exact.len();
        assert!(lines(exact.as_bytes(), limit)[0].starts_with(r#"{"ok":true,"value":""#));
        assert_eq!(
            lines(exact.as_bytes(), limit - 1),
            [too_long_answer(limit - 1)]
        );
    }

    #[test]
    fn a_line_longer_than_the_read_buffer_is_read_whole() {
        let mut reader = BufReader::with_capacity(7, io::Cursor::new(format!("{ABC}\n{ABC}")));
        let mut output = Vec::new();
        serve(&mut reader, &mut output, 1000).unwrap();
        assert_eq!(
            String::from_utf8(output).unwrap(),
            format!("{HASH_ABC}\n{HASH_ABC}\n")
        );
    }

    #[test]
    fn a_carriage_return_is_whitespace_of_the_request_not_a_line_end() {
        assert_eq!(lines(format!("{ABC}\r\n").as_bytes(), 1000), [HASH_ABC]);
    }

    #[test]
    fn read_line_reports_what_it_read() {
        let mut buffer = Vec::new();
        let mut reader = io::Cursor::new(&b"ab\n\ncd"[..]);
        assert_eq!(
            read_line(&mut reader, 10, &mut buffer).unwrap(),
            Line::Complete
        );
        assert_eq!(buffer, b"ab");
        assert_eq!(
            read_line(&mut reader, 10, &mut buffer).unwrap(),
            Line::Complete
        );
        assert!(buffer.is_empty());
        assert_eq!(
            read_line(&mut reader, 10, &mut buffer).unwrap(),
            Line::Complete
        );
        assert_eq!(buffer, b"cd");
        assert_eq!(read_line(&mut reader, 10, &mut buffer).unwrap(), Line::End);
    }

    #[test]
    fn a_failed_write_is_an_error_not_a_panic() {
        struct Closed;
        impl Write for Closed {
            fn write(&mut self, _: &[u8]) -> io::Result<usize> {
                Err(io::ErrorKind::BrokenPipe.into())
            }
            fn flush(&mut self) -> io::Result<()> {
                Ok(())
            }
        }
        let mut input = io::Cursor::new(format!("{ABC}\n").into_bytes());
        assert!(serve(&mut input, &mut Closed, 1000).is_err());
    }
}

#[cfg(test)]
#[cfg(feature = "v1")]
mod v1_tests {
    use super::*;

    fn lines(input: &[u8], limit: usize) -> Vec<String> {
        let mut output = Vec::new();
        serve(&mut io::Cursor::new(input), &mut output, limit).unwrap();
        let text = String::from_utf8(output).unwrap();
        assert!(text.is_empty() || text.ends_with('\n'));
        text.lines().map(str::to_owned).collect()
    }

    const QUANTILE: &str =
        r#"{"op":"statistics.normalQuantile","input":{"cumulativeProbability":"0.975"}}"#;

    #[test]
    fn every_line_is_one_request_and_gets_one_answer() {
        let out = lines(format!("{QUANTILE}\n\n{QUANTILE}").as_bytes(), 1000);
        assert_eq!(out.len(), 3);
        assert!(out[0].starts_with(r#"{"ok":true"#), "{}", out[0]);
        assert!(out[0].contains(r#""quantile":"1.959963984540054235524594430520552""#));
        assert!(out[1].contains(r#""code":"ERR_JSON_SYNTAX""#), "{}", out[1]);
        assert_eq!(out[0], out[2]);
    }

    #[test]
    fn a_line_that_is_not_utf8_is_answered_by_the_request_layer() {
        let mut input = Vec::new();
        input.extend_from_slice(b"{\"op\":\"\xc0\xaf\"}\n");
        input.extend_from_slice(QUANTILE.as_bytes());
        let out = lines(&input, 1000);
        assert_eq!(out.len(), 2);
        assert!(
            out[0].contains(r#""code":"ERR_INVALID_UTF8""#),
            "{}",
            out[0]
        );
        assert!(out[1].starts_with(r#"{"ok":true"#));
    }

    #[test]
    fn a_line_over_the_limit_is_the_protocols_request_too_large() {
        let long = format!("{QUANTILE}{}", " ".repeat(100));
        let out = lines(format!("{long}\n{QUANTILE}").as_bytes(), QUANTILE.len());
        assert_eq!(out.len(), 2);
        assert_eq!(
            out[0],
            format!(
                r#"{{"ok":false,"error":{{"code":"ERR_REQUEST_TOO_LARGE","path":"","params":{{"maximum":"{}"}},"message":"The request is larger than {} bytes."}}}}"#,
                QUANTILE.len(),
                QUANTILE.len()
            )
        );
        assert!(out[1].starts_with(r#"{"ok":true"#));
    }

    #[test]
    fn info_reports_every_limit_of_the_protocol_with_the_monte_carlo_work() {
        let out = lines(br#"{"op":"info"}"#, 1000);
        for (name, value) in calibra_math_engine::v1::protocol::limits::BOUNDARY_LIMITS {
            assert!(out[0].contains(&format!(r#""{name}":"{value}""#)), "{name}");
        }
        assert!(out[0].contains(r#""monteCarloWork":"500000000""#));
    }

    #[test]
    fn the_limit_is_the_protocols() {
        assert_eq!(MAX_REQUEST_BYTES, 16_777_216);
    }
}
