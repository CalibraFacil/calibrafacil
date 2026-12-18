//! The model as a flat program, evaluated in binary64.
//!
//! A formula tree is compiled once into a list of register instructions. A
//! trial then runs that list: no recursion, no allocation, no tree walk. The
//! program has the semantics of SPEC section 3 on binary64 numbers:
//!
//! * the four operations are IEEE; `x ^ y` is the engine's `elementary::pow`;
//!   `sqrt`, `abs`, `floor`, `ceil` are exact; `exp`, `log`, `log10`, `sin`,
//!   `cos`, `tan`, `asin`, `acos`, `atan` are the engine's own deterministic
//!   functions; `round(x)` is `floor(x + 1/2)` exactly (`js::math_round`);
//!   `min` and `max` take any number of arguments; `pi()` is the nearest
//!   double to pi; `student_t_inverse_2t(alpha, nu)` is the two-tailed
//!   Student t inverse of `super::student`, which works on the tail
//!   probability `alpha` itself (never `1 - alpha/2`, which cancels for a
//!   small `alpha`), with `nu` truncated towards zero to an integer of at
//!   least 1, as a spreadsheet's `TINV` does (SPEC section 3);
//!   `if_zero(test, then, else)` runs only the branch taken, on an exact test.
//! * a step outside its domain does not produce a NaN that flows on: it stops
//!   the trial with a [`TrialFailure`] saying what and where (division by
//!   zero, an argument outside a function's domain, a result binary64 cannot
//!   hold). Whether `1 / (1 / 0)` is 0 (IEEE) or an error does not depend on
//!   what the rest of the formula does with the infinity: it is an error, as
//!   in the exact engine.
//! * sub-expressions that depend on no input are evaluated once, when the
//!   program is built, by the very same functions the trials use; a constant
//!   that fails becomes an instruction that fails, which is run only if its
//!   branch is.
//!
//! The compiler works on any tree that implements
//! [`FormulaTree`](crate::v1::tree::FormulaTree) (the 1.0 formula layer's
//! `Formula` does, and so does the engine's `FormulaAstNode`); it walks it
//! with an explicit stack, so a chain of operators as long as the formula
//! limits allow cannot exhaust the call stack.

use std::f64::consts::PI;

use crate::js;
use crate::numeric::elementary;
use crate::parser::ast::{BinaryOperator, FormulaAstNode, SafeFunction, UnaryOperator};
pub use crate::v1::tree::{BinaryOp, FormulaTree, Function, NodeView, Number, OwnedNode};

use super::error::{FailureKind, McError, TrialFailure};

/// The most nodes a formula may have for the module to compile it.
pub const MAX_NODES: usize = 100_000;

impl From<SafeFunction> for Function {
    fn from(function: SafeFunction) -> Function {
        match function {
            SafeFunction::Sqrt => Function::Sqrt,
            SafeFunction::Abs => Function::Abs,
            SafeFunction::Sin => Function::Sin,
            SafeFunction::Cos => Function::Cos,
            SafeFunction::Tan => Function::Tan,
            SafeFunction::Asin => Function::Asin,
            SafeFunction::Acos => Function::Acos,
            SafeFunction::Atan => Function::Atan,
            SafeFunction::Log => Function::Log,
            SafeFunction::Log10 => Function::Log10,
            SafeFunction::Exp => Function::Exp,
            SafeFunction::Min => Function::Min,
            SafeFunction::Max => Function::Max,
            SafeFunction::Floor => Function::Floor,
            SafeFunction::Ceil => Function::Ceil,
            SafeFunction::Round => Function::Round,
            SafeFunction::StudentTInverse2t => Function::StudentTInverse2t,
            SafeFunction::IfZero => Function::IfZero,
        }
    }
}

impl From<BinaryOperator> for BinaryOp {
    fn from(operator: BinaryOperator) -> BinaryOp {
        match operator {
            BinaryOperator::Add => BinaryOp::Add,
            BinaryOperator::Subtract => BinaryOp::Subtract,
            BinaryOperator::Multiply => BinaryOp::Multiply,
            BinaryOperator::Divide => BinaryOp::Divide,
            BinaryOperator::Power => BinaryOp::Power,
        }
    }
}

/// The 0.7.0 parser's tree: each node owns its children.
impl OwnedNode for FormulaAstNode {
    fn node_view(&self) -> NodeView<'_, &FormulaAstNode> {
        match self {
            FormulaAstNode::NumberLiteral { raw } => NodeView::Number(Number::Decimal(raw)),
            FormulaAstNode::Variable { name } => NodeView::Variable(name),
            FormulaAstNode::UnaryExpression { operator, argument } => match operator {
                UnaryOperator::Minus => NodeView::Negate(argument),
                UnaryOperator::Plus => NodeView::Identity(argument),
            },
            FormulaAstNode::BinaryExpression {
                operator,
                left,
                right,
            } => NodeView::Binary((*operator).into(), left, right),
            FormulaAstNode::CallExpression {
                function_name,
                args,
            } => NodeView::Call((*function_name).into(), args.iter().collect()),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum UnaryFn {
    Sqrt,
    Abs,
    Sin,
    Cos,
    Tan,
    Asin,
    Acos,
    Atan,
    Log,
    Log10,
    Exp,
    Floor,
    Ceil,
    Round,
}

impl UnaryFn {
    const fn name(self) -> &'static str {
        match self {
            UnaryFn::Sqrt => "sqrt",
            UnaryFn::Abs => "abs",
            UnaryFn::Sin => "sin",
            UnaryFn::Cos => "cos",
            UnaryFn::Tan => "tan",
            UnaryFn::Asin => "asin",
            UnaryFn::Acos => "acos",
            UnaryFn::Atan => "atan",
            UnaryFn::Log => "log",
            UnaryFn::Log10 => "log10",
            UnaryFn::Exp => "exp",
            UnaryFn::Floor => "floor",
            UnaryFn::Ceil => "ceil",
            UnaryFn::Round => "round",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum BinaryFn {
    Power,
    Min,
    Max,
    StudentTInverse2t,
}

impl BinaryFn {
    const fn name(self) -> &'static str {
        match self {
            BinaryFn::Power => "^",
            BinaryFn::Min => "min",
            BinaryFn::Max => "max",
            BinaryFn::StudentTInverse2t => "student_t_inverse_2t",
        }
    }
}

fn failure(kind: FailureKind, site: &'static str) -> TrialFailure {
    TrialFailure { kind, site }
}

fn finite(value: f64, site: &'static str) -> Result<f64, TrialFailure> {
    if value.is_finite() {
        Ok(value)
    } else {
        Err(failure(FailureKind::NonFinite, site))
    }
}

/// Whether the argument reduction of `sin`, `cos` and `tan` at `x` takes the
/// long path (`rem_pio2_large`, the reduction by the bits of 2/pi): from
/// `|x| >= 2^20 pi/2`, the high word `0x413921fb` of `rem_pio2`. Below it the
/// reduction is one to three rounds of a fixed number of operations; above
/// it, a fixed number of 24-bit pieces whatever the exponent (its arrays have
/// twenty entries), which costs [`super::cost::LARGE_REDUCTION`] units more.
fn reduces_long(x: f64) -> bool {
    let high = (x.to_bits() >> 32) & 0x7fff_ffff;
    (0x4139_21fb..0x7ff0_0000).contains(&high)
}

/// `function` at `x`, adding to `spent` what it costs beyond its static weight
/// (SPEC 7: the reduction of a huge argument of a periodic function).
pub(crate) fn apply_unary(function: UnaryFn, x: f64, spent: &mut u64) -> Result<f64, TrialFailure> {
    let site = function.name();
    if matches!(function, UnaryFn::Sin | UnaryFn::Cos | UnaryFn::Tan) && reduces_long(x) {
        *spent = spent.saturating_add(super::cost::LARGE_REDUCTION);
    }
    let domain = || failure(FailureKind::Domain, site);
    let value = match function {
        UnaryFn::Sqrt => {
            if x < 0.0 {
                return Err(domain());
            }
            x.sqrt()
        }
        UnaryFn::Abs => x.abs(),
        UnaryFn::Floor => x.floor(),
        UnaryFn::Ceil => x.ceil(),
        UnaryFn::Round => js::math_round(x),
        UnaryFn::Sin => elementary::sin(x),
        UnaryFn::Cos => elementary::cos(x),
        UnaryFn::Tan => elementary::tan(x),
        UnaryFn::Atan => elementary::atan(x),
        UnaryFn::Exp => elementary::exp(x),
        UnaryFn::Log => {
            if x <= 0.0 {
                return Err(domain());
            }
            elementary::log(x)
        }
        UnaryFn::Log10 => {
            if x <= 0.0 {
                return Err(domain());
            }
            elementary::log10(x)
        }
        UnaryFn::Asin => {
            if x.abs() > 1.0 {
                return Err(domain());
            }
            elementary::asin(x)
        }
        UnaryFn::Acos => {
            if x.abs() > 1.0 {
                return Err(domain());
            }
            elementary::acos(x)
        }
    };
    finite(value, site)
}

/// `function` at `(a, b)`, adding to `spent` what it costs beyond its static
/// weight (the iterations of the Student t inverse beyond those the weight
/// covers, [`super::cost::student_extra`]).
pub(crate) fn apply_binary(
    function: BinaryFn,
    a: f64,
    b: f64,
    spent: &mut u64,
) -> Result<f64, TrialFailure> {
    let site = function.name();
    let value = match function {
        BinaryFn::Min => js::math_min(a, b),
        BinaryFn::Max => js::math_max(a, b),
        BinaryFn::Power => {
            if a == 0.0 && b < 0.0 {
                return Err(failure(FailureKind::DivisionByZero, site));
            }
            if a < 0.0 && b != b.floor() {
                return Err(failure(FailureKind::Domain, site));
            }
            elementary::pow(a, b)
        }
        BinaryFn::StudentTInverse2t => {
            if !(a > 0.0 && a < 1.0) {
                return Err(failure(FailureKind::Domain, site));
            }
            let degrees_of_freedom = js::math_trunc(b);
            if degrees_of_freedom.is_nan() || degrees_of_freedom < 1.0 {
                return Err(failure(FailureKind::Domain, site));
            }
            // The tail probability itself, never 1 - a/2 (which cancels for
            // a small `a`): `super::student`.
            let mut work = super::student::Spent::default();
            let quantile =
                super::student::two_tailed_inverse_counted(a, degrees_of_freedom, &mut work);
            *spent = spent.saturating_add(super::cost::student_extra(work));
            match quantile {
                Some(quantile) => quantile,
                None => return Err(failure(FailureKind::Domain, site)),
            }
        }
    };
    finite(value, site)
}

fn add(a: f64, b: f64) -> Result<f64, TrialFailure> {
    finite(a + b, "+")
}

fn subtract(a: f64, b: f64) -> Result<f64, TrialFailure> {
    finite(a - b, "-")
}

fn multiply(a: f64, b: f64) -> Result<f64, TrialFailure> {
    finite(a * b, "*")
}

fn divide(a: f64, b: f64) -> Result<f64, TrialFailure> {
    if b == 0.0 {
        return Err(failure(FailureKind::DivisionByZero, "/"));
    }
    finite(a / b, "/")
}

/// One instruction. Registers are indices into the register file: first the
/// inputs, then the constants, then the temporaries (each written once, except
/// the result of an `if_zero`, written by whichever branch runs).
#[derive(Clone, Copy, Debug)]
enum Op {
    Add {
        destination: usize,
        left: usize,
        right: usize,
    },
    Subtract {
        destination: usize,
        left: usize,
        right: usize,
    },
    Multiply {
        destination: usize,
        left: usize,
        right: usize,
    },
    Divide {
        destination: usize,
        left: usize,
        right: usize,
    },
    Negate {
        destination: usize,
        operand: usize,
    },
    Unary {
        function: UnaryFn,
        destination: usize,
        operand: usize,
    },
    Binary {
        function: BinaryFn,
        destination: usize,
        left: usize,
        right: usize,
    },
    Move {
        destination: usize,
        source: usize,
    },
    JumpIfNonZero {
        test: usize,
        target: usize,
    },
    Jump {
        target: usize,
    },
    Fail(TrialFailure),
}

/// What an instruction costs depends on its kind alone.
fn operation_kind(operation: &Op) -> super::cost::Instruction {
    use super::cost::Instruction;
    match operation {
        Op::Add { .. }
        | Op::Subtract { .. }
        | Op::Multiply { .. }
        | Op::Negate { .. }
        | Op::Move { .. }
        | Op::JumpIfNonZero { .. }
        | Op::Jump { .. }
        | Op::Fail(_) => Instruction::Arithmetic,
        Op::Divide { .. } => Instruction::Divide,
        Op::Unary { function, .. } => match function {
            UnaryFn::Abs | UnaryFn::Floor | UnaryFn::Ceil | UnaryFn::Round => {
                Instruction::Arithmetic
            }
            UnaryFn::Sqrt => Instruction::Divide,
            UnaryFn::Sin
            | UnaryFn::Cos
            | UnaryFn::Tan
            | UnaryFn::Asin
            | UnaryFn::Acos
            | UnaryFn::Atan
            | UnaryFn::Log
            | UnaryFn::Log10
            | UnaryFn::Exp => Instruction::Elementary,
        },
        Op::Binary { function, .. } => match function {
            BinaryFn::Min | BinaryFn::Max => Instruction::Arithmetic,
            BinaryFn::Power => Instruction::Power,
            BinaryFn::StudentTInverse2t => Instruction::StudentTQuantile,
        },
    }
}

/// Why a run of the program stopped without a value.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Fault {
    /// The model is undefined at these inputs.
    Trial(TrialFailure),
    /// A defect of the module (a register out of range); never reached by a
    /// program the compiler built.
    Internal,
}

impl From<TrialFailure> for Fault {
    fn from(failure: TrialFailure) -> Fault {
        Fault::Trial(failure)
    }
}

fn read(registers: &[f64], register: usize) -> Result<f64, Fault> {
    registers.get(register).copied().ok_or(Fault::Internal)
}

fn write(registers: &mut [f64], register: usize, value: f64) -> Result<(), Fault> {
    match registers.get_mut(register) {
        Some(slot) => {
            *slot = value;
            Ok(())
        }
        None => Err(Fault::Internal),
    }
}

/// A compiled model.
#[derive(Clone, Debug)]
pub struct Program {
    operations: Vec<Op>,
    template: Vec<f64>,
    input_count: usize,
    result: usize,
    referenced: Vec<bool>,
}

#[derive(Clone, Copy)]
enum Constant {
    Value(f64),
    Failed(TrialFailure),
}

#[derive(Clone, Copy)]
enum Operand {
    Register(usize),
    Constant(Constant),
}

enum Task<N> {
    Visit(N),
    Negate,
    Binary(BinaryOp),
    Call(Function, usize),
    Branch {
        then_node: N,
        else_node: N,
    },
    AfterThen {
        destination: usize,
        jump_if_nonzero: usize,
        else_node: N,
    },
    AfterElse {
        destination: usize,
        jump: usize,
    },
}

struct Builder {
    operations: Vec<Op>,
    template: Vec<f64>,
}

const INTERNAL: McError = McError::Internal {
    what: "the formula compiler lost an operand",
};

impl Builder {
    fn new_register(&mut self) -> usize {
        self.template.push(0.0);
        self.template.len().saturating_sub(1)
    }

    fn constant_register(&mut self, value: f64) -> usize {
        self.template.push(value);
        self.template.len().saturating_sub(1)
    }

    fn materialize(&mut self, operand: Operand) -> usize {
        match operand {
            Operand::Register(register) => register,
            Operand::Constant(Constant::Value(value)) => self.constant_register(value),
            Operand::Constant(Constant::Failed(failure)) => {
                self.operations.push(Op::Fail(failure));
                self.constant_register(0.0)
            }
        }
    }

    fn move_into(&mut self, destination: usize, operand: Operand) {
        match operand {
            Operand::Constant(Constant::Failed(failure)) => {
                self.operations.push(Op::Fail(failure));
            }
            other => {
                let source = self.materialize(other);
                self.operations.push(Op::Move {
                    destination,
                    source,
                });
            }
        }
    }

    fn patch(&mut self, at: usize, new_target: usize) -> Result<(), McError> {
        match self.operations.get_mut(at) {
            Some(Op::JumpIfNonZero { target, .. } | Op::Jump { target }) => {
                *target = new_target;
                Ok(())
            }
            _ => Err(INTERNAL),
        }
    }

    fn negate(&mut self, operand: Operand) -> Operand {
        match operand {
            Operand::Constant(Constant::Value(value)) => Operand::Constant(Constant::Value(-value)),
            Operand::Constant(failed) => Operand::Constant(failed),
            Operand::Register(register) => {
                let destination = self.new_register();
                self.operations.push(Op::Negate {
                    destination,
                    operand: register,
                });
                Operand::Register(destination)
            }
        }
    }

    fn unary(&mut self, function: UnaryFn, operand: Operand) -> Operand {
        match operand {
            Operand::Constant(Constant::Value(value)) => {
                Operand::Constant(match apply_unary(function, value, &mut 0) {
                    Ok(result) => Constant::Value(result),
                    Err(failure) => Constant::Failed(failure),
                })
            }
            Operand::Constant(failed) => Operand::Constant(failed),
            Operand::Register(register) => {
                let destination = self.new_register();
                self.operations.push(Op::Unary {
                    function,
                    destination,
                    operand: register,
                });
                Operand::Register(destination)
            }
        }
    }

    fn binary_function(&mut self, function: BinaryFn, left: Operand, right: Operand) -> Operand {
        self.combine(
            left,
            right,
            |a, b| apply_binary(function, a, b, &mut 0),
            |destination, left, right| Op::Binary {
                function,
                destination,
                left,
                right,
            },
        )
    }

    fn binary_operator(&mut self, operator: BinaryOp, left: Operand, right: Operand) -> Operand {
        match operator {
            BinaryOp::Add => self.combine(left, right, add, |destination, left, right| Op::Add {
                destination,
                left,
                right,
            }),
            BinaryOp::Subtract => {
                self.combine(left, right, subtract, |destination, left, right| {
                    Op::Subtract {
                        destination,
                        left,
                        right,
                    }
                })
            }
            BinaryOp::Multiply => {
                self.combine(left, right, multiply, |destination, left, right| {
                    Op::Multiply {
                        destination,
                        left,
                        right,
                    }
                })
            }
            BinaryOp::Divide => {
                self.combine(left, right, divide, |destination, left, right| Op::Divide {
                    destination,
                    left,
                    right,
                })
            }
            BinaryOp::Power => self.binary_function(BinaryFn::Power, left, right),
        }
    }

    fn combine(
        &mut self,
        left: Operand,
        right: Operand,
        fold: impl Fn(f64, f64) -> Result<f64, TrialFailure>,
        instruction: impl Fn(usize, usize, usize) -> Op,
    ) -> Operand {
        match (left, right) {
            (Operand::Constant(Constant::Failed(failure)), _)
            | (_, Operand::Constant(Constant::Failed(failure))) => {
                Operand::Constant(Constant::Failed(failure))
            }
            (Operand::Constant(Constant::Value(a)), Operand::Constant(Constant::Value(b))) => {
                Operand::Constant(match fold(a, b) {
                    Ok(value) => Constant::Value(value),
                    Err(failure) => Constant::Failed(failure),
                })
            }
            (left, right) => {
                let left = self.materialize(left);
                let right = self.materialize(right);
                let destination = self.new_register();
                self.operations.push(instruction(destination, left, right));
                Operand::Register(destination)
            }
        }
    }
}

fn unary_function_of(function: Function) -> Option<UnaryFn> {
    Some(match function {
        Function::Sqrt => UnaryFn::Sqrt,
        Function::Abs => UnaryFn::Abs,
        Function::Sin => UnaryFn::Sin,
        Function::Cos => UnaryFn::Cos,
        Function::Tan => UnaryFn::Tan,
        Function::Asin => UnaryFn::Asin,
        Function::Acos => UnaryFn::Acos,
        Function::Atan => UnaryFn::Atan,
        Function::Log => UnaryFn::Log,
        Function::Log10 => UnaryFn::Log10,
        Function::Exp => UnaryFn::Exp,
        Function::Floor => UnaryFn::Floor,
        Function::Ceil => UnaryFn::Ceil,
        Function::Round => UnaryFn::Round,
        _ => return None,
    })
}

const BAD_ARITY: McError = McError::InvalidFormula {
    reason: "a function has the wrong number of arguments",
};

impl Program {
    /// Compiles `root`. Variables are looked up in `symbols`; the register of
    /// the variable at position `i` is `i`.
    pub fn compile<T: FormulaTree + ?Sized>(
        tree: &T,
        symbols: &[String],
    ) -> Result<Program, McError> {
        let mut builder = Builder {
            operations: Vec::new(),
            template: vec![0.0; symbols.len()],
        };
        let mut referenced = vec![false; symbols.len()];
        let mut tasks: Vec<Task<T::Node<'_>>> = vec![Task::Visit(tree.root())];
        let mut operands: Vec<Operand> = Vec::new();
        let mut visited = 0usize;
        while let Some(task) = tasks.pop() {
            match task {
                Task::Visit(node) => {
                    visited = visited.saturating_add(1);
                    if visited > MAX_NODES {
                        return Err(McError::InvalidFormula {
                            reason: "the formula has too many nodes",
                        });
                    }
                    let view = tree
                        .view(node)
                        .map_err(|error| McError::InvalidFormula { reason: error.what })?;
                    match view {
                        NodeView::Number(number) => {
                            let value = number.to_f64();
                            if !value.is_finite() {
                                return Err(McError::LiteralOverflow);
                            }
                            operands.push(Operand::Constant(Constant::Value(value)));
                        }
                        NodeView::Variable(name) => {
                            let index = symbols
                                .iter()
                                .position(|symbol| symbol == name)
                                .ok_or_else(|| McError::UnknownSymbol {
                                    name: name.to_owned(),
                                })?;
                            if let Some(flag) = referenced.get_mut(index) {
                                *flag = true;
                            }
                            operands.push(Operand::Register(index));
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
                            tasks.push(Task::Branch {
                                then_node,
                                else_node,
                            });
                            tasks.push(Task::Visit(test));
                        }
                        NodeView::Call(Function::Pi, args) => {
                            if !args.is_empty() {
                                return Err(BAD_ARITY);
                            }
                            operands.push(Operand::Constant(Constant::Value(PI)));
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
                    let operand = operands.pop().ok_or(INTERNAL)?;
                    operands.push(builder.negate(operand));
                }
                Task::Binary(operator) => {
                    let right = operands.pop().ok_or(INTERNAL)?;
                    let left = operands.pop().ok_or(INTERNAL)?;
                    operands.push(builder.binary_operator(operator, left, right));
                }
                Task::Call(function, count) => {
                    let first = operands.len().checked_sub(count).ok_or(INTERNAL)?;
                    let arguments: Vec<Operand> = operands.split_off(first);
                    let mut iterator = arguments.into_iter();
                    let head = iterator.next().ok_or(INTERNAL)?;
                    let result = match function {
                        Function::Min | Function::Max => {
                            let kind = if function == Function::Min {
                                BinaryFn::Min
                            } else {
                                BinaryFn::Max
                            };
                            iterator.fold(head, |accumulated, next| {
                                builder.binary_function(kind, accumulated, next)
                            })
                        }
                        Function::StudentTInverse2t => {
                            let second = iterator.next().ok_or(INTERNAL)?;
                            builder.binary_function(BinaryFn::StudentTInverse2t, head, second)
                        }
                        other => {
                            let unary = unary_function_of(other).ok_or(INTERNAL)?;
                            builder.unary(unary, head)
                        }
                    };
                    operands.push(result);
                }
                Task::Branch {
                    then_node,
                    else_node,
                } => {
                    let test = operands.pop().ok_or(INTERNAL)?;
                    match test {
                        Operand::Constant(Constant::Value(value)) => {
                            tasks.push(Task::Visit(if value == 0.0 {
                                then_node
                            } else {
                                else_node
                            }));
                        }
                        Operand::Constant(Constant::Failed(failure)) => {
                            operands.push(Operand::Constant(Constant::Failed(failure)));
                        }
                        Operand::Register(register) => {
                            let jump_if_nonzero = builder.operations.len();
                            builder.operations.push(Op::JumpIfNonZero {
                                test: register,
                                target: 0,
                            });
                            let destination = builder.new_register();
                            tasks.push(Task::AfterThen {
                                destination,
                                jump_if_nonzero,
                                else_node,
                            });
                            tasks.push(Task::Visit(then_node));
                        }
                    }
                }
                Task::AfterThen {
                    destination,
                    jump_if_nonzero,
                    else_node,
                } => {
                    let value = operands.pop().ok_or(INTERNAL)?;
                    builder.move_into(destination, value);
                    let jump = builder.operations.len();
                    builder.operations.push(Op::Jump { target: 0 });
                    builder.patch(jump_if_nonzero, builder.operations.len())?;
                    tasks.push(Task::AfterElse { destination, jump });
                    tasks.push(Task::Visit(else_node));
                }
                Task::AfterElse { destination, jump } => {
                    let value = operands.pop().ok_or(INTERNAL)?;
                    builder.move_into(destination, value);
                    builder.patch(jump, builder.operations.len())?;
                    operands.push(Operand::Register(destination));
                }
            }
        }
        let root_operand = operands.pop().ok_or(INTERNAL)?;
        if !operands.is_empty() {
            return Err(INTERNAL);
        }
        let result = builder.materialize(root_operand);
        Ok(Program {
            operations: builder.operations,
            template: builder.template,
            input_count: symbols.len(),
            result,
            referenced,
        })
    }

    /// A register file to run the program in: the inputs (zero until loaded),
    /// the constants, the temporaries.
    #[must_use]
    pub fn registers(&self) -> Vec<f64> {
        self.template.clone()
    }

    /// The number of input registers (the length of the symbol list).
    #[must_use]
    pub fn input_count(&self) -> usize {
        self.input_count
    }

    /// Whether the formula reads input `index`.
    #[must_use]
    pub fn references(&self, index: usize) -> bool {
        self.referenced.get(index).copied().unwrap_or(false)
    }

    /// The number of instructions.
    #[must_use]
    pub fn instruction_count(&self) -> usize {
        self.operations.len()
    }

    /// The work of one run of the program, in the units of
    /// [`super::cost`]: every instruction by its weight, the branches of an
    /// `if_zero` both counted (an upper bound).
    #[must_use]
    pub fn cost(&self) -> u64 {
        self.operations.iter().fold(0_u64, |total, operation| {
            total.saturating_add(super::cost::instruction(operation_kind(operation)))
        })
    }

    /// Runs the program on a register file whose first `input_count()`
    /// registers hold the inputs, adding to `spent` the work it did beyond
    /// [`Program::cost`] (the data-dependent paths of the functions, SPEC 7).
    pub fn run(&self, registers: &mut [f64], spent: &mut u64) -> Result<f64, Fault> {
        let mut counter = 0usize;
        while let Some(&operation) = self.operations.get(counter) {
            counter = counter.saturating_add(1);
            match operation {
                Op::Add {
                    destination,
                    left,
                    right,
                } => {
                    let value = add(read(registers, left)?, read(registers, right)?)?;
                    write(registers, destination, value)?;
                }
                Op::Subtract {
                    destination,
                    left,
                    right,
                } => {
                    let value = subtract(read(registers, left)?, read(registers, right)?)?;
                    write(registers, destination, value)?;
                }
                Op::Multiply {
                    destination,
                    left,
                    right,
                } => {
                    let value = multiply(read(registers, left)?, read(registers, right)?)?;
                    write(registers, destination, value)?;
                }
                Op::Divide {
                    destination,
                    left,
                    right,
                } => {
                    let value = divide(read(registers, left)?, read(registers, right)?)?;
                    write(registers, destination, value)?;
                }
                Op::Negate {
                    destination,
                    operand,
                } => {
                    let value = -read(registers, operand)?;
                    write(registers, destination, value)?;
                }
                Op::Unary {
                    function,
                    destination,
                    operand,
                } => {
                    let value = apply_unary(function, read(registers, operand)?, spent)?;
                    write(registers, destination, value)?;
                }
                Op::Binary {
                    function,
                    destination,
                    left,
                    right,
                } => {
                    let value = apply_binary(
                        function,
                        read(registers, left)?,
                        read(registers, right)?,
                        spent,
                    )?;
                    write(registers, destination, value)?;
                }
                Op::Move {
                    destination,
                    source,
                } => {
                    let value = read(registers, source)?;
                    write(registers, destination, value)?;
                }
                Op::JumpIfNonZero { test, target } => {
                    if read(registers, test)? != 0.0 {
                        counter = target;
                    }
                }
                Op::Jump { target } => counter = target,
                Op::Fail(failure) => return Err(Fault::Trial(failure)),
            }
        }
        read(registers, self.result)
    }

    /// One evaluation at `inputs`, in a register file of its own: for tests
    /// and one-off calls (a run of trials reuses one register file).
    pub fn evaluate(&self, inputs: &[f64]) -> Result<f64, Fault> {
        if inputs.len() != self.input_count {
            return Err(Fault::Internal);
        }
        let mut registers = self.registers();
        for (slot, value) in registers.iter_mut().zip(inputs.iter()) {
            *slot = *value;
        }
        self.run(&mut registers, &mut 0)
    }
}

#[cfg(test)]
mod tests;
