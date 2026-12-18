//! The wire protocol (README, "Wire protocol"): a request in, a response out,
//! both JSON text.
//!
//! ```json
//! { "op": "fingerprintText", "args": ["abc"] }
//! { "ok": true, "value": "sha256:ba78…" }
//! { "ok": false, "error": { "code": "…", "message": "…", "details": {} } }
//! ```
//!
//! Besides the reference's two outcomes, a response can say three things the
//! reference never does, each in its own shape so that no reader mistakes one
//! for an engine result:
//!
//! - `{"pending": true, "op": "…"}`: the op is one of the reference's, not
//!   implemented here yet (or its area is compiled out);
//! - `{"protocolError": "…"}`: the request is malformed (not JSON, an unknown
//!   op, arguments an internal op cannot take);
//! - `{"unmodelled": "…"}`: the reference would run the caller's code (a
//!   getter, a `toString`) or throw something other than a
//!   `CalculationEngineError`, which the wire cannot carry.
//!
//! A request may carry an `id` (any JSON value), echoed first in its response.
//!
//! # Adding ops
//!
//! Each area answers its ops in its own file under `api/`, through a function
//! of type [`AreaDispatch`]: it returns `None` for an op that is not its own,
//! and `Some(result)` otherwise. [`AREAS`] chains them, the next wave's behind
//! their features; nothing else is shared. An op is also listed in
//! [`ops::KNOWN_OPS`], so that it reads as pending until its area answers it.

mod foundation;
pub mod ops;

/// The `limits` argument of the numeric-validation ops, read from the wire.
#[cfg(test)]
pub(crate) use foundation::limits_from as foundation_limits;

#[cfg(feature = "wave-formula")]
mod formula;
#[cfg(feature = "wave-model")]
mod model;
mod numeric;
mod stats;
mod syntax;
#[cfg(feature = "wave-uncertainty")]
mod uncertainty;

use crate::errors::{EngineError, Failure};
use crate::value::json::{self, Json};
use crate::value::{JsValue, tjson};

/// One call: the op, its arguments (a trailing argument not passed is not in
/// the slice) and the `engine` options of `engine.*` ops.
#[derive(Debug)]
pub struct Call<'a> {
    pub op: &'a str,
    pub args: &'a [JsValue],
    pub engine: Option<&'a JsValue>,
}

static UNDEFINED: JsValue = JsValue::Undefined;

impl Call<'_> {
    /// Argument `index`, `undefined` when not passed.
    #[must_use]
    pub fn arg(&self, index: usize) -> &JsValue {
        self.args.get(index).unwrap_or(&UNDEFINED)
    }

    /// Argument `index`, `None` when not passed.
    #[must_use]
    pub fn optional_arg(&self, index: usize) -> Option<&JsValue> {
        self.args.get(index)
    }
}

/// What an op answers.
#[derive(Debug)]
pub enum OpError {
    /// The reference threw this `CalculationEngineError`.
    Engine(EngineError),
    /// The reference would do something the wire cannot carry.
    Unmodelled(String),
    /// The arguments are not what this op takes.
    Protocol(String),
}

impl From<EngineError> for OpError {
    fn from(error: EngineError) -> OpError {
        OpError::Engine(error)
    }
}

impl From<Failure> for OpError {
    fn from(failure: Failure) -> OpError {
        match failure {
            Failure::Engine(error) => OpError::Engine(error),
            Failure::Unmodelled(unmodelled) => OpError::Unmodelled(unmodelled.reason),
        }
    }
}

/// The result of one op.
pub type OpResult = Result<JsValue, OpError>;

/// An area's dispatch hook: `None` when `call.op` is not one of its ops.
pub type AreaDispatch = fn(&Call<'_>) -> Option<OpResult>;

/// Every area's hook, in order. The first `Some` answers.
pub const AREAS: &[AreaDispatch] = &[
    foundation::dispatch,
    numeric::dispatch,
    stats::dispatch,
    syntax::dispatch,
    #[cfg(feature = "wave-formula")]
    formula::dispatch,
    #[cfg(feature = "wave-uncertainty")]
    uncertainty::dispatch,
    #[cfg(feature = "wave-model")]
    model::dispatch,
];

/// The outcome of a request.
#[derive(Debug)]
pub enum Response {
    Value(JsValue),
    Error(EngineError),
    Pending(String),
    Unmodelled(String),
    Protocol(String),
}

/// A parsed request.
#[derive(Debug)]
pub struct Request {
    pub id: Option<Json>,
    pub op: String,
    pub args: Vec<JsValue>,
    pub engine: Option<JsValue>,
}

/// Reads a request from its JSON tree.
pub fn parse_request(tree: &Json) -> Result<Request, String> {
    let Json::Object(members) = tree else {
        return Err("a request is a JSON object".to_owned());
    };
    if let Some((key, _)) = members
        .iter()
        .find(|(key, _)| !matches!(key.as_str(), "id" | "op" | "args" | "engine"))
    {
        return Err(format!("unexpected request field {key:?}"));
    }
    let op = tree
        .get("op")
        .and_then(Json::as_str)
        .ok_or("\"op\" must be a string")?;
    let args = match tree.get("args") {
        None => Vec::new(),
        Some(Json::Array(elements)) => elements
            .iter()
            .map(tjson::decode)
            .collect::<Result<_, _>>()?,
        Some(_) => return Err("\"args\" must be an array".to_owned()),
    };
    let engine = tree.get("engine").map(tjson::decode).transpose()?;
    Ok(Request {
        id: tree.get("id").cloned(),
        op: op.to_owned(),
        args,
        engine,
    })
}

/// Runs a parsed request.
#[must_use]
pub fn run(request: &Request) -> Response {
    let is_engine_op = request.op.starts_with("engine.");
    if request.engine.is_some() && !is_engine_op {
        return Response::Protocol(format!(
            "\"engine\" is given only to engine.* ops, not {}",
            request.op
        ));
    }
    let call = Call {
        op: &request.op,
        args: &request.args,
        engine: request.engine.as_ref(),
    };
    for dispatch in AREAS {
        if let Some(result) = dispatch(&call) {
            return match result {
                Ok(value) => Response::Value(value),
                Err(OpError::Engine(error)) => Response::Error(error),
                Err(OpError::Unmodelled(reason)) => Response::Unmodelled(reason),
                Err(OpError::Protocol(message)) => Response::Protocol(message),
            };
        }
    }
    if ops::KNOWN_OPS.contains(&request.op.as_str()) {
        Response::Pending(request.op.clone())
    } else {
        Response::Protocol(format!("unknown op {:?}", request.op))
    }
}

/// The error as the wire writes it: code, message, and details when it has some.
#[must_use]
pub fn error_to_json(error: &EngineError) -> Json {
    let mut members = vec![
        (
            "code".to_owned(),
            Json::String(error.code.as_str().to_owned()),
        ),
        ("message".to_owned(), Json::String(error.message.clone())),
    ];
    if let Some(details) = &error.details {
        members.push((
            "details".to_owned(),
            tjson::encode(&JsValue::object(details.clone())),
        ));
    }
    Json::Object(members)
}

/// A response as its JSON tree, `id` first when the request had one.
#[must_use]
pub fn response_to_json(response: &Response, id: Option<&Json>) -> Json {
    let mut members = Vec::new();
    if let Some(id) = id {
        members.push(("id".to_owned(), id.clone()));
    }
    match response {
        Response::Value(value) => {
            members.push(("ok".to_owned(), Json::Bool(true)));
            members.push(("value".to_owned(), tjson::encode(value)));
        }
        Response::Error(error) => {
            members.push(("ok".to_owned(), Json::Bool(false)));
            members.push(("error".to_owned(), error_to_json(error)));
        }
        Response::Pending(op) => {
            members.push(("pending".to_owned(), Json::Bool(true)));
            members.push(("op".to_owned(), Json::String(op.clone())));
        }
        Response::Unmodelled(reason) => {
            members.push(("unmodelled".to_owned(), Json::String(reason.clone())))
        }
        Response::Protocol(message) => {
            members.push(("protocolError".to_owned(), Json::String(message.clone())))
        }
    }
    Json::Object(members)
}

/// The stack a thread running [`call`] needs for the deepest request, with
/// room to spare: 6 MiB (a debug build uses about 3 MiB, a release build
/// about 1 MiB on x86-64). The native module program, the CLI and the
/// conformance test run calls on a thread this size; the WebAssembly module
/// is linked with a stack of 1 MiB, which `js/stack-probe.ts` measures against
/// the deepest requests.
pub const DEEPEST_REQUEST_STACK: usize = 6 * 1024 * 1024;

/// One call on the wire: request text in, response text out. Never fails: a
/// malformed request is answered with a protocol error.
#[must_use]
pub fn call(request_text: &str) -> String {
    let tree = match json::parse(request_text) {
        Ok(tree) => tree,
        Err(error) => {
            return json::to_text(&response_to_json(
                &Response::Protocol(error.to_string()),
                None,
            ));
        }
    };
    let id = match &tree {
        Json::Object(_) => tree.get("id").cloned(),
        _ => None,
    };
    let response = match parse_request(&tree) {
        Ok(request) => run(&request),
        Err(message) => Response::Protocol(message),
    };
    json::to_text(&response_to_json(&response, id.as_ref()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn outcomes_have_distinct_shapes() {
        assert_eq!(
            call(r#"{"op":"stableHash","args":["abc"]}"#),
            r#"{"ok":true,"value":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}"#
        );
        assert_eq!(
            call(r#"{"id":7,"op":"stableHash","args":[1]}"#),
            r#"{"id":7,"ok":false,"error":{"code":"ERR_INVALID_INPUT","message":"A fingerprint is taken over a string.","details":{"valueType":"number"}}}"#
        );
        assert_eq!(
            call(r#"{"op":"internal.nope"}"#),
            r#"{"protocolError":"unknown op \"internal.nope\""}"#
        );
        assert!(call("{").starts_with(r#"{"protocolError":"#));
        assert!(call(r#"{"op":"stableHash","extra":1}"#).starts_with(r#"{"protocolError":"#));
        assert!(call(r#"{"op":"stableHash","engine":{}}"#).starts_with(r#"{"protocolError":"#));
        assert!(
            call(r#"{"op":"fingerprintText","args":["a",{"$js":"symbol","description":"p"}]}"#)
                .starts_with(r#"{"unmodelled":"#)
        );
    }

    /// With every area compiled in, no op is pending: the last one answered
    /// was the model's.
    #[test]
    #[cfg(not(feature = "wave-model"))]
    fn a_known_op_without_an_area_is_pending() {
        // engine.evaluateMeasurementModel belongs to an area compiled out.
        assert_eq!(
            call(r#"{"op":"engine.evaluateMeasurementModel","engine":{},"args":[{}]}"#),
            r#"{"pending":true,"op":"engine.evaluateMeasurementModel"}"#
        );
    }

    /// The deepest request the reader accepts (`json::MAX_DEPTH` levels of
    /// objects and arrays), through every recursive pass (read, decode,
    /// canonical JSON, write, drop), fits [`DEEPEST_REQUEST_STACK`] in a debug
    /// build. A release build needs about a quarter of it.
    #[test]
    fn the_deepest_request_fits_a_bounded_stack() {
        let levels = (json::MAX_DEPTH - 2) / 2;
        let mut text = String::from(r#"{"op":"canonicalJson","args":["#);
        for _ in 0..levels {
            text.push_str(r#"{"a":["#);
        }
        text.push('1');
        for index in 0..levels {
            text.push_str(&format!(r#"],"b":{index}}}"#));
        }
        text.push_str("]}");
        let response = std::thread::Builder::new()
            .stack_size(DEEPEST_REQUEST_STACK)
            .spawn(move || call(&text))
            .unwrap()
            .join()
            .unwrap();
        assert!(response.starts_with(r#"{"ok":true,"value":"{\"a\":[{\"a\":"#));
    }

    #[test]
    fn every_area_answers_only_its_own_ops() {
        for op in ops::KNOWN_OPS {
            let call = Call {
                op,
                args: &[],
                engine: None,
            };
            let answering = AREAS
                .iter()
                .filter(|dispatch| dispatch(&call).is_some())
                .count();
            assert!(answering <= 1, "{op} is answered by {answering} areas");
        }
    }
}
