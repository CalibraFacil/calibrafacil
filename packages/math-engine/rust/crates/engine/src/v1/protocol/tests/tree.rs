//! The tree of `formula.check`: what is a tree, how it is written, and that
//! neither its depth nor its size costs call frames.

use crate::v1::protocol::{
    Calculator, Evaluated, FormulaCheckResult, Outcome, Request, ResultBody, SyntaxNode,
    SyntaxOperator, SyntaxTree, handle, result_canonical_json, seal,
};

use super::support::{BUILD, J, accepted, check_response, error_of, left_sum, mock_check};

fn literal(value: &str) -> SyntaxNode {
    SyntaxNode::Literal {
        value: value.into(),
    }
}

fn variable(name: &str) -> SyntaxNode {
    SyntaxNode::Variable { name: name.into() }
}

fn binary(operator: SyntaxOperator, left: usize, right: usize) -> SyntaxNode {
    SyntaxNode::Binary {
        operator,
        left,
        right,
    }
}

/// `-(a + 2) * sqrt(x) ^ 1.5E-7`, in post-order.
fn sample() -> FormulaCheckResult {
    let nodes = vec![
        variable("a"),
        literal("2"),
        binary(SyntaxOperator::Add, 0, 1),
        SyntaxNode::Negate { operand: 2 },
        variable("x"),
        SyntaxNode::Call {
            function: "sqrt".into(),
            arguments: vec![4],
        },
        literal("1.5E-7"),
        binary(SyntaxOperator::Power, 5, 6),
        binary(SyntaxOperator::Multiply, 3, 7),
    ];
    FormulaCheckResult {
        variables: vec!["a".into(), "x".into()],
        node_count: 9,
        depth: 4,
        tree: Some(SyntaxTree { nodes, root: 8 }),
    }
}

struct Checked(FormulaCheckResult, &'static str);

impl Calculator for Checked {
    fn evaluate(&self, _request: &Request) -> Outcome<Evaluated> {
        Ok(Evaluated {
            normal_form: Some(self.1.to_owned()),
            diagnostics: vec![],
            body: ResultBody::FormulaCheck(self.0.clone()),
        })
    }
}

const CHECK: &str = r#"{"op":"formula.check","input":{"formula":"-(a + 2) * sqrt(x) ^ 1.5e-7"}}"#;

fn respond(result: FormulaCheckResult) -> String {
    handle(
        CHECK.as_bytes(),
        &Checked(result, "-(a+2)*sqrt(x)^1.5E-7"),
        &BUILD,
    )
}

fn site(result: FormulaCheckResult) -> String {
    let response = respond(result);
    let parsed = check_response(&response);
    let error = parsed.get("error").unwrap_or_else(|| panic!("{response}"));
    assert_eq!(error.get("code").and_then(J::str), Some("ERR_INTERNAL"));
    error
        .get("params")
        .and_then(|params| params.get("site"))
        .and_then(J::str)
        .unwrap_or_default()
        .to_owned()
}

#[test]
fn the_tree_is_written_nested_with_the_normal_form() {
    let response = respond(sample());
    let tree = concat!(
        r#""tree":{"kind":"binary","operator":"*","left":{"kind":"negate","operand":{"kind":"binary","operator":"+","#,
        r#""left":{"kind":"variable","name":"a"},"right":{"kind":"literal","value":"2"}}},"#,
        r#""right":{"kind":"binary","operator":"^","left":{"kind":"call","function":"sqrt","arguments":[{"kind":"variable","name":"x"}]},"#,
        r#""right":{"kind":"literal","value":"1.5E-7"}}}"#
    );
    assert!(response.contains(tree), "{response}");
    assert!(response.contains(
        r#""variables":["a","x"],"nodeCount":"9","depth":"4","normalForm":"-(a+2)*sqrt(x)^1.5E-7","tree":"#
    ));
    let parsed = check_response(&response);
    let result = parsed.get("result").unwrap();
    let tree = result.get("tree").unwrap();
    assert_eq!(tree.get("kind").and_then(J::str), Some("binary"));
    assert_eq!(
        tree.get("right")
            .and_then(|right| right.get("left"))
            .and_then(|call| call.get("function"))
            .and_then(J::str),
        Some("sqrt")
    );
}

#[test]
fn neither_the_tree_nor_the_normal_form_is_in_the_result_fingerprint() {
    let request = accepted(CHECK);
    let evaluated = Checked(sample(), "-(a+2)*sqrt(x)^1.5E-7")
        .evaluate(&request)
        .unwrap();
    let sealed = seal(&request, &evaluated).unwrap();
    let text = result_canonical_json(&sealed.input, &evaluated).unwrap();
    assert_eq!(
        text,
        format!(
            r#"{{"diagnostics":[],"inputFingerprint":"{}","result":{{"depth":"4","nodeCount":"9","variables":["a","x"]}}}}"#,
            sealed.input
        )
    );
    let mut renamed = evaluated.clone();
    renamed.normal_form = Some("-(a+2)*sqrt(x)^0.00000015".into());
    let other = seal(&request, &renamed).unwrap();
    assert_ne!(
        other.input, sealed.input,
        "the normal form is in the input fingerprint"
    );
}

#[test]
fn an_arena_that_is_not_the_tree_of_its_result_is_refused() {
    let mut shared = sample();
    shared.tree.as_mut().unwrap().nodes[7] = binary(SyntaxOperator::Power, 5, 4);
    assert_eq!(site(shared), "tree.shared");

    let mut forward = sample();
    forward.tree.as_mut().unwrap().nodes[3] = SyntaxNode::Negate { operand: 5 };
    assert_eq!(site(forward), "tree.child");

    let mut itself = sample();
    itself.tree.as_mut().unwrap().nodes[3] = SyntaxNode::Negate { operand: 3 };
    assert_eq!(site(itself), "tree.child");

    let mut out_of_range = sample();
    out_of_range.tree.as_mut().unwrap().nodes[5] = SyntaxNode::Call {
        function: "sqrt".into(),
        arguments: vec![99],
    };
    assert_eq!(site(out_of_range), "tree.child");

    let mut root_is_child = sample();
    root_is_child.tree.as_mut().unwrap().root = 7;
    assert_eq!(site(root_is_child), "tree.shared");

    let mut orphan = sample();
    orphan.tree.as_mut().unwrap().nodes.push(literal("1"));
    orphan.node_count = 10;
    assert_eq!(site(orphan), "tree.unreached");

    let mut root_out = sample();
    root_out.tree.as_mut().unwrap().root = 9;
    assert_eq!(site(root_out), "tree.root");

    let empty = FormulaCheckResult {
        variables: vec![],
        node_count: 0,
        depth: 0,
        tree: Some(SyntaxTree::default()),
    };
    assert_eq!(site(empty), "tree.root");

    let edits: [fn(&mut FormulaCheckResult); 5] = [
        |r| r.node_count = 8,
        |r| r.depth = 5,
        |r| r.variables = vec!["x".into(), "a".into()],
        |r| r.variables = vec!["a".into()],
        |r| r.variables.push("y".into()),
    ];
    for edit in edits {
        let mut result = sample();
        edit(&mut result);
        assert_eq!(site(result), "tree.summary");
    }

    for node in [
        variable("1x"),
        variable(""),
        literal("-2"),
        literal(""),
        literal("1e5"),
        SyntaxNode::Call {
            function: "sq rt".into(),
            arguments: vec![4],
        },
    ] {
        let mut result = sample();
        let at = match node {
            SyntaxNode::Call { .. } => 5,
            SyntaxNode::Literal { .. } => 1,
            _ => 0,
        };
        result.tree.as_mut().unwrap().nodes[at] = node;
        assert_eq!(site(result), "tree.text");
    }
}

fn negations(depth: usize) -> FormulaCheckResult {
    let mut nodes = vec![literal("1")];
    for index in 1..depth {
        nodes.push(SyntaxNode::Negate {
            operand: index.checked_sub(1).unwrap(),
        });
    }
    FormulaCheckResult {
        variables: vec![],
        node_count: u64::try_from(depth).unwrap(),
        depth: u64::try_from(depth).unwrap(),
        tree: Some(SyntaxTree {
            nodes,
            root: depth.checked_sub(1).unwrap(),
        }),
    }
}

fn tree_text(response: &str) -> &str {
    let start = response.find(r#""tree":"#).unwrap().checked_add(7).unwrap();
    let end = response.find(r#","diagnostics""#).unwrap();
    &response[start..end]
}

#[test]
fn a_tree_of_depth_512_is_written_without_a_call_per_level() {
    let response = respond(negations(512));
    let text = tree_text(&response);
    let expected = format!(
        r#"{}{{"kind":"literal","value":"1"}}{}"#,
        r#"{"kind":"negate","operand":"#.repeat(511),
        "}".repeat(511)
    );
    assert_eq!(text, expected);

    let names: Vec<String> = (0..512).map(|index| format!("v{index:03}")).collect();
    let tree = left_sum(&names);
    let result = FormulaCheckResult {
        variables: names.clone(),
        node_count: u64::try_from(tree.nodes.len()).unwrap(),
        depth: 512,
        tree: Some(tree),
    };
    let response = respond(result);
    let text = tree_text(&response);
    assert!(text.starts_with(&r#"{"kind":"binary","operator":"+","left":"#.repeat(511)));
    assert!(text.ends_with(r#""right":{"kind":"variable","name":"v511"}}"#));
    assert_eq!(text.matches(r#""kind":"variable""#).count(), 512);
}

#[test]
fn a_tree_of_10_000_nodes_and_one_far_deeper_cost_heap_not_stack() {
    let arguments: Vec<usize> = (0..9_999).collect();
    let mut nodes: Vec<SyntaxNode> = (0..9_999).map(|_| literal("0.5")).collect();
    nodes.push(SyntaxNode::Call {
        function: "max".into(),
        arguments,
    });
    let wide = FormulaCheckResult {
        variables: vec![],
        node_count: 10_000,
        depth: 2,
        tree: Some(SyntaxTree { nodes, root: 9_999 }),
    };
    let response = respond(wide);
    let text = tree_text(&response);
    assert_eq!(
        text.matches(r#"{"kind":"literal","value":"0.5"}"#).count(),
        9_999
    );
    assert!(text.starts_with(r#"{"kind":"call","function":"max","arguments":[{"#));
    assert!(text.ends_with("}]}"));

    let names: Vec<String> = (0..5_000).map(|index| format!("v{index:04}")).collect();
    let tree = left_sum(&names);
    assert_eq!(tree.nodes.len(), 9_999);
    let chain = FormulaCheckResult {
        variables: names,
        node_count: 9_999,
        depth: 5_000,
        tree: Some(tree),
    };
    let response = respond(chain);
    assert_eq!(tree_text(&response).matches("\"kind\"").count(), 9_999);

    let deep = respond(negations(100_000));
    let prefix = r#"{"kind":"negate","operand":"#;
    let leaf = r#"{"kind":"literal","value":"1"}"#;
    let length = prefix
        .len()
        .checked_add(1)
        .and_then(|each| each.checked_mul(99_999))
        .and_then(|negations| negations.checked_add(leaf.len()))
        .unwrap();
    assert_eq!(tree_text(&deep).len(), length);
}

#[test]
fn the_mock_tree_is_a_tree() {
    for count in [0usize, 1, 2, 7] {
        let names: Vec<String> = (0..count).map(|index| format!("n{index}")).collect();
        let result = mock_check(&names);
        let response = respond(result);
        assert!(response.contains(r#""ok":true"#), "{response}");
    }
    let mut wrong_depth = negations(3);
    wrong_depth.depth = 9;
    assert_eq!(error_of(&respond(wrong_depth)).0, "ERR_INTERNAL");
}
