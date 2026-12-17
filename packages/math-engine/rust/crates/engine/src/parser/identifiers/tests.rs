//! Expected values come from the reference under tsx (Node 26.13.1):
//! `isReservedIdentifier` over the listed names, and the errors of
//! `assertSafeIdentifier` as `internal.tokenizeFormula` raises them (the wire
//! cases of `api/syntax/reference_cases.jsonl` cover them one by one).

use super::*;
use crate::value::{JsValue, Record};

#[test]
fn reserved_names_are_the_references() {
    let names = [
        "__proto__",
        "prototype",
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
        "import",
        "require",
        "process",
        "globalThis",
        "eval",
        "Function",
        "random",
        "pickRandom",
        "Random",
        "function",
        "eval ",
        "x",
    ];
    let ours: Vec<String> = names
        .iter()
        .map(|name| format!("{name}:{}", is_reserved_identifier(name)))
        .collect();
    assert_eq!(
        ours.join(","),
        "__proto__:true,prototype:true,constructor:true,toString:true,toLocaleString:true,valueOf:true,hasOwnProperty:true,isPrototypeOf:true,propertyIsEnumerable:true,__defineGetter__:true,__defineSetter__:true,__lookupGetter__:true,__lookupSetter__:true,import:true,require:true,process:true,globalThis:true,eval:true,Function:true,random:true,pickRandom:true,Random:false,function:false,eval :false,x:false"
    );
}

#[test]
fn the_pattern_is_ascii_letters_digits_and_underscores_not_starting_with_a_digit() {
    for good in ["a", "Z", "_", "__", "a1", "A_9", "x_y_z", "T_ref"] {
        assert!(matches_identifier_pattern(good), "{good}");
    }
    for bad in [
        "", "1", "1a", "a-b", "a b", "a\n", "\na", "é", "aé", "π", "a.b", "a$", "$a", "ａ",
        "a\u{0}",
    ] {
        assert!(!matches_identifier_pattern(bad), "{bad:?}");
    }
}

#[test]
fn the_checks_run_length_first_then_pattern_then_reserved() {
    let code = |identifier: &str, max: f64| {
        assert_safe_identifier(identifier, max)
            .err()
            .map(|error| error.code)
    };
    assert_eq!(code("abc", 3.0), None);
    assert_eq!(code("abc", 2.0), Some(ErrorCode::IdentifierTooLong));
    assert_eq!(code("1-", 1.0), Some(ErrorCode::IdentifierTooLong));
    assert_eq!(code("1-", 2.0), Some(ErrorCode::InvalidIdentifier));
    assert_eq!(
        code("constructor", 10.0),
        Some(ErrorCode::IdentifierTooLong)
    );
    assert_eq!(
        code("constructor", 11.0),
        Some(ErrorCode::ReservedIdentifier)
    );
    assert_eq!(code("", 0.0), Some(ErrorCode::InvalidIdentifier));
}

#[test]
fn the_length_is_counted_in_utf16_units_against_whatever_number_is_given() {
    assert_eq!(
        assert_safe_identifier("😀", 1.0).unwrap_err().code,
        ErrorCode::IdentifierTooLong
    );
    assert_eq!(
        assert_safe_identifier("😀", 2.0).unwrap_err().code,
        ErrorCode::InvalidIdentifier
    );
    assert!(assert_safe_identifier("abc", f64::NAN).is_ok());
    assert!(assert_safe_identifier("abc", f64::INFINITY).is_ok());
    assert_eq!(
        assert_safe_identifier("a", -1.0).unwrap_err().code,
        ErrorCode::IdentifierTooLong
    );
    assert_eq!(
        assert_safe_identifier("", -0.5).unwrap_err().code,
        ErrorCode::IdentifierTooLong
    );
    assert!(assert_safe_identifier("ab", 2.5).is_ok());
    assert_eq!(
        assert_safe_identifier("abc", 2.5).unwrap_err().code,
        ErrorCode::IdentifierTooLong
    );
}

#[test]
fn the_details_are_the_identifier_and_the_limit() {
    let error = assert_safe_identifier("abcd", 3.0).unwrap_err();
    assert_eq!(
        error.message,
        "Identifier exceeds the configured length limit."
    );
    assert_eq!(
        crate::value::tjson::encode_to_string(&JsValue::object(error.details.unwrap())),
        r#"{"identifier":"abcd","maxIdentifierLength":3}"#
    );
    let error = assert_safe_identifier("a b", 96.0).unwrap_err();
    assert_eq!(
        error.message,
        "Identifier must match [A-Za-z_][A-Za-z0-9_]*."
    );
    let error = assert_safe_identifier("eval", 96.0).unwrap_err();
    assert_eq!(error.message, "Identifier is reserved and cannot be used.");
    assert_eq!(
        crate::value::tjson::encode_to_string(&JsValue::object(error.details.unwrap())),
        r#"{"identifier":"eval"}"#
    );
}

#[test]
fn a_record_is_checked_key_by_key_in_its_order_enumerable_keys_only() {
    let record = |keys: &[&str]| {
        let mut record = Record::new();
        for key in keys {
            record.push(*key, JsValue::Null);
        }
        record
    };
    assert!(assert_safe_identifier_record(&record(&["a", "b_1", "_c"]), 96.0).is_ok());
    assert!(assert_safe_identifier_record(&Record::new(), 96.0).is_ok());
    let error =
        assert_safe_identifier_record(&record(&["ok", "1bad", "constructor"]), 96.0).unwrap_err();
    assert_eq!(error.code, ErrorCode::InvalidIdentifier);
    let error =
        assert_safe_identifier_record(&record(&["ok", "constructor", "1bad"]), 96.0).unwrap_err();
    assert_eq!(error.code, ErrorCode::ReservedIdentifier);
    let mut hidden = record(&["ok"]);
    hidden.push_hidden_accessor("1bad");
    assert!(assert_safe_identifier_record(&hidden, 96.0).is_ok());
    let error = assert_safe_identifier_record(&record(&["abcd", "1bad"]), 3.0).unwrap_err();
    assert_eq!(error.code, ErrorCode::IdentifierTooLong);
}
