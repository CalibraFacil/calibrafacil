use crate::v1::protocol::{ErrorCode, ProtocolError, Request, decode_request};

fn check(bytes: &[u8]) -> Result<Request, ProtocolError> {
    decode_request(bytes)
}

fn formula_request(formula_json: &[u8]) -> Vec<u8> {
    let mut bytes = br#"{"op":"formula.check","input":{"formula":"#.to_vec();
    bytes.extend_from_slice(formula_json);
    bytes.extend_from_slice(b"}}");
    bytes
}

fn code_of(bytes: &[u8]) -> (ErrorCode, String) {
    let error = check(bytes).unwrap_err();
    (error.code, error.path)
}

fn syntax_reason(bytes: &[u8]) -> String {
    let error = check(bytes).unwrap_err();
    assert_eq!(error.code, ErrorCode::JsonSyntax, "{error}");
    error.params.get_text("reason").unwrap().to_owned()
}

#[test]
fn whitespace_between_tokens_is_allowed_and_nothing_else() {
    assert!(check(b" \t\r\n{ \"op\" :\n \"info\" } \n").is_ok());
    assert_eq!(
        syntax_reason(b"\x0b{\"op\":\"info\"}"),
        "unexpected_character"
    );
    assert_eq!(
        syntax_reason(b"\xef\xbb\xbf{\"op\":\"info\"}"),
        "unexpected_character"
    );
    assert_eq!(syntax_reason(b""), "unexpected_end");
    assert_eq!(syntax_reason(b"   "), "unexpected_end");
}

#[test]
fn trailing_data_is_an_error() {
    let (code, path) = code_of(b"{\"op\":\"info\"} x");
    assert_eq!((code, path.as_str()), (ErrorCode::TrailingData, ""));
    assert_eq!(code_of(b"{\"op\":\"info\"}{}").0, ErrorCode::TrailingData);
    assert_eq!(code_of(b"{\"op\":\"info\"},").0, ErrorCode::TrailingData);
    assert_eq!(code_of(b"{\"op\":\"info\"}\0").0, ErrorCode::TrailingData);
    let error = check(b"{\"op\":\"info\"} 7").unwrap_err();
    assert_eq!(error.params.get_text("offset"), Some("14"));
}

#[test]
fn the_root_is_an_object() {
    for (text, found) in [
        ("[]", "array"),
        ("null", "null"),
        ("1", "number"),
        ("\"op\"", "string"),
        ("true", "boolean"),
    ] {
        let error = check(text.as_bytes()).unwrap_err();
        assert_eq!(error.code, ErrorCode::WrongType, "{text}");
        assert_eq!(error.params.get_text("found"), Some(found));
        assert_eq!(error.path, "");
    }
}

#[test]
fn a_repeated_key_is_an_error_wherever_it_is() {
    assert_eq!(
        code_of(br#"{"op":"info","op":"info"}"#),
        (ErrorCode::DuplicateKey, "op".to_owned())
    );
    assert_eq!(
        code_of(br#"{"op":"formula.check","input":{"formula":"x","formula":"y"}}"#),
        (ErrorCode::DuplicateKey, "input.formula".to_owned())
    );
    assert_eq!(
        code_of(
            br#"{"op":"formula.evaluate","input":{"formula":"x","values":{"a":1,"b":2,"a":3}}}"#
        ),
        (ErrorCode::DuplicateKey, "input.values.a".to_owned())
    );
    assert_eq!(
        code_of(br#"{"op":"formula.check","input":{"formul\u0061":"x","formula":"y"}}"#),
        (ErrorCode::DuplicateKey, "input.formula".to_owned())
    );
}

#[test]
fn a_key_with_escapes_is_the_key_it_decodes_to() {
    assert!(check(br#"{"o\u0070":"info"}"#).is_ok());
    assert!(check(br#"{"\u006fp":"inf\u006f"}"#).is_ok());
    assert!(check(br#"{"\u006fp":"info"}"#).is_ok());
}

#[test]
fn strings_are_strict() {
    assert!(
        check(&formula_request(
            br#""a\u0041\n\t\"\\\/\b\f\r\u00e9\u20ac""#
        ))
        .is_ok()
    );
    assert!(check(&formula_request(br#""\ud83d\ude00""#)).is_ok());
    assert!(check(&formula_request("\"\u{1f600} \u{e9}\"".as_bytes())).is_ok());
    for (bad, reason) in [
        (&b"\"a\x01b\""[..], "control_character"),
        (&b"\"a\nb\""[..], "control_character"),
        (&b"\"a\tb\""[..], "control_character"),
        (&b"\"a\x7fb\""[..], ""),
        (&br#""\x""#[..], "invalid_escape"),
        (&br#""\u12""#[..], "invalid_escape"),
        (&br#""\uzzzz""#[..], "invalid_escape"),
        (&b"\"abc"[..], "unterminated_string"),
        (&b"\"abc\\"[..], "invalid_escape"),
        (&b"'abc'"[..], "unexpected_character"),
    ] {
        let result = check(&formula_request(bad));
        if reason.is_empty() {
            assert!(result.is_ok(), "DEL is an ordinary character");
        } else {
            let error = result.unwrap_err();
            assert_eq!(error.params.get_text("reason"), Some(reason), "{bad:?}");
        }
    }
}

#[test]
fn lone_surrogates_are_errors() {
    for bad in [
        &br#""\ud800""#[..],
        &br#""\udbff""#[..],
        &br#""\udc00""#[..],
        &br#""\udfff""#[..],
        &br#""\ud800x""#[..],
        &br#""\ud800\u0041""#[..],
        &br#""\ud800\ud800""#[..],
        &br#""\ude00\ud83d""#[..],
        &br#""a\ud83d""#[..],
    ] {
        let (code, path) = code_of(&formula_request(bad));
        assert_eq!(code, ErrorCode::LoneSurrogate, "{bad:?}");
        assert_eq!(path, "input.formula");
    }
    assert_eq!(
        code_of(br#"{"op":"formula.check","input":{"formula":"x","\ud800":1}}"#).0,
        ErrorCode::LoneSurrogate
    );
}

#[test]
fn invalid_utf8_is_an_error_inside_a_string_and_a_stray_byte_outside() {
    for bad in [
        &b"\"\xff\""[..],
        &b"\"\xc3\""[..],
        &b"\"\xc3(\""[..],
        &b"\"\xc0\x80\""[..],
        &b"\"\xed\xa0\x80\""[..],
        &b"\"\xf4\x90\x80\x80\""[..],
        &b"\"\xe2\x82\""[..],
        &b"\"ok\x80\""[..],
    ] {
        let error = check(&formula_request(bad)).unwrap_err();
        assert_eq!(error.code, ErrorCode::InvalidUtf8, "{bad:?}");
        assert_eq!(error.path, "input.formula");
        assert!(error.params.get_text("offset").is_some());
    }
    assert_eq!(
        syntax_reason(b"{\"op\":\"info\"\xff}"),
        "expected_comma_or_brace"
    );
    assert_eq!(syntax_reason(b"\xc3\xa9"), "unexpected_character");
    let prefix = b"{\"op\":\"formula.check\",\"input\":{\"formula\":\"abc";
    let mut bytes = prefix.to_vec();
    bytes.extend_from_slice(b"\xff\"}}");
    let error = check(&bytes).unwrap_err();
    assert_eq!(
        error.params.get_text("offset"),
        Some(prefix.len().to_string().as_str())
    );
}

#[test]
fn json_that_is_not_json() {
    for (bad, reason) in [
        (&b"{"[..], "unexpected_end"),
        (&b"{\"op\""[..], "expected_colon"),
        (&b"{\"op\":"[..], "unexpected_end"),
        (&b"{\"op\":\"info\""[..], "unexpected_end"),
        (&b"{\"op\":\"info\",}"[..], "expected_key"),
        (&b"{,}"[..], "expected_key"),
        (&b"{\"op\":\"info\" \"x\":1}"[..], "expected_comma_or_brace"),
        (&b"{op:\"info\"}"[..], "expected_key"),
        (&b"{'op':'info'}"[..], "expected_key"),
        (
            &b"{\"op\":\"model.evaluate\",\"options\":{\"secondOrder\":tru}}"[..],
            "invalid_literal",
        ),
        (
            &b"{\"op\":\"model.evaluate\",\"options\":{\"secondOrder\":fals}}"[..],
            "invalid_literal",
        ),
    ] {
        let error = check(bad).unwrap_err();
        assert_eq!(
            (error.code, error.params.get_text("reason")),
            (ErrorCode::JsonSyntax, Some(reason)),
            "{}",
            String::from_utf8_lossy(bad)
        );
    }
}

#[test]
fn a_number_is_the_json_number_grammar() {
    let model = |estimate: &str| {
        format!(
            r#"{{"op":"formula.evaluate","input":{{"formula":"a","values":{{"a":{estimate}}}}}}}"#
        )
    };
    for good in [
        "0",
        "-0",
        "1",
        "-12.5",
        "1e5",
        "1E+5",
        "1e-5",
        "0.5e0",
        "123456789012345678901234567890",
    ] {
        assert!(check(model(good).as_bytes()).is_ok(), "{good}");
    }
    for bad in [
        "01",
        "00",
        "-01",
        "1.",
        ".5",
        "-",
        "1e",
        "1e+",
        "+1",
        "0x1",
        "NaN",
        "Infinity",
        "-Infinity",
    ] {
        let result = check(model(bad).as_bytes());
        let error = result.unwrap_err();
        assert!(
            matches!(error.code, ErrorCode::JsonSyntax | ErrorCode::WrongType),
            "{bad}: {error}"
        );
        assert!(
            error.path.starts_with("input.values.a") || error.path == "input.values",
            "{bad} {error}"
        );
    }
    let as_text = |text: &str| model(&format!("\"{text}\""));
    for bad in [
        "01", "+1", ".5", "5.", "1e", "NaN", "Infinity", "1,5", " 1", "", "0x10",
    ] {
        let error = check(as_text(bad).as_bytes()).unwrap_err();
        assert_eq!(error.code, ErrorCode::InvalidNumber, "{bad}");
        assert_eq!(error.params.get_text("reason"), Some("syntax"));
        assert_eq!(error.path, "input.values.a");
    }
}

#[test]
fn long_numbers_are_refused_at_512_bytes() {
    let digits = |count: usize| "1".repeat(count);
    let model = |estimate: &str| {
        format!(
            r#"{{"op":"formula.evaluate","input":{{"formula":"a","values":{{"a":{estimate}}}}}}}"#
        )
    };
    assert!(check(model(&digits(512)).as_bytes()).is_ok());
    assert!(check(model(&format!("\"{}\"", digits(512))).as_bytes()).is_ok());
    for text in [
        digits(513),
        format!("\"{}\"", digits(513)),
        format!("0.{}", digits(600)),
    ] {
        let error = check(model(&text).as_bytes()).unwrap_err();
        assert_eq!(error.code, ErrorCode::InvalidNumber, "{}", text.len());
        assert_eq!(error.params.get_text("reason"), Some("too_long"));
    }
    let giant = format!("\"{}\"", "9".repeat(5_000_000));
    assert_eq!(
        check(model(&giant).as_bytes()).unwrap_err().code,
        ErrorCode::InvalidNumber
    );
}

#[test]
fn only_a_number_or_decimal_text_is_a_number() {
    for (text, found) in [
        ("null", "null"),
        ("true", "boolean"),
        ("[1]", "array"),
        ("{}", "object"),
    ] {
        let request = format!(
            r#"{{"op":"formula.evaluate","input":{{"formula":"a","values":{{"a":{text}}}}}}}"#
        );
        let error = check(request.as_bytes()).unwrap_err();
        assert_eq!(error.code, ErrorCode::WrongType, "{text}");
        assert_eq!(error.params.get_text("expected"), Some("decimal"));
        assert_eq!(error.params.get_text("found"), Some(found));
        assert_eq!(error.path, "input.values.a");
        assert!(error.message().contains("decimal text"));
    }
}

#[test]
fn nesting_beyond_the_limit_is_an_error_and_never_a_stack_overflow() {
    let nested = |levels: usize| {
        format!(
            r#"{{"op":"uncertainty.typeB","input":{{"z":{}{},"kind":"standard","standardUncertainty":1}}}}"#,
            "[".repeat(levels),
            "]".repeat(levels)
        )
    };
    assert_eq!(
        code_of(nested(30).as_bytes()),
        (ErrorCode::UnknownField, "input.z".to_owned())
    );
    let error = check(nested(31).as_bytes()).unwrap_err();
    assert_eq!(error.code, ErrorCode::NestingTooDeep);
    assert_eq!(error.params.get_text("maximum"), Some("32"));
    let objects = format!(
        r#"{{"op":"uncertainty.typeB","input":{{"z":{}1{},"kind":"standard"}}}}"#,
        "{\"a\":".repeat(40),
        "}".repeat(40)
    );
    assert_eq!(
        check(objects.as_bytes()).unwrap_err().code,
        ErrorCode::NestingTooDeep
    );
    for hostile in [
        "[".repeat(1_000_000),
        "{\"a\":".repeat(1_000_000),
        format!("{{\"op\":\"info\",\"x\":{}", "[".repeat(2_000_000)),
        format!("{{\"input\":{},\"op\":\"info\"}}", "[".repeat(2_000_000)),
    ] {
        let error = check(hostile.as_bytes()).unwrap_err();
        assert!(
            matches!(
                error.code,
                ErrorCode::NestingTooDeep | ErrorCode::WrongType | ErrorCode::UnknownField
            ),
            "{error}"
        );
    }
}

#[test]
fn a_request_over_the_size_limit_is_refused_before_it_is_read() {
    let big = vec![b' '; 16_777_217];
    let error = check(&big).unwrap_err();
    assert_eq!(error.code, ErrorCode::RequestTooLarge);
    assert_eq!(error.path, "");
    assert_eq!(error.params.get_text("maximum"), Some("16777216"));
    let mut at_limit = br#"{"op":"info"}"#.to_vec();
    at_limit.resize(16_777_216, b' ');
    assert!(check(&at_limit).is_ok());
    let garbage = vec![0xffu8; 20_000_000];
    assert_eq!(
        check(&garbage).unwrap_err().code,
        ErrorCode::RequestTooLarge
    );
}

#[test]
fn string_and_key_lengths_are_bounded() {
    let exactly = format!(r#""{}""#, "a".repeat(20_000));
    assert!(check(&formula_request(exactly.as_bytes())).is_ok());
    let over = format!(r#""{}""#, "a".repeat(20_001));
    let error = check(&formula_request(over.as_bytes())).unwrap_err();
    assert_eq!(
        (error.code, error.path.as_str()),
        (ErrorCode::StringTooLong, "input.formula")
    );
    assert_eq!(error.params.get_text("maximum"), Some("20000"));
    let escaped = format!(r#""{}""#, "\\u0041".repeat(20_001));
    assert_eq!(
        check(&formula_request(escaped.as_bytes()))
            .unwrap_err()
            .code,
        ErrorCode::StringTooLong
    );
    let key_ok = "k".repeat(256);
    let key_bad = "k".repeat(257);
    let request = |key: &str| {
        format!(r#"{{"op":"formula.evaluate","input":{{"formula":"a","values":{{"{key}":1}}}}}}"#)
    };
    assert!(check(request(&key_ok).as_bytes()).is_ok());
    let error = check(request(&key_bad).as_bytes()).unwrap_err();
    assert_eq!(error.code, ErrorCode::KeyTooLong);
}
