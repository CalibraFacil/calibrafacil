use crate::protocol::{
    Bound, Coverage, Decimal, Dof, DofRule, MetaValue, MonteCarlo, Request, Uncertainty,
};

use super::support::{MODEL, accepted, refusal, valid_requests};
use crate::tree::Limit;

fn r(text: &str) -> (String, String) {
    refusal(text)
}

fn expect(text: &str, code: &str, path: &str) {
    assert_eq!(r(text), (code.to_owned(), path.to_owned()), "{text}");
}

fn model(input_members: &str) -> String {
    let coverage = if input_members.contains("coverage") {
        ""
    } else {
        r#","coverageProbability":"0.95","degreesOfFreedomRule":"fractional""#
    };
    format!(r#"{{"op":"model.evaluate","input":{{{input_members}{coverage}}}}}"#)
}

fn model_with_uncertainty(uncertainty: &str) -> String {
    model(&format!(
        r#""formula":"a","quantities":{{"a":{{"estimate":"1","uncertainty":{uncertainty}}}}}"#
    ))
}

fn type_b(uncertainty: &str) -> String {
    format!(r#"{{"op":"uncertainty.typeB","input":{uncertainty}}}"#)
}

#[test]
fn every_operation_has_a_valid_request() {
    for (name, text) in valid_requests() {
        let request = accepted(&text);
        assert_eq!(request.operation().name(), name);
    }
}

#[test]
fn the_model_is_read_into_typed_data() {
    let Request::ModelEvaluate(model) = accepted(MODEL) else {
        panic!("not a model");
    };
    assert_eq!(model.formula, "r * i / (1 + alpha * t)");
    let symbols: Vec<&str> = model.quantities.keys().map(String::as_str).collect();
    assert_eq!(symbols, ["alpha", "i", "r", "t"]);
    assert_eq!(model.options.limits.get(Limit::AstDepth), 128);
    assert_eq!(model.options.limits.get(Limit::AstNodes), 512);
    assert!(model.options.second_order);
    assert_eq!(
        model.options.monte_carlo,
        Some(MonteCarlo::Adaptive {
            significant_digits: 2,
            max_trials: Some(2_000_000),
            seed: Some(u64::MAX),
            coverage_probability: None,
            max_work: None,
        })
    );
    assert!(
        matches!(model.coverage, Coverage::Probability(ref p, _) if p.to_canonical_text() == "0.9545")
    );
    let r = &model.quantities["r"];
    assert_eq!(r.estimate.as_ref().unwrap().to_canonical_text(), "100");
    assert_eq!(
        r.degrees_of_freedom.as_ref().unwrap().canonical_text(),
        "50"
    );
    assert_eq!(r.meta.unit.as_deref(), Some("ohm"));
    assert_eq!(r.meta.certificate_id.as_deref(), Some("C-17"));
    assert_eq!(r.meta.metadata["n"], MetaValue::Text("3".into()));
    assert_eq!(r.meta.metadata["ok"], MetaValue::Bool(true));
    assert_eq!(r.meta.metadata["x"], MetaValue::Null);
    assert!(
        matches!(&r.uncertainty, Uncertainty::Normal { coverage_factor, .. } if coverage_factor.to_canonical_text() == "2")
    );
    let i = &model.quantities["i"];
    assert!(i.estimate.is_none());
    assert!(
        matches!(&i.uncertainty, Uncertainty::TypeA { observations, .. } if observations.len() == 4)
    );
    let t = &model.quantities["t"];
    assert!(matches!(
        &t.uncertainty,
        Uncertainty::Custom {
            bound: Bound::Limits { .. },
            ..
        }
    ));
    assert_eq!(model.relationships.len(), 2);
}

#[test]
fn defaults_are_resolved_when_the_request_is_read() {
    let Request::ModelEvaluate(model) = accepted(&model(
        r#""formula":"a","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":"0.1"}}}"#,
    )) else {
        panic!()
    };
    assert_eq!(
        model.coverage,
        Coverage::Probability(Decimal::from_text("0.95").unwrap(), DofRule::Fractional)
    );
    assert_eq!(
        model.quantities["a"].degrees_of_freedom,
        Some(Dof::Infinite),
        "an absent member is infinite for every source but Type A"
    );
    assert!(model.options.second_order);
    assert_eq!(model.options.monte_carlo, None);
    assert_eq!(model.options.limits.get(Limit::ExpressionLength), 2000);
    assert!(model.relationships.is_empty());
}

#[test]
fn a_member_that_the_schema_does_not_name_is_refused() {
    expect(r#"{"op":"info","input":{}}"#, "ERR_UNKNOWN_FIELD", "input");
    expect(
        r#"{"op":"info","options":{}}"#,
        "ERR_UNKNOWN_FIELD",
        "options",
    );
    expect(
        r#"{"op":"statistics.normalQuantile","options":{},"input":{"cumulativeProbability":"0.5"}}"#,
        "ERR_UNKNOWN_FIELD",
        "options",
    );
    expect(r#"{"op":"info","id":1}"#, "ERR_UNKNOWN_FIELD", "id");
    expect(
        &model(r#""formula":"a","bogus":1"#),
        "ERR_UNKNOWN_FIELD",
        "input.bogus",
    );
    expect(
        &model(r#""formula":"a","quantities":{"a":{"value":"1"}}"#),
        "ERR_UNKNOWN_FIELD",
        "input.quantities.a.value",
    );
    expect(
        &model(r#""formula":"a","quantities":{"a":{"estimate":"1","standardUncertainty":"1"}}"#),
        "ERR_UNKNOWN_FIELD",
        "input.quantities.a.standardUncertainty",
    );
    expect(
        &model_with_uncertainty(r#"{"kind":"standard","standardUncertainty":"1","halfWidth":"1"}"#),
        "ERR_UNKNOWN_FIELD",
        "input.quantities.a.uncertainty.halfWidth",
    );
    expect(
        &model_with_uncertainty(r#"{"kind":"rectangular","standardUncertainty":"1"}"#),
        "ERR_UNKNOWN_FIELD",
        "input.quantities.a.uncertainty.standardUncertainty",
    );
    expect(
        &model_with_uncertainty(r#"{"kind":"rectangular","halfWidth":"1","divisor":"2"}"#),
        "ERR_UNKNOWN_FIELD",
        "input.quantities.a.uncertainty.divisor",
    );
    expect(
        &model_with_uncertainty(
            r#"{"kind":"standard","distribution":"normal","standardUncertainty":"1"}"#,
        ),
        "ERR_UNKNOWN_FIELD",
        "input.quantities.a.uncertainty.distribution",
    );
    expect(
        &model(r#""formula":"a","options":{}"#),
        "ERR_UNKNOWN_FIELD",
        "input.options",
    );
}

#[test]
fn the_names_of_0_7_0_are_gone() {
    expect(
        &model(r#""formula":"a","quantities":{},"correlations":[]"#),
        "ERR_TOO_FEW_ITEMS",
        "input.quantities",
    );
    let relationship = |entry: &str| {
        model(&format!(
            r#""formula":"a+b","quantities":{{"a":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":1}}}},"b":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":1}}}}}},"relationships":[{entry}]"#
        ))
    };
    expect(
        &relationship(r#"{"kind":"correlation","symbols":["a","b"],"value":0.5}"#),
        "ERR_UNKNOWN_FIELD",
        "input.relationships[0].symbols",
    );
    expect(
        &relationship(r#"{"kind":"correlation","between":["a","b"],"coefficient":0.5}"#),
        "ERR_UNKNOWN_FIELD",
        "input.relationships[0].coefficient",
    );
    expect(
        &relationship(r#"["a","b",0.5]"#),
        "ERR_WRONG_TYPE",
        "input.relationships[0]",
    );
    expect(
        &model(
            r#""formula":"a","coverageProbability":0.95,"degreesOfFreedomRule":"fractional","correlatedDegreesOfFreedom":"diagonal""#,
        ),
        "ERR_UNKNOWN_FIELD",
        "input.correlatedDegreesOfFreedom",
    );
    expect(
        r#"{"op":"formula.check","options":{"numericMode":"number"},"input":{"formula":"x"}}"#,
        "ERR_UNKNOWN_FIELD",
        "options.numericMode",
    );
    expect(
        r#"{"op":"formula.check","options":{"formulaLimits":{"decimalPrecision":16}},"input":{"formula":"x"}}"#,
        "ERR_UNKNOWN_FIELD",
        "options.formulaLimits.decimalPrecision",
    );
}

#[test]
fn the_operation() {
    expect(r#"{"input":{}}"#, "ERR_MISSING_FIELD", "op");
    expect(r#"{}"#, "ERR_MISSING_FIELD", "op");
    expect(r#"{"op":"nope"}"#, "ERR_UNKNOWN_OPERATION", "op");
    expect(r#"{"op":"INFO"}"#, "ERR_UNKNOWN_OPERATION", "op");
    expect(r#"{"op":3}"#, "ERR_WRONG_TYPE", "op");
    expect(r#"{"op":null}"#, "ERR_WRONG_TYPE", "op");
    expect(r#"{"op":""}"#, "ERR_UNKNOWN_OPERATION", "op");
    let long = "x".repeat(65);
    expect(
        &format!(r#"{{"op":"{long}"}}"#),
        "ERR_STRING_TOO_LONG",
        "op",
    );
    let error = crate::protocol::decode_request(br#"{"op":"nope"}"#).unwrap_err();
    assert_eq!(error.params.get_text("value"), Some("nope"));
    assert!(
        matches!(error.params.get("allowed"), Some(crate::protocol::Param::List(items)) if items.len() == crate::protocol::Operation::ALL.len())
    );
    assert!(
        accepted(r#"{"input":{"observations":[1,2]},"op":"uncertainty.typeA"}"#)
            .operation()
            .name()
            == "uncertainty.typeA"
    );
}

#[test]
fn tagged_objects() {
    expect(
        &type_b(r#"{"standardUncertainty":1}"#),
        "ERR_MISSING_FIELD",
        "input.kind",
    );
    expect(&type_b(r#"{}"#), "ERR_MISSING_FIELD", "input.kind");
    expect(
        &type_b(r#"{"kind":"nope"}"#),
        "ERR_UNKNOWN_VARIANT",
        "input.kind",
    );
    expect(
        &type_b(r#"{"kind":"typeA","observations":[1,2]}"#),
        "ERR_UNKNOWN_VARIANT",
        "input.kind",
    );
    expect(
        &type_b(r#"{"kind":"Standard"}"#),
        "ERR_UNKNOWN_VARIANT",
        "input.kind",
    );
    expect(&type_b(r#"{"kind":1}"#), "ERR_WRONG_TYPE", "input.kind");
    expect(&type_b(r#"{"kind":null}"#), "ERR_WRONG_TYPE", "input.kind");
    expect(&type_b(r#"[1]"#), "ERR_WRONG_TYPE", "input");
    for order in [
        r#"{"kind":"rectangular","halfWidth":"1"}"#,
        r#"{"halfWidth":"1","kind":"rectangular"}"#,
    ] {
        assert!(matches!(
            accepted(&type_b(order)),
            Request::UncertaintyTypeB(b) if matches!(b.uncertainty, Uncertainty::Rectangular(Bound::HalfWidth(_)))
        ));
    }
    let kinds = [
        (
            r#"{"kind":"standard","standardUncertainty":"0.1"}"#,
            "standard",
        ),
        (
            r#"{"kind":"normal","expandedUncertainty":"0.1","coverageFactor":"2"}"#,
            "normal",
        ),
        (r#"{"kind":"rectangular","halfWidth":"0.1"}"#, "rectangular"),
        (r#"{"kind":"triangular","halfWidth":"0.1"}"#, "triangular"),
        (r#"{"kind":"uShaped","halfWidth":"0.1"}"#, "uShaped"),
        (
            r#"{"kind":"custom","halfWidth":"0.1","divisor":"1.5"}"#,
            "custom",
        ),
    ];
    for (text, name) in kinds {
        let Request::UncertaintyTypeB(b) = accepted(&type_b(text)) else {
            panic!()
        };
        assert_eq!(b.uncertainty.kind().name(), name);
    }
}

#[test]
fn an_invalid_tag_hides_the_members_before_it() {
    expect(
        &type_b(r#"{"bogus":1,"kind":"nope"}"#),
        "ERR_UNKNOWN_VARIANT",
        "input.kind",
    );
    expect(
        &type_b(r#"{"halfWidth":{},"kind":"nope"}"#),
        "ERR_UNKNOWN_VARIANT",
        "input.kind",
    );
    expect(
        &type_b(r#"{"bogus":1,"kind":"standard","standardUncertainty":1}"#),
        "ERR_UNKNOWN_FIELD",
        "input.bogus",
    );
    expect(
        &type_b(r#"{"standardUncertainty":"x","kind":"standard"}"#),
        "ERR_INVALID_NUMBER",
        "input.standardUncertainty",
    );
    expect(
        &type_b(r#"{"standardUncertainty":1,"kind":"standard","kind":"standard"}"#),
        "ERR_DUPLICATE_KEY",
        "input.kind",
    );
    expect(
        &type_b(r#"{"z":[1,2,3,],"kind":"standard"}"#),
        "ERR_JSON_SYNTAX",
        "input.z",
    );
}

#[test]
fn bounds() {
    expect(
        &type_b(r#"{"kind":"rectangular"}"#),
        "ERR_MISSING_ONE_OF",
        "input",
    );
    expect(
        &type_b(r#"{"kind":"rectangular","halfWidth":1,"limits":{"lower":0,"upper":1}}"#),
        "ERR_EXCLUSIVE_FIELDS",
        "input.limits",
    );
    expect(
        &type_b(r#"{"kind":"rectangular","limits":{"lower":0,"upper":1},"halfWidth":1}"#),
        "ERR_EXCLUSIVE_FIELDS",
        "input.halfWidth",
    );
    expect(
        &type_b(r#"{"kind":"rectangular","limits":{"lower":0}}"#),
        "ERR_MISSING_FIELD",
        "input.limits.upper",
    );
    expect(
        &type_b(r#"{"kind":"rectangular","limits":{}}"#),
        "ERR_MISSING_FIELD",
        "input.limits.lower",
    );
    expect(
        &type_b(r#"{"kind":"rectangular","limits":{"lower":2,"upper":1}}"#),
        "ERR_INVALID_LIMITS",
        "input.limits",
    );
    expect(
        &type_b(r#"{"kind":"rectangular","limits":{"lower":"-1e-30","upper":"-2e-30"}}"#),
        "ERR_INVALID_LIMITS",
        "input.limits",
    );
    assert!(crate::protocol::decode_request(br#"{"op":"uncertainty.typeB","input":{"kind":"rectangular","limits":{"lower":"1.0","upper":1}}}"#).is_ok());
    expect(
        &type_b(r#"{"kind":"rectangular","halfWidth":-1}"#),
        "ERR_NEGATIVE_VALUE",
        "input.halfWidth",
    );
    expect(
        &type_b(r#"{"kind":"custom","halfWidth":1}"#),
        "ERR_MISSING_FIELD",
        "input.divisor",
    );
    expect(
        &type_b(r#"{"kind":"custom","divisor":1}"#),
        "ERR_MISSING_ONE_OF",
        "input",
    );
    expect(
        &type_b(r#"{"kind":"custom","halfWidth":1,"divisor":0}"#),
        "ERR_NOT_POSITIVE",
        "input.divisor",
    );
    expect(
        &type_b(r#"{"kind":"normal","expandedUncertainty":1}"#),
        "ERR_MISSING_FIELD",
        "input.coverageFactor",
    );
    expect(
        &type_b(r#"{"kind":"normal","coverageFactor":0,"expandedUncertainty":1}"#),
        "ERR_NOT_POSITIVE",
        "input.coverageFactor",
    );
    expect(
        &type_b(r#"{"kind":"normal","coverageFactor":2,"expandedUncertainty":-1}"#),
        "ERR_NEGATIVE_VALUE",
        "input.expandedUncertainty",
    );
    expect(
        &type_b(r#"{"kind":"standard"}"#),
        "ERR_MISSING_ONE_OF",
        "input",
    );
    expect(
        &type_b(r#"{"kind":"standard","standardUncertainty":"-0.1"}"#),
        "ERR_NEGATIVE_VALUE",
        "input.standardUncertainty",
    );
    assert!(
        crate::protocol::decode_request(
            br#"{"op":"uncertainty.typeB","input":{"kind":"standard","standardUncertainty":"-0"}}"#
        )
        .is_ok()
    );
}

#[test]
fn observations() {
    let series = |count: usize| {
        let items: Vec<&str> = vec!["1.5"; count];
        format!(
            r#"{{"op":"uncertainty.typeA","input":{{"observations":[{}]}}}}"#,
            items.join(",")
        )
    };
    expect(&series(0), "ERR_TOO_FEW_ITEMS", "input.observations");
    expect(&series(1), "ERR_TOO_FEW_ITEMS", "input.observations");
    assert!(crate::protocol::decode_request(series(2).as_bytes()).is_ok());
    assert!(crate::protocol::decode_request(series(10_000).as_bytes()).is_ok());
    expect(
        &series(10_001),
        "ERR_COLLECTION_TOO_LARGE",
        "input.observations[10000]",
    );
    expect(
        r#"{"op":"uncertainty.typeA","input":{}}"#,
        "ERR_MISSING_FIELD",
        "input.observations",
    );
    expect(
        r#"{"op":"uncertainty.typeA","input":{"observations":[1,"x"]}}"#,
        "ERR_INVALID_NUMBER",
        "input.observations[1]",
    );
    expect(
        r#"{"op":"uncertainty.typeA","input":{"observations":{"a":1}}}"#,
        "ERR_WRONG_TYPE",
        "input.observations",
    );
    expect(
        r#"{"op":"uncertainty.typeA","input":{"observations":[1,null]}}"#,
        "ERR_WRONG_TYPE",
        "input.observations[1]",
    );
    expect(
        r#"{"op":"uncertainty.typeA","input":{"observations":[1,2],"estimate":1}}"#,
        "ERR_UNKNOWN_FIELD",
        "input.estimate",
    );
}

#[test]
fn the_observations_of_a_request_share_one_cap() {
    let series = |count: usize| {
        let items: Vec<&str> = vec!["1"; count];
        format!(r#"{{"kind":"typeA","observations":[{}]}}"#, items.join(","))
    };
    let quantities = |series_count: usize, last: usize| {
        let mut parts = Vec::new();
        for index in 0..series_count {
            parts.push(format!(
                r#""q{index}":{{"uncertainty":{}}}"#,
                series(10_000)
            ));
        }
        parts.push(format!(r#""last":{{"uncertainty":{}}}"#, series(last)));
        model(&format!(
            r#""formula":"a","quantities":{{{}}}"#,
            parts.join(",")
        ))
    };
    assert!(crate::protocol::decode_request(quantities(9, 10_000).as_bytes()).is_ok());
    expect(
        &quantities(10, 2),
        "ERR_COLLECTION_TOO_LARGE",
        "input.quantities.last.uncertainty.observations[0]",
    );
    let error = crate::protocol::decode_request(quantities(10, 2).as_bytes()).unwrap_err();
    assert_eq!(error.params.get_text("scope"), Some("request"));
    assert_eq!(error.params.get_text("maximum"), Some("100000"));
}

#[test]
fn quantities() {
    let quantity = r#"{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}"#;
    let many = |count: usize| {
        let parts: Vec<String> = (0..count)
            .map(|index| format!(r#""q{index}":{quantity}"#))
            .collect();
        model(&format!(
            r#""formula":"a","quantities":{{{}}}"#,
            parts.join(",")
        ))
    };
    assert!(crate::protocol::decode_request(many(256).as_bytes()).is_ok());
    expect(
        &many(257),
        "ERR_COLLECTION_TOO_LARGE",
        "input.quantities.q256",
    );
    expect(
        &model(r#""formula":"a","quantities":{}"#),
        "ERR_TOO_FEW_ITEMS",
        "input.quantities",
    );
    expect(
        &model(r#""formula":"a","quantities":[]"#),
        "ERR_WRONG_TYPE",
        "input.quantities",
    );
    for bad in ["1x", "a-b", "a b", "\u{e9}", "", "a.b"] {
        let text = model(&format!(
            r#""formula":"a","quantities":{{"{bad}":{quantity}}}"#
        ));
        let (code, _) = r(&text);
        assert_eq!(code, "ERR_INVALID_IDENTIFIER", "{bad:?}");
    }
    for good in ["a", "_", "_1", "A_b9", "x_y_z"] {
        let text = model(&format!(
            r#""formula":"a","quantities":{{"{good}":{quantity}}}"#
        ));
        assert!(
            crate::protocol::decode_request(text.as_bytes()).is_ok(),
            "{good}"
        );
    }
    expect(
        &model(&format!(
            r#""formula":"a","quantities":{{"a":{quantity},"a":{quantity}}}"#
        )),
        "ERR_DUPLICATE_KEY",
        "input.quantities.a",
    );
    expect(
        &model(r#""formula":"a","quantities":{"a":{"estimate":1}}"#),
        "ERR_MISSING_FIELD",
        "input.quantities.a.uncertainty",
    );
    expect(
        &model(
            r#""formula":"a","quantities":{"a":{"uncertainty":{"kind":"standard","standardUncertainty":1}}}"#,
        ),
        "ERR_MISSING_FIELD",
        "input.quantities.a.estimate",
    );
    expect(
        &model(r#""formula":"a","quantities":{"a":{}}"#),
        "ERR_MISSING_FIELD",
        "input.quantities.a.estimate",
    );
    expect(
        &model(
            r#""formula":"a","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1},"degreesOfFreedom":0}}"#,
        ),
        "ERR_NOT_POSITIVE",
        "input.quantities.a.degreesOfFreedom",
    );
    expect(
        &model(
            r#""formula":"a","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1},"degreesOfFreedom":"infinity"}}"#,
        ),
        "ERR_INVALID_NUMBER",
        "input.quantities.a.degreesOfFreedom",
    );
    expect(
        &model(
            r#""formula":"a","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1},"sensitivity":null}}"#,
        ),
        "ERR_WRONG_TYPE",
        "input.quantities.a.sensitivity",
    );
}

#[test]
fn metadata_is_flat_and_bounded() {
    let with = |metadata: &str| {
        model(&format!(
            r#""formula":"a","quantities":{{"a":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":1}},"metadata":{metadata}}}}}"#
        ))
    };
    expect(
        &with(r#"{"k":{"n":1}}"#),
        "ERR_WRONG_TYPE",
        "input.quantities.a.metadata.k",
    );
    expect(
        &with(r#"{"k":[1]}"#),
        "ERR_WRONG_TYPE",
        "input.quantities.a.metadata.k",
    );
    expect(
        &with(r#"{"a.b":[1]}"#),
        "ERR_WRONG_TYPE",
        r#"input.quantities.a.metadata["a.b"]"#,
    );
    expect(
        &with(r#"{"k":"1","k":"2"}"#),
        "ERR_DUPLICATE_KEY",
        "input.quantities.a.metadata.k",
    );
    expect(
        &with(r#"[]"#),
        "ERR_WRONG_TYPE",
        "input.quantities.a.metadata",
    );
    let many = |count: usize| {
        let parts: Vec<String> = (0..count)
            .map(|index| format!(r#""k{index}":"{index}""#))
            .collect();
        with(&format!("{{{}}}", parts.join(",")))
    };
    assert!(crate::protocol::decode_request(many(32).as_bytes()).is_ok());
    expect(
        &many(33),
        "ERR_COLLECTION_TOO_LARGE",
        "input.quantities.a.metadata.k32",
    );
    let Request::ModelEvaluate(parsed) = accepted(&with(
        r#"{"s":"1.50","t":true,"z":null,"big":"12345678901234567890123"}"#,
    )) else {
        panic!()
    };
    let meta = &parsed.quantities["a"].meta.metadata;
    assert_eq!(meta["s"], MetaValue::Text("1.50".into()));
    assert_eq!(meta["t"], MetaValue::Bool(true));
    assert_eq!(meta["z"], MetaValue::Null);
    assert_eq!(
        meta["big"],
        MetaValue::Text("12345678901234567890123".into())
    );
    // A metadata value is a string, a boolean or null: a number, whatever
    // its token, is a wrong type (no client can be sure to read `1e400` or
    // `12345678901234567890123` back as written, and no response holds a
    // JSON number), and a token that is not a number is a syntax error.
    for number in ["1.50", "12345678901234567890123", "1E+2", "-0", "1e400"] {
        let (code, path) = refusal(&with(&format!(r#"{{"n":{number}}}"#)));
        assert_eq!(
            (code.as_str(), path.as_str()),
            ("ERR_WRONG_TYPE", "input.quantities.a.metadata.n"),
            "{number}"
        );
    }
    expect(
        &with(r#"{"n":-}"#),
        "ERR_JSON_SYNTAX",
        "input.quantities.a.metadata.n",
    );
    let long_text = format!(r#"{{"k":"{}"}}"#, "x".repeat(4097));
    expect(
        &with(&long_text),
        "ERR_STRING_TOO_LONG",
        "input.quantities.a.metadata.k",
    );
    let notes = |len: usize| {
        model(&format!(
            r#""formula":"a","quantities":{{"a":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":1}},"notes":"{}"}}}}"#,
            "n".repeat(len)
        ))
    };
    assert!(crate::protocol::decode_request(notes(4096).as_bytes()).is_ok());
    expect(
        &notes(4097),
        "ERR_STRING_TOO_LONG",
        "input.quantities.a.notes",
    );
    let unit = model(&format!(
        r#""formula":"a","quantities":{{"a":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":1}},"unit":"{}"}}}}"#,
        "u".repeat(257)
    ));
    expect(&unit, "ERR_STRING_TOO_LONG", "input.quantities.a.unit");
}

#[test]
fn relationships() {
    let two = |entries: &str| {
        model(&format!(
            r#""formula":"a+b","quantities":{{"a":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":1}}}},"b":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":1}}}}}},"relationships":{entries}"#
        ))
    };
    let entry = |kind: &str, between: &str, value: &str| {
        format!(r#"{{"kind":"{kind}","between":{between},"value":{value}}}"#)
    };
    assert!(
        crate::protocol::decode_request(
            two(&format!(
                "[{}]",
                entry("correlation", r#"["a","b"]"#, "0.5")
            ))
            .as_bytes()
        )
        .is_ok()
    );
    expect(
        &two(&format!(
            "[{}]",
            entry("correlation", r#"["a","c"]"#, "0.5")
        )),
        "ERR_UNKNOWN_SYMBOL",
        "input.relationships[0].between[1]",
    );
    expect(
        &two(&format!(
            "[{}]",
            entry("correlation", r#"["z","b"]"#, "0.5")
        )),
        "ERR_UNKNOWN_SYMBOL",
        "input.relationships[0].between[0]",
    );
    expect(
        &two(&format!(
            "[{}]",
            entry("correlation", r#"["a","a"]"#, "0.5")
        )),
        "ERR_SELF_RELATIONSHIP",
        "input.relationships[0].between",
    );
    expect(
        &two(&format!(
            "[{},{}]",
            entry("correlation", r#"["a","b"]"#, "0.5"),
            entry("covariance", r#"["b","a"]"#, "0.1")
        )),
        "ERR_DUPLICATE_RELATIONSHIP",
        "input.relationships[1]",
    );
    expect(
        &two(&format!(
            "[{}]",
            entry("correlation", r#"["a","b"]"#, "1.5")
        )),
        "ERR_INVALID_CORRELATION",
        "input.relationships[0].value",
    );
    expect(
        &two(&format!(
            "[{}]",
            entry("correlation", r#"["a","b"]"#, "-1.0000000001")
        )),
        "ERR_INVALID_CORRELATION",
        "input.relationships[0].value",
    );
    assert!(
        crate::protocol::decode_request(
            two(&format!(
                "[{}]",
                entry("correlation", r#"["a","b"]"#, "-1.0")
            ))
            .as_bytes()
        )
        .is_ok()
    );
    assert!(
        crate::protocol::decode_request(
            two(&format!(
                "[{}]",
                entry("covariance", r#"["a","b"]"#, "1.5e30")
            ))
            .as_bytes()
        )
        .is_ok()
    );
    expect(
        &two(&format!("[{}]", entry("pearson", r#"["a","b"]"#, "0.5"))),
        "ERR_UNKNOWN_VARIANT",
        "input.relationships[0].kind",
    );
    expect(
        &two(&format!(
            "[{}]",
            entry("correlation", r#"["a","b","a"]"#, "0.5")
        )),
        "ERR_COLLECTION_TOO_LARGE",
        "input.relationships[0].between[2]",
    );
    expect(
        &two(&format!("[{}]", entry("correlation", r#"["a"]"#, "0.5"))),
        "ERR_TOO_FEW_ITEMS",
        "input.relationships[0].between",
    );
    expect(
        &two(&format!("[{}]", entry("correlation", r#"[]"#, "0.5"))),
        "ERR_TOO_FEW_ITEMS",
        "input.relationships[0].between",
    );
    expect(
        &two(r#"[{"between":["a","b"],"value":0.5}]"#),
        "ERR_MISSING_FIELD",
        "input.relationships[0].kind",
    );
    expect(
        &two(r#"[{"kind":"correlation","value":0.5}]"#),
        "ERR_MISSING_FIELD",
        "input.relationships[0].between",
    );
    expect(
        &two(r#"[{"kind":"correlation","between":["a","b"]}]"#),
        "ERR_MISSING_FIELD",
        "input.relationships[0].value",
    );
    expect(
        &two(r#"{"a":{"b":0.5}}"#),
        "ERR_WRONG_TYPE",
        "input.relationships",
    );
    expect(
        &two(r#"[["a","b",0.5]]"#),
        "ERR_WRONG_TYPE",
        "input.relationships[0]",
    );
    expect(
        &two(r#"[{"kind":"correlation","between":["a","1b"],"value":0.5}]"#),
        "ERR_INVALID_IDENTIFIER",
        "input.relationships[0].between[1]",
    );
    let before = model(
        r#""formula":"a+b","relationships":[{"kind":"correlation","between":["a","b"],"value":0.5}],"quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}},"b":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}}"#,
    );
    assert!(crate::protocol::decode_request(before.as_bytes()).is_ok());
    let missing = model(
        r#""formula":"a+b","relationships":[{"kind":"correlation","between":["a","q"],"value":0.5}],"quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}}"#,
    );
    expect(
        &missing,
        "ERR_UNKNOWN_SYMBOL",
        "input.relationships[0].between[1]",
    );
}

#[test]
fn coverage() {
    let q = r#""formula":"a","quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}}"#;
    let with = |extra: &str| model(&format!("{q},{extra}"));
    assert!(matches!(
        accepted(&with(r#""coverageFactor":2"#)),
        Request::ModelEvaluate(m) if matches!(m.coverage, Coverage::Factor(_))
    ));
    expect(
        &with(
            r#""coverageProbability":0.95,"degreesOfFreedomRule":"fractional","coverageFactor":2"#,
        ),
        "ERR_EXCLUSIVE_FIELDS",
        "input.coverageFactor",
    );
    expect(
        &with(
            r#""coverageFactor":2,"coverageProbability":0.95,"degreesOfFreedomRule":"fractional""#,
        ),
        "ERR_EXCLUSIVE_FIELDS",
        "input.coverageProbability",
    );
    for bad in ["0", "1", "1.5", "-0.5", "0.0"] {
        expect(
            &with(&format!(
                r#""coverageProbability":{bad},"degreesOfFreedomRule":"fractional""#
            )),
            "ERR_INVALID_PROBABILITY",
            "input.coverageProbability",
        );
    }
    expect(
        &with(r#""coverageFactor":0"#),
        "ERR_NOT_POSITIVE",
        "input.coverageFactor",
    );
    expect(
        &with(r#""coverageFactor":-2"#),
        "ERR_NOT_POSITIVE",
        "input.coverageFactor",
    );
    expect(
        &with(r#""allowNonSmoothWithExplicitSensitivities":true"#),
        "ERR_UNKNOWN_FIELD",
        "input.allowNonSmoothWithExplicitSensitivities",
    );
    let neither = format!(r#"{{"op":"model.evaluate","input":{{{q}}}}}"#);
    expect(&neither, "ERR_MISSING_ONE_OF", "input");
    let error = crate::protocol::decode_request(neither.as_bytes()).unwrap_err();
    assert!(
        matches!(error.params.get("fields"), Some(crate::protocol::Param::List(items)) if items == &["coverageProbability", "coverageFactor"])
    );
    expect(
        r#"{"op":"model.evaluate","input":{"quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}}}}"#,
        "ERR_MISSING_FIELD",
        "input.formula",
    );
}

#[test]
fn degrees_of_freedom_are_a_positive_number_or_the_text_infinity() {
    let with = |dof: &str, uncertainty: &str| {
        model(&format!(
            r#""formula":"a","quantities":{{"a":{{"estimate":1,"uncertainty":{uncertainty},"degreesOfFreedom":{dof}}}}}"#
        ))
    };
    let standard = r#"{"kind":"standard","standardUncertainty":1}"#;
    let type_a = r#"{"kind":"typeA","observations":[1,2,3]}"#;
    for dof in [r#""Infinity""#, "7", r#""7.5""#] {
        for source in [standard, type_a] {
            assert!(
                crate::protocol::decode_request(with(dof, source).as_bytes()).is_ok(),
                "{dof}"
            );
        }
    }
    for bad in [
        r#""infinity""#,
        r#""INF""#,
        r#""Inf""#,
        r#""+Infinity""#,
        r#""-Infinity""#,
        "0",
        "-1",
        "null",
        "true",
    ] {
        let (code, path) = r(&with(bad, standard));
        assert!(
            matches!(
                code.as_str(),
                "ERR_INVALID_NUMBER" | "ERR_NOT_POSITIVE" | "ERR_WRONG_TYPE"
            ),
            "{bad}: {code}"
        );
        assert_eq!(path, "input.quantities.a.degreesOfFreedom");
    }
    let Request::ModelEvaluate(parsed) = accepted(&with(r#""Infinity""#, type_a)) else {
        panic!()
    };
    assert_eq!(
        parsed.quantities["a"].degrees_of_freedom,
        Some(Dof::Infinite)
    );
    let Request::ModelEvaluate(parsed) = accepted(&model(
        r#""formula":"a","quantities":{"a":{"uncertainty":{"kind":"typeA","observations":[1,2,3]}}}"#,
    )) else {
        panic!()
    };
    // The default is resolved by the reader (PROTOCOL 1): n − 1, the same
    // input as a request that writes it out.
    assert_eq!(
        parsed.quantities["a"]
            .degrees_of_freedom
            .as_ref()
            .map(Dof::canonical_text),
        Some("2".to_owned())
    );
    for (op, field) in [
        (
            "statistics.coverageFactor",
            r#""coverageProbability":0.5,"degreesOfFreedomRule":"fractional","degreesOfFreedom":"Infinity""#,
        ),
        (
            "statistics.studentTQuantile",
            r#""cumulativeProbability":0.5,"degreesOfFreedom":"Infinity""#,
        ),
        (
            "statistics.studentTCdf",
            r#""t":1,"degreesOfFreedom":"Infinity""#,
        ),
    ] {
        let text = format!(r#"{{"op":"{op}","input":{{{field}}}}}"#);
        assert!(
            crate::protocol::decode_request(text.as_bytes()).is_ok(),
            "{op}"
        );
    }
    let welch = r#"{"op":"statistics.welchSatterthwaite","input":{"terms":{"x":{"scaledUncertainty":1,"degreesOfFreedom":"Infinity"},"y":{"scaledUncertainty":1}}}}"#;
    let Request::StatisticsWelchSatterthwaite(w) = accepted(welch) else {
        panic!()
    };
    assert_eq!(
        w.terms["x"].degrees_of_freedom,
        w.terms["y"].degrees_of_freedom
    );
}

#[test]
fn options() {
    let check = |options: &str| {
        format!(r#"{{"op":"formula.check","options":{options},"input":{{"formula":"x"}}}}"#)
    };
    let limits = |member: &str| check(&format!(r#"{{"formulaLimits":{{{member}}}}}"#));
    for (name, ok, bad) in [
        ("maxExpressionLength", "20000", "20001"),
        ("maxAstDepth", "512", "513"),
        ("maxAstNodes", "10000", "10001"),
        ("maxIdentifierLength", "256", "257"),
        ("maxNumberLiteralLength", "512", "513"),
        ("maxSignificantDigits", "512", "513"),
        ("maxExponentMagnitude", "4931", "4932"),
    ] {
        assert!(
            crate::protocol::decode_request(limits(&format!(r#""{name}":{ok}"#)).as_bytes())
                .is_ok(),
            "{name}"
        );
        expect(
            &limits(&format!(r#""{name}":{bad}"#)),
            "ERR_OUT_OF_RANGE",
            &format!("options.formulaLimits.{name}"),
        );
        expect(
            &limits(&format!(r#""{name}":-1"#)),
            "ERR_OUT_OF_RANGE",
            &format!("options.formulaLimits.{name}"),
        );
    }
    expect(
        &limits(r#""maxAstNodes":0"#),
        "ERR_OUT_OF_RANGE",
        "options.formulaLimits.maxAstNodes",
    );
    assert!(
        crate::protocol::decode_request(limits(r#""maxExponentMagnitude":0"#).as_bytes()).is_ok()
    );
    assert!(crate::protocol::decode_request(limits(r#""maxAstNodes":"64""#).as_bytes()).is_ok());
    assert!(crate::protocol::decode_request(limits(r#""maxAstNodes":6.4e1"#).as_bytes()).is_ok());
    expect(
        &limits(r#""maxAstNodes":64.5"#),
        "ERR_NOT_AN_INTEGER",
        "options.formulaLimits.maxAstNodes",
    );
    expect(
        &limits(r#""maxAstNodes":"many""#),
        "ERR_INVALID_NUMBER",
        "options.formulaLimits.maxAstNodes",
    );
    expect(
        &limits(r#""maxAstNodes":99999999999999999999999"#),
        "ERR_OUT_OF_RANGE",
        "options.formulaLimits.maxAstNodes",
    );
    expect(
        &check(r#"{"formulaLimits":[]}"#),
        "ERR_WRONG_TYPE",
        "options.formulaLimits",
    );
    expect(&check(r#"[]"#), "ERR_WRONG_TYPE", "options");
    let Request::FormulaCheck(parsed) =
        accepted(&limits(r#""maxAstNodes":64,"maxExponentMagnitude":30"#))
    else {
        panic!()
    };
    assert_eq!(parsed.limits.get(Limit::AstNodes), 64);
    assert_eq!(parsed.limits.get(Limit::ExponentMagnitude), 30);
    assert_eq!(parsed.limits.get(Limit::AstDepth), 256);
}

#[test]
fn monte_carlo_options() {
    let with = |monte_carlo: &str| {
        format!(
            r#"{{"op":"model.evaluate","options":{{"monteCarlo":{monte_carlo}}},"input":{{"formula":"a","coverageProbability":0.95,"degreesOfFreedomRule":"fractional","quantities":{{"a":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":1}}}}}}}}}}"#
        )
    };
    let Request::ModelEvaluate(fixed) = accepted(&with(r#"{"kind":"fixed","trials":1000000}"#))
    else {
        panic!()
    };
    assert_eq!(
        fixed.options.monte_carlo,
        Some(MonteCarlo::Fixed {
            trials: 1_000_000,
            seed: None,
            coverage_probability: None,
            max_work: None,
        })
    );
    let Request::ModelEvaluate(adaptive) =
        accepted(&with(r#"{"kind":"adaptive","significantDigits":1}"#))
    else {
        panic!()
    };
    assert_eq!(
        adaptive.options.monte_carlo,
        Some(MonteCarlo::Adaptive {
            significant_digits: 1,
            max_trials: None,
            seed: None,
            coverage_probability: None,
            max_work: None,
        })
    );
    expect(
        &with(r#"{"kind":"fixed"}"#),
        "ERR_MISSING_FIELD",
        "options.monteCarlo.trials",
    );
    expect(
        &with(r#"{"kind":"fixed","trials":999}"#),
        "ERR_OUT_OF_RANGE",
        "options.monteCarlo.trials",
    );
    expect(
        &with(r#"{"kind":"fixed","trials":10000001}"#),
        "ERR_OUT_OF_RANGE",
        "options.monteCarlo.trials",
    );
    expect(
        &with(r#"{"kind":"fixed","trials":1000,"seed":-1}"#),
        "ERR_OUT_OF_RANGE",
        "options.monteCarlo.seed",
    );
    expect(
        &with(r#"{"kind":"fixed","trials":1000,"seed":18446744073709551616}"#),
        "ERR_OUT_OF_RANGE",
        "options.monteCarlo.seed",
    );
    expect(
        &with(r#"{"kind":"fixed","trials":1000,"seed":1.5}"#),
        "ERR_NOT_AN_INTEGER",
        "options.monteCarlo.seed",
    );
    expect(
        &with(r#"{"kind":"fixed","trials":1000,"maxTrials":2000}"#),
        "ERR_UNKNOWN_FIELD",
        "options.monteCarlo.maxTrials",
    );
    expect(
        &with(r#"{"kind":"adaptive","trials":1000}"#),
        "ERR_UNKNOWN_FIELD",
        "options.monteCarlo.trials",
    );
    expect(
        &with(r#"{"kind":"adaptive"}"#),
        "ERR_MISSING_FIELD",
        "options.monteCarlo.significantDigits",
    );
    expect(
        &with(r#"{"kind":"adaptive","significantDigits":5}"#),
        "ERR_OUT_OF_RANGE",
        "options.monteCarlo.significantDigits",
    );
    expect(
        &with(r#"{"kind":"adaptive","significantDigits":0}"#),
        "ERR_OUT_OF_RANGE",
        "options.monteCarlo.significantDigits",
    );
    expect(
        &with(r#"{"kind":"sobol"}"#),
        "ERR_UNKNOWN_VARIANT",
        "options.monteCarlo.kind",
    );
    expect(
        &with(r#"{"trials":1000}"#),
        "ERR_MISSING_FIELD",
        "options.monteCarlo.kind",
    );
    expect(&with(r#"true"#), "ERR_WRONG_TYPE", "options.monteCarlo");
    let seeds = with(r#"{"kind":"fixed","trials":1000,"seed":"007"}"#);
    expect(&seeds, "ERR_INVALID_NUMBER", "options.monteCarlo.seed");
    let ok = with(r#"{"kind":"fixed","trials":1000,"seed":"18446744073709551615"}"#);
    let Request::ModelEvaluate(parsed) = accepted(&ok) else {
        panic!()
    };
    assert_eq!(
        parsed.options.monte_carlo,
        Some(MonteCarlo::Fixed {
            trials: 1000,
            seed: Some(u64::MAX),
            coverage_probability: None,
            max_work: None,
        })
    );
    let off = r#"{"op":"model.evaluate","options":{"secondOrder":false},"input":{"formula":"a","coverageFactor":2,"quantities":{"a":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1}}}}}"#;
    let Request::ModelEvaluate(parsed) = accepted(off) else {
        panic!()
    };
    assert!(!parsed.options.second_order);
}

#[test]
fn formula_operations() {
    expect(
        r#"{"op":"formula.check","input":{}}"#,
        "ERR_MISSING_FIELD",
        "input.formula",
    );
    expect(r#"{"op":"formula.check"}"#, "ERR_MISSING_FIELD", "input");
    expect(
        r#"{"op":"formula.check","input":{"formula":1}}"#,
        "ERR_WRONG_TYPE",
        "input.formula",
    );
    expect(
        r#"{"op":"formula.check","input":{"formula":"x","variables":["a","a"]}}"#,
        "ERR_DUPLICATE_ITEM",
        "input.variables[1]",
    );
    expect(
        r#"{"op":"formula.check","input":{"formula":"x","variables":["a","1"]}}"#,
        "ERR_INVALID_IDENTIFIER",
        "input.variables[1]",
    );
    expect(
        r#"{"op":"formula.check","input":{"formula":"x","variables":"a"}}"#,
        "ERR_WRONG_TYPE",
        "input.variables",
    );
    let many: Vec<String> = (0..257).map(|index| format!("\"v{index}\"")).collect();
    expect(
        &format!(
            r#"{{"op":"formula.check","input":{{"formula":"x","variables":[{}]}}}}"#,
            many.join(",")
        ),
        "ERR_COLLECTION_TOO_LARGE",
        "input.variables[256]",
    );
    expect(
        r#"{"op":"formula.evaluate","input":{"formula":"x"}}"#,
        "ERR_MISSING_FIELD",
        "input.values",
    );
    expect(
        r#"{"op":"formula.evaluate","input":{"values":{}}}"#,
        "ERR_MISSING_FIELD",
        "input.formula",
    );
    assert!(
        crate::protocol::decode_request(
            br#"{"op":"formula.evaluate","input":{"formula":"2+3","values":{}}}"#
        )
        .is_ok()
    );
    expect(
        r#"{"op":"formula.evaluate","input":{"formula":"x","values":{"x":"1,5"}}}"#,
        "ERR_INVALID_NUMBER",
        "input.values.x",
    );
    expect(
        r#"{"op":"formula.evaluate","input":{"formula":"x","values":{"x y":1}}}"#,
        "ERR_INVALID_IDENTIFIER",
        r#"input.values["x y"]"#,
    );
    let values: Vec<String> = (0..257).map(|index| format!("\"v{index}\":1")).collect();
    expect(
        &format!(
            r#"{{"op":"formula.evaluate","input":{{"formula":"x","values":{{{}}}}}}}"#,
            values.join(",")
        ),
        "ERR_COLLECTION_TOO_LARGE",
        "input.values.v256",
    );
}

#[test]
fn statistics_operations() {
    expect(
        r#"{"op":"statistics.coverageFactor","input":{}}"#,
        "ERR_MISSING_FIELD",
        "input.coverageProbability",
    );
    expect(
        r#"{"op":"statistics.coverageFactor","input":{"coverageProbability":1,"degreesOfFreedomRule":"fractional"}}"#,
        "ERR_INVALID_PROBABILITY",
        "input.coverageProbability",
    );
    expect(
        r#"{"op":"statistics.coverageFactor","input":{"coverageProbability":0.5,"degreesOfFreedomRule":"fractional","degreesOfFreedom":0}}"#,
        "ERR_NOT_POSITIVE",
        "input.degreesOfFreedom",
    );
    expect(
        r#"{"op":"statistics.coverageFactor","input":{"coverageProbability":0.5,"degreesOfFreedomRule":"fractional","degreesOfFreedom":"inf"}}"#,
        "ERR_INVALID_NUMBER",
        "input.degreesOfFreedom",
    );
    assert!(
        crate::protocol::decode_request(
            br#"{"op":"statistics.coverageFactor","input":{"coverageProbability":0.5,"degreesOfFreedomRule":"fractional"}}"#
        )
        .is_ok()
    );
    expect(
        r#"{"op":"statistics.studentTQuantile","input":{"cumulativeProbability":0.9}}"#,
        "ERR_MISSING_FIELD",
        "input.degreesOfFreedom",
    );
    expect(
        r#"{"op":"statistics.studentTQuantile","input":{"degreesOfFreedom":4}}"#,
        "ERR_MISSING_FIELD",
        "input.cumulativeProbability",
    );
    expect(
        r#"{"op":"statistics.studentTQuantile","input":{"p":0.9,"degreesOfFreedom":4}}"#,
        "ERR_UNKNOWN_FIELD",
        "input.p",
    );
    expect(
        r#"{"op":"statistics.studentTCdf","input":{"t":"x","degreesOfFreedom":4}}"#,
        "ERR_INVALID_NUMBER",
        "input.t",
    );
    assert!(
        crate::protocol::decode_request(
            br#"{"op":"statistics.studentTCdf","input":{"t":-1e300,"degreesOfFreedom":4}}"#
        )
        .is_ok()
    );
    expect(
        r#"{"op":"statistics.normalQuantile","input":{"cumulativeProbability":0}}"#,
        "ERR_INVALID_PROBABILITY",
        "input.cumulativeProbability",
    );
    expect(
        r#"{"op":"statistics.welchSatterthwaite","input":{}}"#,
        "ERR_MISSING_FIELD",
        "input.terms",
    );
    expect(
        r#"{"op":"statistics.welchSatterthwaite","input":{"terms":{}}}"#,
        "ERR_TOO_FEW_ITEMS",
        "input.terms",
    );
    expect(
        r#"{"op":"statistics.welchSatterthwaite","input":{"terms":{"x":{}}}}"#,
        "ERR_MISSING_FIELD",
        "input.terms.x.scaledUncertainty",
    );
    expect(
        r#"{"op":"statistics.welchSatterthwaite","input":{"terms":{"x":{"scaledUncertainty":1,"degreesOfFreedom":-1}}}}"#,
        "ERR_NOT_POSITIVE",
        "input.terms.x.degreesOfFreedom",
    );
    expect(
        r#"{"op":"statistics.welchSatterthwaite","input":{"terms":{"x":{"scaledUncertainty":1}},"correlations":[{"between":["x","y"],"value":0.5}]}}"#,
        "ERR_UNKNOWN_SYMBOL",
        "input.correlations[0].between[1]",
    );
    expect(
        r#"{"op":"statistics.welchSatterthwaite","input":{"terms":{"x":{"scaledUncertainty":1},"y":{"scaledUncertainty":1}},"correlations":[{"kind":"correlation","between":["x","y"],"value":0.5}]}}"#,
        "ERR_UNKNOWN_FIELD",
        "input.correlations[0].kind",
    );
    expect(
        r#"{"op":"statistics.welchSatterthwaite","input":{"terms":{"x":{"scaledUncertainty":1},"y":{"scaledUncertainty":1}},"correlations":[{"between":["x","y"],"value":2}]}}"#,
        "ERR_INVALID_CORRELATION",
        "input.correlations[0].value",
    );
}

#[test]
fn the_rules_of_a_monte_carlo_run_are_the_readers_at_the_end_of_the_request() {
    let model = |coverage: &str, run: &str, options_first: bool| {
        let options = format!(r#""options":{{"monteCarlo":{run}}}"#);
        let input = format!(
            r#""input":{{"formula":"a",{coverage},"quantities":{{"a":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":1}}}}}}}}"#
        );
        if options_first {
            format!(r#"{{"op":"model.evaluate",{options},{input}}}"#)
        } else {
            format!(r#"{{"op":"model.evaluate",{input},{options}}}"#)
        }
    };
    let refused = |text: &str| crate::protocol::decode_request(text.as_bytes()).unwrap_err();
    let fixed_k = r#""coverageFactor":2"#;
    let p95 = r#""coverageProbability":"0.95","degreesOfFreedomRule":"fractional""#;
    // A model that fixes k needs the run's own probability, and may have it.
    expect(
        &model(fixed_k, r#"{"kind":"fixed","trials":1000}"#, true),
        "ERR_MISSING_FIELD",
        "options.monteCarlo.coverageProbability",
    );
    let Request::ModelEvaluate(given) = accepted(&model(
        fixed_k,
        r#"{"kind":"fixed","trials":1000,"coverageProbability":"0.9545"}"#,
        true,
    )) else {
        panic!()
    };
    let run = given.options.monte_carlo.as_ref().unwrap();
    assert_eq!(
        run.coverage_probability().map(Decimal::to_canonical_text),
        Some("0.9545".to_owned())
    );
    // A model that states a probability may not be given a second one: the
    // error is at the run's, whatever the order of `input` and `options`.
    let both = r#"{"kind":"fixed","trials":1000,"coverageProbability":"0.9"}"#;
    expect(
        &model(p95, both, true),
        "ERR_EXCLUSIVE_FIELDS",
        "options.monteCarlo.coverageProbability",
    );
    expect(
        &model(p95, both, false),
        "ERR_EXCLUSIVE_FIELDS",
        "options.monteCarlo.coverageProbability",
    );
    // At most 18 decimal places: the run's own probability at its token, the
    // model's at the end of the request, and only when a run is asked for.
    let nineteen = "0.9500000000000000001";
    let error = refused(&model(
        fixed_k,
        &format!(r#"{{"kind":"fixed","trials":1000,"coverageProbability":"{nineteen}"}}"#),
        true,
    ));
    assert_eq!(
        (
            error.code,
            error.path.as_str(),
            error.params.get_text("reason")
        ),
        (
            crate::protocol::ErrorCode::InvalidProbability,
            "options.monteCarlo.coverageProbability",
            Some("precision")
        )
    );
    let long = format!(r#""coverageProbability":"{nineteen}","degreesOfFreedomRule":"fractional""#);
    let error = refused(&model(&long, r#"{"kind":"fixed","trials":1000}"#, true));
    assert_eq!(
        (
            error.code,
            error.path.as_str(),
            error.params.get_text("reason")
        ),
        (
            crate::protocol::ErrorCode::InvalidProbability,
            "input.coverageProbability",
            Some("precision")
        )
    );
    let no_run = format!(
        r#"{{"op":"model.evaluate","input":{{"formula":"a",{long},"quantities":{{"a":{{"estimate":1,"uncertainty":{{"kind":"standard","standardUncertainty":1}}}}}}}}}}"#
    );
    accepted(&no_run);
    accepted(&model(
        r#""coverageProbability":"0.950000000000000001","degreesOfFreedomRule":"fractional""#,
        r#"{"kind":"fixed","trials":1000}"#,
        true,
    ));
    // The trials a run needs: M > 1/(2(1 − p)), and room for ten batches of
    // max(⌈100/(1 − p)⌉, 10 000).
    let p9999 = r#""coverageProbability":"0.9999","degreesOfFreedomRule":"fractional""#;
    let error = refused(&model(p9999, r#"{"kind":"fixed","trials":5000}"#, true));
    assert_eq!(
        (
            error.code,
            error.path.as_str(),
            error.params.get_text("minimum")
        ),
        (
            crate::protocol::ErrorCode::OutOfRange,
            "options.monteCarlo.trials",
            Some("5001")
        )
    );
    accepted(&model(p9999, r#"{"kind":"fixed","trials":5001}"#, true));
    let error = refused(&model(
        p95,
        r#"{"kind":"adaptive","significantDigits":2,"maxTrials":99999}"#,
        true,
    ));
    assert_eq!(
        (
            error.code,
            error.path.as_str(),
            error.params.get_text("minimum")
        ),
        (
            crate::protocol::ErrorCode::OutOfRange,
            "options.monteCarlo.maxTrials",
            Some("100000")
        )
    );
    let error = refused(&model(
        r#""coverageProbability":"0.99999","degreesOfFreedomRule":"fractional""#,
        r#"{"kind":"adaptive","significantDigits":2}"#,
        true,
    ));
    assert_eq!(
        (
            error.params.get_text("minimum"),
            error.params.get_text("maximum")
        ),
        (Some("100000000"), Some("10000000"))
    );
    // At 18 decimal places the minimum is beyond 64 bits: the true integer,
    // not a saturated one (2^64 − 1 would be 18446744073709551615).
    let error = refused(&model(
        r#""coverageProbability":"0.999999999999999999","degreesOfFreedomRule":"fractional""#,
        r#"{"kind":"adaptive","significantDigits":2,"maxTrials":10000000}"#,
        true,
    ));
    assert_eq!(
        error.params.get_text("minimum"),
        Some("1000000000000000000000")
    );
    let error = refused(&model(
        r#""coverageProbability":"0.999999999999999999","degreesOfFreedomRule":"fractional""#,
        r#"{"kind":"fixed","trials":10000000}"#,
        true,
    ));
    assert_eq!(error.params.get_text("minimum"), Some("500000000000000001"));
}
