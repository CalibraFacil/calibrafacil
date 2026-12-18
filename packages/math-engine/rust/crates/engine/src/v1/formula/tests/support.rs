//! Helpers shared by the tests.

use std::collections::BTreeMap;

use crate::v1::formula::{
    Differentiated, EvalError, Formula, FormulaError, FormulaLimits, Quantiles,
};
use crate::v1::real::{Exact, NumberLimits, RealError, Work, parse_decimal};

/// SplitMix64.
#[derive(Clone, Debug)]
pub struct Rng(pub u64);

impl Rng {
    pub fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// Uniform in `0..n` (n > 0).
    pub fn below(&mut self, n: u64) -> u64 {
        self.next() % n
    }

    pub fn index(&mut self, n: usize) -> usize {
        usize::try_from(self.below(u64::try_from(n).unwrap())).unwrap()
    }

    pub fn chance(&mut self, numerator: u64, denominator: u64) -> bool {
        self.below(denominator) < numerator
    }

    pub fn pick<'a, T>(&mut self, items: &'a [T]) -> &'a T {
        &items[self.index(items.len())]
    }
}

const WIDE: NumberLimits = NumberLimits {
    max_length: 100_000,
    max_digits: 100_000,
    max_exponent: 100_000,
};

/// An exact value from decimal text or `a/b`.
pub fn exact(text: &str) -> Exact {
    let mut work = Work::default();
    if let Some((n, d)) = text.split_once('/') {
        let n = parse_decimal(n, &WIDE, &mut work).unwrap();
        let d = parse_decimal(d, &WIDE, &mut work).unwrap();
        return n.div(&d, &mut work).unwrap();
    }
    parse_decimal(text, &WIDE, &mut work).unwrap()
}

/// The text of SPEC 2.3 (RN34).
pub fn text(x: &Exact) -> String {
    crate::v1::real::to_text(x, &mut Work::default()).unwrap()
}

pub fn parse(source: &str) -> Formula {
    Formula::parse(source, &FormulaLimits::DEFAULT)
        .unwrap_or_else(|e| panic!("{source:?} does not parse: {e}"))
}

pub fn parse_err(source: &str) -> FormulaError {
    match Formula::parse(source, &FormulaLimits::DEFAULT) {
        Ok(f) => panic!("{source:?} parses as {}", f.normal_form()),
        Err(e) => e,
    }
}

pub fn values(pairs: &[(&str, &str)]) -> BTreeMap<String, Exact> {
    pairs
        .iter()
        .map(|(name, value)| ((*name).to_owned(), exact(value)))
        .collect()
}

/// A quantile function backed by a table: `(alpha text, nu) → value`.
#[derive(Debug, Default)]
pub struct TableQuantiles {
    pub table: BTreeMap<(String, u64), Exact>,
    pub calls: std::cell::RefCell<Vec<(String, String)>>,
}

impl TableQuantiles {
    /// Two-sided Student's t quantiles, RN34 (mpmath, 60 digits, rounded).
    pub fn standard() -> TableQuantiles {
        let mut table = BTreeMap::new();
        for (alpha, nu, value) in [
            ("0.05", 1, "12.70620473617470464602167997884209"),
            ("0.05", 2, "4.302652729749463852320943892621175"),
            ("0.05", 10, "2.228138851986274748395490663201807"),
            ("0.0455", 3, "3.306829920720111645537690226089903"),
            ("0.5", 1, "1"),
        ] {
            table.insert((alpha.to_owned(), nu), exact(value));
        }
        TableQuantiles {
            table,
            calls: std::cell::RefCell::default(),
        }
    }
}

impl Quantiles for TableQuantiles {
    fn student_t_inverse_2t(
        &self,
        alpha: &Exact,
        nu: &Exact,
        _work: &mut Work,
    ) -> Result<Exact, RealError> {
        let key = (text(alpha), text(nu).parse::<u64>().unwrap());
        self.calls.borrow_mut().push((key.0.clone(), text(nu)));
        self.table.get(&key).cloned().ok_or(RealError::Internal {
            what: "no such quantile in the table",
        })
    }
}

/// Evaluates and writes the value as SPEC 2.3 text, or the error's code.
pub fn eval_text(source: &str, pairs: &[(&str, &str)]) -> Result<String, EvalError> {
    let formula = parse(source);
    let mut work = Work::default();
    let value = formula.evaluate(&values(pairs), &TableQuantiles::standard(), &mut work)?;
    Ok(text(&value))
}

pub fn eval_ok(source: &str, pairs: &[(&str, &str)]) -> String {
    eval_text(source, pairs).unwrap_or_else(|e| panic!("{source:?}: {e}"))
}

/// Differentiates with respect to `wanted`.
pub fn diff(
    source: &str,
    pairs: &[(&str, &str)],
    wanted: &[&str],
) -> Result<Differentiated, EvalError> {
    let formula = parse(source);
    let mut work = Work::default();
    formula.differentiate(
        &values(pairs),
        wanted,
        &TableQuantiles::standard(),
        &mut work,
    )
}

/// The sensitivities as `name=text` strings, and the value's text.
pub fn diff_text(source: &str, pairs: &[(&str, &str)], wanted: &[&str]) -> (String, Vec<String>) {
    let result = diff(source, pairs, wanted).unwrap_or_else(|e| panic!("{source:?}: {e}"));
    (
        text(&result.value),
        result
            .sensitivities
            .iter()
            .map(|(name, value)| format!("{name}={}", text(value)))
            .collect(),
    )
}
