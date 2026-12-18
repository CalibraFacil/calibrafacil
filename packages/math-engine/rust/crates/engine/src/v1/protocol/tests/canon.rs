use crate::v1::protocol::{Canon, CanonError, canonical_json, cmp_utf16, to_json};
use std::cmp::Ordering;

fn obj(members: Vec<(&str, Canon)>) -> Canon {
    Canon::object(members)
}

fn st(text: &str) -> Canon {
    Canon::str(text)
}

#[test]
fn rfc8785_section_3_2_3_sorts_member_names_by_utf16_code_units() {
    let value = obj(vec![
        ("\u{20ac}", st("Euro Sign")),
        ("\r", st("Carriage Return")),
        ("\u{fb33}", st("Hebrew Letter Dalet With Dagesh")),
        ("1", st("One")),
        ("\u{1f600}", st("Emoji: Grinning Face")),
        ("\u{80}", st("Control")),
        ("\u{f6}", st("Latin Small Letter O With Diaeresis")),
    ]);
    let expected = "{\"\\r\":\"Carriage Return\",\"1\":\"One\",\"\u{80}\":\"Control\",\"\u{f6}\":\"Latin Small Letter O With Diaeresis\",\"\u{20ac}\":\"Euro Sign\",\"\u{1f600}\":\"Emoji: Grinning Face\",\"\u{fb33}\":\"Hebrew Letter Dalet With Dagesh\"}";
    assert_eq!(canonical_json(&value).unwrap(), expected);
    assert_eq!(cmp_utf16("\u{1f600}", "\u{fb33}"), Ordering::Less);
    assert!(
        "\u{1f600}" > "\u{fb33}",
        "code point order is the other way"
    );
}

#[test]
fn rfc8785_section_3_2_2_strings_and_literals() {
    let value = obj(vec![
        (
            "string",
            Canon::Str("\u{20ac}$\u{f}\nA'B\"\\\\\"/".to_owned()),
        ),
        (
            "literals",
            Canon::Array(vec![Canon::Null, Canon::Bool(true), Canon::Bool(false)]),
        ),
    ]);
    assert_eq!(
        canonical_json(&value).unwrap(),
        "{\"literals\":[null,true,false],\"string\":\"\u{20ac}$\\u000f\\nA'B\\\"\\\\\\\\\\\"/\"}"
    );
}

#[test]
fn string_escaping_is_the_rfcs() {
    let mut all = String::new();
    for code in 0u32..0x20 {
        all.push(char::from_u32(code).unwrap());
    }
    all.push_str("\"\\/\u{7f}\u{85}\u{2028}\u{2029}\u{ffff}");
    let text = canonical_json(&Canon::Str(all)).unwrap();
    assert_eq!(
        text,
        "\"\\u0000\\u0001\\u0002\\u0003\\u0004\\u0005\\u0006\\u0007\\b\\t\\n\\u000b\\f\\r\\u000e\\u000f\\u0010\\u0011\\u0012\\u0013\\u0014\\u0015\\u0016\\u0017\\u0018\\u0019\\u001a\\u001b\\u001c\\u001d\\u001e\\u001f\\\"\\\\/\u{7f}\u{85}\u{2028}\u{2029}\u{ffff}\""
    );
}

#[test]
fn structure_and_nesting() {
    assert_eq!(canonical_json(&Canon::Array(vec![])).unwrap(), "[]");
    assert_eq!(canonical_json(&Canon::Object(vec![])).unwrap(), "{}");
    let value = obj(vec![
        (
            "b",
            Canon::Array(vec![obj(vec![
                ("z", Canon::Null),
                ("a", Canon::Bool(false)),
            ])]),
        ),
        (
            "a",
            Canon::Array(vec![Canon::Array(vec![]), Canon::Object(vec![])]),
        ),
    ]);
    assert_eq!(
        canonical_json(&value).unwrap(),
        "{\"a\":[[],{}],\"b\":[{\"a\":false,\"z\":null}]}"
    );
    assert_eq!(
        to_json(&value),
        "{\"b\":[{\"z\":null,\"a\":false}],\"a\":[[],{}]}"
    );
}

#[test]
fn a_number_has_no_canonical_form_and_a_repeated_name_is_refused() {
    assert_eq!(
        canonical_json(&obj(vec![("a", Canon::Number("1".into()))])),
        Err(CanonError::Number)
    );
    assert_eq!(to_json(&Canon::Number("1.50".into())), "1.50");
    assert_eq!(
        canonical_json(&obj(vec![("a", Canon::Null), ("a", Canon::Null)])),
        Err(CanonError::DuplicateKey("a".into()))
    );
}

#[test]
fn deep_values_cost_heap_not_stack() {
    let mut value = Canon::Null;
    for _ in 0..4000 {
        value = Canon::Array(vec![value]);
    }
    let text = canonical_json(&value).unwrap();
    assert_eq!(text.len(), 4000 * 2 + 4);
    let mut nested = Canon::Null;
    for _ in 0..3000 {
        nested = obj(vec![("k", nested)]);
    }
    assert_eq!(canonical_json(&nested).unwrap().len(), 3000 * 6 + 4);
}

#[test]
fn utf16_order() {
    assert_eq!(cmp_utf16("a", "b"), Ordering::Less);
    assert_eq!(cmp_utf16("a", "a"), Ordering::Equal);
    assert_eq!(cmp_utf16("ab", "a"), Ordering::Greater);
    assert_eq!(cmp_utf16("\u{ffff}", "\u{10000}"), Ordering::Greater);
    assert_eq!(cmp_utf16("", "a"), Ordering::Less);
}
