//! The formula as a flat list of operations, with what each depends on.
//!
//! The tree is read through [`FormulaTree`], the same trait the Monte Carlo
//! compiler reads (`tree`), with an explicit stack (a chain of operators as long as the
//! limits allow cannot exhaust the call stack). Every node becomes one
//! operation whose register is its own position; `+x` is `x`. A node's
//! *dependencies* are the set of active inputs (included, referenced, of
//! nonzero standard uncertainty) it depends on, as a bit set; it is computed
//! while the list is built and is what lets a pass skip every node that does
//! not depend on the two inputs it differentiates.
//!
//! ## Bounds
//!
//! [`Program::run_bounded`] runs the program at the estimates and gives every
//! value reached a bound on its error (`bounded.rs`): an input starts with the
//! bound its caller gives (half a unit in the last place: the estimate is the
//! double nearest to a decimal); a literal of the formula with none when its
//! decimal is exactly a double and half a unit otherwise; `pi()` half a unit;
//! the four operations, the powers and the smooth functions by the rules of
//! `bounded.rs`; `abs`, `min`, `max` move their result by no more than their
//! arguments move; `floor`, `ceil`, `round` move by no more than they move
//! between the ends of the argument's interval (they are monotone);
//! `student_t_inverse_2t`, when its degrees of freedom truncate to one integer
//! over their interval, within the larger of its certified distances to the
//! exact quantile at the two ends of its probability's interval (the quantile
//! falls as the probability rises, so the exact value at the exact
//! probability lies between the two; `certify.rs`), unknown otherwise. `x - x` of one input is exactly
//! zero. An `if_zero` whose test is not
//! known to be zero or not zero has an unknown result.
//!
//! `if_zero(test, then, else)` evaluates only the branch taken, as the Monte
//! Carlo program does, with jumps: a `Slot` that holds the result, the test,
//! a `Branch` past the then-block, a `Move` from each block into the slot. The
//! functions without a derivative (`abs`, `floor`, `ceil`, `round`, `min`,
//! `max`, `student_t_inverse_2t`, `if_zero`) must not depend on an active
//! input: compiling such a node is [`SecondOrderError::NonSmooth`]. So no
//! control operation and no such function is ever on the path of a pass.

use std::f64::consts::PI;

use crate::tree::{BinaryOp, FormulaTree, Function, NodeView, Number};

use super::bounded::{self, Bounded};
use super::certify::{Certified, Certify};
use super::error::{Fail, SecondOrderError};
use super::scalar::{self, FlatBinaryFn, FlatFn, SmoothFn};
use crate::binary64;

/// The most nodes a formula may have (the same ceiling as the Monte Carlo
/// compiler's).
pub const MAX_NODES: usize = 100_000;

/// One operation; its operands are positions of earlier operations.
#[derive(Clone, Copy, Debug)]
pub(super) enum Op {
    /// A constant and the bound on its error (zero when it is exact).
    Const(f64, f64),
    Input(usize),
    Negate(usize),
    Add(usize, usize),
    Subtract(usize, usize),
    Multiply(usize, usize),
    Divide(usize, usize),
    Power(usize, usize),
    Smooth(SmoothFn, usize),
    Flat(FlatFn, usize),
    FlatBinary(FlatBinaryFn, usize, usize),
    Slot,
    /// Jumps to `else_start` unless `test` is zero; `slot` is the register
    /// of the `if_zero` the branch decides.
    Branch {
        test: usize,
        else_start: usize,
        slot: usize,
    },
    Move {
        destination: usize,
        source: usize,
    },
    Jump {
        target: usize,
    },
}

const LOST: SecondOrderError = SecondOrderError::Internal {
    what: "the formula compiler lost an operand",
};

const BAD_ARITY: SecondOrderError = SecondOrderError::InvalidFormula {
    reason: "a function has the wrong number of arguments",
};

enum Task<N> {
    Visit(N),
    Negate,
    Binary(BinaryOp),
    Call(Function, usize),
    IfTest {
        slot: usize,
        then_node: N,
        else_node: N,
    },
    IfThen {
        slot: usize,
        branch: usize,
        else_node: N,
    },
    IfElse {
        slot: usize,
        jump: usize,
    },
}

/// A compiled formula.
#[derive(Clone, Debug)]
pub(super) struct Program {
    pub(super) ops: Vec<Op>,
    deps: Vec<u64>,
    words: usize,
    pub(super) root: usize,
    pub(super) referenced: Vec<bool>,
}

struct Builder {
    ops: Vec<Op>,
    deps: Vec<u64>,
    words: usize,
}

fn bit_mask(bit: usize) -> u64 {
    let offset = u32::try_from(bit % 64).unwrap_or(0);
    1_u64.wrapping_shl(offset)
}

impl Builder {
    fn cell(&self, row: usize, word: usize) -> usize {
        row.saturating_mul(self.words).saturating_add(word)
    }

    fn push(
        &mut self,
        op: Op,
        operands: &[usize],
        own_input: Option<usize>,
    ) -> Result<usize, SecondOrderError> {
        let index = self.ops.len();
        for word in 0..self.words {
            let mut value = 0_u64;
            for &operand in operands {
                value |= self
                    .deps
                    .get(self.cell(operand, word))
                    .copied()
                    .ok_or(LOST)?;
            }
            if let Some(input) = own_input
                && input / 64 == word
            {
                value |= bit_mask(input);
            }
            self.deps.push(value);
        }
        self.ops.push(op);
        Ok(index)
    }

    fn row_is_empty(&self, row: usize) -> Result<bool, SecondOrderError> {
        for word in 0..self.words {
            if self.deps.get(self.cell(row, word)).copied().ok_or(LOST)? != 0 {
                return Ok(false);
            }
        }
        Ok(true)
    }

    fn merge_into(&mut self, destination: usize, source: usize) -> Result<(), SecondOrderError> {
        for word in 0..self.words {
            let value = self
                .deps
                .get(self.cell(source, word))
                .copied()
                .ok_or(LOST)?;
            let at = self.cell(destination, word);
            let slot = self.deps.get_mut(at).ok_or(LOST)?;
            *slot |= value;
        }
        Ok(())
    }

    fn require_smooth(&self, row: usize, function: &'static str) -> Result<(), SecondOrderError> {
        if self.row_is_empty(row)? {
            Ok(())
        } else {
            Err(SecondOrderError::NonSmooth { function })
        }
    }

    fn patch(&mut self, at: usize, new_target: usize) -> Result<(), SecondOrderError> {
        match self.ops.get_mut(at) {
            Some(Op::Branch { else_start, .. }) => {
                *else_start = new_target;
                Ok(())
            }
            Some(Op::Jump { target }) => {
                *target = new_target;
                Ok(())
            }
            _ => Err(LOST),
        }
    }
}

fn smooth_function_of(function: Function) -> Option<SmoothFn> {
    Some(match function {
        Function::Sqrt => SmoothFn::Sqrt,
        Function::Sin => SmoothFn::Sin,
        Function::Cos => SmoothFn::Cos,
        Function::Tan => SmoothFn::Tan,
        Function::Asin => SmoothFn::Asin,
        Function::Acos => SmoothFn::Acos,
        Function::Atan => SmoothFn::Atan,
        Function::Log => SmoothFn::Log,
        Function::Log10 => SmoothFn::Log10,
        Function::Exp => SmoothFn::Exp,
        _ => return None,
    })
}

fn flat_function_of(function: Function) -> Option<FlatFn> {
    Some(match function {
        Function::Abs => FlatFn::Abs,
        Function::Floor => FlatFn::Floor,
        Function::Ceil => FlatFn::Ceil,
        Function::Round => FlatFn::Round,
        _ => return None,
    })
}

impl Program {
    /// Compiles `root`. `symbols[i]` names input `i`; `candidate[i]` is
    /// whether input `i` is included and has a nonzero standard uncertainty.
    pub(super) fn compile<T: FormulaTree + ?Sized>(
        tree: &T,
        symbols: &[&str],
        candidate: &[bool],
    ) -> Result<Program, SecondOrderError> {
        let words = (symbols.len() / 64).saturating_add(1);
        let mut builder = Builder {
            ops: Vec::new(),
            deps: Vec::new(),
            words,
        };
        let mut referenced = vec![false; symbols.len()];
        let mut tasks: Vec<Task<T::Node<'_>>> = vec![Task::Visit(tree.root())];
        let mut operands: Vec<usize> = Vec::new();
        let mut visited = 0_usize;
        while let Some(task) = tasks.pop() {
            match task {
                Task::Visit(node) => {
                    visited = visited.saturating_add(1);
                    if visited > MAX_NODES {
                        return Err(SecondOrderError::InvalidFormula {
                            reason: "the formula has too many nodes",
                        });
                    }
                    let view = tree
                        .view(node)
                        .map_err(|error| SecondOrderError::InvalidFormula { reason: error.what })?;
                    match view {
                        NodeView::Number(number) => {
                            let value = number.to_f64();
                            if !value.is_finite() {
                                return Err(SecondOrderError::LiteralOverflow);
                            }
                            let bound = match number {
                                Number::Binary64(_) => 0.0,
                                Number::Bounded { bound, .. } => bound,
                                Number::Decimal(text) => {
                                    if decimal_is(text, value) {
                                        0.0
                                    } else {
                                        bounded::rounding(value)
                                    }
                                }
                            };
                            operands.push(builder.push(Op::Const(value, bound), &[], None)?);
                        }
                        NodeView::Variable(name) => {
                            let index = symbols
                                .iter()
                                .position(|symbol| *symbol == name)
                                .ok_or_else(|| SecondOrderError::UnknownSymbol {
                                    name: name.to_owned(),
                                })?;
                            if let Some(flag) = referenced.get_mut(index) {
                                *flag = true;
                            }
                            let active = candidate.get(index).copied().unwrap_or(false);
                            let own = if active { Some(index) } else { None };
                            operands.push(builder.push(Op::Input(index), &[], own)?);
                        }
                        NodeView::Negate(argument) => {
                            tasks.push(Task::Negate);
                            tasks.push(Task::Visit(argument));
                        }
                        NodeView::Identity(argument) => tasks.push(Task::Visit(argument)),
                        NodeView::Binary(operator, left, right) => {
                            tasks.push(Task::Binary(operator));
                            tasks.push(Task::Visit(right));
                            tasks.push(Task::Visit(left));
                        }
                        NodeView::Call(Function::IfZero, args) => {
                            let [test, then_node, else_node] = args[..] else {
                                return Err(BAD_ARITY);
                            };
                            let slot = builder.push(Op::Slot, &[], None)?;
                            tasks.push(Task::IfTest {
                                slot,
                                then_node,
                                else_node,
                            });
                            tasks.push(Task::Visit(test));
                        }
                        NodeView::Call(Function::Pi, args) => {
                            if !args.is_empty() {
                                return Err(BAD_ARITY);
                            }
                            operands.push(builder.push(
                                Op::Const(PI, bounded::rounding(PI)),
                                &[],
                                None,
                            )?);
                        }
                        NodeView::Call(function, args) => {
                            let arity_ok = match function {
                                Function::Min | Function::Max => !args.is_empty(),
                                Function::StudentTInverse2t => args.len() == 2,
                                _ => args.len() == 1,
                            };
                            if !arity_ok {
                                return Err(BAD_ARITY);
                            }
                            tasks.push(Task::Call(function, args.len()));
                            for &argument in args.iter().rev() {
                                tasks.push(Task::Visit(argument));
                            }
                        }
                    }
                }
                Task::Negate => {
                    let operand = operands.pop().ok_or(LOST)?;
                    operands.push(builder.push(Op::Negate(operand), &[operand], None)?);
                }
                Task::Binary(operator) => {
                    let right = operands.pop().ok_or(LOST)?;
                    let left = operands.pop().ok_or(LOST)?;
                    let op = match operator {
                        BinaryOp::Add => Op::Add(left, right),
                        BinaryOp::Subtract => Op::Subtract(left, right),
                        BinaryOp::Multiply => Op::Multiply(left, right),
                        BinaryOp::Divide => Op::Divide(left, right),
                        BinaryOp::Power => Op::Power(left, right),
                    };
                    operands.push(builder.push(op, &[left, right], None)?);
                }
                Task::Call(function, count) => {
                    let first = operands.len().checked_sub(count).ok_or(LOST)?;
                    let arguments: Vec<usize> = operands.split_off(first);
                    let result = compile_call(&mut builder, function, &arguments)?;
                    operands.push(result);
                }
                Task::IfTest {
                    slot,
                    then_node,
                    else_node,
                } => {
                    let test = operands.pop().ok_or(LOST)?;
                    let branch = builder.push(
                        Op::Branch {
                            test,
                            else_start: 0,
                            slot,
                        },
                        &[test],
                        None,
                    )?;
                    builder.merge_into(slot, test)?;
                    tasks.push(Task::IfThen {
                        slot,
                        branch,
                        else_node,
                    });
                    tasks.push(Task::Visit(then_node));
                }
                Task::IfThen {
                    slot,
                    branch,
                    else_node,
                } => {
                    let value = operands.pop().ok_or(LOST)?;
                    builder.push(
                        Op::Move {
                            destination: slot,
                            source: value,
                        },
                        &[value],
                        None,
                    )?;
                    builder.merge_into(slot, value)?;
                    let jump = builder.push(Op::Jump { target: 0 }, &[], None)?;
                    builder.patch(branch, builder.ops.len())?;
                    tasks.push(Task::IfElse { slot, jump });
                    tasks.push(Task::Visit(else_node));
                }
                Task::IfElse { slot, jump } => {
                    let value = operands.pop().ok_or(LOST)?;
                    builder.push(
                        Op::Move {
                            destination: slot,
                            source: value,
                        },
                        &[value],
                        None,
                    )?;
                    builder.merge_into(slot, value)?;
                    builder.patch(jump, builder.ops.len())?;
                    builder.require_smooth(slot, "if_zero")?;
                    operands.push(slot);
                }
            }
        }
        let result = operands.pop().ok_or(LOST)?;
        if !operands.is_empty() {
            return Err(LOST);
        }
        Ok(Program {
            ops: builder.ops,
            deps: builder.deps,
            words,
            root: result,
            referenced,
        })
    }

    /// The bit set, in this program's words, of the inputs at `positions`.
    pub(super) fn support(&self, positions: impl IntoIterator<Item = usize>) -> Vec<u64> {
        let mut words = vec![0_u64; self.words];
        for position in positions {
            if let Some(word) = words.get_mut(position / 64) {
                *word |= bit_mask(position);
            }
        }
        words
    }

    /// Whether operation `row` depends on input `input`.
    pub(super) fn depends_on(&self, row: usize, input: usize) -> bool {
        let at = row.saturating_mul(self.words).saturating_add(input / 64);
        self.deps
            .get(at)
            .is_some_and(|word| word & bit_mask(input) != 0)
    }

    /// Whether operation `row` depends on any input of the bit set `support`
    /// (from [`Program::support`]).
    pub(super) fn touches(&self, row: usize, support: &[u64]) -> bool {
        support.iter().enumerate().any(|(word, mask)| {
            *mask != 0
                && self
                    .deps
                    .get(row.saturating_mul(self.words).saturating_add(word))
                    .is_some_and(|value| value & mask != 0)
        })
    }

    /// Whether operation `row` depends on any active input.
    pub(super) fn is_constant(&self, row: usize) -> bool {
        (0..self.words).all(|word| {
            self.deps
                .get(row.saturating_mul(self.words).saturating_add(word))
                .is_none_or(|value| *value == 0)
        })
    }

    /// Runs the program at `inputs`, leaving the value of every operation it
    /// reached in `values`, and returns the value of the formula.
    pub(super) fn run(&self, inputs: &[f64], values: &mut Vec<f64>) -> Result<f64, Fail> {
        self.execute(inputs, values, None)
    }

    /// As [`Program::run`], and also the bound on the error of every value it
    /// reached in `bounds`, the inputs' bounds being `input_bounds` (see the
    /// module documentation).
    pub(super) fn run_bounded(
        &self,
        inputs: &[f64],
        input_bounds: &[f64],
        values: &mut Vec<f64>,
        bounds: &mut Vec<f64>,
        certify: &mut dyn Certify,
    ) -> Result<f64, Fail> {
        self.execute(inputs, values, Some((input_bounds, bounds, certify)))
    }

    /// Whether `op` is `x - x` for one input `x`: its value is exactly zero
    /// whatever the input's error (the analysis of a difference would add the
    /// two errors as if they were independent).
    pub(super) fn same_input(&self, op: Op) -> bool {
        let Op::Subtract(a, b) = op else {
            return false;
        };
        matches!(
            (self.ops.get(a), self.ops.get(b)),
            (Some(Op::Input(first)), Some(Op::Input(second))) if first == second
        )
    }

    fn execute(
        &self,
        inputs: &[f64],
        values: &mut Vec<f64>,
        mut bounds: Option<(&[f64], &mut Vec<f64>, &mut dyn Certify)>,
    ) -> Result<f64, Fail> {
        values.clear();
        values.resize(self.ops.len(), 0.0);
        if let Some((_, bounds, _)) = bounds.as_mut() {
            bounds.clear();
            bounds.resize(self.ops.len(), 0.0);
        }
        let mut counter = 0_usize;
        while let Some(op) = self.ops.get(counter).copied() {
            let at = counter;
            counter = counter.saturating_add(1);
            let value = match op {
                Op::Const(value, _) => value,
                Op::Input(index) => *inputs
                    .get(index)
                    .ok_or(Fail::Internal("input out of range"))?,
                Op::Negate(a) => -read(values, a)?,
                Op::Add(a, b) => scalar::add(read(values, a)?, read(values, b)?)?,
                Op::Subtract(a, b) => scalar::subtract(read(values, a)?, read(values, b)?)?,
                Op::Multiply(a, b) => scalar::multiply(read(values, a)?, read(values, b)?)?,
                Op::Divide(a, b) => scalar::divide(read(values, a)?, read(values, b)?)?,
                Op::Power(a, b) => scalar::power(read(values, a)?, read(values, b)?)?,
                Op::Smooth(function, a) => scalar::smooth(function, read(values, a)?)?,
                Op::Flat(function, a) => scalar::flat(function, read(values, a)?)?,
                Op::FlatBinary(function, a, b) => {
                    scalar::flat_binary(function, read(values, a)?, read(values, b)?)?
                }
                Op::Slot => continue,
                Op::Branch {
                    test,
                    else_start,
                    slot,
                } => {
                    let tested = read(values, test)?;
                    if let Some((_, bounds, _)) = bounds.as_mut() {
                        let error = Bounded {
                            value: tested,
                            bound: read(bounds, test)?,
                        }
                        .safe_bound();
                        let decided = (tested == 0.0 && error == 0.0) || tested.abs() > error;
                        if !decided {
                            write(bounds, slot, f64::INFINITY)?;
                        }
                    }
                    if tested != 0.0 {
                        if else_start <= at {
                            return Err(Fail::Internal("a branch goes backwards"));
                        }
                        counter = else_start;
                    }
                    continue;
                }
                Op::Move {
                    destination,
                    source,
                } => {
                    let moved = read(values, source)?;
                    write(values, destination, moved)?;
                    if let Some((_, bounds, _)) = bounds.as_mut() {
                        let held = read(bounds, destination)?;
                        let carried = if held.is_infinite() {
                            held
                        } else {
                            read(bounds, source)?
                        };
                        write(bounds, destination, carried)?;
                    }
                    continue;
                }
                Op::Jump { target } => {
                    if target <= at {
                        return Err(Fail::Internal("a jump goes backwards"));
                    }
                    counter = target;
                    continue;
                }
            };
            write(values, at, value)?;
            if let Some((input_bounds, bounds, certify)) = bounds.as_mut() {
                let bound = if self.same_input(op) {
                    0.0
                } else {
                    bound_of(op, value, values, input_bounds, bounds, &mut **certify)?
                };
                write(bounds, at, bound)?;
            }
        }
        read(values, self.root)
    }
}

/// The bound on the error of the value `value` that `op` computed (see the
/// module documentation); the bounds of its operands are in `bounds`.
fn bound_of(
    op: Op,
    value: f64,
    values: &[f64],
    input_bounds: &[f64],
    bounds: &[f64],
    certify: &mut dyn Certify,
) -> Result<f64, Fail> {
    let operand = |at: usize| -> Result<Bounded, Fail> {
        Ok(Bounded {
            value: read(values, at)?,
            bound: read(bounds, at)?,
        })
    };
    Ok(match op {
        Op::Const(_, bound) => bound,
        Op::Input(index) => *input_bounds
            .get(index)
            .ok_or(Fail::Internal("input out of range"))?,
        Op::Negate(a) => read(bounds, a)?,
        Op::Add(a, b) => operand(a)?.plus(operand(b)?).bound,
        Op::Subtract(a, b) => operand(a)?.minus(operand(b)?).bound,
        Op::Multiply(a, b) => operand(a)?.times(operand(b)?).bound,
        Op::Divide(a, b) => operand(a)?.over(operand(b)?).bound,
        Op::Power(a, b) => bounded::power(value, operand(a)?, operand(b)?, certify)?.bound,
        Op::Smooth(function, a) => {
            let argument = operand(a)?;
            match function {
                SmoothFn::Sqrt => argument.sqrt(),
                SmoothFn::Sin => bounded::sin(argument, certify)?,
                SmoothFn::Cos => bounded::cos(argument, certify)?,
                SmoothFn::Tan => bounded::tan(argument, certify)?,
                SmoothFn::Asin => bounded::asin(argument, certify)?,
                SmoothFn::Acos => bounded::acos(argument, certify)?,
                SmoothFn::Atan => bounded::atan(argument, certify)?,
                SmoothFn::Log => bounded::log(argument, certify)?,
                SmoothFn::Log10 => bounded::log10(argument, certify)?,
                SmoothFn::Exp => bounded::exp(argument, certify)?,
            }
            .bound
        }
        Op::Flat(function, a) => {
            let argument = operand(a)?;
            match function {
                FlatFn::Abs | FlatFn::Pass => argument.bound,
                FlatFn::Floor => bounded::step(value, argument, f64::floor).bound,
                FlatFn::Ceil => bounded::step(value, argument, f64::ceil).bound,
                FlatFn::Round => bounded::step(value, argument, binary64::round_half_up).bound,
            }
        }
        Op::FlatBinary(function, a, b) => match function {
            FlatBinaryFn::Min | FlatBinaryFn::Max => {
                binary64::max(read(bounds, a)?, read(bounds, b)?)
            }
            FlatBinaryFn::StudentT => {
                let probability = operand(a)?;
                let degrees = operand(b)?;
                let nu = binary64::trunc(degrees.value);
                let truncated = bounded::step(nu, degrees, binary64::trunc);
                if truncated.bound != 0.0 {
                    return Ok(f64::INFINITY);
                }
                // The exact probability lies in [low, high] (each end rounded
                // outwards to a double); the quantile is monotone in it.
                let error = probability.safe_bound();
                if error == 0.0 {
                    certify.error(Certified::StudentT, [probability.value, nu], value)?
                } else {
                    let low = probability.value - error;
                    let high = probability.value + error;
                    let low = low - bounded::rounding(low);
                    let high = high + bounded::rounding(high);
                    binary64::max(
                        certify.error(Certified::StudentT, [low, nu], value)?,
                        certify.error(Certified::StudentT, [high, nu], value)?,
                    )
                }
            }
        },
        Op::Slot | Op::Branch { .. } | Op::Move { .. } | Op::Jump { .. } => 0.0,
    })
}

/// The mantissa and the exponent of a finite double, `value = m 2^e` with `m`
/// odd (or zero).
fn binary_parts(value: f64) -> (u64, i64) {
    let bits = value.to_bits();
    let field = (bits >> 52) & 0x7ff;
    let fraction = bits & 0x000f_ffff_ffff_ffff;
    let (mut mantissa, mut exponent) = if field == 0 {
        (fraction, -1074_i64)
    } else {
        (
            fraction | 0x0010_0000_0000_0000,
            i64::try_from(field).unwrap_or(0).saturating_sub(1075),
        )
    };
    while mantissa != 0 && mantissa % 2 == 0 {
        mantissa /= 2;
        exponent = exponent.saturating_add(1);
    }
    (mantissa, exponent)
}

/// `value * 2^shift` for a non-negative `shift`, or `None` past 128 bits.
fn shifted(value: u128, shift: i64) -> Option<u128> {
    let shift = u32::try_from(shift).ok()?;
    if shift >= 128 || (value != 0 && value.leading_zeros() < shift) {
        return None;
    }
    Some(value << shift)
}

/// Whether the decimal literal `text` is exactly the double `value` (its
/// nearest double): `D 10^K = m 2^e` is decided in integers of 128 bits; a
/// literal too long for them counts as not exact, which only makes its bound
/// larger than it need be.
fn decimal_is(text: &str, value: f64) -> bool {
    let text = text.trim_start_matches('+');
    let (text, negative) = match text.strip_prefix('-') {
        Some(rest) => (rest, true),
        None => (text, false),
    };
    let (mantissa_text, exponent_text) = match text.find(['e', 'E']) {
        Some(at) => (
            text.get(..at).unwrap_or(""),
            text.get(at.saturating_add(1)..),
        ),
        None => (text, None),
    };
    let Ok(mut exponent) = exponent_text.map_or(Ok(0_i64), str::parse::<i64>) else {
        return false;
    };
    let mut digits: u128 = 0;
    let mut seen_point = false;
    for character in mantissa_text.chars() {
        match character {
            '.' if !seen_point => seen_point = true,
            '0'..='9' => {
                let Some(digit) = character.to_digit(10) else {
                    return false;
                };
                let Some(next) = digits
                    .checked_mul(10)
                    .and_then(|d| d.checked_add(u128::from(digit)))
                else {
                    return false;
                };
                digits = next;
                if seen_point {
                    exponent = exponent.saturating_sub(1);
                }
            }
            _ => return false,
        }
    }
    if digits == 0 {
        return value == 0.0;
    }
    if value == 0.0 || (value < 0.0) != negative {
        return false;
    }
    while digits.is_multiple_of(10) {
        digits /= 10;
        exponent = exponent.saturating_add(1);
    }
    let (mantissa, binary) = binary_parts(value.abs());
    let mantissa = u128::from(mantissa);
    // D 10^K = m 2^e, i.e. D 5^K 2^K = m 2^e. Bring the powers of five to the
    // side where K's sign puts them, then compare the powers of two.
    let (left, right, twos) = if exponent >= 0 {
        let Ok(power) = u32::try_from(exponent) else {
            return false;
        };
        let Some(fives) = 5_u128.checked_pow(power) else {
            return false;
        };
        let Some(left) = digits.checked_mul(fives) else {
            return false;
        };
        (left, mantissa, binary.saturating_sub(exponent))
    } else {
        let Ok(power) = u32::try_from(exponent.saturating_neg()) else {
            return false;
        };
        let Some(fives) = 5_u128.checked_pow(power) else {
            return false;
        };
        let Some(right) = mantissa.checked_mul(fives) else {
            return false;
        };
        (digits, right, binary.saturating_sub(exponent))
    };
    // left = right 2^twos.
    if twos >= 0 {
        shifted(right, twos) == Some(left)
    } else {
        shifted(left, twos.saturating_neg()) == Some(right)
    }
}

fn compile_call(
    builder: &mut Builder,
    function: Function,
    arguments: &[usize],
) -> Result<usize, SecondOrderError> {
    let mut iterator = arguments.iter().copied();
    let head = iterator.next().ok_or(LOST)?;
    match function {
        Function::Min | Function::Max => {
            let kind = if function == Function::Min {
                FlatBinaryFn::Min
            } else {
                FlatBinaryFn::Max
            };
            let mut accumulated = head;
            let mut folded = false;
            for next in iterator {
                accumulated = builder.push(
                    Op::FlatBinary(kind, accumulated, next),
                    &[accumulated, next],
                    None,
                )?;
                folded = true;
                builder.require_smooth(accumulated, kind.name())?;
            }
            if !folded {
                let result = builder.push(Op::Flat(FlatFn::Pass, head), &[head], None)?;
                builder.require_smooth(result, FlatFn::Pass.name())?;
                return Ok(result);
            }
            Ok(accumulated)
        }
        Function::StudentTInverse2t => {
            let second = iterator.next().ok_or(LOST)?;
            let result = builder.push(
                Op::FlatBinary(FlatBinaryFn::StudentT, head, second),
                &[head, second],
                None,
            )?;
            builder.require_smooth(result, FlatBinaryFn::StudentT.name())?;
            Ok(result)
        }
        other => {
            if let Some(smooth) = smooth_function_of(other) {
                builder.push(Op::Smooth(smooth, head), &[head], None)
            } else if let Some(flat) = flat_function_of(other) {
                let result = builder.push(Op::Flat(flat, head), &[head], None)?;
                builder.require_smooth(result, flat.name())?;
                Ok(result)
            } else {
                Err(LOST)
            }
        }
    }
}

fn read(values: &[f64], at: usize) -> Result<f64, Fail> {
    values
        .get(at)
        .copied()
        .ok_or(Fail::Internal("a register is out of range"))
}

fn write(values: &mut [f64], at: usize, value: f64) -> Result<(), Fail> {
    match values.get_mut(at) {
        Some(slot) => {
            *slot = value;
            Ok(())
        }
        None => Err(Fail::Internal("a register is out of range")),
    }
}
