//! `sin`, `cos` and `tan`, with their kernels on [-pi/4, pi/4]: a port of the
//! `libm` crate 0.2.16 (`sin.rs`, `cos.rs`, `tan.rs`, `k_sin.rs`, `k_cos.rs`,
//! `k_tan.rs`), itself a port of FreeBSD's msun (`s_sin.c`, `s_cos.c`,
//! `s_tan.c`, `k_sin.c`, `k_cos.c`, `k_tan.c`). The expressions, their order
//! and the constants are theirs, so the doubles returned are the same bit for
//! bit; the argument reduction is in `rem_pio2`.
//!
//! The C raises the inexact and underflow flags in the branches for tiny
//! arguments (`force_eval!`); no flag is observable here, and those
//! statements have no value, so they are left out. For an infinity it
//! returns `x - x`, NaN; here that is `f64::NAN`: the sign of a NaN is the
//! machine's (x86 makes a negative one, WebAssembly a positive one), and no
//! engine result depends on it.
//!
//! Licence notices of the msun files this derives from:
//!
//! ====================================================
//! Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//!
//! Developed at SunPro, a Sun Microsystems, Inc. business.
//! Permission to use, copy, modify, and distribute this
//! software is freely granted, provided that this notice
//! is preserved.
//! ====================================================
//!
//! ====================================================
//! Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//!
//! Developed at SunSoft, a Sun Microsystems, Inc. business.
//! Permission to use, copy, modify, and distribute this
//! software is freely granted, provided that this notice
//! is preserved.
//! ====================================================
//!
//! ====================================================
//! Copyright 2004 Sun Microsystems, Inc.  All Rights Reserved.
//!
//! Permission to use, copy, modify, and distribute this
//! software is freely granted, provided that this notice
//! is preserved.
//! ====================================================
//!
//! The `libm` crate is MIT-licensed (rust-lang/libm).

use super::bits::{at, high, with_low};
use super::rem_pio2::rem_pio2;
use crate::binary64;

const S1: f64 = -1.66666666666666324348e-01; /* 0xBFC55555, 0x55555549 */
const S2: f64 = 8.33333333332248946124e-03; /* 0x3F811111, 0x1110F8A6 */
const S3: f64 = -1.98412698298579493134e-04; /* 0xBF2A01A0, 0x19C161D5 */
const S4: f64 = 2.75573137070700676789e-06; /* 0x3EC71DE3, 0x57B1FE7D */
const S5: f64 = -2.50507602534068634195e-08; /* 0xBE5AE5E6, 0x8A2B9CEB */
const S6: f64 = 1.58969099521155010221e-10; /* 0x3DE5D93A, 0x5ACFD57C */

/// Sine on [-pi/4, pi/4] (`k_sin.c`): a degree-13 odd polynomial; `y` is the
/// tail of `x`, used when `iy` is not 0. The caller returns sin(-0) = -0
/// itself, as the polynomial does not keep the sign of zero.
fn k_sin(x: f64, y: f64, iy: i32) -> f64 {
    let z = x * x;
    let w = z * z;
    let r = S2 + z * (S3 + z * S4) + z * w * (S5 + z * S6);
    let v = z * x;
    if iy == 0 {
        x + v * (S1 + z * r)
    } else {
        x - ((z * (0.5 * y - v * r) - y) - v * S1)
    }
}

const C1: f64 = 4.16666666666666019037e-02; /* 0x3FA55555, 0x5555554C */
const C2: f64 = -1.38888888888741095749e-03; /* 0xBF56C16C, 0x16C15177 */
const C3: f64 = 2.48015872894767294178e-05; /* 0x3EFA01A0, 0x19CB1590 */
const C4: f64 = -2.75573143513906633035e-07; /* 0xBE927E4F, 0x809C52AD */
const C5: f64 = 2.08757232129817482790e-09; /* 0x3E21EE9E, 0xBDB4B1C4 */
const C6: f64 = -1.13596475577881948265e-11; /* 0xBDA8FAE9, 0xBE8838D4 */

/// Cosine on [-pi/4, pi/4] (`k_cos.c`): 1 - x*x/2 + r with r a degree-14 even
/// polynomial, and the tail `y` of `x` as a correction.
fn k_cos(x: f64, y: f64) -> f64 {
    let z = x * x;
    let w = z * z;
    let r = z * (C1 + z * (C2 + z * C3)) + w * w * (C4 + z * (C5 + z * C6));
    let hz = 0.5 * z;
    let w = 1.0 - hz;
    w + (((1.0 - w) - hz) + (z * r - x * y))
}

const T: [f64; 13] = [
    3.33333333333334091986e-01,  /* 3FD55555, 55555563 */
    1.33333333333201242699e-01,  /* 3FC11111, 1110FE7A */
    5.39682539762260521377e-02,  /* 3FABA1BA, 1BB341FE */
    2.18694882948595424599e-02,  /* 3F9664F4, 8406D637 */
    8.86323982359930005737e-03,  /* 3F8226E3, E96E8493 */
    3.59207910759131235356e-03,  /* 3F6D6D22, C9560328 */
    1.45620945432529025516e-03,  /* 3F57DBC8, FEE08315 */
    5.88041240820264096874e-04,  /* 3F4344D8, F2F26501 */
    2.46463134818469906812e-04,  /* 3F3026F7, 1A8D1068 */
    7.81794442939557092300e-05,  /* 3F147E88, A03792A6 */
    7.14072491382608190305e-05,  /* 3F12B80F, 32F0A7E9 */
    -1.85586374855275456654e-05, /* BEF375CB, DB605373 */
    2.59073051863633712884e-05,  /* 3EFB2A70, 74BF7AD4 */
];
const PIO4: f64 = 7.85398163397448278999e-01; /* 3FE921FB, 54442D18 */
const PIO4_LO: f64 = 3.06161699786838301793e-17; /* 3C81A626, 33145C07 */

/// `x` with the low 32 bits of its pattern zeroed.
fn zero_low_word(x: f64) -> f64 {
    with_low(x, 0)
}

/// Tangent on [-pi/4, pi/4] (`k_tan.c`), or -1/tan when `odd` is 1: a degree-27
/// odd polynomial on [0, 0.67434], and tan(pi/4 - y) beyond it.
fn k_tan(mut x: f64, mut y: f64, odd: i32) -> f64 {
    let hx = high(x);
    let big = (hx & 0x7fffffff) >= 0x3FE59428;
    if big {
        let sign = hx >> 31;
        if sign != 0 {
            x = -x;
            y = -y;
        }
        x = (PIO4 - x) + (PIO4_LO - y);
        y = 0.0;
    }
    let z = x * x;
    let w = z * z;
    let r = at(&T, 1)
        + w * (at(&T, 3) + w * (at(&T, 5) + w * (at(&T, 7) + w * (at(&T, 9) + w * at(&T, 11)))));
    let v = z
        * (at(&T, 2)
            + w * (at(&T, 4)
                + w * (at(&T, 6) + w * (at(&T, 8) + w * (at(&T, 10) + w * at(&T, 12))))));
    let s = z * x;
    let r = y + z * (s * (r + v) + y) + s * at(&T, 0);
    let w = x + r;
    if big {
        let sign = hx >> 31;
        let s = 1.0 - 2.0 * f64::from(odd);
        let v = s - 2.0 * (x + (r - w * w / (w + s)));
        return if sign != 0 { -v } else { v };
    }
    if odd == 0 {
        return w;
    }
    let w0 = zero_low_word(w);
    let v = r - (w0 - x);
    let a = -1.0 / w;
    let a0 = zero_low_word(a);
    a0 + a * (1.0 + a0 * w0 + a0 * v)
}

/// `sin(x)`: x for |x| < 2^-26, the kernel up to pi/4, otherwise the kernel of
/// the reduced argument chosen by the quadrant.
#[must_use]
pub fn sin(x: f64) -> f64 {
    let ix = high(x) & 0x7fffffff;
    if ix <= 0x3fe921fb {
        if ix < 0x3e500000 {
            return x;
        }
        return k_sin(x, 0.0, 0);
    }
    if ix >= 0x7ff00000 {
        return f64::NAN;
    }
    let (n, y0, y1) = rem_pio2(x);
    match n & 3 {
        0 => k_sin(y0, y1, 1),
        1 => k_cos(y0, y1),
        2 => -k_sin(y0, y1, 1),
        _ => -k_cos(y0, y1),
    }
}

/// `cos(x)`: 1 for |x| < 2^-27*sqrt(2), the kernel up to pi/4, otherwise the
/// kernel of the reduced argument chosen by the quadrant.
#[must_use]
pub fn cos(x: f64) -> f64 {
    let ix = high(x) & 0x7fffffff;
    if ix <= 0x3fe921fb {
        if ix < 0x3e46a09e && binary64::f64_to_i32_saturating(x) == 0 {
            return 1.0;
        }
        return k_cos(x, 0.0);
    }
    if ix >= 0x7ff00000 {
        return f64::NAN;
    }
    let (n, y0, y1) = rem_pio2(x);
    match n & 3 {
        0 => k_cos(y0, y1),
        1 => -k_sin(y0, y1, 1),
        2 => -k_cos(y0, y1),
        _ => k_sin(y0, y1, 1),
    }
}

/// `tan(x)`: x for |x| < 2^-27, the kernel up to pi/4, otherwise the kernel of
/// the reduced argument, as tan or -1/tan by the parity of the quadrant.
#[must_use]
pub fn tan(x: f64) -> f64 {
    let ix = high(x) & 0x7fffffff;
    if ix <= 0x3fe921fb {
        if ix < 0x3e400000 {
            return x;
        }
        return k_tan(x, 0.0, 0);
    }
    if ix >= 0x7ff00000 {
        return f64::NAN;
    }
    let (n, y0, y1) = rem_pio2(x);
    k_tan(y0, y1, n & 1)
}
