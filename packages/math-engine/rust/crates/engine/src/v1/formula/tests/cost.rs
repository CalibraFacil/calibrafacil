//! The work of typical and worst-case formulas.
//!
//! `budget_bounds` holds in every run: bounds relative to the default
//! budget (2^30 units), not unit counts, so that a change of the number
//! layer's charges moves the numbers without breaking the test as long as
//! the bounds hold. `cost` and `parse_cost` are `#[ignore]`d and print a table
//! (`cargo test --release … cost -- --ignored --nocapture`).

use std::collections::BTreeMap;

use crate::v1::formula::{Formula, FormulaLimits, NoQuantiles};
use crate::v1::real::{DEFAULT_WORK_LIMIT, Exact, Work};

use super::support::{Rng, exact};

/// `a0` … `z9`: 260 names of two characters.
fn name(i: usize) -> String {
    let letter = char::from(b'a' + u8::try_from(i / 10).unwrap());
    format!("{letter}{}", i % 10)
}

/// A value of `digits` significant digits near 1 (a measured value with
/// its corrections), or spread over magnitudes.
fn value(rng: &mut Rng, digits: usize) -> String {
    let mut text = String::from("1.");
    for _ in 1..digits {
        text.push(char::from(b'0' + u8::try_from(rng.below(10)).unwrap()));
    }
    text.push('7');
    text
}

#[allow(clippy::disallowed_types, reason = "the test measures time")]
fn measure(label: &str, source: &str, limits: &FormulaLimits, digits: usize, wanted_all: bool) {
    let mut rng = Rng(7);
    let formula = match Formula::parse(source, limits) {
        Ok(f) => f,
        Err(e) => {
            println!("{label:44} refused at parse: {e}");
            return;
        }
    };
    let values: BTreeMap<String, Exact> = formula
        .variables()
        .map(|n| (n.to_owned(), exact(&value(&mut rng, digits))))
        .collect();
    let wanted: Vec<&str> = if wanted_all {
        formula.variables().collect()
    } else {
        Vec::new()
    };
    let mut work = Work::new(u64::MAX);
    let t = std::time::Instant::now();
    let evaluated = formula.evaluate(&values, &NoQuantiles, &mut work);
    let eval_time = t.elapsed();
    let eval_work = work.spent();
    let mut work = Work::new(u64::MAX);
    let t = std::time::Instant::now();
    let differentiated = formula.differentiate(&values, &wanted, &NoQuantiles, &mut work);
    let diff_time = t.elapsed();
    let diff_work = work.spent();
    let outcome = match (&evaluated, &differentiated) {
        (Ok(_), Ok(_)) => "ok".to_owned(),
        (e, d) => format!(
            "{} / {}",
            e.as_ref().map_or_else(|e| e.code(), |_| "ok"),
            d.as_ref().map_or_else(|e| e.code(), |_| "ok")
        ),
    };
    let share = |w: u64| {
        let basis = u128::from(w) * 10_000 / u128::from(DEFAULT_WORK_LIMIT);
        format!("{}.{:02}%", basis / 100, basis % 100)
    };
    println!(
        "{label:44} nodes {:5} symbols {:3} depth {:3} | eval {:>13} ({:>8} of 2^30, {:>9.3?}) | diff {:>13} ({:>8} of 2^30, {:>9.3?}) | {outcome}",
        formula.node_count(),
        formula.variables().len(),
        formula.depth(),
        eval_work,
        share(eval_work),
        eval_time,
        diff_work,
        share(diff_work),
        diff_time,
    );
}

fn chain(op: &str, n: usize, from: usize) -> String {
    (from..from + n).map(name).collect::<Vec<_>>().join(op)
}

fn balanced(op: &str, names: &[String]) -> String {
    if names.len() == 1 {
        return names[0].clone();
    }
    let (a, b) = names.split_at(names.len() / 2);
    format!("({}){op}({})", balanced(op, a), balanced(op, b))
}

fn nested(function: &str, n: usize) -> String {
    let mut text = name(n - 1);
    for i in (0..n - 1).rev() {
        text = format!("{function}({}+{text})", name(i));
    }
    text
}

/// The work of evaluating, and of differentiating by every symbol.
fn spent(source: &str, limits: &FormulaLimits, digits: usize) -> (u64, u64) {
    let mut rng = Rng(7);
    let formula = Formula::parse(source, limits).unwrap();
    let values: BTreeMap<String, Exact> = formula
        .variables()
        .map(|n| (n.to_owned(), exact(&value(&mut rng, digits))))
        .collect();
    let wanted: Vec<&str> = formula.variables().collect();
    let mut work = Work::new(u64::MAX);
    formula.evaluate(&values, &NoQuantiles, &mut work).unwrap();
    let evaluated = work.spent();
    let mut work = Work::new(u64::MAX);
    formula
        .differentiate(&values, &wanted, &NoQuantiles, &mut work)
        .unwrap();
    (evaluated, work.spent())
}

#[test]
fn budget_bounds() {
    let default = FormulaLimits::DEFAULT;
    let budget = DEFAULT_WORK_LIMIT;
    // A typical model: at most a thousandth of the budget, with every
    // sensitivity, whether its inputs have 12 or 34 digits.
    for (source, digits) in [
        (
            "(a0*a1*(a2 - a3) + 0.5*a0*a4^2) / (1 + 0.00385*(a3 - 20))",
            12,
        ),
        ("a0*(1 + a1*a2 + a3*a2^2) * exp(-a4*a2) + log10(a1/a0)", 12),
        ("a0*(1 + a1*a2 + a3*a2^2) * exp(-a4*a2) + log10(a1/a0)", 34),
    ] {
        let (evaluated, differentiated) = spent(source, &default, digits);
        assert!(evaluated <= differentiated, "{source}");
        assert!(differentiated < budget / 1000, "{source}: {differentiated}");
    }
    // The largest models the default limits accept: evaluation stays below a
    // tenth of the budget, and differentiation by all 256 quantities within
    // half of it, the chains of products included (about 15 % measured with
    // the number layer's charges of 2026-12-18).
    let all: Vec<String> = (0..256).map(name).collect();
    let pairs: Vec<String> = (0..128)
        .map(|i| format!("{}*{}", name(2 * i), name(2 * i + 1)))
        .collect();
    for (label, source, digits, differentiation_bound) in [
        ("sum chain", chain("+", 256, 0), 12, budget / 100),
        ("sum of products", pairs.join("+"), 12, budget / 100),
        ("balanced product", balanced("*", &all), 12, budget / 4),
        ("product chain", chain("*", 256, 0), 12, budget / 2),
        ("quotient chain", chain("/", 256, 0), 12, budget / 2),
        ("nested sin", nested("sin", 127), 12, budget / 2),
    ] {
        let (evaluated, differentiated) = spent(&source, &default, digits);
        assert!(evaluated < budget / 10, "{label}: {evaluated}");
        assert!(
            differentiated < differentiation_bound,
            "{label}: {differentiated}"
        );
    }
}

#[test]
#[ignore = "prints the time of the longest parses"]
#[allow(clippy::disallowed_types, reason = "the test measures time")]
fn parse_cost() {
    let ceiling = FormulaLimits::CEILING;
    let literal_512 = format!(".{}e-4931", "7".repeat(400));
    let cases = [
        ("20 000 bytes of x+x+…, 10 000 nodes refused", {
            let mut t = vec!["x"; 10_000].join("+");
            t.truncate(20_000);
            t
        }),
        ("2 500 literals 1e-4931", vec!["1e-4931"; 2500].join("+")),
        ("2 500 literals 9e4931", vec!["9e4931"; 2500].join("+")),
        (
            "48 literals of 400 digits e-4931",
            vec![literal_512.as_str(); 48].join("+"),
        ),
        (
            "20 000 parentheses",
            format!("{}x{}", "(".repeat(9_999), ")".repeat(9_999)),
        ),
        (
            "min of 4 999 arguments 1e-4931",
            format!("min({})", vec!["1e-4931"; 2_499].join(",")),
        ),
    ];
    for (label, text) in cases {
        let t = std::time::Instant::now();
        let result = Formula::parse(&text, &ceiling);
        let took = t.elapsed();
        let outcome = result.map_or_else(
            |e| e.code().to_owned(),
            |f| format!("{} nodes", f.node_count()),
        );
        println!("{label:44} {:6} bytes {took:>10.3?} {outcome}", text.len());
    }
}

#[test]
#[ignore = "prints the work of typical and worst-case formulas"]
fn cost() {
    let default = FormulaLimits::DEFAULT;
    let ceiling = FormulaLimits::CEILING;
    println!("-- typical");
    measure(
        "rational, 5 symbols",
        "(a0*a1*(a2 - a3) + 0.5*a0*a4^2) / (1 + 0.00385*(a3 - 20))",
        &default,
        12,
        true,
    );
    measure(
        "irrational, 5 symbols",
        "a0*(1 + a1*a2 + a3*a2^2) * exp(-a4*a2) + log10(a1/a0)",
        &default,
        12,
        true,
    );
    measure(
        "irrational, 5 symbols, 34 digits",
        "a0*(1 + a1*a2 + a3*a2^2) * exp(-a4*a2) + log10(a1/a0)",
        &default,
        34,
        true,
    );
    println!("-- default limits: 512 nodes, 256 symbols");
    let all: Vec<String> = (0..256).map(name).collect();
    measure("sum chain", &chain("+", 256, 0), &default, 12, true);
    measure(
        "product chain, 7 digits",
        &chain("*", 256, 0),
        &default,
        7,
        true,
    );
    measure(
        "product chain, 12 digits",
        &chain("*", 256, 0),
        &default,
        12,
        true,
    );
    measure(
        "product chain, 34 digits",
        &chain("*", 256, 0),
        &default,
        34,
        true,
    );
    measure(
        "product chain, 34 digits, value only",
        &chain("*", 256, 0),
        &default,
        34,
        false,
    );
    measure(
        "balanced product, 12 digits",
        &balanced("*", &all),
        &default,
        12,
        true,
    );
    measure(
        "quotient chain, 12 digits",
        &chain("/", 256, 0),
        &default,
        12,
        true,
    );
    let pairs: Vec<String> = (0..128)
        .map(|i| format!("{}*{}", name(2 * i), name(2 * i + 1)))
        .collect();
    measure(
        "sum of 128 products of two",
        &pairs.join("+"),
        &default,
        12,
        true,
    );
    measure(
        "nested sin, 127 symbols",
        &nested("sin", 127),
        &default,
        12,
        true,
    );
    measure(
        "nested sqrt, 127 symbols",
        &nested("sqrt", 127),
        &default,
        12,
        true,
    );
    let squares = format!("({})^2", balanced("+", &all[..255]));
    measure(
        "square of a balanced sum, 255 symbols",
        &squares,
        &default,
        12,
        true,
    );
    println!("-- ceilings: 10 000 nodes, 512 deep, 256 symbols");
    let sums: Vec<String> = (0..19)
        .map(|_| format!("({})", chain("*", 256, 0)))
        .collect();
    measure(
        "19 product chains, 12 digits",
        &sums.join("+"),
        &ceiling,
        12,
        true,
    );
    let tower: Vec<String> = (0..10)
        .map(|_| format!("({})", balanced("*", &all)))
        .collect();
    measure(
        "10 balanced products, 12 digits",
        &tower.join("+"),
        &ceiling,
        12,
        true,
    );
    let sins: Vec<String> = (0..20).map(|_| nested("sin", 100)).collect();
    measure(
        "20 nested sin, 100 symbols each",
        &sins.join("+"),
        &ceiling,
        12,
        true,
    );
    measure(
        "product chain at the ceilings, 7 digits",
        &chain("*", 256, 0),
        &ceiling,
        7,
        true,
    );
}
