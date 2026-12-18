//! "The first error in document order is the one reported", as PROTOCOL.md
//! section 2.2 defines it.

use super::support::refusal;

fn first(text: &str) -> (String, String) {
    refusal(text)
}

fn is(text: &str, code: &str, path: &str) {
    assert_eq!(first(text), (code.to_owned(), path.to_owned()), "{text}");
}

const A: &str = r#""a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}"#;

#[test]
fn of_two_errors_the_earlier_one_wins_in_either_order() {
    is(
        r#"{"op":"model.evaluate","input":{"quantities":{"a":{"estimate":"x","uncertainty":{"kind":"standard","standardUncertainty":1}}},"formula":3}}"#,
        "ERR_INVALID_NUMBER",
        "input.quantities.a.estimate",
    );
    is(
        r#"{"op":"model.evaluate","input":{"formula":3,"quantities":{"a":{"estimate":"x","uncertainty":{"kind":"standard","standardUncertainty":1}}}}}"#,
        "ERR_WRONG_TYPE",
        "input.formula",
    );
    is(
        r#"{"op":"model.evaluate","options":{"secondOrder":1},"input":{"formula":3}}"#,
        "ERR_WRONG_TYPE",
        "options.secondOrder",
    );
    is(
        r#"{"op":"model.evaluate","input":{"formula":3},"options":{"secondOrder":1}}"#,
        "ERR_WRONG_TYPE",
        "input.formula",
    );
}

#[test]
fn an_absence_ranks_at_the_end_of_its_object() {
    is(
        &format!(r#"{{"op":"model.evaluate","input":{{"quantities":{{{A}}},"bogus":1}}}}"#),
        "ERR_UNKNOWN_FIELD",
        "input.bogus",
    );
    is(
        &format!(r#"{{"op":"model.evaluate","input":{{"quantities":{{{A}}}}}}}"#),
        "ERR_MISSING_FIELD",
        "input.formula",
    );
    is(
        &format!(r#"{{"op":"model.evaluate","input":{{"bogus":1,"quantities":{{{A}}}}}}}"#),
        "ERR_UNKNOWN_FIELD",
        "input.bogus",
    );
    is(
        r#"{"op":"model.evaluate","input":{}}"#,
        "ERR_MISSING_FIELD",
        "input.formula",
    );
    is(
        r#"{"op":"model.evaluate","input":{"formula":"a"}}"#,
        "ERR_MISSING_FIELD",
        "input.quantities",
    );
    is(
        r#"{"op":"model.evaluate","input":{"quantities":{"a":{}},"formula":"a"}}"#,
        "ERR_MISSING_FIELD",
        "input.quantities.a.estimate",
    );
    is(
        r#"{"op":"model.evaluate","input":{"quantities":{"a":{"uncertainty":{"kind":"standard","standardUncertainty":1}},"b":{"estimate":"?"}},"formula":"a"}}"#,
        "ERR_MISSING_FIELD",
        "input.quantities.a.estimate",
    );
    is(
        r#"{"op":"model.evaluate","input":{"quantities":{"a":{"estimate":"?"},"b":{}},"formula":"a"}}"#,
        "ERR_INVALID_NUMBER",
        "input.quantities.a.estimate",
    );
    is(
        r#"{"input":{"bogus":1},"op":"statistics.normalQuantile"}"#,
        "ERR_UNKNOWN_FIELD",
        "input.bogus",
    );
    is(
        r#"{"op":"statistics.normalQuantile"}"#,
        "ERR_MISSING_FIELD",
        "input",
    );
}

#[test]
fn several_absences_are_reported_in_the_order_of_the_schema() {
    is(
        r#"{"op":"statistics.studentTCdf","input":{}}"#,
        "ERR_MISSING_FIELD",
        "input.t",
    );
    is(
        r#"{"op":"statistics.studentTCdf","input":{"degreesOfFreedom":1}}"#,
        "ERR_MISSING_FIELD",
        "input.t",
    );
    is(
        r#"{"op":"statistics.studentTCdf","input":{"t":1}}"#,
        "ERR_MISSING_FIELD",
        "input.degreesOfFreedom",
    );
}

#[test]
fn a_relation_between_members_ranks_at_the_end_of_the_object_that_holds_both() {
    let unknown = r#""relationships":[{"kind":"correlation","between":["a","z"],"value":0.5}]"#;
    is(
        &format!(
            r#"{{"op":"model.evaluate","input":{{"formula":"a",{unknown},"quantities":{{{A}}},"bogus":1}}}}"#
        ),
        "ERR_UNKNOWN_FIELD",
        "input.bogus",
    );
    is(
        &format!(
            r#"{{"op":"model.evaluate","input":{{"formula":"a",{unknown},"quantities":{{{A}}},"coverageFactor":2}}}}"#
        ),
        "ERR_UNKNOWN_SYMBOL",
        "input.relationships[0].between[1]",
    );
    is(
        &format!(
            r#"{{"op":"model.evaluate","input":{{"formula":"a","quantities":{{{A}}},{unknown},"coverageFactor":2}}}}"#
        ),
        "ERR_UNKNOWN_SYMBOL",
        "input.relationships[0].between[1]",
    );
    is(
        &format!(
            r#"{{"op":"model.evaluate","input":{{"formula":"a",{unknown},"quantities":{{{A}}},"coverageFactor":0}}}}"#
        ),
        "ERR_NOT_POSITIVE",
        "input.coverageFactor",
    );
}

/// Every pair of the rules found where a model's `input` ends (rule 3): the
/// missing members in schema order (`formula`, `quantities`), then the
/// missing alternative (`coverageProbability` or `coverageFactor`), then the
/// cross-reference (a relationship's unknown symbol), whatever the order of
/// the members. The last pair is the reviewer's request, as saved.
#[test]
fn every_pair_of_end_of_input_rules_ranks_in_the_order_of_rule_3() {
    let unknown = r#""relationships":[{"kind":"correlation","between":["a","zz"],"value":0}]"#;
    let quantities = format!(r#""quantities":{{{A}}}"#);
    let formula = r#""formula":"a""#;
    let coverage = r#""coverageFactor":2"#;
    let model = |members: &[&str]| {
        format!(
            r#"{{"op":"model.evaluate","input":{{{}}}}}"#,
            members.join(",")
        )
    };
    let missing = |field: &str| ("ERR_MISSING_FIELD".to_owned(), format!("input.{field}"));
    let one_of = ("ERR_MISSING_ONE_OF".to_owned(), "input".to_owned());
    let unknown_symbol = (
        "ERR_UNKNOWN_SYMBOL".to_owned(),
        "input.relationships[0].between[1]".to_owned(),
    );
    let cases: Vec<(Vec<&str>, (String, String))> = vec![
        (vec![coverage], missing("formula")),
        (vec![&quantities, coverage], missing("formula")),
        (vec![&quantities], missing("formula")),
        (vec![unknown, &quantities, coverage], missing("formula")),
        (vec![formula, coverage], missing("quantities")),
        (vec![formula], missing("quantities")),
        (vec![unknown, formula, coverage], missing("quantities")),
        (vec![formula, &quantities], one_of.clone()),
        (vec![unknown, formula, &quantities], one_of.clone()),
        (vec![formula, &quantities, unknown], one_of.clone()),
        (
            vec![formula, unknown, &quantities, coverage],
            unknown_symbol,
        ),
    ];
    for (members, expected) in cases {
        let text = model(&members);
        assert_eq!(first(&text), expected, "{text}");
        let mut reversed = members.clone();
        reversed.reverse();
        let text = model(&reversed);
        assert_eq!(first(&text), expected, "{text}");
    }
    assert_eq!(
        first(
            r#"{"op":"model.evaluate","input":{"formula":"a","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}},"relationships":[{"kind":"correlation","between":["a","zz"],"value":0}]}}"#
        ),
        one_of
    );
}

/// The same for `statistics.welchSatterthwaite`: the missing `terms` before a
/// correlation's unknown symbol.
#[test]
fn a_missing_member_comes_before_a_cross_reference_of_the_terms() {
    is(
        r#"{"op":"statistics.welchSatterthwaite","input":{"correlations":[{"between":["a","b"],"value":0}]}}"#,
        "ERR_MISSING_FIELD",
        "input.terms",
    );
}

#[test]
fn an_exclusive_pair_is_an_error_at_the_second_member() {
    is(
        r#"{"op":"uncertainty.typeB","input":{"kind":"rectangular","halfWidth":1,"limits":{"lower":0,"upper":"x"}}}"#,
        "ERR_EXCLUSIVE_FIELDS",
        "input.limits",
    );
    is(
        r#"{"op":"uncertainty.typeB","input":{"limits":{"lower":0,"upper":"x"},"halfWidth":1,"kind":"rectangular"}}"#,
        "ERR_INVALID_NUMBER",
        "input.limits.upper",
    );
    is(
        r#"{"op":"uncertainty.typeB","input":{"halfWidth":"x","limits":{"lower":0,"upper":1},"kind":"rectangular"}}"#,
        "ERR_INVALID_NUMBER",
        "input.halfWidth",
    );
}

#[test]
fn a_tagged_object_is_read_in_document_order_whatever_the_position_of_its_tag() {
    is(
        r#"{"op":"uncertainty.typeB","input":{"halfWidth":"x","kind":"rectangular"}}"#,
        "ERR_INVALID_NUMBER",
        "input.halfWidth",
    );
    is(
        r#"{"op":"uncertainty.typeB","input":{"kind":"rectangular","halfWidth":"x"}}"#,
        "ERR_INVALID_NUMBER",
        "input.halfWidth",
    );
    is(
        r#"{"op":"uncertainty.typeB","input":{"halfWidth":1,"bogus":1,"kind":"rectangular"}}"#,
        "ERR_UNKNOWN_FIELD",
        "input.bogus",
    );
    is(
        r#"{"op":"uncertainty.typeB","input":{"halfWidth":-1,"bogus":1,"kind":"rectangular"}}"#,
        "ERR_NEGATIVE_VALUE",
        "input.halfWidth",
    );
    is(
        r#"{"op":"uncertainty.typeB","input":{"halfWidth":-1,"bogus":1,"kind":"nope"}}"#,
        "ERR_UNKNOWN_VARIANT",
        "input.kind",
    );
    is(
        r#"{"op":"uncertainty.typeB","input":{"halfWidth":-1,"bogus":1}}"#,
        "ERR_MISSING_FIELD",
        "input.kind",
    );
    is(
        r#"{"input":{"halfWidth":-1,"kind":"rectangular"},"op":"uncertainty.typeB","bogus":1}"#,
        "ERR_NEGATIVE_VALUE",
        "input.halfWidth",
    );
    is(
        r#"{"input":{"halfWidth":1,"kind":"rectangular"},"bogus":1,"op":"uncertainty.typeB"}"#,
        "ERR_UNKNOWN_FIELD",
        "bogus",
    );
}

#[test]
fn a_syntax_error_after_a_semantic_error_is_never_reported_and_before_it_always_is() {
    is(
        r#"{"op":"formula.check","input":{"bogus":1 <garbage"#,
        "ERR_UNKNOWN_FIELD",
        "input.bogus",
    );
    is(
        r#"{"op":"formula.check","input":{"formula":"x",,"bogus":1}}"#,
        "ERR_JSON_SYNTAX",
        "input",
    );
    is(
        r#"{"input":{"formula":"x",,"bogus":1},"op":"formula.check"}"#,
        "ERR_JSON_SYNTAX",
        "input",
    );
    is(
        r#"{"op":"formula.check","input":{"formula":"x"},"bogus":1 <garbage"#,
        "ERR_UNKNOWN_FIELD",
        "bogus",
    );
    is(
        "{\"op\":\"formula.check\",\"input\":{\"bogus\":\"\u{1}\"}}",
        "ERR_UNKNOWN_FIELD",
        "input.bogus",
    );
}

#[test]
fn the_size_of_the_request_comes_first() {
    let mut huge = String::from(r#"{"op":"nope","input":"#);
    huge.push_str(&" ".repeat(16_777_300));
    is(&huge, "ERR_REQUEST_TOO_LARGE", "");
}
