//! Comparison with the independent Python implementation (`oracle/`).
//!
//! `oracle/gum_cases.py` turns the oracle's cases and expected results into
//! blocks of lines (its documentation has the format); the model cases carry
//! the oracle's own exact sensitivities, since this layer takes them as
//! given. The committed tables (`tables/`) run in every `cargo test`: the
//! 54 published examples, the 105 edge cases with every 20th generated
//! model, and the 900 statistics rows. All 3 054 generated models are behind
//! `--ignored`:
//!
//! ```text
//! uv run --with mpmath --with sympy python oracle/gum_cases.py $DIR
//! GUM_ORACLE_DIR=$DIR cargo test --release -p calibra-math-engine \
//!     gum::tests::oracle::all_generated -- --ignored --nocapture
//! ```
//!
//! Every number is compared as RN34 text, all 34 digits. The coverage factor
//! comes from a table holding the oracle's own (p, ν_eff text, k): the
//! lookup succeeds only when this layer rounded ν_eff to the oracle's text.

use std::collections::BTreeMap;

use super::support::{TableQuantiles, dof_of, dof_text, exact, text};
use crate::gum::{
    self, Bound, Coverage, DofRule, GumError, Quantity, Relationship, RelationshipKind, Source,
    Term, TermCorrelation, TypeBSource,
};
use crate::real::{Exact, Work};

/// One block of lines.
pub struct Block<'a> {
    pub tag: &'a str,
    pub lines: Vec<Vec<&'a str>>,
}

impl<'a> Block<'a> {
    fn first(&self, key: &str) -> Option<&Vec<&'a str>> {
        self.lines.iter().find(|l| l.first() == Some(&key))
    }

    fn all(&self, key: &str) -> impl Iterator<Item = &Vec<&'a str>> {
        let key = key.to_owned();
        self.lines
            .iter()
            .filter(move |l| l.first().is_some_and(|k| *k == key))
    }

    fn expected(&self) -> BTreeMap<&'a str, &'a str> {
        self.all("x").map(|l| (l[1], l[2])).collect()
    }

    /// `None` for `expect ok`, else the code and the parameters.
    fn expected_error(&self) -> Option<(String, String)> {
        let line = self.first("expect").unwrap();
        if line[1] == "ok" {
            return None;
        }
        Some((line[2].to_owned(), line[3..].join(" ")))
    }

    fn names(&self) -> Vec<&'a str> {
        self.first("names")
            .map(|l| l[1..].to_vec())
            .unwrap_or_default()
    }
}

pub fn blocks(text: &str) -> Vec<Block<'_>> {
    let mut out = Vec::new();
    let mut current: Option<Block<'_>> = None;
    for line in text.lines() {
        let fields: Vec<&str> = line.split(' ').collect();
        match fields[0] {
            "case" => {
                current = Some(Block {
                    tag: line.strip_prefix("case ").unwrap(),
                    lines: Vec::new(),
                });
            }
            "end" => out.push(current.take().unwrap()),
            "" => {}
            _ => current.as_mut().unwrap().lines.push(fields),
        }
    }
    out
}

/// What a file gave.
#[derive(Debug, Default)]
pub struct Tally {
    pub cases: usize,
    pub values: usize,
    pub refusals: usize,
    pub mismatches: Vec<String>,
    /// Refusals with the same code whose parameters name a different
    /// quantity than the oracle's (the oracle names the first symbol).
    pub parameter_differences: Vec<String>,
    pub max_work: u64,
    pub total_work: u64,
}

impl Tally {
    fn compare(&mut self, tag: &str, field: &str, got: &str, expected: &str) {
        self.values = self.values.checked_add(1).unwrap();
        if got != expected {
            self.mismatches
                .push(format!("{tag} {field}: got {got}, expected {expected}"));
        }
    }

    fn work(&mut self, work: &Work) {
        self.max_work = self.max_work.max(work.spent());
        self.total_work = self.total_work.checked_add(work.spent()).unwrap();
    }

    fn refused(
        &mut self,
        tag: &str,
        error: &GumError,
        expected: Option<(String, String)>,
        describe: String,
    ) {
        match expected {
            Some((code, params)) if code == error.code() => {
                self.refusals = self.refusals.checked_add(1).unwrap();
                if params != describe {
                    self.parameter_differences
                        .push(format!("{tag} {code}: ours {describe}, oracle {params}"));
                }
            }
            Some((code, params)) => self.mismatches.push(format!(
                "{tag}: refused {error:?}, expected {code} {params}"
            )),
            None => self
                .mismatches
                .push(format!("{tag}: refused {error:?}, expected a result")),
        }
    }
}

fn bound(fields: &[&str]) -> (Bound, usize) {
    match fields[0] {
        "h" => (Bound::HalfWidth(exact(fields[1])), 2),
        // Limits, as the request layer turns them into a half-width.
        "l" => {
            let mut work = Work::default();
            let width = exact(fields[2]).sub(&exact(fields[1]), &mut work).unwrap();
            let half = width.div(&Exact::from_i64(2), &mut work).unwrap();
            (Bound::HalfWidth(half), 3)
        }
        other => panic!("bound {other}"),
    }
}

/// A source from `kind params…`.
fn source(kind: &str, params: &[&str]) -> Source {
    let b = |s: TypeBSource| Source::TypeB(Box::new(s));
    match kind {
        "standard" => b(TypeBSource::Standard {
            standard_uncertainty: exact(params[0]),
        }),
        "typeA" => {
            let n: usize = params[0].parse().unwrap();
            Source::TypeA {
                observations: params[1..=n].iter().map(|x| exact(x)).collect(),
            }
        }
        "normal" => b(TypeBSource::Normal {
            expanded_uncertainty: exact(params[0]),
            coverage_factor: exact(params[1]),
        }),
        "rectangular" => b(TypeBSource::Rectangular {
            bound: bound(params).0,
        }),
        "triangular" => b(TypeBSource::Triangular {
            bound: bound(params).0,
        }),
        "uShaped" => b(TypeBSource::UShaped {
            bound: bound(params).0,
        }),
        "custom" => {
            let (bd, used) = bound(params);
            b(TypeBSource::Custom {
                bound: bd,
                divisor: exact(params[used]),
            })
        }
        other => panic!("source {other}"),
    }
}

/// The parameters of a refusal, written as the oracle writes them.
fn describe(error: &GumError, names: &[&str]) -> String {
    match error {
        GumError::InvalidCovariance { first, second, .. } => {
            format!("first={} second={}", names[*first], names[*second])
        }
        GumError::CovarianceNotPsd { quantity }
        | GumError::NegativeCombinedVariance { quantity } => {
            format!("symbol={}", names[*quantity])
        }
        other => format!("{other:?}"),
    }
}

pub fn run_model(block: &Block<'_>, tally: &mut Tally) {
    tally.cases = tally.cases.checked_add(1).unwrap();
    let names = block.names();
    let mut quantities = Vec::new();
    let mut sensitivities = Vec::new();
    for q in block.all("q") {
        quantities.push(Quantity {
            estimate: (q[3] != "-").then(|| exact(q[3])),
            source: source(q[1], &q[5..]),
            degrees_of_freedom: dof_of(q[2]),
        });
        sensitivities.push(exact(q[4]));
    }
    let relationships: Vec<Relationship> = block
        .all("rel")
        .map(|r| Relationship {
            kind: if r[1] == "corr" {
                RelationshipKind::Correlation
            } else {
                RelationshipKind::Covariance
            },
            first: r[2].parse().unwrap(),
            second: r[3].parse().unwrap(),
            value: exact(r[4]),
        })
        .collect();
    let cover = block.first("cover").unwrap();
    let coverage = if cover[1] == "p" {
        Coverage::Probability(exact(cover[2]), DofRule::Fractional)
    } else {
        Coverage::Factor(exact(cover[2]))
    };
    let expected = block.expected();
    let mut quantiles = TableQuantiles::default();
    if let (Coverage::Probability(p, _), Some(nu), Some(k)) = (
        &coverage,
        expected.get("effectiveDegreesOfFreedom"),
        expected.get("coverageFactor"),
    ) {
        quantiles.rows.push((p.clone(), (*nu).to_owned(), exact(k)));
    }
    let mut work = Work::default();
    let result = gum::evaluate(
        &quantities,
        &relationships,
        &sensitivities,
        &coverage,
        &quantiles,
        &mut work,
    );
    tally.work(&work);
    let tag = block.tag;
    let result = match result {
        Ok(r) => r,
        Err(e) => {
            let d = describe(&e, &names);
            tally.refused(tag, &e, block.expected_error(), d);
            return;
        }
    };
    if let Some((code, params)) = block.expected_error() {
        tally
            .mismatches
            .push(format!("{tag}: a result, expected {code} {params}"));
        return;
    }
    let c = &result.combined;
    tally.compare(
        tag,
        "combinedVariance",
        &text(&c.combined_variance),
        expected["combinedVariance"],
    );
    tally.compare(
        tag,
        "combinedStandardUncertainty",
        &text(&c.combined_standard_uncertainty),
        expected["combinedStandardUncertainty"],
    );
    tally.compare(
        tag,
        "effectiveDegreesOfFreedom",
        &dof_text(&c.effective_degrees_of_freedom),
        expected["effectiveDegreesOfFreedom"],
    );
    tally.compare(
        tag,
        "coverageFactor",
        &text(&result.expanded.coverage_factor),
        expected["coverageFactor"],
    );
    tally.compare(
        tag,
        "expandedUncertainty",
        &text(&result.expanded.expanded_uncertainty),
        expected["expandedUncertainty"],
    );
    let rows: Vec<&Vec<&str>> = block.all("row").collect();
    assert_eq!(rows.len(), result.budget.len(), "{tag}: budget length");
    for (row, entry) in rows.iter().zip(&result.budget) {
        let f = |name: &str| format!("{}.{name}", row[1]);
        tally.compare(tag, &f("variance"), &text(&entry.variance), row[2]);
        tally.compare(
            tag,
            &f("standardUncertainty"),
            &text(&entry.standard_uncertainty),
            row[3],
        );
        tally.compare(
            tag,
            &f("degreesOfFreedom"),
            &dof_text(&entry.degrees_of_freedom),
            row[4],
        );
        tally.compare(tag, &f("sensitivity"), &text(&entry.sensitivity), row[5]);
        tally.compare(tag, &f("contribution"), &text(&entry.contribution), row[6]);
        let share = entry.share.as_ref().map_or("null".to_owned(), text);
        tally.compare(tag, &f("share"), &share, row[7]);
    }
}

pub fn run_type_a(block: &Block<'_>, tally: &mut Tally) {
    tally.cases = tally.cases.checked_add(1).unwrap();
    let obs: Vec<Exact> = block.first("obs").unwrap()[1..]
        .iter()
        .map(|x| exact(x))
        .collect();
    let mut work = Work::default();
    let result = gum::type_a(&obs, &mut work);
    tally.work(&work);
    let tag = block.tag;
    let s = match result {
        Ok(s) => s,
        Err(e) => {
            let d = format!("{e:?}");
            tally.refused(tag, &e, block.expected_error(), d);
            return;
        }
    };
    let x = block.expected();
    tally.compare(tag, "count", &s.count.to_string(), x["count"]);
    tally.compare(tag, "mean", &text(&s.mean), x["mean"]);
    tally.compare(
        tag,
        "sampleVariance",
        &text(&s.sample_variance),
        x["sampleVariance"],
    );
    tally.compare(
        tag,
        "sampleStandardDeviation",
        &text(&s.sample_standard_deviation),
        x["sampleStandardDeviation"],
    );
    tally.compare(
        tag,
        "varianceOfMean",
        &text(&s.variance_of_mean),
        x["varianceOfMean"],
    );
    tally.compare(
        tag,
        "standardUncertainty",
        &text(&s.standard_uncertainty),
        x["standardUncertainty"],
    );
    tally.compare(
        tag,
        "degreesOfFreedom",
        &text(&s.degrees_of_freedom),
        x["degreesOfFreedom"],
    );
}

pub fn run_type_b(block: &Block<'_>, tally: &mut Tally) {
    tally.cases = tally.cases.checked_add(1).unwrap();
    let src = block.first("src").unwrap();
    let Source::TypeB(b) = source(src[1], &src[2..]) else {
        panic!("a Type A source in typeB");
    };
    let mut work = Work::default();
    let result = gum::type_b(&b, &mut work);
    tally.work(&work);
    let tag = block.tag;
    let s = match result {
        Ok(s) => s,
        Err(e) => {
            let d = format!("{e:?}");
            tally.refused(tag, &e, block.expected_error(), d);
            return;
        }
    };
    let x = block.expected();
    let half = s.half_width.as_ref().map_or("absent".to_owned(), text);
    tally.compare(
        tag,
        "halfWidth",
        &half,
        x.get("halfWidth").copied().unwrap_or("absent"),
    );
    tally.compare(tag, "variance", &text(&s.variance), x["variance"]);
    tally.compare(
        tag,
        "standardUncertainty",
        &text(&s.standard_uncertainty),
        x["standardUncertainty"],
    );
}

pub fn run_ws(block: &Block<'_>, tally: &mut Tally) {
    tally.cases = tally.cases.checked_add(1).unwrap();
    let names = block.names();
    let terms: Vec<Term> = block
        .all("t")
        .map(|t| Term {
            scaled_uncertainty: exact(t[1]),
            degrees_of_freedom: dof_of(t[2]).unwrap_or(gum::Dof::Infinite),
        })
        .collect();
    let correlations: Vec<TermCorrelation> = block
        .all("r")
        .map(|r| TermCorrelation {
            first: r[1].parse().unwrap(),
            second: r[2].parse().unwrap(),
            value: exact(r[3]),
        })
        .collect();
    let mut work = Work::default();
    let result = gum::welch_satterthwaite(&terms, &correlations, &mut work);
    tally.work(&work);
    let tag = block.tag;
    let s = match result {
        Ok(s) => s,
        Err(e) => {
            let d = describe(&e, &names);
            tally.refused(tag, &e, block.expected_error(), d);
            return;
        }
    };
    if let Some((code, params)) = block.expected_error() {
        tally
            .mismatches
            .push(format!("{tag}: a result, expected {code} {params}"));
        return;
    }
    let x = block.expected();
    tally.compare(
        tag,
        "combinedVariance",
        &text(&s.combined.combined_variance),
        x["combinedVariance"],
    );
    tally.compare(
        tag,
        "effectiveDegreesOfFreedom",
        &dof_text(&s.combined.effective_degrees_of_freedom),
        x["effectiveDegreesOfFreedom"],
    );
}

pub fn run_text(text: &str) -> Tally {
    let mut tally = Tally::default();
    for block in blocks(text) {
        let op = block.first("op").unwrap()[1];
        match op {
            "model" => run_model(&block, &mut tally),
            "typeA" => run_type_a(&block, &mut tally),
            "typeB" => run_type_b(&block, &mut tally),
            "ws" => run_ws(&block, &mut tally),
            other => panic!("op {other}"),
        }
    }
    tally
}

fn report(name: &str, tally: &Tally) {
    println!(
        "{name}: {} cases, {} values compared, {} refusals matched, {} mismatches, {} parameter differences, work max {} total {}",
        tally.cases,
        tally.values,
        tally.refusals,
        tally.mismatches.len(),
        tally.parameter_differences.len(),
        tally.max_work,
        tally.total_work
    );
    for m in tally.mismatches.iter().take(40) {
        println!("  MISMATCH {m}");
    }
    for m in tally.parameter_differences.iter().take(40) {
        println!("  PARAMS {m}");
    }
}

macro_rules! table_test {
    ($name:ident, $file:literal) => {
        #[test]
        fn $name() {
            let tally = run_text(include_str!(concat!("../tables/", $file)));
            report($file, &tally);
            assert!(tally.cases > 0);
            assert!(tally.mismatches.is_empty(), "{:#?}", tally.mismatches);
        }
    };
}

table_test!(published, "published.txt");
table_test!(generated_sample, "generated-sample.txt");
table_test!(type_a, "typeA.txt");
table_test!(type_b, "typeB.txt");
table_test!(welch_satterthwaite, "welchSatterthwaite.txt");

#[test]
#[ignore = "reads the converted oracle cases named by GUM_ORACLE_DIR; see the module documentation"]
fn all_generated() {
    let dir = std::env::var("GUM_ORACLE_DIR").expect("GUM_ORACLE_DIR");
    for file in [
        "published.txt",
        "generated.txt",
        "typeA.txt",
        "typeB.txt",
        "welchSatterthwaite.txt",
    ] {
        let text = std::fs::read_to_string(format!("{dir}/{file}")).unwrap();
        let tally = run_text(&text);
        report(file, &tally);
        assert!(tally.mismatches.is_empty());
    }
}
