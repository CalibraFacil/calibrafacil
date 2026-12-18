use std::cmp::Ordering;

use crate::v1::protocol::{Decimal, DecimalFault, Spelling, scientific_string};

fn canon(text: &str) -> String {
    Decimal::from_text(text).unwrap().to_canonical_text()
}

#[test]
fn canonical_text_is_the_general_decimal_arithmetic_scientific_string() {
    let rows = [
        ("0.50", "0.5"),
        ("0.5", "0.5"),
        ("5e-1", "0.5"),
        ("5E-1", "0.5"),
        ("0.5e0", "0.5"),
        ("50e-2", "0.5"),
        ("-0", "0"),
        ("0", "0"),
        ("0.000", "0"),
        ("-0.0e5", "0"),
        ("0e99999", "0"),
        ("1", "1"),
        ("1e0", "1"),
        ("10", "10"),
        ("100", "100"),
        ("1230", "1230"),
        ("123e1", "1230"),
        ("123.456", "123.456"),
        ("-12.50", "-12.5"),
        ("0.1", "0.1"),
        ("0.000001", "0.000001"),
        ("0.0000001", "1E-7"),
        ("1.5e-7", "1.5E-7"),
        ("1e40", "1E+40"),
        ("1E+40", "1E+40"),
        ("12345678901234567890", "12345678901234567890"),
        ("20", "20"),
        ("2e1", "20"),
        ("1e33", "1000000000000000000000000000000000"),
        ("1e34", "1E+34"),
        ("1.5e33", "1500000000000000000000000000000000"),
        ("1.5e34", "1.5E+34"),
        ("-1e2", "-100"),
        ("1e-2", "0.01"),
        ("0.00120", "0.0012"),
        ("123e-2", "1.23"),
        ("1e-6", "0.000001"),
        ("-1e-7", "-1E-7"),
    ];
    for (written, expected) in rows {
        assert_eq!(canon(written), expected, "{written}");
    }
    let nines = "9".repeat(36);
    assert_eq!(
        canon(&format!("9.{nines}e-3")),
        format!("0.00{}", "9".repeat(37))
    );
}

#[test]
fn equal_values_have_equal_text_whatever_the_spelling() {
    let spellings = ["0.5", "0.50", "5e-1", "0.5E0", "50e-2", "+0.5"];
    let values: Vec<Option<Decimal>> = spellings
        .iter()
        .map(|text| Decimal::from_text(text).ok())
        .collect();
    assert!(
        values.last().unwrap().is_none(),
        "a plus sign is not a number"
    );
    let canonical: Vec<String> = values
        .iter()
        .flatten()
        .map(Decimal::to_canonical_text)
        .collect();
    assert!(canonical.iter().all(|text| text == "0.5"));
    let a = Decimal::from_text("0.50").unwrap();
    let b = Decimal::from_text("5e-1").unwrap();
    assert!(a.same_value(&b));
    assert_eq!(a.digits(), "5");
    assert_eq!(a.exponent(), -1);
    assert_eq!(a.spelling(), Spelling::Text);
}

#[test]
fn only_the_json_number_grammar_is_a_number() {
    for bad in [
        "",
        " ",
        "01",
        "+1",
        ".5",
        "5.",
        "1e",
        "1e+",
        "e5",
        "NaN",
        "Infinity",
        "-Infinity",
        "1,5",
        " 1",
        "1 ",
        "--1",
        "0x10",
        "1_000",
        "1.5.2",
        "١٢",
        "1e5.5",
        "-",
        "0e",
        "00",
        "-01",
    ] {
        assert_eq!(
            Decimal::from_text(bad).unwrap_err(),
            DecimalFault::Syntax,
            "{bad:?}"
        );
    }
}

#[test]
fn the_exponent_and_the_length_are_bounded() {
    assert!(Decimal::from_text("1e4931").is_ok());
    assert!(Decimal::from_text("9.99e4931").is_ok());
    assert_eq!(
        Decimal::from_text("1e4932").unwrap_err(),
        DecimalFault::Exponent
    );
    assert!(Decimal::from_text("1e-4931").is_ok());
    assert!(Decimal::from_text("1e-4932").is_ok());
    assert_eq!(
        Decimal::from_text("1e-4933").unwrap_err(),
        DecimalFault::LastDigitExponent
    );
    assert_eq!(
        Decimal::from_text("1e99999999999999999999").unwrap_err(),
        DecimalFault::Exponent
    );
    assert_eq!(
        Decimal::from_text("0.0001e-4930").unwrap_err(),
        DecimalFault::LastDigitExponent
    );
    // The small side is decided by the last digit, not the leading one: a
    // long coefficient reaches 10^-4932 with its last digit well before its
    // leading digit does.
    let fraction = "7".repeat(500);
    let at = |exponent: i32| format!("7.{fraction}e-{exponent}");
    // 501 digits: the last is at 10^(-exponent - 500).
    assert_eq!(Decimal::from_text(&at(4431)).unwrap().exponent(), -4931);
    assert_eq!(Decimal::from_text(&at(4432)).unwrap().exponent(), -4932);
    assert_eq!(
        Decimal::from_text(&at(4433)).unwrap_err(),
        DecimalFault::LastDigitExponent
    );
    // Trailing zeros are not digits of the value: they do not move the last digit.
    let zeros = format!("7.{fraction}000e-4432");
    assert_eq!(Decimal::from_text(&zeros).unwrap().exponent(), -4932);
    // The large side is the leading digit, whatever the length: 501 digits
    // with the leading one at 10^4931 are accepted, at 10^4932 they are not.
    let large = format!("7.{fraction}e4931");
    assert!(Decimal::from_text(&large).is_ok());
    let larger = format!("7.{fraction}e4932");
    assert_eq!(
        Decimal::from_text(&larger).unwrap_err(),
        DecimalFault::Exponent
    );
    assert!(Decimal::from_text("1e-99999999999999999999").is_err());
    assert!(
        Decimal::from_text("0e-99999999999999999999")
            .unwrap()
            .is_zero()
    );
    let long = "7".repeat(512);
    assert!(Decimal::from_text(&long).is_ok());
    let longer = "7".repeat(513);
    assert_eq!(
        Decimal::from_text(&longer).unwrap_err(),
        DecimalFault::TooLong
    );
    let leading_zeros = format!("{}1", "0.".to_owned() + &"0".repeat(509));
    assert_eq!(leading_zeros.len(), 512);
    assert!(Decimal::from_text(&leading_zeros).is_ok());
}

#[test]
fn values_order_by_value() {
    let ascending = [
        "-1e100", "-12.5", "-1", "-0.5", "-1e-100", "0", "1e-100", "0.5", "0.51", "1", "1.01",
        "9.99", "10", "1e100",
    ];
    for (i, left) in ascending.iter().enumerate() {
        for (j, right) in ascending.iter().enumerate() {
            let a = Decimal::from_text(left).unwrap();
            let b = Decimal::from_text(right).unwrap();
            assert_eq!(a.cmp_value(&b), i.cmp(&j), "{left} {right}");
        }
    }
    let zero = Decimal::from_text("-0.0").unwrap();
    assert_eq!(
        zero.cmp_value(&Decimal::from_text("0").unwrap()),
        Ordering::Equal
    );
    assert!(!zero.is_negative());
}

#[test]
fn whole_numbers() {
    let rows: [(&str, Option<u64>); 9] = [
        ("0", Some(0)),
        ("7", Some(7)),
        ("1e3", Some(1000)),
        ("12.0", Some(12)),
        ("18446744073709551615", Some(u64::MAX)),
        ("18446744073709551616", None),
        ("1.5", None),
        ("-1", None),
        ("1e30", None),
    ];
    for (text, expected) in rows {
        assert_eq!(
            Decimal::from_text(text).unwrap().to_u64(),
            expected,
            "{text}"
        );
    }
}

#[test]
fn probabilities_and_correlations() {
    for (text, open, at_most_one) in [
        ("0.5", true, true),
        ("0.9999999999999999999999", true, true),
        ("1e-4000", true, true),
        ("0", false, true),
        ("1", false, true),
        ("1.0", false, true),
        ("0.1e1", false, true),
        ("1.0000001", false, false),
        ("-0.5", false, true),
        ("-1", false, true),
        ("-1.01", false, false),
        ("2", false, false),
    ] {
        let value = Decimal::from_text(text).unwrap();
        assert_eq!(value.is_open_probability(), open, "{text}");
        assert_eq!(value.abs_at_most_one(), at_most_one, "{text}");
    }
}

#[test]
fn scientific_string_of_parts() {
    assert_eq!(scientific_string(false, "", 5), "0");
    assert_eq!(scientific_string(true, "5", -1), "-0.5");
    assert_eq!(scientific_string(false, "15", -8), "1.5E-7");
    assert_eq!(scientific_string(false, "1", 2), "100");
    assert_eq!(scientific_string(false, "1", 40), "1E+40");
}

fn half(lower: &str, upper: &str) -> String {
    let lower = Decimal::from_text(lower).unwrap();
    let upper = Decimal::from_text(upper).unwrap();
    Decimal::half_difference(&upper, &lower).to_canonical_text()
}

#[test]
fn the_half_width_of_two_limits_is_exact() {
    for (lower, upper, expected) in [
        ("-1", "1", "1"),
        ("0.1", "0.3", "0.1"),
        ("0", "1", "0.5"),
        ("1", "1", "0"),
        ("-0", "0", "0"),
        ("-3", "-1", "1"),
        ("1.25", "1.75", "0.25"),
        ("0", "0.000001", "5E-7"),
        ("-0.5", "0.7", "0.6"),
        ("9", "11", "1"),
        ("-9.99", "0.01", "5"),
        ("0.9", "1.1", "0.1"),
        ("1e-300", "3e-300", "1E-300"),
        ("-1e4931", "1e4931", "1E+4931"),
        ("99999999999999999999999", "100000000000000000000001", "1"),
        ("1", "1.0000000000000000000000000000000000000002", "1E-40"),
    ] {
        assert_eq!(half(lower, upper), expected, "{lower} {upper}");
    }
}

#[test]
fn the_half_width_of_limits_with_exponents_far_apart_keeps_every_digit() {
    let text = half("-1e-4900", "1e4900");
    let expected = format!("5{}.{}5", "0".repeat(4899), "0".repeat(4900));
    assert_eq!(text, expected);
    assert!(
        Decimal::from_text(&format!("5{}5", "0".repeat(9799))).is_err(),
        "the half-width is longer than any number a request may write"
    );
    let half_width = Decimal::half_difference(
        &Decimal::from_text("1e4900").unwrap(),
        &Decimal::from_text("-1e-4900").unwrap(),
    );
    assert_eq!(half_width.digits().len(), 9801);
    assert_eq!(half_width.exponent(), -4901);
    assert_eq!(
        half("1e-300", "3e300"),
        format!("14{}.{}5", "9".repeat(299), "9".repeat(300))
    );
}

fn small_decimal(rng: &mut super::support::Rng) -> (i128, i32, String) {
    let first = i128::try_from(rng.below(60_000)).unwrap();
    let second = i128::try_from(rng.below(60_000)).unwrap();
    let digits = first.checked_mul(second).unwrap();
    let value = if rng.chance(2) {
        digits.checked_neg().unwrap()
    } else {
        digits
    };
    let exponent = i32::try_from(rng.below(21))
        .unwrap()
        .checked_sub(10)
        .unwrap();
    (value, exponent, format!("{value}e{exponent}"))
}

#[test]
fn the_half_width_agrees_with_integer_arithmetic() {
    let mut rng = super::support::Rng(0xD1FF);
    let scale = |value: i128, exponent: i32| {
        let power = u32::try_from(exponent.checked_add(11).unwrap()).unwrap();
        value
            .checked_mul(10i128.checked_pow(power).unwrap())
            .unwrap()
    };
    for _ in 0..20_000 {
        let (a, ea, ta) = small_decimal(&mut rng);
        let (b, eb, tb) = small_decimal(&mut rng);
        let doubled = scale(b, eb).checked_sub(scale(a, ea)).unwrap();
        let five = doubled.checked_mul(5).unwrap();
        let mut magnitude = five.unsigned_abs().to_string();
        let mut exponent = -12i64;
        while magnitude.len() > 1 && magnitude.ends_with('0') {
            magnitude.pop();
            exponent = exponent.checked_add(1).unwrap();
        }
        let expected = if five == 0 {
            "0".to_owned()
        } else {
            scientific_string(five < 0, &magnitude, exponent)
        };
        assert_eq!(half(&ta, &tb), expected, "{ta} {tb}");
    }
}
