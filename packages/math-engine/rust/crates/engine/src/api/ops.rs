//! The ops of the wire (README, "Operations"). An op listed here and not yet
//! answered by an area is pending; an op not listed is a protocol error.

/// The version of the wire protocol (README, "Wire protocol"). A host checks
/// the one `info` reports against the one it was written for. It changes when
/// a request or a response stops meaning what it meant.
pub const PROTOCOL_VERSION: u32 = 1;

/// Every op of the protocol.
pub const KNOWN_OPS: &[&str] = &[
    "info",
    "normalizeEngineOptions",
    "engine.compileFormula",
    "engine.evaluateFormula",
    "engine.evaluateMeasurementModel",
    "typeAFromRepeatedObservations",
    "typeBStandardUncertainty",
    "assertSupportedTypeBDistribution",
    "mean",
    "sampleStandardDeviation",
    "standardUncertaintyOfMean",
    "erf",
    "logGamma",
    "normalQuantile",
    "regularizedIncompleteBeta",
    "studentTCdf",
    "studentTQuantile",
    "coverageFactorForProbability",
    "welchSatterthwaiteDegreesOfFreedom",
    "generalizedWelchSatterthwaiteDegreesOfFreedom",
    "canonicalJson",
    "fingerprintCanonical",
    "fingerprintText",
    "stableHash",
    "internal.validateNumericString",
    "internal.numberInputText",
    "internal.roundTripsThroughDouble",
    "internal.canonicalRoundTripNumber",
    "internal.canonicalNumber",
    "internal.elementary",
    "internal.decimal.parse",
    "internal.decimal.fromNumber",
    "internal.decimal.op",
    "internal.tokenizeFormula",
    "internal.parseFormula",
    "internal.validateAst",
    "internal.symbolicDerivative",
    "internal.numericalDerivative",
    "internal.correlationMatrixDefect",
];

/// The ops this build answers, in the order of [`KNOWN_OPS`]: the ones an area
/// of the build dispatches (an area compiled out leaves its ops pending). An op
/// is probed with no arguments, which every op refuses at once, so nothing
/// runs; `info` answers itself and is not probed.
#[must_use]
pub fn answered() -> Vec<&'static str> {
    KNOWN_OPS
        .iter()
        .copied()
        .filter(|op| {
            *op == "info" || {
                let call = super::Call {
                    op,
                    args: &[],
                    engine: None,
                };
                super::AREAS
                    .iter()
                    .any(|dispatch| dispatch(&call).is_some())
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::call;

    #[test]
    fn a_build_with_every_area_answers_every_known_op() {
        #[cfg(feature = "wave-model")]
        assert_eq!(answered(), KNOWN_OPS);
        assert!(answered().contains(&"info"));
    }

    #[test]
    fn info_says_what_was_built() {
        let text = call(r#"{"op":"info"}"#);
        assert!(
            text.starts_with(&format!(
                r#"{{"ok":true,"value":{{"engine":"{}","reference":"{}","protocol":{},"ops":["info","#,
                env!("CARGO_PKG_VERSION"),
                crate::REFERENCE_ENGINE_VERSION,
                PROTOCOL_VERSION
            )),
            "{text}"
        );
        assert_eq!(call(r#"{"op":"info","args":[]}"#), text);
        assert_eq!(
            call(r#"{"id":"a","op":"info"}"#),
            text.replacen('{', r#"{"id":"a","#, 1)
        );
    }

    #[test]
    fn info_takes_no_arguments_and_no_engine_options() {
        assert_eq!(
            call(r#"{"op":"info","args":[1]}"#),
            r#"{"protocolError":"info takes no arguments"}"#
        );
        assert!(call(r#"{"op":"info","engine":{}}"#).starts_with(r#"{"protocolError":"#));
    }

    #[test]
    fn the_known_ops_are_listed_once() {
        let mut sorted = KNOWN_OPS.to_vec();
        sorted.sort_unstable();
        sorted.dedup();
        assert_eq!(sorted.len(), KNOWN_OPS.len());
    }
}
