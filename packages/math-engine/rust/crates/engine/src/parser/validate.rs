//! Port of `src/parser/validate.ts`.
//!
//! `validateAst` takes a tree that the TypeScript types describe and that, on
//! the wire, is anything: what the reference does with a node that is not one
//! (an unknown `kind`, a missing field, a field of another type) is part of its
//! behaviour, and which error a tree gets depends on the order the nodes are
//! visited in. So the walk is written once, over a [`NodeRef`] that is either
//! a parsed [`FormulaAstNode`] or the [`JsValue`] the caller gave, and visits
//! the nodes in the reference's order (pre-order, a node's children left to
//! right) with a stack of its own, so no depth of tree can exhaust the call
//! stack. Where the reference would throw a `TypeError` (a node that is
//! `undefined`, a field it reads a property of), or run a getter, the answer is
//! [`Failure::Unmodelled`], at the point the reference would have gone wrong:
//! the errors it throws before then are still thrown.

use std::borrow::Cow;
use std::collections::BTreeSet;

use crate::details;
use crate::errors::{ErrorCode, Failure, Unmodelled, make_error};
use crate::js;
use crate::numeric::number_text::parse_number;
use crate::numeric::validation::validate_numeric_string;
use crate::parser::ast::{Arity, FormulaAstNode, OBJECT_PROTOTYPE_NAMES, SafeFunction};
use crate::parser::identifiers::{assert_safe_identifier, matches_identifier_pattern};
use crate::parser::options::FormulaLimits;
use crate::parser::tokenizer::number_literal_limits;
use crate::value::JsValue;

/// How deep a tree this port visits when the limit allows more. The reference
/// recurses on the host's stack and throws a `RangeError` (not an engine error)
/// when it runs out: after 3125 levels at the least in Node 26 (a chain of
/// unary signs), and elsewhere at some other depth. A tree deeper than this, under
/// a `maxAstDepth` that allows it, is answered as unmodelled.
pub const MAX_VISIT_DEPTH: usize = 3000;

/// `AstValidationResult`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AstValidationResult {
    pub node_count: usize,
    pub depth: usize,
    /// The distinct variable names, sorted by UTF-16 code units.
    pub variables: Vec<String>,
}

impl AstValidationResult {
    /// The object the reference returns: `nodeCount`, `depth`, `variables`.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        JsValue::object(vec![
            ("nodeCount".to_owned(), JsValue::from_usize(self.node_count)),
            ("depth".to_owned(), JsValue::from_usize(self.depth)),
            (
                "variables".to_owned(),
                JsValue::string_array(&self.variables),
            ),
        ])
    }
}

/// `AstValidationOptions.allowedVariables`.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub enum AllowedVariables {
    /// `undefined`: any identifier is a variable.
    #[default]
    Any,
    /// A set of names.
    Only(BTreeSet<String>),
    /// Something that is not `undefined` and is not a set: the reference calls
    /// `.has` on it at the first variable it meets (after checking the name is a
    /// safe identifier), which throws a `TypeError`.
    Unusable,
}

/// `AstValidationOptions`.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct AstValidationOptions {
    pub allowed_variables: AllowedVariables,
}

impl AstValidationOptions {
    /// Options that allow exactly these names.
    #[must_use]
    pub fn allowing<S: AsRef<str>>(names: &[S]) -> AstValidationOptions {
        AstValidationOptions {
            allowed_variables: AllowedVariables::Only(
                names.iter().map(|name| name.as_ref().to_owned()).collect(),
            ),
        }
    }
}

static UNDEFINED: JsValue = JsValue::Undefined;

fn type_error(what: &str) -> Unmodelled {
    Unmodelled::new(format!(
        "the reference reads {what}, which throws a TypeError"
    ))
}

fn getter() -> Unmodelled {
    Unmodelled::new("the reference reads an accessor, which runs the caller's getter")
}

#[derive(Clone, Copy)]
enum NodeRef<'a> {
    Typed(&'a FormulaAstNode),
    Dynamic(&'a JsValue),
    /// An element of `args` given as a string: iterating one yields its UTF-16
    /// code units, each a string of its own, which is not a node.
    Unit(char),
    /// Half of a surrogate pair, which is a string of its own in the
    /// reference and cannot be one here.
    HalfOfPair,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Kind {
    NumberLiteral,
    Variable,
    Unary,
    Binary,
    Call,
    Unsupported,
}

/// `value[key]` for the values whose properties a node is read from: a plain
/// object, or the instance of a class, by its own properties (the prototype
/// chain of either has none of the names a node uses). For anything else
/// (an array, a primitive, a function) none of those names is a property.
fn property<'a>(value: &'a JsValue, key: &str) -> Result<&'a JsValue, Unmodelled> {
    let found = match value {
        JsValue::Object(record) => record.get(key),
        JsValue::Exotic { entries, .. } => entries
            .iter()
            .find(|(name, _)| name == key)
            .map(|(_, value)| value),
        JsValue::Accessor => return Err(getter()),
        _ => None,
    };
    match found {
        Some(JsValue::Accessor) => Err(getter()),
        Some(found) => Ok(found),
        None => Ok(&UNDEFINED),
    }
}

/// `Number(value)` for a value that is a node's field: the primitives, and
/// the two objects whose conversion runs no caller code. An array converts
/// through its elements joined by commas; a plain object without its own
/// `valueOf` or `toString` through `"[object Object]"`, which is `NaN`.
fn number_of(value: &JsValue) -> Result<f64, Unmodelled> {
    match value {
        JsValue::Array(_) => js::to_string(value).map(|text| parse_number(&text)),
        JsValue::Object(record) if !record.has_own("valueOf") && !record.has_own("toString") => {
            Ok(f64::NAN)
        }
        other => js::to_number(other),
    }
}

/// `value.length` as the value it is: `None` for `undefined`. A length that
/// is not a number is a string, `null`, a boolean or a bigint, which a
/// comparison converts and an error detail shows as it is.
fn raw_length_of(value: &JsValue) -> Result<Option<JsValue>, Unmodelled> {
    match value {
        JsValue::String(text) => Ok(Some(JsValue::from_usize(js::utf16_len(text)))),
        JsValue::Array(elements) => Ok(Some(JsValue::from_usize(elements.len()))),
        JsValue::Function => Ok(Some(JsValue::Number(0.0))),
        JsValue::Object(_) | JsValue::Exotic { .. } => match property(value, "length")? {
            JsValue::Undefined => Ok(match value {
                JsValue::Exotic { tag, .. } if tag == "String" => Some(JsValue::Number(0.0)),
                _ => None,
            }),
            found @ (JsValue::Number(_)
            | JsValue::String(_)
            | JsValue::Null
            | JsValue::Bool(_)
            | JsValue::BigInt(_)) => Ok(Some(found.clone())),
            _ => Err(Unmodelled::new(
                "a length that is an object or a symbol is converted by running caller code, or throws",
            )),
        },
        JsValue::Bool(_) | JsValue::Number(_) | JsValue::BigInt(_) | JsValue::Symbol(_) => Ok(None),
        JsValue::Undefined | JsValue::Null | JsValue::Hole => {
            Err(type_error("the length of undefined or null"))
        }
        JsValue::Accessor => Err(getter()),
    }
}

/// [`raw_length_of`] as the number a comparison with a limit sees: `None` for
/// `undefined`, which no comparison is true of.
fn length_of(value: &JsValue) -> Result<Option<f64>, Unmodelled> {
    raw_length_of(value)?
        .map(|length| js::to_number(&length))
        .transpose()
}

/// `assertSafeIdentifier` on a value that is not necessarily a string: its
/// `.length`, then the pattern tested against its string form, then the
/// reserved names.
fn assert_safe_identifier_value(
    value: &JsValue,
    max_identifier_length: f64,
) -> Result<(), Failure> {
    if let JsValue::String(identifier) = value {
        return assert_safe_identifier(identifier, max_identifier_length).map_err(Failure::Engine);
    }
    if let Some(length) = length_of(value)?
        && length > max_identifier_length
    {
        return Err(make_error(
            ErrorCode::IdentifierTooLong,
            "Identifier exceeds the configured length limit.",
            Some(details! {
                "identifier" => value,
                "maxIdentifierLength" => max_identifier_length,
            }),
        )
        .into());
    }
    let text = js::to_string(value)?;
    if !matches_identifier_pattern(&text) {
        return Err(make_error(
            ErrorCode::InvalidIdentifier,
            "Identifier must match [A-Za-z_][A-Za-z0-9_]*.",
            Some(details! { "identifier" => value }),
        )
        .into());
    }
    Err(Unmodelled::new(
        "a variable name that is not a string but reads as an identifier (NaN, true, an array of one name…) joins the variables as the value it is",
    )
    .into())
}

impl<'a> NodeRef<'a> {
    fn kind(self) -> Result<Kind, Unmodelled> {
        match self {
            NodeRef::Typed(node) => Ok(match node {
                FormulaAstNode::NumberLiteral { .. } => Kind::NumberLiteral,
                FormulaAstNode::Variable { .. } => Kind::Variable,
                FormulaAstNode::UnaryExpression { .. } => Kind::Unary,
                FormulaAstNode::BinaryExpression { .. } => Kind::Binary,
                FormulaAstNode::CallExpression { .. } => Kind::Call,
            }),
            NodeRef::Unit(_) => Ok(Kind::Unsupported),
            NodeRef::HalfOfPair => Err(Unmodelled::new(
                "the reference's node is half of a surrogate pair, a string no wire carries",
            )),
            NodeRef::Dynamic(JsValue::Undefined | JsValue::Null | JsValue::Hole) => {
                Err(type_error("the kind of an undefined or null node"))
            }
            NodeRef::Dynamic(value) => Ok(match property(value, "kind")? {
                JsValue::String(kind) => match kind.as_str() {
                    "NumberLiteral" => Kind::NumberLiteral,
                    "Variable" => Kind::Variable,
                    "UnaryExpression" => Kind::Unary,
                    "BinaryExpression" => Kind::Binary,
                    "CallExpression" => Kind::Call,
                    _ => Kind::Unsupported,
                },
                _ => Kind::Unsupported,
            }),
        }
    }

    /// `node.raw` or `node.name`.
    fn leaf(self, key: &str) -> Result<Cow<'a, JsValue>, Unmodelled> {
        match self {
            NodeRef::Typed(FormulaAstNode::NumberLiteral { raw }) if key == "raw" => {
                Ok(Cow::Owned(JsValue::from(raw)))
            }
            NodeRef::Typed(FormulaAstNode::Variable { name }) if key == "name" => {
                Ok(Cow::Owned(JsValue::from(name)))
            }
            NodeRef::Dynamic(value) => property(value, key).map(Cow::Borrowed),
            NodeRef::Typed(_) | NodeRef::Unit(_) | NodeRef::HalfOfPair => {
                Ok(Cow::Borrowed(&UNDEFINED))
            }
        }
    }

    /// `node.operator === text`.
    fn operator_is(self, text: &str) -> Result<bool, Unmodelled> {
        match self {
            NodeRef::Typed(FormulaAstNode::UnaryExpression { operator, .. }) => {
                Ok(operator.as_str() == text)
            }
            NodeRef::Typed(FormulaAstNode::BinaryExpression { operator, .. }) => {
                Ok(operator.as_str() == text)
            }
            NodeRef::Dynamic(value) => {
                Ok(matches!(property(value, "operator")?, JsValue::String(found) if found == text))
            }
            NodeRef::Typed(_) | NodeRef::Unit(_) | NodeRef::HalfOfPair => Ok(false),
        }
    }

    /// `node.argument`, `node.left` or `node.right`.
    fn child(self, key: &str) -> Result<NodeRef<'a>, Unmodelled> {
        match (self, key) {
            (NodeRef::Typed(FormulaAstNode::UnaryExpression { argument, .. }), "argument") => {
                Ok(NodeRef::Typed(argument))
            }
            (NodeRef::Typed(FormulaAstNode::BinaryExpression { left, .. }), "left") => {
                Ok(NodeRef::Typed(left))
            }
            (NodeRef::Typed(FormulaAstNode::BinaryExpression { right, .. }), "right") => {
                Ok(NodeRef::Typed(right))
            }
            (NodeRef::Dynamic(value), _) => property(value, key).map(NodeRef::Dynamic),
            (NodeRef::Typed(_) | NodeRef::Unit(_) | NodeRef::HalfOfPair, _) => {
                Ok(NodeRef::Dynamic(&UNDEFINED))
            }
        }
    }

    /// The arity lookup and the arguments of a call node. `FUNCTION_ARITY` is
    /// an object literal, so the lookup by a name that `Object.prototype` has
    /// finds something without `min` and `max`, against which no count is out of
    /// range (`None`); by any other name it finds `undefined`, and reading `min`
    /// of it throws.
    fn call(self) -> Result<Call<'a>, Unmodelled> {
        match self {
            NodeRef::Typed(FormulaAstNode::CallExpression {
                function_name,
                args,
            }) => Ok(Call {
                function_name: Cow::Owned(JsValue::from(function_name.as_str())),
                arity: Some(function_name.arity()),
                count: Some((
                    js::usize_to_f64(args.len()),
                    JsValue::from_usize(args.len()),
                )),
                args: Some(args.iter().map(NodeRef::Typed).collect()),
            }),
            NodeRef::Typed(_) | NodeRef::Unit(_) | NodeRef::HalfOfPair => {
                Err(type_error("the arguments of a node that has none"))
            }
            NodeRef::Dynamic(value) => {
                let function_name = property(value, "functionName")?;
                let arity = match function_name {
                    JsValue::String(name) => match SafeFunction::from_name(name) {
                        Some(function) => Some(function.arity()),
                        None if OBJECT_PROTOTYPE_NAMES.contains(&name.as_str()) => None,
                        None => return Err(type_error("the arity of a function that has none")),
                    },
                    _ => {
                        return Err(Unmodelled::new(
                            "the arity of a function named by something other than a string is looked up by its string form",
                        ));
                    }
                };
                let given = property(value, "args")?;
                let args = match given {
                    JsValue::Array(elements) => {
                        Some(elements.iter().map(NodeRef::Dynamic).collect())
                    }
                    JsValue::String(text) => Some(code_units(text)),
                    JsValue::Exotic { tag, .. } if tag == "Map" || tag == "String" => {
                        Some(Vec::new())
                    }
                    _ => None,
                };
                let count = match raw_length_of(given)? {
                    Some(raw) => Some((js::to_number(&raw)?, raw)),
                    None => None,
                };
                Ok(Call {
                    function_name: Cow::Borrowed(function_name),
                    arity,
                    count,
                    args,
                })
            }
        }
    }

    fn describe(self) -> JsValue {
        match self {
            NodeRef::Dynamic(value) => value.clone(),
            NodeRef::Typed(node) => node.to_js().unwrap_or(JsValue::Undefined),
            NodeRef::Unit(unit) => JsValue::from(unit.to_string()),
            NodeRef::HalfOfPair => JsValue::Undefined,
        }
    }
}

/// What iterating a string as `args` visits: its UTF-16 code units, each as a
/// string of its own.
fn code_units(text: &str) -> Vec<NodeRef<'_>> {
    text.chars()
        .flat_map(|character| {
            if character.len_utf16() == 1 {
                vec![NodeRef::Unit(character)]
            } else {
                vec![NodeRef::HalfOfPair, NodeRef::HalfOfPair]
            }
        })
        .collect()
}

/// A call node as the validator reads it: `count` is `node.args.length`
/// (`None` for `undefined`), as the number a comparison sees and as the value
/// it is; `args` is what `for…of` visits (`None` for something that is not
/// iterable, which throws once the arity has passed).
struct Call<'a> {
    function_name: Cow<'a, JsValue>,
    arity: Option<Arity>,
    count: Option<(f64, JsValue)>,
    args: Option<Vec<NodeRef<'a>>>,
}

impl Call<'_> {
    /// `count < min || (max !== null && count > max)`, as a comparison of
    /// numbers: false for an `undefined` count or a `NaN` one.
    fn refuses(&self) -> bool {
        match (self.arity, &self.count) {
            (Some(arity), Some((count, _))) => {
                *count < js::usize_to_f64(arity.min)
                    || arity.max.is_some_and(|max| *count > js::usize_to_f64(max))
            }
            _ => false,
        }
    }
}

/// `literalExponent`: the exponent of a power when it is a literal, signs
/// included, `None` otherwise. Iterative: a chain of signs is as long as the
/// tree is deep. The signs are read (as the reference reads them, after the
/// literal) only once a literal is found.
fn literal_exponent(node: NodeRef<'_>) -> Result<Option<f64>, Unmodelled> {
    let mut signs: Vec<NodeRef<'_>> = Vec::new();
    let mut current = node;
    let mut exponent = loop {
        match current.kind()? {
            Kind::NumberLiteral => {
                let raw = current.leaf("raw")?;
                break number_of(raw.as_ref())?;
            }
            Kind::Unary => {
                signs.push(current);
                current = current.child("argument")?;
            }
            _ => return Ok(None),
        }
    };
    for sign in signs.iter().rev() {
        if sign.operator_is("-")? {
            exponent = -exponent;
        }
    }
    Ok(Some(exponent))
}

fn visit(
    root: NodeRef<'_>,
    limits: &FormulaLimits,
    options: &AstValidationOptions,
) -> Result<AstValidationResult, Failure> {
    let literal_limits = number_literal_limits(limits);
    let mut variables: BTreeSet<String> = BTreeSet::new();
    let mut node_count = 0usize;
    let mut max_depth = 0usize;
    let mut pending: Vec<(NodeRef<'_>, usize)> = vec![(root, 1)];

    while let Some((node, depth)) = pending.pop() {
        node_count = node_count.saturating_add(1);
        max_depth = max_depth.max(depth);

        if js::usize_to_f64(node_count) > limits.max_ast_nodes {
            return Err(make_error(
                ErrorCode::AstTooLarge,
                "Formula AST exceeds the configured node limit.",
                Some(details! { "maxAstNodes" => limits.max_ast_nodes }),
            )
            .into());
        }
        if js::usize_to_f64(depth) > limits.max_ast_depth {
            return Err(make_error(
                ErrorCode::AstTooDeep,
                "Formula AST exceeds the configured depth limit.",
                Some(details! { "maxAstDepth" => limits.max_ast_depth }),
            )
            .into());
        }
        if depth > MAX_VISIT_DEPTH {
            return Err(Unmodelled::new(format!(
                "the tree is deeper than {MAX_VISIT_DEPTH} levels under a maxAstDepth that allows it: the reference's recursion would fail with a RangeError at a depth of its host's choosing"
            ))
            .into());
        }
        let child_depth = depth.saturating_add(1);

        match node.kind()? {
            Kind::NumberLiteral => {
                let raw = node.leaf("raw")?;
                if let Some(length) = length_of(&raw)?
                    && length > limits.max_number_literal_length
                {
                    return Err(make_error(
                        ErrorCode::NumberLiteralTooLong,
                        "Number literal exceeds the configured length limit.",
                        Some(details! {
                            "literal" => raw.as_ref(),
                            "maxNumberLiteralLength" => limits.max_number_literal_length,
                        }),
                    )
                    .into());
                }
                validate_numeric_string(&raw, &literal_limits)?;
            }
            Kind::Variable => {
                let name = node.leaf("name")?;
                assert_safe_identifier_value(&name, limits.max_identifier_length)?;
                let JsValue::String(name) = name.as_ref() else {
                    return Err(Unmodelled::new("a variable name that is not a string").into());
                };
                match &options.allowed_variables {
                    AllowedVariables::Any => {}
                    AllowedVariables::Only(allowed) => {
                        if !allowed.contains(name) {
                            return Err(make_error(
                                ErrorCode::UnknownIdentifier,
                                "Formula references an unknown identifier.",
                                Some(details! { "identifier" => name }),
                            )
                            .into());
                        }
                    }
                    AllowedVariables::Unusable => {
                        return Err(
                            type_error("`.has` of an allowedVariables that is not a set").into(),
                        );
                    }
                }
                variables.insert(name.clone());
            }
            Kind::Unary => pending.push((node.child("argument")?, child_depth)),
            Kind::Binary => {
                if node.operator_is("^")?
                    && let Some(exponent) = literal_exponent(node.child("right")?)?
                    && (!exponent.is_finite() || exponent.abs() > limits.max_exponent_magnitude)
                {
                    return Err(make_error(
                        ErrorCode::ExponentTooLarge,
                        "Power exponent exceeds the configured limit.",
                        Some(details! {
                            "exponent" => exponent,
                            "maxExponentMagnitude" => limits.max_exponent_magnitude,
                        }),
                    )
                    .into());
                }
                pending.push((node.child("right")?, child_depth));
                pending.push((node.child("left")?, child_depth));
            }
            Kind::Call => {
                let call = node.call()?;
                if let (true, Some(arity), Some((_, count))) =
                    (call.refuses(), call.arity, &call.count)
                {
                    return Err(make_error(
                        ErrorCode::InvalidFunctionArity,
                        "Function arity is invalid.",
                        Some(details! {
                            "functionName" => call.function_name.as_ref(),
                            "expectedMin" => JsValue::from_usize(arity.min),
                            "expectedMax" => arity.max.map_or(JsValue::Null, JsValue::from_usize),
                            "actual" => count,
                        }),
                    )
                    .into());
                }
                let Some(args) = &call.args else {
                    return Err(Unmodelled::new(
                        "the arguments of a call are not iterable: the reference throws a TypeError after the arity check",
                    )
                    .into());
                };
                for arg in args.iter().rev() {
                    pending.push((*arg, child_depth));
                }
            }
            Kind::Unsupported => {
                return Err(make_error(
                    ErrorCode::UnsupportedSyntax,
                    "Unsupported AST node.",
                    Some(details! { "node" => node.describe() }),
                )
                .into());
            }
        }
    }

    let mut variables: Vec<String> = variables.into_iter().collect();
    js::sort_strings(&mut variables);
    Ok(AstValidationResult {
        node_count,
        depth: max_depth,
        variables,
    })
}

/// `validateAst` on a tree the parser built (or anything of the same type).
pub fn validate_ast(
    ast: &FormulaAstNode,
    limits: &FormulaLimits,
    options: &AstValidationOptions,
) -> Result<AstValidationResult, Failure> {
    visit(NodeRef::Typed(ast), limits, options)
}

/// `validateAst` on whatever value the caller gave as the tree.
pub fn validate_ast_value(
    ast: &JsValue,
    limits: &FormulaLimits,
    options: &AstValidationOptions,
) -> Result<AstValidationResult, Failure> {
    visit(NodeRef::Dynamic(ast), limits, options)
}

#[cfg(test)]
mod tests;
