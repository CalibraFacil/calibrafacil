//! The passes: the model evaluated on jets, once per pair of directions.
//!
//! Before any pass the program is run once on the estimates (degree zero); that
//! gives the value of every node, and from the value of a function's argument
//! the Taylor coefficients of the function there (`coefficients.rs`), once per
//! node. A *direction* is a vector of scales over the inputs: an independent
//! input `i` is the direction `u_i e_i`, and a group of correlated inputs
//! gives one direction per column of a factor of its covariance matrix
//! (`whiten.rs`), so that `X = x + sum_k d_k z_k` with the `z_k` independent.
//! A pass for the pair of directions `(d, e)` then sets `X = x + d s + e t`
//! and runs the nodes that depend on an input either direction moves on
//! jets; every other node is the constant it has in the first run, and costs
//! nothing. For the directions of two independent inputs `(i, j)` the jet of
//! the formula holds, as coefficients:
//!
//! ```text
//! c10 = f_i u_i          c01 = f_j u_j
//! c20 = f_ii u_i^2 / 2   c02 = f_jj u_j^2 / 2
//! c30 = f_iii u_i^3 / 6  c03 = f_jjj u_j^3 / 6
//! c11 = f_ij u_i u_j     c21 = f_iij u_i^2 u_j / 2    c12 = f_ijj u_i u_j^2 / 2
//! ```
//!
//! and for directions in general the same with every derivative taken along
//! the directions (`c10 = f'(x)[d]`, `c11 = f''(x)[d, e]`, ...).
//!
//! With one direction there is one pass with `t` unused. With `A >= 2`
//! there are `A (A - 1) / 2` passes, and every direction's own coefficients are
//! read from the first pass it is in: a coefficient in `s` alone depends only
//! on coefficients in `s` alone (the truncated ring has no way to feed a mixed
//! term back into a pure one), so they are the same bits in every pass that
//! contains the direction.
//!
//! Every coefficient carries a bound on its error (`bounded.rs`, `jet.rs`):
//! the nodes that do not vary in a pass are constants with the bound of their
//! value in the run at the estimates, the inputs' jets start from the bounds
//! of their estimates and standard uncertainties, and the tables of the
//! functions from the bounds of their arguments.

use super::bounded::{self, Bounded};
use super::certify::Certify;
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
    certify: &mut dyn Certify,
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
                main: held(smooth_table(function, at_run(argument)?, certify))?,
                ..Table::default()
            },
            Op::Power(base, exponent) => {
                let a = at_run(base)?;
                let alpha = at_run(exponent)?;
                let mut table = Table::default();
                if !program.is_constant(base) {
                    table.fixed = held(coefficients::power(a, alpha, certify))?;
                }
                if !program.is_constant(exponent) {
                    table.log = if a.value.is_nan() || a.value <= 0.0 {
                        Err(Reason::Undefined)
                    } else if program.is_constant(base) {
                        let zero = Bounded::exact(0.0);
                        held(bounded::log(a, certify).map(|log| [log, zero, zero, zero]))?
                    } else {
                        held(coefficients::log(a, certify))?
                    };
                    table.main = held(coefficients::exp_scaled(at_run(at)?))?;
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

/// A table as it is held: a reason it cannot be made is kept for the pass
/// that needs it, and a failure that is not of the model (work, a defect)
/// ends the assessment now.
fn held(table: Result<Coefficients4, Fail>) -> Result<Result<Coefficients4, Reason>, Fail> {
    match table {
        Ok(table) => Ok(Ok(table)),
        Err(Fail::Unavailable(reason)) => Ok(Err(reason)),
        Err(other) => Err(other),
    }
}

fn smooth_table(
    function: SmoothFn,
    a: Bounded,
    certify: &mut dyn Certify,
) -> Result<Coefficients4, Fail> {
    match function {
        SmoothFn::Sqrt => coefficients::sqrt(a),
        SmoothFn::Sin => coefficients::sin(a, certify),
        SmoothFn::Cos => coefficients::cos(a, certify),
        SmoothFn::Tan => coefficients::tan(a, certify),
        SmoothFn::Asin => coefficients::asin(a, certify),
        SmoothFn::Acos => coefficients::acos(a, certify),
        SmoothFn::Atan => coefficients::atan(a, certify),
        SmoothFn::Log => coefficients::log(a, certify),
        SmoothFn::Log10 => coefficients::log10(a, certify),
        SmoothFn::Exp => coefficients::exp(a, certify),
    }
}

fn value(values: &[f64], at: usize) -> Result<f64, Fail> {
    values
        .get(at)
        .copied()
        .ok_or(Fail::Internal("a register is out of range"))
}

/// A direction of the inputs (module documentation): the scale it gives
/// each input it moves, by input position in increasing order, the bit set
/// of those inputs, and the kurtosis of its `z`.
#[derive(Clone, Debug, PartialEq)]
pub(super) struct Direction {
    pub(super) entries: Vec<(usize, Bounded)>,
    pub(super) support: Vec<u64>,
    pub(super) kurtosis: f64,
}

impl Direction {
    /// The direction `u_i e_i` of one input.
    pub(super) fn single(
        program: &Program,
        input: usize,
        scale: Bounded,
        kurtosis: f64,
    ) -> Direction {
        Direction {
            entries: vec![(input, scale)],
            support: program.support([input]),
            kurtosis,
        }
    }

    /// Whether operation `at` of `program` depends on an input this
    /// direction moves: one bit for the direction of one input (as 1.2 tested
    /// it), the bit set otherwise.
    fn moves(&self, program: &Program, at: usize) -> bool {
        match self.entries.as_slice() {
            [(input, _)] => program.depends_on(at, *input),
            _ => program.touches(at, &self.support),
        }
    }

    /// The scale this direction gives input `input` (an exact zero when it
    /// does not move it).
    fn scale_of(&self, input: usize) -> Bounded {
        self.entries
            .binary_search_by(|(position, _)| position.cmp(&input))
            .ok()
            .and_then(|at| self.entries.get(at))
            .map_or(Bounded::exact(0.0), |(_, scale)| *scale)
    }
}

/// The coefficients the passes produce, for the directions in order.
#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Coefficients {
    /// The first input each direction moves (for a direction of one input,
    /// that input's position).
    pub(super) active: Vec<usize>,
    pub(super) c10: Vec<Bounded>,
    pub(super) c20: Vec<Bounded>,
    pub(super) c30: Vec<Bounded>,
    pub(super) pairs: Vec<PairCoefficients>,
}

/// The mixed coefficients of the directions at positions `a < b`: `s`
/// belongs to `a` and `t` to `b`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct PairCoefficients {
    pub(super) a: usize,
    pub(super) b: usize,
    pub(super) c11: Bounded,
    pub(super) c21: Bounded,
    pub(super) c12: Bounded,
}

/// What a pass needs: the program, its first-run values, their bounds and
/// the tables, and the estimates of the inputs with their bounds.
pub(super) struct Passes<'a> {
    pub(super) program: &'a Program,
    pub(super) values: &'a [f64],
    pub(super) bounds: &'a [f64],
    pub(super) tables: &'a [Table],
    pub(super) estimates: &'a [Bounded],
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
    /// One pass: `s` along direction `first`, `t` along `second` when given.
    fn pass(
        &self,
        first: &Direction,
        second: Option<&Direction>,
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
            let touched = first.moves(self.program, at)
                || second.is_some_and(|direction| direction.moves(self.program, at));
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
                    Jet {
                        c10: first.scale_of(index),
                        c01: second
                            .map_or(Bounded::exact(0.0), |direction| direction.scale_of(index)),
                        ..Jet::constant(estimate)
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

    /// The first-order coefficient `c10` along each direction, one pass of
    /// one direction each (no pairs): what a caller that only checks the
    /// first-order terms needs ([`super::first_order`]).
    pub(super) fn first_order(&self, directions: &[Direction]) -> Result<Vec<Bounded>, Fail> {
        let mut terms = Vec::with_capacity(directions.len());
        let mut jets = Vec::new();
        let mut active = Vec::new();
        for direction in directions {
            terms.push(self.pass(direction, None, &mut jets, &mut active)?.c10);
        }
        Ok(terms)
    }

    /// All the passes.
    pub(super) fn coefficients(&self, directions: &[Direction]) -> Result<Coefficients, Fail> {
        let count = directions.len();
        let mut result = Coefficients {
            active: directions
                .iter()
                .map(|direction| {
                    direction
                        .entries
                        .first()
                        .map_or(0, |(position, _)| *position)
                })
                .collect(),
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
                let direction = directions.first().ok_or(Fail::Internal("no direction"))?;
                let jet = self.pass(direction, None, &mut jets, &mut active)?;
                record(&mut result, 0, (jet.c10, jet.c20, jet.c30))?;
            }
            _ => {
                for (a, first) in directions.iter().enumerate() {
                    for (b, second) in directions.iter().enumerate().skip(a.saturating_add(1)) {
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
