//! The passes: the model evaluated on jets, once per pair of active inputs.
//!
//! Before any pass the program is run once on the estimates (degree zero); that
//! gives the value of every node, and from the value of a function's argument
//! the Taylor coefficients of the function there (`coefficients.rs`), once per
//! node. A pass for the pair of inputs `(i, j)` then sets `X_i = x_i + u_i s`
//! and `X_j = x_j + u_j t` and runs the nodes that depend on `i` or `j` on
//! jets; every other node is the constant it has in the first run, and costs
//! nothing. The jet of the formula holds, as coefficients:
//!
//! ```text
//! c10 = f_i u_i          c01 = f_j u_j
//! c20 = f_ii u_i^2 / 2   c02 = f_jj u_j^2 / 2
//! c30 = f_iii u_i^3 / 6  c03 = f_jjj u_j^3 / 6
//! c11 = f_ij u_i u_j     c21 = f_iij u_i^2 u_j / 2    c12 = f_ijj u_i u_j^2 / 2
//! ```
//!
//! With one active input there is one pass with `t` unused. With `A >= 2`
//! there are `A (A - 1) / 2` passes, and every input's own coefficients are
//! read from the first pass it is in: a coefficient in `s` alone depends only
//! on coefficients in `s` alone (the truncated ring has no way to feed a mixed
//! term back into a pure one), so they are the same bits in every pass that
//! contains the input.
//!
//! Every coefficient carries a bound on its error (`bounded.rs`, `jet.rs`):
//! the nodes that do not vary in a pass are constants with the bound of their
//! value in the run at the estimates, the inputs' jets start from the bounds
//! of their estimates and standard uncertainties, and the tables of the
//! functions from the bounds of their arguments.

use super::bounded::{self, Bounded};
use super::coefficients::{self, Table as Coefficients4};
use super::error::{Fail, Reason};
use super::jet::Jet;
use super::program::{Op, Program};
use super::scalar::SmoothFn;

/// The Taylor coefficients of the function of a node (see `coefficients.rs`).
///
/// A table that cannot be made (an infinite derivative, a logarithm of a
/// non-positive number) is an error held in the table and reported only by a
/// pass that needs it, and a pass needs it only if the argument of the
/// function varies in that pass: `sqrt(0 * x)` has no derivative the
/// pass looks for (SPEC section 4.2: a term whose factor `u'` is zero is not
/// evaluated).
///
/// A power `u ^ v` has two ways to be differentiated, and which one a pass
/// uses depends on whether `v` depends on the two inputs of that pass: when it
/// does not, `u ^ alpha` with the constant `alpha = v` (`fixed`); when it
/// does, `E exp(v ln u)` (`main` is the table of `E exp h`, `log` that of
/// `ln u`).
#[derive(Clone, Copy, Debug)]
pub(super) struct Table {
    main: Result<Coefficients4, Reason>,
    log: Result<Coefficients4, Reason>,
    fixed: Result<Coefficients4, Reason>,
}

impl Default for Table {
    fn default() -> Table {
        let zero = [Bounded::default(); 4];
        Table {
            main: Ok(zero),
            log: Ok(zero),
            fixed: Ok(zero),
        }
    }
}

/// The tables of every node that depends on an active input, from the values
/// of the first run and their bounds.
pub(super) fn build_tables(
    program: &Program,
    values: &[f64],
    bounds: &[f64],
) -> Result<Vec<Table>, Fail> {
    let mut tables = vec![Table::default(); program.ops.len()];
    let at_run = |at: usize| -> Result<Bounded, Fail> {
        Ok(Bounded {
            value: value(values, at)?,
            bound: value(bounds, at)?,
        })
    };
    for (at, op) in program.ops.iter().enumerate() {
        if program.is_constant(at) {
            continue;
        }
        let table = match *op {
            Op::Smooth(function, argument) => Table {
                main: smooth_table(function, at_run(argument)?),
                ..Table::default()
            },
            Op::Power(base, exponent) => {
                let a = at_run(base)?;
                let alpha = at_run(exponent)?;
                let mut table = Table::default();
                if !program.is_constant(base) {
                    table.fixed = coefficients::power(a, alpha);
                }
                if !program.is_constant(exponent) {
                    table.log = if a.value.is_nan() || a.value <= 0.0 {
                        Err(Reason::Undefined)
                    } else if program.is_constant(base) {
                        let zero = Bounded::exact(0.0);
                        Ok([bounded::log(a), zero, zero, zero])
                    } else {
                        coefficients::log(a)
                    };
                    table.main = coefficients::exp_scaled(at_run(at)?);
                }
                table
            }
            _ => continue,
        };
        if let Some(slot) = tables.get_mut(at) {
            *slot = table;
        }
    }
    Ok(tables)
}

fn smooth_table(function: SmoothFn, a: Bounded) -> Result<Coefficients4, Reason> {
    match function {
        SmoothFn::Sqrt => coefficients::sqrt(a),
        SmoothFn::Sin => coefficients::sin(a),
        SmoothFn::Cos => coefficients::cos(a),
        SmoothFn::Tan => coefficients::tan(a),
        SmoothFn::Asin => coefficients::asin(a),
        SmoothFn::Acos => coefficients::acos(a),
        SmoothFn::Atan => coefficients::atan(a),
        SmoothFn::Log => coefficients::log(a),
        SmoothFn::Log10 => coefficients::log10(a),
        SmoothFn::Exp => coefficients::exp(a),
    }
}

fn value(values: &[f64], at: usize) -> Result<f64, Fail> {
    values
        .get(at)
        .copied()
        .ok_or(Fail::Internal("a register is out of range"))
}

/// The coefficients the passes produce, for the active inputs in order.
#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Coefficients {
    /// Positions in the input list of the active inputs.
    pub(super) active: Vec<usize>,
    pub(super) c10: Vec<Bounded>,
    pub(super) c20: Vec<Bounded>,
    pub(super) c30: Vec<Bounded>,
    pub(super) pairs: Vec<PairCoefficients>,
}

/// The mixed coefficients of the active inputs at positions `a < b` (in
/// `Coefficients::active`): `s` belongs to `a` and `t` to `b`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct PairCoefficients {
    pub(super) a: usize,
    pub(super) b: usize,
    pub(super) c11: Bounded,
    pub(super) c21: Bounded,
    pub(super) c12: Bounded,
}

/// What a pass needs: the program, its first-run values, their bounds and
/// the tables, and the estimates and standard uncertainties of the inputs
/// with their bounds.
pub(super) struct Passes<'a> {
    pub(super) program: &'a Program,
    pub(super) values: &'a [f64],
    pub(super) bounds: &'a [f64],
    pub(super) tables: &'a [Table],
    pub(super) estimates: &'a [Bounded],
    pub(super) scales: &'a [Bounded],
}

/// The value of node `at` in the run at the estimates, with its bound.
fn constant(values: &[f64], bounds: &[f64], at: usize) -> Result<Bounded, Fail> {
    Ok(Bounded {
        value: value(values, at)?,
        bound: value(bounds, at)?,
    })
}

fn child(
    jets: &[Jet],
    active: &[bool],
    values: &[f64],
    bounds: &[f64],
    at: usize,
) -> Result<Jet, Fail> {
    if active
        .get(at)
        .copied()
        .ok_or(Fail::Internal("a register is out of range"))?
    {
        jets.get(at)
            .copied()
            .ok_or(Fail::Internal("a register is out of range"))
    } else {
        Ok(Jet::constant(constant(values, bounds, at)?))
    }
}

fn is_active(active: &[bool], at: usize) -> bool {
    active.get(at).copied().unwrap_or(false)
}

impl Passes<'_> {
    /// One pass: `s` for input `first`, `t` for input `second` when given.
    fn pass(
        &self,
        first: usize,
        second: Option<usize>,
        jets: &mut Vec<Jet>,
        active: &mut Vec<bool>,
    ) -> Result<Jet, Fail> {
        let count = self.program.ops.len();
        // A slot is read only where its `active` flag is set in this pass,
        // and every active slot is written before it is read, so the jets
        // of the last pass need not be cleared.
        if jets.len() != count {
            jets.clear();
            jets.resize(count, Jet::default());
        }
        active.clear();
        active.resize(count, false);
        for (at, op) in self.program.ops.iter().enumerate() {
            let touched = self.program.depends_on(at, first)
                || second.is_some_and(|input| self.program.depends_on(at, input));
            if !touched {
                continue;
            }
            if let Some(flag) = active.get_mut(at) {
                *flag = true;
            }
            let table = self
                .tables
                .get(at)
                .ok_or(Fail::Internal("a register is out of range"))?;
            let jet = match *op {
                Op::Input(index) => {
                    let estimate = *self
                        .estimates
                        .get(index)
                        .ok_or(Fail::Internal("input out of range"))?;
                    let scale = *self
                        .scales
                        .get(index)
                        .ok_or(Fail::Internal("input out of range"))?;
                    if index == first {
                        Jet::in_s(estimate, scale)
                    } else {
                        Jet::in_t(estimate, scale)
                    }
                }
                Op::Negate(a) => child(jets, active, self.values, self.bounds, a)?.negate(),
                Op::Add(a, b) => child(jets, active, self.values, self.bounds, a)?.plus(child(
                    jets,
                    active,
                    self.values,
                    self.bounds,
                    b,
                )?),
                Op::Subtract(a, b) => {
                    let difference = child(jets, active, self.values, self.bounds, a)?
                        .subtract(child(jets, active, self.values, self.bounds, b)?);
                    if self.program.same_input(*op) {
                        Jet::constant(Bounded::exact(difference.c00.value))
                    } else {
                        difference
                    }
                }
                Op::Multiply(a, b) => {
                    let left = child(jets, active, self.values, self.bounds, a)?;
                    let right = child(jets, active, self.values, self.bounds, b)?;
                    if !is_active(active, b) {
                        left.scale(constant(self.values, self.bounds, b)?)
                    } else if !is_active(active, a) {
                        right.scale(constant(self.values, self.bounds, a)?)
                    } else {
                        left.multiply(right)
                    }
                }
                Op::Divide(a, b) => {
                    let left = child(jets, active, self.values, self.bounds, a)?;
                    if is_active(active, b) {
                        left.divide(child(jets, active, self.values, self.bounds, b)?)?
                    } else {
                        left.divide_by(constant(self.values, self.bounds, b)?)
                    }
                }
                Op::Smooth(_, a) => {
                    let argument = child(jets, active, self.values, self.bounds, a)?;
                    if argument.is_flat() {
                        Jet::constant(constant(self.values, self.bounds, at)?)
                    } else {
                        argument.compose(&table.main?)
                    }
                }
                Op::Power(a, b) => {
                    let base = child(jets, active, self.values, self.bounds, a)?;
                    if is_active(active, b) {
                        let exponent = child(jets, active, self.values, self.bounds, b)?;
                        if base.is_flat() && exponent.is_flat() {
                            Jet::constant(constant(self.values, self.bounds, at)?)
                        } else {
                            let logarithm = if is_active(active, a) {
                                base.compose(&table.log?)
                            } else {
                                let [ln_base, ..] = table.log?;
                                Jet::constant(ln_base)
                            };
                            exponent.multiply(logarithm).compose(&table.main?)
                        }
                    } else if base.is_flat() {
                        Jet::constant(constant(self.values, self.bounds, at)?)
                    } else {
                        base.compose(&table.fixed?)
                    }
                }
                Op::Const(..)
                | Op::Flat(..)
                | Op::FlatBinary(..)
                | Op::Slot
                | Op::Branch { .. }
                | Op::Move { .. }
                | Op::Jump { .. } => {
                    return Err(Fail::Internal(
                        "an operation without a derivative is active",
                    ));
                }
            };
            if !jet.is_finite() {
                return Err(Reason::Overflow.into());
            }
            if let Some(slot) = jets.get_mut(at) {
                *slot = jet;
            }
        }
        child(jets, active, self.values, self.bounds, self.program.root)
    }

    /// The first-order coefficient `c10 = f_i u_i` of each active input, one
    /// pass of one input each (no pairs): what a caller that only checks the
    /// first-order terms needs ([`super::first_order`]).
    pub(super) fn first_order(&self, active_inputs: &[usize]) -> Result<Vec<Bounded>, Fail> {
        let mut terms = Vec::with_capacity(active_inputs.len());
        let mut jets = Vec::new();
        let mut active = Vec::new();
        for &input in active_inputs {
            terms.push(self.pass(input, None, &mut jets, &mut active)?.c10);
        }
        Ok(terms)
    }

    /// All the passes.
    pub(super) fn coefficients(&self, active_inputs: &[usize]) -> Result<Coefficients, Fail> {
        let count = active_inputs.len();
        let mut result = Coefficients {
            active: active_inputs.to_vec(),
            c10: vec![Bounded::default(); count],
            c20: vec![Bounded::default(); count],
            c30: vec![Bounded::default(); count],
            pairs: Vec::new(),
        };
        let mut jets = Vec::new();
        let mut active = Vec::new();
        match count {
            0 => {}
            1 => {
                let input = *active_inputs.first().ok_or(Fail::Internal("no input"))?;
                let jet = self.pass(input, None, &mut jets, &mut active)?;
                record(&mut result, 0, (jet.c10, jet.c20, jet.c30))?;
            }
            _ => {
                for (a, &first) in active_inputs.iter().enumerate() {
                    for (b, &second) in active_inputs.iter().enumerate().skip(a.saturating_add(1)) {
                        let jet = self.pass(first, Some(second), &mut jets, &mut active)?;
                        if b == a.saturating_add(1) {
                            record(&mut result, a, (jet.c10, jet.c20, jet.c30))?;
                        }
                        if a == 0 {
                            record(&mut result, b, (jet.c01, jet.c02, jet.c03))?;
                        }
                        result.pairs.push(PairCoefficients {
                            a,
                            b,
                            c11: jet.c11,
                            c21: jet.c21,
                            c12: jet.c12,
                        });
                    }
                }
            }
        }
        Ok(result)
    }
}

fn record(
    result: &mut Coefficients,
    at: usize,
    values: (Bounded, Bounded, Bounded),
) -> Result<(), Fail> {
    let missing = Fail::Internal("a coefficient slot is missing");
    *result.c10.get_mut(at).ok_or(missing)? = values.0;
    *result.c20.get_mut(at).ok_or(missing)? = values.1;
    *result.c30.get_mut(at).ok_or(missing)? = values.2;
    Ok(())
}
