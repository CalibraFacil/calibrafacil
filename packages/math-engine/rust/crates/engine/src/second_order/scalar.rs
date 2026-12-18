//! The model's own operations on binary64 numbers (degree zero of the jets).
//!
//! These have the semantics of the Monte Carlo program (`mc`): the four
//! operations are IEEE, `x ^ y` is the engine's `binary64::pow`, the
//! transcendental functions are the engine's deterministic ones, a step outside
//! its domain or a result binary64 cannot hold is a failure rather than a NaN
//! or an infinity that flows on. A failure is [`Reason::Undefined`] (division
//! by zero, argument outside a domain) or [`Reason::Overflow`] (not finite).
//!
//! The functions without a derivative (`abs`, `floor`, `ceil`, `round`, `min`,
//! `max`, `student_t_inverse_2t`) only ever run here: a node that depends on an
//! included quantity is refused at compile time, so in the passes they are
//! constants.

use crate::binary64;

use super::error::Reason;

/// A function of the grammar with a derivative.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum SmoothFn {
    Sqrt,
    Sin,
    Cos,
    Tan,
    Asin,
    Acos,
    Atan,
    Log,
    Log10,
    Exp,
}

/// A function of one argument without a derivative.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum FlatFn {
    Abs,
    Floor,
    Ceil,
    Round,
    /// `min(x)` or `max(x)` of a single argument.
    Pass,
}

impl FlatFn {
    pub(super) const fn name(self) -> &'static str {
        match self {
            FlatFn::Abs => "abs",
            FlatFn::Floor => "floor",
            FlatFn::Ceil => "ceil",
            FlatFn::Round => "round",
            FlatFn::Pass => "min",
        }
    }
}

/// A function of two arguments without a derivative.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum FlatBinaryFn {
    Min,
    Max,
    StudentT,
}

impl FlatBinaryFn {
    pub(super) const fn name(self) -> &'static str {
        match self {
            FlatBinaryFn::Min => "min",
            FlatBinaryFn::Max => "max",
            FlatBinaryFn::StudentT => "student_t_inverse_2t",
        }
    }
}

fn finite(value: f64) -> Result<f64, Reason> {
    if value.is_finite() {
        Ok(value)
    } else {
        Err(Reason::Overflow)
    }
}

pub(super) fn add(a: f64, b: f64) -> Result<f64, Reason> {
    finite(a + b)
}

pub(super) fn subtract(a: f64, b: f64) -> Result<f64, Reason> {
    finite(a - b)
}

pub(super) fn multiply(a: f64, b: f64) -> Result<f64, Reason> {
    finite(a * b)
}

pub(super) fn divide(a: f64, b: f64) -> Result<f64, Reason> {
    if b == 0.0 {
        return Err(Reason::Undefined);
    }
    finite(a / b)
}

/// `a ^ b`: a zero base with a negative exponent, and a negative base with a
/// fractional exponent, are undefined.
pub(super) fn power(a: f64, b: f64) -> Result<f64, Reason> {
    if a == 0.0 && b < 0.0 {
        return Err(Reason::Undefined);
    }
    if a < 0.0 && b != b.floor() {
        return Err(Reason::Undefined);
    }
    finite(binary64::pow(a, b))
}

pub(super) fn smooth(function: SmoothFn, x: f64) -> Result<f64, Reason> {
    let value = match function {
        SmoothFn::Sqrt => {
            if x < 0.0 {
                return Err(Reason::Undefined);
            }
            x.sqrt()
        }
        SmoothFn::Sin => binary64::sin(x),
        SmoothFn::Cos => binary64::cos(x),
        SmoothFn::Tan => binary64::tan(x),
        SmoothFn::Atan => binary64::atan(x),
        SmoothFn::Exp => binary64::exp(x),
        SmoothFn::Log => {
            if x <= 0.0 {
                return Err(Reason::Undefined);
            }
            binary64::log(x)
        }
        SmoothFn::Log10 => {
            if x <= 0.0 {
                return Err(Reason::Undefined);
            }
            binary64::log10(x)
        }
        SmoothFn::Asin => {
            if x.abs() > 1.0 {
                return Err(Reason::Undefined);
            }
            binary64::asin(x)
        }
        SmoothFn::Acos => {
            if x.abs() > 1.0 {
                return Err(Reason::Undefined);
            }
            binary64::acos(x)
        }
    };
    finite(value)
}

pub(super) fn flat(function: FlatFn, x: f64) -> Result<f64, Reason> {
    finite(match function {
        FlatFn::Abs => x.abs(),
        FlatFn::Floor => x.floor(),
        FlatFn::Ceil => x.ceil(),
        FlatFn::Round => binary64::round_half_up(x),
        FlatFn::Pass => x,
    })
}

pub(super) fn flat_binary(function: FlatBinaryFn, a: f64, b: f64) -> Result<f64, Reason> {
    let value = match function {
        FlatBinaryFn::Min => binary64::min(a, b),
        FlatBinaryFn::Max => binary64::max(a, b),
        FlatBinaryFn::StudentT => {
            if !(a > 0.0 && a < 1.0) {
                return Err(Reason::Undefined);
            }
            let degrees_of_freedom = binary64::trunc(b);
            if degrees_of_freedom.is_nan() || degrees_of_freedom < 1.0 {
                return Err(Reason::Undefined);
            }
            match crate::mc::student::two_tailed_inverse(a, degrees_of_freedom) {
                Some(quantile) => quantile,
                None => return Err(Reason::Undefined),
            }
        }
    };
    finite(value)
}
