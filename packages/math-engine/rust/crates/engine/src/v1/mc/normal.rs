//! The standard normal quantile by Wichura's algorithm AS 241, PPND16 (M. J.
//! Wichura, "Algorithm AS 241: The percentage points of the normal
//! distribution", Applied Statistics 37(3), 1988, 477-484).
//!
//! The paper states an accuracy of about 1 part in 10^16 over the whole range
//! of p. In binary64 the two polynomials and their quotient round to about
//! 3 epsilon: measured against mpmath at 100 000 points the worst relative
//! error is 8.2e-16 (7 ulps, at p = 1e-201; 6 ulps for p inside the range of
//! the module's uniforms), so the working accuracy is 1e-15 relative, twelve
//! orders of magnitude below the statistical error of a sample of 10^6. The
//! coefficients are the paper's, to its 20 digits, rounded once to binary64 (the tests compare them
//! with the paper's text bit for bit). Three rational approximations cover
//! |p - 1/2| <= 0.425, the tails down to r = sqrt(-ln(min(p, 1 - p))) = 5, and
//! the far tails beyond it; the tails use the engine's own `log`.
//!
//! Inversion gives one normal deviate for exactly one uniform draw, whatever
//! its value, and is monotone in the draw: the properties a counter-based
//! stream needs (a Box-Muller pair would tie two draws together, a rejection
//! method would make the number of draws depend on their values).

use crate::numeric::elementary;

const SPLIT_1: f64 = 0.425;
const SPLIT_2: f64 = 5.0;
const CONST_1: f64 = 0.180625;
const CONST_2: f64 = 1.6;

const A: [f64; 8] = [
    3.3871328727963665,
    133.14166789178438,
    1971.5909503065513,
    13731.69376550946,
    45921.95393154987,
    67265.7709270087,
    33430.57558358813,
    2509.0809287301227,
];
const B: [f64; 8] = [
    1.0,
    42.31333070160091,
    687.1870074920579,
    5394.196021424751,
    21213.794301586597,
    39307.89580009271,
    28729.085735721943,
    5226.495278852854,
];
const C: [f64; 8] = [
    1.4234371107496835,
    4.630337846156546,
    5.769497221460691,
    3.6478483247632045,
    1.2704582524523684,
    0.2417807251774506,
    0.022723844989269184,
    0.0007745450142783414,
];
const D: [f64; 8] = [
    1.0,
    2.053191626637759,
    1.6763848301838038,
    0.6897673349851,
    0.14810397642748008,
    0.015198666563616457,
    0.0005475938084995345,
    1.0507500716444169e-9,
];
const E: [f64; 8] = [
    6.657904643501103,
    5.463784911164114,
    1.7848265399172913,
    0.29656057182850487,
    0.026532189526576124,
    0.0012426609473880784,
    2.7115555687434876e-5,
    2.0103343992922881e-7,
];
const F: [f64; 8] = [
    1.0,
    0.599832206555888,
    0.1369298809227358,
    0.014875361290850615,
    0.0007868691311456133,
    1.8463183175100548e-5,
    1.421511758316446e-7,
    2.0442631033899397e-15,
];

/// The polynomial with coefficients `c[0] + c[1] r + ... + c[7] r^7`, by
/// Horner's rule from the highest term, as the paper writes it.
fn horner(coefficients: &[f64; 8], r: f64) -> f64 {
    coefficients
        .iter()
        .rev()
        .fold(0.0, |accumulator, &coefficient| {
            accumulator * r + coefficient
        })
}

/// The quantile z with P(Z <= z) = p for a standard normal Z, for p in
/// (0, 1); NaN outside it. Odd: `quantile(1 - p) = -quantile(p)` exactly when
/// 1 - p is exact (every uniform of the module's grid).
#[must_use]
pub fn standard_normal_quantile(p: f64) -> f64 {
    if !(p > 0.0 && p < 1.0) {
        return f64::NAN;
    }
    let q = p - 0.5;
    if q.abs() <= SPLIT_1 {
        let r = CONST_1 - q * q;
        return q * horner(&A, r) / horner(&B, r);
    }
    let tail = if q < 0.0 { p } else { 1.0 - p };
    let mut r = elementary::log(tail);
    r = (-r).sqrt();
    let value = if r <= SPLIT_2 {
        r -= CONST_2;
        horner(&C, r) / horner(&D, r)
    } else {
        r -= SPLIT_2;
        horner(&E, r) / horner(&F, r)
    };
    if q < 0.0 { -value } else { value }
}

#[cfg(test)]
mod tests;
