//! The Monte Carlo procedure and its report (JCGM 101:2008 clauses 7.2 to 7.9
//! and 8).
//!
//! ## What a run is
//!
//! A run is a function of the model, the seed and the options, and of nothing
//! else. Trial `i` is a pure function of `(seed, i)`; the sample is the
//! multiset of the values of trials `0 .. T - 1`, and every number of the
//! report is computed from the *sorted* sample (module `summary`). So the
//! report does not depend on how the trials were grouped or in which order
//! they were evaluated, and a run that stops after T trials has exactly the
//! report of a fixed run of T trials.
//!
//! ## Trials where the model is undefined
//!
//! JCGM 101 evaluates the model at every draw (7.4) and its conditions for the
//! method (5.10.1) take the model to be defined over the distributions of the
//! inputs; it says nothing about a draw where it is not. A run that threw
//! those draws away would report the distribution of the output *given that
//! the model is defined*, which is not the distribution the stated inputs
//! imply and can be very different (a square root of a quantity whose
//! uncertainty reaches below zero). So there are two policies, and the safe one
//! is the default:
//!
//! * [`DomainPolicy::Refuse`]: if any trial of a batch fails, the run stops with
//!   [`McError::ModelUndefined`] carrying the counts of that batch. No
//!   statistics are produced.
//! * [`DomainPolicy::DiscardUndefined`]: the failed trials are counted, by kind,
//!   and left out of the sample; the report says how many and which was first,
//!   and the statistics are those of the draws where the model is defined. The
//!   caller must present that as a conditional result.
//!
//! ## The adaptive procedure (7.9.4)
//!
//! Batches of `M = max(ceil(100 / (1 - p)), 10^4)` trials; after each batch
//! (from the `minimum_batches`-th, 10 by default, the standard's literal
//! procedure being 2) the estimate, u(y) and the interval endpoints of every
//! batch are compared as the standard prescribes: the run ends when twice the
//! standard deviation of the average of the h batch values of each of them
//! (7.9.4 g, h) is below the numerical tolerance delta of 7.9.2, divided by
//! `tolerance_divisor` (5 for the results used to validate a GUM interval,
//! 8.2). delta is formed from the u(y) of all the trials so far and, when a
//! `reference_uncertainty` is given (the calculation layer gives the exact
//! GUM u_c, known before the first draw), it is the finer of that and the
//! reference's delta, so that it cannot jump tenfold coarser when u(y)
//! crosses a power of ten (`reached`). Which endpoints are tested is
//! an option; the default is the endpoints of both intervals the report
//! gives, so that "stabilized" holds for every number reported.
//!
//! What the run achieved is reported as the *achieved tolerance*, twice the
//! largest of those standard deviations at its last batch; it has
//! *stabilized* when that is at most delta itself (the digits asked for),
//! whether or not the cap on trials let it reach delta divided by the
//! divisor.
//!
//! ## Memory
//!
//! The sample is the one big allocation: 8 bytes a trial, sorted in place (no
//! second copy). The module's linear memory is capped at 1 GiB (`.cargo/
//! config.toml`). A fixed run reserves its sample once: 2^25 trials are
//! 256 MiB of memory. The adaptive procedure grows it by doubling, which needs
//! the old and the new allocation at once and leaves the smaller blocks it
//! freed below them: measured in a `wasm32-wasip1` build with that ceiling,
//! an adaptive run that exhausts a cap of 2^25 trials peaks at 570 MiB, the
//! fixed one at 257 MiB. So [`MAX_TRIALS`] = 2^25 = 33 554 432 trials fits
//! with 450 MiB to spare for the request, the program and the stack, and the
//! next power of two (2^26, 512 MiB, about 1.1 GiB at the peak) does not.
//! Reaching the cap is reported, never a trap: a run that cannot allocate
//! fails with [`McError::OutOfMemory`].

use std::cmp::{max, min};

use crate::binary64;

use super::error::{FailureKind, McError, TrialFailure};
use super::model::{McModel, Workspace};
use super::probability::Probability;
use super::program::Fault;
use super::summary::{
    Compensated, Interval, Moments, Running, SampleSummary, moments, shortest_interval,
    standard_error_of_mean, summarize, symmetric_interval,
};
use super::validation::{
    IntervalKind, ValidationReport, ValidationRequest, numerical_tolerance,
    order_statistic_standard_error, validate_with_errors,
};

/// The most trials a run may evaluate: 2^25, what the module's memory ceiling
/// holds (module documentation).
pub const MAX_TRIALS: u64 = 1 << 25;

/// The smallest batch of the adaptive procedure (7.9.4 b).
pub const MIN_BATCH_TRIALS: u64 = 10_000;

/// The default of [`AdaptiveOptions::minimum_batches`].
pub const DEFAULT_MINIMUM_BATCHES: u64 = 10;

/// What to do with a trial in which the model is undefined (module
/// documentation).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DomainPolicy {
    Refuse,
    DiscardUndefined,
}

/// Which interval endpoints the stabilization test of 7.9.4 k) looks at, in
/// addition to y and u(y).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StabilizationEndpoints {
    Symmetric,
    Shortest,
    Both,
    None,
}

/// The adaptive procedure's parameters.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct AdaptiveOptions {
    /// The number of significant decimal digits of u(y) regarded as
    /// meaningful (7.9.2); 1 or 2 is normal.
    pub ndig: u32,
    /// delta is divided by this in the test of step k): 1 for the plain
    /// procedure, 5 for results meant to validate a GUM interval (8.2).
    pub tolerance_divisor: f64,
    /// The trials of a batch; `None` is max(ceil(100/(1-p)), 10^4).
    pub batch_trials: Option<u64>,
    /// The most trials to evaluate; at most [`MAX_TRIALS`].
    pub max_trials: u64,
    /// Which endpoints the stabilization test looks at.
    pub endpoints: StabilizationEndpoints,
    /// A value whose delta bounds that of the u(y) of the trials so far
    /// (7.9.2 to the letter) from above; `None`: u(y) alone.
    pub reference_uncertainty: Option<f64>,
    /// The test of 7.9.4 k) is not made before this many batches have been
    /// run. The standard's procedure tests from the second batch (g needs at
    /// least two values); the standard deviation of the average is then
    /// formed from two numbers, and one lucky pair stops a run that is not
    /// stable. The default of 10 forms it from at least ten, which costs at
    /// most 10 x 10^4 trials; 2 is the standard to the letter.
    pub minimum_batches: u64,
}

impl Default for AdaptiveOptions {
    fn default() -> AdaptiveOptions {
        AdaptiveOptions {
            ndig: 2,
            tolerance_divisor: 1.0,
            batch_trials: None,
            max_trials: MAX_TRIALS,
            endpoints: StabilizationEndpoints::Both,
            reference_uncertainty: None,
            minimum_batches: DEFAULT_MINIMUM_BATCHES,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Procedure {
    /// A stated number of trials (7.2.1).
    Fixed { trials: u64 },
    /// The adaptive procedure of 7.9.4.
    Adaptive(AdaptiveOptions),
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct McOptions {
    pub seed: u64,
    pub coverage_probability: Probability,
    pub procedure: Procedure,
    pub domain_policy: DomainPolicy,
    pub validation: Option<ValidationRequest>,
}

impl McOptions {
    /// The adaptive procedure with its defaults and the refusing policy.
    #[must_use]
    pub fn adaptive(seed: u64, coverage_probability: Probability) -> McOptions {
        McOptions {
            seed,
            coverage_probability,
            procedure: Procedure::Adaptive(AdaptiveOptions::default()),
            domain_policy: DomainPolicy::Refuse,
            validation: None,
        }
    }

    /// A fixed number of trials and the refusing policy.
    #[must_use]
    pub fn fixed(seed: u64, coverage_probability: Probability, trials: u64) -> McOptions {
        McOptions {
            seed,
            coverage_probability,
            procedure: Procedure::Fixed { trials },
            domain_policy: DomainPolicy::Refuse,
            validation: None,
        }
    }
}

/// The failed trials of a run, by kind.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct FailureTally {
    pub division_by_zero: u64,
    pub domain: u64,
    pub non_finite: u64,
    pub first: Option<FirstFailure>,
}

/// The first failure of a run, in trial order.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct FirstFailure {
    pub trial: u64,
    pub failure: TrialFailure,
}

impl FailureTally {
    #[must_use]
    pub fn total(&self) -> u64 {
        self.division_by_zero
            .saturating_add(self.domain)
            .saturating_add(self.non_finite)
    }

    fn record(&mut self, trial: u64, failure: TrialFailure) {
        let counter = match failure.kind {
            FailureKind::DivisionByZero => &mut self.division_by_zero,
            FailureKind::Domain => &mut self.domain,
            FailureKind::NonFinite => &mut self.non_finite,
        };
        *counter = counter.saturating_add(1);
        if self.first.is_none() {
            self.first = Some(FirstFailure { trial, failure });
        }
    }
}

/// The standard deviations (of the average over the batches) the adaptive
/// procedure tested, 7.9.4 g) and h).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct StandardErrors {
    pub estimate: f64,
    pub standard_uncertainty: f64,
    pub symmetric_low: f64,
    pub symmetric_high: f64,
    pub shortest_low: f64,
    pub shortest_high: f64,
}

/// The value whose significant digits delta of 7.9.2 is taken from.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum ToleranceBasis {
    /// A value given before the run (the GUM u_c); delta is the finer of
    /// its own and that of u(y).
    Reference(f64),
    StandardUncertainty,
    HalfLengthOfSymmetricInterval,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct AdaptiveOutcome {
    pub batch_trials: u64,
    pub batches: u64,
    /// Whether the achieved tolerance is at most delta (the digits asked
    /// for). When it is not, the cap on trials (or the work limit) was
    /// reached: the numbers are the best it allows, and say less than the
    /// requested number of digits.
    pub stabilized: bool,
    /// Twice the largest standard deviation the test looked at, at the last
    /// batch: the tolerance the run reached. `None` before two batches.
    pub achieved_tolerance: Option<f64>,
    /// Whether the run ended because it spent its work limit
    /// ([`McModel::run_within`]) rather than at its cap on trials.
    pub work_exhausted: bool,
    pub ndig: u32,
    pub tolerance_divisor: f64,
    /// What delta of 7.9.2 was formed from: u(y), or, when the standard
    /// deviation does not exist, the half-length of the probabilistically
    /// symmetric interval (the value that plays the role of an expanded
    /// uncertainty), with y and u(y) left out of the stabilization test.
    pub tolerance_basis: ToleranceBasis,
    /// delta of 7.9.2 for the final value of the basis; `None` when that is
    /// zero.
    pub delta: Option<f64>,
    /// The tolerance of the test, delta / divisor.
    pub test_tolerance: Option<f64>,
    pub standard_errors: Option<StandardErrors>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum ProcedureOutcome {
    Fixed,
    Adaptive(AdaptiveOutcome),
}

/// Everything SPEC section 7 lists, as numbers.
#[derive(Clone, Debug, PartialEq)]
pub struct McReport {
    pub seed: u64,
    pub coverage_probability: Probability,
    /// Trials evaluated, failed ones included.
    pub trials: u64,
    /// Trials whose model value is in the sample.
    pub valid_trials: u64,
    pub failures: FailureTally,
    pub procedure: ProcedureOutcome,
    /// The estimate y, formula (16); absent when the mean does not exist (a
    /// t distributed input with at most 2 degrees of freedom) or overflowed.
    pub mean: Option<f64>,
    /// u(y), formula (17); absent for the same reasons.
    pub standard_uncertainty: Option<f64>,
    pub median: f64,
    pub minimum: f64,
    pub maximum: f64,
    /// Absent when a t distributed input has at most 3 degrees of freedom, or
    /// the output is constant.
    pub skewness: Option<f64>,
    /// Absent when a t distributed input has at most 4 degrees of freedom, or
    /// the output is constant.
    pub excess_kurtosis: Option<f64>,
    pub symmetric: Interval,
    pub shortest: Interval,
    /// q of 7.7.2: the number of sample steps an interval spans.
    pub coverage_count: u64,
    /// The t distributed inputs the formula reads, with their degrees of
    /// freedom, that make the mean and the standard deviation (<= 2), the
    /// skewness (<= 3) or the kurtosis (<= 4) not exist.
    pub heavy_tailed_inputs: Vec<(String, f64)>,
    pub validation: Option<ValidationReport>,
    /// The work the run did, in the units of [`super::cost`]: the static
    /// work of the trials evaluated and what they spent beyond it.
    pub work: u64,
}

struct Collector {
    values: Vec<f64>,
    tally: FailureTally,
    evaluated: u64,
    /// The static work of one trial ([`McModel::trial_cost`]).
    trial_cost: u64,
    /// The most work one trial can do ([`McModel::trial_bound`]).
    trial_bound: u64,
    /// The work limit of the run: the static work of the trials evaluated
    /// plus what they spent beyond it may not exceed it.
    work_limit: u64,
    /// What the trials evaluated so far spent beyond their static work.
    spent: u64,
    /// Whether the run stopped because it spent its work limit.
    exhausted: bool,
}

fn reserve_values(values: &mut Vec<f64>, additional: usize, ceiling: usize) -> Result<(), McError> {
    let out_of_memory = |needed: usize| McError::OutOfMemory {
        trials: u64::try_from(needed).unwrap_or(u64::MAX),
    };
    let needed = values
        .len()
        .checked_add(additional)
        .ok_or_else(|| out_of_memory(usize::MAX))?;
    if needed > ceiling {
        return Err(out_of_memory(needed));
    }
    if needed <= values.capacity() {
        return Ok(());
    }
    let target = min(max(needed, values.capacity().saturating_mul(2)), ceiling);
    values
        .try_reserve_exact(target.saturating_sub(values.len()))
        .map_err(|_| out_of_memory(target))
}

impl Collector {
    fn new(model: &McModel, work_limit: u64) -> Collector {
        Collector {
            values: Vec::new(),
            tally: FailureTally::default(),
            evaluated: 0,
            trial_cost: model.trial_cost(),
            trial_bound: model.trial_bound(),
            work_limit,
            spent: 0,
            exhausted: false,
        }
    }

    fn evaluate(
        &mut self,
        model: &McModel,
        seed: u64,
        count: u64,
        ceiling: usize,
    ) -> Result<(), McError> {
        let additional =
            usize::try_from(count).map_err(|_| McError::OutOfMemory { trials: count })?;
        reserve_values(&mut self.values, additional, ceiling)?;
        let mut workspace = model.workspace();
        workspace.spent = self.spent;
        let first = self.evaluated;
        let end = first
            .checked_add(count)
            .ok_or(McError::OutOfMemory { trials: count })?;
        for trial in first..end {
            // A trial starts only when it cannot take the work past the
            // limit: the static work of the trials so far, what they spent
            // beyond it, and the most this one can do (SPEC 7). So a run's
            // work never exceeds its limit, whatever the draws.
            let before = self
                .trial_cost
                .saturating_mul(trial)
                .saturating_add(workspace.spent);
            if before.saturating_add(self.trial_bound) > self.work_limit {
                self.evaluated = trial;
                self.spent = workspace.spent;
                self.exhausted = true;
                return Ok(());
            }
            match model.trial(seed, trial, &mut workspace) {
                Ok(value) => self.values.push(value),
                Err(Fault::Trial(failure)) => self.tally.record(trial, failure),
                Err(Fault::Internal) => {
                    return Err(McError::Internal {
                        what: "the program read a register that does not exist",
                    });
                }
            }
        }
        self.evaluated = end;
        self.spent = workspace.spent;
        Ok(())
    }

    fn check_policy(&self, policy: DomainPolicy) -> Result<(), McError> {
        if policy == DomainPolicy::Refuse
            && self.tally.total() > 0
            && let Some(first) = self.tally.first
        {
            return Err(McError::ModelUndefined {
                evaluated: self.evaluated,
                failed: self.tally.total(),
                first: first.failure,
            });
        }
        Ok(())
    }
}

fn sort_in_place(values: &mut [f64]) {
    values.sort_unstable_by(f64::total_cmp);
}

#[derive(Default)]
struct BatchEstimates {
    estimate: Vec<f64>,
    standard_uncertainty: Vec<f64>,
    symmetric_low: Vec<f64>,
    symmetric_high: Vec<f64>,
    shortest_low: Vec<f64>,
    shortest_high: Vec<f64>,
}

fn too_few(valid: usize, coverage_count: u64) -> McError {
    McError::TooFewTrials {
        valid: u64::try_from(valid).unwrap_or(u64::MAX),
        needed: coverage_count.saturating_add(1),
    }
}

impl McModel {
    /// Runs the procedure of `options` and summarises the sample, with no
    /// limit on its work.
    pub fn run(&self, options: &McOptions) -> Result<McReport, McError> {
        self.run_within(options, u64::MAX)
    }

    /// Runs the procedure of `options` within `work_limit` units of work
    /// (SPEC 7): the static work of the trials evaluated ([`McModel::
    /// trial_cost`] each) plus what they spent beyond it, counted trial by
    /// trial as it is spent. A fixed run that would pass the limit stops at
    /// the trial that passes it with [`McError::WorkExceeded`]; an adaptive
    /// one ends there, not stabilized, with the trials it has (and
    /// [`McError::WorkExceeded`] when they are too few for its coverage
    /// interval, or when the limit is spent before its first batch is
    /// complete). The caller checks the static work against the limit before
    /// the run; this is the part only the draws decide.
    pub fn run_within(&self, options: &McOptions, work_limit: u64) -> Result<McReport, McError> {
        match options.procedure {
            Procedure::Fixed { trials } => self.run_fixed(options, trials, work_limit),
            Procedure::Adaptive(adaptive) => self.run_adaptive(options, &adaptive, work_limit),
        }
    }

    fn run_fixed(
        &self,
        options: &McOptions,
        trials: u64,
        work_limit: u64,
    ) -> Result<McReport, McError> {
        if trials == 0 || trials > MAX_TRIALS {
            return Err(McError::InvalidOptions {
                reason: "the number of trials must be between 1 and 2^25",
            });
        }
        let mut collector = Collector::new(self, work_limit);
        collector.evaluate(self, options.seed, trials, usize_of(trials))?;
        if collector.exhausted {
            return Err(McError::WorkExceeded {
                evaluated: collector.evaluated,
            });
        }
        collector.check_policy(options.domain_policy)?;
        self.finish(options, collector, ProcedureOutcome::Fixed)
    }

    fn run_adaptive(
        &self,
        options: &McOptions,
        adaptive: &AdaptiveOptions,
        work_limit: u64,
    ) -> Result<McReport, McError> {
        if !(1..=15).contains(&adaptive.ndig) {
            return Err(McError::InvalidOptions {
                reason: "ndig must be between 1 and 15",
            });
        }
        if !(adaptive.tolerance_divisor.is_finite() && adaptive.tolerance_divisor >= 1.0) {
            return Err(McError::InvalidOptions {
                reason: "the tolerance divisor must be a finite number of at least 1",
            });
        }
        let probability = options.coverage_probability;
        let batch_trials = match adaptive.batch_trials {
            Some(batch) => batch,
            None => max(
                probability
                    .hundred_over_complement()
                    .ok_or(McError::InvalidOptions {
                        reason: "the coverage probability is too close to 1",
                    })?,
                MIN_BATCH_TRIALS,
            ),
        };
        if adaptive.minimum_batches < 2 {
            return Err(McError::InvalidOptions {
                reason: "the minimum number of batches must be at least 2",
            });
        }
        let moments_exist = self.mean_exists();
        if !moments_exist && adaptive.endpoints == StabilizationEndpoints::None {
            return Err(McError::InvalidOptions {
                reason: "a t distributed input with at most 2 degrees of freedom leaves no standard deviation: some interval endpoints must be tested",
            });
        }
        if batch_trials == 0 || adaptive.max_trials > MAX_TRIALS {
            return Err(McError::InvalidOptions {
                reason: "the batch must not be empty and the cap must not exceed 2^25 trials",
            });
        }
        if batch_trials.saturating_mul(adaptive.minimum_batches) > adaptive.max_trials {
            return Err(McError::InvalidOptions {
                reason: "the cap on trials must allow the minimum number of batches",
            });
        }
        let cap = usize_of(adaptive.max_trials);
        let mut collector = Collector::new(self, work_limit);
        let mut estimates = BatchEstimates::default();
        let mut running = Running::empty();
        let mut batches = 0u64;
        let mut achieved: Option<f64> = None;
        loop {
            let start = collector.values.len();
            collector.evaluate(self, options.seed, batch_trials, cap)?;
            collector.check_policy(options.domain_policy)?;
            if collector.exhausted {
                // The batch the limit cut short is not a batch: its trials
                // are in the sample, not in the test of 7.9.4. A run cut
                // before its first batch is complete has no batch at all
                // (and fewer trials than any fixed run may have): refused.
                if batches == 0 {
                    return Err(McError::WorkExceeded {
                        evaluated: collector.evaluated,
                    });
                }
                break;
            }
            batches = batches.saturating_add(1);
            let batch = collector.values.get_mut(start..).ok_or(McError::Internal {
                what: "a batch is out of range",
            })?;
            sort_in_place(batch);
            let batch_moments = moments(batch).ok_or(McError::NoValidTrials {
                evaluated: collector.evaluated,
            })?;
            let coverage_count = probability
                .coverage_count(u64::try_from(batch.len()).unwrap_or(u64::MAX))
                .ok_or(McError::Internal {
                    what: "the coverage count overflowed",
                })?;
            let symmetric = symmetric_interval(batch, coverage_count)
                .ok_or_else(|| too_few(batch.len(), coverage_count))?;
            let shortest = shortest_interval(batch, coverage_count)
                .ok_or_else(|| too_few(batch.len(), coverage_count))?;
            estimates.estimate.push(batch_moments.mean);
            estimates
                .standard_uncertainty
                .push(batch_moments.standard_deviation().unwrap_or(0.0));
            estimates.symmetric_low.push(symmetric.low);
            estimates.symmetric_high.push(symmetric.high);
            estimates.shortest_low.push(shortest.low);
            estimates.shortest_high.push(shortest.high);
            running.merge(&batch_moments);
            achieved = achieved_tolerance(adaptive, moments_exist, &estimates);
            if batches >= adaptive.minimum_batches
                && reached(
                    adaptive,
                    moments_exist,
                    &estimates,
                    &running,
                    achieved,
                    true,
                )
            {
                break;
            }
            let next_total = collector
                .evaluated
                .checked_add(batch_trials)
                .ok_or(McError::OutOfMemory { trials: u64::MAX })?;
            if next_total > adaptive.max_trials {
                break;
            }
        }
        let errors = standard_errors(&estimates);
        let stabilized = batches >= adaptive.minimum_batches
            && reached(
                adaptive,
                moments_exist,
                &estimates,
                &running,
                achieved,
                false,
            );
        let exhausted = collector.exhausted;
        let evaluated = collector.evaluated;
        let report = self.finish(
            options,
            collector,
            ProcedureOutcome::Adaptive(AdaptiveOutcome {
                batch_trials,
                batches,
                stabilized,
                achieved_tolerance: achieved,
                work_exhausted: exhausted,
                ndig: adaptive.ndig,
                tolerance_divisor: adaptive.tolerance_divisor,
                tolerance_basis: match (moments_exist, adaptive.reference_uncertainty) {
                    (true, Some(value)) => ToleranceBasis::Reference(value),
                    (true, None) => ToleranceBasis::StandardUncertainty,
                    (false, _) => ToleranceBasis::HalfLengthOfSymmetricInterval,
                },
                delta: None,
                test_tolerance: None,
                standard_errors: errors,
            }),
        );
        match report {
            Err(McError::TooFewTrials { .. }) if exhausted => {
                Err(McError::WorkExceeded { evaluated })
            }
            other => other,
        }
    }

    fn finish(
        &self,
        options: &McOptions,
        collector: Collector,
        mut procedure: ProcedureOutcome,
    ) -> Result<McReport, McError> {
        let Collector {
            mut values,
            tally,
            evaluated,
            trial_cost,
            spent,
            ..
        } = collector;
        let work = trial_cost.saturating_mul(evaluated).saturating_add(spent);
        if values.is_empty() {
            return Err(McError::NoValidTrials { evaluated });
        }
        sort_in_place(&mut values);
        let valid = values.len();
        let summary: SampleSummary =
            summarize(&values, options.coverage_probability).ok_or_else(|| {
                let coverage = options
                    .coverage_probability
                    .coverage_count(u64::try_from(valid).unwrap_or(u64::MAX))
                    .unwrap_or(0);
                too_few(valid, coverage)
            })?;
        let minimum = values.first().copied().unwrap_or(f64::NAN);
        let maximum = values.last().copied().unwrap_or(f64::NAN);
        let limiting = |bound: f64| -> Vec<(String, f64)> {
            self.t_inputs()
                .iter()
                .filter(|(_, degrees)| *degrees <= bound)
                .cloned()
                .collect()
        };
        let no_mean = !limiting(2.0).is_empty();
        let no_skewness = !limiting(3.0).is_empty();
        let no_kurtosis = !limiting(4.0).is_empty();
        let heavy_tailed_inputs = limiting(4.0);
        let moments: Moments = summary.moments;
        let standard_uncertainty = if no_mean {
            None
        } else {
            moments.standard_deviation()
        };
        let mean = if no_mean || !moments.mean.is_finite() {
            None
        } else {
            Some(moments.mean)
        };
        if let ProcedureOutcome::Adaptive(outcome) = &mut procedure {
            let of = |value: Option<f64>| value.and_then(|v| numerical_tolerance(v, outcome.ndig));
            let unscaled = match outcome.tolerance_basis {
                ToleranceBasis::Reference(value) => {
                    finer(of(Some(value)), of(standard_uncertainty))
                }
                ToleranceBasis::StandardUncertainty => of(standard_uncertainty),
                ToleranceBasis::HalfLengthOfSymmetricInterval => {
                    of(Some((summary.symmetric.high - summary.symmetric.low) / 2.0))
                }
            };
            outcome.delta = unscaled;
            outcome.test_tolerance = unscaled.map(|value| value / outcome.tolerance_divisor);
        }
        let validation = options.validation.map(|request| {
            let delta = standard_uncertainty
                .and_then(|deviation| numerical_tolerance(deviation, request.ndig));
            let chosen = match request.interval {
                IntervalKind::ProbabilisticallySymmetric => summary.symmetric,
                IntervalKind::Shortest => summary.shortest,
            };
            // The endpoints' standard errors, from the order statistics
            // around them (`validation`); a constant sample has none.
            let low_error =
                order_statistic_standard_error(&values, chosen.first_rank).unwrap_or(0.0);
            let high_error = order_statistic_standard_error(
                &values,
                chosen.first_rank.saturating_add(summary.coverage_count),
            )
            .unwrap_or(0.0);
            let compare = |gum| {
                delta.map(|value| validate_with_errors(gum, &chosen, value, low_error, high_error))
            };
            ValidationReport {
                ndig: request.ndig,
                interval: request.interval,
                delta,
                interval_low: chosen.low,
                interval_high: chosen.high,
                standard_error_low: low_error,
                standard_error_high: high_error,
                gum: request.gum.and_then(compare),
                second_order: request.second_order.and_then(compare),
            }
        });
        Ok(McReport {
            seed: options.seed,
            coverage_probability: options.coverage_probability,
            trials: evaluated,
            valid_trials: u64::try_from(valid).unwrap_or(u64::MAX),
            failures: tally,
            procedure,
            mean,
            standard_uncertainty,
            median: summary.median,
            minimum,
            maximum,
            skewness: if no_skewness {
                None
            } else {
                moments.skewness()
            },
            excess_kurtosis: if no_kurtosis {
                None
            } else {
                moments.excess_kurtosis()
            },
            symmetric: summary.symmetric,
            shortest: summary.shortest,
            coverage_count: summary.coverage_count,
            heavy_tailed_inputs,
            validation,
            work,
        })
    }
}

/// A fixed run of several models on the same trials (a joint run, SPEC
/// 4.4): what each model's run reported, and the values of every trial
/// aligned across the models (NaN where a model is undefined).
#[derive(Clone, Debug)]
pub struct JointOutcome {
    pub reports: Vec<Result<McReport, McError>>,
    pub values: Vec<Vec<f64>>,
    /// The work of the run: every model's trials and what they spent
    /// beyond their static work, and `shared_trial_work` per trial.
    pub work: u64,
}

/// The most values a joint run may keep, models times trials: 2^25, the
/// sample of the largest single run (the module's memory, module
/// documentation).
pub const MAX_JOINT_VALUES: u64 = 1 << 25;

/// `trials` trials of every model in `models` under one seed (each
/// `options[k]` has the run's seed and a fixed procedure), within
/// `work_limit`, and `shared_trial_work` more per trial for what the caller
/// does with the aligned values. A trial starts only when the work so far,
/// every model's trial at its worst and the shared work stay within the
/// limit; a run that cannot finish is [`McError::WorkExceeded`]. Each
/// model's report is that of its own fixed run of `trials` trials: the same
/// values, sorted, summarised and validated as [`McModel::run`] does.
pub fn run_fixed_joint(
    models: &[&McModel],
    options: &[McOptions],
    trials: u64,
    work_limit: u64,
    shared_trial_work: u64,
) -> Result<JointOutcome, McError> {
    if trials == 0 || trials > MAX_TRIALS || models.len() != options.len() {
        return Err(McError::InvalidOptions {
            reason: "a joint run needs 1 to 2^25 trials and options per model",
        });
    }
    let count = u64::try_from(models.len()).unwrap_or(u64::MAX);
    if trials.saturating_mul(count) > MAX_JOINT_VALUES {
        return Err(McError::OutOfMemory {
            trials: trials.saturating_mul(count),
        });
    }
    let seed = options.first().map_or(0, |first| first.seed);
    let static_work = models
        .iter()
        .map(|model| model.trial_cost())
        .fold(shared_trial_work, u64::saturating_add);
    let bound = models
        .iter()
        .map(|model| model.trial_bound())
        .fold(shared_trial_work, u64::saturating_add);
    let length = usize_of(trials);
    let mut values: Vec<Vec<f64>> = Vec::with_capacity(models.len());
    for _ in models {
        let mut row = Vec::new();
        row.try_reserve_exact(length)
            .map_err(|_| McError::OutOfMemory { trials })?;
        values.push(row);
    }
    let mut workspaces: Vec<Workspace> = models.iter().map(|model| model.workspace()).collect();
    let mut tallies = vec![FailureTally::default(); models.len()];
    for trial in 0..trials {
        let spent = workspaces
            .iter()
            .map(|workspace| workspace.spent)
            .fold(0_u64, u64::saturating_add);
        let before = static_work.saturating_mul(trial).saturating_add(spent);
        if before.saturating_add(bound) > work_limit {
            return Err(McError::WorkExceeded { evaluated: trial });
        }
        for (((model, workspace), row), tally) in models
            .iter()
            .zip(workspaces.iter_mut())
            .zip(values.iter_mut())
            .zip(tallies.iter_mut())
        {
            match model.trial(seed, trial, workspace) {
                Ok(value) => row.push(value),
                Err(Fault::Trial(failure)) => {
                    tally.record(trial, failure);
                    row.push(f64::NAN);
                }
                Err(Fault::Internal) => {
                    return Err(McError::Internal {
                        what: "the program read a register that does not exist",
                    });
                }
            }
        }
    }
    let spent = workspaces
        .iter()
        .map(|workspace| workspace.spent)
        .fold(0_u64, u64::saturating_add);
    let work = static_work.saturating_mul(trials).saturating_add(spent);
    let mut reports = Vec::with_capacity(models.len());
    for (((model, run), row), (tally, workspace)) in models
        .iter()
        .zip(options)
        .zip(&values)
        .zip(tallies.into_iter().zip(&workspaces))
    {
        let mut sample = Vec::new();
        let defined = row.iter().filter(|value| !value.is_nan()).count();
        sample
            .try_reserve_exact(defined)
            .map_err(|_| McError::OutOfMemory { trials })?;
        sample.extend(row.iter().copied().filter(|value| !value.is_nan()));
        let collector = Collector {
            values: sample,
            tally,
            evaluated: trials,
            trial_cost: model.trial_cost(),
            trial_bound: model.trial_bound(),
            work_limit,
            spent: workspace.spent,
            exhausted: false,
        };
        reports.push(
            collector
                .check_policy(run.domain_policy)
                .and_then(|()| model.finish(run, collector, ProcedureOutcome::Fixed)),
        );
    }
    Ok(JointOutcome {
        reports,
        values,
        work,
    })
}

fn usize_of(trials: u64) -> usize {
    usize::try_from(trials).unwrap_or(usize::MAX)
}

/// Twice the largest standard deviation (of the average over the batches)
/// among the values the test of 7.9.4 k) looks at: the tolerance the run has
/// reached. `None` before two batches.
fn achieved_tolerance(
    adaptive: &AdaptiveOptions,
    moments_exist: bool,
    estimates: &BatchEstimates,
) -> Option<f64> {
    let errors = standard_errors(estimates)?;
    let mut tested = Vec::new();
    if moments_exist {
        tested.push(errors.estimate);
        tested.push(errors.standard_uncertainty);
    }
    match adaptive.endpoints {
        StabilizationEndpoints::Symmetric => {
            tested.push(errors.symmetric_low);
            tested.push(errors.symmetric_high);
        }
        StabilizationEndpoints::Shortest => {
            tested.push(errors.shortest_low);
            tested.push(errors.shortest_high);
        }
        StabilizationEndpoints::Both => {
            tested.push(errors.symmetric_low);
            tested.push(errors.symmetric_high);
            tested.push(errors.shortest_low);
            tested.push(errors.shortest_high);
        }
        StabilizationEndpoints::None => {}
    }
    Some(2.0 * tested.into_iter().fold(0.0, binary64::max))
}

/// The finer of two tolerances (either may be absent).
fn finer(a: Option<f64>, b: Option<f64>) -> Option<f64> {
    match (a, b) {
        (Some(a), Some(b)) => Some(binary64::min(a, b)),
        (a, None) => a,
        (None, b) => b,
    }
}

/// The test of 7.9.4 k): the achieved tolerance at most delta of 7.9.2,
/// divided by the options' divisor when `divided` (the test that ends the
/// run) and undivided otherwise (whether the run stabilized). Where the
/// moments exist, delta is formed from u(y) over all the trials so far
/// (7.9.2 to the letter) and, when the options give a reference uncertainty
/// (the exact GUM u_c), it is the finer of that and the delta of the
/// reference: the reference fixes it so that it cannot jump tenfold coarser
/// when the run's u(y) crosses a power of ten, and u(y) keeps it fine enough
/// for the run's own validation (whose delta is u(y)'s, 8.1.3) when u_c is
/// far above u(y). Where the standard deviation does not exist, delta is
/// formed from the mean over the batches of the half-length of the symmetric
/// interval.
fn reached(
    adaptive: &AdaptiveOptions,
    moments_exist: bool,
    estimates: &BatchEstimates,
    running: &Running,
    achieved: Option<f64>,
    divided: bool,
) -> bool {
    let Some(achieved) = achieved else {
        return false;
    };
    let tolerance = if moments_exist {
        let running_delta =
            numerical_tolerance(running.standard_deviation().unwrap_or(0.0), adaptive.ndig);
        match adaptive.reference_uncertainty {
            Some(reference) => finer(numerical_tolerance(reference, adaptive.ndig), running_delta),
            None => running_delta,
        }
    } else {
        numerical_tolerance(
            mean_half_length(&estimates.symmetric_low, &estimates.symmetric_high),
            adaptive.ndig,
        )
    };
    match tolerance {
        Some(delta) => {
            let tolerance = if divided {
                delta / adaptive.tolerance_divisor
            } else {
                delta
            };
            achieved <= tolerance
        }
        None => achieved == 0.0,
    }
}

fn mean_half_length(low: &[f64], high: &[f64]) -> f64 {
    let count = binary64::usize_to_f64(low.len());
    if count == 0.0 {
        return 0.0;
    }
    let mut sum = Compensated::default();
    for (low, high) in low.iter().zip(high.iter()) {
        sum.add((high - low) / 2.0);
    }
    sum.total() / count
}

fn standard_errors(estimates: &BatchEstimates) -> Option<StandardErrors> {
    Some(StandardErrors {
        estimate: standard_error_of_mean(&estimates.estimate)?,
        standard_uncertainty: standard_error_of_mean(&estimates.standard_uncertainty)?,
        symmetric_low: standard_error_of_mean(&estimates.symmetric_low)?,
        symmetric_high: standard_error_of_mean(&estimates.symmetric_high)?,
        shortest_low: standard_error_of_mean(&estimates.shortest_low)?,
        shortest_high: standard_error_of_mean(&estimates.shortest_high)?,
    })
}

#[cfg(test)]
mod tests;
