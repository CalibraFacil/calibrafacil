//! A measurement model ready for Monte Carlo: the compiled formula and the
//! way each input is drawn.
//!
//! The model is immutable; a trial is a pure function of `(model, seed,
//! trial index)`. The [`Workspace`] only holds the scratch memory one
//! evaluation needs, so that a run allocates nothing per trial.

use super::distribution::{Distribution, InputSpec, JointSampler, Sampler};
use super::error::{FailureKind, McError, TrialFailure};
use super::philox::{Stream, stream_key};
use super::program::{Fault, FormulaTree, Program};

#[derive(Clone, Debug)]
enum Source {
    Independent(Sampler),
    Joint(JointSampler),
}

#[derive(Clone, Debug)]
struct Unit {
    /// The stream of the input: `philox::stream_key` of its (first) symbol.
    stream: u64,
    source: Source,
    targets: Vec<Option<usize>>,
}

/// The scratch memory of one evaluation at a time.
#[derive(Clone, Debug)]
pub struct Workspace {
    registers: Vec<f64>,
    deviates: Vec<f64>,
    values: Vec<f64>,
    /// The work the trials run in this workspace did beyond their static
    /// cost ([`McModel::trial_cost`]), in the units of [`super::cost`]: a
    /// function of the draws alone.
    pub spent: u64,
}

/// A compiled model and its input samplers.
#[derive(Clone, Debug)]
pub struct McModel {
    program: Program,
    units: Vec<Unit>,
    heaviest_tail: Vec<(String, f64)>,
}

const DRAW_OVERFLOW: TrialFailure = TrialFailure {
    kind: FailureKind::NonFinite,
    site: "draw",
};

impl McModel {
    /// Compiles `formula` and prepares the inputs. The stream of an entry is
    /// `philox::stream_key` of its first symbol (two entries whose streams
    /// coincide are [`McError::StreamCollision`]); the symbols of all the
    /// entries, in order, are the variables of the formula.
    pub fn new<T: FormulaTree + ?Sized>(
        formula: &T,
        inputs: &[InputSpec],
    ) -> Result<McModel, McError> {
        let mut symbols: Vec<String> = Vec::new();
        for input in inputs {
            for symbol in input.symbols() {
                if symbols.iter().any(|known| known == symbol) {
                    return Err(McError::DuplicateSymbol {
                        name: symbol.to_owned(),
                    });
                }
                symbols.push(symbol.to_owned());
            }
        }
        let program = Program::compile(formula, &symbols)?;
        let mut units = Vec::with_capacity(inputs.len());
        let mut heaviest_tail = Vec::new();
        let mut next_quantity = 0usize;
        let mut streams: Vec<(u64, &str)> = Vec::with_capacity(inputs.len());
        for input in inputs {
            let first = input.symbols().first().copied().unwrap_or_default();
            let stream = stream_key(first);
            if let Some((_, other)) = streams.iter().find(|(key, _)| *key == stream) {
                return Err(McError::StreamCollision {
                    first: (*other).to_owned(),
                    second: first.to_owned(),
                });
            }
            streams.push((stream, first));
            match input {
                InputSpec::Independent {
                    symbol,
                    distribution,
                } => {
                    let sampler = Sampler::new(symbol, distribution)?;
                    let quantity = next_quantity;
                    next_quantity = next_quantity.saturating_add(1);
                    let used = program.references(quantity);
                    if used
                        && let Distribution::StudentT {
                            degrees_of_freedom, ..
                        } = *distribution
                        && degrees_of_freedom.is_finite()
                    {
                        heaviest_tail.push((symbol.clone(), degrees_of_freedom));
                    }
                    units.push(Unit {
                        stream,
                        source: Source::Independent(sampler),
                        targets: vec![used.then_some(quantity)],
                    });
                }
                InputSpec::JointGaussian {
                    symbols: joint_symbols,
                    means,
                    covariance,
                } => {
                    let sampler = JointSampler::new(joint_symbols, means, covariance)?;
                    let mut targets = Vec::with_capacity(joint_symbols.len());
                    for _ in joint_symbols {
                        let quantity = next_quantity;
                        next_quantity = next_quantity.saturating_add(1);
                        targets.push(program.references(quantity).then_some(quantity));
                    }
                    units.push(Unit {
                        stream,
                        source: Source::Joint(sampler),
                        targets,
                    });
                }
            }
        }
        Ok(McModel {
            program,
            units,
            heaviest_tail,
        })
    }

    /// The work of one trial, in the units of [`super::cost`]: the draws of
    /// every input the formula reads, and one run of the program. A function
    /// of the compiled model alone.
    #[must_use]
    pub fn trial_cost(&self) -> u64 {
        let draws = self
            .units
            .iter()
            .filter(|unit| unit.targets.iter().any(Option::is_some))
            .map(|unit| match &unit.source {
                Source::Independent(sampler) => sampler.cost(),
                Source::Joint(sampler) => sampler.cost(),
            })
            .fold(0_u64, u64::saturating_add);
        draws
            .saturating_add(self.program.cost())
            .saturating_add(super::cost::TRIAL)
    }

    /// The most work one trial can do: its static work and the most its
    /// data-dependent paths can add (`Program::extra_bound`).
    #[must_use]
    pub fn trial_bound(&self) -> u64 {
        self.trial_cost().saturating_add(self.program.extra_bound())
    }

    /// The most work a run of `trials` trials can do (SPEC 7): a run starts a
    /// trial only when the work so far and [`McModel::trial_bound`] stay
    /// within its limit, so a run whose static work is `(trials − 1)` times
    /// [`McModel::trial_cost`] has room for the last trial at its worst.
    #[must_use]
    pub fn run_cost(&self, trials: u64) -> u64 {
        if trials == 0 {
            return 0;
        }
        trials
            .saturating_sub(1)
            .saturating_mul(self.trial_cost())
            .saturating_add(self.trial_bound())
    }

    /// The most trials a run of this model may have within `limit` units:
    /// the largest `T` with [`McModel::run_cost`]`(T) <= limit`.
    #[must_use]
    pub fn trials_within(&self, limit: u64) -> u64 {
        let Some(room) = limit.checked_sub(self.trial_bound()) else {
            return 0;
        };
        room.checked_div(self.trial_cost())
            .unwrap_or(u64::MAX)
            .saturating_add(1)
    }

    /// The compiled program.
    #[must_use]
    pub fn program(&self) -> &Program {
        &self.program
    }

    /// Whether the mean and the standard deviation of the output exist as far
    /// as the inputs say: no t distributed input the formula reads has 2
    /// degrees of freedom or fewer.
    #[must_use]
    pub fn mean_exists(&self) -> bool {
        !self
            .heaviest_tail
            .iter()
            .any(|(_, degrees)| *degrees <= 2.0)
    }

    /// The symbols the formula reads that are t distributed with a finite
    /// number of degrees of freedom, and those degrees.
    #[must_use]
    pub fn t_inputs(&self) -> &[(String, f64)] {
        &self.heaviest_tail
    }

    #[must_use]
    pub fn workspace(&self) -> Workspace {
        Workspace {
            registers: self.program.registers(),
            deviates: Vec::new(),
            values: Vec::new(),
            spent: 0,
        }
    }

    /// The model value of trial `trial` of the run `seed`: draws every input
    /// the formula reads (draw `d` of input `j` is
    /// `philox::uniform_at(seed, trial, j, d)`), then runs the program.
    pub fn trial(&self, seed: u64, trial: u64, workspace: &mut Workspace) -> Result<f64, Fault> {
        for unit in &self.units {
            if unit.targets.iter().all(Option::is_none) {
                continue;
            }
            let mut stream = Stream::new(seed, trial, unit.stream);
            match &unit.source {
                Source::Independent(sampler) => {
                    let value = sampler.sample(&mut stream);
                    for target in unit.targets.iter().flatten() {
                        store(&mut workspace.registers, *target, value)?;
                    }
                }
                Source::Joint(sampler) => {
                    sampler.sample(&mut stream, &mut workspace.deviates, &mut workspace.values);
                    for (target, value) in unit.targets.iter().zip(workspace.values.iter()) {
                        if let Some(register) = target {
                            store(&mut workspace.registers, *register, *value)?;
                        }
                    }
                }
            }
        }
        self.program
            .run(&mut workspace.registers, &mut workspace.spent)
    }
}

fn store(registers: &mut [f64], register: usize, value: f64) -> Result<(), Fault> {
    if !value.is_finite() {
        return Err(Fault::Trial(DRAW_OVERFLOW));
    }
    match registers.get_mut(register) {
        Some(slot) => {
            *slot = value;
            Ok(())
        }
        None => Err(Fault::Internal),
    }
}
