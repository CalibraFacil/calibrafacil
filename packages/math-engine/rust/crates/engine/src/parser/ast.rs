//! Port of `src/parser/ast.ts`.
//!
//! The tree is a boxed enum. It is never deeper than the parser's own
//! recursion allows *unless it came out of a long chain of operators of one
//! precedence* (`a + a + a + …` is a tree as deep as it has terms, and the
//! reference's parser accepts it: only `validateAst` refuses it). Such a tree
//! must be safe to build, to drop and to walk, whatever its depth, so
//! [`FormulaAstNode`] drops iteratively, and every walk in this crate (the
//! validator, the conversions below) is either iterative or bounded.
//!
//! `Clone`, `Debug` and `PartialEq` are derived and recurse on the depth of
//! the tree: use them on a tree that [`crate::parser::validate`] accepted
//! (at most `maxAstDepth` deep, 500 through the engine's options), not on the
//! raw output of the parser.

use std::mem;

use crate::errors::Unmodelled;
use crate::value::{JsValue, Record, json};

/// `UnaryOperator`: `"+"` or `"-"`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum UnaryOperator {
    Plus,
    Minus,
}

impl UnaryOperator {
    /// The operator's text.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            UnaryOperator::Plus => "+",
            UnaryOperator::Minus => "-",
        }
    }

    /// The operator whose text is `text`.
    #[must_use]
    pub fn from_text(text: &str) -> Option<UnaryOperator> {
        match text {
            "+" => Some(UnaryOperator::Plus),
            "-" => Some(UnaryOperator::Minus),
            _ => None,
        }
    }
}

/// `BinaryOperator`: `"+" | "-" | "*" | "/" | "^"`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BinaryOperator {
    Add,
    Subtract,
    Multiply,
    Divide,
    Power,
}

impl BinaryOperator {
    /// The operator's text.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            BinaryOperator::Add => "+",
            BinaryOperator::Subtract => "-",
            BinaryOperator::Multiply => "*",
            BinaryOperator::Divide => "/",
            BinaryOperator::Power => "^",
        }
    }

    /// The operator whose text is `text`.
    #[must_use]
    pub fn from_text(text: &str) -> Option<BinaryOperator> {
        match text {
            "+" => Some(BinaryOperator::Add),
            "-" => Some(BinaryOperator::Subtract),
            "*" => Some(BinaryOperator::Multiply),
            "/" => Some(BinaryOperator::Divide),
            "^" => Some(BinaryOperator::Power),
            _ => None,
        }
    }
}

/// An entry of `FUNCTION_ARITY`: `{ min, max }`, `max` being `null` when unbounded.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Arity {
    pub min: usize,
    pub max: Option<usize>,
}

impl Arity {
    /// Whether a call with `count` arguments is refused: `count < min ||
    /// (max !== null && count > max)`.
    #[must_use]
    pub fn refuses(self, count: usize) -> bool {
        count < self.min || self.max.is_some_and(|max| count > max)
    }
}

macro_rules! safe_functions {
    ($($variant:ident => $name:literal, $min:literal, $max:expr;)*) => {
        /// One of `SAFE_FUNCTIONS`.
        #[derive(Clone, Copy, Debug, PartialEq, Eq)]
        pub enum SafeFunction {
            $($variant,)*
        }

        /// `SAFE_FUNCTIONS`, in the reference's order.
        pub const SAFE_FUNCTIONS: &[SafeFunction] = &[$(SafeFunction::$variant,)*];

        /// The names of `SAFE_FUNCTIONS`, in the reference's order.
        pub const SAFE_FUNCTION_NAMES: &[&str] = &[$($name,)*];

        impl SafeFunction {
            /// The function's name.
            #[must_use]
            pub const fn as_str(self) -> &'static str {
                match self {
                    $(SafeFunction::$variant => $name,)*
                }
            }

            /// The function named `name` (`isSafeFunctionName`, with the function).
            #[must_use]
            pub fn from_name(name: &str) -> Option<SafeFunction> {
                match name {
                    $($name => Some(SafeFunction::$variant),)*
                    _ => None,
                }
            }

            /// `FUNCTION_ARITY[name]`.
            #[must_use]
            pub const fn arity(self) -> Arity {
                match self {
                    $(SafeFunction::$variant => Arity { min: $min, max: $max },)*
                }
            }
        }
    };
}

safe_functions! {
    Sqrt => "sqrt", 1, Some(1);
    Abs => "abs", 1, Some(1);
    Sin => "sin", 1, Some(1);
    Cos => "cos", 1, Some(1);
    Tan => "tan", 1, Some(1);
    Asin => "asin", 1, Some(1);
    Acos => "acos", 1, Some(1);
    Atan => "atan", 1, Some(1);
    Log => "log", 1, Some(1);
    Log10 => "log10", 1, Some(1);
    Exp => "exp", 1, Some(1);
    Min => "min", 1, None;
    Max => "max", 1, None;
    Floor => "floor", 1, Some(1);
    Ceil => "ceil", 1, Some(1);
    Round => "round", 1, Some(1);
    StudentTInverse2t => "student_t_inverse_2t", 2, Some(2);
    IfZero => "if_zero", 3, Some(3);
}

/// `isSafeFunctionName`.
#[must_use]
pub fn is_safe_function_name(value: &str) -> bool {
    SafeFunction::from_name(value).is_some()
}

/// The names `FUNCTION_ARITY` has through `Object.prototype`: the reference
/// looks the arity of a call up by a plain property read, so for a name in
/// this list the lookup finds a function or an object without `min` and
/// `max`, and no arity check can fail (see `parser::validate`). `"prototype"`
/// is not here: it is not a property of `Object.prototype`.
pub const OBJECT_PROTOTYPE_NAMES: [&str; 12] = [
    "__proto__",
    "constructor",
    "toString",
    "toLocaleString",
    "valueOf",
    "hasOwnProperty",
    "isPrototypeOf",
    "propertyIsEnumerable",
    "__defineGetter__",
    "__defineSetter__",
    "__lookupGetter__",
    "__lookupSetter__",
];

/// `FormulaAstNode`: the five node kinds the parser writes.
#[derive(Clone, Debug, PartialEq)]
pub enum FormulaAstNode {
    NumberLiteral {
        raw: String,
    },
    Variable {
        name: String,
    },
    UnaryExpression {
        operator: UnaryOperator,
        argument: Box<FormulaAstNode>,
    },
    BinaryExpression {
        operator: BinaryOperator,
        left: Box<FormulaAstNode>,
        right: Box<FormulaAstNode>,
    },
    CallExpression {
        function_name: SafeFunction,
        args: Vec<FormulaAstNode>,
    },
}

impl FormulaAstNode {
    fn placeholder() -> FormulaAstNode {
        FormulaAstNode::Variable {
            name: String::new(),
        }
    }

    fn take_children(&mut self, into: &mut Vec<FormulaAstNode>) {
        match self {
            FormulaAstNode::NumberLiteral { .. } | FormulaAstNode::Variable { .. } => {}
            FormulaAstNode::UnaryExpression { argument, .. } => {
                into.push(mem::replace(&mut **argument, FormulaAstNode::placeholder()));
            }
            FormulaAstNode::BinaryExpression { left, right, .. } => {
                into.push(mem::replace(&mut **left, FormulaAstNode::placeholder()));
                into.push(mem::replace(&mut **right, FormulaAstNode::placeholder()));
            }
            FormulaAstNode::CallExpression { args, .. } => into.append(args),
        }
    }
}

impl Drop for FormulaAstNode {
    /// A chain of operators makes a tree as deep as the formula is long, and a
    /// derived drop would recurse on that depth: the children go onto a stack
    /// instead, one level at a time.
    fn drop(&mut self) {
        let mut pending = Vec::new();
        self.take_children(&mut pending);
        while let Some(mut node) = pending.pop() {
            node.take_children(&mut pending);
        }
    }
}

/// The deepest JSON nesting a tree may take on the wire. The response wraps
/// the value in one more level; `json::MAX_DEPTH` is what the reader, the
/// writer and every walk of a [`JsValue`] are sized for, and the reference's
/// own encoder stops at 2000 (`conformance/tjson.ts`).
pub const MAX_WIRE_LEVELS: usize = 1000;

fn entry(key: &str, value: JsValue) -> (String, JsValue) {
    (key.to_owned(), value)
}

enum Work<'a> {
    Visit(&'a FormulaAstNode, usize),
    Build(&'a FormulaAstNode),
}

fn finished(done: &mut Vec<JsValue>) -> Result<JsValue, Unmodelled> {
    done.pop()
        .ok_or_else(|| Unmodelled::new("a node was built before its children"))
}

impl FormulaAstNode {
    /// The object the reference's parser builds, keys in the order it writes
    /// them: `kind` first, then the fields in the order of the object literal.
    ///
    /// Built bottom-up with a stack of its own, so that no depth of tree
    /// exhausts the call stack; a tree deeper than [`MAX_WIRE_LEVELS`] cannot be
    /// carried by the wire (the reference's encoder refuses it too, past 2000: a
    /// defect of the harness, not an engine result), and is [`Unmodelled`].
    pub fn to_js(&self) -> Result<JsValue, Unmodelled> {
        let mut work = vec![Work::Visit(self, 1)];
        let mut done: Vec<JsValue> = Vec::new();
        while let Some(item) = work.pop() {
            match item {
                Work::Visit(node, level) => {
                    if level > MAX_WIRE_LEVELS {
                        return Err(Unmodelled::new(
                            "the tree is deeper than the wire carries; the reference's encoder refuses a result this deep too",
                        ));
                    }
                    let child_level = level.saturating_add(1);
                    match node {
                        FormulaAstNode::NumberLiteral { raw } => done.push(JsValue::object(vec![
                            entry("kind", JsValue::from("NumberLiteral")),
                            entry("raw", JsValue::from(raw)),
                        ])),
                        FormulaAstNode::Variable { name } => done.push(JsValue::object(vec![
                            entry("kind", JsValue::from("Variable")),
                            entry("name", JsValue::from(name)),
                        ])),
                        FormulaAstNode::UnaryExpression { argument, .. } => {
                            work.push(Work::Build(node));
                            work.push(Work::Visit(argument, child_level));
                        }
                        FormulaAstNode::BinaryExpression { left, right, .. } => {
                            work.push(Work::Build(node));
                            work.push(Work::Visit(right, child_level));
                            work.push(Work::Visit(left, child_level));
                        }
                        FormulaAstNode::CallExpression { args, .. } => {
                            work.push(Work::Build(node));
                            let element_level = child_level.saturating_add(1);
                            for arg in args.iter().rev() {
                                work.push(Work::Visit(arg, element_level));
                            }
                        }
                    }
                }
                Work::Build(node) => {
                    let built = match node {
                        FormulaAstNode::UnaryExpression { operator, .. } => JsValue::object(vec![
                            entry("kind", JsValue::from("UnaryExpression")),
                            entry("operator", JsValue::from(operator.as_str())),
                            entry("argument", finished(&mut done)?),
                        ]),
                        FormulaAstNode::BinaryExpression { operator, .. } => {
                            let right = finished(&mut done)?;
                            let left = finished(&mut done)?;
                            JsValue::object(vec![
                                entry("kind", JsValue::from("BinaryExpression")),
                                entry("operator", JsValue::from(operator.as_str())),
                                entry("left", left),
                                entry("right", right),
                            ])
                        }
                        FormulaAstNode::CallExpression {
                            function_name,
                            args,
                        } => {
                            let first = done.len().saturating_sub(args.len());
                            JsValue::object(vec![
                                entry("kind", JsValue::from("CallExpression")),
                                entry("functionName", JsValue::from(function_name.as_str())),
                                entry("args", JsValue::Array(done.split_off(first))),
                            ])
                        }
                        FormulaAstNode::NumberLiteral { .. } | FormulaAstNode::Variable { .. } => {
                            return Err(Unmodelled::new("a leaf has nothing to build"));
                        }
                    };
                    done.push(built);
                }
            }
        }
        finished(&mut done)
    }
}

/// A [`JsValue`] that is not a tree of the shape [`FormulaAstNode`] has.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AstShapeError {
    pub reason: String,
}

impl AstShapeError {
    fn new(reason: impl Into<String>) -> AstShapeError {
        AstShapeError {
            reason: reason.into(),
        }
    }
}

impl std::fmt::Display for AstShapeError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(formatter, "not a formula tree: {}", self.reason)
    }
}

impl std::error::Error for AstShapeError {}

fn field<'a>(record: &'a Record, key: &str) -> Result<&'a JsValue, AstShapeError> {
    match record.get(key) {
        Some(JsValue::Accessor) => Err(AstShapeError::new(format!("{key} is an accessor"))),
        Some(value) => Ok(value),
        None => Err(AstShapeError::new(format!("{key} is missing"))),
    }
}

fn text_field<'a>(record: &'a Record, key: &str) -> Result<&'a str, AstShapeError> {
    field(record, key)?
        .as_str()
        .ok_or_else(|| AstShapeError::new(format!("{key} is not a string")))
}

impl FormulaAstNode {
    /// The tree a [`JsValue`] describes, when it is exactly what the parser
    /// writes: a plain object per node, with a known `kind`, the fields of that
    /// kind (extra properties are ignored), operators and function names that
    /// the language has, and dense `args`.
    ///
    /// This is the conversion for the operations that take a tree and have no
    /// use for a malformed one; the validator reads a [`JsValue`] directly,
    /// because what it does with a malformed tree is part of its behaviour.
    pub fn from_js(value: &JsValue) -> Result<FormulaAstNode, AstShapeError> {
        FormulaAstNode::from_js_at(value, 1)
    }

    fn from_js_at(value: &JsValue, level: usize) -> Result<FormulaAstNode, AstShapeError> {
        if level > json::MAX_DEPTH {
            return Err(AstShapeError::new(
                "the tree is deeper than the wire carries",
            ));
        }
        let JsValue::Object(record) = value else {
            return Err(AstShapeError::new("a node is not a plain object"));
        };
        let child_level = level.saturating_add(1);
        match text_field(record, "kind")? {
            "NumberLiteral" => Ok(FormulaAstNode::NumberLiteral {
                raw: text_field(record, "raw")?.to_owned(),
            }),
            "Variable" => Ok(FormulaAstNode::Variable {
                name: text_field(record, "name")?.to_owned(),
            }),
            "UnaryExpression" => {
                let operator = UnaryOperator::from_text(text_field(record, "operator")?)
                    .ok_or_else(|| AstShapeError::new("operator is not + or -"))?;
                let argument = FormulaAstNode::from_js_at(field(record, "argument")?, child_level)?;
                Ok(FormulaAstNode::UnaryExpression {
                    operator,
                    argument: Box::new(argument),
                })
            }
            "BinaryExpression" => {
                let operator = BinaryOperator::from_text(text_field(record, "operator")?)
                    .ok_or_else(|| AstShapeError::new("operator is not + - * / ^"))?;
                let left = FormulaAstNode::from_js_at(field(record, "left")?, child_level)?;
                let right = FormulaAstNode::from_js_at(field(record, "right")?, child_level)?;
                Ok(FormulaAstNode::BinaryExpression {
                    operator,
                    left: Box::new(left),
                    right: Box::new(right),
                })
            }
            "CallExpression" => {
                let function_name = SafeFunction::from_name(text_field(record, "functionName")?)
                    .ok_or_else(|| AstShapeError::new("functionName is not a safe function"))?;
                let JsValue::Array(elements) = field(record, "args")? else {
                    return Err(AstShapeError::new("args is not an array"));
                };
                let element_level = child_level.saturating_add(1);
                let mut args = Vec::with_capacity(elements.len());
                for element in elements {
                    args.push(FormulaAstNode::from_js_at(element, element_level)?);
                }
                Ok(FormulaAstNode::CallExpression {
                    function_name,
                    args,
                })
            }
            other => Err(AstShapeError::new(format!("unknown kind {other:?}"))),
        }
    }
}

#[cfg(test)]
mod tests;
