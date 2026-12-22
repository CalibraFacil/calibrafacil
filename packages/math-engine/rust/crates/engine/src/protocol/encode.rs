//! The responses as JSON text, and the one description of a result that the
//! response and the result fingerprint share.
//!
//! A response is built as a [`Canon`] and written by [`to_json`]. No response
//! holds a JSON number: counts and every computed value are strings, and a
//! metadata value is a string, a boolean or null (the reader refuses a
//! number there).

use super::canon::{Canon, to_json};
use super::diagnostic::Diagnostic;
use super::error::{Param, Params, ProtocolError};
use super::limits::{BOUNDARY_LIMITS, CONTRACT_VERSION, FormulaLimits};
use super::request::{MetaValue, Operation, QuantityMeta};
use super::response::{
    BudgetEntry, Evaluated, FitAt, FitResult, FormulaCheckResult, Interval, JointResult, McCheck,
    ModelResult, MonteCarloResult, ResultBody, SecondOrderResult, StepOutcome,
};
use super::syntax_tree::tree_json;

/// What the response says about the build that produced it. The digest of the
/// module is not here: an engine cannot know the digest of the file it is in;
/// the host that loaded the module records it.
#[derive(Clone, Copy, Debug)]
pub struct Build<'a> {
    pub engine_version: &'a str,
}

fn text(value: &str) -> Canon {
    Canon::Str(value.to_owned())
}

fn count(value: u64) -> Canon {
    Canon::Str(value.to_string())
}

fn nullable(value: &Option<String>) -> Canon {
    value
        .as_ref()
        .map_or(Canon::Null, |text_value| text(text_value))
}

fn push_opt(members: &mut Vec<(String, Canon)>, name: &str, value: &Option<String>) {
    if let Some(inner) = value {
        members.push((name.to_owned(), text(inner)));
    }
}

fn member(name: &str, value: Canon) -> (String, Canon) {
    (name.to_owned(), value)
}

/// The parameters as a JSON object, in the order the code defines them.
#[must_use]
pub fn params_canon(params: &Params) -> Canon {
    Canon::Object(
        params
            .entries()
            .iter()
            .map(|(name, value)| {
                let canon = match value {
                    Param::Text(item) => Canon::Str(item.clone()),
                    Param::List(items) => Canon::strings(items.iter().cloned()),
                    Param::Flag(flag) => Canon::Bool(*flag),
                };
                ((*name).to_owned(), canon)
            })
            .collect(),
    )
}

fn meta_canon(meta: &QuantityMeta, members: &mut Vec<(String, Canon)>) {
    for (name, value) in [
        ("unit", &meta.unit),
        ("source", &meta.source),
        ("certificateId", &meta.certificate_id),
        ("calibrationDate", &meta.calibration_date),
        ("notes", &meta.notes),
    ] {
        push_opt(members, name, value);
    }
    if !meta.metadata.is_empty() {
        members.push(member(
            "metadata",
            Canon::Object(
                meta.metadata
                    .iter()
                    .map(|(key, value)| {
                        let canon = match value {
                            MetaValue::Text(item) => Canon::Str(item.clone()),
                            MetaValue::Bool(flag) => Canon::Bool(*flag),
                            MetaValue::Null => Canon::Null,
                        };
                        (key.clone(), canon)
                    })
                    .collect(),
            ),
        ));
    }
}

fn budget_entry(entry: &BudgetEntry, full: bool) -> Canon {
    let mut members = vec![member("symbol", text(&entry.symbol))];
    if full {
        members.push(member("kind", text(entry.kind.name())));
    }
    members.extend([
        member("estimate", text(&entry.estimate)),
        member("variance", text(&entry.variance)),
        member("standardUncertainty", text(&entry.standard_uncertainty)),
        member("degreesOfFreedom", text(&entry.degrees_of_freedom)),
        member("sensitivity", text(&entry.sensitivity)),
        member("contribution", text(&entry.contribution)),
        member("share", nullable(&entry.share)),
    ]);
    if full {
        meta_canon(&entry.meta, &mut members);
    }
    Canon::Object(members)
}

fn second_order(result: &SecondOrderResult) -> Canon {
    Canon::object(vec![
        ("estimateShift", text(&result.estimate_shift)),
        ("variance", text(&result.variance)),
        (
            "standardUncertainty",
            nullable(&result.standard_uncertainty),
        ),
        ("relativeIncrease", nullable(&result.relative_increase)),
    ])
}

fn interval(value: &Interval) -> Canon {
    Canon::object(vec![("low", text(&value.low)), ("high", text(&value.high))])
}

fn check(value: &McCheck) -> Canon {
    Canon::object(vec![
        ("dLow", text(&value.d_low)),
        ("dHigh", text(&value.d_high)),
        ("delta", text(&value.delta)),
        ("deltaBasis", Canon::str(value.delta_basis)),
        ("standardErrorLow", text(&value.standard_error_low)),
        ("standardErrorHigh", text(&value.standard_error_high)),
        ("sideLow", Canon::str(value.side_low)),
        ("sideHigh", Canon::str(value.side_high)),
        ("stateLow", Canon::str(value.state_low)),
        ("stateHigh", Canon::str(value.state_high)),
        ("verdict", Canon::str(value.verdict)),
    ])
}

fn monte_carlo(result: &MonteCarloResult) -> Canon {
    let mut members = vec![member("trials", count(result.trials))];
    if let Some(stabilized) = result.stabilized {
        members.push(member("stabilized", Canon::Bool(stabilized)));
    }
    if let Some(cap) = result.trial_cap {
        members.push(member("trialCap", count(cap)));
    }
    push_opt(&mut members, "tolerance", &result.tolerance);
    push_opt(
        &mut members,
        "achievedTolerance",
        &result.achieved_tolerance,
    );
    members.push(member("seed", text(&result.seed)));
    members.push(member("work", count(result.work)));
    members.push(member("workLimit", count(result.work_limit)));
    push_opt(&mut members, "mean", &result.mean);
    push_opt(
        &mut members,
        "standardDeviation",
        &result.standard_deviation,
    );
    members.push(member("median", text(&result.median)));
    members.push(member(
        "symmetricInterval",
        interval(&result.symmetric_interval),
    ));
    members.push(member(
        "shortestInterval",
        interval(&result.shortest_interval),
    ));
    push_opt(&mut members, "skewness", &result.skewness);
    push_opt(&mut members, "excessKurtosis", &result.excess_kurtosis);
    if let Some(gum) = &result.against_gum {
        members.push(member("againstGum", check(gum)));
    }
    if let Some(second) = &result.against_second_order {
        members.push(member("againstSecondOrder", check(second)));
    }
    Canon::Object(members)
}

fn model(result: &ModelResult, full: bool) -> Vec<(String, Canon)> {
    let mut members = vec![
        member("value", text(&result.value)),
        member("combinedVariance", text(&result.combined_variance)),
        member(
            "combinedStandardUncertainty",
            text(&result.combined_standard_uncertainty),
        ),
        member(
            "effectiveDegreesOfFreedom",
            text(&result.effective_degrees_of_freedom),
        ),
        member("coverageFactor", text(&result.coverage_factor)),
    ];
    push_opt(
        &mut members,
        "coverageProbability",
        &result.coverage_probability,
    );
    push_opt(
        &mut members,
        "coverageDegreesOfFreedom",
        &result.coverage_degrees_of_freedom,
    );
    members.push(member(
        "expandedUncertainty",
        text(&result.expanded_uncertainty),
    ));
    members.push(member(
        "budget",
        Canon::Array(
            result
                .budget
                .iter()
                .map(|entry| budget_entry(entry, full))
                .collect(),
        ),
    ));
    if let Some(second) = &result.second_order {
        members.push(member("secondOrder", second_order(second)));
    }
    if let Some(run) = &result.monte_carlo {
        members.push(member("monteCarlo", monte_carlo(run)));
    }
    members
}

/// The diagnostics of one result, as the response writes them (`full`) or
/// as the result fingerprint holds them: code and parameters, sorted by
/// their canonical text so that the order of finding them does not matter.
fn diagnostics_canon(diagnostics: &[Diagnostic], full: bool) -> Canon {
    let mut entries: Vec<(String, Canon)> = diagnostics
        .iter()
        .map(|diagnostic| {
            let key = super::canon::canonical_json(&diagnostic_canon(diagnostic, false))
                .unwrap_or_default();
            (key, diagnostic_canon(diagnostic, full))
        })
        .collect();
    if !full {
        entries.sort_by(|left, right| super::canon::cmp_utf16(&left.0, &right.0));
    }
    Canon::Array(entries.into_iter().map(|(_, canon)| canon).collect())
}

fn fit_at(at: &FitAt) -> (String, Canon) {
    match at {
        FitAt::Scalar(x) => member("x", text(x)),
        FitAt::Vector(values) => member(
            "regressors",
            Canon::Array(values.iter().map(|value| text(value)).collect()),
        ),
    }
}

/// `curve.fit`: the parameters, their covariance and correlation, the
/// degrees of freedom, the residuals' figures, the predictions, and the fit
/// as `quantities` of a later request (PROTOCOL.md 5).
fn fit(result: &FitResult) -> Vec<(String, Canon)> {
    let mut members = vec![
        member(
            "parameters",
            Canon::Array(
                result
                    .parameters
                    .iter()
                    .map(|parameter| {
                        Canon::Object(vec![
                            member("name", text(&parameter.name)),
                            member("value", text(&parameter.value)),
                            member("standardUncertainty", text(&parameter.standard_uncertainty)),
                        ])
                    })
                    .collect(),
            ),
        ),
        member(
            "covariance",
            Canon::Array(
                result
                    .covariance
                    .iter()
                    .map(|row| Canon::Array(row.iter().map(|cell| text(cell)).collect()))
                    .collect(),
            ),
        ),
        member(
            "correlation",
            Canon::Array(
                result
                    .correlation
                    .iter()
                    .map(|row| Canon::Array(row.iter().map(nullable).collect()))
                    .collect(),
            ),
        ),
        member("degreesOfFreedom", text(&result.degrees_of_freedom)),
        member(
            "residualDegreesOfFreedom",
            count(result.residual_degrees_of_freedom),
        ),
        member(
            "residualSumOfSquares",
            text(&result.residual_sum_of_squares),
        ),
    ];
    push_opt(
        &mut members,
        "residualStandardDeviation",
        &result.residual_standard_deviation,
    );
    push_opt(&mut members, "rSquared", &result.r_squared);
    members.push(member(
        "predictions",
        Canon::Array(
            result
                .predictions
                .iter()
                .map(|prediction| {
                    let mut fields = vec![
                        fit_at(&prediction.at),
                        member("value", text(&prediction.value)),
                        member(
                            "standardUncertainty",
                            text(&prediction.standard_uncertainty),
                        ),
                    ];
                    push_opt(&mut fields, "coverageFactor", &prediction.coverage_factor);
                    push_opt(
                        &mut fields,
                        "coverageDegreesOfFreedom",
                        &prediction.coverage_degrees_of_freedom,
                    );
                    push_opt(
                        &mut fields,
                        "expandedUncertainty",
                        &prediction.expanded_uncertainty,
                    );
                    Canon::Object(fields)
                })
                .collect(),
        ),
    ));
    members.push(member(
        "fitted",
        Canon::Array(
            result
                .fitted
                .iter()
                .map(|fitted| {
                    let mut fields = vec![
                        member("value", text(&fitted.value)),
                        member("standardUncertainty", text(&fitted.standard_uncertainty)),
                        member("residual", text(&fitted.residual)),
                    ];
                    push_opt(&mut fields, "coverageFactor", &fitted.coverage_factor);
                    push_opt(
                        &mut fields,
                        "coverageDegreesOfFreedom",
                        &fitted.coverage_degrees_of_freedom,
                    );
                    push_opt(
                        &mut fields,
                        "expandedUncertainty",
                        &fitted.expanded_uncertainty,
                    );
                    Canon::Object(fields)
                })
                .collect(),
        ),
    ));
    if let (Some(observations), Some(stated)) = (&result.observations, &result.stated) {
        let mut quantities = Vec::with_capacity(observations.len().saturating_add(stated.len()));
        for observation in observations {
            let uncertainty = match &observation.uncertainty {
                Ok(u) => member("standardUncertainty", text(u)),
                Err(variance) => member("variance", text(variance)),
            };
            quantities.push((
                observation.name.clone(),
                Canon::Object(vec![
                    member("estimate", text(&observation.estimate)),
                    member(
                        "uncertainty",
                        Canon::Object(vec![member("kind", text("standard")), uncertainty]),
                    ),
                    member("degreesOfFreedom", text(&observation.degrees_of_freedom)),
                ]),
            ));
        }
        for parameter in stated {
            quantities.push((
                parameter.name.clone(),
                Canon::Object(vec![
                    member("estimate", text(&parameter.estimate)),
                    member(
                        "uncertainty",
                        Canon::Object(vec![
                            member("kind", text("influences")),
                            member(
                                "sensitivities",
                                Canon::Object(
                                    parameter
                                        .sensitivities
                                        .iter()
                                        .map(|(name, value)| (name.clone(), text(value)))
                                        .collect(),
                                ),
                            ),
                        ]),
                    ),
                ]),
            ));
        }
        members.push(member("quantities", Canon::Object(quantities)));
    }
    members
}

fn joint(result: &JointResult, full: bool) -> Vec<(String, Canon)> {
    let measurands = result
        .measurands
        .iter()
        .map(|measurand| {
            let mut members = vec![member("name", text(&measurand.name))];
            members.extend(model(&measurand.result, full));
            members.push(member(
                "diagnostics",
                diagnostics_canon(&measurand.diagnostics, full),
            ));
            if full {
                members.push(member(
                    "inputFingerprint",
                    text(&measurand.input_fingerprint),
                ));
                members.push(member(
                    "resultFingerprint",
                    text(&measurand.result_fingerprint),
                ));
            }
            Canon::Object(members)
        })
        .collect();
    let covariance = result
        .covariance
        .iter()
        .map(|row| Canon::Array(row.iter().map(|cell| text(cell)).collect()))
        .collect();
    let correlation = result
        .correlation
        .iter()
        .map(|row| Canon::Array(row.iter().map(nullable).collect()))
        .collect();
    let mut members = vec![
        member("measurands", Canon::Array(measurands)),
        member("covariance", Canon::Array(covariance)),
        member("correlation", Canon::Array(correlation)),
    ];
    if let Some(run) = &result.monte_carlo {
        let matrix = |rows: &Vec<Vec<Option<String>>>| {
            Canon::Array(
                rows.iter()
                    .map(|row| Canon::Array(row.iter().map(nullable).collect()))
                    .collect(),
            )
        };
        members.push(member(
            "monteCarlo",
            Canon::Object(vec![
                member("trials", count(run.trials)),
                member("validTrials", count(run.valid_trials)),
                member("seed", text(&run.seed)),
                member("work", count(run.work)),
                member("workLimit", count(run.work_limit)),
                member("covariance", matrix(&run.covariance)),
                member(
                    "covarianceStandardError",
                    matrix(&run.covariance_standard_error),
                ),
            ]),
        ));
    }
    members
}

fn formula_check(
    result: &FormulaCheckResult,
    normal_form: Option<&str>,
    full: bool,
) -> Vec<(String, Canon)> {
    let mut members = vec![
        member(
            "variables",
            Canon::strings(result.variables.iter().cloned()),
        ),
        member("nodeCount", count(result.node_count)),
        member("depth", count(result.depth)),
    ];
    if full {
        if let Some(normal_form) = normal_form {
            members.push(member("normalForm", text(normal_form)));
        }
        if let Some(tree) = &result.tree {
            members.push(member(
                "tree",
                tree_json(tree).map_or(Canon::Null, Canon::Raw),
            ));
        }
    }
    members
}

/// One step of a worksheet: its name and its value, or its error. The
/// fingerprint holds the error's code and parameters; a response holds its
/// path and message too.
fn step(outcome: &StepOutcome, full: bool) -> Canon {
    let mut members = vec![member("name", text(&outcome.name))];
    match &outcome.outcome {
        Ok(value) => members.push(member("value", text(value))),
        Err(error) => {
            let mut fields = vec![member("code", text(error.code.as_str()))];
            if full {
                fields.push(member("path", text(&error.path)));
            }
            fields.push(member("params", params_canon(&error.params)));
            if full {
                fields.push(member("message", Canon::Str(error.message())));
            }
            members.push(member("error", Canon::Object(fields)));
        }
    }
    Canon::Object(members)
}

/// The members of a result. With `full` false, only what the result
/// fingerprint covers: the symbols and the numbers. `normal_form` is the
/// formula's, which a `formula.check` response shows and no result
/// fingerprint holds (it is in the input fingerprint).
#[must_use]
pub fn body_members(
    body: &ResultBody,
    normal_form: Option<&str>,
    full: bool,
) -> Vec<(String, Canon)> {
    match body {
        ResultBody::FormulaCheck(result) => formula_check(result, normal_form, full),
        ResultBody::FormulaEvaluate(result) => vec![member("value", text(&result.value))],
        ResultBody::FormulaEvaluateSteps(result) => vec![member(
            "steps",
            Canon::Array(result.steps.iter().map(|each| step(each, full)).collect()),
        )],
        ResultBody::Model(result) => model(result, full),
        ResultBody::TypeA(result) => vec![
            member("count", count(result.count)),
            member("mean", text(&result.mean)),
            member("sampleVariance", text(&result.sample_variance)),
            member(
                "sampleStandardDeviation",
                text(&result.sample_standard_deviation),
            ),
            member("varianceOfMean", text(&result.variance_of_mean)),
            member("standardUncertainty", text(&result.standard_uncertainty)),
            member("degreesOfFreedom", text(&result.degrees_of_freedom)),
        ],
        ResultBody::TypeB(result) => {
            let mut members = Vec::new();
            push_opt(&mut members, "halfWidth", &result.half_width);
            members.push(member("variance", text(&result.variance)));
            members.push(member(
                "standardUncertainty",
                text(&result.standard_uncertainty),
            ));
            members
        }
        ResultBody::CoverageFactor(result) => vec![
            member("coverageFactor", text(&result.coverage_factor)),
            member(
                "coverageDegreesOfFreedom",
                text(&result.coverage_degrees_of_freedom),
            ),
        ],
        ResultBody::Quantile(result) => vec![member("quantile", text(&result.quantile))],
        ResultBody::Cdf(result) => vec![member("cdf", text(&result.cdf))],
        ResultBody::WelchSatterthwaite(result) => vec![
            member("combinedVariance", text(&result.combined_variance)),
            member(
                "effectiveDegreesOfFreedom",
                text(&result.effective_degrees_of_freedom),
            ),
        ],
        ResultBody::Joint(result) => joint(result, full),
        ResultBody::Fit(result) => fit(result),
        ResultBody::Estimate(super::response::EstimateResult::Priced {
            trial_work,
            trial_work_bound,
            trials,
            work_limit,
            maximum_work,
        }) => vec![
            member("trialWork", count(*trial_work)),
            member("trialWorkBound", count(*trial_work_bound)),
            member("trials", count(*trials)),
            member("workLimit", count(*work_limit)),
            member("maximumWork", count(*maximum_work)),
        ],
        ResultBody::Estimate(super::response::EstimateResult::Unavailable(reason)) => {
            vec![member("unavailable", text(reason))]
        }
        ResultBody::DominantCoverageFactor(result) => vec![
            member(
                "convolutionCoverageFactor",
                text(&result.convolution_coverage_factor),
            ),
            member(
                "distributionCoverageFactor",
                text(&result.distribution_coverage_factor),
            ),
            member(
                "distributionFactorCoverage",
                text(&result.distribution_factor_coverage),
            ),
        ],
    }
}

/// One diagnostic as a JSON object. The fingerprint holds the code and the
/// parameters; a response holds the severity too.
#[must_use]
pub fn diagnostic_canon(diagnostic: &Diagnostic, full: bool) -> Canon {
    let mut members = vec![member("code", text(diagnostic.code.as_str()))];
    if full {
        members.push(member("severity", text(diagnostic.severity().as_str())));
    }
    members.push(member("params", params_canon(&diagnostic.params)));
    Canon::Object(members)
}

/// A successful response: `{ "ok": true, "result": { … } }`.
#[must_use]
pub fn success_json(
    evaluated: &Evaluated,
    input_fingerprint: &str,
    result_fingerprint: &str,
    build: &Build<'_>,
) -> String {
    let mut members = body_members(&evaluated.body, evaluated.normal_form.as_deref(), true);
    members.push(member(
        "diagnostics",
        Canon::Array(
            evaluated
                .diagnostics
                .iter()
                .map(|diagnostic| diagnostic_canon(diagnostic, true))
                .collect(),
        ),
    ));
    members.push(member("inputFingerprint", text(input_fingerprint)));
    members.push(member("resultFingerprint", text(result_fingerprint)));
    members.push(member(
        "build",
        Canon::object(vec![("engineVersion", text(build.engine_version))]),
    ));
    to_json(&Canon::object(vec![
        ("ok", Canon::Bool(true)),
        ("result", Canon::Object(members)),
    ]))
}

fn limits_canon(limits: &FormulaLimits) -> Canon {
    Canon::object(
        limits
            .entries()
            .iter()
            .map(|(name, value)| (*name, count(u64::from(*value))))
            .collect(),
    )
}

/// The response to `info`.
#[must_use]
pub fn info_json(build: &Build<'_>) -> String {
    let limits = Canon::object(
        BOUNDARY_LIMITS
            .iter()
            .map(|(name, value)| (*name, count(u64::try_from(*value).unwrap_or(u64::MAX))))
            .collect(),
    );
    let result = Canon::object(vec![
        ("contractVersion", text(CONTRACT_VERSION)),
        ("engineVersion", text(build.engine_version)),
        (
            "operations",
            Canon::strings(Operation::ALL.iter().map(|operation| operation.name())),
        ),
        ("limits", limits),
        (
            "formulaLimits",
            Canon::object(vec![
                ("default", limits_canon(&FormulaLimits::DEFAULT)),
                ("ceiling", limits_canon(&FormulaLimits::CEILING)),
            ]),
        ),
    ]);
    to_json(&Canon::object(vec![
        ("ok", Canon::Bool(true)),
        ("result", result),
    ]))
}

/// An error response: `{ "ok": false, "error": { code, path, params, message } }`.
#[must_use]
pub fn error_json(error: &ProtocolError) -> String {
    to_json(&Canon::object(vec![
        ("ok", Canon::Bool(false)),
        (
            "error",
            Canon::object(vec![
                ("code", text(error.code.as_str())),
                ("path", text(&error.path)),
                ("params", params_canon(&error.params)),
                ("message", Canon::Str(error.message())),
            ]),
        ),
    ]))
}
