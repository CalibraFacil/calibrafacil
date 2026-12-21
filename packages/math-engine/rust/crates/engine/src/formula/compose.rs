//! Formulas the engine builds from formulas (SPEC 4.4): a measurand that
//! names an earlier measurand, and a quantity stated by its influences.
//!
//! # Substitution
//!
//! [`Formula::substitute`] writes, in place of each variable a map names, a
//! copy of the tree it maps to. The result is an ordinary formula: its arena
//! is in post-order (a copied subtree is a contiguous range, as every
//! subtree must be), so the exact evaluation, the derivatives, the
//! second-order assessment and Monte Carlo read it as they read a parsed one,
//! and a measurand written in stages computes what the same measurand
//! written in one formula computes, number for number. A variable used twice
//! is copied twice: the tree is not a graph, because evaluation skips the
//! branch an `if_zero` does not take as a contiguous range, which sharing
//! would break. So a chain of measurands that each use the one before twice
//! doubles at each stage; [`Formula::substitute`] stops at `max_nodes`
//! before it allocates beyond it, and the caller refuses the model.
//!
//! # A stated result
//!
//! [`Formula::linear`] is `y + Σ c_i·(X_i − x_i)`: a result of an earlier
//! evaluation stated by its estimate `y` and its sensitivities `c_i` to the
//! elementary quantities `X_i` whose estimates are `x_i`. At the estimates
//! every difference is exactly zero, so its value is exactly `y`, and its
//! derivative in `X_i` is exactly `c_i` (SPEC 4.2: `u·v` is `u′·v + u·v′`,
//! and the factor `c_i` has no derivative, so the product is `c_i·1`). The
//! terms are summed as a balanced tree, so 256 of them are 9 levels deep,
//! not 256.
//!
//! The literals of `y`, `c_i` and `x_i` are exact values that need not be
//! decimals (the mean of three observations is not one). Each is built with
//! the binary64 number the binary64 layers use for it and a bound on its
//! distance from the exact value ([`Built`]); the second-order assessment
//! carries that bound into the bounds of its figures, and Monte Carlo reads
//! the number. A difference `X_i − x_i` is exactly zero in binary64 too
//! when `x_i` is the binary64 number nearest to the estimate, which is the
//! one both layers give the quantity `X_i`.

use std::collections::{BTreeMap, BTreeSet};

use crate::real::Exact;
use crate::tree::BinaryOp;

use super::arena::{Literal, Node, NodeId};
use super::parse::Parsed;
use super::{Formula, FormulaError};

/// A literal the engine builds: its exact value, the text the normal form
/// writes for it (the canonical decimal text when the value is a decimal,
/// RN34 text otherwise: the normal form of a built formula identifies nothing
/// and enters no fingerprint), the binary64 number nearest to it, and a bound
/// on the distance between the two.
#[derive(Clone, Debug, PartialEq)]
pub struct Built {
    pub value: Exact,
    pub text: String,
    pub nearest: f64,
    pub bound: f64,
}

/// Why a formula could not be built.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ComposeError {
    /// It would have more than `maximum` nodes.
    TooManyNodes { maximum: usize },
    /// A check this module's own code makes impossible failed.
    Internal { site: &'static str },
}

impl From<FormulaError> for ComposeError {
    fn from(_: FormulaError) -> ComposeError {
        ComposeError::Internal {
            site: "a built tree that the formula layer does not accept",
        }
    }
}

fn id(n: usize) -> Result<NodeId, ComposeError> {
    NodeId::try_from(n).map_err(|_| ComposeError::Internal {
        site: "a node index beyond u32",
    })
}

fn at(id: NodeId) -> usize {
    usize::try_from(id).unwrap_or(usize::MAX)
}

/// An arena being written in post-order, with the depth of each node.
struct Writer {
    nodes: Vec<Node>,
    args: Vec<NodeId>,
    depths: Vec<u32>,
    max_nodes: usize,
}

impl Writer {
    fn new(max_nodes: usize) -> Writer {
        Writer {
            nodes: Vec::new(),
            args: Vec::new(),
            depths: Vec::new(),
            max_nodes,
        }
    }

    /// Room for `count` more nodes, checked before anything is allocated.
    fn room(&self, count: usize) -> Result<(), ComposeError> {
        if self.nodes.len().saturating_add(count) > self.max_nodes {
            return Err(ComposeError::TooManyNodes {
                maximum: self.max_nodes,
            });
        }
        Ok(())
    }

    fn depth_of(&self, child: NodeId) -> u32 {
        self.depths.get(at(child)).copied().unwrap_or(0)
    }

    fn push(&mut self, node: Node) -> Result<NodeId, ComposeError> {
        self.room(1)?;
        let depth = match &node {
            Node::Literal(_) | Node::Variable(_) => 1,
            Node::Negate(child) => self.depth_of(*child).saturating_add(1),
            Node::Binary(_, left, right) => self
                .depth_of(*left)
                .max(self.depth_of(*right))
                .saturating_add(1),
            Node::Call { start, count, .. } => {
                let from = at(*start);
                let to = from.saturating_add(at(*count));
                self.args
                    .get(from..to)
                    .unwrap_or_default()
                    .iter()
                    .map(|child| self.depth_of(*child))
                    .max()
                    .unwrap_or(0)
                    .saturating_add(1)
            }
        };
        let new = id(self.nodes.len())?;
        self.nodes.push(node);
        self.depths.push(depth);
        Ok(new)
    }

    /// Copies `formula`'s arena, renaming its symbols through `index` and
    /// writing `replacement`'s tree for each variable it names; returns the
    /// root's id.
    fn copy(
        &mut self,
        formula: &Formula,
        index: &BTreeMap<&str, u32>,
        replacements: &BTreeMap<&str, &Formula>,
    ) -> Result<NodeId, ComposeError> {
        let mut map: Vec<NodeId> = Vec::with_capacity(formula.nodes.len());
        let remap = |map: &[NodeId], old: NodeId| {
            map.get(at(old)).copied().ok_or(ComposeError::Internal {
                site: "a child copied after its parent",
            })
        };
        for node in &formula.nodes {
            let new = match node {
                Node::Literal(literal) => self.push(Node::Literal(literal.clone()))?,
                Node::Variable(symbol) => {
                    let name = formula
                        .symbols
                        .get(at(*symbol))
                        .map(|(name, _)| name.as_str())
                        .ok_or(ComposeError::Internal {
                            site: "a variable outside the symbol table",
                        })?;
                    match replacements.get(name) {
                        Some(tree) => {
                            self.room(tree.nodes.len())?;
                            self.copy(tree, index, &BTreeMap::new())?
                        }
                        None => {
                            let symbol = *index.get(name).ok_or(ComposeError::Internal {
                                site: "a variable outside the new symbol table",
                            })?;
                            self.push(Node::Variable(symbol))?
                        }
                    }
                }
                Node::Negate(child) => self.push(Node::Negate(remap(&map, *child)?))?,
                Node::Binary(op, left, right) => {
                    self.push(Node::Binary(*op, remap(&map, *left)?, remap(&map, *right)?))?
                }
                Node::Call {
                    function,
                    start,
                    count,
                } => {
                    let from = at(*start);
                    let to = from.saturating_add(at(*count));
                    let old = formula.args.get(from..to).ok_or(ComposeError::Internal {
                        site: "call arguments beyond the array",
                    })?;
                    let new_start = id(self.args.len())?;
                    for argument in old {
                        let mapped = remap(&map, *argument)?;
                        self.args.push(mapped);
                    }
                    self.push(Node::Call {
                        function: *function,
                        start: new_start,
                        count: *count,
                    })?
                }
            };
            map.push(new);
        }
        map.last().copied().ok_or(ComposeError::Internal {
            site: "a formula without a node",
        })
    }

    /// The formula of what was written, with the symbols `names` (sorted).
    fn finish(self, names: Vec<String>) -> Result<Formula, ComposeError> {
        let mut first: Vec<usize> = vec![usize::MAX; names.len()];
        for (position, node) in self.nodes.iter().enumerate() {
            if let Node::Variable(symbol) = node
                && let Some(slot) = first.get_mut(at(*symbol))
                && *slot == usize::MAX
            {
                *slot = position;
            }
        }
        let depth = self.depths.last().copied().unwrap_or(0);
        let parsed = Parsed {
            nodes: self.nodes,
            args: self.args,
            symbols: names.into_iter().zip(first).collect(),
            depth,
        };
        Ok(Formula::from_parsed(parsed)?)
    }
}

fn literal(built: &Built) -> Node {
    Node::Literal(Literal {
        value: built.value.clone(),
        text: built.text.clone(),
        binary: Some((built.nearest.to_bits(), built.bound.to_bits())),
    })
}

/// The table of symbols, sorted, and each name's index in it.
fn table<'a>(names: &BTreeSet<&'a str>) -> (Vec<String>, BTreeMap<&'a str, u32>) {
    let sorted: Vec<String> = names.iter().map(|name| (*name).to_owned()).collect();
    let index = names
        .iter()
        .enumerate()
        .map(|(i, name)| (*name, u32::try_from(i).unwrap_or(u32::MAX)))
        .collect();
    (sorted, index)
}

impl Formula {
    /// This formula with each variable named in `replacements` replaced by
    /// a copy of the tree it maps to (the replacements' own variables are
    /// not replaced again: a caller substitutes in order, so that a
    /// replacement is already written in elementary terms). At most
    /// `max_nodes` nodes, else [`ComposeError::TooManyNodes`] before
    /// anything beyond them is allocated.
    pub fn substitute(
        &self,
        replacements: &BTreeMap<&str, &Formula>,
        max_nodes: usize,
    ) -> Result<Formula, ComposeError> {
        let mut names: BTreeSet<&str> = BTreeSet::new();
        for (name, _) in &self.symbols {
            match replacements.get(name.as_str()) {
                Some(tree) => names.extend(tree.variables()),
                None => {
                    names.insert(name.as_str());
                }
            }
        }
        let (sorted, index) = table(&names);
        let mut writer = Writer::new(max_nodes);
        writer.copy(self, &index, replacements)?;
        writer.finish(sorted)
    }

    /// `constant + Σ c_i·(X_i − x_i)` over `terms` = `(X_i, c_i, x_i)`, the
    /// terms summed as a balanced tree after the constant (module
    /// documentation). `terms` is not empty.
    pub fn linear(
        constant: &Built,
        terms: &[(&str, Built, Built)],
    ) -> Result<Formula, ComposeError> {
        let names: BTreeSet<&str> = terms.iter().map(|(name, _, _)| *name).collect();
        let (sorted, index) = table(&names);
        // Five nodes a term and one sum between terms, the constant and its
        // sum: the count is known before anything is written.
        let total = terms.len().saturating_mul(6).saturating_add(2);
        let mut writer = Writer::new(total);
        let head = writer.push(literal(constant))?;
        // A stack of subtrees, each with its rank: two subtrees of one rank
        // at the top are adjacent in the arena and are summed, as a binary
        // counter carries, so the sum is balanced.
        let mut stack: Vec<(NodeId, u32)> = Vec::new();
        for (name, coefficient, estimate) in terms {
            let c = writer.push(literal(coefficient))?;
            let symbol = *index.get(name).ok_or(ComposeError::Internal {
                site: "a term outside the symbol table",
            })?;
            let x = writer.push(Node::Variable(symbol))?;
            let e = writer.push(literal(estimate))?;
            let difference = writer.push(Node::Binary(BinaryOp::Subtract, x, e))?;
            let term = writer.push(Node::Binary(BinaryOp::Multiply, c, difference))?;
            let mut top = (term, 0_u32);
            while let Some(&(left, rank)) = stack.last() {
                if rank != top.1 {
                    break;
                }
                stack.pop();
                let sum = writer.push(Node::Binary(BinaryOp::Add, left, top.0))?;
                top = (sum, rank.saturating_add(1));
            }
            stack.push(top);
        }
        let mut right = stack.pop().ok_or(ComposeError::Internal {
            site: "a stated result without a term",
        })?;
        while let Some((left, rank)) = stack.pop() {
            let sum = writer.push(Node::Binary(BinaryOp::Add, left, right.0))?;
            right = (sum, rank.saturating_add(1));
        }
        writer.push(Node::Binary(BinaryOp::Add, head, right.0))?;
        writer.finish(sorted)
    }
}
