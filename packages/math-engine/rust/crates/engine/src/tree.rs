//! The view of a formula tree that the binary64 layers (Monte Carlo, the
//! second-order assessment) read a formula through.
//!
//! # The trait
//!
//! A tree is read through [`FormulaTree`]: a root, and for each node a
//! [`NodeView`] whose children are *cursors* of the tree's own choosing, of a
//! `Copy` type ([`FormulaTree::Node`]). An arena (the formula layer's
//! `Formula`, whose nodes are indices) uses an index; a tree whose nodes own
//! their children (the test trees of the binary64 layers) uses a reference to the node, by implementing the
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

use crate::binary64::from_decimal_text;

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
    /// A binary64 value within `bound` of the exact literal it stands for (a
    /// literal the engine built, whose exact value no decimal text holds).
    Bounded { value: f64, bound: f64 },
}

impl Number<'_> {
    /// The nearest double (text read as `Number(text)` reads it, correctly
    /// rounded; an overflow is infinite). The reader decides what to do with
    /// a value that is not finite.
    #[must_use]
    pub fn to_f64(self) -> f64 {
        match self {
            Number::Binary64(value) | Number::Bounded { value, .. } => value,
            Number::Decimal(text) => from_decimal_text(text),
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

// --- The formula limits ------------------------------------------------------
//
// The seven limits of PROTOCOL.md, section 9, in one type that the request
// layer reads into and the formula layer parses under (they were two types).
// What each limit measures:
//
// | limit | measures |
// | --- | --- |
// | `maxExpressionLength` | the formula text, in UTF-16 code units (the unit of a syntax error's `position`, and what a JavaScript caller's `formula.length` reports); checked before anything else |
// | `maxAstDepth` | the depth of the tree: a leaf is 1, a node is one more than its deepest child. Parentheses and unary plus are not nodes |
// | `maxAstNodes` | the nodes of the tree: literals, variables, negations, binary operations and calls |
// | `maxIdentifierLength` | the bytes of one identifier (a variable or a function name) |
// | `maxNumberLiteralLength` | the bytes of one literal as written (`0.50e+1` is 7) |
// | `maxSignificantDigits` | the digits of a literal's coefficient, integer and fraction part together, after its leading zeros (`0.00120` has 3, `1000` has 4, `0.0` has 0) |
// | `maxExponentMagnitude` | the magnitude of the exponent as written (`1e13` is 13, `1e-0013` is 13; `10000000000000` has none) |
//
// A [`FormulaLimits`] is valid by construction: it starts at the defaults (or
// at the ceilings) and [`FormulaLimits::set`] refuses a value outside
// `[minimum, ceiling]`.

/// One of the seven limits.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Limit {
    ExpressionLength,
    AstDepth,
    AstNodes,
    IdentifierLength,
    NumberLiteralLength,
    SignificantDigits,
    ExponentMagnitude,
}

impl Limit {
    /// Every limit, in the order of PROTOCOL.md's table.
    pub const ALL: [Limit; 7] = [
        Limit::ExpressionLength,
        Limit::AstDepth,
        Limit::AstNodes,
        Limit::IdentifierLength,
        Limit::NumberLiteralLength,
        Limit::SignificantDigits,
        Limit::ExponentMagnitude,
    ];

    /// The name on the wire (`options.formulaLimits.<name>`, the `limit`
    /// parameter of `ERR_FORMULA_LIMIT`).
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Limit::ExpressionLength => "maxExpressionLength",
            Limit::AstDepth => "maxAstDepth",
            Limit::AstNodes => "maxAstNodes",
            Limit::IdentifierLength => "maxIdentifierLength",
            Limit::NumberLiteralLength => "maxNumberLiteralLength",
            Limit::SignificantDigits => "maxSignificantDigits",
            Limit::ExponentMagnitude => "maxExponentMagnitude",
        }
    }

    /// The limit of that wire name.
    #[must_use]
    pub fn from_name(name: &str) -> Option<Limit> {
        Limit::ALL.into_iter().find(|limit| limit.name() == name)
    }

    /// The value when a request does not lower it.
    #[must_use]
    pub const fn default_value(self) -> u32 {
        match self {
            Limit::ExpressionLength => 2000,
            Limit::AstDepth => 256,
            Limit::AstNodes => 512,
            Limit::IdentifierLength => 96,
            Limit::NumberLiteralLength | Limit::SignificantDigits => 128,
            Limit::ExponentMagnitude => 12,
        }
    }

    /// The largest value a request may give.
    #[must_use]
    pub const fn ceiling(self) -> u32 {
        match self {
            Limit::ExpressionLength => 20000,
            Limit::AstDepth | Limit::NumberLiteralLength | Limit::SignificantDigits => 512,
            Limit::AstNodes => 10000,
            Limit::IdentifierLength => 256,
            Limit::ExponentMagnitude => 4931,
        }
    }

    /// The smallest value a request may give.
    #[must_use]
    pub const fn minimum(self) -> u32 {
        match self {
            Limit::ExponentMagnitude => 0,
            _ => 1,
        }
    }

    const fn index(self) -> usize {
        match self {
            Limit::ExpressionLength => 0,
            Limit::AstDepth => 1,
            Limit::AstNodes => 2,
            Limit::IdentifierLength => 3,
            Limit::NumberLiteralLength => 4,
            Limit::SignificantDigits => 5,
            Limit::ExponentMagnitude => 6,
        }
    }
}

impl fmt::Display for Limit {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.name())
    }
}

/// A value outside `[minimum, ceiling]` given for a limit (`ERR_OUT_OF_RANGE`
/// at `options.formulaLimits.<name>`, raised by the request layer).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct LimitOutOfRange {
    pub limit: Limit,
    pub min: u32,
    pub max: u32,
}

/// The seven limits a formula is parsed under.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct FormulaLimits {
    values: [u32; 7],
}

impl FormulaLimits {
    /// PROTOCOL.md's defaults.
    pub const DEFAULT: FormulaLimits = FormulaLimits {
        values: [
            Limit::ExpressionLength.default_value(),
            Limit::AstDepth.default_value(),
            Limit::AstNodes.default_value(),
            Limit::IdentifierLength.default_value(),
            Limit::NumberLiteralLength.default_value(),
            Limit::SignificantDigits.default_value(),
            Limit::ExponentMagnitude.default_value(),
        ],
    };

    /// Every limit at its ceiling: the most a request can obtain.
    pub const CEILING: FormulaLimits = FormulaLimits {
        values: [
            Limit::ExpressionLength.ceiling(),
            Limit::AstDepth.ceiling(),
            Limit::AstNodes.ceiling(),
            Limit::IdentifierLength.ceiling(),
            Limit::NumberLiteralLength.ceiling(),
            Limit::SignificantDigits.ceiling(),
            Limit::ExponentMagnitude.ceiling(),
        ],
    };

    /// Limits far beyond the ceilings, which no request can obtain: for the
    /// tests that parse a normal form back (a literal's canonical text can be
    /// longer than it was written: `1e-6` is `0.000001`) and for the probes
    /// that time the binary64 layers on trees larger than a request's.
    pub const UNBOUNDED: FormulaLimits = FormulaLimits {
        values: [
            u32::MAX,
            100_000,
            1_000_000,
            100_000,
            100_000,
            100_000,
            100_000,
        ],
    };

    /// The names of the limits in a request (`options.formulaLimits`), in
    /// the order of [`Limit::ALL`].
    pub const FIELDS: [&'static str; 7] = [
        Limit::ExpressionLength.name(),
        Limit::AstDepth.name(),
        Limit::AstNodes.name(),
        Limit::IdentifierLength.name(),
        Limit::NumberLiteralLength.name(),
        Limit::SignificantDigits.name(),
        Limit::ExponentMagnitude.name(),
    ];

    /// Every limit as `(name, value)`, in the order of [`Limit::ALL`].
    #[must_use]
    pub fn entries(&self) -> [(&'static str, u32); 7] {
        Limit::ALL.map(|limit| (limit.name(), self.get(limit)))
    }

    /// The value of one limit.
    #[must_use]
    pub fn get(&self, limit: Limit) -> u32 {
        self.values.get(limit.index()).copied().unwrap_or(0)
    }

    /// The value of one limit, as a `usize`.
    #[must_use]
    pub fn get_usize(&self, limit: Limit) -> usize {
        usize::try_from(self.get(limit)).unwrap_or(usize::MAX)
    }

    /// Sets one limit, within `[minimum, ceiling]`.
    pub fn set(&mut self, limit: Limit, value: u64) -> Result<(), LimitOutOfRange> {
        let refused = LimitOutOfRange {
            limit,
            min: limit.minimum(),
            max: limit.ceiling(),
        };
        let value = u32::try_from(value).map_err(|_| refused)?;
        if value < limit.minimum() || value > limit.ceiling() {
            return Err(refused);
        }
        if let Some(slot) = self.values.get_mut(limit.index()) {
            *slot = value;
        }
        Ok(())
    }

    /// These limits with one of them set.
    pub fn with(mut self, limit: Limit, value: u64) -> Result<FormulaLimits, LimitOutOfRange> {
        self.set(limit, value)?;
        Ok(self)
    }
}

impl Default for FormulaLimits {
    fn default() -> FormulaLimits {
        FormulaLimits::DEFAULT
    }
}
