//! The correctly rounded functions of SPEC 2.2, on exact arguments.
//!
//! Each function takes the domain and range checks first, then the exact
//! cases, then evaluates in balls under Ziv's loop (`ziv.rs`) and returns
//! RN34 of the true value as an exact value. `sqrt` needs no loop: it is an
//! exact integer algorithm.
//!
//! # Limits
//!
//! - A rounded result must have an adjusted decimal exponent within
//!   `[-4800, 4800]` (`ERR_RESULT_RANGE` otherwise, also for a value that
//!   would underflow: it is not rounded to zero). The bound keeps every
//!   rounded result, 34 digits times its power of ten, inside the size cap
//!   of exact values (`10^4834 < 2^16384`); decimal128's ±6144 would not fit.
//! - `exp(x)` for `|x| >= 2^14` is `ERR_RESULT_RANGE` without evaluation:
//!   `e^16384 = 10^(16384·log10 e) = 10^7115.5…`, far above `10^4801`, and
//!   `e^−16384 = 10^−7115.5…`, far below `10^−4800`; `exp` is monotone, so
//!   every larger `|x|` is further out.
//! - `sin`, `cos`, `tan` have no argument limit of their own: inside the
//!   size cap of exact values they are correctly rounded everywhere. The
//!   reduction modulo π/2 takes π to as many more bits as the argument has,
//!   from the 83 184 stored bits (`consts::PI_STORED_PREC`), which cover
//!   every precision any argument can ask for, and by series beyond them
//!   should one ever do so; see `kernel::reduce_half_pi`.
//! - `tan` near a pole: the value is rounded when it is in range, and
//!   `ERR_RESULT_RANGE` when the enclosure of `cos` (or `sin`) is so close to
//!   zero that the quotient certainly exceeds `10^4801`.
//! - `log` near 1, `asin`/`acos` near ±1 and every function near zero are
//!   evaluated with the guard bits the argument's own size calls for
//!   (`−log2|x − 1|`, `−log2|x|`), so their relative accuracy holds; the
//!   precision cap grows with the argument's size for the same reason.
//! - `pow(x, y)` with `y` an integer is the exact power (and its size cap).
//!   With `y` not an integer: `x < 0` is `ERR_DOMAIN`, `0 ^ y` is 0 for
//!   `y > 0` and `ERR_DIVISION_BY_ZERO` for `y < 0`, `1 ^ y` is 1.
//!
//! # Exact cases
//!
//! Detected before any approximation, and returned as exact values: `sqrt`
//! of a perfect rational square (`sqrt(4/9) = 2/3`, exactly, not RN34 of
//! 0.666…), `exp(0)`, `log(1)`, `log10(10^n)`, `sin(0)`, `cos(0)`, `tan(0)`,
//! `asin(0)`, `acos(1)`, `atan(0)`, `x ^ (a/b)` when the base's numerator
//! and denominator are perfect `b`-th powers (`(8/27)^(2/3) = 4/9`, again the
//! exact rational), `0 ^ y`, `1 ^ y`. No other argument has a rational value
//! (`ziv.rs` has why), so these are all of them.

use std::cmp::Ordering;

use crate::bigint::BigInt;

use super::ball::Ball;
use super::consts;
use super::error::{Fail, Function, RealError, Step};
use super::exact::{Exact, MAX_EXACT_BITS};
use super::int;
use super::kernel;
use super::rn34::{self, Decimal34};
use super::root;
use super::work::Work;
use super::ziv::{self, Approx, START_BITS};

/// A function's value and how it was obtained.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Evaluation {
    /// RN34 of the function's value, or the value itself for an exact case.
    pub value: Exact,
    /// The value is exact (an exact case), not rounded.
    pub exact: bool,
    /// The attempts of Ziv's loop: 0 for an exact case or for `sqrt`.
    pub attempts: u32,
    /// The precision, in bits, of the attempt that decided (0 if none).
    pub precision: usize,
}

impl Evaluation {
    fn exact(value: Exact) -> Evaluation {
        Evaluation {
            value,
            exact: true,
            attempts: 0,
            precision: 0,
        }
    }
}

fn domain(function: Function, arguments: &[&Exact]) -> RealError {
    RealError::Domain {
        function,
        arguments: arguments.iter().map(|x| (*x).clone()).collect(),
    }
}

/// The size of the arguments, for the precision cap.
fn argument_bits(arguments: &[&Exact]) -> usize {
    arguments.iter().fold(0_usize, |total, x| {
        total
            .saturating_add(x.numerator().bit_length())
            .saturating_add(x.denominator().bit_length())
    })
}

/// Runs Ziv's loop and turns the decided rounding into an exact value.
fn rounded(
    work: &mut Work,
    function: Function,
    arguments: &[&Exact],
    guard: usize,
    evaluate: impl FnMut(&mut Work, usize) -> Step<Approx>,
) -> Result<Evaluation, RealError> {
    let start = START_BITS.saturating_add(guard);
    let cap = ziv::precision_cap(start, argument_bits(arguments));
    let decided = ziv::ziv(work, function, arguments, start, cap, evaluate)?;
    Ok(Evaluation {
        value: decided.value.to_exact(work)?,
        exact: false,
        attempts: decided.attempts,
        precision: decided.precision,
    })
}

/// `-log2|x|` rounded up, for `0 < |x| < 1`, from bit lengths; 0 otherwise.
/// The relative-accuracy guard of a function that behaves like `x` near 0.
fn small_guard(x: &Exact) -> usize {
    x.denominator()
        .bit_length()
        .saturating_sub(x.numerator().bit_length())
        .saturating_add(2)
}

/// `-log2|x − 1|` rounded up, from bit lengths: the guard of `log` near 1.
fn near_one_guard(x: &Exact, work: &mut Work) -> Result<usize, RealError> {
    let distance = int::sub(x.numerator(), x.denominator(), work)?;
    Ok(x.denominator()
        .bit_length()
        .saturating_sub(distance.bit_length())
        .saturating_add(2))
}

/// Whether `|x| <= 1`, `|x| = 1` and `|x| > 1` (exactly).
fn compare_abs_one(x: &Exact, work: &mut Work) -> Result<Ordering, RealError> {
    int::compare(&x.numerator().abs(), x.denominator(), work)
}

// --- sqrt -----------------------------------------------------------------------

/// `floor(log10(num/den))` for positive integers, exactly: the guess of
/// `rn34::round_ratio` (never above the true exponent), raised while
/// `10^(E+1) <= num/den`. At most 3 steps; the loop's bound is 12.
fn floor_log10(num: &BigInt, den: &BigInt, work: &mut Work) -> Result<i64, RealError> {
    let t = int::i64_of(num.bit_length()).saturating_sub(int::i64_of(den.bit_length()));
    let mut exponent = rn34::log10_floor_guess(t.saturating_sub(1));
    for _ in 0..12 {
        let next = exponent.saturating_add(1);
        let power = int::pow10(
            usize::try_from(next.unsigned_abs())
                .map_err(|_| RealError::internal("a scale beyond usize"))?,
            work,
        )?;
        let reached = if next >= 0 {
            int::compare(num, &int::mul(den, &power, work)?, work)?.is_ge()
        } else {
            int::compare(&int::mul(num, &power, work)?, den, work)?.is_ge()
        };
        if !reached {
            return Ok(exponent);
        }
        exponent = next;
    }
    Err(RealError::internal("a decimal exponent guess too low"))
}

/// RN34 of `sqrt(num/den)`, exactly.
///
/// With `E = floor(log10 x)` and `s = 33 − floor(E/2)`, `sqrt(x)·10^s` lies
/// in `[10^33, 10^34)` (for `E = 2m`, in `[10^33, 10^33.5)`; for `E = 2m+1`,
/// in `[10^33.5, 10^34)`). Let `A/B = x·10^2s` (one of them multiplied by a
/// power of ten). Then `r = isqrt(floor(A/B)) = floor(sqrt(A/B))`, a 34-digit
/// integer, and `sqrt(A/B)` is above, at or below `r + 1/2` as `4A` is above,
/// at or below `(2r + 1)²·B`: an exact comparison, ties to the even `r`.
pub(crate) fn sqrt_rn34(
    num: &BigInt,
    den: &BigInt,
    work: &mut Work,
) -> Result<Decimal34, RealError> {
    let exponent = floor_log10(num, den, work)?;
    let half = exponent.checked_div_euclid(2).unwrap_or(0);
    let s = 33_i64.saturating_sub(half);
    let twice = s.saturating_mul(2);
    let power = int::pow10(
        usize::try_from(twice.unsigned_abs())
            .map_err(|_| RealError::internal("a scale beyond usize"))?,
        work,
    )?;
    let (a, b) = if twice >= 0 {
        (int::mul(num, &power, work)?, den.clone())
    } else {
        (num.clone(), int::mul(den, &power, work)?)
    };
    let mut root = int::sqrt_floor(&int::div(&a, &b, work)?, work)?;
    let four_a = int::shl(&a, 2, work)?;
    let odd = int::add(&int::shl(&root, 1, work)?, &BigInt::one(), work)?;
    let boundary = int::mul(&int::mul(&odd, &odd, work)?, &b, work)?;
    let round_up = match int::compare(&four_a, &boundary, work)? {
        Ordering::Greater => true,
        Ordering::Equal => root.is_odd(),
        Ordering::Less => false,
    };
    let mut result_exponent = s.saturating_neg();
    if round_up {
        root = root.add(&BigInt::one());
        if root == int::pow10(rn34::DIGITS, work)? {
            root = int::pow10(rn34::DIGITS.saturating_sub(1), work)?;
            result_exponent = result_exponent.saturating_add(1);
        }
    }
    Decimal34::from_coefficient(false, root, result_exponent, work)
}

/// `sqrt(x)`: exact for a perfect rational square, otherwise RN34 by
/// integer arithmetic. `ERR_DOMAIN` for `x < 0`.
pub fn sqrt(x: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    if x.is_negative() {
        return Err(domain(Function::Sqrt, &[x]));
    }
    if x.is_zero() {
        return Ok(Evaluation::exact(Exact::zero()));
    }
    let root_num = int::sqrt_floor(x.numerator(), work)?;
    let root_den = int::sqrt_floor(x.denominator(), work)?;
    if int::mul(&root_num, &root_num, work)? == *x.numerator()
        && int::mul(&root_den, &root_den, work)? == *x.denominator()
    {
        // Roots of coprime parts are coprime.
        return Ok(Evaluation::exact(Exact::from_reduced(root_num, root_den)?));
    }
    let value = sqrt_rn34(x.numerator(), x.denominator(), work)?;
    Ok(Evaluation {
        value: value.to_exact(work)?,
        exact: false,
        attempts: 0,
        precision: 0,
    })
}

// --- exp, log, log10 ------------------------------------------------------------

/// `exp(x)`.
pub fn exp(x: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    if x.is_zero() {
        return Ok(Evaluation::exact(Exact::one()));
    }
    // |x| >= 2^14 = 16384: e^16384 = 10^7115.5… > 10^4801 and e^−16384 =
    // 10^−7115.5… < 10^−4800, so the result is certainly out of range.
    let limit = int::shl(x.denominator(), 14, work)?;
    if int::compare(&x.numerator().abs(), &limit, work)?.is_ge() {
        return Err(RealError::ResultRange {
            function: Function::Exp,
            arguments: vec![x.clone()],
        });
    }
    rounded(work, Function::Exp, &[x], 0, |work, prec| {
        let argument = Ball::exact(x, prec.saturating_add(8), work)?;
        let (ball, exp2) = kernel::exp_ball(&argument, work)?;
        Ok(Approx { ball, exp2 })
    })
}

/// `log(x)`, the natural logarithm. `ERR_DOMAIN` for `x <= 0`.
pub fn log(x: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    if !x.is_positive() {
        return Err(domain(Function::Log, &[x]));
    }
    if x.numerator() == x.denominator() {
        return Ok(Evaluation::exact(Exact::zero()));
    }
    let guard = near_one_guard(x, work)?;
    rounded(work, Function::Log, &[x], guard, |work, prec| {
        Ok(Approx::new(kernel::ln_ratio(
            x.numerator(),
            x.denominator(),
            prec,
            work,
        )?))
    })
}

/// `n` when `x = 10^n` for an integer `n`.
fn power_of_ten(x: &Exact, work: &mut Work) -> Result<Option<i64>, RealError> {
    let (part, sign) = if x.denominator().is_one() {
        (x.numerator(), 1_i64)
    } else if x.numerator().is_one() {
        (x.denominator(), -1_i64)
    } else {
        return Ok(None);
    };
    let digits = int::digits(part, work)?;
    let Some(zeros) = digits.strip_prefix('1') else {
        return Ok(None);
    };
    if !zeros.bytes().all(|b| b == b'0') {
        return Ok(None);
    }
    Ok(Some(int::i64_of(zeros.len()).saturating_mul(sign)))
}

/// `log10(x)`. Exact for `x = 10^n`. `ERR_DOMAIN` for `x <= 0`.
pub fn log10(x: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    if !x.is_positive() {
        return Err(domain(Function::Log10, &[x]));
    }
    if let Some(n) = power_of_ten(x, work)? {
        return Ok(Evaluation::exact(Exact::from_i64(n)));
    }
    let guard = near_one_guard(x, work)?;
    rounded(work, Function::Log10, &[x], guard, |work, prec| {
        let log = kernel::ln_ratio(x.numerator(), x.denominator(), prec.saturating_add(4), work)?;
        let ln10 = consts::ln10(log.prec(), work)?;
        Ok(Approx::new(log.div(&ln10, work)?))
    })
}

// --- sin, cos, tan --------------------------------------------------------------

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Trig {
    Sin,
    Cos,
    Tan,
}

fn trig(which: Trig, x: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    let function = match which {
        Trig::Sin => Function::Sin,
        Trig::Cos => Function::Cos,
        Trig::Tan => Function::Tan,
    };
    if x.is_zero() {
        return Ok(Evaluation::exact(if which == Trig::Cos {
            Exact::one()
        } else {
            Exact::zero()
        }));
    }
    let guard = small_guard(x);
    rounded(work, function, &[x], guard, |work, prec| {
        let (r, quadrant) = kernel::reduce_half_pi(x, prec.saturating_add(8), work)?;
        let odd = quadrant & 1 == 1;
        let negate = quadrant >= 2;
        let ball = match which {
            Trig::Sin => {
                let value = kernel::sin_cos_small(&r, odd, work)?;
                if negate { value.neg() } else { value }
            }
            Trig::Cos => {
                let value = kernel::sin_cos_small(&r, !odd, work)?;
                if (quadrant == 1) || (quadrant == 2) {
                    value.neg()
                } else {
                    value
                }
            }
            Trig::Tan => {
                let (sin, cos) = kernel::sin_cos(&r, work)?;
                let (num, den) = if odd { (cos.neg(), sin) } else { (sin, cos) };
                quotient_or_range(&num, &den, function, x, work)?
            }
        };
        Ok(Approx::new(ball))
    })
}

/// `num / den`, or `ERR_RESULT_RANGE` when `den`'s ball holds zero and the
/// quotient's magnitude is certainly above `2^15949 > 10^4801` wherever it
/// is defined, or `Imprecise` when it holds zero and that is not certain.
fn quotient_or_range(
    num: &Ball,
    den: &Ball,
    function: Function,
    x: &Exact,
    work: &mut Work,
) -> Step<Ball> {
    match num.div(den, work) {
        Err(Fail::Imprecise) => {
            let low = num.mag_lower(work)?;
            let high = den.mag_upper(work)?;
            let certain = !low.is_zero()
                && int::i64_of(low.bit_length())
                    .saturating_sub(1)
                    .saturating_sub(int::i64_of(high.bit_length()))
                    >= 15949;
            if certain {
                return Err(Fail::Error(RealError::ResultRange {
                    function,
                    arguments: vec![x.clone()],
                }));
            }
            Err(Fail::Imprecise)
        }
        other => other,
    }
}

/// `sin(x)`, radians.
pub fn sin(x: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    trig(Trig::Sin, x, work)
}

/// `cos(x)`, radians.
pub fn cos(x: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    trig(Trig::Cos, x, work)
}

/// `tan(x)`, radians.
pub fn tan(x: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    trig(Trig::Tan, x, work)
}

// --- atan, asin, acos -----------------------------------------------------------

fn half_pi(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    consts::pi(prec, work)?.scale_down(1, work)
}

/// `atan(x)`, radians.
pub fn atan(x: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    if x.is_zero() {
        return Ok(Evaluation::exact(Exact::zero()));
    }
    let large = compare_abs_one(x, work)?.is_gt();
    let guard = if large { 0 } else { small_guard(x) };
    rounded(work, Function::Atan, &[x], guard, |work, prec| {
        let prec = prec.saturating_add(8);
        if !large {
            return kernel::atan_small(&Ball::exact(x, prec, work)?, work).map(Approx::new);
        }
        let inverse = Ball::ratio(x.denominator(), &x.numerator().abs(), prec, work)?;
        let value = half_pi(prec, work)?.sub(&kernel::atan_small(&inverse, work)?, work)?;
        Ok(Approx::new(if x.is_negative() {
            value.neg()
        } else {
            value
        }))
    })
}

/// Balls of `a·2^−t` and `sqrt(N)·2^−t` at precision `prec`, with `t =
/// ⌊bits(N)/2⌋`: only their ratio is used (`a/sqrt(N)` or its inverse), and
/// scaled so, `sqrt(N)·2^−t` lies in `[1/2, 2)` and the square root is of a
/// `2·prec`-bit integer, whatever the size of `N` (an argument of 16 000-bit
/// parts has a 32 000-bit `N`, whose unscaled root at precision `p` would be
/// of `32 000 + 2p` bits at every attempt). Each ball is exact or within its
/// stated radius (`Ball::integer` exact, `scale_down` at most 2 ulps, the
/// square root of a ball rigorous): the ratio's ball contains the true
/// ratio. `a·2^−t` loses relative accuracy when `a` is far below `2^t`
/// (`|x|` small); the callers' guard, `−log2|x|`, puts it back.
fn scaled_pair(a: &BigInt, n: &BigInt, prec: usize, work: &mut Work) -> Step<(Ball, Ball)> {
    let t = n.bit_length() / 2;
    let numerator = Ball::integer(a, prec, work)?.scale_down(t, work)?;
    let square = Ball::integer(n, prec, work)?.scale_down(t.saturating_mul(2), work)?;
    Ok((numerator, square.sqrt(work)?))
}

/// `den² − num²` for `|x| < 1`: `(1 − x²)·den²`.
fn one_minus_square(x: &Exact, work: &mut Work) -> Result<BigInt, RealError> {
    let den2 = int::mul(x.denominator(), x.denominator(), work)?;
    let num2 = int::mul(x.numerator(), x.numerator(), work)?;
    int::sub(&den2, &num2, work)
}

/// `asin(x)`, radians. `ERR_DOMAIN` for `|x| > 1`.
///
/// With `x = a/d` and `N = d² − a²`: `asin x = atan(a / sqrt(N))`. Where
/// `2a² <= d²` that argument is at most 1 and goes to `atan_small` as it is;
/// otherwise `asin x = sign(x)·(π/2 − atan(sqrt(N)/|a|))`, whose argument is
/// at most 1 and which keeps its accuracy as `x` nears ±1.
pub fn asin(x: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    match compare_abs_one(x, work)? {
        Ordering::Greater => return Err(domain(Function::Asin, &[x])),
        Ordering::Equal => {
            return rounded(work, Function::Asin, &[x], 0, |work, prec| {
                let value = half_pi(prec.saturating_add(8), work)?;
                Ok(Approx::new(if x.is_negative() {
                    value.neg()
                } else {
                    value
                }))
            });
        }
        Ordering::Less => {}
    }
    if x.is_zero() {
        return Ok(Evaluation::exact(Exact::zero()));
    }
    let n = one_minus_square(x, work)?;
    let a = x.numerator().abs();
    let a2 = int::mul(&a, &a, work)?;
    let steep = int::compare(&int::shl(&a2, 1, work)?, &int::add(&a2, &n, work)?, work)?.is_gt();
    let guard = small_guard(x);
    rounded(work, Function::Asin, &[x], guard, |work, prec| {
        let prec = prec.saturating_add(8);
        let (numerator, root) = scaled_pair(&a, &n, prec, work)?;
        let value = if steep {
            half_pi(prec, work)?.sub(
                &kernel::atan_small(&root.div(&numerator, work)?, work)?,
                work,
            )?
        } else {
            kernel::atan_small(&numerator.div(&root, work)?, work)?
        };
        Ok(Approx::new(if x.is_negative() {
            value.neg()
        } else {
            value
        }))
    })
}

/// `acos(x)`, radians. `ERR_DOMAIN` for `|x| > 1`; `acos(1) = 0` exactly.
///
/// With `x = a/d`, `N = d² − a²` and `t = sqrt(N)/|a|`: `acos |x| = atan t`,
/// which is `atan_small(t)` for `t <= 1` and `π/2 − atan_small(1/t)`
/// otherwise; `acos x = π − acos |x|` for `x < 0`. Near `x = 1` the value is
/// about `t`, so the guard is `−log2 t` from bit lengths.
pub fn acos(x: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    let edge = compare_abs_one(x, work)?;
    if edge == Ordering::Greater {
        return Err(domain(Function::Acos, &[x]));
    }
    if edge == Ordering::Equal && x.is_positive() {
        return Ok(Evaluation::exact(Exact::zero()));
    }
    if edge == Ordering::Equal || x.is_zero() {
        let negative = x.is_negative();
        return rounded(work, Function::Acos, &[x], 0, |work, prec| {
            let pi = consts::pi(prec.saturating_add(8), work)?;
            Ok(Approx::new(if negative {
                pi
            } else {
                pi.scale_down(1, work)?
            }))
        });
    }
    let n = one_minus_square(x, work)?;
    let a = x.numerator().abs();
    let a2 = int::mul(&a, &a, work)?;
    let flat = int::compare(&n, &a2, work)?.is_le();
    let guard = if x.is_positive() {
        a.bit_length()
            .saturating_sub(n.bit_length() / 2)
            .saturating_add(2)
    } else {
        0
    };
    rounded(work, Function::Acos, &[x], guard, |work, prec| {
        let prec = prec.saturating_add(8);
        let (numerator, root) = scaled_pair(&a, &n, prec, work)?;
        let of_abs = if flat {
            kernel::atan_small(&root.div(&numerator, work)?, work)?
        } else {
            half_pi(prec, work)?.sub(
                &kernel::atan_small(&numerator.div(&root, work)?, work)?,
                work,
            )?
        };
        let value = if x.is_negative() {
            consts::pi(prec, work)?.sub(&of_abs, work)?
        } else {
            of_abs
        };
        Ok(Approx::new(value))
    })
}

// --- pow, pi --------------------------------------------------------------------

/// `x ^ y` (SPEC 3): the exact power for an integer `y`; otherwise exact
/// when the base is a perfect power of the exponent's denominator, else
/// `RN34(exp(y · ln x))`.
pub fn pow(x: &Exact, y: &Exact, work: &mut Work) -> Result<Evaluation, RealError> {
    if y.is_integer() {
        return Ok(Evaluation::exact(x.pow_integer(y.numerator(), work)?));
    }
    if x.is_negative() {
        return Err(domain(Function::Pow, &[x, y]));
    }
    if x.is_zero() {
        if y.is_negative() {
            return Err(RealError::DivisionByZero {
                function: Function::Pow,
                arguments: vec![x.clone(), y.clone()],
            });
        }
        return Ok(Evaluation::exact(Exact::zero()));
    }
    if x.numerator() == x.denominator() {
        return Ok(Evaluation::exact(Exact::one()));
    }
    // A perfect b-th power has b <= bits of its larger part <= 16384; a
    // larger denominator of y cannot be one.
    let order = y
        .denominator()
        .to_u64()
        .and_then(|b| usize::try_from(b).ok())
        .filter(|&b| b <= MAX_EXACT_BITS);
    if let Some(order) = order {
        let num_root = root::exact_root(x.numerator(), order, work)?;
        if let Some(num_root) = num_root
            && let Some(den_root) = root::exact_root(x.denominator(), order, work)?
        {
            let base = Exact::from_reduced(num_root, den_root)?;
            return Ok(Evaluation::exact(base.pow_integer(y.numerator(), work)?));
        }
    }
    // |y| < 2^guard: ln x must be that many bits finer than the product.
    let guard = y
        .numerator()
        .bit_length()
        .saturating_sub(y.denominator().bit_length())
        .saturating_add(4);
    rounded(work, Function::Pow, &[x, y], 0, |work, prec| {
        let inner = prec.saturating_add(guard).saturating_add(8);
        let log = kernel::ln_ratio(x.numerator(), x.denominator(), inner, work)?;
        let product = log.mul_ratio(y.numerator(), y.denominator(), work)?;
        let bound = ziv::pow2(product.prec().saturating_add(14), work)?;
        if int::compare(&product.mag_upper(work)?, &bound, work)?.is_ge() {
            if int::compare(&product.mag_lower(work)?, &bound, work)?.is_ge() {
                return Err(Fail::Error(RealError::ResultRange {
                    function: Function::Pow,
                    arguments: vec![x.clone(), y.clone()],
                }));
            }
            return Err(Fail::Imprecise);
        }
        let (ball, exp2) = kernel::exp_ball(&product, work)?;
        Ok(Approx { ball, exp2 })
    })
}

/// `pi()`: RN34(π) = 3.141592653589793238462643383279503.
pub fn pi(work: &mut Work) -> Result<Evaluation, RealError> {
    rounded(work, Function::Pi, &[], 0, |work, prec| {
        Ok(Approx::new(consts::pi(prec.saturating_add(8), work)?))
    })
}
