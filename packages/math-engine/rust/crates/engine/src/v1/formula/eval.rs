//! Exact evaluation (SPEC sections 2 and 3), and the forward walk it shares
//! with differentiation.

use std::cmp::Ordering;

use crate::v1::real::work::cost_linear;
use crate::v1::real::{self, Exact, RealError, Work};

use super::arena::{Literal, Node, NodeId};
use super::error::EvalError;
use super::text::argument_text;
use super::{Formula, NODE_UNITS, NONE, Values, index};
use crate::v1::tree::{BinaryOp, Function};

/// The two-sided Student's t quantile, supplied by the statistics layer.
pub trait Quantiles {
    /// RN34 of the `t` with `P(|T| > t) = alpha` for `nu` degrees of freedom.
    /// Called with `0 < alpha < 1` and `nu` an integer of at least 1. A
    /// [`RealError::Domain`] it returns is written as `ERR_DOMAIN` of
    /// `student_t_inverse_2t` at `alpha`.
    fn student_t_inverse_2t(
        &self,
        alpha: &Exact,
        nu: &Exact,
        work: &mut Work,
    ) -> Result<Exact, RealError>;
}

/// No quantiles: for a caller whose formulas cannot call
/// `student_t_inverse_2t`. A call is `ERR_INTERNAL`.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoQuantiles;

impl Quantiles for NoQuantiles {
    fn student_t_inverse_2t(&self, _: &Exact, _: &Exact, _: &mut Work) -> Result<Exact, RealError> {
        Err(RealError::Internal {
            what: "student_t_inverse_2t without a quantile function",
        })
    }
}

/// A number-layer error as the formula layer writes it.
pub(super) fn from_real(error: RealError) -> EvalError {
    match error {
        RealError::Domain {
            function,
            arguments,
        } => EvalError::Domain {
            function: function.name(),
            argument: arguments.first().map(argument_text).unwrap_or_default(),
        },
        RealError::DivisionByZero { .. } => EvalError::DivisionByZero,
        other => EvalError::Real(other),
    }
}

pub(super) fn internal(what: &'static str) -> EvalError {
    EvalError::Real(RealError::Internal { what })
}

/// A copy of a value, charged by its size.
pub(super) fn copy(x: &Exact, work: &mut Work) -> Result<Exact, EvalError> {
    work.charge(cost_linear(
        x.numerator().bit_length(),
        x.denominator().bit_length(),
    ))
    .map_err(EvalError::Real)?;
    Ok(x.clone())
}

/// What a walk computes at each node.
pub(super) trait Step {
    type Item;
    fn literal(&mut self, literal: &Literal, work: &mut Work) -> Result<Self::Item, EvalError>;
    fn variable(&mut self, symbol: u32, work: &mut Work) -> Result<Self::Item, EvalError>;
    fn negate(&mut self, a: Self::Item, work: &mut Work) -> Result<Self::Item, EvalError>;
    fn binary(
        &mut self,
        op: BinaryOp,
        a: Self::Item,
        b: Self::Item,
        work: &mut Work,
    ) -> Result<Self::Item, EvalError>;
    /// A call other than `if_zero`.
    fn call(
        &mut self,
        function: Function,
        args: Vec<Self::Item>,
        work: &mut Work,
    ) -> Result<Self::Item, EvalError>;
    /// Whether the value of an item is exactly zero (an `if_zero` test).
    fn is_zero(item: &Self::Item) -> bool;
}

fn take<T>(slots: &mut [Option<T>], id: NodeId) -> Result<T, EvalError> {
    slots
        .get_mut(index(id))
        .and_then(Option::take)
        .ok_or_else(|| internal("a node evaluated before its operand"))
}

impl Formula {
    /// Walks the arena forward, computing each node from its children's
    /// items, and skipping the branch of each `if_zero` that its test does
    /// not take.
    pub(super) fn walk<S: Step>(
        &self,
        step: &mut S,
        work: &mut Work,
    ) -> Result<S::Item, EvalError> {
        let count = self.nodes.len();
        let mut slots: Vec<Option<S::Item>> = std::iter::repeat_with(|| None).take(count).collect();
        // (where a skipped range starts, the node to go on from): the else
        // branch of an `if_zero` whose test was zero.
        let mut jumps: Vec<(usize, usize)> = Vec::new();
        let mut i = 0_usize;
        while i < count {
            if let Some(&(at, to)) = jumps.last()
                && at == i
            {
                jumps.pop();
                i = to;
                continue;
            }
            work.charge(NODE_UNITS).map_err(EvalError::Real)?;
            let node = self
                .nodes
                .get(i)
                .ok_or_else(|| internal("a node beyond the arena"))?;
            let item = match node {
                Node::Literal(literal) => step.literal(literal, work)?,
                Node::Variable(symbol) => step.variable(*symbol, work)?,
                Node::Negate(child) => {
                    let a = take(&mut slots, *child)?;
                    step.negate(a, work)?
                }
                Node::Binary(op, left, right) => {
                    let a = take(&mut slots, *left)?;
                    let b = take(&mut slots, *right)?;
                    step.binary(*op, a, b, work)?
                }
                Node::Call {
                    function: Function::IfZero,
                    start,
                    count,
                } => {
                    let arguments = self.arguments(*start, *count);
                    let (Some(&test), Some(&then), Some(&otherwise)) =
                        (arguments.first(), arguments.get(1), arguments.get(2))
                    else {
                        return Err(internal("if_zero without its three arguments"));
                    };
                    let test = take(&mut slots, test)?;
                    if S::is_zero(&test) {
                        take(&mut slots, then)?
                    } else {
                        take(&mut slots, otherwise)?
                    }
                }
                Node::Call {
                    function,
                    start,
                    count,
                } => {
                    let mut items = Vec::with_capacity(index(*count));
                    for &argument in self.arguments(*start, *count) {
                        items.push(take(&mut slots, argument)?);
                    }
                    step.call(*function, items, work)?
                }
            };
            let zero = S::is_zero(&item);
            if let Some(slot) = slots.get_mut(i) {
                *slot = Some(item);
            }
            let parent = self.test_of.get(i).copied().unwrap_or(NONE);
            if parent != NONE {
                let Some(Node::Call { start, count, .. }) = self.nodes.get(index(parent)) else {
                    return Err(internal("an if_zero test whose parent is not a call"));
                };
                let Some(&otherwise) = self.arguments(*start, *count).get(2) else {
                    return Err(internal("if_zero without its else branch"));
                };
                let otherwise_start = self
                    .starts
                    .get(index(otherwise))
                    .map(|&s| index(s))
                    .ok_or_else(|| internal("a node without its subtree"))?;
                if zero {
                    jumps.push((otherwise_start, index(parent)));
                    i = i.saturating_add(1);
                } else {
                    i = otherwise_start;
                }
                continue;
            }
            i = i.saturating_add(1);
        }
        take(&mut slots, self.root())
    }

    /// The exact value of the formula at `values` (SPEC sections 2 and 3).
    pub fn evaluate<V: Values + ?Sized>(
        &self,
        values: &V,
        quantiles: &dyn Quantiles,
        work: &mut Work,
    ) -> Result<Exact, EvalError> {
        let bound = self.bind(values)?;
        let mut step = Evaluate {
            values: bound,
            quantiles,
        };
        self.walk(&mut step, work)
    }
}

/// The value step.
pub(super) struct Evaluate<'a> {
    pub values: Vec<&'a Exact>,
    pub quantiles: &'a dyn Quantiles,
}

/// `a op b` on exact values (`^` included).
pub(super) fn binary_value(
    op: BinaryOp,
    a: &Exact,
    b: &Exact,
    work: &mut Work,
) -> Result<Exact, EvalError> {
    match op {
        BinaryOp::Add => a.add(b, work),
        BinaryOp::Subtract => a.sub(b, work),
        BinaryOp::Multiply => a.mul(b, work),
        BinaryOp::Divide => a.div(b, work),
        BinaryOp::Power => real::pow(a, b, work).map(|e| e.value),
    }
    .map_err(from_real)
}

/// `student_t_inverse_2t(alpha, nu)` (SPEC section 3).
fn student(
    alpha: &Exact,
    nu: &Exact,
    quantiles: &dyn Quantiles,
    work: &mut Work,
) -> Result<Exact, EvalError> {
    let domain = |at: &Exact| EvalError::Domain {
        function: Function::StudentTInverse2t.name(),
        argument: argument_text(at),
    };
    let one = Exact::one();
    if !alpha.is_positive() || alpha.compare(&one, work).map_err(EvalError::Real)? != Ordering::Less
    {
        return Err(domain(alpha));
    }
    // ν below 1 is refused; from 1 on, truncating towards zero is the floor.
    if nu.compare(&one, work).map_err(EvalError::Real)? == Ordering::Less {
        return Err(domain(nu));
    }
    let degrees = nu.floor(work).map_err(EvalError::Real)?;
    match quantiles.student_t_inverse_2t(alpha, &degrees, work) {
        Ok(value) => Ok(value),
        Err(RealError::Domain { .. }) => Err(domain(alpha)),
        Err(other) => Err(from_real(other)),
    }
}

/// A call other than `if_zero` on exact values.
pub(super) fn call_value(
    function: Function,
    args: &[Exact],
    quantiles: &dyn Quantiles,
    work: &mut Work,
) -> Result<Exact, EvalError> {
    let first = || {
        args.first()
            .ok_or_else(|| internal("a call without its argument"))
    };
    let rounded =
        |result: Result<real::Evaluation, RealError>| result.map(|e| e.value).map_err(from_real);
    match function {
        Function::Sqrt => rounded(real::sqrt(first()?, work)),
        Function::Exp => rounded(real::exp(first()?, work)),
        Function::Log => rounded(real::log(first()?, work)),
        Function::Log10 => rounded(real::log10(first()?, work)),
        Function::Sin => rounded(real::sin(first()?, work)),
        Function::Cos => rounded(real::cos(first()?, work)),
        Function::Tan => rounded(real::tan(first()?, work)),
        Function::Asin => rounded(real::asin(first()?, work)),
        Function::Acos => rounded(real::acos(first()?, work)),
        Function::Atan => rounded(real::atan(first()?, work)),
        Function::Pi => rounded(real::pi(work)),
        Function::Abs => first()?.abs(work).map_err(from_real),
        Function::Floor => first()?.floor(work).map_err(from_real),
        Function::Ceil => first()?.ceil(work).map_err(from_real),
        Function::Round => first()?.round(work).map_err(from_real),
        Function::Min | Function::Max => {
            let (head, rest) = args
                .split_first()
                .ok_or_else(|| internal("min or max without arguments"))?;
            let mut best = head;
            for candidate in rest {
                let order = candidate.compare(best, work).map_err(EvalError::Real)?;
                let better = if function == Function::Min {
                    order == Ordering::Less
                } else {
                    order == Ordering::Greater
                };
                if better {
                    best = candidate;
                }
            }
            copy(best, work)
        }
        Function::StudentTInverse2t => {
            let (Some(alpha), Some(nu)) = (args.first(), args.get(1)) else {
                return Err(internal("student_t_inverse_2t without its two arguments"));
            };
            student(alpha, nu, quantiles, work)
        }
        Function::IfZero => Err(internal("if_zero evaluated as a plain call")),
    }
}

impl Step for Evaluate<'_> {
    type Item = Exact;

    fn literal(&mut self, literal: &Literal, work: &mut Work) -> Result<Exact, EvalError> {
        copy(&literal.value, work)
    }

    fn variable(&mut self, symbol: u32, work: &mut Work) -> Result<Exact, EvalError> {
        let value = self
            .values
            .get(index(symbol))
            .ok_or_else(|| internal("a symbol without its value"))?;
        copy(value, work)
    }

    fn negate(&mut self, a: Exact, work: &mut Work) -> Result<Exact, EvalError> {
        a.neg(work).map_err(from_real)
    }

    fn binary(
        &mut self,
        op: BinaryOp,
        a: Exact,
        b: Exact,
        work: &mut Work,
    ) -> Result<Exact, EvalError> {
        binary_value(op, &a, &b, work)
    }

    fn call(
        &mut self,
        function: Function,
        args: Vec<Exact>,
        work: &mut Work,
    ) -> Result<Exact, EvalError> {
        call_value(function, &args, self.quantiles, work)
    }

    fn is_zero(item: &Exact) -> bool {
        item.is_zero()
    }
}
