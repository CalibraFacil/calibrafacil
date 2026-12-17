//! Port of `src/audit/fingerprint.ts`: SHA-256 over the UTF-8 bytes of a
//! string, in lowercase hex (`@noble/hashes` there, RustCrypto's `sha2` here).

use sha2::{Digest, Sha256};

use crate::audit::canonical_json::canonical_json;
use crate::details;
use crate::errors::{EngineError, ErrorCode, Failure, make_error};
use crate::js;
use crate::validation::shape::value_kind;
use crate::value::JsValue;

/// SHA-256 of the UTF-8 bytes of `input`, in lowercase hex.
#[must_use]
pub fn stable_hash_text(input: &str) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let digest = Sha256::digest(input.as_bytes());
    let mut out = String::with_capacity(64);
    for byte in digest {
        for nibble in [byte >> 4, byte & 0x0f] {
            out.push(char::from(
                HEX.get(usize::from(nibble)).copied().unwrap_or(b'0'),
            ));
        }
    }
    out
}

/// `stableHash(input)`: a non-string is refused with `ERR_INVALID_INPUT`.
pub fn stable_hash(input: &JsValue) -> Result<String, EngineError> {
    match input {
        JsValue::String(text) => Ok(stable_hash_text(text)),
        other => Err(make_error(
            ErrorCode::InvalidInput,
            "A fingerprint is taken over a string.",
            Some(details! { "valueType" => value_kind(other) }),
        )),
    }
}

/// `${prefix}` with the default `"sha256"` for a prefix not given.
fn prefix_text(prefix: Option<&JsValue>) -> Result<String, Failure> {
    match prefix {
        None | Some(JsValue::Undefined) => Ok("sha256".to_owned()),
        Some(value) => Ok(js::to_string(value)?),
    }
}

/// `fingerprintText(text, prefix = "sha256")`: the template literal converts
/// the prefix before `stableHash` checks the text.
pub fn fingerprint_text(text: &JsValue, prefix: Option<&JsValue>) -> Result<String, Failure> {
    let prefix = prefix_text(prefix)?;
    let hash = stable_hash(text)?;
    Ok(format!("{prefix}:{hash}"))
}

/// `fingerprintText` on a string with a string prefix.
#[must_use]
pub fn fingerprint_text_str(text: &str, prefix: &str) -> String {
    format!("{prefix}:{}", stable_hash_text(text))
}

/// `fingerprintCanonical(value, prefix = "sha256")`: the canonical JSON is
/// written (and fails) before the prefix is converted.
pub fn fingerprint_canonical(value: &JsValue, prefix: Option<&JsValue>) -> Result<String, Failure> {
    let canonical = canonical_json(value)?;
    let prefix = prefix_text(prefix)?;
    Ok(fingerprint_text_str(&canonical, &prefix))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::value::tjson::{decode_text, encode_to_string};

    fn outcome(result: Result<String, Failure>) -> String {
        match result {
            Ok(text) => text,
            Err(Failure::Engine(error)) => {
                format!("error {}", encode_to_string(&error.to_structured()))
            }
            Err(Failure::Unmodelled(unmodelled)) => format!("unmodelled {}", unmodelled.reason),
        }
    }

    /// stableHash(text) under tsx from `src/audit/fingerprint.ts`.
    #[test]
    fn stable_hash_matches_the_reference() {
        let rows: &[(&str, &str)] = &[
            (
                "",
                "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
            ),
            (
                "abc",
                "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
            ),
            (
                "é😀\u{2028}",
                "d38450f273c4b7e80293d0afdc5564f912cac1025551068a642480a42712e65e",
            ),
            (
                "{\"a\":1}",
                "015abd7f5cc57a2dd94b7590f04ad8084273905ee33ec5cebeae62276a97f862",
            ),
        ];
        for (input, expected) in rows {
            assert_eq!(stable_hash_text(input), *expected, "stableHash({input:?})");
        }
        let error = stable_hash(&JsValue::Number(1.0)).unwrap_err();
        assert_eq!(
            encode_to_string(&error.to_structured()),
            r#"{"code":"ERR_INVALID_INPUT","message":"A fingerprint is taken over a string.","details":{"valueType":"number"}}"#
        );
    }

    /// fingerprintText / fingerprintCanonical under tsx.
    #[test]
    fn fingerprints_match_the_reference() {
        let text = |args: &str| {
            let JsValue::Array(args) = decode_text(args).unwrap() else {
                panic!("an array of arguments")
            };
            outcome(fingerprint_text(&args[0], args.get(1)))
        };
        let canonical = |args: &str| {
            let JsValue::Array(args) = decode_text(args).unwrap() else {
                panic!("an array of arguments")
            };
            outcome(fingerprint_canonical(&args[0], args.get(1)))
        };
        assert_eq!(
            text(r#"["abc"]"#),
            "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            text(r#"["abc",{"$js":"undefined"}]"#),
            "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            text(r#"["abc","x"]"#),
            "x:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            text(r#"["abc",null]"#),
            "null:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            text(r#"["abc",1e21]"#),
            "1e+21:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            text(r#"["abc",[1,[2,3]]]"#),
            "1,2,3:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            text(r#"["abc",{}]"#),
            "[object Object]:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            text(r#"[5]"#),
            r#"error {"code":"ERR_INVALID_INPUT","message":"A fingerprint is taken over a string.","details":{"valueType":"number"}}"#
        );
        assert!(text(r#"[5,{"$js":"symbol"}]"#).starts_with("unmodelled"));
        assert_eq!(
            canonical(r#"[{"a":1}]"#),
            "sha256:015abd7f5cc57a2dd94b7590f04ad8084273905ee33ec5cebeae62276a97f862"
        );
        // fingerprintCanonical(new (class A { x = 1 })()) and of `{ a: 1 }`
        // with a non-enumerable getter `h`, under tsx.
        assert_eq!(
            canonical(r#"[{"$js":"object","tag":"Object","entries":[["x",1]]}]"#),
            "sha256:5041bf1f713df204784353e82f6a4a535931cb64f1f4b4a5aeaffcb720918b22"
        );
        assert_eq!(
            canonical(r#"[{"a":1,"h":{"$js":"accessor","enumerable":false}}]"#),
            "sha256:015abd7f5cc57a2dd94b7590f04ad8084273905ee33ec5cebeae62276a97f862"
        );
        assert!(canonical(r#"[{"a":{"$js":"accessor"}}]"#).starts_with("unmodelled"));
        assert!(text(r#"["abc",{"$js":"symbol","description":"p"}]"#).starts_with("unmodelled"));
        assert_eq!(
            canonical(r#"[{"$js":"NaN"},{"$js":"symbol"}]"#),
            r#"error {"code":"ERR_NON_FINITE_NUMBER","message":"Canonical JSON cannot serialize non-finite numbers.","details":{"value":"NaN"}}"#
        );
    }
}
