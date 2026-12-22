//! The formula of the 1.0 engine (SPEC.md, sections 2, 3, 4.2 and 10;
//! PROTOCOL.md, sections 6, 8 and 9): parsing, the normal form, exact
//! evaluation, and sensitivity coefficients by forward-mode automatic
//! differentiation.
//!
//! # Use
//!
//! ```text
//! let formula = Formula::parse("m * g * h", &FormulaLimits::DEFAULT)?;
//! formula.variables();            // ["g", "h", "m"]
//! formula.normal_form();          // "m*g*h"
//! formula.evaluate(&values, &NoQuantiles, &mut work)?;                 // Exact
//! formula.differentiate(&values, &["m", "h"], &NoQuantiles, &mut work)?; // value and ∂f/∂m, ∂f/∂h
//! ```
//!
//! # The tree
//!
//! An arena of nodes in post-order (children left to right, then the node;
//! the root last), with the arguments of calls in a second array. Nodes:
//! literal, variable, negation, binary operation (`+ - * / ^`), call. There is
//! no node for parentheses or for unary plus, which is the identity: `+x` and
//! `x` are one tree. Nothing is boxed, so no tree can exhaust the stack when
//! it is dropped, cloned, compared or walked; every walk in this module is a
//! loop over the arena or over an explicit stack.
//!
//! # The normal form
//!
//! The canonical text of a tree, which enters the input fingerprint
//! (PROTOCOL.md section 8.1). Two formulas have the same normal form exactly
//! when they have the same tree, whatever their whitespace, their redundant
//! parentheses, their unary plus signs or the spelling of their literals.
//! It is written by this rule:
//!
//! 1. No whitespace anywhere.
//! 2. A literal is its exact value as the canonical text of SPEC 2.3 without
//!    rounding (PROTOCOL.md section 8): `0.50`, `.5` and `5e-1` are `0.5`;
//!    `1e2` and `100.0` are `100`; `0.0000001` is `1E-7`; `1e40` is `1E+40`.
//!    A literal has no sign, so it never starts with `-`.
//! 3. A variable is its name.
//! 4. A call is the function's name, `(`, its arguments written by this rule
//!    and separated by `,`, and `)`: `pi()`, `min(a,b,c)`.
//! 5. Every other node is written from its operands and its operator, each
//!    operand in parentheses exactly when its *level* is below the minimum of
//!    its place. The levels: `+` and `-` (binary) 1; `*` and `/` 2; negation 3;
//!    `^` 4; a literal, a variable or a call 5. The places:
//!
//!    | node | written | minimum level, left | minimum level, right |
//!    | --- | --- | --- | --- |
//!    | `a + b`, `a - b` | `a+b`, `a-b` | 1 | 2 |
//!    | `a * b`, `a / b` | `a*b`, `a/b` | 2 | 3 |
//!    | `a ^ b` | `a^b` | 5 | 3 |
//!    | `-a` | `-a` | | 3 (the operand) |
//!
//!    So `(a+b)+c` is `a+b+c` and `a+(b+c)` is `a+(b+c)`; `-(2^2)` is `-2^2`
//!    and `(-2)^2` is `(-2)^2`; `2^(3^2)` is `2^3^2` and `(2^3)^2` is
//!    `(2^3)^2`; `a*(-b)` is `a*-b`, `a-(-b)` is `a--b`, `2^(-1)` is `2^-1`.
//!
//! The rule writes the fewest parentheses that read back as the same tree
//! under the grammar of `parse.rs`: an operand is parenthesized exactly
//! where the grammar would otherwise attach it elsewhere. Reading a normal
//! form back gives the same tree (tested on generated trees), under limits
//! that admit it: the normal form is an identity, not an input, and a
//! literal's canonical text may be longer than what was written (`1e-6` is
//! `0.000001`) or carry an exponent that was not written (`0.0000001` is
//! `1E-7`).
//!
//! **What is identified, and what is not.** Only what does not change the
//! tree: whitespace, parentheses, unary plus, and the spelling of a literal.
//! `a+b` and `b+a`, `x*1` and `x`, `2*x` and `x*2`, `-(-x)` and `x`, `x-y`
//! and `x+-y`, `x^2` and `x*x` stay different: the engine evaluates what was
//! written, and each of these pairs can differ in what it computes (which
//! rounded function is called, in which order exact values grow, which
//! error comes first), so identifying them would let one fingerprint stand
//! for two computations.
//!
//! # Evaluation (SPEC sections 2 and 3)
//!
//! Exact where rational; RN34 at each irrational function, by `real`:
//! `x ^ n` with `n` an integer is the exact power (`0 ^ 0 = 1`, `0 ^ -n` is a
//! division by zero), otherwise `x ^ y` is one rounding of the power;
//! `round(x) = floor(x + 1/2)`; `min` and `max` of one or more arguments;
//! `if_zero(t, a, b)` evaluates `t`, then only `a` (when `t` is exactly zero)
//! or only `b`; `student_t_inverse_2t(alpha, nu)` asks a [`Quantiles`] for the
//! two-sided quantile at `alpha` strictly between 0 and 1 and `nu` truncated
//! towards zero (`10.9` is 10, `1.9` is 1); an `alpha` outside (0, 1) and a
//! `nu` below 1 are `ERR_DOMAIN`, naming that argument (alpha first). The arena is walked forward; the branch an `if_zero`
//! does not take is skipped as a contiguous range.
//!
//! # Sensitivities (SPEC 4.2)
//!
//! One forward pass carries, with each node's value, its derivative as a
//! sparse vector: an entry for each wanted symbol the node depends on with a
//! derivative that is not exactly zero, sorted by symbol. A literal, `pi()`
//! and a symbol that is not wanted have no entry; a wanted symbol has the
//! entry 1. The rules are SPEC 4.2's table, with each rounded value being
//! the one the evaluation already has (the node's own value for `sqrt`,
//! `exp`, `tan` and `^`) or computed once (`cos u` for `sin`, `sin u` for
//! `cos`, `sqrt(1 − u²)` for `asin` and `acos`, `ln 10` for `log10`, `ln u`
//! for `^`). The zero-factor rule is literal: a factor that would multiply an
//! empty derivative is not computed, so `log(0*x + c)`, `sin(c)` and
//! `x ^ v` with `x′ = 0` never ask for a rounded function they do not need,
//! and every product by an exactly zero factor is dropped.
//!
//! **The groupings are SPEC 4.2's**, because the size limit of exact values
//! can refuse one grouping and not another. Per entry of the derivative:
//!
//! | node | computed as |
//! | --- | --- |
//! | `u ± v` | `u′ ± v′` |
//! | `u · v` | `(u′ · v) + (u · v′)` |
//! | `u / v` | `(u′ − (q · v′)) / v`, `q` the node's value |
//! | `u ^ n` (`n` an integer value, `n′ = 0`) | `(n · u^(n−1)) · u′`; nothing when `n = 0` |
//! | `u ^ v` (`v` an integer value, `v′ ≠ 0`) | `(n · u^(n−1)) · u′ + (u^n · RN34(ln u)) · v′`; needs `u > 0`, else `ERR_DERIVATIVE_UNDEFINED` (`pow`) for the quantities of `v′` |
//! | `u ^ v` (`v` not an integer) | `P · ((v · u′) / u + RN34(ln u) · v′)`, `P` the node's value; at `u = 0`, for each quantity: 0 when its `v′` is 0 and `v > 1`, undefined otherwise |
//! | `sqrt(u)` | `u′ / (2 · S)`, `S` the node's value |
//! | `exp(u)` | `E · u′`, `E` the node's value |
//! | `log(u)` | `u′ / u` |
//! | `log10(u)` | `u′ / (u · RN34(ln 10))` |
//! | `sin(u)`, `cos(u)` | `RN34(cos u) · u′`, `(−RN34(sin u)) · u′` |
//! | `tan(u)` | `(1 + T · T) · u′`, `T` the node's value |
//! | `asin(u)`, `acos(u)` | `(±u′) / RN34(√(1 − u · u))` |
//! | `atan(u)` | `u′ / (1 + u · u)` |
//!
//! A rule that divides by zero (`sqrt` at 0, `asin` and `acos` at ±1, a
//! power at a zero base where the table says undefined) is
//! `ERR_DERIVATIVE_UNDEFINED`, naming the formula's function (`pow` for `^`)
//! and the quantity.
//!
//! **Which error.** The value comes first: a derivative that fails is kept,
//! the walk goes on computing values, and the derivative's error is reported
//! only when the whole value exists. So `log10(acos(q))` at `q = 1` is the
//! value's `ERR_DOMAIN` of `log10`, not the undefined derivative of `acos`
//! there. A failure is kept for each quantity it concerns (every quantity of
//! the node's arguments, or for `u ^ v` only those the row leaves undefined,
//! the others going on), and the error reported is that of the first
//! quantity by name whose derivative failed, with its first failure in the
//! walk (post-order): `sqrt(y) + x ^ 0.5` at `x = y = 0` names `x` and `pow`.
//!
//! The non-smooth functions (`abs floor ceil round min max if_zero
//! student_t_inverse_2t`) are checked before anything is evaluated: a wanted
//! symbol written anywhere inside the arguments of one of them (taken branch
//! or not) is `ERR_NON_DIFFERENTIABLE_MODEL`, naming the outermost such call
//! that comes first in the text and the first wanted symbol written inside
//! it. Their derivative is otherwise empty.
//!
//! # Work
//!
//! Every exact operation is charged by `real`. This module charges its
//! own bookkeeping from sizes alone: [`NODE_UNITS`] per node visited and
//! [`ENTRY_UNITS`] per derivative entry it creates, copies or merges, and a
//! copy of a value by its size. A calculation that exceeds its budget fails
//! with `ERR_WORK_EXCEEDED` at the first charge beyond it.

mod arena;
mod compose;
mod diff;
mod error;
mod eval;
mod limits;
mod normal;
mod parse;
mod text;

#[cfg(test)]
mod tests;

use std::collections::BTreeMap;

use crate::real::{Exact, Work};

pub use crate::tree::{Arity, BinaryOp, Function};
pub use arena::{NodeId, View};
pub use compose::{Built, ComposeError};
pub use diff::Differentiated;
pub use error::{EvalError, FormulaError};
pub use eval::{NoQuantiles, Quantiles};
pub use limits::{FormulaLimits, Limit, LimitOutOfRange};
pub use text::decimal_text;

use crate::tree::{FormulaTree, NodeView, Number, TreeError};
use arena::{Literal, Node};

/// Units charged for each node a walk visits.
pub const NODE_UNITS: u64 = 40;
/// Units charged for each derivative entry created, copied or merged.
pub const ENTRY_UNITS: u64 = 8;

/// The values of the symbols: anything that maps a name to an exact value.
pub trait Values {
    fn value(&self, symbol: &str) -> Option<&Exact>;
}

impl Values for BTreeMap<String, Exact> {
    fn value(&self, symbol: &str) -> Option<&Exact> {
        self.get(symbol)
    }
}

impl Values for BTreeMap<&str, Exact> {
    fn value(&self, symbol: &str) -> Option<&Exact> {
        self.get(symbol)
    }
}

impl Values for [(&str, Exact)] {
    fn value(&self, symbol: &str) -> Option<&Exact> {
        self.iter()
            .find(|(name, _)| *name == symbol)
            .map(|(_, value)| value)
    }
}

/// Which non-smooth functions a formula uses, and which symbols are written
/// inside their arguments (the quantities that need an explicit sensitivity
/// coefficient; `DIAG_NON_SMOOTH_MODEL`).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NonSmooth {
    /// Distinct, in the order of [`Function::ALL`].
    pub functions: Vec<Function>,
    /// Distinct, sorted.
    pub symbols: Vec<String>,
}

/// A parsed formula.
#[derive(Clone, Debug)]
pub struct Formula {
    nodes: Vec<Node>,
    args: Vec<NodeId>,
    /// The distinct symbols, sorted, each with the position of its first
    /// occurrence.
    symbols: Vec<(String, usize)>,
    /// The first node of each node's subtree.
    starts: Vec<NodeId>,
    /// For each node that is the test of an `if_zero`, that call; `NONE`
    /// otherwise.
    test_of: Vec<NodeId>,
    /// For each node, whether it lies inside the arguments of a non-smooth
    /// call.
    inside_non_smooth: Vec<bool>,
    depth: u32,
    normal_form: String,
    non_smooth: NonSmooth,
}

const NONE: NodeId = NodeId::MAX;

/// Two formulas are equal when their trees are, whatever their text.
impl PartialEq for Formula {
    fn eq(&self, other: &Formula) -> bool {
        self.nodes == other.nodes
            && self.args == other.args
            && self.symbols.len() == other.symbols.len()
            && self
                .symbols
                .iter()
                .zip(&other.symbols)
                .all(|(a, b)| a.0 == b.0)
    }
}

impl Eq for Formula {}

fn index(id: NodeId) -> usize {
    usize::try_from(id).unwrap_or(usize::MAX)
}

impl Formula {
    /// Reads a formula under `limits`, its literals on a budget of their own
    /// without limit (for tests and tools: a calculation reads its formulas
    /// with [`Formula::parse_within`]).
    pub fn parse(text: &str, limits: &FormulaLimits) -> Result<Formula, FormulaError> {
        Formula::parse_within(text, limits, &mut Work::new(u64::MAX))
    }

    /// Reads a formula under `limits`, the exact values of its literals on
    /// the calculation's budget `work` (SPEC 10).
    pub fn parse_within(
        text: &str,
        limits: &FormulaLimits,
        work: &mut Work,
    ) -> Result<Formula, FormulaError> {
        let parsed = parse::parse(text, limits, work)?;
        Formula::from_parsed(parsed)
    }

    /// The formula of a tree already built (by the parser, or by
    /// `compose`): its subtrees are checked contiguous, and the tables every
    /// walk reads are made.
    fn from_parsed(parsed: parse::Parsed) -> Result<Formula, FormulaError> {
        let internal = |site| FormulaError::Internal { site };
        let count = parsed.nodes.len();
        let mut starts: Vec<NodeId> = Vec::with_capacity(count);
        let mut test_of = vec![NONE; count];
        let mut parent = vec![NONE; count];
        let args = &parsed.args;
        // The subtree of each node is the contiguous range that ends at it:
        // checked here, because evaluation skips branches by it.
        for (i, node) in parsed.nodes.iter().enumerate() {
            let id = NodeId::try_from(i).map_err(|_| internal("a node index beyond u32"))?;
            let start_of = |child: NodeId| starts.get(index(child)).copied();
            let mut children: Vec<NodeId> = Vec::new();
            match node {
                Node::Literal(_) | Node::Variable(_) => {}
                Node::Negate(child) => children.push(*child),
                Node::Binary(_, left, right) => children.extend([*left, *right]),
                Node::Call { start, count, .. } => {
                    let from = index(*start);
                    let to = from.saturating_add(index(*count));
                    children.extend_from_slice(
                        args.get(from..to)
                            .ok_or_else(|| internal("call arguments beyond the array"))?,
                    );
                }
            }
            let mut expected_start = None;
            let mut next = None;
            for &child in &children {
                let child_start =
                    start_of(child).ok_or_else(|| internal("a child after its parent"))?;
                if let Some(next) = next
                    && next != child_start
                {
                    return Err(internal("a subtree that is not contiguous"));
                }
                expected_start.get_or_insert(child_start);
                next = Some(child.saturating_add(1));
                if let Some(slot) = parent.get_mut(index(child)) {
                    *slot = id;
                }
            }
            if let Some(next) = next
                && next != id
            {
                return Err(internal("a node that does not follow its last child"));
            }
            starts.push(expected_start.unwrap_or(id));
            if let Node::Call {
                function: Function::IfZero,
                ..
            } = node
                && let Some(&test) = children.first()
                && let Some(slot) = test_of.get_mut(index(test))
            {
                *slot = id;
            }
        }
        // Inside a non-smooth call: from the root down (reverse post-order
        // visits a parent before its children).
        let mut inside = vec![false; count];
        for i in (0..count).rev() {
            let Some(&p) = parent.get(i) else { continue };
            if p == NONE {
                continue;
            }
            let parent_inside = inside.get(index(p)).copied().unwrap_or(false);
            let parent_non_smooth = matches!(
                parsed.nodes.get(index(p)),
                Some(Node::Call { function, .. }) if function.is_non_smooth()
            );
            if let Some(slot) = inside.get_mut(i) {
                *slot = parent_inside || parent_non_smooth;
            }
        }
        let mut functions: Vec<Function> = Vec::new();
        let mut marked = vec![false; parsed.symbols.len()];
        for (i, node) in parsed.nodes.iter().enumerate() {
            match node {
                Node::Call { function, .. } if function.is_non_smooth() => {
                    if !functions.contains(function) {
                        functions.push(*function);
                    }
                }
                Node::Variable(symbol) if inside.get(i).copied().unwrap_or(false) => {
                    if let Some(slot) = marked.get_mut(index(*symbol)) {
                        *slot = true;
                    }
                }
                _ => {}
            }
        }
        functions.sort();
        let symbols_inside = parsed
            .symbols
            .iter()
            .zip(&marked)
            .filter(|(_, marked)| **marked)
            .map(|((name, _), _)| name.clone())
            .collect();
        let normal_form = normal::write(&parsed.nodes, &parsed.args, &parsed.symbols);
        Ok(Formula {
            nodes: parsed.nodes,
            args: parsed.args,
            symbols: parsed.symbols,
            starts,
            test_of,
            inside_non_smooth: inside,
            depth: parsed.depth,
            normal_form,
            non_smooth: NonSmooth {
                functions,
                symbols: symbols_inside,
            },
        })
    }

    /// The distinct variable names, sorted (UTF-16 order, which for ASCII
    /// names is byte order).
    pub fn variables(&self) -> impl ExactSizeIterator<Item = &str> + '_ {
        self.symbols.iter().map(|(name, _)| name.as_str())
    }

    /// The nodes of the tree.
    #[must_use]
    pub fn node_count(&self) -> usize {
        self.nodes.len()
    }

    /// The depth of the tree: a leaf is 1.
    #[must_use]
    pub fn depth(&self) -> usize {
        index(self.depth)
    }

    /// The canonical text of the tree (module documentation).
    #[must_use]
    pub fn normal_form(&self) -> &str {
        &self.normal_form
    }

    /// The non-smooth functions used and the symbols inside them.
    #[must_use]
    pub fn non_smooth(&self) -> &NonSmooth {
        &self.non_smooth
    }

    /// The root's id: the last node.
    #[must_use]
    pub fn root(&self) -> NodeId {
        NodeId::try_from(self.nodes.len().saturating_sub(1)).unwrap_or(0)
    }

    /// A node with its exact literal (the binary64 layers read the tree
    /// through [`FormulaTree`] instead).
    #[must_use]
    pub fn node(&self, id: NodeId) -> Option<View<'_>> {
        Some(match self.nodes.get(index(id))? {
            Node::Literal(literal) => View::Literal {
                value: &literal.value,
                text: &literal.text,
            },
            Node::Variable(symbol) => View::Variable(&self.symbols.get(index(*symbol))?.0),
            Node::Negate(child) => View::Negate(*child),
            Node::Binary(op, left, right) => View::Binary(*op, *left, *right),
            Node::Call {
                function,
                start,
                count,
            } => {
                let from = index(*start);
                View::Call(
                    *function,
                    self.args.get(from..from.saturating_add(index(*count)))?,
                )
            }
        })
    }

    /// The arguments of a call node.
    fn arguments(&self, start: u32, count: u32) -> &[NodeId] {
        let from = index(start);
        self.args
            .get(from..from.saturating_add(index(count)))
            .unwrap_or_default()
    }

    /// The value of each symbol, by symbol id; the symbol written first among
    /// those without one is `ERR_UNKNOWN_IDENTIFIER`.
    fn bind<'v, V: Values + ?Sized>(&self, values: &'v V) -> Result<Vec<&'v Exact>, EvalError> {
        let mut bound = Vec::with_capacity(self.symbols.len());
        let mut missing: Option<(usize, &str)> = None;
        for (name, position) in &self.symbols {
            match values.value(name) {
                Some(value) => bound.push(value),
                None => {
                    if missing.is_none_or(|(first, _)| *position < first) {
                        missing = Some((*position, name));
                    }
                }
            }
        }
        if let Some((_, name)) = missing {
            return Err(EvalError::UnknownIdentifier {
                identifier: name.to_owned(),
            });
        }
        Ok(bound)
    }
}

/// The formula as the binary64 layers (Monte Carlo, the second-order
/// assessment) read it: nodes by id, a literal as its canonical decimal text
/// (SPEC 2.3 without rounding), which the reader turns into the nearest
/// double. `pi()` and `student_t_inverse_2t` are calls like any other.
impl FormulaTree for Formula {
    type Node<'a> = NodeId;

    fn root(&self) -> NodeId {
        Formula::root(self)
    }

    fn view<'a>(&'a self, node: NodeId) -> Result<NodeView<'a, NodeId>, TreeError> {
        let lost = TreeError {
            what: "a node id outside the formula",
        };
        if let Some(Node::Literal(Literal {
            binary: Some((value, bound)),
            ..
        })) = self.nodes.get(index(node))
        {
            return Ok(NodeView::Number(Number::Bounded {
                value: f64::from_bits(*value),
                bound: f64::from_bits(*bound),
            }));
        }
        Ok(match self.node(node).ok_or(lost)? {
            View::Literal { text, .. } => NodeView::Number(Number::Decimal(text)),
            View::Variable(name) => NodeView::Variable(name),
            View::Negate(child) => NodeView::Negate(child),
            View::Binary(op, left, right) => NodeView::Binary(op, left, right),
            View::Call(function, args) => NodeView::Call(function, args.to_vec()),
        })
    }
}
