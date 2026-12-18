//! The model a Monte Carlo run samples (SPEC 7): the formula, plus the linear
//! term c·(X − x) of each quantity the formula does not use, read by the mc
//! layer through the shared [`FormulaTree`] without copying the formula.
//!
//! With terms t_1 … t_n the tree is ((f + t_1) + t_2) … + t_n, each t_k being
//! c_k · (X_k − x_k), with c_k and x_k the binary64 numbers nearest to the
//! explicit coefficient and the estimate.

use crate::v1::formula::{Formula, NodeId};
use crate::v1::tree::{BinaryOp, FormulaTree, NodeView, Number, TreeError};

/// The linear term of one quantity the formula does not use.
#[derive(Clone, Debug, PartialEq)]
pub struct Term {
    pub symbol: String,
    pub coefficient: f64,
    pub estimate: f64,
}

/// The formula and its linear terms.
#[derive(Debug)]
pub struct Sampled<'a> {
    formula: &'a Formula,
    terms: Vec<Term>,
}

/// A node of the sampled tree: one of the formula, or one of the terms.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Cursor {
    Formula(NodeId),
    /// The sum of the formula and the terms up to this one.
    Sum(usize),
    Term(usize),
    Difference(usize),
    Symbol(usize),
    Coefficient(usize),
    Estimate(usize),
}

impl<'a> Sampled<'a> {
    #[must_use]
    pub fn new(formula: &'a Formula, terms: Vec<Term>) -> Sampled<'a> {
        Sampled { formula, terms }
    }

    fn term(&self, index: usize) -> Result<&Term, TreeError> {
        self.terms.get(index).ok_or(TreeError {
            what: "a linear term beyond the list",
        })
    }
}

fn lift<'a>(view: NodeView<'a, NodeId>) -> NodeView<'a, Cursor> {
    match view {
        NodeView::Number(number) => NodeView::Number(number),
        NodeView::Variable(name) => NodeView::Variable(name),
        NodeView::Negate(child) => NodeView::Negate(Cursor::Formula(child)),
        NodeView::Identity(child) => NodeView::Identity(Cursor::Formula(child)),
        NodeView::Binary(op, left, right) => {
            NodeView::Binary(op, Cursor::Formula(left), Cursor::Formula(right))
        }
        NodeView::Call(function, arguments) => NodeView::Call(
            function,
            arguments.into_iter().map(Cursor::Formula).collect(),
        ),
    }
}

impl FormulaTree for Sampled<'_> {
    type Node<'b>
        = Cursor
    where
        Self: 'b;

    fn root(&self) -> Cursor {
        match self.terms.len().checked_sub(1) {
            Some(last) => Cursor::Sum(last),
            None => Cursor::Formula(self.formula.root()),
        }
    }

    fn view<'b>(&'b self, node: Cursor) -> Result<NodeView<'b, Cursor>, TreeError> {
        Ok(match node {
            Cursor::Formula(id) => lift(FormulaTree::view(self.formula, id)?),
            Cursor::Sum(index) => {
                let left = match index.checked_sub(1) {
                    Some(previous) => Cursor::Sum(previous),
                    None => Cursor::Formula(self.formula.root()),
                };
                NodeView::Binary(BinaryOp::Add, left, Cursor::Term(index))
            }
            Cursor::Term(index) => NodeView::Binary(
                BinaryOp::Multiply,
                Cursor::Coefficient(index),
                Cursor::Difference(index),
            ),
            Cursor::Difference(index) => NodeView::Binary(
                BinaryOp::Subtract,
                Cursor::Symbol(index),
                Cursor::Estimate(index),
            ),
            Cursor::Symbol(index) => NodeView::Variable(&self.term(index)?.symbol),
            Cursor::Coefficient(index) => {
                NodeView::Number(Number::Binary64(self.term(index)?.coefficient))
            }
            Cursor::Estimate(index) => {
                NodeView::Number(Number::Binary64(self.term(index)?.estimate))
            }
        })
    }
}
