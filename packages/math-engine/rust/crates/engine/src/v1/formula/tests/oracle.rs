//! Against the oracle (`rust/oracle`, an independent Python implementation
//! of SPEC.md).
//!
//! - `function_tables`: the `formula.evaluate` rows of
//!   `oracle/cases/functions/*.jsonl` against `oracle/expected/functions`.
//!   `#[ignore]`d (about 27 000 rows; run it in release):
//!
//!   ```text
//!   cargo test --release -p calibra-math-engine --no-default-features --features v1-formula \
//!       v1::formula::tests::oracle::function_tables -- --ignored --nocapture
//!   ```
//!
//! - `derivatives`: generated formulas with the rounded functions, their
//!   values and sensitivities against `oracle/formula.py`'s symbolic rules
//!   (exact fractions compared, which is every digit). Three steps, in a
//!   directory `$D`:
//!
//!   ```text
//!   V1_FORMULA_ORACLE_DIR=$D cargo test … v1::formula::tests::oracle::write_derivative_cases -- --ignored
//!   uv run --with mpmath --with sympy python src/v1/formula/tests/oracle_derivatives.py ../../oracle $D/cases.jsonl $D/expected.jsonl
//!   V1_FORMULA_ORACLE_DIR=$D cargo test … v1::formula::tests::oracle::derivatives -- --ignored --nocapture
//!   ```

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::path::PathBuf;

use crate::v1::formula::{EvalError, Formula, FormulaLimits, NoQuantiles};
use crate::v1::real::{Exact, NumberLimits, Work, parse_decimal, parse_json_number};

use super::properties::{G, Shape, generate, render};
use super::support::Rng;

// --- a small JSON reader, enough for the oracle's lines ------------------------

#[derive(Clone, Debug, PartialEq)]
pub enum Json {
    Null,
    Bool(bool),
    /// A number token, as written.
    Number(String),
    String(String),
    Array(Vec<Json>),
    Object(Vec<(String, Json)>),
}

impl Json {
    pub fn get(&self, key: &str) -> Option<&Json> {
        match self {
            Json::Object(members) => members.iter().find(|(k, _)| k == key).map(|(_, v)| v),
            _ => None,
        }
    }
    pub fn str(&self) -> Option<&str> {
        match self {
            Json::String(s) => Some(s),
            _ => None,
        }
    }
}

pub fn read_json(text: &str) -> Json {
    let mut p = JsonParser {
        b: text.as_bytes(),
        i: 0,
    };
    p.value()
}

struct JsonParser<'a> {
    b: &'a [u8],
    i: usize,
}

impl JsonParser<'_> {
    fn ws(&mut self) {
        while self.i < self.b.len() && self.b[self.i].is_ascii_whitespace() {
            self.i += 1;
        }
    }
    fn value(&mut self) -> Json {
        self.ws();
        match self.b[self.i] {
            b'{' => {
                self.i += 1;
                let mut members = Vec::new();
                loop {
                    self.ws();
                    if self.b[self.i] == b'}' {
                        self.i += 1;
                        return Json::Object(members);
                    }
                    let Json::String(key) = self.value() else {
                        panic!("key")
                    };
                    self.ws();
                    assert_eq!(self.b[self.i], b':');
                    self.i += 1;
                    let v = self.value();
                    members.push((key, v));
                    self.ws();
                    if self.b[self.i] == b',' {
                        self.i += 1;
                    }
                }
            }
            b'[' => {
                self.i += 1;
                let mut items = Vec::new();
                loop {
                    self.ws();
                    if self.b[self.i] == b']' {
                        self.i += 1;
                        return Json::Array(items);
                    }
                    items.push(self.value());
                    self.ws();
                    if self.b[self.i] == b',' {
                        self.i += 1;
                    }
                }
            }
            b'"' => {
                self.i += 1;
                let mut out = String::new();
                loop {
                    let c = self.b[self.i];
                    self.i += 1;
                    match c {
                        b'"' => return Json::String(out),
                        b'\\' => {
                            let e = self.b[self.i];
                            self.i += 1;
                            match e {
                                b'n' => out.push('\n'),
                                b't' => out.push('\t'),
                                b'r' => out.push('\r'),
                                b'u' => {
                                    let hex =
                                        std::str::from_utf8(&self.b[self.i..self.i + 4]).unwrap();
                                    self.i += 4;
                                    out.push(
                                        char::from_u32(u32::from_str_radix(hex, 16).unwrap())
                                            .unwrap_or('?'),
                                    );
                                }
                                other => out.push(char::from(other)),
                            }
                        }
                        _ => {
                            let start = self.i - 1;
                            let mut end = self.i;
                            while end < self.b.len() && self.b[end] & 0xC0 == 0x80 {
                                end += 1;
                            }
                            out.push_str(std::str::from_utf8(&self.b[start..end]).unwrap());
                            self.i = end;
                        }
                    }
                }
            }
            b't' => {
                self.i += 4;
                Json::Bool(true)
            }
            b'f' => {
                self.i += 5;
                Json::Bool(false)
            }
            b'n' => {
                self.i += 4;
                Json::Null
            }
            _ => {
                let s = self.i;
                while self.i < self.b.len() && b"+-.eE0123456789".contains(&self.b[self.i]) {
                    self.i += 1;
                }
                Json::Number(String::from_utf8(self.b[s..self.i].to_vec()).unwrap())
            }
        }
    }
}

/// The statistics layer's quantile, when it is compiled in (`v1-stats`):
/// the `student_t_inverse_2t` rows run only then.
#[cfg(feature = "v1-stats")]
struct StatsQuantiles;

#[cfg(feature = "v1-stats")]
impl crate::v1::formula::Quantiles for StatsQuantiles {
    fn student_t_inverse_2t(
        &self,
        alpha: &Exact,
        nu: &Exact,
        work: &mut Work,
    ) -> Result<Exact, crate::v1::real::RealError> {
        use crate::v1::real::RealError;
        use crate::v1::stats::StatsError;
        match crate::v1::stats::student_t_inverse_2t(alpha, nu, work) {
            Ok(evaluation) => Ok(evaluation.value),
            Err(StatsError::Domain { .. }) => Err(RealError::Domain {
                function: crate::v1::real::Function::Pow,
                arguments: Vec::new(),
            }),
            Err(StatsError::Real(error)) => Err(error),
            Err(other) => Err(RealError::Internal {
                what: if other.code() == "ERR_RESULT_RANGE" {
                    "stats: ERR_RESULT_RANGE"
                } else {
                    "stats: another error"
                },
            }),
        }
    }
}

fn quantiles() -> &'static dyn crate::v1::formula::Quantiles {
    #[cfg(feature = "v1-stats")]
    {
        &StatsQuantiles
    }
    #[cfg(not(feature = "v1-stats"))]
    {
        &NoQuantiles
    }
}

const WIDE: NumberLimits = NumberLimits {
    max_length: 100_000,
    max_digits: 100_000,
    max_exponent: 100_000,
};

fn oracle_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../oracle")
}

/// A value of a request: decimal text or a JSON number token.
fn request_value(v: &Json) -> Exact {
    let mut work = Work::default();
    match v {
        Json::String(s) => parse_decimal(s, &WIDE, &mut work).unwrap(),
        Json::Number(s) => parse_json_number(s, &WIDE, &mut work).unwrap(),
        other => panic!("not a number: {other:?}"),
    }
}

/// The oracle's code for one of ours.
fn same_code(ours: &str, theirs: &str) -> bool {
    ours == theirs || (ours == "ERR_RESULT_RANGE" && theirs == "ERR_LIMIT")
}

#[test]
#[ignore = "27 000 rows of the oracle's function tables; run in release"]
fn function_tables() {
    let dir = oracle_dir();
    let mut files: Vec<PathBuf> = std::fs::read_dir(dir.join("cases/functions"))
        .unwrap()
        .map(|e| e.unwrap().path())
        .collect();
    files.sort();
    let mut report = String::new();
    let mut total = (0, 0, 0);
    let mut mismatches: Vec<String> = Vec::new();
    for case_file in files {
        let name = case_file
            .file_name()
            .unwrap()
            .to_string_lossy()
            .into_owned();
        let cases = std::fs::read_to_string(&case_file).unwrap();
        let expected = std::fs::read_to_string(dir.join("expected/functions").join(&name)).unwrap();
        let (mut matched, mut skipped, mut max_work) = (0, 0, 0_u64);
        let mut file_mismatches = 0;
        for (line, want) in cases.lines().zip(expected.lines()) {
            let request = read_json(line);
            let want = read_json(want);
            let id = want.get("id").and_then(Json::str).unwrap_or("?").to_owned();
            if request.get("op").and_then(Json::str) != Some("formula.evaluate") {
                skipped += 1;
                continue;
            }
            let input = request.get("input").unwrap();
            let source = input.get("formula").and_then(Json::str).unwrap();
            if source.contains("student_t_inverse_2t") && !cfg!(feature = "v1-stats") {
                skipped += 1;
                continue;
            }
            let Json::Object(members) = input.get("values").unwrap() else {
                panic!()
            };
            let values: BTreeMap<String, Exact> = members
                .iter()
                .map(|(k, v)| (k.clone(), request_value(v)))
                .collect();
            let formula = Formula::parse(source, &FormulaLimits::DEFAULT).unwrap();
            let mut work = Work::default();
            let got = formula.evaluate(&values, quantiles(), &mut work);
            max_work = max_work.max(work.spent());
            let ok = want.get("ok") == Some(&Json::Bool(true));
            let agree = match (&got, ok) {
                (Ok(value), true) => {
                    let text = crate::v1::real::to_text(value, &mut Work::default()).unwrap();
                    let expected = want
                        .get("result")
                        .and_then(|r| r.get("value"))
                        .and_then(Json::str)
                        .unwrap();
                    if text == expected {
                        true
                    } else {
                        mismatches.push(format!("{id} {line}: ours {text}, oracle {expected}"));
                        false
                    }
                }
                (Err(error), false) => {
                    let code = want
                        .get("error")
                        .and_then(|e| e.get("code"))
                        .and_then(Json::str)
                        .unwrap();
                    if same_code(error.code(), code) {
                        true
                    } else {
                        mismatches.push(format!("{id} {line}: ours {error}, oracle {code}"));
                        false
                    }
                }
                (got, _) => {
                    mismatches.push(format!("{id} {line}: ours {got:?}, oracle {want:?}"));
                    false
                }
            };
            if agree {
                matched += 1;
            } else {
                file_mismatches += 1;
            }
        }
        writeln!(
            report,
            "{name:28} matched {matched:6}  mismatched {file_mismatches:4}  skipped {skipped:4}  max work {max_work}"
        )
        .unwrap();
        total.0 += matched;
        total.1 += file_mismatches;
        total.2 += skipped;
    }
    println!(
        "{report}total: matched {}, mismatched {}, skipped {}",
        total.0, total.1, total.2
    );
    for m in &mismatches {
        println!("MISMATCH {m}");
    }
}

// --- generated derivatives ------------------------------------------------------

fn scratch() -> Option<PathBuf> {
    std::env::var_os("V1_FORMULA_ORACLE_DIR").map(PathBuf::from)
}

fn names_of(g: &G, out: &mut Vec<String>) {
    match g {
        G::Lit(_) => {}
        G::Var(n) => {
            if !out.contains(n) {
                out.push(n.clone());
            }
        }
        G::Neg(a) => names_of(a, out),
        G::Bin(_, a, b) => {
            names_of(a, out);
            names_of(b, out);
        }
        G::Call(_, args) => args.iter().for_each(|a| names_of(a, out)),
    }
}

fn json_string(s: &str) -> String {
    let mut out = String::from("\"");
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn value_text(rng: &mut Rng) -> String {
    let choices = [
        "0.5", "2", "3", "1", "0", "-1", "0.25", "1.5", "-0.75", "7", "0.1", "10", "2.5", "-3",
        "0.9", "1.25", "4", "0.3", "-0.2", "1e-3",
    ];
    if rng.chance(1, 3) {
        let n = rng.below(20000);
        let scale = rng.below(5);
        let sign = if rng.chance(1, 5) { "-" } else { "" };
        return format!("{sign}{n}e-{scale}");
    }
    (*rng.pick(&choices)).to_owned()
}

#[test]
#[ignore = "writes the generated derivative cases for the oracle"]
fn write_derivative_cases() {
    let dir = scratch().expect("V1_FORMULA_ORACLE_DIR");
    std::fs::create_dir_all(&dir).unwrap();
    let count: u64 = std::env::var("V1_FORMULA_ORACLE_CASES")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(3000);
    let mut rng = Rng(0x0DAC_1E00);
    let shape = Shape {
        irrational: true,
        smooth_in_names: true,
    };
    let mut out = String::new();
    for id in 0..count {
        let g = generate(&mut rng, 2 + u32::try_from(id % 5).unwrap(), shape, false);
        let text = render(&g, &mut rng);
        let mut names = Vec::new();
        names_of(&g, &mut names);
        names.sort();
        let wanted: Vec<String> = names
            .iter()
            .filter(|n| !["c", "k"].contains(&n.as_str()) && rng.chance(9, 10))
            .cloned()
            .collect();
        let values: Vec<String> = names
            .iter()
            .map(|n| format!("{}:{}", json_string(n), json_string(&value_text(&mut rng))))
            .collect();
        let wanted: Vec<String> = wanted.iter().map(|n| json_string(n)).collect();
        writeln!(
            out,
            "{{\"id\":{id},\"formula\":{},\"values\":{{{}}},\"wanted\":[{}]}}",
            json_string(&text),
            values.join(","),
            wanted.join(",")
        )
        .unwrap();
    }
    std::fs::write(dir.join("cases.jsonl"), out).unwrap();
}

fn fraction(x: &Exact) -> String {
    format!(
        "{}/{}",
        x.numerator().to_decimal_string(),
        x.denominator().to_decimal_string()
    )
}

#[test]
#[ignore = "compares with the oracle's answers to write_derivative_cases"]
fn derivatives() {
    let dir = scratch().expect("V1_FORMULA_ORACLE_DIR");
    let cases = std::fs::read_to_string(dir.join("cases.jsonl")).unwrap();
    let expected = std::fs::read_to_string(dir.join("expected.jsonl")).unwrap();
    let mut tally: BTreeMap<String, u32> = BTreeMap::new();
    let mut findings: Vec<String> = Vec::new();
    let mut derivatives = 0;
    let mut max_work = 0;
    for (line, want) in cases.lines().zip(expected.lines()) {
        let case = read_json(line);
        let want = read_json(want);
        let source = case.get("formula").and_then(Json::str).unwrap();
        let Json::Object(members) = case.get("values").unwrap() else {
            panic!()
        };
        let values: BTreeMap<String, Exact> = members
            .iter()
            .map(|(k, v)| (k.clone(), request_value(v)))
            .collect();
        let Json::Array(wanted) = case.get("wanted").unwrap() else {
            panic!()
        };
        let wanted: Vec<&str> = wanted.iter().map(|w| w.str().unwrap()).collect();
        let formula = Formula::parse(source, &FormulaLimits::DEFAULT).unwrap();
        let mut work = Work::default();
        let got = formula.differentiate(&values, &wanted, &NoQuantiles, &mut work);
        max_work = max_work.max(work.spent());
        let ok = want.get("ok") == Some(&Json::Bool(true));
        let verdict = match (&got, ok) {
            (Ok(result), true) => {
                let value = want.get("value").and_then(Json::str).unwrap();
                let mut agree = fraction(&result.value) == value;
                if !agree {
                    findings.push(format!(
                        "value {line}: ours {}, oracle {value}",
                        fraction(&result.value)
                    ));
                }
                let Some(Json::Object(theirs)) = want.get("derivatives") else {
                    panic!()
                };
                for (name, d) in &result.sensitivities {
                    derivatives += 1;
                    let theirs = theirs
                        .iter()
                        .find(|(k, _)| k == name)
                        .and_then(|(_, v)| v.str())
                        .unwrap();
                    if fraction(d) != theirs {
                        agree = false;
                        findings.push(format!(
                            "d/d{name} {line}: ours {}, oracle {theirs}",
                            fraction(d)
                        ));
                    }
                }
                if agree {
                    "both values"
                } else {
                    "MISMATCH value"
                }
            }
            (Err(error), false) => {
                let code = want.get("code").and_then(Json::str).unwrap();
                let params = want.get("params");
                if !same_code(error.code(), code) {
                    findings.push(format!(
                        "code {line}: ours {error}, oracle {code} {params:?}"
                    ));
                    "MISMATCH code"
                } else if let (EvalError::Domain { function, argument }, Some(params)) =
                    (error, params)
                {
                    let theirs_f = params.get("function").and_then(Json::str).unwrap_or("");
                    let theirs_a = params.get("argument").and_then(Json::str).unwrap_or("");
                    if *function == theirs_f && argument == theirs_a {
                        "both domain errors"
                    } else {
                        findings.push(format!(
                            "domain params {line}: ours {function}({argument}), oracle {theirs_f}({theirs_a})"
                        ));
                        "domain errors, other params"
                    }
                } else if let (
                    EvalError::DerivativeUndefined { function, quantity },
                    Some(params),
                ) = (error, params)
                {
                    let theirs_f = params.get("function").and_then(Json::str).unwrap_or("");
                    let theirs_q = params.get("quantity").and_then(Json::str).unwrap_or("");
                    if *function == theirs_f && quantity == theirs_q {
                        "both undefined derivatives"
                    } else {
                        findings.push(format!(
                            "undefined params {line}: ours {function}/{quantity}, oracle {theirs_f}/{theirs_q}"
                        ));
                        "undefined derivatives, other params"
                    }
                } else {
                    "both errors"
                }
            }
            (got, _) => {
                findings.push(format!("outcome {line}: ours {got:?}, oracle {want:?}"));
                "MISMATCH outcome"
            }
        };
        *tally.entry(verdict.to_owned()).or_default() += 1;
    }
    println!("{tally:#?}\nderivatives compared: {derivatives}\nmax work: {max_work}");
    for f in &findings {
        println!("FINDING {f}");
    }
}
