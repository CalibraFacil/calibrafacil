//! The arithmetic work budget, against the reference's count.
//!
//! `budget_cases.jsonl` holds 58 sequences of `DeterministicDecimal`
//! operations, each run in one `withArithmeticBudget` by `gen-backend.ts`
//! (kept out of the repository, under `~/.cache/calibra-rust/scratch/numeric`)
//! on a copy of `src/` whose `decimal.ts` exports the units spent. A line is
//! `{steps, expect}`: after each step, the units spent so far, or the code of
//! the error it threw (the sequence goes on, as a caller that catches would).
//! A result that is a value is appended to the list later steps index. Ten
//! sequences work on values of 800 to 2400 digits; two of them run past the
//! budget and go on spending after it (every later construction throws).

use super::*;
use crate::value::json::{self, Json};
use crate::value::tjson;

const SEQUENCES: &str = include_str!("budget_cases.jsonl");

fn index(step: &[Json], at: usize) -> usize {
    match step.get(at) {
        Some(Json::Number(number)) => js::f64_to_usize_exact(*number).unwrap(),
        other => panic!("index {other:?}"),
    }
}

/// One step: `Ok(Some(value))` for a step whose result is a value.
fn run_step(
    step: &[Json],
    values: &[DeterministicDecimal],
) -> Result<Option<DeterministicDecimal>, EngineError> {
    let name = step[0].as_str().unwrap();
    let value = |at: usize| &values[index(step, at)];
    let text = |at: usize| step[at].as_str().unwrap();
    let wide = DecimalParseOptions::new(12.0, 6000.0, 5000.0);
    let internal = DecimalParseOptions::new(400.0, 600.0, 30.0);
    Ok(Some(match name {
        "parse" => DeterministicDecimal::parse_str(text(1), "value", &wide)?,
        "fromNumberFunction" => {
            let x = tjson::decode(&step[1]).unwrap().as_number().unwrap();
            DeterministicDecimal::from_number_function(x, "calculated value", &internal)?
        }
        "zero" => DeterministicDecimal::zero()?,
        "one" => DeterministicDecimal::one()?,
        "add" => value(1).add(value(2))?,
        "sub" => value(1).sub(value(2))?,
        "mul" => value(1).mul(value(2))?,
        "div" => value(1).div(value(2))?,
        "abs" => value(1).abs()?,
        "neg" => value(1).neg()?,
        "floor" => value(1).floor()?,
        "ceil" => value(1).ceil()?,
        "round" => value(1).round()?,
        "powInteger" => value(1).pow_integer(&BigInt::parse_decimal(text(2)).unwrap())?,
        "compare" => {
            let _ = value(1).compare(value(2));
            return Ok(None);
        }
        "toNumber" => {
            value(1).to_number()?;
            return Ok(None);
        }
        "sqrtToNumber" => {
            value(1).sqrt_to_number()?;
            return Ok(None);
        }
        "toCanonicalString" => {
            let precision = match &step[2] {
                Json::Number(number) => *number,
                other => panic!("precision {other:?}"),
            };
            value(1).to_canonical_string(precision)?;
            return Ok(None);
        }
        "toExactString" => {
            value(1).to_exact_string()?;
            return Ok(None);
        }
        "isZero" => {
            let _ = value(1).is_zero();
            return Ok(None);
        }
        other => panic!("no step {other}"),
    }))
}

#[test]
fn the_budget_counts_what_the_reference_counts() {
    let mut sequences = 0usize;
    let mut steps_run = 0usize;
    let mut exceeded = 0usize;
    for (line_number, line) in SEQUENCES.lines().enumerate() {
        let tree = json::parse(line).unwrap();
        let Some(Json::Array(steps)) = tree.get("steps") else {
            panic!("steps")
        };
        let Some(Json::Array(expect)) = tree.get("expect") else {
            panic!("expect")
        };
        assert_eq!(steps.len(), expect.len());
        with_arithmetic_budget(|| {
            let mut values = Vec::new();
            for (position, (step, expected)) in steps.iter().zip(expect).enumerate() {
                let Json::Array(step) = step else {
                    panic!("a step is an array")
                };
                let outcome = run_step(step, &values);
                let spent = arithmetic_work_spent().unwrap();
                let place = format!("sequence {line_number}, step {position} {step:?}");
                match (expected, outcome) {
                    (Json::Number(units), Ok(result)) => {
                        assert_eq!(js::i64_to_f64(spent), *units, "{place}");
                        values.extend(result);
                    }
                    (Json::String(code), Err(error)) => {
                        assert_eq!(error.code.as_str(), code, "{place}");
                        if error.code == ErrorCode::ArithmeticWorkExceeded {
                            exceeded += 1;
                        }
                    }
                    (expected, outcome) => {
                        panic!("{place}: expected {expected:?}, ours {outcome:?}")
                    }
                }
                steps_run += 1;
            }
        });
        assert_eq!(arithmetic_work_spent(), None);
        sequences += 1;
    }
    assert_eq!(sequences, 58);
    assert_eq!(steps_run, 4960, "{steps_run} steps");
    assert!(exceeded >= 20, "{exceeded} steps past the budget");
}

fn spent(run: impl FnOnce() -> Result<(), EngineError>) -> (i64, Option<ErrorCode>) {
    with_arithmetic_budget(|| {
        let outcome = run();
        (
            arithmetic_work_spent().unwrap(),
            outcome.err().map(|error| error.code),
        )
    })
}

fn int(n: u64) -> DeterministicDecimal {
    DeterministicDecimal::of_integer(BigInt::from_u64(n)).unwrap()
}

fn ratio(n: &BigInt, d: u64) -> DeterministicDecimal {
    DeterministicDecimal::of(n.clone(), BigInt::from_u64(d)).unwrap()
}

/// Named cases, each recorded under tsx from the scratch copy of `decimal.ts`.
#[test]
fn named_counts_follow_the_reference() {
    let two = BigInt::from_u64(2);
    let p = |bits: usize| two.pow(bits);
    let of = |n: BigInt, d: u64| DeterministicDecimal::of(n, BigInt::from_u64(d)).map(|_| ());
    assert_eq!(spent(|| of(p(255), 1)), (1, None));
    assert_eq!(spent(|| of(p(256), 1)), (2, None));
    assert_eq!(spent(|| of(p(300), 3)), (2, None));
    // Charged on the parts as given, before 6/6 is reduced away.
    assert_eq!(spent(|| of(p(300).mul(&BigInt::from_u64(6)), 6)), (2, None));
    assert_eq!(
        spent(|| {
            DeterministicDecimal::zero()?;
            DeterministicDecimal::one().map(|_| ())
        }),
        (2, None)
    );
    assert_eq!(
        spent(|| ratio(&BigInt::from_u64(7), 2).round().map(|_| ())),
        (4, None)
    );
    assert_eq!(
        spent(|| {
            let x = DeterministicDecimal::of(BigInt::from_i64(-3), BigInt::from_u64(4))?;
            x.abs()?;
            x.neg().map(|_| ())
        }),
        (3, None)
    );
    assert_eq!(
        spent(|| int(3).pow_integer(&BigInt::zero()).map(|_| ())),
        (2, None)
    );
    let big = ratio(&p(8000).add(&BigInt::one()), 3);
    assert_eq!(spent(|| big.add(&big).map(|_| ())), (979, None));
    assert_eq!(
        spent(|| big
            .mul(&DeterministicDecimal::of(BigInt::one(), p(300)).unwrap())
            .map(|_| ())),
        (1054, None)
    );
    assert_eq!(spent(|| big.round().map(|_| ())), (1956, None));
    let long = format!("{}.{}", "1".repeat(1200), "3".repeat(1200));
    assert_eq!(
        spent(|| {
            DeterministicDecimal::parse_str(
                &long,
                "v",
                &DecimalParseOptions::new(12.0, 6000.0, 5000.0),
            )
            .map(|_| ())
        }),
        (2182, None)
    );
    assert_eq!(
        spent(|| int(1).div(&DeterministicDecimal::zero()?).map(|_| ())),
        (2, Some(ErrorCode::DivisionByZero))
    );
    assert_eq!(
        spent(|| DeterministicDecimal::of(BigInt::one(), BigInt::zero()).map(|_| ())),
        (0, Some(ErrorCode::DivisionByZero))
    );
}

#[test]
fn a_scope_is_shared_when_nested_and_never_leaks() {
    assert_eq!(arithmetic_work_spent(), None);
    // Outside a budget nothing is charged and nothing is refused.
    let big = ratio(&BigInt::from_u64(2).pow(16000), 3);
    for _ in 0..40 {
        big.mul(&int(1)).unwrap();
    }
    assert_eq!(arithmetic_work_spent(), None);
    let total = with_arithmetic_budget(|| {
        DeterministicDecimal::one().unwrap();
        let inner = with_arithmetic_budget(|| {
            DeterministicDecimal::one().unwrap();
            arithmetic_work_spent()
        });
        assert_eq!(inner, Some(2));
        DeterministicDecimal::one().unwrap();
        arithmetic_work_spent()
    });
    assert_eq!(total, Some(3));
    assert_eq!(arithmetic_work_spent(), None);
    // A panic inside the scope does not leave it open.
    let caught = std::panic::catch_unwind(|| {
        with_arithmetic_budget(|| {
            DeterministicDecimal::one().unwrap();
            panic!("inside");
        })
    });
    assert!(caught.is_err());
    assert_eq!(arithmetic_work_spent(), None);
    // Each thread has its own budget.
    let handles: Vec<_> = (1..=4u64)
        .map(|n| {
            std::thread::spawn(move || {
                with_arithmetic_budget(|| {
                    for _ in 0..n * 100 {
                        DeterministicDecimal::one().unwrap();
                    }
                    arithmetic_work_spent()
                })
            })
        })
        .collect();
    let counts: Vec<_> = handles.into_iter().map(|h| h.join().unwrap()).collect();
    assert_eq!(counts, [Some(100), Some(200), Some(300), Some(400)]);
}

#[test]
fn exceeding_the_budget_is_the_reference_error() {
    let big = ratio(&BigInt::from_u64(2).pow(16000), 3);
    let error = with_arithmetic_budget(|| {
        loop {
            if let Err(error) = big.mul(&int(1)) {
                return error;
            }
        }
    });
    assert_eq!(error.code, ErrorCode::ArithmeticWorkExceeded);
    assert_eq!(
        tjson::encode_to_string(&error.to_structured()),
        r#"{"code":"ERR_ARITHMETIC_WORK_EXCEEDED","message":"The calculation needs more exact arithmetic than one evaluation is allowed.","suggestedRemediation":"Reduce the number of terms, the number of digits of the inputs, or the depth of divisions and powers; split the model into intermediate results.","details":{"maxArithmeticWork":524288,"suggestedRemediation":"Reduce the number of terms, the number of digits of the inputs, or the depth of divisions and powers; split the model into intermediate results."}}"#
    );
}

#[test]
fn text_helpers_follow_the_reference() {
    // "0".replace(/^0+(?=\d)/u, ""), "000", "007", "", "0a" in Node.
    for (text, expected) in [
        ("0", "0"),
        ("000", "0"),
        ("007", "7"),
        ("", ""),
        ("70", "70"),
    ] {
        assert_eq!(strip_leading_zeros_before_digit(text), expected, "{text:?}");
    }
    // canonicalizeNumberString under tsx (not exported: through a copy).
    for (text, expected) in [
        ("-0.500", "-0.5"),
        ("+007.10", "7.1"),
        ("000", "0"),
        (".5", "0.5"),
        ("-0.0", "0"),
        ("1.50E+3", "1.5e3"),
        ("2e", "2e0"),
        ("1eInfinity", "1einfinity"),
    ] {
        assert_eq!(canonicalize_number_string(text), expected, "{text:?}");
    }
}
