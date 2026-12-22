//! The formula tree: an arena of nodes in post-order.
//!
//! Every node is created after its children, so the arena lists the tree in
//! post-order (children left to right, then the node) and the root is the last
//! node. A subtree is a contiguous range that ends at its root, which is what
//! lets evaluation walk the arena forward and skip the branch of an `if_zero`
//! it does not take. Nothing in the tree is boxed: dropping, cloning and
//! comparing it never recurse.
//!
//! The operators and functions are the shared ones of `tree`, and
//! [`Formula`](super::Formula) implements its
//! [`FormulaTree`](crate::tree::FormulaTree), the trait the binary64
//! layers read a formula through.

use crate::real::Exact;
use crate::tree::{BinaryOp, Function};

/// The index of a node in its formula's arena.
pub type NodeId = u32;

/// A literal: its exact value and its canonical text (SPEC 2.3 without
/// rounding).
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct Literal {
    pub(super) value: Exact,
    pub(super) text: String,
    /// For a literal the engine built rather than read (`compose`): the bits
    /// of the binary64 number the binary64 layers use for it and of a bound
    /// on its distance from `value`. `None` for a literal of the text, which
    /// they read from `text`.
    pub(super) binary: Option<(u64, u64)>,
}

/// One node of the arena.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub(super) enum Node {
    Literal(Literal),
    /// The index of the symbol in the formula's sorted symbol table.
    Variable(u32),
    Negate(NodeId),
    Binary(BinaryOp, NodeId, NodeId),
    /// `args[start .. start + count]` of the formula.
    Call {
        function: Function,
        start: u32,
        count: u32,
    },
}

/// A node with its exact literal, for a reader of the exact tree: children
/// are node ids.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum View<'a> {
    Literal {
        value: &'a Exact,
        /// The canonical text (SPEC 2.3 without rounding).
        text: &'a str,
    },
    Variable(&'a str),
    Negate(NodeId),
    Binary(BinaryOp, NodeId, NodeId),
    Call(Function, &'a [NodeId]),
}
