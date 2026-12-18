//! The formula as a flat list of operations, with what each depends on.
//!
//! The tree is read through [`FormulaTree`], the same trait the Monte Carlo
//! compiler reads (`v1::tree`), with an explicit stack (a chain of operators as long as the
//! limits allow cannot exhaust the call stack). Every node becomes one
//! operation whose register is its own position; `+x` is `x`. A node's
//! *dependencies* are the set of active inputs (included, referenced, of
//! nonzero standard uncertainty) it depends on, as a bit set; it is computed
//! while the list is built and is what lets a pass skip every node that does
//! not depend on the two inputs it differentiates.
//!
//! `if_zero(test, then, else)` evaluates only the branch taken, as the Monte
//! Carlo program does, with jumps: a `Slot` that holds the result, the test,
//! a `Branch` past the then-block, a `Move` from each block into the slot. The
//! functions without a derivative (`abs`, `floor`, `ceil`, `round`, `min`,
//! `max`, `student_t_inverse_2t`, `if_zero`) must not depend on an active
//! input: compiling such a node is [`SecondOrderError::NonSmooth`]. So no
//! control operation and no such function is ever on the path of a pass.

use std::f64::consts::PI;

use crate::v1::tree::{BinaryOp, FormulaTree, Function, NodeView};

use super::error::{Fail, SecondOrderError};
use super::scalar::{self, FlatBinaryFn, FlatFn, SmoothFn};

/// The most nodes a formula may have (the same ceiling as the Monte Carlo
/// compiler's).
pub const MAX_NODES: usize = 100_000;

/// One operation; its operands are positions of earlier operations.
#[derive(Clone, Copy, Debug)]
pub(super) enum Op {
    Const(f64),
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
    Branch { test: usize, else_start: usize },
    Move { destination: usize, source: usize },
    Jump { target: usize },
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
                                return Err(SecondOrderError::InvalidFormula {
                                    reason: "a number literal is not a finite number",
                                });
                            }
                            operands.push(builder.push(Op::Const(value), &[], None)?);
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
                            operands.push(builder.push(Op::Const(PI), &[], None)?);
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

    /// Whether operation `row` depends on input `input`.
    pub(super) fn depends_on(&self, row: usize, input: usize) -> bool {
        let at = row.saturating_mul(self.words).saturating_add(input / 64);
        self.deps
            .get(at)
            .is_some_and(|word| word & bit_mask(input) != 0)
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
        values.clear();
        values.resize(self.ops.len(), 0.0);
        let mut counter = 0_usize;
        while let Some(op) = self.ops.get(counter).copied() {
            let at = counter;
            counter = counter.saturating_add(1);
            let value = match op {
                Op::Const(value) => value,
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
                Op::Branch { test, else_start } => {
                    if read(values, test)? != 0.0 {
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
        }
        read(values, self.root)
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
