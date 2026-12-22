//! Text to tree: a lexer and an operator-precedence parser with explicit
//! stacks (no recursion anywhere, so no input can exhaust the call stack).
//!
//! # Grammar (SPEC section 3)
//!
//! ```text
//! formula        = sum END
//! sum            = product { ("+" | "-") product }          left-associative
//! product        = unary { ("*" | "/") unary }              left-associative
//! unary          = ("+" | "-") unary | power
//! power          = primary [ "^" unary ]                    right-associative
//! primary        = literal | call | identifier | "(" sum ")"
//! call           = identifier "(" [ sum { "," sum } ] ")"   an identifier followed by "(" is a call
//! literal        = ( digits [ "." digits ] | "." digits ) [ ("e" | "E") [ "+" | "-" ] digits ]
//! identifier     = [A-Za-z_] [A-Za-z0-9_]*
//! whitespace     = " " | "\t" | "\n" | "\r", between any two tokens
//! ```
//!
//! So `-2^2` is `-(2^2)`, `2^3^2` is `2^(3^2)`, `2^-1` is `2^(-1)` and
//! `-a*b` is `(-a)*b`. Unary plus is the identity and makes no node;
//! parentheses make no node.
//!
//! The parser is the shunting-yard algorithm with four precedences (`+ -`: 1,
//! `* /`: 2, prefix `-`: 3, `^`: 4, right-associative), which accepts exactly
//! the grammar above and builds the same tree (the tests compare it with a
//! recursive-descent parser of the grammar on generated formulas).
//!
//! # Order of the checks
//!
//! The length of the whole text comes first. Then the text is read left to
//! right, and the first problem met is the error: a character that starts no
//! token, a token that cannot come where it is, a token's own limits (an
//! identifier's length; a literal's length, then its digits, then its
//! exponent, then its value's size) when it is read, an unknown function when
//! its name is followed by `(`, an arity when its `)` is read, and the node
//! count, then the depth, when a node is completed (children before
//! parents).
//! Everything before the first non-ASCII character is ASCII, so the byte
//! offsets used here are UTF-16 positions.

use std::collections::BTreeMap;

use crate::real::{NumberLimits, RealError, Work, parse_decimal};

use super::arena::{Literal, Node, NodeId};
use super::error::FormulaError;
use super::limits::{FormulaLimits, Limit};
use super::text::decimal_text;
use crate::tree::{BinaryOp, Function};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Kind {
    Number,
    Identifier,
    Plus,
    Minus,
    Star,
    Slash,
    Caret,
    Open,
    Close,
    Comma,
    End,
}

#[derive(Clone, Copy, Debug)]
struct Token {
    kind: Kind,
    start: usize,
    end: usize,
}

fn is_space(byte: u8) -> bool {
    matches!(byte, b' ' | b'\t' | b'\n' | b'\r')
}

fn is_identifier_start(byte: u8) -> bool {
    byte.is_ascii_alphabetic() || byte == b'_'
}

fn is_identifier_continue(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_'
}

/// The parts of a literal that was read, as byte ranges.
#[derive(Clone, Copy, Debug)]
struct LiteralParts {
    integer: (usize, usize),
    fraction: (usize, usize),
    exponent_negative: bool,
    exponent: (usize, usize),
}

struct Lexer<'a> {
    text: &'a str,
    bytes: &'a [u8],
    at: usize,
    limits: &'a FormulaLimits,
    literal: LiteralParts,
}

impl<'a> Lexer<'a> {
    fn byte(&self, at: usize) -> Option<u8> {
        self.bytes.get(at).copied()
    }

    fn digits_from(&self, mut at: usize) -> usize {
        while self.byte(at).is_some_and(|b| b.is_ascii_digit()) {
            at = at.saturating_add(1);
        }
        at
    }

    fn skip_space(&mut self) {
        while self.byte(self.at).is_some_and(is_space) {
            self.at = self.at.saturating_add(1);
        }
    }

    /// Whether the next character that is not whitespace is `(`.
    fn open_follows(&self) -> bool {
        let mut at = self.at;
        while self.byte(at).is_some_and(is_space) {
            at = at.saturating_add(1);
        }
        self.byte(at) == Some(b'(')
    }

    fn syntax_at(&self, at: usize) -> FormulaError {
        let found = self
            .text
            .get(at..)
            .and_then(|rest| rest.chars().next())
            .map(String::from)
            .unwrap_or_default();
        FormulaError::Syntax {
            position: at,
            found,
        }
    }

    fn next(&mut self) -> Result<Token, FormulaError> {
        self.skip_space();
        let start = self.at;
        let Some(byte) = self.byte(start) else {
            return Ok(Token {
                kind: Kind::End,
                start,
                end: start,
            });
        };
        let next_is_digit = self
            .byte(start.saturating_add(1))
            .is_some_and(|b| b.is_ascii_digit());
        if byte.is_ascii_digit() || (byte == b'.' && next_is_digit) {
            return self.number(start);
        }
        if is_identifier_start(byte) {
            let mut end = start.saturating_add(1);
            while self.byte(end).is_some_and(is_identifier_continue) {
                end = end.saturating_add(1);
            }
            let maximum = self.limits.get(Limit::IdentifierLength);
            if end.saturating_sub(start) > self.limits.get_usize(Limit::IdentifierLength) {
                return Err(FormulaError::Limit {
                    limit: Limit::IdentifierLength,
                    maximum,
                });
            }
            self.at = end;
            return Ok(Token {
                kind: Kind::Identifier,
                start,
                end,
            });
        }
        let kind = match byte {
            b'+' => Kind::Plus,
            b'-' => Kind::Minus,
            b'*' => Kind::Star,
            b'/' => Kind::Slash,
            b'^' => Kind::Caret,
            b'(' => Kind::Open,
            b')' => Kind::Close,
            b',' => Kind::Comma,
            _ => return Err(self.syntax_at(start)),
        };
        let end = start.saturating_add(1);
        self.at = end;
        Ok(Token { kind, start, end })
    }

    /// A literal from `start`, which is a digit or a point followed by one;
    /// its limits are checked here, in the order of the module's
    /// documentation.
    fn number(&mut self, start: usize) -> Result<Token, FormulaError> {
        let integer_end = self.digits_from(start);
        let mut end = integer_end;
        let mut fraction = (end, end);
        if self.byte(end) == Some(b'.')
            && self
                .byte(end.saturating_add(1))
                .is_some_and(|b| b.is_ascii_digit())
        {
            let fraction_start = end.saturating_add(1);
            end = self.digits_from(fraction_start);
            fraction = (fraction_start, end);
        }
        let mut exponent = (end, end);
        let mut exponent_negative = false;
        if matches!(self.byte(end), Some(b'e' | b'E')) {
            let mut digits_start = end.saturating_add(1);
            let sign = self.byte(digits_start);
            if matches!(sign, Some(b'+' | b'-')) {
                digits_start = digits_start.saturating_add(1);
            }
            let digits_end = self.digits_from(digits_start);
            if digits_end > digits_start {
                exponent_negative = sign == Some(b'-');
                exponent = (digits_start, digits_end);
                end = digits_end;
            }
        }
        let limits = self.limits;
        if end.saturating_sub(start) > limits.get_usize(Limit::NumberLiteralLength) {
            return Err(FormulaError::Limit {
                limit: Limit::NumberLiteralLength,
                maximum: limits.get(Limit::NumberLiteralLength),
            });
        }
        let integer_digits = self.bytes.get(start..integer_end).unwrap_or_default();
        let fraction_digits = self.bytes.get(fraction.0..fraction.1).unwrap_or_default();
        let leading_zeros = integer_digits
            .iter()
            .chain(fraction_digits)
            .take_while(|&&b| b == b'0')
            .count();
        let significant = integer_digits
            .len()
            .saturating_add(fraction_digits.len())
            .saturating_sub(leading_zeros);
        if significant > limits.get_usize(Limit::SignificantDigits) {
            return Err(FormulaError::Limit {
                limit: Limit::SignificantDigits,
                maximum: limits.get(Limit::SignificantDigits),
            });
        }
        let maximum = limits.get(Limit::ExponentMagnitude);
        let mut magnitude: u32 = 0;
        for &b in self.bytes.get(exponent.0..exponent.1).unwrap_or_default() {
            let refused = FormulaError::Limit {
                limit: Limit::ExponentMagnitude,
                maximum,
            };
            magnitude = magnitude
                .checked_mul(10)
                .and_then(|m| m.checked_add(u32::from(b.wrapping_sub(b'0'))))
                .ok_or(refused.clone())?;
            if magnitude > maximum {
                return Err(refused);
            }
        }
        self.literal = LiteralParts {
            integer: (start, integer_end),
            fraction,
            exponent_negative,
            exponent,
        };
        self.at = end;
        Ok(Token {
            kind: Kind::Number,
            start,
            end,
        })
    }
}

/// The literal just read, as its canonical text and exact value.
fn literal_value(
    bytes: &[u8],
    parts: &LiteralParts,
    position: usize,
    work: &mut Work,
) -> Result<Literal, FormulaError> {
    let digits_of = |range: (usize, usize)| bytes.get(range.0..range.1).unwrap_or_default();
    let mut coefficient: Vec<u8> = Vec::new();
    coefficient.extend_from_slice(digits_of(parts.integer));
    coefficient.extend_from_slice(digits_of(parts.fraction));
    let leading = coefficient.iter().take_while(|&&b| b == b'0').count();
    let trailing = coefficient.iter().rev().take_while(|&&b| b == b'0').count();
    let significant: &[u8] = if leading >= coefficient.len() {
        &[]
    } else {
        coefficient
            .get(leading..coefficient.len().saturating_sub(trailing))
            .unwrap_or_default()
    };
    let digits: String = significant.iter().map(|&b| char::from(b)).collect();
    let mut written: i64 = 0;
    for &b in digits_of(parts.exponent) {
        written = written
            .saturating_mul(10)
            .saturating_add(i64::from(b.wrapping_sub(b'0')));
    }
    if parts.exponent_negative {
        written = written.saturating_neg();
    }
    let fraction_length =
        i64::try_from(parts.fraction.1.saturating_sub(parts.fraction.0)).unwrap_or(i64::MAX);
    let trailing = i64::try_from(trailing).unwrap_or(i64::MAX);
    let exponent = written
        .saturating_sub(fraction_length)
        .saturating_add(trailing);
    if digits.is_empty() {
        return Ok(Literal {
            value: crate::real::Exact::zero(),
            text: "0".to_owned(),
            binary: None,
        });
    }
    let text = decimal_text(false, &digits, exponent);
    let source = format!("{digits}e{exponent}");
    let wide = NumberLimits {
        max_length: usize::MAX,
        max_digits: usize::MAX,
        max_exponent: u64::MAX,
    };
    // Read on the calculation's budget (SPEC 10): the digits, the power of
    // ten (built once per exponent for the calculation, `int::pow10_cached`)
    // and the fraction they make, each charged by its operands.
    match parse_decimal(&source, &wide, work) {
        Ok(value) => Ok(Literal {
            value,
            text,
            binary: None,
        }),
        Err(RealError::ValueSize { .. }) => Err(FormulaError::LiteralRange { position }),
        Err(RealError::WorkExceeded { .. }) => Err(FormulaError::WorkExceeded { position }),
        Err(_) => Err(FormulaError::Internal {
            site: "a canonical literal that the number layer does not read",
        }),
    }
}

/// An operator waiting on the stack.
#[derive(Clone, Copy, Debug)]
enum Pending {
    Negate,
    Binary(BinaryOp),
    Open,
    Call {
        function: Function,
        position: usize,
        /// The operand stack's length when the call opened.
        base: usize,
    },
}

/// The precedence of an operator, and whether it is right-associative.
fn precedence(op: BinaryOp) -> (u8, bool) {
    match op {
        BinaryOp::Add | BinaryOp::Subtract => (1, false),
        BinaryOp::Multiply | BinaryOp::Divide => (2, false),
        BinaryOp::Power => (4, true),
    }
}

const NEGATE_PRECEDENCE: u8 = 3;

/// What the parser produces.
#[derive(Debug)]
pub(super) struct Parsed {
    pub nodes: Vec<Node>,
    pub args: Vec<NodeId>,
    /// The distinct variable names, sorted, with the position of the first
    /// occurrence of each.
    pub symbols: Vec<(String, usize)>,
    pub depth: u32,
}

struct Builder<'a> {
    limits: &'a FormulaLimits,
    nodes: Vec<Node>,
    depths: Vec<u32>,
    args: Vec<NodeId>,
    operands: Vec<NodeId>,
    /// Variable name → (id in order of first appearance, first position).
    names: BTreeMap<String, (u32, usize)>,
}

impl Builder<'_> {
    fn depth_of(&self, id: NodeId) -> u32 {
        usize::try_from(id)
            .ok()
            .and_then(|i| self.depths.get(i))
            .copied()
            .unwrap_or(0)
    }

    fn add(&mut self, node: Node, depth: u32) -> Result<NodeId, FormulaError> {
        if self.nodes.len() >= self.limits.get_usize(Limit::AstNodes) {
            return Err(FormulaError::Limit {
                limit: Limit::AstNodes,
                maximum: self.limits.get(Limit::AstNodes),
            });
        }
        if depth > self.limits.get(Limit::AstDepth) {
            return Err(FormulaError::Limit {
                limit: Limit::AstDepth,
                maximum: self.limits.get(Limit::AstDepth),
            });
        }
        let id = NodeId::try_from(self.nodes.len()).map_err(|_| FormulaError::Internal {
            site: "a node index beyond u32",
        })?;
        self.nodes.push(node);
        self.depths.push(depth);
        self.operands.push(id);
        Ok(id)
    }

    fn pop_operand(&mut self) -> Result<NodeId, FormulaError> {
        self.operands.pop().ok_or(FormulaError::Internal {
            site: "an operator without its operand",
        })
    }

    fn reduce(&mut self, pending: Pending) -> Result<(), FormulaError> {
        match pending {
            Pending::Negate => {
                let child = self.pop_operand()?;
                let depth = self.depth_of(child).saturating_add(1);
                self.add(Node::Negate(child), depth)?;
            }
            Pending::Binary(op) => {
                let right = self.pop_operand()?;
                let left = self.pop_operand()?;
                let depth = self
                    .depth_of(left)
                    .max(self.depth_of(right))
                    .saturating_add(1);
                self.add(Node::Binary(op, left, right), depth)?;
            }
            Pending::Open | Pending::Call { .. } => {
                return Err(FormulaError::Internal {
                    site: "a parenthesis reduced as an operator",
                });
            }
        }
        Ok(())
    }

    fn close_call(
        &mut self,
        function: Function,
        position: usize,
        base: usize,
    ) -> Result<(), FormulaError> {
        let count = self.operands.len().saturating_sub(base);
        if !function.arity().allows(count) {
            return Err(FormulaError::WrongArity {
                function,
                expected: function.arity(),
                found: count,
                position,
            });
        }
        let arguments = self.operands.split_off(base);
        let start = u32::try_from(self.args.len()).map_err(|_| FormulaError::Internal {
            site: "an argument index beyond u32",
        })?;
        let depth = arguments
            .iter()
            .map(|&a| self.depth_of(a))
            .max()
            .unwrap_or(0)
            .saturating_add(1);
        self.args.extend_from_slice(&arguments);
        let count = u32::try_from(count).map_err(|_| FormulaError::Internal {
            site: "an argument count beyond u32",
        })?;
        self.add(
            Node::Call {
                function,
                start,
                count,
            },
            depth,
        )?;
        Ok(())
    }
}

/// Reads `text` under `limits` (the module documentation has the order of
/// the checks).
pub(super) fn parse(
    text: &str,
    limits: &FormulaLimits,
    work: &mut Work,
) -> Result<Parsed, FormulaError> {
    let maximum = limits.get_usize(Limit::ExpressionLength);
    let mut length: usize = 0;
    for c in text.chars() {
        length = length.saturating_add(c.len_utf16());
        if length > maximum {
            return Err(FormulaError::Limit {
                limit: Limit::ExpressionLength,
                maximum: limits.get(Limit::ExpressionLength),
            });
        }
    }
    let mut lexer = Lexer {
        text,
        bytes: text.as_bytes(),
        at: 0,
        limits,
        literal: LiteralParts {
            integer: (0, 0),
            fraction: (0, 0),
            exponent_negative: false,
            exponent: (0, 0),
        },
    };
    let mut builder = Builder {
        limits,
        nodes: Vec::new(),
        depths: Vec::new(),
        args: Vec::new(),
        operands: Vec::new(),
        names: BTreeMap::new(),
    };
    let mut stack: Vec<Pending> = Vec::new();
    let mut expect_operand = true;
    let syntax = |token: &Token| FormulaError::Syntax {
        position: token.start,
        found: text
            .get(token.start..token.end)
            .unwrap_or_default()
            .to_owned(),
    };
    loop {
        let token = lexer.next()?;
        if expect_operand {
            match token.kind {
                Kind::Number => {
                    let literal = literal_value(lexer.bytes, &lexer.literal, token.start, work)?;
                    builder.add(Node::Literal(literal), 1)?;
                    expect_operand = false;
                }
                Kind::Identifier => {
                    let name = text.get(token.start..token.end).unwrap_or_default();
                    if lexer.open_follows() {
                        let Some(function) = Function::from_name(name) else {
                            return Err(FormulaError::UnknownFunction {
                                function: name.to_owned(),
                                position: token.start,
                            });
                        };
                        let open = lexer.next()?;
                        if open.kind != Kind::Open {
                            return Err(syntax(&open));
                        }
                        stack.push(Pending::Call {
                            function,
                            position: token.start,
                            base: builder.operands.len(),
                        });
                    } else {
                        let next_id = u32::try_from(builder.names.len()).map_err(|_| {
                            FormulaError::Internal {
                                site: "a symbol index beyond u32",
                            }
                        })?;
                        let id = match builder.names.get(name) {
                            Some(&(id, _)) => id,
                            None => {
                                builder
                                    .names
                                    .insert(name.to_owned(), (next_id, token.start));
                                next_id
                            }
                        };
                        builder.add(Node::Variable(id), 1)?;
                        expect_operand = false;
                    }
                }
                Kind::Open => stack.push(Pending::Open),
                Kind::Minus => stack.push(Pending::Negate),
                Kind::Plus => {}
                Kind::Close => {
                    // `f()`: a call opened just now, with no argument.
                    match stack.last().copied() {
                        Some(Pending::Call {
                            function,
                            position,
                            base,
                        }) if builder.operands.len() == base => {
                            stack.pop();
                            builder.close_call(function, position, base)?;
                            expect_operand = false;
                        }
                        _ => return Err(syntax(&token)),
                    }
                }
                Kind::Star | Kind::Slash | Kind::Caret | Kind::Comma | Kind::End => {
                    return Err(syntax(&token));
                }
            }
            continue;
        }
        let op = match token.kind {
            Kind::Plus => Some(BinaryOp::Add),
            Kind::Minus => Some(BinaryOp::Subtract),
            Kind::Star => Some(BinaryOp::Multiply),
            Kind::Slash => Some(BinaryOp::Divide),
            Kind::Caret => Some(BinaryOp::Power),
            _ => None,
        };
        if let Some(op) = op {
            let (incoming, right) = precedence(op);
            while let Some(&top) = stack.last() {
                let top_precedence = match top {
                    Pending::Negate => NEGATE_PRECEDENCE,
                    Pending::Binary(t) => precedence(t).0,
                    Pending::Open | Pending::Call { .. } => break,
                };
                if top_precedence > incoming || (top_precedence == incoming && !right) {
                    stack.pop();
                    builder.reduce(top)?;
                } else {
                    break;
                }
            }
            stack.push(Pending::Binary(op));
            expect_operand = true;
            continue;
        }
        match token.kind {
            Kind::Close | Kind::Comma => {
                let mut closed = false;
                while let Some(top) = stack.pop() {
                    match top {
                        Pending::Negate | Pending::Binary(_) => builder.reduce(top)?,
                        Pending::Open => {
                            if token.kind == Kind::Comma {
                                return Err(syntax(&token));
                            }
                            closed = true;
                            break;
                        }
                        Pending::Call {
                            function,
                            position,
                            base,
                        } => {
                            if token.kind == Kind::Comma {
                                stack.push(top);
                                expect_operand = true;
                            } else {
                                builder.close_call(function, position, base)?;
                            }
                            closed = true;
                            break;
                        }
                    }
                }
                if !closed {
                    return Err(syntax(&token));
                }
            }
            Kind::End => {
                while let Some(top) = stack.pop() {
                    match top {
                        Pending::Negate | Pending::Binary(_) => builder.reduce(top)?,
                        Pending::Open | Pending::Call { .. } => return Err(syntax(&token)),
                    }
                }
                break;
            }
            _ => return Err(syntax(&token)),
        }
    }
    if builder.operands.len() != 1 {
        return Err(FormulaError::Internal {
            site: "a formula that reduces to other than one tree",
        });
    }
    let depth = builder.depths.last().copied().unwrap_or(0);
    // Symbol ids in sorted order (byte order, which is UTF-16 order for ASCII).
    let mut remap = vec![0_u32; builder.names.len()];
    let mut symbols = Vec::with_capacity(builder.names.len());
    for (sorted, (name, (id, position))) in builder.names.into_iter().enumerate() {
        if let Some(slot) = usize::try_from(id).ok().and_then(|i| remap.get_mut(i)) {
            *slot = u32::try_from(sorted).unwrap_or(u32::MAX);
        }
        symbols.push((name, position));
    }
    let mut nodes = builder.nodes;
    for node in &mut nodes {
        if let Node::Variable(id) = node {
            *id = usize::try_from(*id)
                .ok()
                .and_then(|i| remap.get(i))
                .copied()
                .unwrap_or(u32::MAX);
        }
    }
    Ok(Parsed {
        nodes,
        args: builder.args,
        symbols,
        depth,
    })
}
