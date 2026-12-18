//! The normal form: the text of a tree, written with the fewest parentheses
//! that read back as the same tree. The rule is in the module documentation
//! of `v1::formula`; this is it, written with an explicit stack.

use super::arena::{Node, NodeId};
use crate::v1::tree::BinaryOp;

/// The level of a node: an operand whose level is too low for its place is
/// written in parentheses.
fn level(node: &Node) -> u8 {
    match node {
        Node::Binary(BinaryOp::Add | BinaryOp::Subtract, ..) => 1,
        Node::Binary(BinaryOp::Multiply | BinaryOp::Divide, ..) => 2,
        Node::Negate(_) => 3,
        Node::Binary(BinaryOp::Power, ..) => 4,
        Node::Literal(_) | Node::Variable(_) | Node::Call { .. } => 5,
    }
}

enum Task {
    Node(NodeId),
    Text(&'static str),
}

fn get(nodes: &[Node], id: NodeId) -> Option<&Node> {
    usize::try_from(id).ok().and_then(|i| nodes.get(i))
}

/// Pushes the tasks that write `child`, in parentheses when its level is
/// below `minimum`. Tasks are pushed in reverse, as the stack pops them.
fn push_operand(stack: &mut Vec<Task>, nodes: &[Node], child: NodeId, minimum: u8) {
    let parenthesized = get(nodes, child).is_some_and(|node| level(node) < minimum);
    if parenthesized {
        stack.push(Task::Text(")"));
    }
    stack.push(Task::Node(child));
    if parenthesized {
        stack.push(Task::Text("("));
    }
}

/// The normal form of the tree whose root is the last node.
pub(super) fn write(nodes: &[Node], args: &[NodeId], symbols: &[(String, usize)]) -> String {
    let mut out = String::new();
    let Some(root) = nodes.len().checked_sub(1) else {
        return out;
    };
    let mut stack = vec![Task::Node(NodeId::try_from(root).unwrap_or(0))];
    while let Some(task) = stack.pop() {
        let id = match task {
            Task::Text(text) => {
                out.push_str(text);
                continue;
            }
            Task::Node(id) => id,
        };
        let Some(node) = get(nodes, id) else {
            continue;
        };
        match node {
            Node::Literal(literal) => out.push_str(&literal.text),
            Node::Variable(symbol) => {
                let name = usize::try_from(*symbol)
                    .ok()
                    .and_then(|i| symbols.get(i))
                    .map_or("", |(name, _)| name.as_str());
                out.push_str(name);
            }
            Node::Negate(child) => {
                out.push('-');
                push_operand(&mut stack, nodes, *child, 3);
            }
            Node::Binary(op, left, right) => {
                let (left_minimum, right_minimum) = match op {
                    BinaryOp::Add | BinaryOp::Subtract => (1, 2),
                    BinaryOp::Multiply | BinaryOp::Divide => (2, 3),
                    BinaryOp::Power => (5, 3),
                };
                push_operand(&mut stack, nodes, *right, right_minimum);
                stack.push(Task::Text(op.symbol()));
                push_operand(&mut stack, nodes, *left, left_minimum);
            }
            Node::Call {
                function,
                start,
                count,
            } => {
                out.push_str(function.name());
                out.push('(');
                stack.push(Task::Text(")"));
                let start = usize::try_from(*start).unwrap_or(usize::MAX);
                let end = start.saturating_add(usize::try_from(*count).unwrap_or(0));
                let arguments = args.get(start..end).unwrap_or_default();
                for (index, &argument) in arguments.iter().enumerate().rev() {
                    stack.push(Task::Node(argument));
                    if index > 0 {
                        stack.push(Task::Text(","));
                    }
                }
            }
        }
    }
    out
}
