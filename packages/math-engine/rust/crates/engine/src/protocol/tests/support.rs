//! Helpers of the tests: a small JSON tree reader for the responses, a mock
//! calculation layer, valid requests of every operation, and a seeded generator.

use crate::protocol::{
    BudgetEntry, Build, Calculator, CdfResult, CoverageFactorResult, Diagnostic, DiagnosticCode,
    ErrorCode, Evaluated, FormulaCheckResult, FormulaEvaluateResult, FormulaEvaluateStepsResult,
    ModelResult, Outcome, Params, ProtocolError, QuantileResult, Request, ResultBody, StepOutcome,
    SyntaxNode, SyntaxOperator, SyntaxTree, TypeAResult, TypeBResult, WelchSatterthwaiteResult,
    field_path, index_path,
};

pub const BUILD: Build<'static> = Build {
    engine_version: "1.0.0-test",
};

#[derive(Clone, Debug, PartialEq)]
pub enum J {
    Null,
    Bool(bool),
    Str(String),
    Num(String),
    Arr(Vec<J>),
    Obj(Vec<(String, J)>),
}

impl J {
    pub fn get(&self, key: &str) -> Option<&J> {
        match self {
            J::Obj(members) => members.iter().find(|(name, _)| name == key).map(|(_, v)| v),
            _ => None,
        }
    }

    pub fn str(&self) -> Option<&str> {
        match self {
            J::Str(text) => Some(text),
            _ => None,
        }
    }

    pub fn at(&self, index: usize) -> Option<&J> {
        match self {
            J::Arr(items) => items.get(index),
            _ => None,
        }
    }
}

/// A JSON text known to be well formed, as a value.
pub fn parse(text: &str) -> J {
    parse_json(text).unwrap_or_else(|error| panic!("{error}: {text}"))
}

struct P<'a> {
    bytes: &'a [u8],
    at: usize,
}

impl P<'_> {
    fn bump(&mut self, by: usize) {
        self.at = self.at.saturating_add(by);
    }

    fn ws(&mut self) {
        while matches!(self.bytes.get(self.at), Some(b' ' | b'\t' | b'\n' | b'\r')) {
            self.bump(1);
        }
    }

    fn value(&mut self) -> Result<J, String> {
        self.ws();
        match self.bytes.get(self.at).copied() {
            Some(b'{') => {
                self.bump(1);
                let mut members = Vec::new();
                self.ws();
                if self.bytes.get(self.at) == Some(&b'}') {
                    self.bump(1);
                    return Ok(J::Obj(members));
                }
                loop {
                    self.ws();
                    let J::Str(key) = self.value()? else {
                        return Err("key".into());
                    };
                    self.ws();
                    if self.bytes.get(self.at) != Some(&b':') {
                        return Err("colon".into());
                    }
                    self.bump(1);
                    let value = self.value()?;
                    if members.iter().any(|(name, _): &(String, J)| *name == key) {
                        return Err(format!("duplicate {key}"));
                    }
                    members.push((key, value));
                    self.ws();
                    match self.bytes.get(self.at) {
                        Some(b',') => self.bump(1),
                        Some(b'}') => {
                            self.bump(1);
                            return Ok(J::Obj(members));
                        }
                        _ => return Err("object end".into()),
                    }
                }
            }
            Some(b'[') => {
                self.bump(1);
                let mut items = Vec::new();
                self.ws();
                if self.bytes.get(self.at) == Some(&b']') {
                    self.bump(1);
                    return Ok(J::Arr(items));
                }
                loop {
                    items.push(self.value()?);
                    self.ws();
                    match self.bytes.get(self.at) {
                        Some(b',') => self.bump(1),
                        Some(b']') => {
                            self.bump(1);
                            return Ok(J::Arr(items));
                        }
                        _ => return Err("array end".into()),
                    }
                }
            }
            Some(b'"') => {
                self.bump(1);
                let mut out = Vec::new();
                loop {
                    match self.bytes.get(self.at).copied() {
                        None => return Err("unterminated".into()),
                        Some(b'"') => {
                            self.bump(1);
                            return String::from_utf8(out)
                                .map(J::Str)
                                .map_err(|_| "utf8".to_string());
                        }
                        Some(b'\\') => {
                            self.bump(1);
                            let escape = self.bytes.get(self.at).copied().ok_or("escape")?;
                            self.bump(1);
                            match escape {
                                b'"' => out.push(b'"'),
                                b'\\' => out.push(b'\\'),
                                b'/' => out.push(b'/'),
                                b'b' => out.push(8),
                                b'f' => out.push(12),
                                b'n' => out.push(b'\n'),
                                b'r' => out.push(b'\r'),
                                b't' => out.push(b'\t'),
                                b'u' => {
                                    let hex = self
                                        .bytes
                                        .get(self.at..self.at.saturating_add(4))
                                        .ok_or("hex")?;
                                    let hex = std::str::from_utf8(hex).map_err(|_| "hex")?;
                                    let unit = u32::from_str_radix(hex, 16).map_err(|_| "hex")?;
                                    self.bump(4);
                                    let ch = char::from_u32(unit).ok_or("surrogate")?;
                                    let mut buffer = [0u8; 4];
                                    out.extend_from_slice(ch.encode_utf8(&mut buffer).as_bytes());
                                }
                                _ => return Err("bad escape".into()),
                            }
                        }
                        Some(byte) if byte < 0x20 => return Err("control".into()),
                        Some(byte) => {
                            out.push(byte);
                            self.bump(1);
                        }
                    }
                }
            }
            Some(b't') if self.bytes.get(self.at..self.at.saturating_add(4)) == Some(b"true") => {
                self.bump(4);
                Ok(J::Bool(true))
            }
            Some(b'f') if self.bytes.get(self.at..self.at.saturating_add(5)) == Some(b"false") => {
                self.bump(5);
                Ok(J::Bool(false))
            }
            Some(b'n') if self.bytes.get(self.at..self.at.saturating_add(4)) == Some(b"null") => {
                self.bump(4);
                Ok(J::Null)
            }
            Some(b'-' | b'0'..=b'9') => {
                let start = self.at;
                while matches!(
                    self.bytes.get(self.at),
                    Some(b'-' | b'+' | b'.' | b'e' | b'E' | b'0'..=b'9')
                ) {
                    self.bump(1);
                }
                Ok(J::Num(
                    String::from_utf8_lossy(&self.bytes[start..self.at]).into_owned(),
                ))
            }
            _ => Err(format!("unexpected at {}", self.at)),
        }
    }
}

pub fn parse_json(text: &str) -> Result<J, String> {
    let mut parser = P {
        bytes: text.as_bytes(),
        at: 0,
    };
    let value = parser.value()?;
    parser.ws();
    if parser.at != text.len() {
        return Err("trailing".into());
    }
    Ok(value)
}

pub fn is_hex64(text: &str) -> bool {
    text.len() == 64 && text.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}

fn path_is_well_formed(path: &str) -> bool {
    let bytes = path.as_bytes();
    let mut at = 0usize;
    let mut first = true;
    while at < bytes.len() {
        match bytes[at] {
            b'.' if !first => {
                at = at.saturating_add(1);
                let start = at;
                while at < bytes.len() && (bytes[at].is_ascii_alphanumeric() || bytes[at] == b'_') {
                    at = at.saturating_add(1);
                }
                if at == start || bytes[start].is_ascii_digit() {
                    return false;
                }
            }
            b'[' => {
                at = at.saturating_add(1);
                if bytes.get(at) == Some(&b'"') {
                    at = at.saturating_add(1);
                    while at < bytes.len() {
                        match bytes[at] {
                            b'\\' => at = at.saturating_add(2),
                            b'"' => break,
                            _ => at = at.saturating_add(1),
                        }
                    }
                    at = at.saturating_add(1);
                } else {
                    let start = at;
                    while at < bytes.len() && bytes[at].is_ascii_digit() {
                        at = at.saturating_add(1);
                    }
                    if at == start {
                        return false;
                    }
                }
                if bytes.get(at) != Some(&b']') {
                    return false;
                }
                at = at.saturating_add(1);
            }
            byte if first && (byte.is_ascii_alphabetic() || byte == b'_') => {
                while at < bytes.len() && (bytes[at].is_ascii_alphanumeric() || bytes[at] == b'_') {
                    at = at.saturating_add(1);
                }
            }
            _ => return false,
        }
        first = false;
    }
    true
}

/// Checks that a response is well formed: valid JSON, a success with its
/// fingerprints or an error with a known code, a well-formed path, parameters
/// and a message. Returns the parsed response.
pub fn check_response(text: &str) -> J {
    let parsed = parse_json(text).unwrap_or_else(|why| panic!("not JSON ({why}): {text}"));
    match parsed.get("ok") {
        Some(J::Bool(true)) => {
            let result = parsed.get("result").expect("result");
            assert!(matches!(result, J::Obj(_)));
            if result.get("contractVersion").is_none() {
                assert!(is_hex64(
                    result.get("inputFingerprint").and_then(J::str).unwrap()
                ));
                assert!(is_hex64(
                    result.get("resultFingerprint").and_then(J::str).unwrap()
                ));
                assert!(matches!(result.get("diagnostics"), Some(J::Arr(_))));
            }
        }
        Some(J::Bool(false)) => {
            let error = parsed.get("error").expect("error");
            let code = error.get("code").and_then(J::str).expect("code");
            assert!(ErrorCode::from_text(code).is_some(), "unknown code {code}");
            let path = error.get("path").and_then(J::str).expect("path");
            assert!(path_is_well_formed(path), "bad path {path:?}");
            assert!(matches!(error.get("params"), Some(J::Obj(_))));
            assert!(
                !error
                    .get("message")
                    .and_then(J::str)
                    .expect("message")
                    .is_empty()
            );
        }
        other => panic!("no ok: {other:?}"),
    }
    parsed
}

pub fn error_of(text: &str) -> (String, String) {
    let parsed = check_response(text);
    let error = parsed.get("error").expect("an error response");
    (
        error.get("code").and_then(J::str).unwrap().to_owned(),
        error.get("path").and_then(J::str).unwrap().to_owned(),
    )
}

/// Reads `text` and returns `(code, path)` of its error.
pub fn refusal(text: &str) -> (String, String) {
    match crate::protocol::decode_request(text.as_bytes()) {
        Ok(request) => panic!("accepted: {request:?}"),
        Err(error) => (error.code.as_str().to_owned(), error.path),
    }
}

pub fn accepted(text: &str) -> Request {
    match crate::protocol::decode_request(text.as_bytes()) {
        Ok(request) => request,
        Err(error) => panic!("refused: {error}: {text}"),
    }
}

/// A calculation layer that answers with made-up numbers shaped like the real ones.
pub struct Mock;

fn s(value: &str) -> String {
    value.to_owned()
}

impl Calculator for Mock {
    fn evaluate(&self, request: &Request) -> Outcome<Evaluated> {
        let mut diagnostics = Vec::new();
        let (normal_form, body) = match request {
            Request::Info => return Err(crate::protocol::internal_error("mock.info")),
            Request::FormulaCheck(check) => (
                Some(check.formula.clone()),
                ResultBody::FormulaCheck(mock_check(
                    check.variables.as_deref().unwrap_or_default(),
                )),
            ),
            Request::FormulaEvaluateSteps(worksheet) => (None, mock_steps(worksheet)),
            Request::FormulaEvaluate(evaluate) => (
                Some(evaluate.formula.clone()),
                ResultBody::FormulaEvaluate(FormulaEvaluateResult { value: s("1.5") }),
            ),
            Request::ModelEvaluate(model) => {
                let budget = model
                    .quantities
                    .iter()
                    .map(|(symbol, quantity)| BudgetEntry {
                        symbol: symbol.clone(),
                        kind: quantity.uncertainty.kind(),
                        estimate: s("1"),
                        variance: s("0.01"),
                        standard_uncertainty: s("0.1"),
                        degrees_of_freedom: s("Infinity"),
                        sensitivity: s("1"),
                        contribution: s("0.01"),
                        share: Some(s("0.5")),
                        meta: quantity.meta.clone(),
                    })
                    .collect();
                diagnostics.push(Diagnostic::new(
                    DiagnosticCode::CovarianceTermsIncluded,
                    Params::new().int("count", model.relationships.len()),
                ));
                (
                    Some(model.formula.clone()),
                    ResultBody::Model(Box::new(ModelResult {
                        value: s("3"),
                        combined_variance: s("0.04"),
                        combined_standard_uncertainty: s("0.2"),
                        effective_degrees_of_freedom: s("Infinity"),
                        coverage_factor: s("2"),
                        coverage_probability: Some(s("0.9545")),
                        coverage_degrees_of_freedom: Some(s("Infinity")),
                        expanded_uncertainty: s("0.4"),
                        budget,
                        second_order: None,
                        monte_carlo: None,
                    })),
                )
            }
            Request::CurveFit(fit) => {
                let p = fit.parameter_names.len();
                (
                    None,
                    ResultBody::Fit(Box::new(crate::protocol::FitResult {
                        parameters: fit
                            .parameter_names
                            .iter()
                            .map(|name| crate::protocol::FitParameter {
                                name: name.clone(),
                                value: s("1"),
                                standard_uncertainty: s("0.1"),
                            })
                            .collect(),
                        covariance: vec![vec![s("0.01"); p]; p],
                        correlation: vec![vec![Some(s("1")); p]; p],
                        degrees_of_freedom: s("Infinity"),
                        residual_degrees_of_freedom: 1,
                        residual_sum_of_squares: s("0.5"),
                        residual_standard_deviation: None,
                        r_squared: Some(s("0.99")),
                        predictions: Vec::new(),
                        fitted: Vec::new(),
                        observations: None,
                        stated: None,
                    })),
                )
            }
            Request::ModelEvaluateJoint(joint) => {
                let n = joint.measurands.len();
                let measurands = joint
                    .measurands
                    .iter()
                    .map(|measurand| crate::protocol::MeasurandResult {
                        name: measurand.name.clone(),
                        normal_form: measurand.formula.clone(),
                        result: ModelResult {
                            value: s("3"),
                            combined_variance: s("0.04"),
                            combined_standard_uncertainty: s("0.2"),
                            effective_degrees_of_freedom: s("Infinity"),
                            coverage_factor: s("2"),
                            coverage_probability: Some(s("0.9545")),
                            coverage_degrees_of_freedom: Some(s("Infinity")),
                            expanded_uncertainty: s("0.4"),
                            budget: Vec::new(),
                            second_order: None,
                            monte_carlo: None,
                        },
                        diagnostics: Vec::new(),
                        input_fingerprint: "0".repeat(64),
                        result_fingerprint: "0".repeat(64),
                    })
                    .collect();
                (
                    None,
                    ResultBody::Joint(Box::new(crate::protocol::JointResult {
                        measurands,
                        covariance: vec![vec![s("0.04"); n]; n],
                        correlation: vec![vec![Some(s("1")); n]; n],
                        monte_carlo: None,
                    })),
                )
            }
            Request::UncertaintyTypeA(type_a) => (
                None,
                ResultBody::TypeA(TypeAResult {
                    count: u64::try_from(type_a.observations.len()).unwrap_or(0),
                    mean: s("1"),
                    sample_variance: s("0.1"),
                    sample_standard_deviation: s("0.3"),
                    variance_of_mean: s("0.01"),
                    standard_uncertainty: s("0.1"),
                    degrees_of_freedom: s("4"),
                }),
            ),
            Request::UncertaintyTypeB(_) => (
                None,
                ResultBody::TypeB(TypeBResult {
                    half_width: Some(s("0.5")),
                    variance: s("0.08"),
                    standard_uncertainty: s("0.28"),
                }),
            ),
            Request::StatisticsCoverageFactor(_) => (
                None,
                ResultBody::CoverageFactor(CoverageFactorResult {
                    coverage_factor: s("2"),
                    coverage_degrees_of_freedom: s("Infinity"),
                }),
            ),
            Request::StatisticsStudentTQuantile(_) | Request::StatisticsNormalQuantile(_) => (
                None,
                ResultBody::Quantile(QuantileResult {
                    quantile: s("1.96"),
                }),
            ),
            Request::StatisticsStudentTCdf(_) => {
                (None, ResultBody::Cdf(CdfResult { cdf: s("0.975") }))
            }
            Request::StatisticsWelchSatterthwaite(_) => (
                None,
                ResultBody::WelchSatterthwaite(WelchSatterthwaiteResult {
                    combined_variance: s("0.04"),
                    effective_degrees_of_freedom: s("12.5"),
                }),
            ),
            Request::ModelEstimate(model) => (
                Some(model.formula.clone()),
                ResultBody::Estimate(crate::protocol::EstimateResult::Priced {
                    trial_work: 56,
                    trial_work_bound: 56,
                    trials: 100_000,
                    work_limit: 500_000_000,
                    maximum_work: 5_600_000,
                }),
            ),
            Request::StatisticsDominantCoverageFactor(_) => (
                None,
                ResultBody::DominantCoverageFactor(crate::protocol::DominantCoverageFactorResult {
                    convolution_coverage_factor: s("1.75"),
                    distribution_coverage_factor: s("1.65"),
                    distribution_factor_coverage: s("0.93"),
                }),
            ),
        };
        Ok(Evaluated {
            normal_form,
            diagnostics,
            body,
        })
    }
}

/// A `formula.check` result shaped like the real one: the sum of the
/// variables (or the literal 1 when there are none), as a tree.
pub fn mock_check(variables: &[String]) -> FormulaCheckResult {
    let mut sorted: Vec<String> = variables.to_vec();
    sorted.sort();
    let tree = left_sum(&sorted);
    let depth = if sorted.len() <= 1 {
        1
    } else {
        u64::try_from(sorted.len()).unwrap_or(0)
    };
    FormulaCheckResult {
        variables: sorted,
        node_count: u64::try_from(tree.nodes.len()).unwrap_or(0),
        depth,
        tree: Some(tree),
    }
}

/// `((a + b) + c) + …`: each sum's left operand is the sum before it.
pub fn left_sum(names: &[String]) -> SyntaxTree {
    let mut nodes = Vec::new();
    let mut previous: Option<usize> = None;
    for name in names {
        nodes.push(SyntaxNode::Variable { name: name.clone() });
        let leaf = nodes.len().saturating_sub(1);
        previous = Some(match previous {
            None => leaf,
            Some(left) => {
                nodes.push(SyntaxNode::Binary {
                    operator: SyntaxOperator::Add,
                    left,
                    right: leaf,
                });
                nodes.len().saturating_sub(1)
            }
        });
    }
    match previous {
        Some(root) => SyntaxTree { nodes, root },
        None => SyntaxTree {
            nodes: vec![SyntaxNode::Literal { value: s("1") }],
            root: 0,
        },
    }
}

/// A worksheet's outcomes shaped like the real ones: a step whose formula
/// contains `?` does not parse; one that mentions an earlier failed step fails
/// with `ERR_DEPENDENCY_FAILED`; every other step is worth its index.
pub fn mock_steps(worksheet: &crate::protocol::FormulaEvaluateStepsRequest) -> ResultBody {
    let mut failed: Vec<&str> = Vec::new();
    let mut steps = Vec::new();
    for (index, step) in worksheet.steps.iter().enumerate() {
        let path = field_path(&index_path("input.steps", index), "formula");
        let dependency = failed
            .iter()
            .find(|name| step.formula.contains(**name))
            .copied();
        let (normal_form, outcome) = if step.formula.contains('?') {
            (
                None,
                Err(ProtocolError::new(
                    ErrorCode::FormulaSyntax,
                    path,
                    Params::new().text("position", "0").text("found", "?"),
                )),
            )
        } else if let Some(name) = dependency {
            (
                Some(step.formula.replace(' ', "")),
                Err(ProtocolError::new(
                    ErrorCode::DependencyFailed,
                    path,
                    Params::new().text("step", name),
                )),
            )
        } else {
            (Some(step.formula.replace(' ', "")), Ok(index.to_string()))
        };
        if outcome.is_err() {
            failed.push(step.name.as_str());
        }
        steps.push(StepOutcome {
            name: step.name.clone(),
            normal_form,
            outcome,
        });
    }
    ResultBody::FormulaEvaluateSteps(FormulaEvaluateStepsResult { steps })
}

/// A valid request of every operation, written with member names in the
/// order a host would write them; and a second fit (shared influences) and a
/// second joint evaluation (a measurand's coverage and a joint run), so that
/// the fuzzers mutate what contract 1.4 added.
pub fn valid_requests() -> Vec<(&'static str, String)> {
    vec![
        ("info", r#"{"op":"info"}"#.into()),
        (
            "formula.check",
            r#"{"op":"formula.check","options":{"formulaLimits":{"maxAstNodes":64}},"input":{"formula":"a + b * 2","variables":["a","b"]}}"#.into(),
        ),
        (
            "formula.evaluate",
            r#"{"op":"formula.evaluate","input":{"formula":"a + b","values":{"a":"0.1","b":0.2}}}"#.into(),
        ),
        ("formula.evaluateSteps", STEPS.into()),
        ("model.evaluate", MODEL.into()),
        (
            "model.evaluateJoint",
            r#"{"op":"model.evaluateJoint","options":{"secondOrder":false},"input":{"quantities":{"a":{"estimate":"1","uncertainty":{"kind":"trapezoidal","halfWidth":"0.2","beta":"0.5"}},"b":{"estimate":"2","uncertainty":{"kind":"typeA","standardDeviation":"0.1","averagedReadings":4},"degreesOfFreedom":9}},"measurands":[{"name":"s","formula":"a+b"},{"name":"d","formula":"s-2*a"}],"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}"#.into(),
        ),
        (
            "uncertainty.typeA",
            r#"{"op":"uncertainty.typeA","input":{"observations":["10.1","10.3",10.2,"10.25"]}}"#.into(),
        ),
        (
            "uncertainty.typeB",
            r#"{"op":"uncertainty.typeB","input":{"kind":"triangular","limits":{"lower":"-0.5","upper":"0.7"}}}"#.into(),
        ),
        (
            "statistics.coverageFactor",
            r#"{"op":"statistics.coverageFactor","input":{"coverageProbability":"0.9545","degreesOfFreedomRule":"fractional","degreesOfFreedom":"8"}}"#.into(),
        ),
        (
            "statistics.studentTQuantile",
            r#"{"op":"statistics.studentTQuantile","input":{"cumulativeProbability":0.975,"degreesOfFreedom":10}}"#.into(),
        ),
        (
            "statistics.studentTCdf",
            r#"{"op":"statistics.studentTCdf","input":{"t":"-1.5","degreesOfFreedom":"4.5"}}"#.into(),
        ),
        (
            "statistics.normalQuantile",
            r#"{"op":"statistics.normalQuantile","input":{"cumulativeProbability":"0.975"}}"#.into(),
        ),
        (
            "statistics.welchSatterthwaite",
            r#"{"op":"statistics.welchSatterthwaite","input":{"terms":{"x":{"scaledUncertainty":"0.3","degreesOfFreedom":"9"},"y":{"scaledUncertainty":"-0.2"}},"correlations":[{"between":["x","y"],"value":"0.4"}]}}"#.into(),
        ),
        (
            "curve.fit",
            r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":1,"y":"2.1"},{"x":2,"y":"3.9"},{"x":3,"y":"6.2"}],"evaluateAt":["2.5"]}}"#.into(),
        ),
        (
            "model.estimate",
            r#"{"op":"model.estimate","options":{"monteCarlo":{"kind":"fixed","trials":100000,"maxWork":10000000}},"input":{"formula":"a+b","quantities":{"a":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"0.1"}},"b":{"estimate":"2","uncertainty":{"kind":"rectangular","halfWidth":"0.3"}}},"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}"#.into(),
        ),
        (
            "statistics.dominantCoverageFactor",
            r#"{"op":"statistics.dominantCoverageFactor","input":{"distribution":"rectangular","coverageProbability":"0.95","ratio":"0.2"}}"#.into(),
        ),
        (
            "curve.fit",
            r#"{"op":"curve.fit","input":{"model":{"kind":"polynomial","degree":1},"points":[{"x":1,"y":"2.1","standardUncertainty":"0.1","influences":{"s":"1"}},{"x":2,"y":"3.9","standardUncertainty":"0.1","influences":{"s":"1","t":"0.5"}},{"x":3,"y":"6.2","standardUncertainty":"0.2"}],"quantities":{"s":{"estimate":"0","uncertainty":{"kind":"standard","standardUncertainty":"0.05"},"degreesOfFreedom":"8"},"t":{"estimate":"0","uncertainty":{"kind":"rectangular","halfWidth":"0.1"}}},"relationships":[{"kind":"correlation","between":["s","t"],"value":"0.5"}],"evaluateAt":["2.5"],"coverageProbability":"0.95","degreesOfFreedomRule":"truncated"}}"#.into(),
        ),
        (
            "model.evaluateJoint",
            r#"{"op":"model.evaluateJoint","options":{"secondOrder":false,"monteCarlo":{"kind":"fixed","trials":1000,"coverageProbability":"0.95","seed":5,"maxWork":100000000}},"input":{"quantities":{"a":{"estimate":"1","uncertainty":{"kind":"standard","standardUncertainty":"0.1"}},"b":{"estimate":"2","uncertainty":{"kind":"rectangular","halfWidth":"0.2"}}},"measurands":[{"name":"m1","formula":"a+b"},{"name":"m2","formula":"m1*b","coverageFactor":"2"}],"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}"#.into(),
        ),
    ]
}

pub const STEPS: &str = r#"{"op":"formula.evaluateSteps","options":{"formulaLimits":{"maxAstNodes":64}},"input":{"values":{"m":"2.50","g":9.81},"steps":[{"name":"w","formula":"m * g"},{"formula":"w / 2","name":"half"},{"name":"bad","formula":"w ?"},{"name":"after","formula":"bad + 1"}]}}"#;

pub const MODEL: &str = r#"{
  "op": "model.evaluate",
  "options": {
    "formulaLimits": { "maxAstDepth": 128 },
    "secondOrder": true,
    "monteCarlo": { "kind": "adaptive", "significantDigits": 2, "maxTrials": 2000000, "seed": "18446744073709551615" }
  },
  "input": {
    "formula": "r * i / (1 + alpha * t)",
    "quantities": {
      "r": { "estimate": "100.0", "unit": "ohm", "source": "cert 17", "certificateId": "C-17", "calibrationDate": "2026-03-01", "notes": "n",
             "uncertainty": { "kind": "normal", "expandedUncertainty": "0.02", "coverageFactor": 2 },
             "degreesOfFreedom": "50", "metadata": { "lab": "L1", "n": "3", "ok": true, "x": null } },
      "i": { "uncertainty": { "kind": "typeA", "observations": ["1.01", "1.02", "1.00", "1.03"] } },
      "alpha": { "estimate": "0.00385", "sensitivity": "-2", "uncertainty": { "kind": "rectangular", "halfWidth": "0.00001" } },
      "t": { "estimate": 20, "uncertainty": { "kind": "custom", "limits": { "lower": "-0.1", "upper": "0.1" }, "divisor": "1.7" } }
    },
    "relationships": [
      { "kind": "correlation", "between": ["r", "t"], "value": "0.25" },
      { "kind": "covariance", "between": ["alpha", "t"], "value": "1e-9" }
    ],
    "coverageProbability": "0.9545","degreesOfFreedomRule":"fractional"
  }
}"#;

/// SplitMix64.
#[derive(Clone, Debug)]
pub struct Rng(pub u64);

impl Rng {
    pub fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    pub fn below(&mut self, n: usize) -> usize {
        let bound = u64::try_from(n).unwrap_or(u64::MAX).max(1);
        usize::try_from(self.next_u64().checked_rem(bound).unwrap_or(0)).unwrap_or(0)
    }

    pub fn chance(&mut self, one_in: usize) -> bool {
        self.below(one_in) == 0
    }
}
