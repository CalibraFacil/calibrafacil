//! `pow(x, y)` with C's special cases: a port of the `libm` crate 0.2.16
//! (`pow.rs`), itself a port of FreeBSD's msun (`e_pow.c`). The expressions,
//! their order and the constants are theirs, so the doubles returned are the
//! same bit for bit. The ECMAScript differences from C (`1 ** NaN`,
//! `(+-1) ** +-Infinity`) are handled by the caller, `elementary::pow`.
//!
//! The method: log2(x) in two pieces t1 + t2 where t1 has 29 trailing zero
//! bits; y*log2(x) = n + y' from the product of y split in two and the two
//! pieces, |y'| <= 1/2; then 2^n * exp(y' * ln 2).
//!
//! The C returns `HUGE * HUGE` and `TINY * TINY` for overflow and underflow
//! (1e300 * 1e300 = Infinity, 1e-300 * 1e-300 = 0, signed by `s`); the same
//! expressions are written here. For a NaN it writes `(z - z) / (z - z)`:
//! `f64::NAN` here (the sign of a NaN is the machine's, and no engine result
//! depends on it).
//!
//! Licence notice of the msun file this derives from:
//!
//! ====================================================
//! Copyright (C) 2004 by Sun Microsystems, Inc. All rights reserved.
//!
//! Permission to use, copy, modify, and distribute this
//! software is freely granted, provided that this notice
//! is preserved.
//! ====================================================
//!
//! The `libm` crate is MIT-licensed (rust-lang/libm).

use super::bits::{at, shl, shr, ushr, with_high, with_low};
use super::scalbn::scalbn;
use super::{high_word, low_word};

const BP: [f64; 2] = [1.0, 1.5];
const DP_H: [f64; 2] = [0.0, 5.84962487220764160156e-01]; /* 0x3fe2b803_40000000 */
const DP_L: [f64; 2] = [0.0, 1.35003920212974897128e-08]; /* 0x3E4CFDEB, 0x43CFD006 */
const TWO53: f64 = 9007199254740992.0; /* 0x43400000_00000000 */
const HUGE: f64 = 1.0e300;
const TINY: f64 = 1.0e-300;

/* poly coefs for (3/2)*(log(x)-2s-2/3*s**3: */
const L1: f64 = 5.99999999999994648725e-01; /* 0x3fe33333_33333303 */
const L2: f64 = 4.28571428578550184252e-01; /* 0x3fdb6db6_db6fabff */
const L3: f64 = 3.33333329818377432918e-01; /* 0x3fd55555_518f264d */
const L4: f64 = 2.72728123808534006489e-01; /* 0x3fd17460_a91d4101 */
const L5: f64 = 2.30660745775561754067e-01; /* 0x3fcd864a_93c9db65 */
const L6: f64 = 2.06975017800338417784e-01; /* 0x3fca7e28_4a454eef */
const P1: f64 = 1.66666666666666019037e-01; /* 0x3fc55555_5555553e */
const P2: f64 = -2.77777777770155933842e-03; /* 0xbf66c16c_16bebd93 */
const P3: f64 = 6.61375632143793436117e-05; /* 0x3f11566a_af25de2c */
const P4: f64 = -1.65339022054652515390e-06; /* 0xbebbbd41_c5d26bf1 */
const P5: f64 = 4.13813679705723846039e-08; /* 0x3e663769_72bea4d0 */
const LG2: f64 = 6.93147180559945286227e-01; /* 0x3fe62e42_fefa39ef */
const LG2_H: f64 = 6.93147182464599609375e-01; /* 0x3fe62e43_00000000 */
const LG2_L: f64 = -1.90465429995776804525e-09; /* 0xbe205c61_0ca86c39 */
const OVT: f64 = 8.0085662595372944372e-017; /* -(1024-log2(ovfl+.5ulp)) */
const CP: f64 = 9.61796693925975554329e-01; /* 0x3feec709_dc3a03fd =2/(3ln2) */
const CP_H: f64 = 9.61796700954437255859e-01; /* 0x3feec709_e0000000 =(float)cp */
const CP_L: f64 = -7.02846165095275826516e-09; /* 0xbe3e2fe0_145b01f5 =tail of cp_h*/
const IVLN2: f64 = 1.44269504088896338700e+00; /* 0x3ff71547_652b82fe =1/ln2 */
const IVLN2_H: f64 = 1.44269502162933349609e+00; /* 0x3ff71547_60000000 =24b 1/ln2*/
const IVLN2_L: f64 = 1.92596299112661746887e-08; /* 0x3e54ae0b_f85ddf44 =1/ln2 tail*/

/// Whether `y` is an integer when `x` is negative: 0 for not an integer, 1 for
/// an odd integer, 2 for an even one. `hx` is the high word of `x`, `iy` and
/// `ly` the high word without its sign and the low word of `y`.
fn integer_class(hx: i32, iy: i32, ly: u32) -> i32 {
    let mut yisint = 0;
    if hx < 0 {
        if iy >= 0x43400000 {
            yisint = 2;
        } else if iy >= 0x3ff00000 {
            let k = shr(iy, 20).wrapping_sub(0x3ff);
            if k > 20 {
                let j = ushr(ly, 52i32.wrapping_sub(k)).cast_signed();
                if shl(j, 52i32.wrapping_sub(k)) == ly.cast_signed() {
                    yisint = 2i32.wrapping_sub(j & 1);
                }
            } else if ly == 0 {
                let j = shr(iy, 20i32.wrapping_sub(k));
                if shl(j, 20i32.wrapping_sub(k)) == iy {
                    yisint = 2i32.wrapping_sub(j & 1);
                }
            }
        }
    }
    yisint
}

/// `x` to the power `y`, C's `pow`: 1 for y = 0 and for x = 1 whatever the
/// other is, NaN if either is NaN, and the signed zeros, infinities and
/// negative bases of the list at the head of `e_pow.c`.
#[must_use]
pub fn pow(x: f64, y: f64) -> f64 {
    let (hx, lx) = (high_word(x), low_word(x));
    let (hy, ly) = (high_word(y), low_word(y));
    let mut ix = hx & 0x7fffffff;
    let iy = hy & 0x7fffffff;

    if (iy.cast_unsigned() | ly) == 0 {
        return 1.0;
    }
    if hx == 0x3ff00000 && lx == 0 {
        return 1.0;
    }
    if ix > 0x7ff00000
        || (ix == 0x7ff00000 && lx != 0)
        || iy > 0x7ff00000
        || (iy == 0x7ff00000 && ly != 0)
    {
        return x + y;
    }

    let yisint = integer_class(hx, iy, ly);

    if ly == 0 {
        if iy == 0x7ff00000 {
            return if (ix.wrapping_sub(0x3ff00000) | lx.cast_signed()) == 0 {
                1.0
            } else if ix >= 0x3ff00000 {
                if hy >= 0 { y } else { 0.0 }
            } else if hy >= 0 {
                0.0
            } else {
                -y
            };
        }
        if iy == 0x3ff00000 {
            return if hy >= 0 { x } else { 1.0 / x };
        }
        if hy == 0x40000000 {
            return x * x;
        }
        if hy == 0x3fe00000 && hx >= 0 {
            return x.sqrt();
        }
    }

    let mut ax = x.abs();
    if lx == 0 && (ix == 0x7ff00000 || ix == 0 || ix == 0x3ff00000) {
        let mut z = ax;
        if hy < 0 {
            z = 1.0 / z;
        }
        if hx < 0 {
            if (ix.wrapping_sub(0x3ff00000) | yisint) == 0 {
                z = f64::NAN;
            } else if yisint == 1 {
                z = -z;
            }
        }
        return z;
    }

    let mut s = 1.0;
    if hx < 0 {
        if yisint == 0 {
            return f64::NAN;
        }
        if yisint == 1 {
            s = -1.0;
        }
    }

    let (t1, t2) = if iy > 0x41e00000 {
        if iy > 0x43f00000 {
            if ix <= 0x3fefffff {
                return if hy < 0 { HUGE * HUGE } else { TINY * TINY };
            }
            if ix >= 0x3ff00000 {
                return if hy > 0 { HUGE * HUGE } else { TINY * TINY };
            }
        }
        if ix < 0x3fefffff {
            return if hy < 0 {
                s * HUGE * HUGE
            } else {
                s * TINY * TINY
            };
        }
        if ix > 0x3ff00000 {
            return if hy > 0 {
                s * HUGE * HUGE
            } else {
                s * TINY * TINY
            };
        }
        let t = ax - 1.0;
        let w = (t * t) * (0.5 - t * (0.3333333333333333333333 - t * 0.25));
        let u = IVLN2_H * t;
        let v = t * IVLN2_L - w * IVLN2;
        let t1 = with_low(u + v, 0);
        (t1, v - (t1 - u))
    } else {
        let mut n = 0i32;
        if ix < 0x00100000 {
            ax *= TWO53;
            n = n.wrapping_sub(53);
            ix = high_word(ax);
        }
        n = n.wrapping_add(shr(ix, 20).wrapping_sub(0x3ff));
        let j = ix & 0x000fffff;
        ix = j | 0x3ff00000;
        let interval: usize = if j <= 0x3988E {
            0
        } else if j < 0xBB67A {
            1
        } else {
            n = n.wrapping_add(1);
            ix = ix.wrapping_sub(0x00100000);
            0
        };
        ax = with_high(ax, ix.cast_unsigned());

        let u = ax - at(&BP, interval);
        let v = 1.0 / (ax + at(&BP, interval));
        let ss = u * v;
        let s_h = with_low(ss, 0);
        let t_h = with_high(
            0.0,
            ((ix.cast_unsigned() >> 1) | 0x20000000)
                .wrapping_add(0x00080000)
                .wrapping_add(u32::from(interval == 1) << 18),
        );
        let t_l = ax - (t_h - at(&BP, interval));
        let s_l = v * ((u - s_h * t_h) - s_h * t_l);

        let s2 = ss * ss;
        let mut r = s2 * s2 * (L1 + s2 * (L2 + s2 * (L3 + s2 * (L4 + s2 * (L5 + s2 * L6)))));
        r += s_l * (s_h + ss);
        let s2 = s_h * s_h;
        let t_h = with_low(3.0 + s2 + r, 0);
        let t_l = r - ((t_h - 3.0) - s2);
        let u = s_h * t_h;
        let v = s_l * t_h + t_l * ss;
        let p_h = with_low(u + v, 0);
        let p_l = v - (p_h - u);
        let z_h = CP_H * p_h;
        let z_l = CP_L * p_h + p_l * CP + at(&DP_L, interval);
        let t = f64::from(n);
        let t1 = with_low(((z_h + z_l) + at(&DP_H, interval)) + t, 0);
        (t1, z_l - (((t1 - t) - at(&DP_H, interval)) - z_h))
    };

    let y1 = with_low(y, 0);
    let p_l = (y - y1) * t1 + y * t2;
    let mut p_h = y1 * t1;
    let z = p_l + p_h;
    let mut j = high_word(z);
    let i = low_word(z).cast_signed();
    if j >= 0x40900000 {
        if ((j.wrapping_sub(0x40900000)) | i) != 0 {
            return s * HUGE * HUGE;
        }
        if p_l + OVT > z - p_h {
            return s * HUGE * HUGE;
        }
    } else if (j & 0x7fffffff) >= 0x4090cc00 {
        if ((j.cast_unsigned().wrapping_sub(0xc090cc00)) | i.cast_unsigned()) != 0 {
            return s * TINY * TINY;
        }
        if p_l <= z - p_h {
            return s * TINY * TINY;
        }
    }

    let i = j & 0x7fffffff;
    let mut k = shr(i, 20).wrapping_sub(0x3ff);
    let mut n = 0i32;
    if i > 0x3fe00000 {
        n = j.wrapping_add(shr(0x00100000, k.wrapping_add(1)));
        k = shr(n & 0x7fffffff, 20).wrapping_sub(0x3ff);
        let t = with_high(0.0, (n & !shr(0x000fffff, k)).cast_unsigned());
        n = shr((n & 0x000fffff) | 0x00100000, 20i32.wrapping_sub(k));
        if j < 0 {
            n = n.wrapping_neg();
        }
        p_h -= t;
    }
    let t = with_low(p_l + p_h, 0);
    let u = t * LG2_H;
    let v = (p_l - (t - p_h)) * LG2 + t * LG2_L;
    let mut z = u + v;
    let w = v - (z - u);
    let t = z * z;
    let t1 = z - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
    let r = (z * t1) / (t1 - 2.0) - (w + z * w);
    z = 1.0 - (r - z);
    j = high_word(z);
    j = j.wrapping_add(shl(n, 20));
    if shr(j, 20) <= 0 {
        z = scalbn(z, n);
    } else {
        z = with_high(z, j.cast_unsigned());
    }
    s * z
}
