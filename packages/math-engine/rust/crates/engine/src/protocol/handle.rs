//! The whole of one call: request bytes in, response text out.
//!
//! The calculation layer implements [`Calculator`] and nothing else of this
//! module: [`handle`] reads the request, hands it over, checks and seals what
//! comes back, and writes the response. A request that is not valid, a
//! calculation that refuses, and a result that does not belong to the request
//! are all answered with an error response; nothing here panics.

use super::decode::decode_request;
use super::encode::{Build, error_json, info_json, success_json};
use super::error::{ErrorCode, Outcome, Params, ProtocolError};
use super::fingerprint::seal;
use super::request::Request;
use super::response::Evaluated;

/// What the calculation layers provide: the result of a request, or the
/// refusal (an error with its code, the path of the offending field and its
/// parameters). It is never called with [`Request::Info`].
pub trait Calculator {
    fn evaluate(&self, request: &Request) -> Outcome<Evaluated>;
}

/// The response to a request already read.
#[must_use]
pub fn respond(request: &Request, calculator: &impl Calculator, build: &Build<'_>) -> String {
    if matches!(request, Request::Info) {
        return info_json(build);
    }
    let sealed = calculator.evaluate(request).and_then(|evaluated| {
        seal(request, &evaluated).map(|fingerprints| (evaluated, fingerprints))
    });
    match sealed {
        Ok((evaluated, fingerprints)) => {
            success_json(&evaluated, &fingerprints.input, &fingerprints.result, build)
        }
        Err(error) => error_json(&error),
    }
}

/// One call of the engine: the request as bytes, the response as JSON text.
#[must_use]
pub fn handle(request: &[u8], calculator: &impl Calculator, build: &Build<'_>) -> String {
    match decode_request(request) {
        Ok(parsed) => respond(&parsed, calculator, build),
        Err(error) => error_json(&error),
    }
}

/// A refusal for a defect of the engine itself, for a calculation layer that
/// meets a state its own checks should have made impossible. It is an error
/// like any other, so no layer needs to panic.
#[must_use]
pub fn internal_error(site: &'static str) -> ProtocolError {
    ProtocolError::new(ErrorCode::Internal, "", Params::new().text("site", site))
}
