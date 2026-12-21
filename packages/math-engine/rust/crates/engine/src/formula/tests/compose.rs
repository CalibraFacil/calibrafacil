//! `compose.rs`: a formula with other formulas written into it is the formula
//! written out, node for node (the same tree, so the same depth, node count and
//! normal form), its node limit holds at its exact boundary, and a stated
//! result's linear form has the value and the derivatives it must.

use std::collections::BTreeMap;

use crate::formula::{Built, ComposeError, Formula, FormulaLimits, NoQuantiles};
use crate::real::{Exact, Work};

use super::support::exact;

fn parse(text: &str) -> Formula {
    Formula::parse(text, &FormulaLimits::CEILING).unwrap()
}

#[test]
fn a_formula_with_others_written_in_is_that_formula_written_out() {
    for (outer, inner, written) in [
        ("a+b", "x*y", "x*y+b"),
        ("sqrt(a)*a", "x+1", "sqrt(x+1)*(x+1)"),
        ("-(a^2)", "exp(y)", "-exp(y)^2"),
        ("min(a, 2, a)", "y/3", "min(y/3, 2, y/3)"),
        (
            "if_zero(a, 1, a - 1)",
            "x - x",
            "if_zero(x - x, 1, x - x - 1)",
        ),
    ] {
        let tree = parse(inner);
        let map: BTreeMap<&str, &Formula> = [("a", &tree)].into_iter().collect();
        let composed = parse(outer).substitute(&map, 1000).unwrap();
        let expected = parse(written);
        assert_eq!(composed, expected, "{outer} with a = {inner}");
        assert_eq!(composed.node_count(), expected.node_count());
        assert_eq!(
            composed.depth(),
            expected.depth(),
            "{outer} with a = {inner}"
        );
        assert_eq!(composed.normal_form(), expected.normal_form());
        let variables: Vec<&str> = composed.variables().collect();
        let expected_variables: Vec<&str> = expected.variables().collect();
        assert_eq!(variables, expected_variables);
    }
}

#[test]
fn the_node_limit_holds_at_its_exact_boundary() {
    // a + b with a = x*y is five nodes.
    let tree = parse("x*y");
    let map: BTreeMap<&str, &Formula> = [("a", &tree)].into_iter().collect();
    let outer = parse("a+b");
    assert_eq!(outer.substitute(&map, 5).unwrap().node_count(), 5);
    assert_eq!(
        outer.substitute(&map, 4),
        Err(ComposeError::TooManyNodes { maximum: 4 })
    );
    assert_eq!(
        outer.substitute(&map, 2),
        Err(ComposeError::TooManyNodes { maximum: 2 })
    );
}

fn built(text: &str) -> Built {
    Built {
        value: exact(text),
        text: text.to_owned(),
        nearest: text.parse().unwrap(),
        bound: 0.0,
    }
}

#[test]
fn a_stated_result_is_its_estimate_with_its_sensitivities() {
    let terms = [
        ("x", built("2.5"), built("10")),
        ("y", built("-3"), built("0.25")),
        ("z", built("0"), built("7")),
    ];
    let linear = Formula::linear(&built("42.125"), &terms).unwrap();
    // y0 + (c1·(X1 − x1) + c2·(X2 − x2)) + c3·(X3 − x3): 1 + 3·5 + 2 + 1.
    assert_eq!(linear.node_count(), 19);
    let values: BTreeMap<&str, Exact> = [
        ("x", built("10").value),
        ("y", built("0.25").value),
        ("z", built("7").value),
    ]
    .into_iter()
    .collect();
    let mut work = Work::new(u64::MAX);
    let differentiated = linear
        .differentiate(&values, &["x", "y", "z"], &NoQuantiles, &mut work)
        .unwrap();
    assert_eq!(differentiated.value, built("42.125").value);
    assert_eq!(differentiated.sensitivity("x"), Some(&built("2.5").value));
    assert_eq!(differentiated.sensitivity("y"), Some(&built("-3").value));
    assert!(
        differentiated
            .sensitivity("z")
            .is_none_or(|zero| zero == &Exact::zero())
    );
}

#[test]
fn the_terms_of_a_stated_result_are_summed_as_a_balanced_tree() {
    // 64 terms: a chain would be 64 sums deep; balanced, log2(64) = 6 sums,
    // the term's 3 levels and the head's sum: 10.
    let names: Vec<String> = (0..64).map(|i| format!("x{i}")).collect();
    let terms: Vec<(&str, Built, Built)> = names
        .iter()
        .map(|name| (name.as_str(), built("1"), built("0")))
        .collect();
    let linear = Formula::linear(&built("1"), &terms).unwrap();
    assert_eq!(linear.depth(), 10);
    assert_eq!(linear.node_count(), 1 + 64 * 5 + 63 + 1);
}
