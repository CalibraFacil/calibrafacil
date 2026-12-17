//! Port of `src/parser/parser.ts`: a recursive-descent parser over the tokens.
//!
//! The grammar, from the loosest binding to the tightest:
//!
//! ```text
//! additive       = multiplicative { ("+" | "-") multiplicative }
//! multiplicative = unary { ("*" | "/") unary }
//! unary          = ("+" | "-") unary | power
//! power          = primary [ "^" unary ]
//! primary        = number | identifier [ "(" [ additive { "," additive } ] ")" ] | "(" additive ")"
//! ```
//!
//! Every recursion goes through [`Parser::nested`], which counts it against
//! `maxAstDepth` exactly as the reference's `parseNested` does; the two loops
//! are iterative, so a long chain of `+` builds a deep, left-leaning tree
//! without any recursion (and without any depth check: only `validateAst`
//! refuses it).

use crate::details;
use crate::errors::{ErrorCode, Failure, Unmodelled, make_error};
use crate::js;
use crate::parser::ast::{BinaryOperator, FormulaAstNode, SafeFunction, UnaryOperator};
use crate::parser::options::FormulaLimits;
use crate::parser::tokenizer::{Token, TokenType, tokenize_formula};
use crate::value::JsValue;

/// How many levels of [`Parser::nested`] this port follows when the limit
/// allows more. The engine's options cap `maxAstDepth` at 500, so through them
/// this is never reached; a larger limit given to the internal operation
/// directly, with an expression nested beyond this many levels, is answered as
/// unmodelled instead of recursing on. The reference recurses on the host's
/// stack and throws a `RangeError` (not an engine error) when it runs out: in
/// Node 26 after 1366 nested calls at the least (`abs(abs(…))`), more for the
/// other paths, and elsewhere at some other depth, so no number here is "the"
/// reference's. This one keeps the deepest recursion within about 3 MiB of
/// stack in a debug build (a release build needs a fifth of that), inside the
/// 6 MiB of [`crate::api::DEEPEST_REQUEST_STACK`].
pub const MAX_NESTING: usize = 500;

static END_OF_INPUT: Token = Token {
    kind: TokenType::Eof,
    value: String::new(),
    position: 0,
};

/// The errors are built in functions of their own: a recursive function's
/// frame holds every local of every branch, so an error built in line makes
/// each level of nesting pay for it in stack, whether or not it is ever taken.
#[cold]
#[inline(never)]
fn too_deep(max_depth: f64, position: usize) -> Failure {
    make_error(
        ErrorCode::AstTooDeep,
        "Expression nesting exceeds the configured maximum depth.",
        Some(details! {
            "maxAstDepth" => max_depth,
            "position" => JsValue::from_usize(position),
        }),
    )
    .into()
}

#[cold]
#[inline(never)]
fn nesting_beyond_the_cap() -> Failure {
    Unmodelled::new(format!(
        "the expression nests deeper than {MAX_NESTING} levels under a maxAstDepth that allows it: the reference's recursion would fail with a RangeError at a depth of its host's choosing"
    ))
    .into()
}

#[cold]
#[inline(never)]
fn unexpected_after_the_end(token: &Token) -> Failure {
    make_error(
        ErrorCode::ParseError,
        "Unexpected token after end of expression.",
        Some(details! {
            "token" => &token.value,
            "position" => JsValue::from_usize(token.position),
        }),
    )
    .into()
}

#[cold]
#[inline(never)]
fn expected_an_operand(token: &Token) -> Failure {
    make_error(
        ErrorCode::ParseError,
        "Expected a number, variable, function call, or parenthesized expression.",
        Some(details! {
            "token" => &token.value,
            "position" => JsValue::from_usize(token.position),
        }),
    )
    .into()
}

#[cold]
#[inline(never)]
fn unknown_function(token: &Token) -> Failure {
    make_error(
        ErrorCode::UnknownFunction,
        "Function is not in the allowed function whitelist.",
        Some(details! {
            "functionName" => &token.value,
            "position" => JsValue::from_usize(token.position),
        }),
    )
    .into()
}

#[cold]
#[inline(never)]
fn invalid_arity(function_name: SafeFunction, actual: usize) -> Failure {
    let arity = function_name.arity();
    make_error(
        ErrorCode::InvalidFunctionArity,
        "Function arity is invalid.",
        Some(details! {
            "functionName" => function_name.as_str(),
            "expectedMin" => JsValue::from_usize(arity.min),
            "expectedMax" => arity.max.map_or(JsValue::Null, JsValue::from_usize),
            "actual" => JsValue::from_usize(actual),
        }),
    )
    .into()
}

#[cold]
#[inline(never)]
fn unexpected_token(kind: TokenType, value: &str, token: &Token) -> Failure {
    make_error(
        ErrorCode::ParseError,
        "Unexpected token.",
        Some(details! {
            "expectedType" => kind.as_str(),
            "expectedValue" => value,
            "actualType" => token.kind.as_str(),
            "actualValue" => &token.value,
            "position" => JsValue::from_usize(token.position),
        }),
    )
    .into()
}

struct Parser<'t> {
    tokens: &'t [Token],
    max_depth: f64,
    index: usize,
    depth: usize,
}

fn additive_operator(token: &Token) -> Option<BinaryOperator> {
    if token.kind != TokenType::Operator {
        return None;
    }
    match token.value.as_str() {
        "+" => Some(BinaryOperator::Add),
        "-" => Some(BinaryOperator::Subtract),
        _ => None,
    }
}

fn multiplicative_operator(token: &Token) -> Option<BinaryOperator> {
    if token.kind != TokenType::Operator {
        return None;
    }
    match token.value.as_str() {
        "*" => Some(BinaryOperator::Multiply),
        "/" => Some(BinaryOperator::Divide),
        _ => None,
    }
}

fn unary_operator(token: &Token) -> Option<UnaryOperator> {
    if token.kind != TokenType::Operator {
        return None;
    }
    UnaryOperator::from_text(&token.value)
}

impl<'t> Parser<'t> {
    fn new(tokens: &'t [Token], max_depth: f64) -> Parser<'t> {
        Parser {
            tokens,
            max_depth,
            index: 0,
            depth: 0,
        }
    }

    fn nested<T>(
        &mut self,
        position: usize,
        parse: impl FnOnce(&mut Self) -> Result<T, Failure>,
    ) -> Result<T, Failure> {
        self.depth = self.depth.saturating_add(1);
        if js::usize_to_f64(self.depth) > self.max_depth {
            self.depth = self.depth.saturating_sub(1);
            return Err(too_deep(self.max_depth, position));
        }
        if self.depth > MAX_NESTING {
            return Err(nesting_beyond_the_cap());
        }
        let result = parse(self);
        self.depth = self.depth.saturating_sub(1);
        result
    }

    fn parse(&mut self) -> Result<FormulaAstNode, Failure> {
        let expression = self.parse_additive()?;
        let token = self.current();
        if token.kind != TokenType::Eof {
            return Err(unexpected_after_the_end(token));
        }
        Ok(expression)
    }

    fn parse_additive(&mut self) -> Result<FormulaAstNode, Failure> {
        let mut node = self.parse_multiplicative()?;
        while let Some(operator) = additive_operator(self.current()) {
            self.consume();
            let right = self.parse_multiplicative()?;
            node = FormulaAstNode::BinaryExpression {
                operator,
                left: Box::new(node),
                right: Box::new(right),
            };
        }
        Ok(node)
    }

    fn parse_multiplicative(&mut self) -> Result<FormulaAstNode, Failure> {
        let mut node = self.parse_unary()?;
        while let Some(operator) = multiplicative_operator(self.current()) {
            self.consume();
            let right = self.parse_unary()?;
            node = FormulaAstNode::BinaryExpression {
                operator,
                left: Box::new(node),
                right: Box::new(right),
            };
        }
        Ok(node)
    }

    fn parse_unary(&mut self) -> Result<FormulaAstNode, Failure> {
        if let Some(operator) = unary_operator(self.current()) {
            let operator_token = self.consume();
            let argument = self.nested(operator_token.position, Parser::parse_unary)?;
            return Ok(FormulaAstNode::UnaryExpression {
                operator,
                argument: Box::new(argument),
            });
        }
        self.parse_power()
    }

    fn parse_power(&mut self) -> Result<FormulaAstNode, Failure> {
        let left = self.parse_primary()?;
        if self.current().is(TokenType::Operator, "^") {
            let operator_token = self.consume();
            let right = self.nested(operator_token.position, Parser::parse_unary)?;
            return Ok(FormulaAstNode::BinaryExpression {
                operator: BinaryOperator::Power,
                left: Box::new(left),
                right: Box::new(right),
            });
        }
        Ok(left)
    }

    fn parse_primary(&mut self) -> Result<FormulaAstNode, Failure> {
        let token = self.current();

        if token.kind == TokenType::Number {
            self.consume();
            return Ok(FormulaAstNode::NumberLiteral {
                raw: token.value.clone(),
            });
        }

        if token.kind == TokenType::Identifier {
            self.consume();
            if self.current().is(TokenType::Paren, "(") {
                let Some(function_name) = SafeFunction::from_name(&token.value) else {
                    return Err(unknown_function(token));
                };
                return self.parse_call(function_name);
            }
            return Ok(FormulaAstNode::Variable {
                name: token.value.clone(),
            });
        }

        if token.is(TokenType::Paren, "(") {
            self.consume();
            let expression = self.nested(token.position, Parser::parse_additive)?;
            self.expect(TokenType::Paren, ")")?;
            return Ok(expression);
        }

        Err(expected_an_operand(token))
    }

    fn parse_call(&mut self, function_name: SafeFunction) -> Result<FormulaAstNode, Failure> {
        let opening_token = self.expect(TokenType::Paren, "(")?;
        let mut args: Vec<FormulaAstNode> = Vec::new();
        if !self.current().is(TokenType::Paren, ")") {
            loop {
                args.push(self.nested(opening_token.position, Parser::parse_additive)?);
                if self.current().kind == TokenType::Comma {
                    self.consume();
                    continue;
                }
                break;
            }
        }
        self.expect(TokenType::Paren, ")")?;
        if function_name.arity().refuses(args.len()) {
            return Err(invalid_arity(function_name, args.len()));
        }
        Ok(FormulaAstNode::CallExpression {
            function_name,
            args,
        })
    }

    /// `tokens[index] ?? tokens[tokens.length - 1] ?? eof`: past the end, the
    /// last token (always `eof`) keeps answering.
    fn current(&self) -> &'t Token {
        self.tokens
            .get(self.index)
            .or_else(|| self.tokens.last())
            .unwrap_or(&END_OF_INPUT)
    }

    fn consume(&mut self) -> &'t Token {
        let token = self.current();
        self.index = self.index.saturating_add(1);
        token
    }

    fn expect(&mut self, kind: TokenType, value: &str) -> Result<&'t Token, Failure> {
        let token = self.current();
        if !token.is(kind, value) {
            return Err(unexpected_token(kind, value, token));
        }
        Ok(self.consume())
    }
}

/// `parseFormula`.
///
/// Fails with [`Failure::Unmodelled`] only for an expression nested more than
/// [`MAX_NESTING`] levels deep under a `maxAstDepth` that allows it.
pub fn parse_formula(expression: &str, limits: &FormulaLimits) -> Result<FormulaAstNode, Failure> {
    let tokens = tokenize_formula(expression, limits)?;
    Parser::new(&tokens, limits.max_ast_depth).parse()
}

#[cfg(test)]
mod tests;
