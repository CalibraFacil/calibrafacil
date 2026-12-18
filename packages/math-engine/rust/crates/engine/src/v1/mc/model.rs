//! A measurement model ready for Monte Carlo: the compiled formula and the
//! way each input is drawn.
//!
//! The model is immutable; a trial is a pure function of `(model, seed,
//! trial index)`. The [`Workspace`] only holds the scratch memory one
//! evaluation needs, so that a run allocates nothing per trial.

use super::distribution::{Distribution, InputSpec, JointSampler, Sampler};
use super::error::{FailureKind, McError, TrialFailure};
use super::philox::Stream;
use super::program::{Fault, FormulaTree, Program};

#[derive(Clone, Debug)]
enum Source {
    Independent(Sampler),
    Joint(JointSampler),
}

#[derive(Clone, Debug)]
struct Unit {
    stream: u32,
    source: Source,
    targets: Vec<Option<usize>>,
}

/// The scratch memory of one evaluation at a time.
#[derive(Clone, Debug)]
pub struct Workspace {
    registers: Vec<f64>,
    deviates: Vec<f64>,
    values: Vec<f64>,
}

/// A compiled model and its input samplers.
#[derive(Clone, Debug)]
pub struct McModel {
    program: Program,
    symbols: Vec<String>,
    units: Vec<Unit>,
    heaviest_tail: Vec<(String, f64)>,
}

const DRAW_OVERFLOW: TrialFailure = TrialFailure {
    kind: FailureKind::NonFinite,
    site: "draw",
};

impl McModel {
    /// Compiles `formula` and prepares the inputs. The position of an entry
    /// of `inputs` is its stream index `j`; the symbols of all the entries,
    /// in order, are the variables of the formula.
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
        for (position, input) in inputs.iter().enumerate() {
            let stream = u32::try_from(position).map_err(|_| McError::InvalidOptions {
                reason: "too many inputs",
            })?;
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
            symbols,
            units,
            heaviest_tail,
        })
    }

    /// The symbols of the quantities, in input order.
    #[must_use]
    pub fn symbols(&self) -> &[String] {
        &self.symbols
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
        self.program.run(&mut workspace.registers)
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
