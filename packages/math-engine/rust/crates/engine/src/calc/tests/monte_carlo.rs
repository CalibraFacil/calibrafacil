//! Monte Carlo end to end: the worked examples of JCGM 101 clause 9 as
//! requests, against the mc layer run directly with the same model, seed and
//! options; the published numbers; a run repeated gives the same bytes; the
//! seed derived from the input fingerprint.

use crate::calc::{BUILD, Engine, derived_seed};
use crate::formula::{Formula, FormulaLimits};
use crate::mc::{
    Distribution, DomainPolicy, GumInterval, InputSpec, IntervalKind, McModel, McOptions, McReport,
    Probability, Procedure, ValidationRequest,
};
use crate::protocol::handle;
use crate::second_order::six_significant_digits;

/// The text of member `name` inside the member `within` of a response.
fn member<'a>(response: &'a str, within: &str, name: &str) -> Option<&'a str> {
    let start = response.find(&format!(r#""{within}":"#))?;
    let rest = response.get(start..)?;
    let key = format!(r#""{name}":""#);
    let at = rest.find(&key)?;
    let value = rest.get(at + key.len()..)?;
    value.get(..value.find('"')?)
}

fn six(value: f64) -> String {
    six_significant_digits(value).unwrap()
}

fn gaussian(symbol: &str, mean: f64, sd: f64) -> InputSpec {
    InputSpec::Independent {
        symbol: symbol.to_owned(),
        distribution: Distribution::Gaussian {
            mean,
            standard_deviation: sd,
        },
    }
}

fn rectangular(symbol: &str, lower: f64, upper: f64) -> InputSpec {
    InputSpec::Independent {
        symbol: symbol.to_owned(),
        distribution: Distribution::Rectangular { lower, upper },
    }
}

/// The run the engine makes for a fixed number of trials, made directly.
fn direct(
    formula: &str,
    inputs: &[InputSpec],
    seed: u64,
    trials: u64,
    gum: GumInterval,
) -> McReport {
    let formula = Formula::parse(formula, &FormulaLimits::DEFAULT).unwrap();
    let model = McModel::new(&formula, inputs).unwrap();
    model
        .run(&McOptions {
            seed,
            coverage_probability: Probability::new(95, 100).unwrap(),
            procedure: Procedure::Fixed { trials },
            domain_policy: DomainPolicy::DiscardUndefined,
            validation: Some(ValidationRequest {
                ndig: 2,
                interval: IntervalKind::ProbabilisticallySymmetric,
                gum: Some(gum),
                second_order: None,
            }),
        })
        .unwrap()
}

fn number(response: &str, name: &str) -> f64 {
    let key = format!(r#""{name}":""#);
    let at = response.find(&key).unwrap() + key.len();
    let rest = &response[at..];
    rest[..rest.find('"').unwrap()].parse().unwrap()
}

/// The response's Monte Carlo numbers are the mc layer's, to the digit.
fn assert_same(response: &str, report: &McReport) {
    let mc = "monteCarlo";
    assert_eq!(
        member(response, mc, "trials"),
        Some(report.trials.to_string().as_str())
    );
    assert_eq!(
        member(response, mc, "seed"),
        Some(report.seed.to_string().as_str())
    );
    assert_eq!(
        member(response, mc, "mean").map(str::to_owned),
        report.mean.map(six)
    );
    assert_eq!(
        member(response, mc, "standardDeviation").map(str::to_owned),
        report.standard_uncertainty.map(six)
    );
    assert_eq!(
        member(response, mc, "median"),
        Some(six(report.median).as_str())
    );
    for (within, interval) in [
        ("symmetricInterval", report.symmetric),
        ("shortestInterval", report.shortest),
    ] {
        assert_eq!(
            member(response, within, "low"),
            Some(six(interval.low).as_str())
        );
        assert_eq!(
            member(response, within, "high"),
            Some(six(interval.high).as_str())
        );
    }
    assert_eq!(
        member(response, mc, "skewness").map(str::to_owned),
        report.skewness.map(six)
    );
    assert_eq!(
        member(response, mc, "excessKurtosis").map(str::to_owned),
        report.excess_kurtosis.map(six)
    );
    let gum = report.validation.unwrap().gum.unwrap();
    assert_eq!(
        member(response, "againstGum", "dLow"),
        Some(six(gum.d_low).as_str())
    );
    assert_eq!(
        member(response, "againstGum", "dHigh"),
        Some(six(gum.d_high).as_str())
    );
    assert_eq!(
        member(response, "againstGum", "delta"),
        Some(six(gum.delta).as_str())
    );
    assert_eq!(
        member(response, "againstGum", "standardErrorLow"),
        Some(six(gum.standard_error_low).as_str())
    );
    assert_eq!(
        member(response, "againstGum", "standardErrorHigh"),
        Some(six(gum.standard_error_high).as_str())
    );
    let verdict = format!(r#""verdict":"{}""#, gum.verdict.as_str());
    let against = &response[response.find(r#""againstGum""#).unwrap()..];
    assert!(against.contains(&verdict));
}

fn standard_quantity(symbol: &str, estimate: &str, u: &str) -> String {
    format!(
        r#""{symbol}":{{"estimate":"{estimate}","uncertainty":{{"kind":"standard","standardUncertainty":"{u}"}}}}"#
    )
}

fn run(options: &str, formula: &str, quantities: &[String], rest: &str) -> String {
    let request = format!(
        r#"{{"op":"model.evaluate","options":{{"monteCarlo":{options}}},"input":{{"formula":"{formula}","quantities":{{{}}}{rest},"coverageProbability":0.95,"degreesOfFreedomRule":"fractional"}}}}"#,
        quantities.join(",")
    );
    handle(request.as_bytes(), &Engine::new(), &BUILD)
}

const TRIALS: u64 = 200_000;

#[test]
fn table_2_four_gaussian_inputs() {
    let quantities: Vec<String> = (1..=4)
        .map(|i| standard_quantity(&format!("X{i}"), "0", "1"))
        .collect();
    let response = run(
        &format!(r#"{{"kind":"fixed","trials":{TRIALS},"seed":2026}}"#),
        "X1 + X2 + X3 + X4",
        &quantities,
        "",
    );
    let inputs: Vec<InputSpec> = (1..=4)
        .map(|i| gaussian(&format!("X{i}"), 0.0, 1.0))
        .collect();
    let gum = GumInterval::new(0.0, number(&response, "expandedUncertainty"));
    let report = direct("X1 + X2 + X3 + X4", &inputs, 2026, TRIALS, gum);
    assert_same(&response, &report);
    // JCGM 101 Table 2: y = 0, u(y) = 2, [−3.92, 3.92] (adaptive Monte Carlo
    // 0.00, 2.00, [−3.94, 3.92]); at 2·10^5 trials the sampling error of u(y)
    // is about 0.003 and of an endpoint about 0.015.
    assert!(report.mean.unwrap().abs() < 0.02);
    assert!((report.standard_uncertainty.unwrap() - 2.0).abs() < 0.01);
    assert!((report.shortest.low + 3.92).abs() < 0.05);
    assert!((report.shortest.high - 3.92).abs() < 0.05);
    assert!(response.contains(r#""verdict":"validated""#));
    assert_eq!(
        response,
        run(
            &format!(r#"{{"kind":"fixed","trials":{TRIALS},"seed":2026}}"#),
            "X1 + X2 + X3 + X4",
            &quantities,
            "",
        )
    );
}

#[test]
fn table_3_four_rectangular_inputs() {
    let root3 = "1.732050807568877293527446341505872";
    let quantities: Vec<String> = (1..=4)
        .map(|i| {
            format!(r#""X{i}":{{"estimate":"0","uncertainty":{{"kind":"rectangular","halfWidth":"{root3}"}}}}"#)
        })
        .collect();
    let response = run(
        &format!(r#"{{"kind":"fixed","trials":{TRIALS},"seed":3}}"#),
        "X1 + X2 + X3 + X4",
        &quantities,
        "",
    );
    let a: f64 = root3.parse().unwrap();
    let inputs: Vec<InputSpec> = (1..=4)
        .map(|i| rectangular(&format!("X{i}"), -a, a))
        .collect();
    let gum = GumInterval::new(0.0, number(&response, "expandedUncertainty"));
    let report = direct("X1 + X2 + X3 + X4", &inputs, 3, TRIALS, gum);
    assert_same(&response, &report);
    // JCGM 101 Table 3: u(y) = 2, the shortest interval [−3.88, 3.88].
    assert!((report.standard_uncertainty.unwrap() - 2.0).abs() < 0.01);
    assert!((report.shortest.high - 3.88).abs() < 0.05);
}

#[test]
fn table_6_mass_calibration() {
    let formula = "(mR + dmR) * (1 + (rhoa - 1.2) * (1 / rhoW - 1 / rhoR)) - 100000";
    let quantities = vec![
        standard_quantity("mR", "100000.000", "0.050"),
        standard_quantity("dmR", "1.234", "0.020"),
        r#""rhoa":{"estimate":"1.20","uncertainty":{"kind":"rectangular","halfWidth":"0.10"}}"#
            .to_owned(),
        r#""rhoW":{"estimate":"8000","uncertainty":{"kind":"rectangular","halfWidth":"1000"}}"#
            .to_owned(),
        r#""rhoR":{"estimate":"8000","uncertainty":{"kind":"rectangular","halfWidth":"50"}}"#
            .to_owned(),
    ];
    let response = run(
        &format!(r#"{{"kind":"fixed","trials":{TRIALS},"seed":6}}"#),
        formula,
        &quantities,
        "",
    );
    // Budget order is the UTF-16 order of the symbols, and so the streams.
    let inputs = vec![
        gaussian("dmR", 1.234, 0.020),
        gaussian("mR", 100_000.0, 0.050),
        rectangular("rhoR", 7950.0, 8050.0),
        rectangular("rhoW", 7000.0, 9000.0),
        rectangular("rhoa", 1.10, 1.30),
    ];
    let gum = GumInterval::new(
        number(&response, "value"),
        number(&response, "expandedUncertainty"),
    );
    let report = direct(formula, &inputs, 6, TRIALS, gum);
    assert_same(&response, &report);
    // JCGM 101 Table 6 (in mg, δm = m − 100 000 g): MCM 1.2340, u 0.0754,
    // shortest interval [1.0834, 1.3825]; GUF1 1.2340, 0.0539, [1.1285, 1.3395].
    assert_eq!(member(&response, "result", "value"), Some("1.234"));
    // The output is nearly symmetric with a flat top, so where its shortest
    // interval lies is not settled to 10^-3 even by 2·10^6 trials (seeds 6
    // and 7 give 1.0858 and 1.0842 for the low end); the probabilistically
    // symmetric one is, and is within 10^-3 of the published interval.
    assert!((report.standard_uncertainty.unwrap() - 0.0754).abs() < 0.0005);
    assert!((report.symmetric.low - 1.0834).abs() < 0.002);
    assert!((report.symmetric.high - 1.3825).abs() < 0.002);
    assert!((report.shortest.low - 1.0834).abs() < 0.004);
    assert!((report.shortest.high - 1.3825).abs() < 0.004);
    // The GUM interval is far from the run's (JCGM 101 9.3.2.5: GUF1 is not
    // validated); the second-order one (u = 0.0750, the GUM's own GUF2) is
    // within a few 10^-3, which validates it at one significant digit of u
    // (δ = 0.005) and not at the two of a fixed run here (δ = 0.0005).
    assert!(response.contains(r#""againstGum":{"#));
    assert!(response.contains(r#""code":"DIAG_MONTE_CARLO_NOT_VALIDATED""#));
    assert_eq!(
        member(&response, "secondOrder", "standardUncertainty"),
        Some("0.0749635")
    );
    let d_low: f64 = member(&response, "againstSecondOrder", "dLow")
        .unwrap()
        .parse()
        .unwrap();
    let d_high: f64 = member(&response, "againstSecondOrder", "dHigh")
        .unwrap()
        .parse()
        .unwrap();
    assert!(d_low < 0.005 && d_high < 0.005, "{d_low} {d_high}");
    let d_gum: f64 = member(&response, "againstGum", "dLow")
        .unwrap()
        .parse()
        .unwrap();
    assert!(d_gum > 0.03);
}

#[test]
fn table_9_comparison_loss_with_correlated_inputs() {
    let formula = "x1^2 + x2^2";
    let quantities = vec![
        standard_quantity("x1", "0.010", "0.005"),
        standard_quantity("x2", "0", "0.005"),
    ];
    let relationship =
        r#","relationships":[{"kind":"correlation","between":["x1","x2"],"value":"0.9"}]"#;
    let response = run(
        &format!(r#"{{"kind":"fixed","trials":{TRIALS},"seed":9}}"#),
        formula,
        &quantities,
        relationship,
    );
    // The correlated pair is one multivariate Gaussian input, at stream 0.
    let u2 = 0.005_f64 * 0.005;
    let inputs = vec![InputSpec::JointGaussian {
        symbols: vec!["x1".to_owned(), "x2".to_owned()],
        means: vec![0.01, 0.0],
        covariance: vec![u2, 0.9 * u2, 0.9 * u2, u2],
    }];
    let gum = GumInterval::new(
        number(&response, "value"),
        number(&response, "expandedUncertainty"),
    );
    let report = direct(formula, &inputs, 9, TRIALS, gum);
    assert_same(&response, &report);
    // JCGM 101 Table 9, x1 = 0.010, r = 0.9 (in 10^-6): analytical δy 150,
    // u(δy) 121; MCM 150 and 121. JCGM 101 (9.4.3.1.1) applies no
    // higher-order terms here, "no counterpart being provided in the GUM";
    // contract 1.3 makes the assessment for jointly normal inputs (SPEC 6),
    // and for this quadratic model (third derivatives zero) it is the
    // analytical result itself: y₂ − y = tr(V) = 5·10⁻⁵, u₂² = 4 x1² u² +
    // 2 tr(V²) = 1.4525·10⁻⁸ (mpmath).
    assert!(response.contains(r#""code":"DIAG_SECOND_ORDER_CORRELATED_INPUTS""#));
    assert!(response.contains(r#""againstSecondOrder""#));
    assert_eq!(
        member(&response, "secondOrder", "estimateShift"),
        Some("0.00005")
    );
    assert_eq!(
        member(&response, "secondOrder", "variance"),
        Some("1.4525E-8")
    );
    assert_eq!(
        member(&response, "secondOrder", "standardUncertainty"),
        Some("0.00012052")
    );
    assert!((report.mean.unwrap() - 150e-6).abs() < 2e-6);
}

#[test]
fn the_seed_is_derived_from_the_input_fingerprint_and_reproduces_the_run() {
    let quantities = [standard_quantity("a", "1", "0.1")];
    let derived = run(r#"{"kind":"fixed","trials":1000}"#, "a^2", &quantities, "");
    let fingerprint = {
        let key = r#""inputFingerprint":""#;
        let at = derived.find(key).unwrap() + key.len();
        &derived[at..at + 64]
    };
    let seed = derived_seed(fingerprint).unwrap();
    assert_eq!(seed, u64::from_str_radix(&fingerprint[..16], 16).unwrap());
    assert_eq!(
        member(&derived, "monteCarlo", "seed"),
        Some(seed.to_string().as_str())
    );
    let given = run(
        &format!(r#"{{"kind":"fixed","trials":1000,"seed":{seed}}}"#),
        "a^2",
        &quantities,
        "",
    );
    let summary = |response: &str| {
        let start = response.find(r#""monteCarlo""#).unwrap();
        let end = response.find(r#""diagnostics""#).unwrap();
        response[start..end].to_owned()
    };
    assert_eq!(summary(&derived), summary(&given));
}

#[test]
fn an_adaptive_run_stabilizes_and_reports_it() {
    let quantities: Vec<String> = (1..=4)
        .map(|i| standard_quantity(&format!("X{i}"), "0", "1"))
        .collect();
    let response = run(
        r#"{"kind":"adaptive","significantDigits":2,"maxTrials":1000000,"seed":11}"#,
        "X1 + X2 + X3 + X4",
        &quantities,
        "",
    );
    assert!(response.contains(r#""stabilized":true"#), "{response}");
    assert!(!response.contains("DIAG_MONTE_CARLO_NOT_STABILIZED"));
}

#[test]
fn a_run_that_costs_more_than_the_limit_is_refused_before_the_first_draw() {
    let quantities: Vec<String> = (1..=4)
        .map(|i| standard_quantity(&format!("X{i}"), "0", "1"))
        .collect();
    let formula = "X1 + X2 + X3 + X4";
    let compiled = Formula::parse(formula, &FormulaLimits::DEFAULT).unwrap();
    let inputs: Vec<InputSpec> = (1..=4)
        .map(|i| gaussian(&format!("X{i}"), 0.0, 1.0))
        .collect();
    let model = McModel::new(&compiled, &inputs).unwrap();
    let most = model.trials_within(crate::mc::cost::WORK_LIMIT);
    assert_eq!(model.trial_cost(), 33 + 4 * 23 + 3);
    assert_eq!(most, 500_000_000 / 128);
    // A stated cap the limit cannot afford is refused, with the most it can.
    let response = run(
        r#"{"kind":"adaptive","significantDigits":2,"maxTrials":10000000}"#,
        formula,
        &quantities,
        "",
    );
    assert!(
        response.contains(&format!(
            r#""code":"ERR_WORK_EXCEEDED","path":"options.monteCarlo","params":{{"maximumTrials":"{most}"}}"#
        )),
        "{response}"
    );
    // No stated cap: the model's own, which the report states.
    let own = run(
        r#"{"kind":"adaptive","significantDigits":4,"seed":2}"#,
        formula,
        &quantities,
        "",
    );
    assert!(own.contains(&format!(r#""trialCap":"{most}""#)), "{own}");
    // A stated cap within the limit holds as stated.
    let stated = run(
        r#"{"kind":"adaptive","significantDigits":1,"maxTrials":200000,"seed":2}"#,
        formula,
        &quantities,
        "",
    );
    assert!(stated.contains(r#""trialCap":"200000""#), "{stated}");
    let at_most = run(
        &format!(r#"{{"kind":"fixed","trials":{most},"seed":1}}"#),
        formula,
        &quantities,
        "",
    );
    assert!(at_most.starts_with(r#"{"ok":true"#), "{at_most}");
    let beyond = run(
        &format!(r#"{{"kind":"fixed","trials":{},"seed":1}}"#, most + 1),
        formula,
        &quantities,
        "",
    );
    assert!(beyond.contains(r#""code":"ERR_WORK_EXCEEDED""#), "{beyond}");
}

#[test]
fn without_a_stated_cap_a_run_has_the_models_own_and_a_model_too_dear_for_ten_batches_is_refused() {
    let cheap = run(
        r#"{"kind":"adaptive","significantDigits":1,"seed":2}"#,
        "a",
        &[standard_quantity("a", "1", "0.1")],
        "",
    );
    // `a`: 33 + 23 = 56 units a trial, 8 928 571 trials allowed.
    assert!(cheap.contains(r#""trialCap":"8928571""#), "{cheap}");
    // 256 inputs and a long formula: the limit allows fewer trials than the
    // ten first batches of 10 000.
    let quantities: Vec<String> = (0..256)
        .map(|i| standard_quantity(&format!("q{i:03}"), "1.5", "0.01"))
        .collect();
    let formula = (0..256)
        .map(|i| format!("exp(q{i:03})"))
        .collect::<Vec<_>>()
        .join("+");
    let request = format!(
        r#"{{"op":"model.evaluate","options":{{"secondOrder":false,"formulaLimits":{{"maxExpressionLength":20000,"maxAstNodes":10000,"maxAstDepth":512}},"monteCarlo":{{"kind":"adaptive","significantDigits":1}}}},"input":{{"formula":"{formula}","quantities":{{{}}},"coverageProbability":0.95,"degreesOfFreedomRule":"fractional"}}}}"#,
        quantities.join(",")
    );
    let dear = handle(request.as_bytes(), &Engine::new(), &BUILD);
    assert!(
        dear.contains(
            r#""code":"ERR_WORK_EXCEEDED","path":"options.monteCarlo","params":{"maximumTrials":""#
        ),
        "{dear}"
    );
}

#[test]
fn a_model_that_fixes_k_is_validated_at_the_runs_own_probability() {
    let quantities = [standard_quantity("a", "1", "0.1")];
    let request = |rest: &str| {
        format!(
            r#"{{"op":"model.evaluate","options":{{"monteCarlo":{{"kind":"fixed","trials":100000,"seed":3,"coverageProbability":"0.9545"}}}},"input":{{"formula":"a","quantities":{{{}}}{rest}}}}}"#,
            quantities.join(",")
        )
    };
    let response = handle(
        request(r#","coverageFactor":2"#).as_bytes(),
        &Engine::new(),
        &BUILD,
    );
    // k = 2 covers 95.45 % of a normal output: validated.
    assert!(response.contains(r#""againstGum":{"#), "{response}");
    let against = &response[response.find(r#""againstGum""#).unwrap()..];
    assert!(against.contains(r#""verdict":"validated""#), "{response}");
    // The same run at 99 % is not covered by k = 2.
    let wide = handle(
        request(r#","coverageFactor":2"#)
            .replace("0.9545", "0.99")
            .as_bytes(),
        &Engine::new(),
        &BUILD,
    );
    let against = &wide[wide.find(r#""againstGum""#).unwrap()..];
    assert!(against.contains(r#""verdict":"notValidated""#), "{wide}");
}

#[test]
fn a_quantity_the_formula_does_not_use_enters_the_run_as_its_linear_term() {
    // b has only an explicit sensitivity: its component is in the budget, and
    // the run samples a + 3·(B − 2), so that the GUM interval is validated.
    let quantities = [
        standard_quantity("a", "1", "0.1"),
        r#""b":{"estimate":"2","sensitivity":"3","uncertainty":{"kind":"standard","standardUncertainty":"0.2"}}"#.to_owned(),
    ];
    let response = run(
        r#"{"kind":"fixed","trials":200000,"seed":4}"#,
        "a",
        &quantities,
        "",
    );
    assert!(
        response.contains(r#""combinedVariance":"0.37""#),
        "{response}"
    );
    let sd: f64 = member(&response, "monteCarlo", "standardDeviation")
        .unwrap()
        .parse()
        .unwrap();
    assert!((sd - 0.37_f64.sqrt()).abs() < 0.005, "{sd}");
    // At 2·10^5 trials an endpoint's standard error (0.003) is more than half
    // of δ = 0.005, so the verdict cannot be more than inconclusive; without
    // the term (u(y) = 0.1 against u_c = 0.608) it would be notValidated.
    let against = &response[response.find(r#""againstGum""#).unwrap()..];
    assert!(
        against.contains(r#""verdict":"inconclusive""#),
        "{response}"
    );
    let formula_only = Formula::parse("a", &FormulaLimits::DEFAULT).unwrap();
    let model = McModel::new(
        &formula_only,
        &[gaussian("a", 1.0, 0.1), gaussian("b", 2.0, 0.2)],
    )
    .unwrap();
    assert!(!model.program().references(1));
}

#[test]
fn the_request_layer_states_the_mc_layers_constants() {
    use crate::protocol::limits::{MC_MIN_BATCH_TRIALS, MC_MINIMUM_BATCHES, MC_WORK_LIMIT};
    assert_eq!(MC_WORK_LIMIT, crate::mc::cost::WORK_LIMIT);
    assert_eq!(MC_MIN_BATCH_TRIALS, crate::mc::MIN_BATCH_TRIALS);
    assert_eq!(MC_MINIMUM_BATCHES, crate::mc::DEFAULT_MINIMUM_BATCHES);
}

fn bounded(symbol: &str, distribution: Distribution) -> InputSpec {
    InputSpec::Independent {
        symbol: symbol.to_owned(),
        distribution,
    }
}

/// Every source with bounds is sampled as its JCGM 101 distribution: the
/// response is the mc layer's run of that distribution to the digit, and
/// its standard deviation and excess kurtosis are the source's exact ones
/// within the sampling error of 10^5 trials (about 0.3 % of u and 0.02 of
/// the kurtosis).
#[test]
fn every_source_with_bounds_is_sampled_as_its_distribution() {
    const N: u64 = 100_000;
    let cases: [(&str, Distribution, f64, f64); 4] = [
        (
            r#"{"kind":"triangular","halfWidth":"1"}"#,
            Distribution::Triangular {
                lower: -1.0,
                upper: 1.0,
            },
            1.0 / 6.0,
            -0.6,
        ),
        (
            r#"{"kind":"uShaped","halfWidth":"1"}"#,
            Distribution::Arcsine {
                lower: -1.0,
                upper: 1.0,
            },
            0.5,
            -1.5,
        ),
        // GUM 4.3.9: u² = a²(1 + β²)/6 = 5/24; κ = 252/125.
        (
            r#"{"kind":"trapezoidal","halfWidth":"1","beta":"0.5"}"#,
            Distribution::Trapezoidal {
                lower: -1.0,
                upper: 1.0,
                beta: 0.5,
            },
            5.0 / 24.0,
            252.0 / 125.0 - 3.0,
        ),
        // JCGM 101 6.4.3.3: u² = a²/3 + d²/9 = 13/36; μ₄ = 121/400.
        (
            r#"{"kind":"curvilinearTrapezoid","halfWidth":"1","limitHalfWidth":"0.5"}"#,
            Distribution::CurvilinearTrapezoid {
                lower: -1.0,
                upper: 1.0,
                d: 0.5,
            },
            13.0 / 36.0,
            (121.0 / 400.0) / (169.0 / 1296.0) - 3.0,
        ),
    ];
    for (source, distribution, variance, excess) in cases {
        let quantity = format!(r#""X":{{"estimate":"0","uncertainty":{source}}}"#);
        let response = run(
            &format!(r#"{{"kind":"fixed","trials":{N},"seed":11}}"#),
            "X",
            &[quantity],
            "",
        );
        let gum = GumInterval::new(0.0, number(&response, "expandedUncertainty"));
        let report = direct("X", &[bounded("X", distribution)], 11, N, gum);
        assert_same(&response, &report);
        let u = report.standard_uncertainty.unwrap();
        assert!((u / variance.sqrt() - 1.0).abs() < 0.01, "{source}: {u}");
        let kurtosis = report.excess_kurtosis.unwrap();
        assert!((kurtosis - excess).abs() < 0.05, "{source}: {kurtosis}");
    }
}

/// A curvilinear trapezoid with d = a: the limits and d rounded to binary64
/// can break a + d ≤ b − d. At 9.9 ± 0.3 three units in the last place off
/// d restore it and the run is made; at 2.3 ± 0.1 four do not, and the run
/// is unavailable for precision.
#[test]
fn a_curvilinear_trapezoid_rounded_to_binary64_is_nudged_or_has_no_run() {
    let request = |x: &str, a: &str| {
        run(
            r#"{"kind":"fixed","trials":1000,"seed":5}"#,
            "X",
            &[format!(
                r#""X":{{"estimate":"{x}","uncertainty":{{"kind":"curvilinearTrapezoid","halfWidth":"{a}","limitHalfWidth":"{a}"}}}}"#
            )],
            "",
        )
    };
    let nudged = request("9.9", "0.3");
    assert!(
        member(&nudged, "monteCarlo", "standardDeviation").is_some(),
        "{nudged}"
    );
    let refused = request("2.3", "0.1");
    assert!(
        refused.contains(r#""code":"DIAG_MONTE_CARLO_UNAVAILABLE""#)
            && refused.contains(r#""reason":"precision""#),
        "{refused}"
    );
    assert!(member(&refused, "monteCarlo", "standardDeviation").is_none());
}
