//! Generated formulas against references written independently of the
//! module: a recursive-descent parser of SPEC 3's grammar, an evaluator and a
//! symbolic differentiator on `num-bigint` rationals.

use std::cmp::Ordering;
use std::collections::BTreeMap;

use num_bigint::{BigInt as Num, Sign};
use num_integer::Integer;

use crate::v1::formula::{
    BinaryOp, EvalError, Formula, FormulaLimits, Function, NoQuantiles, View,
};
use crate::v1::real::Work;

use super::support::Rng;

// --- rationals ---------------------------------------------------------------

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Rat {
    pub n: Num,
    pub d: Num,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum RefError {
    DivisionByZero,
    TooLarge,
}

const CAP_BITS: u64 = 16384;

impl Rat {
    pub fn new(n: Num, d: Num) -> Result<Rat, RefError> {
        if d == Num::ZERO {
            return Err(RefError::DivisionByZero);
        }
        let g = n.gcd(&d);
        let (mut n, mut d) = (n / &g, d / &g);
        if d.sign() == Sign::Minus {
            n = -n;
            d = -d;
        }
        if n.bits() > CAP_BITS || d.bits() > CAP_BITS {
            return Err(RefError::TooLarge);
        }
        Ok(Rat { n, d })
    }
    pub fn int(i: i64) -> Rat {
        Rat {
            n: Num::from(i),
            d: Num::from(1),
        }
    }
    pub fn is_zero(&self) -> bool {
        self.n == Num::ZERO
    }
    pub fn add(&self, o: &Rat) -> Result<Rat, RefError> {
        Rat::new(&self.n * &o.d + &o.n * &self.d, &self.d * &o.d)
    }
    pub fn sub(&self, o: &Rat) -> Result<Rat, RefError> {
        Rat::new(&self.n * &o.d - &o.n * &self.d, &self.d * &o.d)
    }
    pub fn mul(&self, o: &Rat) -> Result<Rat, RefError> {
        Rat::new(&self.n * &o.n, &self.d * &o.d)
    }
    pub fn div(&self, o: &Rat) -> Result<Rat, RefError> {
        Rat::new(&self.n * &o.d, &self.d * &o.n)
    }
    pub fn neg(&self) -> Rat {
        Rat {
            n: -&self.n,
            d: self.d.clone(),
        }
    }
    pub fn cmp(&self, o: &Rat) -> Ordering {
        (&self.n * &o.d).cmp(&(&o.n * &self.d))
    }
    pub fn floor(&self) -> Rat {
        Rat {
            n: self.n.div_floor(&self.d),
            d: Num::from(1),
        }
    }
    pub fn pow(&self, e: &Rat) -> Result<Rat, RefError> {
        assert_eq!(e.d, Num::from(1), "rational exponents only");
        let k = i64::try_from(&e.n).map_err(|_| RefError::TooLarge)?;
        if k == 0 {
            return Ok(Rat::int(1));
        }
        if self.is_zero() {
            return if k < 0 {
                Err(RefError::DivisionByZero)
            } else {
                Ok(Rat::int(0))
            };
        }
        let m = u32::try_from(k.unsigned_abs()).map_err(|_| RefError::TooLarge)?;
        if self.n.bits().max(self.d.bits()) > 1 && u64::from(m) > CAP_BITS {
            return Err(RefError::TooLarge);
        }
        let (n, d) = (self.n.pow(m), self.d.pow(m));
        if k < 0 {
            Rat::new(d, n)
        } else {
            Rat::new(n, d)
        }
    }
    pub fn key(&self) -> (String, String) {
        (self.n.to_string(), self.d.to_string())
    }
}

/// A literal's value, read digit by digit (independently of the module).
fn literal_rat(text: &str) -> Option<Rat> {
    let (mantissa, exponent) = match text.find(['e', 'E']) {
        Some(i) => (&text[..i], text[i + 1..].parse::<i64>().ok()?),
        None => (text, 0),
    };
    let (int, frac) = mantissa.split_once('.').unwrap_or((mantissa, ""));
    let digits = format!("{int}{frac}");
    let n = Num::parse_bytes(
        if digits.is_empty() {
            b"0"
        } else {
            digits.as_bytes()
        },
        10,
    )?;
    let scale = exponent.checked_sub(i64::try_from(frac.len()).ok()?)?;
    if scale.abs() > 20_000 {
        return None;
    }
    let ten = Num::from(10);
    let power = ten.pow(u32::try_from(scale.abs()).ok()?);
    if scale >= 0 {
        Rat::new(n * power, Num::from(1)).ok()
    } else {
        Rat::new(n, power).ok()
    }
}

// --- trees -----------------------------------------------------------------

/// A tree as the tests see it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum S {
    Lit(Rat),
    Var(String),
    Neg(Box<S>),
    Bin(BinaryOp, Box<S>, Box<S>),
    Call(Function, Vec<S>),
}

/// The module's tree, read through its public view.
pub fn from_formula(f: &Formula) -> S {
    fn go(f: &Formula, id: u32) -> S {
        match f.node(id).unwrap() {
            View::Literal { value, .. } => S::Lit(Rat {
                n: Num::parse_bytes(value.numerator().to_decimal_string().as_bytes(), 10).unwrap(),
                d: Num::parse_bytes(value.denominator().to_decimal_string().as_bytes(), 10)
                    .unwrap(),
            }),
            View::Variable(name) => S::Var(name.to_owned()),
            View::Negate(c) => S::Neg(Box::new(go(f, c))),
            View::Binary(op, l, r) => S::Bin(op, Box::new(go(f, l)), Box::new(go(f, r))),
            View::Call(function, args) => {
                S::Call(function, args.iter().map(|&a| go(f, a)).collect())
            }
        }
    }
    go(f, f.root())
}

// --- a recursive-descent parser of the grammar ----------------------------

#[derive(Clone, Debug, PartialEq)]
enum Tok {
    Num(String),
    Id(String),
    Op(char),
}

fn lex(text: &str) -> Option<Vec<Tok>> {
    let b = text.as_bytes();
    let mut i = 0;
    let mut out = Vec::new();
    let digit = |i: usize| b.get(i).is_some_and(u8::is_ascii_digit);
    while i < b.len() {
        let c = b[i];
        if matches!(c, b' ' | b'\t' | b'\n' | b'\r') {
            i += 1;
        } else if c.is_ascii_digit() || (c == b'.' && digit(i + 1)) {
            let s = i;
            while digit(i) {
                i += 1;
            }
            if b.get(i) == Some(&b'.') && digit(i + 1) {
                i += 1;
                while digit(i) {
                    i += 1;
                }
            }
            if matches!(b.get(i), Some(b'e' | b'E')) {
                let mut j = i + 1;
                if matches!(b.get(j), Some(b'+' | b'-')) {
                    j += 1;
                }
                if digit(j) {
                    while digit(j) {
                        j += 1;
                    }
                    i = j;
                }
            }
            out.push(Tok::Num(text[s..i].to_owned()));
        } else if c.is_ascii_alphabetic() || c == b'_' {
            let s = i;
            while b
                .get(i)
                .is_some_and(|c| c.is_ascii_alphanumeric() || *c == b'_')
            {
                i += 1;
            }
            out.push(Tok::Id(text[s..i].to_owned()));
        } else if b"+-*/^(),".contains(&c) {
            out.push(Tok::Op(char::from(c)));
            i += 1;
        } else {
            return None;
        }
    }
    Some(out)
}

struct Rd {
    t: Vec<Tok>,
    i: usize,
}

impl Rd {
    fn peek(&self) -> Option<&Tok> {
        self.t.get(self.i)
    }
    fn is(&self, c: char) -> bool {
        self.peek() == Some(&Tok::Op(c))
    }
    fn sum(&mut self) -> Option<S> {
        let mut n = self.product()?;
        while self.is('+') || self.is('-') {
            let op = if self.is('+') {
                BinaryOp::Add
            } else {
                BinaryOp::Subtract
            };
            self.i += 1;
            let r = self.product()?;
            n = S::Bin(op, Box::new(n), Box::new(r));
        }
        Some(n)
    }
    fn product(&mut self) -> Option<S> {
        let mut n = self.unary()?;
        while self.is('*') || self.is('/') {
            let op = if self.is('*') {
                BinaryOp::Multiply
            } else {
                BinaryOp::Divide
            };
            self.i += 1;
            let r = self.unary()?;
            n = S::Bin(op, Box::new(n), Box::new(r));
        }
        Some(n)
    }
    fn unary(&mut self) -> Option<S> {
        if self.is('+') {
            self.i += 1;
            return self.unary();
        }
        if self.is('-') {
            self.i += 1;
            return Some(S::Neg(Box::new(self.unary()?)));
        }
        self.power()
    }
    fn power(&mut self) -> Option<S> {
        let base = self.primary()?;
        if self.is('^') {
            self.i += 1;
            let e = self.unary()?;
            return Some(S::Bin(BinaryOp::Power, Box::new(base), Box::new(e)));
        }
        Some(base)
    }
    fn primary(&mut self) -> Option<S> {
        match self.peek()?.clone() {
            Tok::Num(text) => {
                self.i += 1;
                Some(S::Lit(literal_rat(&text)?))
            }
            Tok::Id(name) => {
                self.i += 1;
                if !self.is('(') {
                    return Some(S::Var(name));
                }
                let function = Function::from_name(&name)?;
                self.i += 1;
                let mut args = Vec::new();
                if self.is(')') {
                    self.i += 1;
                } else {
                    loop {
                        args.push(self.sum()?);
                        if self.is(',') {
                            self.i += 1;
                            continue;
                        }
                        if !self.is(')') {
                            return None;
                        }
                        self.i += 1;
                        break;
                    }
                }
                if !function.arity().allows(args.len()) {
                    return None;
                }
                Some(S::Call(function, args))
            }
            Tok::Op('(') => {
                self.i += 1;
                let e = self.sum()?;
                if !self.is(')') {
                    return None;
                }
                self.i += 1;
                Some(e)
            }
            Tok::Op(_) => None,
        }
    }
}

pub fn reference_parse(text: &str) -> Option<S> {
    let mut rd = Rd {
        t: lex(text)?,
        i: 0,
    };
    let tree = rd.sum()?;
    (rd.i == rd.t.len()).then_some(tree)
}

// --- generators --------------------------------------------------------------

const NAMES: [&str; 6] = ["x", "y", "z", "a1", "_b", "Q"];
const CONSTANT_NAMES: [&str; 2] = ["c", "k"];

/// A literal, spelled in one of the ways that write its value.
fn literal(rng: &mut Rng) -> String {
    let int_digits = rng.index(4);
    let frac_digits = rng.index(4);
    let digit = |rng: &mut Rng| char::from(b'0' + u8::try_from(rng.below(10)).unwrap());
    let int: String = (0..int_digits).map(|_| digit(rng)).collect();
    let frac: String = (0..frac_digits).map(|_| digit(rng)).collect();
    let mut text = match (int.is_empty(), frac.is_empty()) {
        (true, true) => digit(rng).to_string(),
        (false, true) => int,
        (true, false) => format!(".{frac}"),
        (false, false) => format!("{int}.{frac}"),
    };
    if rng.chance(1, 4) {
        let e = rng.below(7);
        let sign = *rng.pick(&["", "+", "-"]);
        let letter = *rng.pick(&["e", "E"]);
        let zeros = if rng.chance(1, 5) { "0" } else { "" };
        text = format!("{text}{letter}{sign}{zeros}{e}");
    }
    text
}

/// A tree with its written literals, for rendering.
#[derive(Clone, Debug)]
pub enum G {
    Lit(String),
    Var(String),
    Neg(Box<G>),
    Bin(BinaryOp, Box<G>, Box<G>),
    Call(Function, Vec<G>),
}

impl G {
    pub fn tree(&self) -> S {
        match self {
            G::Lit(t) => S::Lit(literal_rat(t).expect("a generated literal")),
            G::Var(n) => S::Var(n.clone()),
            G::Neg(a) => S::Neg(Box::new(a.tree())),
            G::Bin(op, a, b) => S::Bin(*op, Box::new(a.tree()), Box::new(b.tree())),
            G::Call(f, args) => S::Call(*f, args.iter().map(G::tree).collect()),
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Shape {
    /// Allow the rounded functions.
    pub irrational: bool,
    /// Non-smooth calls take only constant symbols (`c`, `k`) and literals.
    pub smooth_in_names: bool,
}

pub fn generate(rng: &mut Rng, depth: u32, shape: Shape, constant: bool) -> G {
    let names: &[&str] = if constant { &CONSTANT_NAMES } else { &NAMES };
    if depth == 0 || rng.chance(1, 4) {
        return if rng.chance(1, 2) {
            G::Lit(literal(rng))
        } else {
            G::Var((*rng.pick(names)).to_owned())
        };
    }
    let next = depth - 1;
    match rng.below(if shape.irrational { 14 } else { 10 }) {
        0 => G::Neg(Box::new(generate(rng, next, shape, constant))),
        1..=4 => {
            let op = *rng.pick(&[
                BinaryOp::Add,
                BinaryOp::Subtract,
                BinaryOp::Multiply,
                BinaryOp::Divide,
            ]);
            G::Bin(
                op,
                Box::new(generate(rng, next, shape, constant)),
                Box::new(generate(rng, next, shape, constant)),
            )
        }
        5 | 6 => {
            let base = generate(rng, next, shape, constant);
            if shape.irrational && rng.chance(1, 2) {
                let e = match rng.below(3) {
                    0 => G::Lit((*rng.pick(&["0.5", "1.5", "2.5", "0.3", "1", "2"])).to_owned()),
                    1 => G::Neg(Box::new(G::Lit("0.5".to_owned()))),
                    _ => G::Var((*rng.pick(names)).to_owned()),
                };
                return G::Bin(BinaryOp::Power, Box::new(base), Box::new(e));
            }
            let exponent = rng.below(8);
            let lit = G::Lit(exponent.to_string());
            let e = if rng.chance(1, 3) && exponent > 0 {
                G::Neg(Box::new(G::Lit((exponent % 4).max(1).to_string())))
            } else {
                lit
            };
            G::Bin(BinaryOp::Power, Box::new(base), Box::new(e))
        }
        7..=9 => {
            let function = *rng.pick(&[
                Function::Abs,
                Function::Floor,
                Function::Ceil,
                Function::Round,
                Function::Min,
                Function::Max,
                Function::IfZero,
            ]);
            let inner = constant || shape.smooth_in_names;
            let count = match function {
                Function::IfZero => 3,
                Function::Min | Function::Max => 1 + rng.index(3),
                _ => 1,
            };
            G::Call(
                function,
                (0..count)
                    .map(|_| generate(rng, next, shape, inner))
                    .collect(),
            )
        }
        _ => {
            let function = *rng.pick(&[
                Function::Sqrt,
                Function::Exp,
                Function::Log,
                Function::Log10,
                Function::Sin,
                Function::Cos,
                Function::Tan,
                Function::Asin,
                Function::Acos,
                Function::Atan,
                Function::Pi,
            ]);
            if function == Function::Pi {
                return G::Call(function, Vec::new());
            }
            G::Call(function, vec![generate(rng, next, shape, constant)])
        }
    }
}

fn space(rng: &mut Rng) -> &'static str {
    if rng.chance(1, 3) {
        rng.pick(&[" ", "  ", "\t", "\n", "\r\n"])
    } else {
        ""
    }
}

/// Text that reads as the tree: every operand that is not an atom in
/// parentheses, plus random whitespace, parentheses and unary plus signs.
pub fn render(g: &G, rng: &mut Rng) -> String {
    let body = match g {
        G::Lit(t) => t.clone(),
        G::Var(n) => n.clone(),
        G::Neg(a) => format!("-{}{}", space(rng), operand(a, rng)),
        G::Bin(op, a, b) => format!(
            "{}{}{}{}{}",
            operand(a, rng),
            space(rng),
            op.symbol(),
            space(rng),
            operand(b, rng)
        ),
        G::Call(f, args) => {
            let args: Vec<String> = args
                .iter()
                .map(|a| format!("{}{}{}", space(rng), render(a, rng), space(rng)))
                .collect();
            format!("{}{}({})", f.name(), space(rng), args.join(","))
        }
    };
    let mut text = body;
    for _ in 0..rng.below(3) {
        if rng.chance(1, 3) {
            text = format!("({}{text}{})", space(rng), space(rng));
        }
    }
    text
}

fn operand(g: &G, rng: &mut Rng) -> String {
    let atom = matches!(g, G::Lit(_) | G::Var(_) | G::Call(..));
    let inner = render(g, rng);
    let text = if atom { inner } else { format!("({inner})") };
    if rng.chance(1, 8) {
        format!("+{}{text}", space(rng))
    } else {
        text
    }
}

/// Grammar-driven text: valid by construction, with the operators where
/// precedence decides the tree.
fn text_of_grammar(rng: &mut Rng, depth: u32) -> String {
    fn sum(rng: &mut Rng, depth: u32) -> String {
        let mut out = product(rng, depth);
        for _ in 0..rng.below(3) {
            out.push_str(rng.pick(&["+", "-", " + ", " - "]));
            out.push_str(&product(rng, depth));
        }
        out
    }
    fn product(rng: &mut Rng, depth: u32) -> String {
        let mut out = unary(rng, depth);
        for _ in 0..rng.below(3) {
            out.push_str(rng.pick(&["*", "/"]));
            out.push_str(&unary(rng, depth));
        }
        out
    }
    fn unary(rng: &mut Rng, depth: u32) -> String {
        let mut out = String::new();
        for _ in 0..rng.below(3) {
            out.push_str(rng.pick(&["-", "+", "-"]));
        }
        out.push_str(&power(rng, depth));
        out
    }
    fn power(rng: &mut Rng, depth: u32) -> String {
        let mut out = primary(rng, depth);
        if rng.chance(1, 3) {
            out.push('^');
            out.push_str(&unary(rng, depth.saturating_sub(1)));
        }
        out
    }
    fn primary(rng: &mut Rng, depth: u32) -> String {
        if depth == 0 {
            return if rng.chance(1, 2) {
                literal(rng)
            } else {
                (*rng.pick(&NAMES)).to_owned()
            };
        }
        match rng.below(5) {
            0 => literal(rng),
            1 => (*rng.pick(&NAMES)).to_owned(),
            2 => format!("({})", sum(rng, depth - 1)),
            3 => {
                let f = *rng.pick(&["min", "max"]);
                let n = 1 + rng.index(3);
                let args: Vec<String> = (0..n).map(|_| sum(rng, depth - 1)).collect();
                format!("{f}({})", args.join(","))
            }
            _ => format!(
                "{}({})",
                rng.pick(&["sqrt", "abs", "sin"]),
                sum(rng, depth - 1)
            ),
        }
    }
    sum(rng, depth)
}

// --- reference evaluation and differentiation ---------------------------------

pub fn reference_eval(s: &S, env: &BTreeMap<String, Rat>) -> Result<Rat, RefError> {
    Ok(match s {
        S::Lit(r) => r.clone(),
        S::Var(n) => env[n].clone(),
        S::Neg(a) => reference_eval(a, env)?.neg(),
        S::Bin(op, a, b) => {
            let (x, y) = (reference_eval(a, env)?, reference_eval(b, env)?);
            match op {
                BinaryOp::Add => x.add(&y)?,
                BinaryOp::Subtract => x.sub(&y)?,
                BinaryOp::Multiply => x.mul(&y)?,
                BinaryOp::Divide => x.div(&y)?,
                BinaryOp::Power => x.pow(&y)?,
            }
        }
        S::Call(Function::IfZero, args) => {
            if reference_eval(&args[0], env)?.is_zero() {
                reference_eval(&args[1], env)?
            } else {
                reference_eval(&args[2], env)?
            }
        }
        S::Call(f, args) => {
            let vals: Vec<Rat> = args
                .iter()
                .map(|a| reference_eval(a, env))
                .collect::<Result<_, _>>()?;
            let x = &vals[0];
            match f {
                Function::Abs => {
                    if x.n.sign() == Sign::Minus {
                        x.neg()
                    } else {
                        x.clone()
                    }
                }
                Function::Floor => x.floor(),
                Function::Ceil => x.neg().floor().neg(),
                Function::Round => x.add(&Rat::new(Num::from(1), Num::from(2))?)?.floor(),
                Function::Min => vals.iter().min_by(|a, b| a.cmp(b)).unwrap().clone(),
                Function::Max => vals.iter().rev().max_by(|a, b| a.cmp(b)).unwrap().clone(),
                _ => panic!("not rational: {f}"),
            }
        }
    })
}

/// The symbolic derivative of a smooth rational tree (exponents are integer
/// literals or their negations; non-smooth calls hold no symbol of `x`).
pub fn derivative(s: &S, x: &str) -> S {
    let zero = || S::Lit(Rat::int(0));
    let b = Box::new;
    match s {
        S::Lit(_) => zero(),
        S::Var(n) => S::Lit(Rat::int(i64::from(n == x))),
        S::Neg(a) => S::Neg(b(derivative(a, x))),
        S::Bin(op, u, v) => {
            let (du, dv) = (derivative(u, x), derivative(v, x));
            match op {
                BinaryOp::Add | BinaryOp::Subtract => S::Bin(*op, b(du), b(dv)),
                BinaryOp::Multiply => S::Bin(
                    BinaryOp::Add,
                    b(S::Bin(BinaryOp::Multiply, b(du), v.clone())),
                    b(S::Bin(BinaryOp::Multiply, u.clone(), b(dv))),
                ),
                BinaryOp::Divide => S::Bin(
                    BinaryOp::Divide,
                    b(S::Bin(
                        BinaryOp::Subtract,
                        b(S::Bin(BinaryOp::Multiply, b(du), v.clone())),
                        b(S::Bin(BinaryOp::Multiply, u.clone(), b(dv))),
                    )),
                    b(S::Bin(BinaryOp::Multiply, v.clone(), v.clone())),
                ),
                BinaryOp::Power => {
                    let n = reference_eval(v, &BTreeMap::new()).unwrap();
                    if n.is_zero() {
                        return zero();
                    }
                    let lower = n.sub(&Rat::int(1)).unwrap();
                    S::Bin(
                        BinaryOp::Multiply,
                        b(S::Bin(
                            BinaryOp::Multiply,
                            b(S::Lit(n)),
                            b(S::Bin(BinaryOp::Power, u.clone(), b(S::Lit(lower)))),
                        )),
                        b(du),
                    )
                }
            }
        }
        S::Call(..) => zero(),
    }
}

fn env_values(
    rng: &mut Rng,
) -> (
    BTreeMap<String, Rat>,
    BTreeMap<String, crate::v1::real::Exact>,
) {
    let mut rats = BTreeMap::new();
    let mut exacts = BTreeMap::new();
    for name in NAMES.iter().chain(&CONSTANT_NAMES) {
        let n = i64::try_from(rng.below(41)).unwrap() - 20;
        let d = i64::try_from(rng.below(9)).unwrap() + 1;
        let r = Rat::new(Num::from(n), Num::from(d)).unwrap();
        let text = format!("{n}/{d}");
        rats.insert((*name).to_owned(), r);
        exacts.insert((*name).to_owned(), super::support::exact(&text));
    }
    (rats, exacts)
}

fn exact_key(x: &crate::v1::real::Exact) -> (String, String) {
    (
        x.numerator().to_decimal_string(),
        x.denominator().to_decimal_string(),
    )
}

// --- the properties ----------------------------------------------------------

fn count() -> u64 {
    std::env::var("V1_FORMULA_PROPERTY_CASES")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(3000)
}

#[test]
fn generated_trees_parse_back_from_their_text_and_normal_form() {
    let mut rng = Rng(0x5EED_0001);
    let shape = Shape {
        irrational: true,
        smooth_in_names: false,
    };
    for case in 0..count() {
        let g = generate(&mut rng, 1 + u32::try_from(case % 6).unwrap(), shape, false);
        let text = render(&g, &mut rng);
        let f = Formula::parse(&text, &FormulaLimits::CEILING)
            .unwrap_or_else(|e| panic!("{text:?}: {e}"));
        assert_eq!(from_formula(&f), g.tree(), "{text:?}");
        let back = Formula::parse(f.normal_form(), &FormulaLimits::UNBOUNDED)
            .unwrap_or_else(|e| panic!("{:?}: {e}", f.normal_form()));
        assert_eq!(back, f, "{text:?} → {:?}", f.normal_form());
        assert_eq!(back.normal_form(), f.normal_form());
        assert_eq!(
            reference_parse(f.normal_form()),
            Some(g.tree()),
            "{:?}",
            f.normal_form()
        );
        assert_eq!(back.node_count(), f.node_count());
        assert_eq!(back.depth(), f.depth());
        // Whitespace is never in a normal form; it never starts with `+`.
        assert!(!f.normal_form().contains([' ', '\t', '\n', '\r']));
        assert!(!f.normal_form().starts_with('+'));
    }
}

#[test]
fn the_parser_builds_the_grammars_tree() {
    let mut rng = Rng(0x5EED_0002);
    let mut accepted = 0;
    let mut rejected = 0;
    for case in 0..count() * 3 {
        let mut text = text_of_grammar(&mut rng, u32::try_from(case % 4).unwrap());
        if case % 3 == 2 && !text.is_empty() {
            // A mutation: both parsers must agree on whether it is a formula.
            let bytes = text.as_bytes();
            let at = rng.index(bytes.len());
            let mut b = bytes.to_vec();
            match rng.below(3) {
                0 => {
                    b.remove(at);
                }
                1 => b.insert(at, *rng.pick(b"+-*/^(),.e1x ")),
                _ => b[at] = *rng.pick(b"+-*/^(),.e1x "),
            }
            text = String::from_utf8(b).unwrap();
        }
        let mine = Formula::parse(&text, &FormulaLimits::UNBOUNDED);
        let reference = reference_parse(&text);
        match (&mine, &reference) {
            (Ok(f), Some(tree)) => {
                assert_eq!(&from_formula(f), tree, "{text:?}");
                accepted += 1;
            }
            (Err(_), None) => rejected += 1,
            _ => panic!("{text:?}: {mine:?} against {reference:?}"),
        }
    }
    assert!(accepted > 1000 && rejected > 100, "{accepted} {rejected}");
}

#[test]
fn evaluation_agrees_with_an_independent_evaluator() {
    let mut rng = Rng(0x5EED_0003);
    let shape = Shape {
        irrational: false,
        smooth_in_names: false,
    };
    let mut tally = BTreeMap::<&str, u32>::new();
    for case in 0..count() {
        let g = generate(&mut rng, 1 + u32::try_from(case % 7).unwrap(), shape, false);
        let text = render(&g, &mut rng);
        let f = Formula::parse(&text, &FormulaLimits::CEILING).unwrap();
        let (rats, exacts) = env_values(&mut rng);
        let reference = reference_eval(&g.tree(), &rats);
        let mine = f.evaluate(&exacts, &NoQuantiles, &mut Work::default());
        match (&reference, &mine) {
            (Ok(r), Ok(m)) => {
                assert_eq!(r.key(), exact_key(m), "{text}");
                *tally.entry("value").or_default() += 1;
            }
            (Err(RefError::DivisionByZero), Err(EvalError::DivisionByZero)) => {
                *tally.entry("division by zero").or_default() += 1;
            }
            (Err(RefError::TooLarge), Err(e)) if e.code() == "ERR_RESULT_RANGE" => {
                *tally.entry("too large").or_default() += 1;
            }
            _ => panic!("{text}: {reference:?} against {mine:?}"),
        }
    }
    assert!(tally["value"] > 1000, "{tally:?}");
}

#[test]
fn derivatives_agree_with_symbolic_derivatives() {
    let mut rng = Rng(0x5EED_0004);
    let shape = Shape {
        irrational: false,
        smooth_in_names: true,
    };
    let mut compared = 0;
    for case in 0..count() {
        let g = generate(&mut rng, 1 + u32::try_from(case % 6).unwrap(), shape, false);
        let tree = g.tree();
        let text = render(&g, &mut rng);
        let f = Formula::parse(&text, &FormulaLimits::CEILING).unwrap();
        let (rats, exacts) = env_values(&mut rng);
        let wanted: Vec<&str> = NAMES.iter().copied().filter(|_| rng.chance(2, 3)).collect();
        let Ok(value) = reference_eval(&tree, &rats) else {
            continue;
        };
        let result = f
            .differentiate(&exacts, &wanted, &NoQuantiles, &mut Work::default())
            .unwrap_or_else(|e| panic!("{text}: {e}"));
        assert_eq!(exact_key(&result.value), value.key());
        for (name, d) in &result.sensitivities {
            let expected = reference_eval(&derivative(&tree, name), &rats)
                .unwrap_or_else(|e| panic!("{text} d/d{name}: {e:?}"));
            assert_eq!(exact_key(d), expected.key(), "{text} d/d{name}");
            compared += 1;
        }
    }
    assert!(compared > 3000, "{compared}");
}
