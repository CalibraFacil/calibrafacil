//! `asin`, `acos` and `atan`: a port of the `libm` crate 0.2.16 (`asin.rs`,
//! `acos.rs`, `atan.rs`), itself a port of FreeBSD's msun (`e_asin.c`,
//! `e_acos.c`, `s_atan.c`). The expressions, their order and the constants are
//! theirs, so the doubles returned are the same bit for bit.
//!
//! Outside [-1, 1] the C returns `0 / (x - x)`, NaN: `f64::NAN` here (the sign
//! of a NaN is the machine's, and no engine result depends on it).
//!
//! The values the C writes to raise the inexact flag (`x + 0x1p-120`) are kept
//! where they are part of a returned expression; the ones that only force
//! evaluation are left out, as no flag is observable here.
//!
//! Licence notices of the msun files this derives from:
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
//! Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//!
//! Developed at SunPro, a Sun Microsystems, Inc. business.
//! Permission to use, copy, modify, and distribute this
//! software is freely granted, provided that this notice
//! is preserved.
//! ====================================================
//!
//! The `libm` crate is MIT-licensed (rust-lang/libm).

use super::bits::{at, high, low, with_low};

const PIO2_HI: f64 = 1.57079632679489655800e+00; /* 0x3FF921FB, 0x54442D18 */
const PIO2_LO: f64 = 6.12323399573676603587e-17; /* 0x3C91A626, 0x33145C07 */

/* coefficients for R(x^2) */
const P_S0: f64 = 1.66666666666666657415e-01; /* 0x3FC55555, 0x55555555 */
const P_S1: f64 = -3.25565818622400915405e-01; /* 0xBFD4D612, 0x03EB6F7D */
const P_S2: f64 = 2.01212532134862925881e-01; /* 0x3FC9C155, 0x0E884455 */
const P_S3: f64 = -4.00555345006794114027e-02; /* 0xBFA48228, 0xB5688F3B */
const P_S4: f64 = 7.91534994289814532176e-04; /* 0x3F49EFE0, 0x7501B288 */
const P_S5: f64 = 3.47933107596021167570e-05; /* 0x3F023DE1, 0x0DFDF709 */
const Q_S1: f64 = -2.40339491173441421878e+00; /* 0xC0033A27, 0x1C8A2D4B */
const Q_S2: f64 = 2.02094576023350569471e+00; /* 0x40002AE5, 0x9C598AC8 */
const Q_S3: f64 = -6.88283971605453293030e-01; /* 0xBFE6066C, 0x1B8D0159 */
const Q_S4: f64 = 7.70381505559019352791e-02; /* 0x3FB3B8C5, 0xB12E9282 */

/// 2^-120
const X1P_120: f64 = f64::from_bits(0x3870000000000000);

/// The rational approximation R(z) of (asin(sqrt(z)) - sqrt(z)) / sqrt(z)^3,
/// as p(z) / q(z).
fn comp_r(z: f64) -> f64 {
    let p = z * (P_S0 + z * (P_S1 + z * (P_S2 + z * (P_S3 + z * (P_S4 + z * P_S5)))));
    let q = 1.0 + z * (Q_S1 + z * (Q_S2 + z * (Q_S3 + z * Q_S4)));
    p / q
}

/// `asin(x)`: x + x*x^2*R(x^2) below 0.5, and pi/2 - 2*asin(sqrt((1-x)/2))
/// above, in two forms; NaN for |x| > 1.
#[must_use]
pub fn asin(mut x: f64) -> f64 {
    let hx = high(x);
    let ix = hx & 0x7fffffff;
    if ix >= 0x3ff00000 {
        let lx = low(x);
        if (ix.wrapping_sub(0x3ff00000) | lx) == 0 {
            return x * PIO2_HI + X1P_120;
        }
        return f64::NAN;
    }
    if ix < 0x3fe00000 {
        if (0x00100000..0x3e500000).contains(&ix) {
            return x;
        }
        return x + x * comp_r(x * x);
    }
    let z = (1.0 - x.abs()) * 0.5;
    let s = z.sqrt();
    let r = comp_r(z);
    if ix >= 0x3fef3333 {
        x = PIO2_HI - (2. * (s + s * r) - PIO2_LO);
    } else {
        let f = with_low(s, 0);
        let c = (z - f * f) / (s + f);
        x = 0.5 * PIO2_HI - (2.0 * s * r - (PIO2_LO - 2.0 * c) - (0.5 * PIO2_HI - 2.0 * f));
    }
    if hx >> 31 != 0 { -x } else { x }
}

/// `acos(x)`: pi/2 - (x + x*x^2*R(x^2)) below 0.5 in magnitude, 2*asin(sqrt((1-x)/2))
/// above, pi - 2*asin(sqrt((1+x)/2)) below -0.5; NaN for |x| > 1.
#[must_use]
pub fn acos(x: f64) -> f64 {
    let hx = high(x);
    let ix = hx & 0x7fffffff;
    if ix >= 0x3ff00000 {
        let lx = low(x);
        if (ix.wrapping_sub(0x3ff00000) | lx) == 0 {
            if (hx >> 31) != 0 {
                return 2. * PIO2_HI + X1P_120;
            }
            return 0.;
        }
        return f64::NAN;
    }
    if ix < 0x3fe00000 {
        if ix <= 0x3c600000 {
            return PIO2_HI + X1P_120;
        }
        return PIO2_HI - (x - (PIO2_LO - x * comp_r(x * x)));
    }
    if (hx >> 31) != 0 {
        let z = (1.0 + x) * 0.5;
        let s = z.sqrt();
        let w = comp_r(z) * s - PIO2_LO;
        return 2. * (PIO2_HI - (s + w));
    }
    let z = (1.0 - x) * 0.5;
    let s = z.sqrt();
    let df = with_low(s, 0);
    let c = (z - df * df) / (s + df);
    let w = comp_r(z) * s + c;
    2. * (df + w)
}

const ATANHI: [f64; 4] = [
    4.63647609000806093515e-01, /* atan(0.5)hi 0x3FDDAC67, 0x0561BB4F */
    7.85398163397448278999e-01, /* atan(1.0)hi 0x3FE921FB, 0x54442D18 */
    9.82793723247329054082e-01, /* atan(1.5)hi 0x3FEF730B, 0xD281F69B */
    1.57079632679489655800e+00, /* atan(inf)hi 0x3FF921FB, 0x54442D18 */
];

const ATANLO: [f64; 4] = [
    2.26987774529616870924e-17, /* atan(0.5)lo 0x3C7A2B7F, 0x222F65E2 */
    3.06161699786838301793e-17, /* atan(1.0)lo 0x3C81A626, 0x33145C07 */
    1.39033110312309984516e-17, /* atan(1.5)lo 0x3C700788, 0x7AF0CBBD */
    6.12323399573676603587e-17, /* atan(inf)lo 0x3C91A626, 0x33145C07 */
];

const AT: [f64; 11] = [
    3.33333333333329318027e-01,  /* 0x3FD55555, 0x5555550D */
    -1.99999999998764832476e-01, /* 0xBFC99999, 0x9998EBC4 */
    1.42857142725034663711e-01,  /* 0x3FC24924, 0x920083FF */
    -1.11111104054623557880e-01, /* 0xBFBC71C6, 0xFE231671 */
    9.09088713343650656196e-02,  /* 0x3FB745CD, 0xC54C206E */
    -7.69187620504482999495e-02, /* 0xBFB3B0F2, 0xAF749A6D */
    6.66107313738753120669e-02,  /* 0x3FB10D66, 0xA0D03D51 */
    -5.83357013379057348645e-02, /* 0xBFADDE2D, 0x52DEFD9A */
    4.97687799461593236017e-02,  /* 0x3FA97B4B, 0x24760DEB */
    -3.65315727442169155270e-02, /* 0xBFA2B444, 0x2C6A6C2F */
    1.62858201153657823623e-02,  /* 0x3F90AD3A, 0xE322DA11 */
];

/// The tiny double the C adds to atan(inf)'s high part to make it inexact:
/// `f64::from_bits(0x0380_0000)`, a subnormal (the C meant 2^-120 and wrote a
/// float's bit pattern), which the sum absorbs.
const ATAN_INEXACT: f64 = f64::from_bits(0x0380_0000);

/// `atan(x)`: x for |x| < 2^-27, then the interval of x (below 7/16, 11/16,
/// 19/16, 39/16, and beyond) picks atan of a reference point (none, 0.5, 1,
/// 1.5, infinity) and a reduced argument whose atan is an odd polynomial.
#[must_use]
pub fn atan(x: f64) -> f64 {
    let mut x = x;
    let mut ix = high(x);
    let sign = ix >> 31;
    ix &= 0x7fff_ffff;
    if ix >= 0x4410_0000 {
        if x.is_nan() {
            return x;
        }
        let z = at(&ATANHI, 3) + ATAN_INEXACT;
        return if sign != 0 { -z } else { z };
    }
    let id: i32 = if ix < 0x3fdc_0000 {
        if ix < 0x3e40_0000 {
            return x;
        }
        -1
    } else {
        x = x.abs();
        if ix < 0x3ff30000 {
            if ix < 0x3fe60000 {
                x = (2. * x - 1.) / (2. + x);
                0
            } else {
                x = (x - 1.) / (x + 1.);
                1
            }
        } else if ix < 0x40038000 {
            x = (x - 1.5) / (1. + 1.5 * x);
            2
        } else {
            x = -1. / x;
            3
        }
    };
    let z = x * x;
    let w = z * z;
    let s1 = z
        * (at(&AT, 0)
            + w * (at(&AT, 2)
                + w * (at(&AT, 4) + w * (at(&AT, 6) + w * (at(&AT, 8) + w * at(&AT, 10))))));
    let s2 =
        w * (at(&AT, 1) + w * (at(&AT, 3) + w * (at(&AT, 5) + w * (at(&AT, 7) + w * at(&AT, 9)))));
    let Ok(id) = usize::try_from(id) else {
        return x - x * (s1 + s2);
    };
    let z = at(&ATANHI, id) - (x * (s1 + s2) - at(&ATANLO, id) - x);
    if sign != 0 { -z } else { z }
}
