//! Tests of the second-order assessment.
//!
//! * the Taylor coefficients of every function against sympy (`tables/coefficients.tsv`);
//! * whole models against sympy: every derivative and the results (`tables/models.tsv`);
//! * the text rule against Python's `decimal` (`tables/text.tsv`);
//! * the published examples: GUM H.1.7, JCGM 101 Table 8 and Annex F.1;
//! * agreement with Monte Carlo;
//! * the behaviours: left out, unavailable, near the domain edge, refusals, work;
//! * a fuzzer (`--ignored`, release, 10^6 cases).

#![allow(
    clippy::arithmetic_side_effects,
    clippy::as_conversions,
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    clippy::cast_precision_loss,
    clippy::cast_sign_loss,
    clippy::approx_constant,
    reason = "test code: the fuzzer's indices come from a 64-bit generator, the reference values are written digit for digit"
)]

use std::collections::BTreeMap;

use super::passes::Coefficients;
use super::program::Program;
use super::*;
use crate::formula::{Formula, FormulaLimits};
use crate::mc::{Distribution, InputSpec, McModel, McOptions, Probability};
use crate::tree::{BinaryOp, FormulaTree, Function, NodeView, Number, OwnedNode};

/// The assessment with every elementary call certified by the exact layer,
/// as the calculation layer makes it.
fn assess<T: FormulaTree + ?Sized>(
    tree: &T,
    inputs: &[Input],
    options: &Options,
) -> Result<Assessment, SecondOrderError> {
    let mut work = crate::real::Work::new(crate::real::DEFAULT_WORK_LIMIT);
    super::assess(
        tree,
        inputs,
        options,
        &mut ExactCertificates::new(&mut work),
    )
}

/// [`super::run`] with the certificates of [`assess`].
fn run<T: FormulaTree + ?Sized>(
    tree: &T,
    inputs: &[Input],
    options: &Options,
) -> Result<(Assessment, Option<Coefficients>), SecondOrderError> {
    let mut work = crate::real::Work::new(crate::real::DEFAULT_WORK_LIMIT);
    super::run(
        tree,
        inputs,
        options,
        &mut ExactCertificates::new(&mut work),
    )
}

/// A computation given exact certificates.
fn certified<R>(compute: impl FnOnce(&mut dyn Certify) -> R) -> R {
    let mut work = crate::real::Work::new(crate::real::DEFAULT_WORK_LIMIT);
    compute(&mut ExactCertificates::new(&mut work))
}

fn tree(formula: &str) -> Formula {
    Formula::parse(formula, &FormulaLimits::DEFAULT).unwrap_or_else(|_| panic!("parse {formula}"))
}

fn normal(symbol: &str, estimate: f64, standard_uncertainty: f64) -> Input {
    Input::normal(symbol, estimate, standard_uncertainty)
}

fn assess_of(formula: &str, inputs: &[Input]) -> Assessment {
    assess(&tree(formula), inputs, &Options::default()).unwrap()
}

fn numbers_of(formula: &str, inputs: &[Input]) -> SecondOrder {
    *assess_of(formula, inputs).second_order().unwrap()
}

fn relative(mine: f64, reference: f64) -> f64 {
    if reference == 0.0 {
        mine.abs()
    } else {
        ((mine - reference) / reference).abs()
    }
}

fn close(mine: f64, reference: f64, tolerance: f64) -> bool {
    relative(mine, reference) <= tolerance
}

fn field<'a>(fields: &[&'a str], at: usize) -> &'a str {
    fields[at]
}

fn larger(a: f64, b: f64) -> f64 {
    binary64::max(a, b)
}

fn fourth(x: f64) -> f64 {
    let square = x * x;
    square * square
}

fn float(text: &str) -> f64 {
    text.parse::<f64>()
        .unwrap_or_else(|_| panic!("number {text}"))
}

mod coefficient_tables {
    use super::*;

    fn table(name: &str, parameter: &str, a: Bounded) -> [Bounded; 4] {
        certified(|certify| match name {
            "exp" => coefficients::exp(a, certify),
            "log" => coefficients::log(a, certify),
            "log10" => coefficients::log10(a, certify),
            "sqrt" => coefficients::sqrt(a),
            "sin" => coefficients::sin(a, certify),
            "cos" => coefficients::cos(a, certify),
            "tan" => coefficients::tan(a, certify),
            "asin" => coefficients::asin(a, certify),
            "acos" => coefficients::acos(a, certify),
            "atan" => coefficients::atan(a, certify),
            "pow" => coefficients::power(a, Bounded::rounded(float(parameter)), certify),
            other => panic!("function {other}"),
        })
        .unwrap_or_else(|reason| panic!("{name} {parameter} at {a:?}: {reason:?}"))
    }

    /// Half a unit in the last place of a reference read as a double: the
    /// slack its reading adds to a comparison with a bound.
    fn half_ulp(reference: f64) -> f64 {
        bounded::rounding(reference)
    }

    #[test]
    fn every_function_at_every_point_against_sympy() {
        let mut worst = 0.0_f64;
        let mut worst_row = String::new();
        let mut rows = 0;
        let mut widest = 0.0_f64;
        for line in include_str!("tables/coefficients.tsv").lines() {
            let fields: Vec<&str> = line.split('\t').collect();
            let (name, parameter, a) = (
                field(&fields, 0),
                field(&fields, 1),
                float(field(&fields, 2)),
            );
            let reference: Vec<f64> = fields[3..7].iter().map(|text| float(text)).collect();
            let bounded_mine = table(name, parameter, Bounded::rounded(a));
            for (order, coefficient) in bounded_mine.iter().enumerate() {
                let distance = (coefficient.value - reference[order]).abs();
                assert!(
                    distance <= coefficient.bound * bounded::SAFETY + half_ulp(reference[order]),
                    "{line}: order {order}: {:e} is {distance:e} from the reference, bound {:e}",
                    coefficient.value,
                    coefficient.bound
                );
                if distance > 0.0 {
                    widest = larger(widest, coefficient.bound / distance);
                }
            }
            let mine: Vec<f64> = bounded_mine.iter().map(|c| c.value).collect();
            for order in 0..4 {
                let scale = reference.iter().fold(0.0_f64, |m, v| larger(m, v.abs()));
                let error = if reference[order] == 0.0 {
                    assert!(mine[order] == 0.0, "{line}: {} is not zero", mine[order]);
                    0.0
                } else {
                    relative(mine[order], reference[order])
                };
                assert!(scale >= 0.0);
                if error > worst {
                    worst = error;
                    worst_row = format!("{line} (order {order}: {})", mine[order]);
                }
            }
            rows += 1;
        }
        eprintln!(
            "coefficients: {rows} rows, worst relative error {worst:e} at {worst_row}; every value within its bound, the bound at most {widest:e} times the distance"
        );
        assert!(worst < 4.0e-15, "{worst:e} at {worst_row}");
    }
}

mod models {
    use super::*;

    struct Row {
        id: String,
        formula: String,
        inputs: Vec<Input>,
        derivatives: BTreeMap<(String, String, String), f64>,
        results: Vec<Option<f64>>,
    }

    fn rows() -> Vec<Row> {
        let mut rows: Vec<Row> = Vec::new();
        for line in include_str!("tables/models.tsv").lines() {
            let fields: Vec<&str> = line.split('\t').collect();
            match field(&fields, 0) {
                "M" => {
                    let inputs = field(&fields, 3)
                        .split(';')
                        .map(|entry| {
                            let parts: Vec<&str> = entry.split(',').collect();
                            Input {
                                symbol: parts[0].to_owned(),
                                estimate: float(parts[1]),
                                standard_uncertainty: float(parts[2]),
                                kurtosis: float(parts[3]),
                                included: parts[4] == "1",
                                estimate_bound: None,
                                uncertainty_bound: None,
                            }
                        })
                        .collect();
                    rows.push(Row {
                        id: field(&fields, 1).to_owned(),
                        formula: field(&fields, 2).to_owned(),
                        inputs,
                        derivatives: BTreeMap::new(),
                        results: Vec::new(),
                    });
                }
                "D" => {
                    let row = rows.last_mut().unwrap();
                    assert_eq!(row.id, field(&fields, 1));
                    row.derivatives.insert(
                        (
                            field(&fields, 2).to_owned(),
                            field(&fields, 3).to_owned(),
                            field(&fields, 4).to_owned(),
                        ),
                        float(field(&fields, 5)),
                    );
                }
                "R" => {
                    let row = rows.last_mut().unwrap();
                    row.results = fields[2..8]
                        .iter()
                        .map(|text| {
                            if *text == "-" {
                                None
                            } else {
                                Some(float(text))
                            }
                        })
                        .collect();
                }
                other => panic!("row {other}"),
            }
        }
        rows
    }

    fn raw(
        coefficients: &Coefficients,
        inputs: &[Input],
    ) -> BTreeMap<(String, String, String), f64> {
        let mut out = BTreeMap::new();
        let u = |position: usize| inputs[coefficients.active[position]].standard_uncertainty;
        let name = |position: usize| inputs[coefficients.active[position]].symbol.clone();
        for position in 0..coefficients.active.len() {
            let scale = u(position);
            let key = |kind: &str| (kind.to_owned(), name(position), "-".to_owned());
            out.insert(key("fi"), coefficients.c10[position].value / scale);
            out.insert(
                key("fii"),
                2.0 * coefficients.c20[position].value / (scale * scale),
            );
            out.insert(
                key("fiii"),
                6.0 * coefficients.c30[position].value / (scale * scale * scale),
            );
        }
        for pair in &coefficients.pairs {
            let (ua, ub) = (u(pair.a), u(pair.b));
            let key = |kind: &str| (kind.to_owned(), name(pair.a), name(pair.b));
            out.insert(key("fij"), pair.c11.value / (ua * ub));
            out.insert(key("faab"), 2.0 * pair.c21.value / (ua * ua * ub));
            out.insert(key("fabb"), 2.0 * pair.c12.value / (ua * ub * ub));
        }
        out
    }

    #[test]
    fn every_derivative_and_result_against_sympy() {
        let rows = rows();
        assert!(rows.len() >= 300, "{} models", rows.len());
        let mut worst_derivative = (0.0_f64, String::new());
        let mut worst_result = (0.0_f64, String::new());
        let mut compared = 0;
        let mut conditioned = 0;
        let mut at_noise = 0;
        let mut failures = Vec::new();
        for row in &rows {
            let (assessment, coefficients) =
                run(&tree(&row.formula), &row.inputs, &Options::default()).unwrap();
            let coefficients = coefficients
                .unwrap_or_else(|| panic!("{} {}: {:?}", row.id, row.formula, assessment.outcome));
            let mine = raw(&coefficients, &row.inputs);
            assert_eq!(
                mine.keys().collect::<Vec<_>>(),
                row.derivatives.keys().collect::<Vec<_>>(),
                "{} {}: the active inputs differ",
                row.id,
                row.formula
            );
            let uncertainty = |symbol: &str| {
                row.inputs
                    .iter()
                    .find(|i| i.symbol == symbol)
                    .unwrap()
                    .standard_uncertainty
            };
            let order_of = |kind: &str| match kind {
                "fi" => 1,
                "fii" | "fij" => 2,
                _ => 3,
            };
            let scaled_reference = |key: &(String, String, String), value: f64| {
                let unit = uncertainty(&key.1)
                    * if key.2 == "-" {
                        1.0
                    } else {
                        uncertainty(&key.2)
                    };
                let power = match key.0.as_str() {
                    "fi" | "fij" => 1.0,
                    "fii" => uncertainty(&key.1),
                    "fiii" => uncertainty(&key.1) * uncertainty(&key.1),
                    "faab" => uncertainty(&key.1),
                    _ => uncertainty(&key.2),
                };
                (value * unit * power).abs()
            };
            let mut magnitude = [0.0_f64; 4];
            for (key, reference) in &row.derivatives {
                let order = order_of(&key.0);
                magnitude[order] = larger(magnitude[order], scaled_reference(key, *reference));
            }
            for order in 2..4 {
                magnitude[order] = larger(magnitude[order], magnitude[order - 1]);
            }
            for (key, reference) in &row.derivatives {
                let value = mine[key];
                let scale = scaled_reference(key, *reference);
                let noise = 1.0e-13 * magnitude[order_of(&key.0)];
                let difference = scaled_reference(key, value - reference);
                compared += 1;
                if scale > 1.0e-6 * magnitude[order_of(&key.0)] {
                    conditioned += 1;
                    let error = difference / scale;
                    if error > worst_derivative.0 {
                        worst_derivative = (
                            error,
                            format!(
                                "{} {} {:?}: {value:e} vs {reference:e}",
                                row.id, row.formula, key
                            ),
                        );
                    }
                }
                if scale <= 1.0e-6 * magnitude[order_of(&key.0)] {
                    at_noise += 1;
                }
                if difference > 1.0e-10 * scale + noise {
                    failures.push(format!(
                        "{} {} {key:?}: {value:e} vs {reference:e} ({:e})",
                        row.id,
                        row.formula,
                        difference / scale
                    ));
                }
            }
            let numbers = assessment.computed.as_ref().unwrap();
            let results = [
                Some(numbers.estimate_shift),
                Some(numbers.first_order_variance),
                Some(numbers.variance_increment),
                Some(numbers.variance),
                numbers.standard_uncertainty,
                numbers.relative_increase,
            ];
            for (index, (value, reference)) in results.iter().zip(&row.results).enumerate() {
                match (value, reference) {
                    (Some(value), Some(reference)) => {
                        let error = relative(*value, *reference);
                        if error > worst_result.0 {
                            worst_result = (
                                error,
                                format!(
                                    "{} {} result {index}: {value:e} vs {reference:e}",
                                    row.id, row.formula
                                ),
                            );
                        }
                        if error > 1.0e-10 {
                            failures.push(format!(
                                "{} {} result {index}: {value:e} vs {reference:e} ({error:e})",
                                row.id, row.formula
                            ));
                        }
                    }
                    (None, None) => {}
                    other => failures.push(format!(
                        "{} {} result {index}: {other:?}",
                        row.id, row.formula
                    )),
                }
            }
        }
        eprintln!(
            "models: {} models, {compared} derivatives ({conditioned} compared relatively, {at_noise} below 1e-6 of their order's magnitude and compared to a floor of 1e-13 of it); worst derivative error {:e} ({}); worst result error {:e} ({})",
            rows.len(),
            worst_derivative.0,
            worst_derivative.1,
            worst_result.0,
            worst_result.1
        );
        assert!(
            failures.is_empty(),
            "{} failures:\n{}",
            failures.len(),
            failures.join("\n")
        );
    }

    /// Every number of every model, and every scaled coefficient, is within
    /// its bound of sympy's (computed at the decimal inputs and literals, to
    /// 25 digits): the reference read as a double adds half a unit in its
    /// last place, and a scaled reference coefficient (a derivative times
    /// standard uncertainties, formed here in binary64) four.
    #[test]
    fn every_number_is_within_its_bound_of_sympy() {
        let mut checked = 0;
        let mut ratios: Vec<f64> = Vec::new();
        let mut refused = 0;
        for row in rows() {
            let (assessment, coefficients) =
                run(&tree(&row.formula), &row.inputs, &Options::default()).unwrap();
            if assessment.unavailable() == Some(Reason::Precision) {
                refused += 1;
            }
            let numbers = assessment.computed.unwrap();
            let coefficients = coefficients.unwrap();
            let bounds = numbers.bounds;
            let pairs = [
                (Some(numbers.estimate_shift), bounds.estimate_shift),
                (
                    Some(numbers.first_order_variance),
                    bounds.first_order_variance,
                ),
                (Some(numbers.variance_increment), bounds.variance_increment),
                (Some(numbers.variance), bounds.variance),
                (numbers.standard_uncertainty, bounds.standard_uncertainty),
                (numbers.relative_increase, bounds.relative_increase),
            ];
            for (index, ((value, bound), reference)) in pairs.iter().zip(&row.results).enumerate() {
                let (Some(value), Some(reference)) = (value, reference) else {
                    continue;
                };
                let distance = (value - reference).abs();
                assert!(
                    distance <= bound + bounded::rounding(*reference),
                    "{} {} result {index}: {value:e} is {distance:e} from {reference:e}, bound {bound:e}",
                    row.id,
                    row.formula
                );
                if distance > 0.0 {
                    ratios.push(bound / distance);
                }
                checked += 1;
            }
            let u =
                |position: usize| row.inputs[coefficients.active[position]].standard_uncertainty;
            let name = |position: usize| row.inputs[coefficients.active[position]].symbol.clone();
            let derivative =
                |kind: &str, a: String, b: String| row.derivatives[&(kind.to_owned(), a, b)];
            let mut check = |coefficient: Bounded, reference: f64, what: &str| {
                let distance = (coefficient.value - reference).abs();
                let slack = 4.0 * bounded::rounding(reference);
                assert!(
                    distance <= coefficient.bound * bounded::SAFETY + slack,
                    "{} {} {what}: {:e} is {distance:e} from {reference:e}, bound {:e}",
                    row.id,
                    row.formula,
                    coefficient.value,
                    coefficient.bound
                );
                checked += 1;
            };
            for position in 0..coefficients.active.len() {
                let s = u(position);
                let n = name(position);
                check(
                    coefficients.c10[position],
                    derivative("fi", n.clone(), "-".to_owned()) * s,
                    "c10",
                );
                check(
                    coefficients.c20[position],
                    derivative("fii", n.clone(), "-".to_owned()) * (s * s) / 2.0,
                    "c20",
                );
                check(
                    coefficients.c30[position],
                    derivative("fiii", n, "-".to_owned()) * (s * s * s) / 6.0,
                    "c30",
                );
            }
            for pair in &coefficients.pairs {
                let (ua, ub) = (u(pair.a), u(pair.b));
                let (na, nb) = (name(pair.a), name(pair.b));
                check(
                    pair.c11,
                    derivative("fij", na.clone(), nb.clone()) * (ua * ub),
                    "c11",
                );
                check(
                    pair.c21,
                    derivative("faab", na.clone(), nb.clone()) * (ua * ua * ub) / 2.0,
                    "c21",
                );
                check(
                    pair.c12,
                    derivative("fabb", na, nb) * (ua * ub * ub) / 2.0,
                    "c12",
                );
            }
        }
        ratios.sort_by(f64::total_cmp);
        let at = |q: f64| ratios[((ratios.len() - 1) as f64 * q) as usize];
        eprintln!(
            "bounds against sympy: {checked} numbers within their bounds; {refused} models refused for precision; bound / distance of the results: min {:e}, median {:e}, 90% {:e}, max {:e}",
            at(0.0),
            at(0.5),
            at(0.9),
            at(1.0)
        );
    }

    #[test]
    fn the_program_computes_the_value_the_monte_carlo_program_does() {
        for row in rows() {
            let formula = tree(&row.formula);
            let specs: Vec<InputSpec> = row
                .inputs
                .iter()
                .map(|input| InputSpec::Independent {
                    symbol: input.symbol.clone(),
                    distribution: Distribution::Gaussian {
                        mean: input.estimate,
                        standard_deviation: input.standard_uncertainty,
                    },
                })
                .collect();
            let model = McModel::new(&formula, &specs).unwrap();
            let estimates: Vec<f64> = row.inputs.iter().map(|input| input.estimate).collect();
            let reference = model.program().evaluate(&estimates).unwrap();
            let symbols: Vec<&str> = row
                .inputs
                .iter()
                .map(|input| input.symbol.as_str())
                .collect();
            let candidate = vec![true; symbols.len()];
            let program = Program::compile(&formula, &symbols, &candidate).unwrap();
            let mut values = Vec::new();
            let mine = program.run(&estimates, &mut values).unwrap();
            assert_eq!(
                mine.to_bits(),
                reference.to_bits(),
                "{} {}",
                row.id,
                row.formula
            );
        }
    }

    #[test]
    fn a_single_input_gets_the_same_coefficients_alone_as_in_a_pair() {
        for row in rows() {
            let (_, together) = run(&tree(&row.formula), &row.inputs, &Options::default()).unwrap();
            let together = together.unwrap();
            for (position, &input) in together.active.iter().enumerate() {
                let alone_inputs: Vec<Input> = row
                    .inputs
                    .iter()
                    .enumerate()
                    .map(|(index, entry)| {
                        if index == input {
                            entry.clone()
                        } else {
                            entry.clone().left_out()
                        }
                    })
                    .collect();
                let (_, alone) =
                    run(&tree(&row.formula), &alone_inputs, &Options::default()).unwrap();
                let alone = alone.unwrap();
                assert_eq!(alone.active, vec![input]);
                for (single, paired, name) in [
                    (alone.c10[0].value, together.c10[position].value, "c10"),
                    (alone.c20[0].value, together.c20[position].value, "c20"),
                    (alone.c30[0].value, together.c30[position].value, "c30"),
                ] {
                    let scale = larger(
                        larger(alone.c10[0].value.abs(), alone.c20[0].value.abs()),
                        alone.c30[0].value.abs(),
                    );
                    assert!(
                        (single - paired).abs() <= 1.0e-13 * scale,
                        "{} {name}: {single:e} vs {paired:e}",
                        row.id
                    );
                }
            }
        }
    }
}

mod text_rule {
    use super::*;

    #[test]
    fn the_cases_of_the_specification() {
        let cases: [(f64, &str); 12] = [
            (0.000_123_457_4, "0.000123457"),
            (1.5e-7, "1.5E-7"),
            (20.0, "20"),
            (-0.0, "0"),
            (0.0, "0"),
            (100.0, "100"),
            (1.0e40, "1E+40"),
            (0.3, "0.3"),
            (-12.5, "-12.5"),
            (1234565.0, "1234560"),
            (123456.5, "123456"),
            (123457.5, "123458"),
        ];
        for (value, text) in cases {
            assert_eq!(
                six_significant_digits(value).as_deref(),
                Some(text),
                "{value:e}"
            );
        }
    }

    #[test]
    fn halfway_cases_that_are_not_representable_round_by_what_the_double_is() {
        assert_eq!(six_significant_digits(1.000005).as_deref(), Some("1.00001"));
        assert_eq!(six_significant_digits(1.000015).as_deref(), Some("1.00002"));
        assert_eq!(six_significant_digits(1.000025).as_deref(), Some("1.00002"));
        assert_eq!(six_significant_digits(2.000005).as_deref(), Some("2"));
        assert_eq!(six_significant_digits(1.0000005).as_deref(), Some("1"));
        assert_eq!(six_significant_digits(1.0000015).as_deref(), Some("1"));
        assert_eq!(six_significant_digits(1.234565).as_deref(), Some("1.23456"));
        // 2.5 to one digit is an exact tie: to even.
        assert_eq!(significant_text(2.5, 1).as_deref(), Some("2"));
        assert_eq!(significant_text(3.5, 1).as_deref(), Some("4"));
        assert_eq!(significant_text(0.125, 2).as_deref(), Some("0.12"));
        assert_eq!(significant_text(0.375, 2).as_deref(), Some("0.38"));
        // 0.1 is 0.1000000000000000055...: three digits are 0.100.
        assert_eq!(significant_text(0.1, 3).as_deref(), Some("0.1"));
        // 1.15 is 1.149999999999999911...: two digits are 1.1, not 1.2.
        assert_eq!(significant_text(1.15, 2).as_deref(), Some("1.1"));
        // 2.675 is 2.67499999999999982236431605997495353221893310546875.
        assert_eq!(significant_text(2.675, 3).as_deref(), Some("2.67"));
        // a carry out of the top.
        assert_eq!(six_significant_digits(999999.5).as_deref(), Some("1000000"));
        assert_eq!(six_significant_digits(0.9999995).as_deref(), Some("1"));
        assert_eq!(
            six_significant_digits(9.999995e-5).as_deref(),
            Some("0.0001")
        );
    }

    #[test]
    fn extremes_and_non_numbers() {
        assert_eq!(six_significant_digits(f64::NAN), None);
        assert_eq!(six_significant_digits(f64::INFINITY), None);
        assert_eq!(six_significant_digits(f64::NEG_INFINITY), None);
        assert_eq!(significant_text(1.0, 0), None);
        assert_eq!(
            six_significant_digits(5e-324).as_deref(),
            Some("4.94066E-324")
        );
        assert_eq!(
            six_significant_digits(f64::MAX).as_deref(),
            Some("1.79769E+308")
        );
        assert_eq!(
            six_significant_digits(f64::MIN_POSITIVE).as_deref(),
            Some("2.22507E-308")
        );
    }

    #[test]
    fn plain_integers_up_to_34_digits() {
        assert_eq!(
            six_significant_digits(1.0e33).as_deref(),
            Some("1000000000000000000000000000000000")
        );
        assert_eq!(six_significant_digits(1.0e34).as_deref(), Some("1E+34"));
        assert_eq!(
            six_significant_digits(1.234567e30).as_deref(),
            Some("1234570000000000000000000000000")
        );
        assert_eq!(six_significant_digits(-2.0e3).as_deref(), Some("-2000"));
    }

    #[test]
    fn every_row_of_the_table_against_python_decimal() {
        let mut rows = 0;
        for line in include_str!("tables/text.tsv").lines() {
            let (value, expected) = line.split_once('\t').unwrap();
            let value = float(value);
            assert_eq!(
                six_significant_digits(value).as_deref(),
                Some(expected),
                "{value:e}"
            );
            rows += 1;
        }
        eprintln!("text: {rows} rows");
        assert!(rows > 2000);
    }
}

mod published_examples {
    use super::*;

    fn uniform_standard_uncertainty(half_width: f64) -> f64 {
        half_width / 3.0_f64.sqrt()
    }

    #[test]
    fn gum_h_1_7_the_end_gauge() {
        let u_ls = 25.0;
        let u_d = 93.0_f64.sqrt();
        let u_als = uniform_standard_uncertainty(2.0e-6);
        let u_th = (0.2_f64 * 0.2 + 0.5 * 0.5 / 2.0).sqrt();
        let u_da = uniform_standard_uncertainty(1.0e-6);
        let u_dth = uniform_standard_uncertainty(0.05);
        let inputs = [
            normal("ls", 50_000_623.0, u_ls),
            normal("d", 215.0, u_d),
            normal("als", 11.5e-6, u_als),
            normal("th", -0.1, u_th),
            normal("da", 0.0, u_da),
            normal("dth", 0.0, u_dth),
        ];
        let formula = "ls + d - ls * (da * th + als * dth)";
        let (assessment, coefficients) = run(&tree(formula), &inputs, &Options::default()).unwrap();
        let numbers = assessment.second_order().unwrap();
        let coefficients = coefficients.unwrap();
        let first_order = numbers.first_order_variance;
        let second_order = numbers.variance;
        eprintln!(
            "GUM H.1: u_c^2 = {first_order:.1} nm^2 (printed 1 002), u_c = {:.2} nm (printed 32), u2 = {:.2} nm (printed 34)",
            first_order.sqrt(),
            second_order.sqrt()
        );
        assert_eq!(numbers.estimate_shift, 0.0);
        assert_eq!(significant_text(first_order, 4).as_deref(), Some("1002"));
        assert_eq!(
            significant_text(first_order.sqrt(), 2).as_deref(),
            Some("32")
        );
        assert_eq!(
            significant_text(second_order.sqrt(), 2).as_deref(),
            Some("34")
        );
        let position = |symbol: &str| inputs.iter().position(|i| i.symbol == symbol).unwrap();
        let term = |a: &str, b: &str| {
            let (a, b) = (position(a), position(b));
            let pair = coefficients
                .pairs
                .iter()
                .find(|pair| coefficients.active[pair.a] == a && coefficients.active[pair.b] == b)
                .unwrap();
            pair.c11.value.abs()
        };
        let delta_alpha_theta = term("th", "da");
        let alpha_s_delta_theta = term("als", "dth");
        eprintln!(
            "GUM H.1.7: l_S u(da) u(th) = {delta_alpha_theta:.2} nm (printed 11.7), l_S u(als) u(dth) = {alpha_s_delta_theta:.2} nm (printed 1.7)"
        );
        assert_eq!(
            significant_text(delta_alpha_theta, 3).as_deref(),
            Some("11.7")
        );
        assert_eq!(
            significant_text(alpha_s_delta_theta, 2).as_deref(),
            Some("1.7")
        );
        let expected =
            delta_alpha_theta * delta_alpha_theta + alpha_s_delta_theta * alpha_s_delta_theta;
        assert!(close(numbers.variance_increment, expected, 1.0e-12));
        assert!(numbers.is_significant());
    }

    #[test]
    fn jcgm_101_table_8_comparison_loss() {
        let rows: [(f64, &str, &str, &str, &str); 3] = [
            (0.000, "50", "0", "50", "50"),
            (0.010, "150", "100", "112", "112"),
            (0.050, "2550", "500", "502", "502"),
        ];
        for (x1, estimate, first_order, second_order, _) in rows {
            let inputs = [normal("x1", x1, 0.005), normal("x2", 0.0, 0.005)];
            let numbers = numbers_of("x1 ^ 2 + x2 ^ 2", &inputs);
            let micro = 1.0e6;
            let y = x1 * x1;
            let analytic = significant_text((y + numbers.estimate_shift) * micro, 4).unwrap();
            let g1 = significant_text(numbers.first_order_variance.sqrt() * micro, 3).unwrap();
            let g2 = significant_text(numbers.standard_uncertainty.unwrap() * micro, 3).unwrap();
            eprintln!(
                "JCGM 101 Table 8, x1 = {x1}: A {analytic} (printed {estimate}), G1 {g1} ({first_order}), G2 {g2} ({second_order})"
            );
            assert_eq!(analytic, estimate);
            assert_eq!(g1, first_order);
            assert_eq!(g2, second_order);
        }
    }

    #[test]
    fn jcgm_101_annex_f_1_is_exact_for_the_sum_of_squares() {
        for (x1, x2, u1, u2) in [
            (0.0, 0.0, 0.005, 0.005),
            (0.01, 0.0, 0.005, 0.005),
            (0.05, -0.02, 0.005, 0.01),
            (1.3, 2.7, 0.4, 0.9),
            (-3.0, 0.25, 1.5, 0.125),
        ] {
            let inputs = [normal("x1", x1, u1), normal("x2", x2, u2)];
            let numbers = numbers_of("x1 ^ 2 + x2 ^ 2", &inputs);
            let delta = x1 * x1 + x2 * x2 + u1 * u1 + u2 * u2;
            let variance = 4.0 * u1 * u1 * x1 * x1
                + 4.0 * u2 * u2 * x2 * x2
                + 2.0 * fourth(u1)
                + 2.0 * fourth(u2);
            assert!(close(
                x1 * x1 + x2 * x2 + numbers.estimate_shift,
                delta,
                1.0e-14
            ));
            assert!(
                close(numbers.variance, variance, 1.0e-14),
                "{} vs {variance}",
                numbers.variance
            );
        }
    }

    #[test]
    fn a_square_at_zero_has_all_its_variance_in_the_second_order() {
        for u in [1.0, 0.5, 3.0, 1.0e-3, 1.0e5] {
            let numbers = numbers_of("x ^ 2", &[normal("x", 0.0, u)]);
            assert_eq!(numbers.first_order_variance, 0.0);
            assert!(close(numbers.estimate_shift, u * u, 1.0e-15));
            assert!(close(numbers.variance, 2.0 * fourth(u), 1.0e-15));
            assert_eq!(numbers.relative_increase, None);
            assert!(close(
                numbers.standard_uncertainty.unwrap(),
                2.0_f64.sqrt() * u * u,
                1.0e-15
            ));
        }
    }

    #[test]
    fn the_product_of_two_normals_is_exact() {
        let (m1, m2, s1, s2) = (1.3, -2.1, 0.4, 0.7);
        let numbers = numbers_of("a * b", &[normal("a", m1, s1), normal("b", m2, s2)]);
        let exact = m1 * m1 * s2 * s2 + m2 * m2 * s1 * s1 + s1 * s1 * s2 * s2;
        assert!(close(numbers.variance, exact, 1.0e-14));
        assert_eq!(numbers.estimate_shift, 0.0);
    }

    #[test]
    fn the_kurtosis_enters_the_diagonal_term_exactly() {
        let u = 0.7;
        for kappa in [1.0, 1.2, 1.5, 1.8, 2.4, 3.0, 9.0] {
            let input = normal("x", 0.0, u).with_kurtosis(kappa);
            let numbers = numbers_of("x ^ 2", &[input]);
            assert!(
                close(numbers.variance, (kappa - 1.0) * fourth(u), 1.0e-14),
                "kappa {kappa}"
            );
        }
        let rectangular = numbers_of(
            "x ^ 2",
            &[normal("x", 0.0, 1.0).with_kurtosis(RECTANGULAR_KURTOSIS)],
        );
        assert!(close(rectangular.variance, 0.8, 1.0e-15));
        let cubic = numbers_of(
            "x + x ^ 3 / 6",
            &[normal("x", 0.0, 1.0).with_kurtosis(RECTANGULAR_KURTOSIS)],
        );
        assert!(close(
            cubic.variance_increment,
            0.0 + (RECTANGULAR_KURTOSIS / 3.0) * 1.0 + 0.0,
            1.0e-15
        ));
    }
}

mod against_monte_carlo {
    use super::*;

    struct Case {
        formula: &'static str,
        inputs: Vec<Input>,
    }

    fn cases() -> Vec<Case> {
        vec![
            Case {
                formula: "a * b",
                inputs: vec![normal("a", 1.0, 0.5), normal("b", 1.0, 0.5)],
            },
            Case {
                formula: "exp(x)",
                inputs: vec![normal("x", 0.0, 0.4)],
            },
            Case {
                formula: "1 / x",
                inputs: vec![normal("x", 2.0, 0.25)],
            },
            Case {
                formula: "a / b",
                inputs: vec![normal("a", 2.0, 0.1), normal("b", 4.0, 0.6)],
            },
            Case {
                formula: "atan(a * b) + sqrt(c)",
                inputs: vec![
                    normal("a", 1.0, 0.3),
                    normal("b", 1.2, 0.25),
                    normal("c", 3.0, 0.5),
                ],
            },
            Case {
                formula: "x ^ 3 + y ^ 2",
                inputs: vec![normal("x", 1.0, 0.3), normal("y", 0.5, 0.4)],
            },
            Case {
                formula: "exp(a / 3) * sin(b)",
                inputs: vec![normal("a", 1.0, 0.6), normal("b", 1.0, 0.4)],
            },
        ]
    }

    #[test]
    fn the_second_order_standard_uncertainty_is_closer_to_the_simulation_than_the_first() {
        for (index, case) in cases().into_iter().enumerate() {
            let numbers = numbers_of(case.formula, &case.inputs);
            let formula = tree(case.formula);
            let specs: Vec<InputSpec> = case
                .inputs
                .iter()
                .map(|input| InputSpec::Independent {
                    symbol: input.symbol.clone(),
                    distribution: Distribution::Gaussian {
                        mean: input.estimate,
                        standard_deviation: input.standard_uncertainty,
                    },
                })
                .collect();
            let model = McModel::new(&formula, &specs).unwrap();
            let options = McOptions::fixed(
                900 + u64::try_from(index).unwrap(),
                Probability::from_decimal_f64(0.95).unwrap(),
                1_000_000,
            );
            let report = model.run(&options).unwrap();
            let sd = report.standard_uncertainty.unwrap();
            let mean = report.mean.unwrap();
            let u_c = numbers.first_order_variance.sqrt();
            let u_2 = numbers.standard_uncertainty.unwrap();
            let y = Program::compile(
                &formula,
                &case
                    .inputs
                    .iter()
                    .map(|i| i.symbol.as_str())
                    .collect::<Vec<_>>(),
                &vec![true; case.inputs.len()],
            )
            .unwrap()
            .run(
                &case.inputs.iter().map(|i| i.estimate).collect::<Vec<_>>(),
                &mut Vec::new(),
            )
            .unwrap();
            eprintln!(
                "{:<24} u_c {u_c:.6}  u2 {u_2:.6}  MC sd {sd:.6}  |u_c - sd| {:.2e}  |u2 - sd| {:.2e}   y+shift {:.6}  MC mean {mean:.6}",
                case.formula,
                (u_c - sd).abs(),
                (u_2 - sd).abs(),
                y + numbers.estimate_shift
            );
            assert!((u_2 - sd).abs() < (u_c - sd).abs(), "{}", case.formula);
            assert!(
                (y + numbers.estimate_shift - mean).abs() <= (y - mean).abs(),
                "{}",
                case.formula
            );
        }
    }
}

mod behaviours {
    use super::*;

    #[test]
    fn the_work_of_the_three_reference_models() {
        let typical = work_needed(20, 5).unwrap();
        let default_limits = work_needed(512, 256).unwrap();
        let ceiling = work_needed(10_000, 256).unwrap();
        eprintln!(
            "work: typical (20 nodes, 5 inputs) {typical}; default limits (512, 256) {default_limits}; ceiling (10000, 256) {ceiling}"
        );
        assert_eq!(typical, 20 * (1 + 20 + 4 * 10));
        assert_eq!(default_limits, 512 * (1 + 1024 + 4 * 32_640));
        assert_eq!(ceiling, 10_000 * (1 + 1024 + 4 * 32_640));
        assert!(default_limits <= DEFAULT_WORK_LIMIT);
        assert_eq!(work_needed(7, 0).unwrap(), 7);
        assert_eq!(work_needed(7, 1).unwrap(), 7 * (1 + 4 + 4));
    }

    #[test]
    fn a_request_over_the_limit_is_refused_before_any_pass() {
        let formula = tree("a * b + c * d + e");
        let inputs: Vec<Input> = ["a", "b", "c", "d", "e"]
            .iter()
            .map(|s| normal(s, 1.5, 0.1))
            .collect();
        let needed = work_needed(9, 5).unwrap();
        let exact = Options {
            work_limit: needed,
            ..Options::default()
        };
        assert!(assess(&formula, &inputs, &exact).is_ok());
        let short = Options {
            work_limit: needed - 1,
            ..Options::default()
        };
        assert_eq!(
            assess(&formula, &inputs, &short),
            Err(SecondOrderError::WorkExceeded {
                needed,
                limit: needed - 1
            })
        );
    }

    #[test]
    fn left_out_quantities_are_constants_and_are_listed() {
        let inputs = [normal("a", 2.0, 0.3), normal("b", 3.0, 0.2).left_out()];
        let assessment = assess_of("a * b + a ^ 2", &inputs);
        assert_eq!(assessment.left_out, vec!["b".to_owned()]);
        let numbers = assessment.second_order().unwrap();
        let reference = numbers_of("a * 3 + a ^ 2", &[normal("a", 2.0, 0.3)]);
        assert_eq!(numbers.variance.to_bits(), reference.variance.to_bits());
        assert_eq!(
            numbers.estimate_shift.to_bits(),
            reference.estimate_shift.to_bits()
        );
        let options = Options {
            left_out_variance: 0.5,
            ..Options::default()
        };
        let with = *assess(&tree("a * b + a ^ 2"), &inputs, &options)
            .unwrap()
            .second_order()
            .unwrap();
        assert!(close(
            with.first_order_variance,
            numbers.first_order_variance + 0.5,
            1.0e-15
        ));
        assert!(close(with.variance, numbers.variance + 0.5, 1.0e-15));
        assert!(with.relative_increase.unwrap() < numbers.relative_increase.unwrap());
    }

    #[test]
    fn inputs_with_no_uncertainty_or_no_use_cost_nothing() {
        let with = numbers_of(
            "a * b",
            &[
                normal("a", 2.0, 0.3),
                normal("b", 3.0, 0.0),
                normal("unused", 1.0, 5.0),
            ],
        );
        let without = numbers_of("a * 3", &[normal("a", 2.0, 0.3)]);
        assert_eq!(with.variance.to_bits(), without.variance.to_bits());
        let none = assess_of("2 + 3", &[normal("a", 1.0, 1.0)]);
        let numbers = none.second_order().unwrap();
        assert_eq!(numbers.variance, 0.0);
        assert_eq!(numbers.relative_increase, None);
    }

    #[test]
    fn functions_without_a_derivative_are_constants_when_they_touch_no_active_input() {
        let inputs = [
            normal("x", 1.0, 0.1),
            normal("y", -2.0, 0.5).left_out(),
            normal("z", 4.0, 0.0),
        ];
        let numbers = numbers_of(
            "x * abs(y) + floor(z / 3) + max(y, z) + min(y, 5) + round(z) + if_zero(y + 2, 5, z)",
            &inputs,
        );
        let reference = numbers_of("x * 2 + 1 + 4 + -2 + 4 + 5", &[normal("x", 1.0, 0.1)]);
        assert_eq!(numbers.variance.to_bits(), reference.variance.to_bits());
    }

    #[test]
    fn a_function_without_a_derivative_on_an_active_input_is_refused() {
        let options = Options::default();
        for (formula, function) in [
            ("abs(x)", "abs"),
            ("x + floor(x)", "floor"),
            ("ceil(x * 2)", "ceil"),
            ("round(x)", "round"),
            ("min(x, 3)", "min"),
            ("max(1, 2, x)", "max"),
            ("if_zero(1, x, 2)", "if_zero"),
            ("if_zero(x, 1, 2)", "if_zero"),
            ("student_t_inverse_2t(0.05, x)", "student_t_inverse_2t"),
        ] {
            let result = assess(&tree(formula), &[normal("x", 1.5, 0.1)], &options);
            assert_eq!(
                result,
                Err(SecondOrderError::NonSmooth { function }),
                "{formula}"
            );
        }
    }

    #[test]
    fn a_function_of_an_argument_that_does_not_vary_has_no_derivative_to_find() {
        let inputs = [normal("x", 3.0, 0.1), normal("y", 2.0, 0.1)];
        for (formula, reference) in [
            ("sqrt(0 * x) + y ^ 2", "y ^ 2"),
            ("asin(0 * x + 1) + y ^ 2", "1.5707963267948966 + y ^ 2"),
            ("acos(0 * x + 1) + y ^ 2", "y ^ 2"),
            ("log(0 * x + 1) + y ^ 3", "y ^ 3"),
            ("(0 * x) ^ 0.5 + y ^ 2", "y ^ 2"),
        ] {
            let numbers = numbers_of(formula, &inputs);
            let expected = numbers_of(reference, &inputs[1..]);
            assert_eq!(
                numbers.variance.to_bits(),
                expected.variance.to_bits(),
                "{formula}"
            );
            assert_eq!(
                numbers.estimate_shift.to_bits(),
                expected.estimate_shift.to_bits(),
                "{formula}"
            );
        }
        let still_unavailable = assess_of("sqrt(x - 3) + y", &inputs);
        assert_eq!(still_unavailable.unavailable(), Some(Reason::Overflow));
    }

    #[test]
    fn if_zero_runs_only_the_branch_it_takes() {
        let inputs = [normal("x", 2.0, 0.1), normal("c", 0.0, 1.0).left_out()];
        let numbers = numbers_of("x + if_zero(c, 1, 1 / c) + x ^ 2", &inputs);
        let reference = numbers_of("x + 1 + x ^ 2", &[normal("x", 2.0, 0.1)]);
        assert_eq!(numbers.variance.to_bits(), reference.variance.to_bits());
    }

    #[test]
    fn a_formula_undefined_at_the_estimates_is_unavailable() {
        for (formula, estimate) in [
            ("1 / x", 0.0),
            ("log(x)", 0.0),
            ("log(x)", -1.0),
            ("sqrt(x)", -2.0),
            ("asin(x)", 1.5),
            ("x ^ 0.5", -1.0),
            ("log10(x)", 0.0),
            ("acos(x)", -3.0),
        ] {
            let assessment = assess_of(formula, &[normal("x", estimate, 0.5)]);
            assert_eq!(
                assessment.unavailable(),
                Some(Reason::Undefined),
                "{formula} at {estimate}"
            );
            assert!(assessment.near_domain_edge.is_empty());
        }
    }

    #[test]
    fn an_overflow_of_a_value_or_a_derivative_is_unavailable() {
        for (formula, estimate) in [
            ("exp(x)", 800.0),
            ("x ^ 2", 1.0e200),
            ("sqrt(x)", 0.0),
            ("asin(x)", 1.0),
            ("acos(x)", -1.0),
            ("x ^ 0.5", 0.0),
            ("x ^ 1.5", 0.0),
        ] {
            let assessment = assess_of(formula, &[normal("x", estimate, 0.5)]);
            assert_eq!(
                assessment.unavailable(),
                Some(Reason::Overflow),
                "{formula} at {estimate}"
            );
        }
        let finite = assess_of("x ^ 2", &[normal("x", 0.0, 0.5)]);
        assert!(finite.unavailable().is_none());
        let huge = assess_of("x ^ 2", &[normal("x", 1.0e150, 1.0e150)]);
        assert_eq!(huge.unavailable(), Some(Reason::Overflow));
    }

    #[test]
    fn no_result_is_ever_not_a_number() {
        for (formula, x, u) in [
            ("x ^ 2", 1.0e-300, 1.0e-300),
            ("exp(x)", 700.0, 1.0),
            ("1 / x", 1.0e-300, 1.0e-300),
            ("x ^ 5", 100.0, 1.0e60),
        ] {
            let assessment = assess_of(formula, &[normal("x", x, u)]);
            if let Some(numbers) = assessment.second_order() {
                for value in [
                    numbers.estimate_shift,
                    numbers.first_order_variance,
                    numbers.variance_increment,
                    numbers.variance,
                ] {
                    assert!(value.is_finite(), "{formula}");
                }
            }
        }
    }

    #[test]
    fn the_domain_edge_is_listed_by_input() {
        let near = |formula: &str, inputs: &[Input]| assess_of(formula, inputs).near_domain_edge;
        assert_eq!(
            near("log(x)", &[normal("x", 1.2, 1.5)]),
            vec!["x".to_owned()]
        );
        assert!(near("log(x)", &[normal("x", 10.0, 1.5)]).is_empty());
        assert_eq!(
            near("sqrt(x)", &[normal("x", 0.5, 0.6)]),
            vec!["x".to_owned()]
        );
        assert!(near("sqrt(x)", &[normal("x", 0.5, 0.3)]).is_empty());
        assert_eq!(
            near("asin(x)", &[normal("x", 0.9, 0.15)]),
            vec!["x".to_owned()]
        );
        assert!(near("asin(x)", &[normal("x", 0.9, 0.05)]).is_empty());
        assert_eq!(
            near("1 / (x ^ 2 - 1)", &[normal("x", 1.5, 0.5)]),
            vec!["x".to_owned()]
        );
        assert_eq!(
            near(
                "log(a) + sqrt(b) + c",
                &[
                    normal("a", 1.0, 2.0),
                    normal("b", 4.0, 0.1),
                    normal("c", 0.0, 1.0)
                ]
            ),
            vec!["a".to_owned()]
        );
        assert_eq!(
            near(
                "log(a) + log(b)",
                &[normal("a", 1.0, 2.0), normal("b", 1.0, 2.0).left_out()]
            ),
            vec!["a".to_owned()]
        );
        assert_eq!(
            near("exp(x)", &[normal("x", 700.0, 20.0)]),
            vec!["x".to_owned()]
        );
    }

    #[test]
    fn a_hole_inside_the_interval_is_found_at_the_half_way_points() {
        let near = assess_of("1 / (x - 0.5)", &[normal("x", 0.0, 1.0)]).near_domain_edge;
        assert_eq!(near, vec!["x".to_owned()]);
        let ends_only = assess_of("1 / (x - 0.25)", &[normal("x", 0.0, 1.0)]).near_domain_edge;
        assert!(ends_only.is_empty());
    }

    #[test]
    fn invalid_requests_are_refused() {
        let formula = tree("a + b");
        let options = Options::default();
        let invalid = |input: Input| assess(&formula, &[input, normal("b", 1.0, 1.0)], &options);
        assert!(matches!(
            invalid(normal("a", f64::NAN, 1.0)),
            Err(SecondOrderError::InvalidInput { .. })
        ));
        assert!(matches!(
            invalid(normal("a", f64::INFINITY, 1.0)),
            Err(SecondOrderError::InvalidInput { .. })
        ));
        assert!(matches!(
            invalid(normal("a", 1.0, -1.0)),
            Err(SecondOrderError::InvalidInput { .. })
        ));
        assert!(matches!(
            invalid(normal("a", 1.0, f64::NAN)),
            Err(SecondOrderError::InvalidInput { .. })
        ));
        assert!(matches!(
            invalid(normal("a", 1.0, 1.0).with_kurtosis(0.99)),
            Err(SecondOrderError::InvalidInput { .. })
        ));
        assert!(matches!(
            invalid(normal("a", 1.0, 1.0).with_kurtosis(f64::NAN)),
            Err(SecondOrderError::InvalidInput { .. })
        ));
        assert!(matches!(
            assess(
                &formula,
                &[normal("a", 1.0, 1.0), normal("a", 2.0, 1.0)],
                &options
            ),
            Err(SecondOrderError::DuplicateSymbol { .. })
        ));
        assert!(matches!(
            assess(&formula, &[normal("a", 1.0, 1.0)], &options),
            Err(SecondOrderError::UnknownSymbol { .. })
        ));
        let bad_options = Options {
            left_out_variance: -1.0,
            ..options.clone()
        };
        assert!(matches!(
            assess(
                &formula,
                &[normal("a", 1.0, 1.0), normal("b", 1.0, 1.0)],
                &bad_options
            ),
            Err(SecondOrderError::InvalidOptions { .. })
        ));
        let many: Vec<Input> = (0..=MAX_INPUTS)
            .map(|i| normal(&format!("x{i}"), 1.0, 1.0))
            .collect();
        assert!(matches!(
            assess(&formula, &many, &options),
            Err(SecondOrderError::TooManyInputs { .. })
        ));
    }

    #[test]
    fn a_negative_second_order_variance_has_no_standard_uncertainty() {
        let numbers = numbers_of("sin(x)", &[normal("x", 0.0, 2.0)]);
        assert!(close(numbers.first_order_variance, 4.0, 1.0e-15));
        assert!(close(numbers.variance, 4.0 - 16.0, 1.0e-14));
        assert_eq!(numbers.standard_uncertainty, None);
        assert_eq!(numbers.relative_increase, None);
        assert!(!numbers.is_significant());
    }

    #[test]
    fn mixed_derivatives_are_exact_where_differences_would_cancel() {
        let (u1, u2) = (1.0e-3, 2.0e-3);
        let numbers = numbers_of("a * b", &[normal("a", 1.0e8, u1), normal("b", -1.0e8, u2)]);
        assert_eq!(numbers.variance_increment, (u1 * u2) * (u1 * u2));
        assert_eq!(numbers.estimate_shift, 0.0);
        let (a, b) = (1.0e6, 1.0e6);
        let cubic = numbers_of("a ^ 2 * b", &[normal("a", a, u1), normal("b", b, u2)]);
        let expected = 2.0 * b * b * fourth(u1) + 6.0 * a * a * (u1 * u1) * (u2 * u2);
        assert!(close(cubic.variance_increment, expected, 1.0e-13));
    }

    #[test]
    fn the_significance_threshold_is_five_percent() {
        assert_eq!(SIGNIFICANCE_THRESHOLD, 0.05);
        assert!(!is_significant(0.05));
        assert!(is_significant(0.0500001));
        assert!(!is_significant(-0.5));
        assert!(!is_significant(0.0));
    }

    #[test]
    fn the_relative_increase_keeps_its_digits_when_it_is_small() {
        let numbers = numbers_of("a * b", &[normal("a", 1.0e4, 1.0), normal("b", 1.0e4, 1.0)]);
        let u_c2 = 2.0e8;
        let delta = 1.0;
        let expected = (1.0_f64 + delta / u_c2).sqrt() - 1.0;
        let by_series = delta / (2.0 * u_c2) - delta * delta / (8.0 * u_c2 * u_c2);
        assert!(close(
            numbers.relative_increase.unwrap(),
            by_series,
            1.0e-12
        ));
        assert!(relative(expected, by_series) < 1.0e-6);
    }

    #[test]
    fn a_chain_of_operators_as_long_as_the_limits_allow_does_not_exhaust_the_stack() {
        let mut built = T::Var("x".to_owned());
        for _ in 0..20_000 {
            built = T::Bin(
                BinaryOp::Add,
                Box::new(built),
                Box::new(T::Var("x".to_owned())),
            );
        }
        let chain: &'static T = Box::leak(Box::new(built));
        let outcome = std::thread::scope(|scope| {
            std::thread::Builder::new()
                .stack_size(128 * 1024)
                .spawn_scoped(scope, || {
                    assess(chain, &[normal("x", 1.0, 0.1)], &Options::default())
                })
                .unwrap()
                .join()
                .unwrap()
        });
        let numbers = *outcome.unwrap().second_order().unwrap();
        assert!(close(numbers.variance, 20_001.0 * 20_001.0 * 0.01, 1.0e-12));
    }

    #[derive(Debug)]
    struct Pi;

    impl OwnedNode for Pi {
        fn node_view(&self) -> NodeView<'_, &Pi> {
            NodeView::Call(Function::Pi, Vec::new())
        }
    }

    #[test]
    fn a_tree_that_is_not_the_engines_own_works_the_same() {
        let assessment = assess(&Pi, &[], &Options::default()).unwrap();
        assert_eq!(assessment.second_order().unwrap().variance, 0.0);
    }
}

#[derive(Debug)]
enum T {
    Num(f64),
    Var(String),
    Neg(Box<T>),
    Id(Box<T>),
    Bin(BinaryOp, Box<T>, Box<T>),
    Call(Function, Vec<T>),
}

impl OwnedNode for T {
    fn node_view(&self) -> NodeView<'_, &T> {
        match self {
            T::Num(value) => NodeView::Number(Number::Binary64(*value)),
            T::Var(name) => NodeView::Variable(name),
            T::Neg(argument) => NodeView::Negate(argument),
            T::Id(argument) => NodeView::Identity(argument),
            T::Bin(operator, left, right) => NodeView::Binary(*operator, left, right),
            T::Call(function, arguments) => NodeView::Call(*function, arguments.iter().collect()),
        }
    }
}

mod fuzzing {
    use super::*;

    pub(super) struct Rng(pub(super) u64);

    impl Rng {
        pub(super) fn next(&mut self) -> u64 {
            self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
            let mut z = self.0;
            z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
            z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
            z ^ (z >> 31)
        }

        pub(super) fn below(&mut self, bound: u64) -> u64 {
            self.next() % bound
        }

        pub(super) fn unit(&mut self) -> f64 {
            (self.next() >> 11) as f64 / 9_007_199_254_740_992.0
        }

        pub(super) fn value(&mut self) -> f64 {
            const SPECIAL: [f64; 22] = [
                0.0,
                -0.0,
                1.0,
                -1.0,
                0.5,
                2.0,
                1e-300,
                1e300,
                -1e300,
                5e-324,
                1e-10,
                1e10,
                1e154,
                1e155,
                3.14159,
                100.0,
                0.999999,
                1.000001,
                -0.5,
                700.0,
                1.5707963267948966,
                1e-5,
            ];
            if self.below(3) == 0 {
                SPECIAL[self.below(22) as usize]
            } else {
                let exponent = self.below(41) as i32 - 20;
                (self.unit() * 2.0 - 1.0) * binary64::pow(10.0, f64::from(exponent))
            }
        }
    }

    const FUNCTIONS: [(Function, usize); 19] = [
        (Function::Sqrt, 1),
        (Function::Abs, 1),
        (Function::Sin, 1),
        (Function::Cos, 1),
        (Function::Tan, 1),
        (Function::Asin, 1),
        (Function::Acos, 1),
        (Function::Atan, 1),
        (Function::Log, 1),
        (Function::Log10, 1),
        (Function::Exp, 1),
        (Function::Min, 2),
        (Function::Max, 3),
        (Function::Floor, 1),
        (Function::Ceil, 1),
        (Function::Round, 1),
        (Function::StudentTInverse2t, 2),
        (Function::IfZero, 3),
        (Function::Pi, 0),
    ];

    pub(super) fn tree(rng: &mut Rng, depth: u32, names: &[String]) -> T {
        if depth == 0 || rng.below(6) == 0 {
            return match rng.below(8) {
                0..=4 if !names.is_empty() => {
                    T::Var(names[rng.below(names.len() as u64) as usize].clone())
                }
                5 if rng.below(60) == 0 => T::Var("unknown".to_owned()),
                _ => T::Num(rng.value()),
            };
        }
        let child = |rng: &mut Rng| Box::new(tree(rng, depth - 1, names));
        match rng.below(10) {
            0 => T::Neg(child(rng)),
            1 => T::Id(child(rng)),
            2..=6 => {
                let operator = [
                    BinaryOp::Add,
                    BinaryOp::Subtract,
                    BinaryOp::Multiply,
                    BinaryOp::Divide,
                    BinaryOp::Power,
                ][rng.below(5) as usize];
                T::Bin(operator, child(rng), child(rng))
            }
            _ => {
                let (function, arity) = FUNCTIONS[rng.below(19) as usize];
                let count = match function {
                    Function::Min | Function::Max => 1 + rng.below(3) as usize,
                    _ if rng.below(80) == 0 => rng.below(4) as usize,
                    _ => arity,
                };
                T::Call(
                    function,
                    (0..count).map(|_| tree(rng, depth - 1, names)).collect(),
                )
            }
        }
    }

    #[derive(Debug, Default)]
    pub(super) struct Counts {
        pub(super) available: u64,
        pub(super) undefined: u64,
        pub(super) overflow: u64,
        pub(super) refused: u64,
        pub(super) precision: u64,
        pub(super) significant: u64,
        pub(super) near: u64,
    }

    pub(super) fn case(rng: &mut Rng, counts: &mut Counts) {
        let count = rng.below(9) as usize;
        let names: Vec<String> = (0..count).map(|i| format!("x{i}")).collect();
        let inputs: Vec<Input> = names
            .iter()
            .map(|name| Input {
                symbol: name.clone(),
                estimate: rng.value(),
                standard_uncertainty: match rng.below(6) {
                    0 => 0.0,
                    1 => 1e-300,
                    2 => 1e300,
                    _ => rng.unit() * binary64::pow(10.0, (rng.below(13) as f64) - 6.0),
                },
                kurtosis: [1.0, 3.0, 1.8, 1e6, 1.0 + rng.unit() * 9.0][rng.below(5) as usize],
                included: rng.below(5) != 0,
                estimate_bound: None,
                uncertainty_bound: None,
            })
            .collect();
        let depth = 1 + rng.below(6) as u32;
        let formula = tree(rng, depth, &names);
        let options = Options {
            work_limit: [0, 10, 1000, DEFAULT_WORK_LIMIT, u64::MAX][rng.below(5) as usize],
            left_out_variance: [0.0, 0.0, 1.0, 1e300, 1e-300][rng.below(5) as usize],
            ..Options::default()
        };
        match assess(&formula, &inputs, &options) {
            Err(SecondOrderError::WorkExceeded { needed, limit }) => {
                assert!(needed > limit);
                assert_eq!(limit, options.work_limit);
                counts.refused += 1;
            }
            Err(
                SecondOrderError::NonSmooth { .. }
                | SecondOrderError::UnknownSymbol { .. }
                | SecondOrderError::InvalidFormula { .. },
            ) => counts.refused += 1,
            Err(other) => panic!("unexpected error {other:?} for {formula:?} {inputs:?}"),
            Ok(assessment) => {
                assert!(assessment.work <= options.work_limit);
                let flagged: Vec<String> = inputs
                    .iter()
                    .filter(|i| !i.included)
                    .map(|i| i.symbol.clone())
                    .collect();
                assert_eq!(assessment.left_out, flagged);
                for symbol in &assessment.near_domain_edge {
                    assert!(inputs.iter().any(|i| &i.symbol == symbol && i.included));
                }
                if !assessment.near_domain_edge.is_empty() {
                    counts.near += 1;
                }
                match assessment.outcome {
                    Outcome::Unavailable(Reason::Undefined) => counts.undefined += 1,
                    Outcome::Unavailable(Reason::Overflow) => counts.overflow += 1,
                    Outcome::Unavailable(Reason::Precision) => {
                        counts.precision += 1;
                        assert!(assessment.computed.is_some());
                    }
                    Outcome::Available(numbers) => {
                        counts.available += 1;
                        for bound in numbers.bounds.all() {
                            assert!(bound.is_finite() && bound >= 0.0, "{numbers:?}");
                        }
                        for (value, bound) in [
                            (Some(numbers.estimate_shift), numbers.bounds.estimate_shift),
                            (Some(numbers.variance), numbers.bounds.variance),
                            (
                                numbers.standard_uncertainty,
                                numbers.bounds.standard_uncertainty,
                            ),
                            (numbers.relative_increase, numbers.bounds.relative_increase),
                        ] {
                            if let Some(value) = value {
                                let text = bounded_text(value, bound, SIGNIFICANT_DIGITS).unwrap();
                                assert!(!text.is_empty());
                            }
                        }
                        for value in [
                            numbers.estimate_shift,
                            numbers.first_order_variance,
                            numbers.variance_increment,
                            numbers.variance,
                        ] {
                            assert!(value.is_finite(), "{numbers:?} for {formula:?} {inputs:?}");
                        }
                        assert!(numbers.first_order_variance >= 0.0);
                        if let Some(u2) = numbers.standard_uncertainty {
                            assert!(u2.is_finite() && u2 >= 0.0 && numbers.variance >= 0.0);
                        } else {
                            assert!(numbers.variance < 0.0);
                            assert!(numbers.relative_increase.is_none());
                        }
                        if let Some(relative) = numbers.relative_increase {
                            assert!(relative.is_finite() && relative >= -1.0);
                            assert!(numbers.first_order_variance > 0.0);
                            if is_significant(relative) {
                                counts.significant += 1;
                            }
                        }
                        assert!(
                            numbers.estimate_shift.is_sign_positive()
                                || numbers.estimate_shift != 0.0
                        );
                    }
                }
            }
        }
    }

    pub(super) fn run(cases: u64, seed: u64) -> Counts {
        let mut rng = Rng(seed);
        let mut counts = Counts::default();
        for _ in 0..cases {
            case(&mut rng, &mut counts);
        }
        counts
    }
}

#[test]
fn a_fuzzer_over_generated_trees_and_inputs_smoke() {
    let counts = fuzzing::run(40_000, 7);
    eprintln!("{counts:?}");
    assert!(counts.available > 1000 && counts.undefined > 100 && counts.refused > 100);
}

#[test]
#[ignore = "10^6 cases: cargo test --release -- --ignored fuzz_million"]
fn fuzz_million() {
    let counts = fuzzing::run(1_000_000, 20_261_218);
    eprintln!("{counts:?}");
    assert!(counts.available > 10_000);
}

mod resolution {
    use super::*;
    use crate::second_order::resolution_text;

    #[test]
    fn a_figure_is_no_finer_than_its_quantum_then_six_digits() {
        // A tenth of the quantum, a half (ties to even), more than a half.
        assert_eq!(resolution_text(1.0e-13, -12, 6).as_deref(), Some("0"));
        assert_eq!(resolution_text(0.5e-12, -12, 6).as_deref(), Some("0"));
        assert_eq!(resolution_text(1.5e-12, -12, 6).as_deref(), Some("2E-12"));
        assert_eq!(resolution_text(2.5, 0, 6).as_deref(), Some("2"));
        assert_eq!(resolution_text(-2.5, 0, 6).as_deref(), Some("-2"));
        assert_eq!(resolution_text(-0.7e-12, -12, 6).as_deref(), Some("-1E-12"));
        // Above the quantum the six digits decide.
        assert_eq!(
            resolution_text(0.224745123, -12, 6).as_deref(),
            Some("0.224745")
        );
        assert_eq!(resolution_text(1.97911e-8, 5, 6).as_deref(), Some("0"));
        // Zero, of either sign.
        assert_eq!(resolution_text(0.0, -12, 6).as_deref(), Some("0"));
        assert_eq!(resolution_text(-0.0, -12, 6).as_deref(), Some("0"));
        assert_eq!(resolution_text(f64::NAN, -12, 6), None);
    }

    #[test]
    fn the_quantum_is_the_power_of_ten_at_or_above_the_bound() {
        assert_eq!(quantum_at_or_above(1.0), Some(0));
        assert_eq!(quantum_at_or_above(10.0), Some(1));
        assert_eq!(quantum_at_or_above(10.000000000000002), Some(2));
        assert_eq!(quantum_at_or_above(9.999999999999998), Some(1));
        // 0.1 is a little above a tenth, so its power of ten is 10^0.
        assert_eq!(quantum_at_or_above(0.1), Some(0));
        assert_eq!(quantum_at_or_above(0.09999999999999999), Some(-1));
        assert_eq!(quantum_at_or_above(3.0e-17), Some(-16));
        assert_eq!(quantum_at_or_above(5e-324), Some(-323));
        assert_eq!(quantum_at_or_above(0.0), None);
        assert_eq!(quantum_at_or_above(f64::INFINITY), None);
    }

    #[test]
    fn a_figure_is_written_through_its_bound() {
        // A bound of zero: six digits.
        assert_eq!(
            bounded_text(0.123456789, 0.0, 6).as_deref(),
            Some("0.123457")
        );
        // A bound far below the sixth digit changes nothing.
        assert_eq!(
            bounded_text(0.123456789, 1e-15, 6).as_deref(),
            Some("0.123457")
        );
        // A bound of 3e-5: no finer than 1e-4.
        assert_eq!(
            bounded_text(0.123456789, 3e-5, 6).as_deref(),
            Some("0.1235")
        );
        assert_eq!(
            bounded_text(-0.123456789, 3e-5, 6).as_deref(),
            Some("-0.1235")
        );
        // No larger than its bound: zero.
        assert_eq!(bounded_text(2e-5, 3e-5, 6).as_deref(), Some("0"));
        assert_eq!(bounded_text(-3e-5, 3e-5, 6).as_deref(), Some("0"));
        // Above its bound but below half the quantum: zero too.
        assert_eq!(bounded_text(4e-5, 3e-5, 6).as_deref(), Some("0"));
        assert_eq!(bounded_text(6e-5, 3e-5, 6).as_deref(), Some("0.0001"));
        // Large figures, large bounds.
        assert_eq!(
            bounded_text(1.5368e53, 2.0e40, 6).as_deref(),
            Some("1.5368E+53")
        );
        assert_eq!(
            bounded_text(123456789.0, 2.0e3, 6).as_deref(),
            Some("123460000")
        );
        assert_eq!(bounded_text(1.0, f64::INFINITY, 6), None);
        assert_eq!(bounded_text(1.0, -1.0, 6), None);
    }

    #[test]
    fn every_row_of_the_table_against_python_decimal() {
        let mut rows = 0;
        for line in include_str!("tables/resolution.tsv").lines() {
            let mut fields = line.split('\t');
            let value = float(fields.next().unwrap());
            let quantum: i64 = fields.next().unwrap().parse().unwrap();
            let expected = fields.next().unwrap();
            assert_eq!(
                resolution_text(value, quantum, 6).as_deref(),
                Some(expected),
                "{value:e} at 1e{quantum}"
            );
            rows += 1;
        }
        assert!(rows > 1000);
    }
}

/// The certificates of the exact layer: a call is proved once per argument
/// and computed value, and a power's exponent is part of its argument, so
/// that 2^2 = 4 (exact, its bound 10^-33 of the value) and a wrong 2^3 = 4
/// (off by 4) are two calls with their own bounds.
#[test]
fn a_certificate_belongs_to_its_whole_argument() {
    let mut work = crate::real::Work::new(crate::real::DEFAULT_WORK_LIMIT);
    let mut certificates = ExactCertificates::new(&mut work);
    let exact = certificates
        .error(Certified::Pow, [2.0, 2.0], 4.0)
        .unwrap_or(f64::INFINITY);
    assert!(exact <= 1.0e-32, "{exact}");
    assert_eq!(
        certificates.error(Certified::Pow, [2.0, 2.0], 4.0).ok(),
        Some(exact)
    );
    assert_eq!(certificates.count(), 1);
    let wrong = certificates
        .error(Certified::Pow, [2.0, 3.0], 4.0)
        .unwrap_or(0.0);
    assert!(wrong >= 4.0, "{wrong}");
    assert_eq!(certificates.count(), 2);
}

/// Every error of the second-order layer is written in words that name
/// what went wrong, with its parameters; a Monte Carlo layer's error is
/// carried as it is written.
#[test]
fn every_error_is_written_in_words() {
    use crate::mc::McError;
    use crate::second_order::error::SecondOrderError;
    let cases = [
        (
            SecondOrderError::Formula(McError::LiteralOverflow),
            "binary64",
        ),
        (SecondOrderError::UnknownSymbol { name: "q".into() }, "q"),
        (SecondOrderError::DuplicateSymbol { name: "q".into() }, "q"),
        (
            SecondOrderError::InvalidInput {
                symbol: "x".into(),
                reason: "variance",
            },
            "variance",
        ),
        (
            SecondOrderError::InvalidOptions { reason: "limit" },
            "limit",
        ),
        (
            SecondOrderError::TooManyInputs {
                count: 300,
                maximum: 256,
            },
            "256",
        ),
        (
            SecondOrderError::InvalidFormula { reason: "arity" },
            "arity",
        ),
        (SecondOrderError::LiteralOverflow, "binary64"),
        (SecondOrderError::NonSmooth { function: "abs" }, "abs"),
        (
            SecondOrderError::WorkExceeded {
                needed: 9,
                limit: 8,
            },
            "9",
        ),
        (SecondOrderError::BudgetSpent, "budget"),
        (SecondOrderError::Internal { what: "defect" }, "defect"),
    ];
    for (error, word) in cases {
        let text = error.to_string();
        assert!(text.contains(word), "{error:?}: {text}");
        let source: &dyn std::error::Error = &error;
        assert!(source.source().is_none());
    }
    assert_eq!(
        SecondOrderError::from(McError::LiteralOverflow),
        SecondOrderError::Formula(McError::LiteralOverflow)
    );
}
