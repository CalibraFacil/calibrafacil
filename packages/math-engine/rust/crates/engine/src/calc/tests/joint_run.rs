//! `model.evaluateJoint` in contract 1.4 (SPEC 4.4): each measurand's own
//! coverage and fingerprints, and the joint Monte Carlo run: a measurand's
//! run identical to its run alone, the sample covariance beside the exact
//! one, JCGM 102 9.2's additive model in its three cases, and the refusals.

use crate::calc::{BUILD, Engine};
use crate::protocol::handle;

fn call(request: &str) -> String {
    handle(request.as_bytes(), &Engine::new(), &BUILD)
}

fn json(text: &str) -> crate::protocol::tests::support::J {
    crate::protocol::tests::support::parse(text)
}

fn number(value: &crate::protocol::tests::support::J) -> f64 {
    value.str().unwrap().parse().unwrap()
}

/// JCGM 102 9.2: Y1 = X1 + X3, Y2 = X2 + X3, the Xi independent with zero
/// estimates; case 1 all standard Gaussian, case 2 X3 rectangular of unit
/// standard deviation, case 3 X3 rectangular of standard deviation three.
/// Tables 3 to 5 give u(y1) = u(y2) = 1.414 and r = 0.500 (cases 1, 2),
/// 3.162 and 0.900 (case 3), at 10⁶ trials. The exact covariance is U_y =
/// C U_x Cᵀ; the run's, within four of its standard errors of it.
#[test]
fn jcgm_102_9_2_the_additive_model() {
    let cases = [
        (
            r#"{"kind":"standard","standardUncertainty":"1"}"#,
            1.414,
            0.5,
            "2",
            "1",
        ),
        (
            r#"{"kind":"rectangular","halfWidth":"1.732050807568877293527446341505872"}"#,
            1.414,
            0.5,
            "2",
            "1",
        ),
        (
            r#"{"kind":"rectangular","halfWidth":"5.196152422706631880582339024517617"}"#,
            3.162,
            0.9,
            "10",
            "9",
        ),
    ];
    for (common, u, r, variance, covariance) in cases {
        let request = format!(
            r#"{{"op":"model.evaluateJoint","options":{{"secondOrder":false,"monteCarlo":{{"kind":"fixed","trials":1000000,"seed":102}}}},"input":{{"quantities":{{"x1":{{"estimate":0,"uncertainty":{{"kind":"standard","standardUncertainty":"1"}}}},"x2":{{"estimate":0,"uncertainty":{{"kind":"standard","standardUncertainty":"1"}}}},"x3":{{"estimate":0,"uncertainty":{common}}}}},"measurands":[{{"name":"y1","formula":"x1+x3"}},{{"name":"y2","formula":"x2+x3"}}],"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#
        );
        let response = json(&call(&request));
        let result = response.get("result").unwrap();
        let exact = result.get("covariance").unwrap();
        let exact_variance = number(exact.at(0).unwrap().at(0).unwrap());
        let exact_covariance = number(exact.at(0).unwrap().at(1).unwrap());
        assert!((exact_variance - variance.parse::<f64>().unwrap()).abs() < 1e-30);
        assert!((exact_covariance - covariance.parse::<f64>().unwrap()).abs() < 1e-30);
        let run = result.get("monteCarlo").unwrap();
        assert_eq!(run.get("trials").unwrap().str(), Some("1000000"));
        let sample = run.get("covariance").unwrap();
        let errors = run.get("covarianceStandardError").unwrap();
        let mut deviations = [0.0; 2];
        for (k, deviation) in deviations.iter_mut().enumerate() {
            let measurand = result.get("measurands").unwrap().at(k).unwrap();
            let own = measurand.get("monteCarlo").unwrap();
            *deviation = number(own.get("standardDeviation").unwrap());
            assert!((*deviation - u).abs() < 0.005, "u(y{k}) = {deviation}");
            assert!(number(own.get("mean").unwrap()).abs() < 0.01);
            let s = number(sample.at(k).unwrap().at(k).unwrap());
            let e = number(errors.at(k).unwrap().at(k).unwrap());
            assert!((s - exact_variance).abs() <= 4.0 * e, "{s} ± {e}");
        }
        let s01 = number(sample.at(0).unwrap().at(1).unwrap());
        let e01 = number(errors.at(0).unwrap().at(1).unwrap());
        assert!((s01 - exact_covariance).abs() <= 4.0 * e01, "{s01} ± {e01}");
        let correlation = s01 / (deviations[0] * deviations[1]);
        assert!((correlation - r).abs() < 0.003, "r = {correlation}");
    }
}

const TABLE: &str = r#""quantities":{"rs":{"estimate":"1000","uncertainty":{"kind":"standard","standardUncertainty":"0.1"}},"d1":{"estimate":"0.02","uncertainty":{"kind":"rectangular","halfWidth":"0.05"}},"d2":{"estimate":"-0.01","uncertainty":{"kind":"standard","standardUncertainty":"0.03"}}}"#;

fn joint(options: &str, measurands: &str) -> String {
    format!(
        r#"{{"op":"model.evaluateJoint","options":{{{options}}},"input":{{{TABLE},"measurands":[{measurands}],"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#
    )
}

const MEASURANDS: &str = r#"{"name":"r1","formula":"rs+d1"},{"name":"r2","formula":"rs+d2","coverageFactor":"2"},{"name":"s","formula":"r1+r2"}"#;

/// A measurand's run in a joint request is its run alone, byte for byte:
/// its quantities draw the same numbers (streams keyed by symbol), on the
/// same trials.
#[test]
fn a_measurands_run_is_its_run_alone() {
    let together = json(&call(&joint(
        r#""secondOrder":false,"monteCarlo":{"kind":"fixed","trials":100000,"seed":5,"coverageProbability":"0.95"}"#,
        MEASURANDS,
    )));
    let alone = json(&call(
        r#"{"op":"model.evaluate","options":{"secondOrder":false,"monteCarlo":{"kind":"fixed","trials":100000,"seed":5}},"input":{"formula":"rs+d1","quantities":{"rs":{"estimate":"1000","uncertainty":{"kind":"standard","standardUncertainty":"0.1"}},"d1":{"estimate":"0.02","uncertainty":{"kind":"rectangular","halfWidth":"0.05"}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}"#,
    ));
    let first = together
        .get("result")
        .unwrap()
        .get("measurands")
        .unwrap()
        .at(0)
        .unwrap()
        .get("monteCarlo")
        .unwrap();
    assert_eq!(Some(first), alone.get("result").unwrap().get("monteCarlo"));
}

/// The joint run's work is its measurands' runs, each the work its own run
/// states (its run alone), and the covariances: `m(m + 1) + m` units a trial
/// for `m` measurands run, 15 for three.
#[test]
fn the_joint_runs_work_is_its_measurands_and_the_covariances() {
    let response = json(&call(&joint(
        r#""secondOrder":false,"monteCarlo":{"kind":"fixed","trials":20000,"seed":5,"coverageProbability":"0.95"}"#,
        MEASURANDS,
    )));
    let result = response.get("result").unwrap();
    let total = number(result.get("monteCarlo").unwrap().get("work").unwrap());
    let measurands = result.get("measurands").unwrap();
    let own: f64 = (0..3)
        .map(|k| {
            number(
                measurands
                    .at(k)
                    .unwrap()
                    .get("monteCarlo")
                    .unwrap()
                    .get("work")
                    .unwrap(),
            )
        })
        .sum();
    assert!(own > 0.0);
    assert_eq!(total, own + 20000.0 * 15.0);
}

const TWO: &str = r#"{"name":"r1","formula":"rs+d1"},{"name":"r2","formula":"rs+d2"}"#;

/// The sample covariance is taken about the measurands' means, which here
/// are about 1000: r1 = rs + d1 and r2 = rs + d2 share rs, so cov(r1, r2) =
/// u²(rs) = 0.01 exactly, var(r1) = 0.01 + 0.05²/3 and var(r2) = 0.01 +
/// 0.03²; each sample entry within four of its standard errors.
#[test]
fn the_joint_runs_covariance_is_about_the_means() {
    let response = json(&call(&joint(
        r#""secondOrder":false,"monteCarlo":{"kind":"fixed","trials":20000,"seed":5}"#,
        TWO,
    )));
    let result = response.get("result").unwrap();
    let run = result.get("monteCarlo").unwrap();
    let (sample, errors) = (
        run.get("covariance").unwrap(),
        run.get("covarianceStandardError").unwrap(),
    );
    let measurands = result.get("measurands").unwrap();
    let exact = [[0.01 + 0.0025 / 3.0, 0.01], [0.01, 0.01 + 0.0009]];
    // The exact standard errors √((E[d_a² d_b²] − c²)/M) from the inputs'
    // fourth moments: rs normal (variance 0.01), d1 rectangular (half-width
    // 0.05: variance 0.0025/3, fourth moment 0.05⁴/5), d2 normal (0.0009).
    let (r, a1, b2) = (0.01, 0.0025 / 3.0, 0.0009);
    let m22 = [
        [
            3.0 * r * r + 6.0 * r * a1 + 0.000_006_25 / 5.0,
            3.0 * r * r + r * b2 + a1 * r + a1 * b2,
        ],
        [
            3.0 * r * r + r * b2 + a1 * r + a1 * b2,
            3.0 * (r + b2) * (r + b2),
        ],
    ];
    for (a, row) in exact.iter().enumerate() {
        for (b, value) in row.iter().enumerate() {
            let s = number(sample.at(a).unwrap().at(b).unwrap());
            let e = number(errors.at(a).unwrap().at(b).unwrap());
            assert!(
                e > 0.0 && (s - value).abs() <= 4.0 * e,
                "[{a}][{b}]: {s} ± {e}"
            );
            let expected = ((m22[a][b] - value * value) / 20000.0).sqrt();
            assert!(
                (e - expected).abs() <= 0.1 * expected,
                "[{a}][{b}]: standard error {e}, exactly {expected}"
            );
        }
        // The diagonal is the variance the measurand's own run states, from
        // the same draws with the same divisor M − 1.
        let own = number(
            measurands
                .at(a)
                .unwrap()
                .get("monteCarlo")
                .unwrap()
                .get("standardDeviation")
                .unwrap(),
        );
        let diagonal = number(sample.at(a).unwrap().at(a).unwrap());
        assert!(
            (diagonal - own * own).abs() <= 1e-5 * diagonal,
            "[{a}][{a}]: {diagonal} against u² = {}",
            own * own
        );
    }
}

/// A joint run is priced before its first draw at (T − 1) trials of every
/// model and the covariances' share, and one trial at its worst: for r1
/// and r2 (70 and 80 units a trial alone, their bound the same) and 8 for
/// two measurands' covariances, 1000 trials cost 158 000. A limit of
/// exactly that is enough; one unit less is refused with the trials it
/// allows.
#[test]
fn a_joint_run_is_priced_before_its_first_draw() {
    let with_limit = |limit: u64| {
        call(&joint(
            &format!(
                r#""secondOrder":false,"monteCarlo":{{"kind":"fixed","trials":1000,"seed":5,"maxWork":{limit}}}"#
            ),
            TWO,
        ))
    };
    let enough = with_limit(158_000);
    assert!(enough.starts_with(r#"{"ok":true"#), "{enough}");
    assert!(
        enough.contains(r#""work":"158000","workLimit":"158000""#),
        "{enough}"
    );
    let short = with_limit(157_999);
    assert!(
        short.contains(r#""code":"ERR_WORK_EXCEEDED","path":"options.monteCarlo","params":{"maximumTrials":"999"}"#),
        "{short}"
    );
}

/// A joint run whose trials take their data-dependent paths (a sine of an
/// argument near 10^15, the long reduction in every trial) is admitted at
/// its price and refused where it reaches its limit, with the trial it
/// reached; under a limit its trials fit in, it is answered.
#[test]
fn a_joint_run_that_reaches_its_limit_is_refused_there() {
    let request = |limit: u64| {
        format!(
            r#"{{"op":"model.evaluateJoint","options":{{"secondOrder":false,"monteCarlo":{{"kind":"fixed","trials":1000,"seed":7,"coverageProbability":"0.95","maxWork":{limit}}}}},"input":{{"quantities":{{"x":{{"estimate":"1e15","uncertainty":{{"kind":"standard","standardUncertainty":"1e14"}}}}}},"measurands":[{{"name":"y","formula":"sin(x)"}}],"coverageFactor":"2"}}}}"#
        )
    };
    let reached = call(&request(100_000));
    assert!(
        reached.contains(
            r#""code":"ERR_WORK_EXCEEDED","path":"options.monteCarlo","params":{"trials":"450"}"#
        ),
        "{reached}"
    );
    let answered = call(&request(300_000));
    assert!(answered.starts_with(r#"{"ok":true"#), "{answered}");
}

/// Each measurand's fingerprints are those `model.evaluate` gives its
/// formula written out, over its own quantities, at its own coverage.
#[test]
fn a_measurands_fingerprints_are_its_formula_written_out() {
    let together = json(&call(&joint(r#""secondOrder":false"#, MEASURANDS)));
    let measurands = together.get("result").unwrap().get("measurands").unwrap();
    let written = [
        (
            0,
            r#""formula":"rs+d1","quantities":{"rs":{"estimate":"1000","uncertainty":{"kind":"standard","standardUncertainty":"0.1"}},"d1":{"estimate":"0.02","uncertainty":{"kind":"rectangular","halfWidth":"0.05"}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional""#,
        ),
        (
            1,
            r#""formula":"rs+d2","quantities":{"rs":{"estimate":"1000","uncertainty":{"kind":"standard","standardUncertainty":"0.1"}},"d2":{"estimate":"-0.01","uncertainty":{"kind":"standard","standardUncertainty":"0.03"}}},"coverageFactor":"2""#,
        ),
        (
            2,
            &format!(
                r#""formula":"rs+d1+(rs+d2)",{TABLE},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional""#
            ),
        ),
    ];
    for (index, input) in written {
        let alone = json(&call(&format!(
            r#"{{"op":"model.evaluate","options":{{"secondOrder":false}},"input":{{{input}}}}}"#
        )));
        let measurand = measurands.at(index).unwrap();
        for name in ["inputFingerprint", "resultFingerprint"] {
            assert_eq!(
                measurand.get(name),
                alone.get("result").unwrap().get(name),
                "{index} {name}"
            );
        }
    }
    // Its own coverage: r2 fixes k = 2.
    assert_eq!(
        measurands
            .at(1)
            .unwrap()
            .get("coverageFactor")
            .unwrap()
            .str(),
        Some("2")
    );
}

#[test]
fn the_refusals_of_a_joint_run() {
    let cases = [
        (
            joint(
                r#""monteCarlo":{"kind":"adaptive","significantDigits":2}"#,
                MEASURANDS,
            ),
            r#""code":"ERR_UNKNOWN_VARIANT","path":"options.monteCarlo.kind""#,
        ),
        (
            joint(r#""monteCarlo":{"kind":"fixed","trials":10000}"#, MEASURANDS),
            r#""code":"ERR_MISSING_FIELD","path":"options.monteCarlo.coverageProbability""#,
        ),
        (
            joint(
                r#""monteCarlo":{"kind":"fixed","trials":10000,"coverageProbability":"0.9"}"#,
                r#"{"name":"r1","formula":"rs+d1"}"#,
            )
            .replace(r#","d2":{"estimate":"-0.01","uncertainty":{"kind":"standard","standardUncertainty":"0.03"}}"#, ""),
            r#""code":"ERR_EXCLUSIVE_FIELDS","path":"options.monteCarlo.coverageProbability""#,
        ),
        (
            // Four measurands keep at most 2^25/4 values each.
            joint(
                r#""monteCarlo":{"kind":"fixed","trials":9000000,"coverageProbability":"0.95"}"#,
                &format!(r#"{MEASURANDS},{{"name":"t","formula":"r1-r2"}}"#),
            ),
            r#""code":"ERR_OUT_OF_RANGE","path":"options.monteCarlo.trials","params":{"minimum":"1000","maximum":"8388608"}"#,
        ),
        (
            joint(
                r#""monteCarlo":{"kind":"fixed","trials":1000000,"coverageProbability":"0.95","maxWork":1000000}"#,
                MEASURANDS,
            ),
            r#""code":"ERR_WORK_EXCEEDED","path":"options.monteCarlo","params":{"maximumTrials":"#,
        ),
        (
            joint(
                "",
                r#"{"name":"r1","formula":"rs+d1","degreesOfFreedomRule":"truncated"},{"name":"r2","formula":"rs+d2+0*d1"}"#,
            ),
            r#""code":"ERR_MISSING_FIELD","path":"input.measurands[0].coverageProbability""#,
        ),
    ];
    for (request, expected) in cases {
        let response = call(&request);
        assert!(response.contains(expected), "{request}\n{response}");
    }
}
