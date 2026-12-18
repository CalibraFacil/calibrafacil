//! The tree of `formula.check`: the check that the arena the calculation
//! layer hands over is a tree, and its writer as nested JSON.
//!
//! The arena is flat (`SyntaxTree`): each child has a smaller index than the
//! node that holds it, and every node but the root is the child of exactly
//! one node. Both are checked before anything is written, because a node
//! shared by two parents would be written twice, and sharing repeated down a
//! chain would write a text exponential in the arena's size.
//!
//! The writer walks the tree with a stack of its own, so a tree of depth 512
//! (the ceiling of `maxAstDepth`) is as cheap in call frames as a tree of
//! depth 1. No value of the tree is a nested [`super::canon::Canon`], which
//! would be dropped by a recursion of the compiler's own.

use super::canon::write_json_string;
use super::limits::MAX_IDENTIFIER_BYTES;
use super::path::is_plain_name;
use super::response::{FormulaCheckResult, SyntaxNode, SyntaxTree};

/// Why an arena is not the tree of its result.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum TreeFault {
    /// A child index is not below the index of its node, or names no node.
    Child,
    /// A node is the child of two nodes, or the root is a child.
    Shared,
    /// A node is not reached from the root.
    Unreached,
    /// The root names no node, or the arena is empty.
    Root,
    /// A name or a literal is not text a formula could hold.
    Text,
    /// `nodeCount`, `depth` or `variables` disagree with the arena.
    Summary,
}

impl TreeFault {
    /// The site of the `ERR_INTERNAL` that reports it.
    pub(super) const fn site(self) -> &'static str {
        match self {
            TreeFault::Child => "tree.child",
            TreeFault::Shared => "tree.shared",
            TreeFault::Unreached => "tree.unreached",
            TreeFault::Root => "tree.root",
            TreeFault::Text => "tree.text",
            TreeFault::Summary => "tree.summary",
        }
    }
}

fn each_child(
    node: &SyntaxNode,
    mut visit: impl FnMut(usize) -> Result<(), TreeFault>,
) -> Result<(), TreeFault> {
    match node {
        SyntaxNode::Literal { .. } | SyntaxNode::Variable { .. } => Ok(()),
        SyntaxNode::Negate { operand } => visit(*operand),
        SyntaxNode::Binary { left, right, .. } => {
            visit(*left)?;
            visit(*right)
        }
        SyntaxNode::Call { arguments, .. } => {
            for argument in arguments {
                visit(*argument)?;
            }
            Ok(())
        }
    }
}

fn is_name(text: &str) -> bool {
    text.len() <= MAX_IDENTIFIER_BYTES && is_plain_name(text)
}

fn is_literal(text: &str) -> bool {
    !text.is_empty()
        && text
            .bytes()
            .all(|byte| byte.is_ascii_digit() || matches!(byte, b'.' | b'E' | b'+' | b'-'))
        && text
            .bytes()
            .next()
            .is_some_and(|byte| byte.is_ascii_digit())
}

/// Checks that `result.tree` is a tree whose node count, depth and variables
/// are the ones `result` states. Linear in the arena; no recursion.
pub(super) fn check_tree(result: &FormulaCheckResult) -> Result<(), TreeFault> {
    let Some(tree) = &result.tree else {
        return Ok(());
    };
    let count = tree.nodes.len();
    if count == 0 || tree.root >= count {
        return Err(TreeFault::Root);
    }
    let mut parents = vec![false; count];
    let mut depths: Vec<u64> = vec![0; count];
    let mut variables: Vec<&str> = Vec::new();
    for (index, node) in tree.nodes.iter().enumerate() {
        let mut depth = 0u64;
        each_child(node, |child| {
            if child >= index {
                return Err(TreeFault::Child);
            }
            let Some(seen) = parents.get_mut(child) else {
                return Err(TreeFault::Child);
            };
            if *seen {
                return Err(TreeFault::Shared);
            }
            *seen = true;
            depth = depth.max(depths.get(child).copied().unwrap_or(0));
            Ok(())
        })?;
        match node {
            SyntaxNode::Literal { value } if !is_literal(value) => return Err(TreeFault::Text),
            SyntaxNode::Variable { name } => {
                if !is_name(name) {
                    return Err(TreeFault::Text);
                }
                variables.push(name);
            }
            SyntaxNode::Call { function, .. } if !is_name(function) => {
                return Err(TreeFault::Text);
            }
            _ => {}
        }
        if let Some(slot) = depths.get_mut(index) {
            *slot = depth.saturating_add(1);
        }
    }
    if parents.get(tree.root).copied().unwrap_or(true) {
        return Err(TreeFault::Shared);
    }
    let orphans = parents.iter().filter(|has_parent| !**has_parent).count();
    if orphans != 1 {
        return Err(TreeFault::Unreached);
    }
    variables.sort_by(|left, right| super::canon::cmp_utf16(left, right));
    variables.dedup();
    let stated: Vec<&str> = result.variables.iter().map(String::as_str).collect();
    let depth = depths.get(tree.root).copied().unwrap_or(0);
    if u64::try_from(count).ok() != Some(result.node_count)
        || depth != result.depth
        || variables != stated
    {
        return Err(TreeFault::Summary);
    }
    Ok(())
}

enum Task<'t> {
    Node(usize),
    Text(&'static str),
    Name(&'t str),
}

/// The tree as nested JSON, from the root: `{"kind":"binary","operator":"+",
/// "left":{…},"right":{…}}` and so on. `None` when the arena is not a tree
/// (a child out of order or out of range, a node reached twice), which
/// [`check_tree`] has already excluded for every tree a response holds.
#[must_use]
pub(super) fn tree_json(tree: &SyntaxTree) -> Option<String> {
    let mut out = String::new();
    let mut written = vec![false; tree.nodes.len()];
    let mut stack: Vec<Task<'_>> = vec![Task::Node(tree.root)];
    while let Some(task) = stack.pop() {
        let index = match task {
            Task::Text(text) => {
                out.push_str(text);
                continue;
            }
            Task::Name(text) => {
                write_json_string(text, &mut out);
                continue;
            }
            Task::Node(index) => index,
        };
        let seen = written.get_mut(index)?;
        if *seen {
            return None;
        }
        *seen = true;
        let below = |child: usize| (child < index).then_some(Task::Node(child));
        match tree.nodes.get(index)? {
            SyntaxNode::Literal { value } => {
                out.push_str(r#"{"kind":"literal","value":"#);
                write_json_string(value, &mut out);
                out.push('}');
            }
            SyntaxNode::Variable { name } => {
                out.push_str(r#"{"kind":"variable","name":"#);
                write_json_string(name, &mut out);
                out.push('}');
            }
            SyntaxNode::Negate { operand } => {
                out.push_str(r#"{"kind":"negate","operand":"#);
                stack.push(Task::Text("}"));
                stack.push(below(*operand)?);
            }
            SyntaxNode::Binary {
                operator,
                left,
                right,
            } => {
                out.push_str(r#"{"kind":"binary","operator":"#);
                write_json_string(operator.symbol(), &mut out);
                out.push_str(r#","left":"#);
                stack.push(Task::Text("}"));
                stack.push(below(*right)?);
                stack.push(Task::Text(r#","right":"#));
                stack.push(below(*left)?);
            }
            SyntaxNode::Call {
                function,
                arguments,
            } => {
                out.push_str(r#"{"kind":"call","function":"#);
                stack.push(Task::Text("]}"));
                for (position, argument) in arguments.iter().enumerate().rev() {
                    stack.push(below(*argument)?);
                    if position > 0 {
                        stack.push(Task::Text(","));
                    }
                }
                stack.push(Task::Text(r#","arguments":["#));
                stack.push(Task::Name(function));
            }
        }
    }
    Some(out)
}
