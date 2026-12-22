//! The formula layer's tree read by the binary64 layers through
//! `tree::FormulaTree`: a Monte Carlo model and a second-order
//! assessment built on a `Formula` this parser produced. Run under
//! every layer.
//!
//! For each formula: a Monte Carlo trial at zero-width inputs (so the trial
//! is the model at its estimates) and the compiled program at the estimates
//! agree with the RN34 value of the exact evaluator to 1e-12 relative; the
//! second-order assessment's first-order variance agrees with
//! `Σ (c_i u_i)²` from the exact sensitivities to 1e-12 relative, the
//! quantities inside non-smooth functions being left out of both.

use std::collections::BTreeMap;

use crate::binary64::from_decimal_text;
use crate::formula::{Formula, FormulaLimits};
use crate::mc::{Distribution, InputSpec, McModel};
use crate::real::{Exact, Work, to_text};
use crate::second_order::{self, Input, Options};

use super::support::{TableQuantiles, exact};

fn to_f64(x: &Exact) -> f64 {
    from_decimal_text(&to_text(x, &mut Work::default()).unwrap())
}

fn relative(a: f64, b: f64) -> f64 {
    if a == b {
        return 0.0;
    }
    (a - b).abs() / crate::binary64::max(a.abs(), b.abs())
}

#[test]
fn monte_carlo_and_second_order_read_the_formula_layers_tree() {
    let values = [
        ("a", "1.7"),
        ("b", "0.62"),
        ("g", "9.80665"),
        ("h", "1.25"),
        ("m", "0.375"),
    ];
    let formulas = [
        "m * g * h",
        "(a + b) / (a - b)",
        "sqrt(a^2 + b^2)",
        "exp(-a * b) + log(a)",
        "log10(a / b) * 20",
        "sin(a) * cos(b) + tan(a / 4)",
        "asin(b / 4) + acos(b) + atan(a * b)",
        "a ^ 2.5 + b ^ -1 + b ^ a",
        "pi() * a^2 * b",
        "student_t_inverse_2t(0.05, 10) * a * b",
        "if_zero(b - 0.62, a * 2, 1 / 0) + b",
        "-a^2 + abs(b - 3) * min(a, b, 2) + round(b) - floor(a) + ceil(b)",
        "(a*b - 1)^3 / (1 + a)^2 + 1e-3 * .5",
    ];
    let quantiles = TableQuantiles::standard();
    for source in formulas {
        let formula = Formula::parse(source, &FormulaLimits::DEFAULT).unwrap();
        let symbols: Vec<&str> = formula.variables().collect();
        let exact_values: BTreeMap<String, Exact> = values
            .iter()
            .filter(|(name, _)| symbols.contains(name))
            .map(|(name, text)| ((*name).to_owned(), exact(text)))
            .collect();
        let estimate =
            |name: &str| from_decimal_text(values.iter().find(|(n, _)| *n == name).unwrap().1);
        let inside: Vec<&str> = formula
            .non_smooth()
            .symbols
            .iter()
            .map(String::as_str)
            .collect();
        let wanted: Vec<&str> = symbols
            .iter()
            .copied()
            .filter(|s| !inside.contains(s))
            .collect();
        let exact_result = formula
            .differentiate(&exact_values, &wanted, &quantiles, &mut Work::default())
            .unwrap_or_else(|e| panic!("{source}: {e}"));
        let value = to_f64(&exact_result.value);

        // Monte Carlo: the compiled program and one trial at zero width.
        let inputs: Vec<InputSpec> = symbols
            .iter()
            .map(|s| InputSpec::Independent {
                symbol: (*s).to_owned(),
                distribution: Distribution::Gaussian {
                    mean: estimate(s),
                    standard_deviation: 0.0,
                },
            })
            .collect();
        let model = McModel::new(&formula, &inputs).unwrap_or_else(|e| panic!("{source}: {e}"));
        let at_estimates: Vec<f64> = symbols.iter().map(|s| estimate(s)).collect();
        let program_value = model.program().evaluate(&at_estimates).unwrap();
        let mut workspace = model.workspace();
        let trial_value = model.trial(20_261_218, 0, &mut workspace).unwrap();
        assert!(
            relative(program_value, value) <= 1e-12,
            "{source}: {program_value} against {value}"
        );
        assert!(
            relative(trial_value, value) <= 1e-12,
            "{source}: {trial_value} against {value}"
        );

        // Second order: u_c² of the included quantities from both sides.
        let uncertainty = |s: &str| estimate(s) * 0.01;
        let second_inputs: Vec<Input> = symbols
            .iter()
            .map(|s| {
                let input = Input::normal(s, estimate(s), uncertainty(s));
                if inside.contains(s) {
                    input.left_out()
                } else {
                    input
                }
            })
            .collect();
        let mut work = Work::new(crate::real::DEFAULT_WORK_LIMIT);
        let assessment = second_order::assess(
            &formula,
            &second_inputs,
            &Options::default(),
            &mut second_order::ExactCertificates::new(&mut work),
        )
        .unwrap_or_else(|e| panic!("{source}: {e}"));
        let numbers = assessment
            .second_order()
            .unwrap_or_else(|| panic!("{source}: {assessment:?}"));
        let first_order: f64 = exact_result
            .sensitivities
            .iter()
            .map(|(name, c)| {
                let term = to_f64(c) * uncertainty(name);
                term * term
            })
            .sum();
        assert!(
            relative(numbers.first_order_variance, first_order) <= 1e-12,
            "{source}: {} against {first_order}",
            numbers.first_order_variance
        );
        assert_eq!(assessment.left_out.len(), inside.len(), "{source}");
    }
}
