//! The view of a formula tree that the binary64 layers (Monte Carlo, the
//! second-order assessment) read a formula through.
//!
//! # The trait
//!
//! A tree is read through [`FormulaTree`]: a root, and for each node a
//! [`NodeView`] whose children are *cursors* of the tree's own choosing, of a
//! `Copy` type ([`FormulaTree::Node`]). An arena (the formula layer's
//! `Formula`, whose nodes are indices) uses an index; a tree whose nodes own
//! their children (the 0.7.0 parser's `FormulaAstNode`, the test trees of the
//! binary64 layers) uses a reference to the node, by implementing the
//! simpler [`OwnedNode`], which every such type gets [`FormulaTree`] from.
//! Nothing in the trait asks for a reference to a child node, so no tree has
//! to be boxed to be read, and a reader walks any tree with a stack of its
//! own: nothing here recurses.
//!
//! A literal is given either as a binary64 value (a tree that already has
//! one) or as decimal text (the exact literal, as the formula layer holds it);
//! [`Number::to_f64`] reads the text as the nearest double, as JavaScript's
//! `Number(text)` does, correctly rounded.
//!
//! # The enums
//!
//! [`BinaryOp`], [`Function`] and [`Arity`] are the operators and functions
//! of SPEC.md section 3, shared by every layer that reads a formula.

use std::fmt;

use crate::numeric::number_text::parse_number;

/// A binary operator of SPEC section 3.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum BinaryOp {
    Add,
    Subtract,
    Multiply,
    Divide,
    Power,
}

impl BinaryOp {
    /// The operator as written.
    #[must_use]
    pub const fn symbol(self) -> &'static str {
        match self {
            BinaryOp::Add => "+",
            BinaryOp::Subtract => "-",
            BinaryOp::Multiply => "*",
            BinaryOp::Divide => "/",
            BinaryOp::Power => "^",
        }
    }
}

/// How many arguments a function takes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Arity {
    Exactly(u8),
    AtLeast(u8),
}

impl Arity {
    /// Whether `count` arguments are allowed.
    #[must_use]
    pub fn allows(self, count: usize) -> bool {
        match self {
            Arity::Exactly(n) => count == usize::from(n),
            Arity::AtLeast(n) => count >= usize::from(n),
        }
    }

    /// The fewest arguments.
    #[must_use]
    pub const fn minimum(self) -> u8 {
        match self {
            Arity::Exactly(n) | Arity::AtLeast(n) => n,
        }
    }

    /// The most arguments, when there is a most.
    #[must_use]
    pub const fn maximum(self) -> Option<u8> {
        match self {
            Arity::Exactly(n) => Some(n),
            Arity::AtLeast(_) => None,
        }
    }
}

/// A function of SPEC section 3.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Function {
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
    Min,
    Max,
    Floor,
    Ceil,
    Round,
    StudentTInverse2t,
    IfZero,
    Pi,
}

impl Function {
    /// Every function.
    pub const ALL: [Function; 19] = [
        Function::Sqrt,
        Function::Abs,
        Function::Sin,
        Function::Cos,
        Function::Tan,
        Function::Asin,
        Function::Acos,
        Function::Atan,
        Function::Log,
        Function::Log10,
        Function::Exp,
        Function::Min,
        Function::Max,
        Function::Floor,
        Function::Ceil,
        Function::Round,
        Function::StudentTInverse2t,
        Function::IfZero,
        Function::Pi,
    ];

    /// The name the formula language uses.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Function::Sqrt => "sqrt",
            Function::Abs => "abs",
            Function::Sin => "sin",
            Function::Cos => "cos",
            Function::Tan => "tan",
            Function::Asin => "asin",
            Function::Acos => "acos",
            Function::Atan => "atan",
            Function::Log => "log",
            Function::Log10 => "log10",
            Function::Exp => "exp",
            Function::Min => "min",
            Function::Max => "max",
            Function::Floor => "floor",
            Function::Ceil => "ceil",
            Function::Round => "round",
            Function::StudentTInverse2t => "student_t_inverse_2t",
            Function::IfZero => "if_zero",
            Function::Pi => "pi",
        }
    }

    /// The function of that name.
    #[must_use]
    pub fn from_name(name: &str) -> Option<Function> {
        Function::ALL.into_iter().find(|f| f.name() == name)
    }

    #[must_use]
    pub const fn arity(self) -> Arity {
        match self {
            Function::Min | Function::Max => Arity::AtLeast(1),
            Function::IfZero => Arity::Exactly(3),
            Function::StudentTInverse2t => Arity::Exactly(2),
            Function::Pi => Arity::Exactly(0),
            _ => Arity::Exactly(1),
        }
    }

    /// The functions of SPEC 4.2's last paragraph, which have no derivative
    /// the engine will invent.
    #[must_use]
    pub const fn is_non_smooth(self) -> bool {
        matches!(
            self,
            Function::Abs
                | Function::Floor
                | Function::Ceil
                | Function::Round
                | Function::Min
                | Function::Max
                | Function::IfZero
                | Function::StudentTInverse2t
        )
    }
}

impl fmt::Display for Function {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.name())
    }
}

/// A literal as a tree gives it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Number<'a> {
    /// A binary64 value the tree already holds.
    Binary64(f64),
    /// Decimal text (`0.5`, `1.5E-7`, `1E+40`): the exact literal.
    Decimal(&'a str),
}

impl Number<'_> {
    /// The nearest double (text read as `Number(text)` reads it, correctly
    /// rounded; an overflow is infinite). The reader decides what to do with
    /// a value that is not finite.
    #[must_use]
    pub fn to_f64(self) -> f64 {
        match self {
            Number::Binary64(value) => value,
            Number::Decimal(text) => parse_number(text),
        }
    }
}

/// One node of a formula tree, its children as cursors.
#[derive(Clone, Debug, PartialEq)]
pub enum NodeView<'a, N> {
    Number(Number<'a>),
    Variable(&'a str),
    Negate(N),
    /// Unary plus (a tree that keeps it as a node).
    Identity(N),
    Binary(BinaryOp, N, N),
    Call(Function, Vec<N>),
}

/// A tree that cannot be read (a cursor that names no node).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TreeError {
    pub what: &'static str,
}

/// A formula tree a binary64 layer can read.
pub trait FormulaTree {
    /// A cursor on one node: an index, or a reference to the node.
    type Node<'a>: Copy
    where
        Self: 'a;

    /// The root.
    fn root(&self) -> Self::Node<'_>;

    /// One node.
    fn view<'a>(&'a self, node: Self::Node<'a>) -> Result<NodeView<'a, Self::Node<'a>>, TreeError>;
}

/// A tree whose nodes own their children: each node is its own cursor.
pub trait OwnedNode {
    /// This node, its children by reference.
    fn node_view(&self) -> NodeView<'_, &Self>;
}

impl<T: OwnedNode> FormulaTree for T {
    type Node<'a>
        = &'a T
    where
        T: 'a;

    fn root(&self) -> &T {
        self
    }

    fn view<'a>(&'a self, node: &'a T) -> Result<NodeView<'a, &'a T>, TreeError> {
        Ok(node.node_view())
    }
}
