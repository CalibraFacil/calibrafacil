//! Request generators for the growth laws and the memory and time probes.

use super::support::Rng;

pub fn number(rng: &mut Rng) -> String {
    let whole = rng.below(1000);
    let fraction = rng.next_u64() % 10_000_000_000_000_000;
    format!("{whole}.{fraction:016}")
}

pub struct ModelShape {
    pub quantities: usize,
    pub observations: usize,
    pub metadata: usize,
    pub all_pairs: bool,
    pub op_last: bool,
}

pub fn model(shape: &ModelShape, rng: &mut Rng) -> String {
    let mut out = String::new();
    out.push('{');
    if !shape.op_last {
        out.push_str(r#""op":"model.evaluate","#);
    }
    let names: Vec<String> = (0..shape.quantities.min(60))
        .map(|i| format!("q{i}"))
        .collect();
    out.push_str(&format!(
        r#""input":{{"formula":"{}","quantities":{{"#,
        names.join("+")
    ));
    for index in 0..shape.quantities {
        if index > 0 {
            out.push(',');
        }
        out.push_str(&format!("\"q{index}\":{{"));
        if shape.observations > 0 && index % 2 == 0 {
            out.push_str(r#""uncertainty":{"kind":"typeA","observations":["#);
            for observation in 0..shape.observations {
                if observation > 0 {
                    out.push(',');
                }
                out.push_str(&number(rng));
            }
            out.push_str("]}");
        } else {
            out.push_str(&format!(
                r#""estimate":"{}","uncertainty":{{"kind":"standard","standardUncertainty":"{}"}},"degreesOfFreedom":"12.5""#,
                number(rng),
                number(rng)
            ));
        }
        if shape.metadata > 0 {
            out.push_str(r#","metadata":{"#);
            for entry in 0..shape.metadata {
                if entry > 0 {
                    out.push(',');
                }
                out.push_str(&format!("\"key{entry}\":\"value {entry}\""));
            }
            out.push('}');
        }
        out.push('}');
    }
    out.push_str(r#"},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional""#);
    if shape.all_pairs {
        out.push_str(r#","relationships":["#);
        let mut first = true;
        for left in 0..shape.quantities {
            for right in left.saturating_add(1)..shape.quantities {
                if !first {
                    out.push(',');
                }
                first = false;
                out.push_str(&format!(
                    r#"{{"kind":"correlation","between":["q{left}","q{right}"],"value":"0.1"}}"#
                ));
            }
        }
        out.push(']');
    }
    out.push('}');
    if shape.op_last {
        out.push_str(r#","op":"model.evaluate""#);
    }
    out.push('}');
    out
}

pub fn type_a(observations: usize, rng: &mut Rng) -> String {
    let mut out = String::from(r#"{"op":"uncertainty.typeA","input":{"observations":["#);
    for index in 0..observations {
        if index > 0 {
            out.push(',');
        }
        out.push_str(&number(rng));
    }
    out.push_str("]}}");
    out
}

pub fn formula_check(length: usize) -> String {
    let mut formula = String::new();
    while formula.len() < length {
        formula.push_str("(a+b)*");
    }
    formula.truncate(length);
    format!(r#"{{"op":"formula.check","input":{{"formula":"{formula}"}}}}"#)
}

pub fn spaces(length: usize) -> Vec<u8> {
    let mut bytes = br#"{"op":"info"}"#.to_vec();
    bytes.resize(length, b' ');
    bytes
}

pub fn evaluate_values(count: usize) -> String {
    let mut out = String::from(r#"{"op":"formula.evaluate","input":{"formula":"x","values":{"#);
    for index in 0..count {
        if index > 0 {
            out.push(',');
        }
        out.push_str(&format!("\"v{index}\":1"));
    }
    out.push_str("}}}");
    out
}

pub fn metadata_wide(quantities: usize, entries: usize, rng: &mut Rng) -> String {
    model(
        &ModelShape {
            quantities,
            observations: 0,
            metadata: entries,
            all_pairs: false,
            op_last: false,
        },
        rng,
    )
}

/// A worksheet of `values` values and `steps` steps whose formulas are
/// `formula_length` bytes long (at least a few), `op` last when asked.
pub fn worksheet(
    values: usize,
    steps: usize,
    formula_length: usize,
    op_last: bool,
    rng: &mut Rng,
) -> String {
    let mut out = String::from("{");
    if !op_last {
        out.push_str(r#""op":"formula.evaluateSteps","#);
    }
    out.push_str(r#""input":{"values":{"#);
    for index in 0..values {
        if index > 0 {
            out.push(',');
        }
        out.push_str(&format!("\"v{index}\":\"{}\"", number(rng)));
    }
    out.push_str(r#"},"steps":["#);
    for index in 0..steps {
        if index > 0 {
            out.push(',');
        }
        let mut formula = format!("v{} * 2", index.checked_rem(values.max(1)).unwrap_or(0));
        while formula.len() < formula_length {
            formula.push_str(" + 1");
        }
        formula.truncate(formula_length.max(1));
        out.push_str(&format!(r#"{{"name":"s{index}","formula":"{formula}"}}"#));
    }
    out.push_str("]}");
    if op_last {
        out.push_str(r#","op":"formula.evaluateSteps""#);
    }
    out.push('}');
    out
}
