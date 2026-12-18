//! The three ops through the wire: positional `args`, a trailing argument not
//! passed, and the answers of `rust/conformance/dispatch.ts` under tsx.

use crate::api::call;

#[test]
fn type_a_takes_observations_then_options() {
    assert_eq!(
        call(
            r#"{"op":"typeAFromRepeatedObservations","args":[[1,"2.5",4],{"decimalPrecision":3}]}"#
        ),
        r#"{"ok":true,"value":{"observations":[1,2.5,4],"canonicalObservations":["1","2.5","4"],"count":3,"mean":2.5,"canonicalMean":"2.5","sampleStandardDeviation":1.5,"standardUncertainty":0.8660254037844387,"degreesOfFreedom":2}}"#
    );
    assert_eq!(
        call(r#"{"op":"typeAFromRepeatedObservations","args":[[1,2],{"$js":"undefined"}]}"#),
        call(r#"{"op":"typeAFromRepeatedObservations","args":[[1,2]]}"#)
    );
    assert_eq!(
        call(r#"{"op":"typeAFromRepeatedObservations"}"#),
        r#"{"ok":false,"error":{"code":"INVALID_INPUT_SHAPE","message":"Type A observations must be an array.","details":{"path":"observations","valueType":"undefined"}}}"#
    );
    assert_eq!(
        call(
            r#"{"op":"typeAFromRepeatedObservations","args":[[1,2,3],{"decimalPrecision":2},"ignored"]}"#
        ),
        call(r#"{"op":"typeAFromRepeatedObservations","args":[[1,2,3],{"decimalPrecision":2}]}"#)
    );
}

#[test]
fn type_b_takes_an_input_then_options() {
    assert_eq!(
        call(
            r#"{"op":"typeBStandardUncertainty","args":[{"distribution":"rectangular","halfWidth":2}]}"#
        ),
        r#"{"ok":true,"value":{"distribution":"rectangular","standardUncertainty":1.1547005383792517,"divisor":1.7320508075688772,"source":"halfWidth"}}"#
    );
    assert_eq!(
        call(r#"{"op":"typeBStandardUncertainty"}"#),
        r#"{"ok":false,"error":{"code":"INVALID_INPUT_SHAPE","message":"Type B uncertainty input must be a plain object.","details":{"path":"typeB","valueType":"undefined"}}}"#
    );
    assert_eq!(
        call(
            r#"{"op":"typeBStandardUncertainty","args":[{"distribution":"custom","halfWidth":1}]}"#
        ),
        r#"{"ok":false,"error":{"code":"INVALID_TYPE_B_CONFIGURATION","message":"Custom Type B uncertainty requires standardUncertainty or an explicit divisor with halfWidth/limits.","details":{"suggestedRemediation":"Provide exactly one documented Type B uncertainty source for the selected distribution.","distribution":"custom"}}}"#
    );
}

#[test]
fn the_distribution_check_quotes_the_path_as_given() {
    assert_eq!(
        call(r#"{"op":"assertSupportedTypeBDistribution","args":["u-shaped"]}"#),
        r#"{"ok":true,"value":"u-shaped"}"#
    );
    let supported = r#""supportedDistributions":["arcsine","custom","normal","rectangular","triangular","u-shaped","uniform"]"#;
    for (args, path) in [
        (r#"["x"]"#, r#""distribution""#),
        (r#"["x",{"$js":"undefined"}]"#, r#""distribution""#),
        (r#"["x","a.b"]"#, r#""a.b""#),
        (r#"["x",5]"#, "5"),
        (r#"["x",null]"#, "null"),
        (r#"["x",{"$js":"NaN"}]"#, r#"{"$js":"NaN"}"#),
    ] {
        assert_eq!(
            call(&format!(
                r#"{{"op":"assertSupportedTypeBDistribution","args":{args}}}"#
            )),
            format!(
                r#"{{"ok":false,"error":{{"code":"INVALID_DISTRIBUTION","message":"Type B distribution is not supported by this package.","details":{{"path":{path},"value":"x",{supported}}}}}}}"#
            )
        );
    }
    assert!(
        call(r#"{"op":"assertSupportedTypeBDistribution"}"#).contains(r#""value":"undefined""#)
    );
}
