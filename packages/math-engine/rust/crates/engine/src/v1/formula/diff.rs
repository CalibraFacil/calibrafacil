//! Sensitivity coefficients by forward-mode automatic differentiation on the
//! engine's own numbers (SPEC 4.2). The rules are in the module
//! documentation of `v1::formula`.

use std::cmp::Ordering;
use std::collections::BTreeMap;

use crate::v1::real::{self, Exact, Work};

use super::arena::{Literal, Node};
use super::eval::{Evaluate, Quantiles, Step, binary_value, call_value, copy, from_real, internal};
use super::{ENTRY_UNITS, EvalError, Formula, Values, index};
use crate::v1::tree::{BinaryOp, Function};

/// A derivative: `(symbol id, ∂/∂symbol)`, sorted by id, no entry exactly
/// zero.
type Sparse = Vec<(u32, Exact)>;

/// A node's value and its derivative.
pub(super) struct Dual {
    value: Exact,
    derivative: Sparse,
}

/// The value of a formula and its sensitivity coefficients.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Differentiated {
    /// The value, exactly as [`Formula::evaluate`] gives it.
    pub value: Exact,
    /// `∂f/∂x` for each wanted symbol, sorted by name, distinct; zero for a
    /// wanted symbol the formula does not use.
    pub sensitivities: Vec<(String, Exact)>,
}

impl Differentiated {
    /// The sensitivity of one wanted symbol.
    #[must_use]
    pub fn sensitivity(&self, symbol: &str) -> Option<&Exact> {
        self.sensitivities
            .binary_search_by(|(name, _)| name.as_str().cmp(symbol))
            .ok()
            .and_then(|i| self.sensitivities.get(i))
            .map(|(_, value)| value)
    }
}

fn charge_entries(count: usize, work: &mut Work) -> Result<(), EvalError> {
    let count = u64::try_from(count).unwrap_or(u64::MAX);
    work.charge(ENTRY_UNITS.saturating_mul(count))
        .map_err(EvalError::Real)
}

/// Every entry times `factor`; nothing when the factor is exactly zero.
fn scale(d: &Sparse, factor: &Exact, work: &mut Work) -> Result<Sparse, EvalError> {
    if factor.is_zero() {
        return Ok(Vec::new());
    }
    charge_entries(d.len(), work)?;
    d.iter()
        .map(|(s, x)| Ok((*s, x.mul(factor, work).map_err(from_real)?)))
        .collect()
}

fn negate(d: Sparse, work: &mut Work) -> Result<Sparse, EvalError> {
    charge_entries(d.len(), work)?;
    d.into_iter()
        .map(|(s, x)| Ok((s, x.neg(work).map_err(from_real)?)))
        .collect()
}

/// `a + b`, or `a − b`; an entry that cancels exactly is dropped.
fn merge(a: Sparse, b: Sparse, subtract: bool, work: &mut Work) -> Result<Sparse, EvalError> {
    if b.is_empty() {
        return Ok(a);
    }
    if a.is_empty() && !subtract {
        return Ok(b);
    }
    charge_entries(a.len().saturating_add(b.len()), work)?;
    let mut out = Vec::with_capacity(a.len().saturating_add(b.len()));
    let mut left = a.into_iter().peekable();
    let mut right = b.into_iter().peekable();
    loop {
        let order = match (left.peek(), right.peek()) {
            (None, None) => break,
            (Some(_), None) => Ordering::Less,
            (None, Some(_)) => Ordering::Greater,
            (Some((x, _)), Some((y, _))) => x.cmp(y),
        };
        match order {
            Ordering::Less => {
                if let Some(entry) = left.next() {
                    out.push(entry);
                }
            }
            Ordering::Greater => {
                if let Some((s, y)) = right.next() {
                    let y = if subtract {
                        y.neg(work).map_err(from_real)?
                    } else {
                        y
                    };
                    out.push((s, y));
                }
            }
            Ordering::Equal => {
                if let (Some((s, x)), Some((_, y))) = (left.next(), right.next()) {
                    let sum = if subtract {
                        x.sub(&y, work)
                    } else {
                        x.add(&y, work)
                    }
                    .map_err(from_real)?;
                    if !sum.is_zero() {
                        out.push((s, sum));
                    }
                }
            }
        }
    }
    Ok(out)
}

/// Every entry divided by `divisor`, which is not zero.
fn divide(d: &Sparse, divisor: &Exact, work: &mut Work) -> Result<Sparse, EvalError> {
    charge_entries(d.len(), work)?;
    d.iter()
        .map(|(s, x)| Ok((*s, x.div(divisor, work).map_err(from_real)?)))
        .collect()
}

/// `factor` times every entry (the factor on the left, as the rule writes
/// it); nothing when the factor is exactly zero.
fn scale_left(factor: &Exact, d: &Sparse, work: &mut Work) -> Result<Sparse, EvalError> {
    if factor.is_zero() {
        return Ok(Vec::new());
    }
    charge_entries(d.len(), work)?;
    d.iter()
        .map(|(s, x)| Ok((*s, factor.mul(x, work).map_err(from_real)?)))
        .collect()
}

fn rounded(result: Result<real::Evaluation, real::RealError>) -> Result<Exact, EvalError> {
    result.map(|e| e.value).map_err(from_real)
}

/// A derivative rule that failed.
enum Fail {
    /// For every quantity of the node's arguments.
    All(EvalError),
    /// For some quantities; the others keep `survivors`.
    Some {
        error: EvalError,
        symbols: Vec<u32>,
        survivors: Sparse,
    },
}

impl From<EvalError> for Fail {
    fn from(error: EvalError) -> Fail {
        Fail::All(error)
    }
}

/// `ERR_DERIVATIVE_UNDEFINED` of `function`, its quantity named when the
/// error is reported.
fn undefined(function: &'static str) -> EvalError {
    EvalError::DerivativeUndefined {
        function,
        quantity: String::new(),
    }
}

/// The symbols of two derivatives, sorted, distinct.
fn keys(a: &Sparse, b: &Sparse) -> Vec<u32> {
    let mut keys: Vec<u32> = a.iter().chain(b).map(|(s, _)| *s).collect();
    keys.sort_unstable();
    keys.dedup();
    keys
}

struct Differentiate<'a> {
    evaluate: Evaluate<'a>,
    wanted: Vec<bool>,
    /// RN34(ln 10), computed at the first `log10` that needs it.
    ln10: Option<Exact>,
    /// For each quantity whose derivative failed, its first failure in the
    /// order of the walk.
    failures: BTreeMap<u32, EvalError>,
}

impl Differentiate<'_> {
    /// A derivative, or what is left of it when it failed: the failure is
    /// kept for each quantity it concerns (`keys`: those of the node's
    /// arguments) and reported once the value is known to exist (module
    /// documentation).
    fn defer(&mut self, derivative: Result<Sparse, Fail>, keys: Vec<u32>) -> Sparse {
        let (error, symbols, survivors) = match derivative {
            Ok(d) => return d,
            Err(Fail::All(error)) => (error, keys, Vec::new()),
            Err(Fail::Some {
                error,
                symbols,
                survivors,
            }) => (error, symbols, survivors),
        };
        for symbol in symbols {
            self.failures.entry(symbol).or_insert_with(|| error.clone());
        }
        survivors
    }

    fn binary_derivative(
        &mut self,
        op: BinaryOp,
        a: Dual,
        b: Dual,
        value: &Exact,
        work: &mut Work,
    ) -> Result<Sparse, Fail> {
        Ok(match op {
            BinaryOp::Add => merge(a.derivative, b.derivative, false, work)?,
            BinaryOp::Subtract => merge(a.derivative, b.derivative, true, work)?,
            BinaryOp::Multiply => {
                // u′ · v + u · v′
                let left = if a.derivative.is_empty() {
                    Vec::new()
                } else {
                    scale(&a.derivative, &b.value, work)?
                };
                let right = if b.derivative.is_empty() {
                    Vec::new()
                } else {
                    scale_left(&a.value, &b.derivative, work)?
                };
                merge(left, right, false, work)?
            }
            BinaryOp::Divide => {
                // (u′ − q · v′) / v, with q the quotient (the node's value).
                let scaled = if b.derivative.is_empty() {
                    Vec::new()
                } else {
                    scale_left(value, &b.derivative, work)?
                };
                let numerator = merge(a.derivative, scaled, true, work)?;
                divide(&numerator, &b.value, work)?
            }
            BinaryOp::Power => self.power(a, b, value, work)?,
        })
    }

    /// The derivative of `u ^ v`, by the rows of SPEC 4.2 and with their
    /// groupings (module documentation).
    fn power(&mut self, a: Dual, b: Dual, value: &Exact, work: &mut Work) -> Result<Sparse, Fail> {
        let (u, du) = (a.value, a.derivative);
        let (v, dv) = (b.value, b.derivative);
        if du.is_empty() && dv.is_empty() {
            return Ok(Vec::new());
        }
        if v.is_integer() {
            // n · u^(n−1) · u′ (+ u^n · RN34(ln u) · v′ when v′ ≠ 0).
            let mut d: Sparse = Vec::new();
            if !du.is_empty() && !v.is_zero() {
                let lower = v.sub(&Exact::one(), work).map_err(from_real)?;
                let power = u.pow_integer(lower.numerator(), work).map_err(from_real)?;
                let factor = v.mul(&power, work).map_err(from_real)?;
                d = scale_left(&factor, &du, work)?;
            }
            if !dv.is_empty() {
                if !u.is_positive() {
                    // The quantities of v′ fail; the others keep their term.
                    let symbols: Vec<u32> = dv.iter().map(|(s, _)| *s).collect();
                    d.retain(|(s, _)| symbols.binary_search(s).is_err());
                    return Err(Fail::Some {
                        error: undefined("pow"),
                        symbols,
                        survivors: d,
                    });
                }
                let ln = rounded(real::log(&u, work))?;
                let factor = value.mul(&ln, work).map_err(from_real)?;
                let term = scale_left(&factor, &dv, work)?;
                d = merge(d, term, false, work)?;
            }
            return Ok(d);
        }
        if u.is_zero() {
            // For each quantity: 0 when v′ = 0 and v > 1, undefined otherwise.
            let above_one =
                v.compare(&Exact::one(), work).map_err(EvalError::Real)? == Ordering::Greater;
            let symbols = if above_one {
                keys(&dv, &Vec::new())
            } else {
                keys(&du, &dv)
            };
            if symbols.is_empty() {
                return Ok(Vec::new());
            }
            return Err(Fail::Some {
                error: undefined("pow"),
                symbols,
                survivors: Vec::new(),
            });
        }
        // RN34(u^v) · (v · u′ / u + RN34(ln u) · v′)
        let mut inner: Sparse = Vec::new();
        if !du.is_empty() {
            let scaled = scale_left(&v, &du, work)?;
            inner = divide(&scaled, &u, work)?;
        }
        if !dv.is_empty() {
            let ln = rounded(real::log(&u, work))?;
            let term = scale_left(&ln, &dv, work)?;
            inner = merge(inner, term, false, work)?;
        }
        Ok(scale_left(value, &inner, work)?)
    }

    /// The derivative of a smooth function of one argument, `value` being
    /// its value at `u`.
    fn chain(
        &mut self,
        function: Function,
        u: &Exact,
        du: &Sparse,
        value: &Exact,
        work: &mut Work,
    ) -> Result<Sparse, Fail> {
        if du.is_empty() {
            return Ok(Vec::new());
        }
        let one = Exact::one();
        match function {
            Function::Sqrt => {
                // u′ / (2 · RN34(√u))
                if value.is_zero() {
                    return Err(Fail::All(undefined(function.name())));
                }
                let twice = Exact::from_i64(2).mul(value, work).map_err(from_real)?;
                Ok(divide(du, &twice, work)?)
            }
            // RN34(exp u) · u′
            Function::Exp => Ok(scale_left(value, du, work)?),
            // u′ / u
            Function::Log => Ok(divide(du, u, work)?),
            Function::Log10 => {
                // u′ / (u · RN34(ln 10))
                let ln10 = match &self.ln10 {
                    Some(ln10) => copy(ln10, work)?,
                    None => {
                        let ln10 = rounded(real::log(&Exact::from_i64(10), work))?;
                        self.ln10 = Some(ln10.clone());
                        ln10
                    }
                };
                let product = u.mul(&ln10, work).map_err(from_real)?;
                Ok(divide(du, &product, work)?)
            }
            // RN34(cos u) · u′
            Function::Sin => Ok(scale_left(&rounded(real::cos(u, work))?, du, work)?),
            // −RN34(sin u) · u′
            Function::Cos => {
                let factor = rounded(real::sin(u, work))?.neg(work).map_err(from_real)?;
                Ok(scale_left(&factor, du, work)?)
            }
            Function::Tan => {
                // (1 + RN34(tan u)²) · u′
                let square = value.mul(value, work).map_err(from_real)?;
                let factor = one.add(&square, work).map_err(from_real)?;
                Ok(scale_left(&factor, du, work)?)
            }
            Function::Asin | Function::Acos => {
                // ±u′ / RN34(√(1 − u²))
                let square = u.mul(u, work).map_err(from_real)?;
                let rest = one.sub(&square, work).map_err(from_real)?;
                let root = rounded(real::sqrt(&rest, work))?;
                if root.is_zero() {
                    return Err(Fail::All(undefined(function.name())));
                }
                let signed = if function == Function::Acos {
                    negate(du.clone(), work)?
                } else {
                    du.clone()
                };
                Ok(divide(&signed, &root, work)?)
            }
            Function::Atan => {
                // u′ / (1 + u²)
                let square = u.mul(u, work).map_err(from_real)?;
                let denominator = one.add(&square, work).map_err(from_real)?;
                Ok(divide(du, &denominator, work)?)
            }
            _ => Err(Fail::All(internal(
                "a chain rule for a function that has none",
            ))),
        }
    }
}

impl Step for Differentiate<'_> {
    type Item = Dual;

    fn literal(&mut self, literal: &Literal, work: &mut Work) -> Result<Dual, EvalError> {
        Ok(Dual {
            value: self.evaluate.literal(literal, work)?,
            derivative: Vec::new(),
        })
    }

    fn variable(&mut self, symbol: u32, work: &mut Work) -> Result<Dual, EvalError> {
        let value = self.evaluate.variable(symbol, work)?;
        let derivative = if self.wanted.get(index(symbol)).copied().unwrap_or(false) {
            charge_entries(1, work)?;
            vec![(symbol, Exact::one())]
        } else {
            Vec::new()
        };
        Ok(Dual { value, derivative })
    }

    fn negate(&mut self, a: Dual, work: &mut Work) -> Result<Dual, EvalError> {
        let value = a.value.neg(work).map_err(from_real)?;
        let symbols = keys(&a.derivative, &Vec::new());
        let derivative = negate(a.derivative, work).map_err(Fail::All);
        let derivative = self.defer(derivative, symbols);
        Ok(Dual { value, derivative })
    }

    fn binary(
        &mut self,
        op: BinaryOp,
        a: Dual,
        b: Dual,
        work: &mut Work,
    ) -> Result<Dual, EvalError> {
        let value = binary_value(op, &a.value, &b.value, work)?;
        let symbols = keys(&a.derivative, &b.derivative);
        let derivative = self.binary_derivative(op, a, b, &value, work);
        let derivative = self.defer(derivative, symbols);
        Ok(Dual { value, derivative })
    }

    fn call(
        &mut self,
        function: Function,
        args: Vec<Dual>,
        work: &mut Work,
    ) -> Result<Dual, EvalError> {
        if function.is_non_smooth() || function == Function::Pi {
            if args.iter().any(|a| !a.derivative.is_empty()) {
                return Err(internal("a wanted symbol inside a non-smooth function"));
            }
            let values: Vec<Exact> = args.into_iter().map(|a| a.value).collect();
            return Ok(Dual {
                value: call_value(function, &values, self.evaluate.quantiles, work)?,
                derivative: Vec::new(),
            });
        }
        let mut args = args.into_iter();
        let (Some(a), None) = (args.next(), args.next()) else {
            return Err(internal("a smooth function without its one argument"));
        };
        let value = call_value(
            function,
            std::slice::from_ref(&a.value),
            self.evaluate.quantiles,
            work,
        )?;
        let symbols = keys(&a.derivative, &Vec::new());
        let derivative = self.chain(function, &a.value, &a.derivative, &value, work);
        let derivative = self.defer(derivative, symbols);
        Ok(Dual { value, derivative })
    }

    fn is_zero(item: &Dual) -> bool {
        item.value.is_zero()
    }
}

impl Formula {
    /// The value of the formula at `values` and, for each symbol of
    /// `wanted`, `∂f/∂symbol` (SPEC 4.2). A symbol that is not wanted is a
    /// constant. A wanted symbol inside the arguments of a non-smooth
    /// function is `ERR_NON_DIFFERENTIABLE_MODEL`, checked after the
    /// symbols are bound and before anything is evaluated. An error of the
    /// value comes before an error of a derivative: a derivative that fails
    /// is reported only when the whole value exists, for the first quantity
    /// by name whose derivative fails.
    pub fn differentiate<V: Values + ?Sized, S: AsRef<str>>(
        &self,
        values: &V,
        wanted: &[S],
        quantiles: &dyn Quantiles,
        work: &mut Work,
    ) -> Result<Differentiated, EvalError> {
        let bound = self.bind(values)?;
        let mut mask = vec![false; self.symbols.len()];
        let mut names: Vec<&str> = wanted.iter().map(AsRef::as_ref).collect();
        names.sort_unstable();
        names.dedup();
        charge_entries(names.len(), work)?;
        for name in &names {
            if let Ok(i) = self
                .symbols
                .binary_search_by(|(symbol, _)| symbol.as_str().cmp(name))
                && let Some(slot) = mask.get_mut(i)
            {
                *slot = true;
            }
        }
        self.check_differentiable(&mask, work)?;
        let mut step = Differentiate {
            evaluate: Evaluate {
                values: bound,
                quantiles,
            },
            wanted: mask,
            ln10: None,
            failures: BTreeMap::new(),
        };
        let result = self.walk(&mut step, work)?;
        // The first quantity by name whose derivative failed, and its first
        // failure; an undefined derivative names that quantity.
        if let Some((symbol, error)) = step.failures.into_iter().next() {
            return Err(match error {
                EvalError::DerivativeUndefined { function, .. } => EvalError::DerivativeUndefined {
                    function,
                    quantity: self
                        .symbols
                        .get(index(symbol))
                        .map(|(name, _)| name.clone())
                        .unwrap_or_default(),
                },
                other => other,
            });
        }
        let mut derivative = result.derivative.into_iter().peekable();
        let mut sensitivities = Vec::with_capacity(names.len());
        for name in names {
            let id = self
                .symbols
                .binary_search_by(|(symbol, _)| symbol.as_str().cmp(name))
                .ok()
                .and_then(|i| u32::try_from(i).ok());
            let mut value = Exact::zero();
            if let Some(id) = id {
                while derivative.peek().is_some_and(|(s, _)| *s < id) {
                    derivative.next();
                }
                if let Some((_, d)) = derivative.next_if(|(s, _)| *s == id) {
                    value = d;
                }
            }
            sensitivities.push((name.to_owned(), value));
        }
        Ok(Differentiated {
            value: result.value,
            sensitivities,
        })
    }

    /// `ERR_NON_DIFFERENTIABLE_MODEL` for the first wanted symbol inside a
    /// non-smooth call: the outermost such calls, left to right, and within
    /// one the first wanted symbol written.
    fn check_differentiable(&self, wanted: &[bool], work: &mut Work) -> Result<(), EvalError> {
        if !self.non_smooth.symbols.iter().any(|name| {
            self.symbols
                .binary_search_by(|(symbol, _)| symbol.as_str().cmp(name))
                .ok()
                .and_then(|i| wanted.get(i).copied())
                .unwrap_or(false)
        }) {
            return Ok(());
        }
        charge_entries(self.nodes.len(), work)?;
        for (i, node) in self.nodes.iter().enumerate() {
            let Node::Call { function, .. } = node else {
                continue;
            };
            if !function.is_non_smooth() || self.inside_non_smooth.get(i).copied().unwrap_or(true) {
                continue;
            }
            let start = self.starts.get(i).map_or(i, |&s| index(s));
            for leaf in self.nodes.get(start..i).unwrap_or_default() {
                if let Node::Variable(symbol) = leaf
                    && wanted.get(index(*symbol)).copied().unwrap_or(false)
                {
                    let quantity = self
                        .symbols
                        .get(index(*symbol))
                        .map(|(name, _)| name.clone())
                        .unwrap_or_default();
                    return Err(EvalError::NonDifferentiable {
                        function: *function,
                        quantity,
                    });
                }
            }
        }
        Err(internal(
            "a wanted symbol inside a non-smooth call that was not found",
        ))
    }
}
