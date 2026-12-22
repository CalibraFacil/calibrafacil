//! Every layer of the 1.0 engine behind the protocol: the [`Engine`] that
//! answers a typed request, by composition of the layers and nothing else.
//!
//! ```text
//! protocol    the request read, the response written, the fingerprints (protocol)
//! calc        this module: one request through the layers below
//!   formula_ops   formula.check, formula.evaluate, formula.evaluateSteps (formula)
//!   stats_ops     uncertainty.typeA/typeB, statistics.* (gum, stats)
//!   model         model.evaluate: formula, gum, stats
//!   joint         model.evaluateJoint: several measurands over one table, and their covariance
//!   second        the second-order assessment of a model (second_order)
//!   monte_carlo   Monte Carlo of a model (mc)
//!   quantiles     the statistics layer as the formula and uncertainty layers ask for it
//!   convert       decimal ↔ exact ↔ text ↔ binary64, the only conversions
//!   errors        every layer's error as PROTOCOL.md section 6's, with its path
//! ```
//!
//! # One budget
//!
//! A request gets one [`Work`] of [`Engine::work_limit`] units (2^30 by
//! default, `real::DEFAULT_WORK_LIMIT`), passed by `&mut` to every exact
//! operation of every layer: the reading of its numbers, the formula, the
//! sources, the covariances and their positive-semidefinite decision, the
//! combination, the coverage factor, and the text of every number of the
//! result. A worksheet's steps share it. The binary64 parts have their own
//! bounds, counted on the request, never by a clock: the second-order
//! assessment its work limit (`second_order::DEFAULT_WORK_LIMIT`, in units of
//! one node in one pass; exceeding it is `ERR_WORK_EXCEEDED` at
//! `options.secondOrder`), and Monte Carlo the cap on trials of the request
//! layer (10^7).
//!
//! # The text of numbers
//!
//! Every exact number of a response is written by the number layer's
//! `real::to_text`, every binary64 number by the second-order layer's
//! `six_significant_digits` (`convert`); a literal of a formula keeps the
//! formula layer's canonical text, and an input of a fingerprint the request
//! layer's. Nothing here writes a digit.

pub(crate) mod convert;
mod errors;
mod fit;
mod fit_shared;
mod formula_ops;
mod joint;
mod model;
mod monte_carlo;
mod quantiles;
mod sampled;
mod second;
mod stats_ops;

#[cfg(test)]
mod tests;

pub use convert::{exact_of_f64, nearest_f64};
pub use monte_carlo::{FIXED_RUN_DIGITS, derived_seed};

use crate::protocol::{Build, Calculator, Evaluated, Outcome, Request, handle, internal_error};
use crate::real::{DEFAULT_WORK_LIMIT, Work};

/// The version of the engine, as a response's `build.engineVersion` and `info`
/// gives it.
pub const ENGINE_VERSION: &str = env!("CARGO_PKG_VERSION");

/// The build this engine is.
pub const BUILD: Build<'static> = Build {
    engine_version: ENGINE_VERSION,
};

/// The calculation layer: every operation of PROTOCOL.md through the layers.
///
/// It keeps one thing between the requests of a batch (the module's one
/// instance): the coverage factors computed so far, a pure function of
/// their arguments whose work is charged again whenever one is reused
/// (`quantiles::coverage_factor`), so that no answer depends on the others.
#[derive(Debug)]
pub struct Engine {
    work_limit: u64,
    factors: std::cell::RefCell<Vec<crate::real::CachedFactor>>,
}

impl Default for Engine {
    fn default() -> Engine {
        Engine::new()
    }
}

impl Engine {
    /// The engine with the default work budget.
    #[must_use]
    pub const fn new() -> Engine {
        Engine {
            work_limit: DEFAULT_WORK_LIMIT,
            factors: std::cell::RefCell::new(Vec::new()),
        }
    }

    /// The engine with another work budget per request (for tests that
    /// drive `ERR_WORK_EXCEEDED`, and for a host that wants less).
    #[must_use]
    pub const fn with_work_limit(work_limit: u64) -> Engine {
        Engine {
            work_limit,
            factors: std::cell::RefCell::new(Vec::new()),
        }
    }

    /// The units of work one request may spend.
    #[must_use]
    pub const fn work_limit(&self) -> u64 {
        self.work_limit
    }
}

impl Engine {
    /// The answer to a request and the units of work it spent: what the
    /// probes measure. The answer is [`Calculator::evaluate`]'s.
    pub fn evaluate_with_work(&self, request: &Request) -> (Outcome<Evaluated>, u64) {
        let mut work = Work::new(self.work_limit);
        if let Ok(mut kept) = self.factors.try_borrow_mut() {
            work.coverage_factors = std::mem::take(&mut *kept);
        }
        let outcome = self.dispatch(request, &mut work);
        if let Ok(mut kept) = self.factors.try_borrow_mut() {
            *kept = std::mem::take(&mut work.coverage_factors);
        }
        (outcome, work.spent())
    }

    fn dispatch(&self, request: &Request, work: &mut Work) -> Outcome<Evaluated> {
        match request {
            Request::Info => Err(internal_error("calc.info")),
            Request::FormulaCheck(check) => formula_ops::check(check, work),
            Request::FormulaEvaluate(evaluate) => formula_ops::evaluate(evaluate, work),
            Request::FormulaEvaluateSteps(steps) => formula_ops::evaluate_steps(steps, work),
            Request::ModelEvaluate(model) => model::evaluate(request, model, work),
            Request::UncertaintyTypeA(type_a) => stats_ops::type_a(type_a, work),
            Request::UncertaintyTypeB(type_b) => stats_ops::type_b(type_b, work),
            Request::StatisticsCoverageFactor(coverage) => {
                stats_ops::coverage_factor(coverage, work)
            }
            Request::StatisticsStudentTQuantile(quantile) => {
                stats_ops::student_t_quantile(quantile, work)
            }
            Request::StatisticsStudentTCdf(cdf) => stats_ops::student_t_cdf(cdf, work),
            Request::StatisticsNormalQuantile(quantile) => {
                stats_ops::normal_quantile(quantile, work)
            }
            Request::StatisticsWelchSatterthwaite(welch) => {
                stats_ops::welch_satterthwaite(welch, work)
            }
            Request::ModelEvaluateJoint(joint) => joint::evaluate(joint, work),
            Request::CurveFit(request) => fit::fit(request, work),
            Request::StatisticsDominantCoverageFactor(dominant) => {
                stats_ops::dominant_coverage_factor(dominant, work)
            }
            Request::ModelEstimate(model) => model::evaluate(request, model, work),
        }
    }
}

impl Calculator for Engine {
    fn evaluate(&self, request: &Request) -> Outcome<Evaluated> {
        self.evaluate_with_work(request).0
    }
}

/// One call of the 1.0 engine: request bytes in, response text out.
#[must_use]
pub fn call(request: &[u8]) -> String {
    handle(request, &Engine::new(), &BUILD)
}
