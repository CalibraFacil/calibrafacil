//! A stdin → stdout driver of `v1::real`, for the timings, the work-budget
//! calibration and the comparison of native and WebAssembly results. It is
//! not part of the engine crate (it reads a clock); it is built from a
//! throwaway manifest kept outside the repository, `$DIR/Cargo.toml`:
//!
//! ```toml
//! [package]
//! name = "v1-real-driver"
//! version = "0.0.0"
//! edition = "2024"
//! publish = false
//! [[bin]]
//! name = "v1-real-driver"
//! path = "<rust>/oracle/driver.rs"
//! [dependencies]
//! calibra-math-engine = { path = "<rust>/crates/engine", default-features = false, features = ["v1-real"] }
//! [profile.release]
//! opt-level = 3
//! codegen-units = 1
//! lto = "fat"
//! panic = "abort"
//! overflow-checks = true
//! [workspace]
//! ```
//!
//! ```text
//! cargo build --release --offline                          # native
//! cargo build --release --offline --target wasm32-wasip1   # then: node <rust>/oracle/run-wasi.mjs driver.wasm < cases
//! ```
//!
//! One case per line, the arguments as decimal text or as `n/d`:
//!
//! ```text
//! exp 1.5                 → 4.481689070338064822602055460119276 0 1 144 10786
//!                           (value, exact 0/1, attempts, precision, work units)
//! rn34 1/3                → 0.3333333333333333333333333333333333
//! bench 1000 sin 0.5      → ns per call over 1000 calls, and the units of one
//! warm 1000 sin 0.5       → the same with one budget kept across calls
//! part 1000 exp_ball 0.3  → one piece of an evaluation, timed alone
//! calib                   → the calibration table of `work.rs`
//! chain 200000            → a sum of products of 34-digit decimals
//! ```
//!
//! An error is written `ERR <code>`.

use std::io::{BufRead, Write};
use std::time::Instant;

use calibra_math_engine::numeric::bigint::BigInt;
use calibra_math_engine::v1::real::{self, Evaluation, Exact, NumberLimits, RealError, Work};

const WIDE: NumberLimits = NumberLimits {
    max_length: 100_000,
    max_digits: 100_000,
    max_exponent: 100_000,
};

fn argument(text: &str, work: &mut Work) -> Result<Exact, RealError> {
    if let Some((n, d)) = text.split_once('/') {
        let n = BigInt::parse_decimal(n).ok_or(RealError::NumberSyntax { at: 0 })?;
        let d = BigInt::parse_decimal(d).ok_or(RealError::NumberSyntax { at: 0 })?;
        return Exact::ratio(n, d, work);
    }
    real::parse_decimal(text, &WIDE, work)
}

fn evaluate(name: &str, args: &[Exact], work: &mut Work) -> Result<Evaluation, RealError> {
    if name == "pi" {
        return real::pi(work);
    }
    let x = args.first().ok_or(RealError::NumberSyntax { at: 0 })?;
    match name {
        "sqrt" => real::sqrt(x, work),
        "exp" => real::exp(x, work),
        "ln" | "log" => real::log(x, work),
        "log10" => real::log10(x, work),
        "sin" => real::sin(x, work),
        "cos" => real::cos(x, work),
        "tan" => real::tan(x, work),
        "asin" => real::asin(x, work),
        "acos" => real::acos(x, work),
        "atan" => real::atan(x, work),
        "pow" => real::pow(x, args.get(1).ok_or(RealError::NumberSyntax { at: 0 })?, work),
        _ => Err(RealError::NumberSyntax { at: 0 }),
    }
}

/// Pieces of an evaluation, timed alone (`part <reps> <piece> <x>`).
fn component(name: &str, args: &[Exact], work: &mut Work) -> Result<(), RealError> {
    use calibra_math_engine::v1::real::{ball::Ball, consts, kernel, rn34};
    let x = args.first().ok_or(RealError::NumberSyntax { at: 0 })?;
    let imprecise = |_| RealError::NumberSyntax { at: 1 };
    match name {
        "pi" => {
            let mut fresh = Work::default();
            consts::pi(170, &mut fresh)?;
        }
        "ln2" => {
            let mut fresh = Work::default();
            consts::ln2(170, &mut fresh)?;
        }
        "rn34" => {
            rn34::round_exact(x, work)?;
        }
        "pi_stored" => {
            consts::pi(152, work)?;
        }
        "dyadic" => {
            let b = Ball::exact(x, 152, work)?;
            rn34::round_dyadic(b.mid(), -152, work)?;
        }
        "to_exact" => {
            let d = rn34::round_exact(x, work)?;
            d.to_exact(work)?;
        }
        "text" => {
            let d = rn34::round_exact(x, work)?;
            d.to_text(work)?;
        }
        "ball" => {
            Ball::exact(x, 170, work)?;
        }
        "exp_ball" => {
            let b = Ball::exact(x, 152, work)?;
            kernel::exp_ball(&b, work).map_err(imprecise)?;
        }
        "ln_ratio" => {
            kernel::ln_ratio(x.numerator(), x.denominator(), 150, work).map_err(imprecise)?;
        }
        "sin_small" => {
            let b = Ball::exact(x, 160, work)?;
            kernel::sin_cos_small(&b, false, work).map_err(imprecise)?;
        }
        "atan_small" => {
            let b = Ball::exact(x, 160, work)?;
            kernel::atan_small(&b, work).map_err(imprecise)?;
        }
        "mul" => {
            let b = Ball::exact(x, 160, work)?;
            for _ in 0..100 {
                b.mul(&b, work)?;
            }
        }
        _ => return Err(RealError::NumberSyntax { at: 2 }),
    }
    Ok(())
}

/// xorshift64*.
struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }

    fn big(&mut self, bits: usize) -> BigInt {
        let mut x = BigInt::one();
        while x.bit_length() < bits {
            x = x.shl(64).add(&BigInt::from_u64(self.next()));
        }
        x.shr(x.bit_length() - bits).add(&BigInt::one())
    }
}

/// ns per operation and units per operation of `op`, repeated for at least
/// 30 ms.
fn time_op(mut op: impl FnMut(&mut Work)) -> (f64, f64) {
    let mut reps = 1_u64;
    loop {
        let mut work = Work::new(u64::MAX);
        let start = Instant::now();
        for _ in 0..reps {
            op(&mut work);
        }
        let elapsed = start.elapsed().as_nanos() as f64;
        if elapsed > 30e6 || reps > 1 << 24 {
            return (elapsed / reps as f64, work.spent() as f64 / reps as f64);
        }
        reps *= 4;
    }
}

/// The calibration grid: every charged primitive and exact operation over
/// operand-size pairs from 64 to 65 536 bits (exact values to 16 384), as
/// rows `op a_bits b_bits ns units ns/unit`, then for each operation the
/// minimum, median and maximum of ns/unit (`calib`).
fn calibrate() -> String {
    use calibra_math_engine::v1::real::int;
    let mut rows: Vec<(String, usize, usize, f64, f64)> = Vec::new();
    let mut rng = Rng(0x9E37_79B9_7F4A_7C15);
    let sizes = [64, 256, 1024, 4096, 16384, 65536];
    for &a_bits in &sizes {
        for &b_bits in &sizes {
            let a = rng.big(a_bits);
            let b = rng.big(b_bits);
            let mut push = |name: &str, (ns, units): (f64, f64)| {
                rows.push((name.to_owned(), a_bits, b_bits, ns, units));
            };
            push("add", time_op(|w| { let _ = std::hint::black_box(int::add(&a, &b, w)); }));
            push("compare", time_op(|w| { let _ = std::hint::black_box(int::compare(&a, &b, w)); }));
            push("mul", time_op(|w| { let _ = std::hint::black_box(int::mul(&a, &b, w)); }));
            push("div", time_op(|w| { let _ = std::hint::black_box(int::div_rem(&a, &b, w)); }));
            push("gcd", time_op(|w| { let _ = std::hint::black_box(int::gcd(&a, &b, w)); }));
            if a_bits == b_bits {
                push("sqrt", time_op(|w| { let _ = std::hint::black_box(int::sqrt_floor(&a, w)); }));
                let digits = a.to_decimal_string();
                push("to_text", time_op(|w| { let _ = std::hint::black_box(int::digits(&a, w)); }));
                push("parse", time_op(|w| { let _ = std::hint::black_box(int::parse_digits(&digits, w)); }));
                let n = a_bits * 3 / 10;
                push("pow10", time_op(|w| { let _ = std::hint::black_box(int::pow10(n, w)); }));
            }
            if a_bits <= 16384 && b_bits <= 16384 {
                let mut setup = Work::new(u64::MAX);
                // x has parts of a_bits, y of b_bits; a common factor makes
                // the reduction do work.
                let shared = rng.big(64);
                let x = Exact::ratio(rng.big(a_bits), rng.big(a_bits), &mut setup).unwrap();
                let y = Exact::ratio(rng.big(b_bits), rng.big(b_bits), &mut setup).unwrap();
                let (xn, yd) = (x.numerator().mul(&shared), y.denominator().mul(&shared));
                let half_cap = |e: &Exact| e.bits() * 2 <= 16384;
                if half_cap(&x) && half_cap(&y) {
                    push("exact_add", time_op(|w| { let _ = std::hint::black_box(x.add(&y, w)); }));
                }
                push("exact_mul", time_op(|w| { let _ = std::hint::black_box(x.mul(&y, w)); }));
                push("exact_div", time_op(|w| { let _ = std::hint::black_box(x.div(&y, w)); }));
                push("exact_compare", time_op(|w| { let _ = std::hint::black_box(x.compare(&y, w)); }));
                push("exact_reduce", time_op(|w| { let _ = std::hint::black_box(Exact::ratio(xn.clone(), yd.clone(), w)); }));
                if a_bits == b_bits {
                    push("rn34", time_op(|w| { let _ = std::hint::black_box(real::round_exact(&x, w)); }));
                }
            }
        }
    }
    // The gcd's hardest inputs: consecutive Fibonacci numbers (every
    // quotient 1) and continued fractions of repeated quotient patterns.
    for &bits in &[128, 256, 1024, 4096, 16384] {
        let patterns: [&[u64]; 6] = [&[1], &[1, 1 << 62], &[1 << 31, 1], &[3], &[(1 << 20) + 7], &[1, 1, 1 << 40]];
        for (index, pattern) in patterns.iter().enumerate() {
            let (mut h0, mut h1) = (BigInt::zero(), BigInt::one());
            let mut steps = 0;
            while h1.bit_length() < bits && steps < 100_000 {
                for &q in pattern.iter() {
                    let next = BigInt::from_u64(q).mul(&h1).add(&h0);
                    h0 = h1;
                    h1 = next;
                }
                steps += 1;
            }
            let (x, y) = (h1, h0);
            let timed = time_op(|w| { let _ = std::hint::black_box(int::gcd(&x, &y, w)); });
            rows.push((format!("gcd_cf{index}"), bits, bits, timed.0, timed.1));
        }
    }
    let mut out = String::from("op\ta_bits\tb_bits\tns\tunits\tns/unit\n");
    for (name, a, b, ns, units) in &rows {
        out.push_str(&format!("{name}\t{a}\t{b}\t{ns:.0}\t{units:.0}\t{:.3}\n", ns / units));
    }
    out.push_str("\nop\tmin\tmedian\tmax\tworst cell\n");
    let mut names: Vec<&String> = rows.iter().map(|r| &r.0).collect();
    names.dedup();
    names.sort();
    names.dedup();
    for name in names {
        let mut cells: Vec<(f64, usize, usize)> = rows
            .iter()
            .filter(|r| &r.0 == name)
            .map(|r| (r.3 / r.4, r.1, r.2))
            .collect();
        cells.sort_by(|p, q| p.0.total_cmp(&q.0));
        let (min, med, max) = (cells[0], cells[cells.len() / 2], cells[cells.len() - 1]);
        out.push_str(&format!(
            "{name}\t{:.3}\t{:.3}\t{:.3}\t{}x{}\n",
            min.0, med.0, max.0, max.1, max.2
        ));
    }
    out
}

/// `Σ c_i · u_i` over `n` pairs of 34-digit decimals, the shape of an
/// uncertainty budget: ns and units per multiply-add (`chain <n>`).
fn chain(n: usize) -> String {
    let mut rng = Rng(0x1234_5678);
    let mut setup = Work::new(u64::MAX);
    let values: Vec<Exact> = (0..64)
        .map(|i| {
            let digits = rng.big(112).to_decimal_string();
            let text = format!("{}.{}e{}", &digits[..1], &digits[1..34], i % 9 - 4);
            real::parse_decimal(&text, &real::NumberLimits::DEFAULT, &mut setup).unwrap()
        })
        .collect();
    let mut work = Work::new(u64::MAX);
    let start = Instant::now();
    let mut sum = Exact::zero();
    for i in 0..n {
        let a = &values[i % 64];
        let b = &values[(i * 7 + 3) % 64];
        sum = sum.add(&a.mul(b, &mut work).unwrap(), &mut work).unwrap();
    }
    let ns = start.elapsed().as_nanos() as f64 / n as f64;
    format!("{ns:.0} ns and {:.0} units per multiply-add; final size {} bits", work.spent() as f64 / n as f64, sum.bits())
}

/// Units and time of each kernel at one precision (`kprof <bits>`).
fn kernel_profile(prec: usize) -> String {
    use calibra_math_engine::v1::real::{ball::Ball, kernel, rn34};
    let mut out = String::new();
    let mut setup = Work::new(u64::MAX);
    let x = |t: &str, w: &mut Work| real::parse_decimal(t, &WIDE, w).unwrap();
    let a03 = x("0.3", &mut setup);
    let a07 = x("0.7", &mut setup);
    let mut measure = |name: &str, f: &mut dyn FnMut(&mut Work)| {
        let mut work = Work::new(u64::MAX);
        let start = Instant::now();
        f(&mut work);
        out.push_str(&format!("{name:12} {:>12} units {:>10.2} ms\n", work.spent(), start.elapsed().as_nanos() as f64 / 1e6));
    };
    measure("ln2", &mut |w| { let _ = calibra_math_engine::v1::real::consts::ln2(prec, w); });
    measure("pi", &mut |w| { let _ = calibra_math_engine::v1::real::consts::pi(prec, w); });
    measure("exp_ball", &mut |w| { let b = Ball::exact(&a03, prec, w).unwrap(); let _ = kernel::exp_ball(&b, w); });
    measure("sin_cos", &mut |w| { let b = Ball::exact(&a07, prec, w).unwrap(); let _ = kernel::sin_cos(&b, w); });
    measure("sin_series", &mut |w| { let b = Ball::exact(&a07, prec, w).unwrap(); let _ = kernel::sin_cos_small(&b.with_prec(400, w).unwrap(), false, w); });
    measure("ln_ratio", &mut |w| { let _ = kernel::ln_ratio(&BigInt::from_u64(1234567), &BigInt::from_u64(1000000), prec, w); });
    measure("atan_small", &mut |w| { let b = Ball::exact(&a07, prec, w).unwrap(); let _ = kernel::atan_small(&b, w); });
    measure("rn34_dyadic", &mut |w| { let b = Ball::exact(&a07, prec, w).unwrap(); let _ = rn34::round_dyadic(b.mid(), -(prec as i64), w); });
    measure("ball_mul", &mut |w| { let b = Ball::exact(&a07, prec, w).unwrap(); let _ = b.mul(&b, w); });
    measure("ball_div", &mut |w| { let b = Ball::exact(&a07, prec, w).unwrap(); let _ = b.div(&b, w); });
    measure("sqrt_int32k", &mut |w| { let n = BigInt::one().shl(32760).add(&BigInt::from_u64(12345)); let _ = Ball::sqrt_integer(&n, prec, w); });
    measure("ball_sqrt", &mut |w| { let b = Ball::exact(&a07, prec, w).unwrap(); let _ = b.sqrt(w); });
    out
}

fn run(line: &str) -> String {
    if line == "calib" {
        return calibrate();
    }
    if let Some(rest) = line.strip_prefix("nolimit ") {
        // `nolimit <fn> <args>`: value, attempts, precision, units, ns, with
        // no budget, to see what a case costs whatever the limit.
        let mut parts = rest.split_whitespace();
        let Some(name) = parts.next() else {
            return "ERR args".into();
        };
        let mut setup = Work::new(u64::MAX);
        let args: Result<Vec<Exact>, RealError> = parts.map(|t| argument(t, &mut setup)).collect();
        let Ok(args) = args else {
            return "ERR args".into();
        };
        let mut work = Work::new(u64::MAX);
        let start = Instant::now();
        let result = evaluate(name, &args, &mut work);
        let ns = start.elapsed().as_nanos();
        return match result.and_then(|e| Ok((real::to_text(&e.value, &mut work)?, e))) {
            Ok((text, e)) => format!("{text} {} {} {} {} {ns}", u8::from(e.exact), e.attempts, e.precision, work.spent()),
            Err(e) => format!("ERR {} {} {ns} {e:?}", e.code(), work.spent()),
        };
    }
    if let Some(p) = line.strip_prefix("kprof ") {
        return kernel_profile(p.trim().parse().unwrap_or(1000));
    }
    if let Some(n) = line.strip_prefix("chain ") {
        return chain(n.trim().parse().unwrap_or(1000));
    }
    let mut parts = line.split_whitespace();
    let Some(name) = parts.next() else {
        return String::new();
    };
    if name == "bench" || name == "warm" || name == "part" {
        let warm = name == "warm";
        let part = name == "part";
        let reps: u32 = parts.next().and_then(|r| r.parse().ok()).unwrap_or(1);
        let Some(name) = parts.next() else {
            return "ERR bench".into();
        };
        let texts: Vec<&str> = parts.collect();
        let mut setup = Work::default();
        let args: Vec<Exact> = match texts.iter().map(|t| argument(t, &mut setup)).collect() {
            Ok(args) => args,
            Err(e) => return format!("ERR {}", e.code()),
        };
        let mut shared = Work::new(u64::MAX);
        if warm {
            let _ = evaluate(name, &args, &mut shared);
        }
        let start = Instant::now();
        let mut units = 0_u64;
        for _ in 0..reps {
            if part {
                if let Err(e) = component(name, &args, &mut shared) {
                    return format!("ERR {}", e.code());
                }
                continue;
            }
            let mut fresh = Work::default();
            let work = if warm { &mut shared } else { &mut fresh };
            if let Err(e) = evaluate(name, &args, work) {
                return format!("ERR {}", e.code());
            }
            units = work.spent();
        }
        let ns = start.elapsed().as_nanos() / u128::from(reps.max(1));
        return format!("{ns} {units}");
    }
    let mut work = Work::default();
    let args: Result<Vec<Exact>, RealError> = parts.map(|t| argument(t, &mut work)).collect();
    let args = match args {
        Ok(args) => args,
        Err(e) => return format!("ERR {}", e.code()),
    };
    if name == "rn34" {
        return match args.first().map(|x| real::to_text(x, &mut work)) {
            Some(Ok(text)) => text,
            Some(Err(e)) => format!("ERR {}", e.code()),
            None => "ERR args".into(),
        };
    }
    match evaluate(name, &args, &mut work).and_then(|e| Ok((real::to_text(&e.value, &mut work)?, e))) {
        Ok((text, e)) => format!(
            "{text} {} {} {} {}",
            u8::from(e.exact),
            e.attempts,
            e.precision,
            work.spent()
        ),
        Err(e) => format!("ERR {}", e.code()),
    }
}

fn main() {
    let stdin = std::io::stdin();
    let stdout = std::io::stdout();
    let mut out = std::io::BufWriter::new(stdout.lock());
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        let _ = writeln!(out, "{}", run(&line));
    }
    let _ = out.flush();
}
