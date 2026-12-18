//! Argument reduction for `sin`, `cos` and `tan`: x - n*pi/2 as a sum of two
//! doubles in [-pi/4, pi/4]. A port of the `libm` crate 0.2.16 (`rem_pio2.rs`
//! and `rem_pio2_large.rs`), itself a port of FreeBSD's msun (`e_rem_pio2.c`,
//! `k_rem_pio2.c`). The expressions, their order and the constants are
//! theirs, so the doubles returned are the same bit for bit.
//!
//! `rem_pio2` reduces arguments up to 2^20*pi/2 with three rounds of Cody and
//! Waite steps on pi/2 split in 33-bit pieces; `rem_pio2_large` reduces any
//! other finite double from the digits of 2/pi, never computing the part of the
//! product that is a multiple of 8.
//!
//! What the C leaves to the caller is made total here. Its arrays are indexed
//! without a check; the algorithm keeps every index in range (the arrays hold
//! the most terms an f64 can need), so a lookup out of range is never made, and
//! when one would be it reads 0 and a write is dropped. Its loops that end on
//! a nonzero entry end at the array's first entry instead. Its `(int)` casts
//! of doubles are `binary64::f64_to_i32_saturating`, its shifts and integer sums the
//! wrapping forms.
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
//! Optimized by Bruce D. Evans.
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
//! The `libm` crate is MIT-licensed (rust-lang/libm).

use super::bits::{at, exponent_field, high, index, shl, shr};
use super::scalbn::scalbn;
use crate::binary64;

const EPS: f64 = 2.2204460492503131e-16;
const TO_INT: f64 = 1.5 / EPS;
/// 53 bits of 2/pi
const INV_PIO2: f64 = 6.36619772367581382433e-01; /* 0x3FE45F30, 0x6DC9C883 */
/// first 33 bits of pi/2
const PIO2_1: f64 = 1.57079632673412561417e+00; /* 0x3FF921FB, 0x54400000 */
/// pi/2 - PIO2_1
const PIO2_1T: f64 = 6.07710050650619224932e-11; /* 0x3DD0B461, 0x1A626331 */
/// second 33 bits of pi/2
const PIO2_2: f64 = 6.07710050630396597660e-11; /* 0x3DD0B461, 0x1A600000 */
/// pi/2 - (PIO2_1+PIO2_2)
const PIO2_2T: f64 = 2.02226624879595063154e-21; /* 0x3BA3198A, 0x2E037073 */
/// third 33 bits of pi/2
const PIO2_3: f64 = 2.02226624871116645580e-21; /* 0x3BA3198A, 0x2E000000 */
/// pi/2 - (PIO2_1+PIO2_2+PIO2_3)
const PIO2_3T: f64 = 8.47842766036889956997e-32; /* 0x397B839A, 0x252049C1 */

/// 2^24
const X1P24: f64 = f64::from_bits(0x4170000000000000);
/// 2^-24
const X1P_24: f64 = f64::from_bits(0x3e70000000000000);

/// The reduction for |x| up to 2^20*pi/2, and for the multiples of pi/2 below
/// 9pi/4, where the one-step forms cancel: n = rint(x/(pi/2)), the remainder
/// from up to three rounds, each good to 33 more bits.
fn medium(x: f64, ix: u32) -> (i32, f64, f64) {
    let tmp = x * INV_PIO2 + TO_INT;
    let f_n = tmp - TO_INT;
    let n = binary64::f64_to_i32_saturating(f_n);
    let mut r = x - f_n * PIO2_1;
    let mut w = f_n * PIO2_1T;
    let mut y0 = r - w;
    let ey = exponent_field(y0);
    let ex = i32::try_from(ix >> 20).unwrap_or(0);
    if ex.wrapping_sub(ey) > 16 {
        let t = r;
        w = f_n * PIO2_2;
        r = t - w;
        w = f_n * PIO2_2T - ((t - r) - w);
        y0 = r - w;
        let ey = exponent_field(y0);
        if ex.wrapping_sub(ey) > 49 {
            let t = r;
            w = f_n * PIO2_3;
            r = t - w;
            w = f_n * PIO2_3T - ((t - r) - w);
            y0 = r - w;
        }
    }
    let y1 = (r - y0) - w;
    (n, y0, y1)
}

/// x rem pi/2 as `(n, y0, y1)` with x = n*pi/2 + y0 + y1 and |y0 + y1| <= pi/4
/// (n mod 8 for the large arguments); the caller has dealt with |x| <= pi/4.
/// An infinity or a NaN gives `(0, NaN, NaN)`.
pub(super) fn rem_pio2(x: f64) -> (i32, f64, f64) {
    let negative = x.is_sign_negative();
    let ix = high(x) & 0x7fffffff;
    if ix <= 0x400f6a7a {
        if (ix & 0xfffff) == 0x921fb {
            return medium(x, ix);
        }
        if ix <= 0x4002d97c {
            if !negative {
                let z = x - PIO2_1;
                let y0 = z - PIO2_1T;
                let y1 = (z - y0) - PIO2_1T;
                return (1, y0, y1);
            }
            let z = x + PIO2_1;
            let y0 = z + PIO2_1T;
            let y1 = (z - y0) + PIO2_1T;
            return (-1, y0, y1);
        } else if !negative {
            let z = x - 2.0 * PIO2_1;
            let y0 = z - 2.0 * PIO2_1T;
            let y1 = (z - y0) - 2.0 * PIO2_1T;
            return (2, y0, y1);
        }
        let z = x + 2.0 * PIO2_1;
        let y0 = z + 2.0 * PIO2_1T;
        let y1 = (z - y0) + 2.0 * PIO2_1T;
        return (-2, y0, y1);
    }
    if ix <= 0x401c463b {
        if ix <= 0x4015fdbc {
            if ix == 0x4012d97c {
                return medium(x, ix);
            }
            if !negative {
                let z = x - 3.0 * PIO2_1;
                let y0 = z - 3.0 * PIO2_1T;
                let y1 = (z - y0) - 3.0 * PIO2_1T;
                return (3, y0, y1);
            }
            let z = x + 3.0 * PIO2_1;
            let y0 = z + 3.0 * PIO2_1T;
            let y1 = (z - y0) + 3.0 * PIO2_1T;
            return (-3, y0, y1);
        }
        if ix == 0x401921fb {
            return medium(x, ix);
        }
        if !negative {
            let z = x - 4.0 * PIO2_1;
            let y0 = z - 4.0 * PIO2_1T;
            let y1 = (z - y0) - 4.0 * PIO2_1T;
            return (4, y0, y1);
        }
        let z = x + 4.0 * PIO2_1;
        let y0 = z + 4.0 * PIO2_1T;
        let y1 = (z - y0) + 4.0 * PIO2_1T;
        return (-4, y0, y1);
    }
    if ix < 0x413921fb {
        return medium(x, ix);
    }
    if ix >= 0x7ff00000 {
        return (0, f64::NAN, f64::NAN);
    }
    let mut ui = x.to_bits();
    ui &= (!1u64) >> 12;
    ui |= (0x3ff + 23) << 52;
    let mut z = f64::from_bits(ui);
    let mut tx = [0.0f64; 3];
    for slot in tx.iter_mut().take(2) {
        *slot = f64::from(binary64::f64_to_i32_saturating(z));
        z = (z - *slot) * X1P24;
    }
    if let Some(slot) = tx.get_mut(2) {
        *slot = z;
    }
    let mut i = 2usize;
    while i != 0 && at(&tx, i) == 0.0 {
        i = i.wrapping_sub(1);
    }
    let mut ty = [0.0f64; 3];
    let e0 = i32::try_from(ix >> 20)
        .unwrap_or(0)
        .wrapping_sub(0x3ff + 23);
    let n = rem_pio2_large(tx.get(..=i).unwrap_or(&[]), &mut ty, e0, 1);
    if negative {
        return (n.wrapping_neg(), -at(&ty, 0), -at(&ty, 1));
    }
    (n, at(&ty, 0), at(&ty, 1))
}

/// jk+1, the initial number of terms of `IPIO2` used, by precision: 24, 53, 64
/// and 113 bits.
const INIT_JK: [usize; 4] = [3, 4, 4, 6];

/// 2/pi in 24-bit chunks: entry i is the (24*i)-th to (24*i+23)-th bit after
/// the binary point, so `IPIO2[i] * 2^(-24(i+1))`. It needs at least
/// (e0-3)/24 + jk terms; 690 serves quad precision.
const IPIO2: [i32; 690] = [
    0xA2F983, 0x6E4E44, 0x1529FC, 0x2757D1, 0xF534DD, 0xC0DB62, 0x95993C, 0x439041, 0xFE5163,
    0xABDEBB, 0xC561B7, 0x246E3A, 0x424DD2, 0xE00649, 0x2EEA09, 0xD1921C, 0xFE1DEB, 0x1CB129,
    0xA73EE8, 0x8235F5, 0x2EBB44, 0x84E99C, 0x7026B4, 0x5F7E41, 0x3991D6, 0x398353, 0x39F49C,
    0x845F8B, 0xBDF928, 0x3B1FF8, 0x97FFDE, 0x05980F, 0xEF2F11, 0x8B5A0A, 0x6D1F6D, 0x367ECF,
    0x27CB09, 0xB74F46, 0x3F669E, 0x5FEA2D, 0x7527BA, 0xC7EBE5, 0xF17B3D, 0x0739F7, 0x8A5292,
    0xEA6BFB, 0x5FB11F, 0x8D5D08, 0x560330, 0x46FC7B, 0x6BABF0, 0xCFBC20, 0x9AF436, 0x1DA9E3,
    0x91615E, 0xE61B08, 0x659985, 0x5F14A0, 0x68408D, 0xFFD880, 0x4D7327, 0x310606, 0x1556CA,
    0x73A8C9, 0x60E27B, 0xC08C6B, 0x47C419, 0xC367CD, 0xDCE809, 0x2A8359, 0xC4768B, 0x961CA6,
    0xDDAF44, 0xD15719, 0x053EA5, 0xFF0705, 0x3F7E33, 0xE832C2, 0xDE4F98, 0x327DBB, 0xC33D26,
    0xEF6B1E, 0x5EF89F, 0x3A1F35, 0xCAF27F, 0x1D87F1, 0x21907C, 0x7C246A, 0xFA6ED5, 0x772D30,
    0x433B15, 0xC614B5, 0x9D19C3, 0xC2C4AD, 0x414D2C, 0x5D000C, 0x467D86, 0x2D71E3, 0x9AC69B,
    0x006233, 0x7CD2B4, 0x97A7B4, 0xD55537, 0xF63ED7, 0x1810A3, 0xFC764D, 0x2A9D64, 0xABD770,
    0xF87C63, 0x57B07A, 0xE71517, 0x5649C0, 0xD9D63B, 0x3884A7, 0xCB2324, 0x778AD6, 0x23545A,
    0xB91F00, 0x1B0AF1, 0xDFCE19, 0xFF319F, 0x6A1E66, 0x615799, 0x47FBAC, 0xD87F7E, 0xB76522,
    0x89E832, 0x60BFE6, 0xCDC4EF, 0x09366C, 0xD43F5D, 0xD7DE16, 0xDE3B58, 0x929BDE, 0x2822D2,
    0xE88628, 0x4D58E2, 0x32CAC6, 0x16E308, 0xCB7DE0, 0x50C017, 0xA71DF3, 0x5BE018, 0x34132E,
    0x621283, 0x014883, 0x5B8EF5, 0x7FB0AD, 0xF2E91E, 0x434A48, 0xD36710, 0xD8DDAA, 0x425FAE,
    0xCE616A, 0xA4280A, 0xB499D3, 0xF2A606, 0x7F775C, 0x83C2A3, 0x883C61, 0x78738A, 0x5A8CAF,
    0xBDD76F, 0x63A62D, 0xCBBFF4, 0xEF818D, 0x67C126, 0x45CA55, 0x36D9CA, 0xD2A828, 0x8D61C2,
    0x77C912, 0x142604, 0x9B4612, 0xC459C4, 0x44C5C8, 0x91B24D, 0xF31700, 0xAD43D4, 0xE54929,
    0x10D5FD, 0xFCBE00, 0xCC941E, 0xEECE70, 0xF53E13, 0x80F1EC, 0xC3E7B3, 0x28F8C7, 0x940593,
    0x3E71C1, 0xB3092E, 0xF3450B, 0x9C1288, 0x7B20AB, 0x9FB52E, 0xC29247, 0x2F327B, 0x6D550C,
    0x90A772, 0x1FE76B, 0x96CB31, 0x4A1679, 0xE27941, 0x89DFF4, 0x9794E8, 0x84E6E2, 0x973199,
    0x6BED88, 0x365F5F, 0x0EFDBB, 0xB49A48, 0x6CA467, 0x427271, 0x325D8D, 0xB8159F, 0x09E5BC,
    0x25318D, 0x3974F7, 0x1C0530, 0x010C0D, 0x68084B, 0x58EE2C, 0x90AA47, 0x02E774, 0x24D6BD,
    0xA67DF7, 0x72486E, 0xEF169F, 0xA6948E, 0xF691B4, 0x5153D1, 0xF20ACF, 0x339820, 0x7E4BF5,
    0x6863B2, 0x5F3EDD, 0x035D40, 0x7F8985, 0x295255, 0xC06437, 0x10D86D, 0x324832, 0x754C5B,
    0xD4714E, 0x6E5445, 0xC1090B, 0x69F52A, 0xD56614, 0x9D0727, 0x50045D, 0xDB3BB4, 0xC576EA,
    0x17F987, 0x7D6B49, 0xBA271D, 0x296996, 0xACCCC6, 0x5414AD, 0x6AE290, 0x89D988, 0x50722C,
    0xBEA404, 0x940777, 0x7030F3, 0x27FC00, 0xA871EA, 0x49C266, 0x3DE064, 0x83DD97, 0x973FA3,
    0xFD9443, 0x8C860D, 0xDE4131, 0x9D3992, 0x8C70DD, 0xE7B717, 0x3BDF08, 0x2B3715, 0xA0805C,
    0x93805A, 0x921110, 0xD8E80F, 0xAF806C, 0x4BFFDB, 0x0F9038, 0x761859, 0x15A562, 0xBBCB61,
    0xB989C7, 0xBD4010, 0x04F2D2, 0x277549, 0xF6B6EB, 0xBB22DB, 0xAA140A, 0x2F2689, 0x768364,
    0x333B09, 0x1A940E, 0xAA3A51, 0xC2A31D, 0xAEEDAF, 0x12265C, 0x4DC26D, 0x9C7A2D, 0x9756C0,
    0x833F03, 0xF6F009, 0x8C402B, 0x99316D, 0x07B439, 0x15200C, 0x5BC3D8, 0xC492F5, 0x4BADC6,
    0xA5CA4E, 0xCD37A7, 0x36A9E6, 0x9492AB, 0x6842DD, 0xDE6319, 0xEF8C76, 0x528B68, 0x37DBFC,
    0xABA1AE, 0x3115DF, 0xA1AE00, 0xDAFB0C, 0x664D64, 0xB705ED, 0x306529, 0xBF5657, 0x3AFF47,
    0xB9F96A, 0xF3BE75, 0xDF9328, 0x3080AB, 0xF68C66, 0x15CB04, 0x0622FA, 0x1DE4D9, 0xA4B33D,
    0x8F1B57, 0x09CD36, 0xE9424E, 0xA4BE13, 0xB52333, 0x1AAAF0, 0xA8654F, 0xA5C1D2, 0x0F3F0B,
    0xCD785B, 0x76F923, 0x048B7B, 0x721789, 0x53A6C6, 0xE26E6F, 0x00EBEF, 0x584A9B, 0xB7DAC4,
    0xBA66AA, 0xCFCF76, 0x1D02D1, 0x2DF1B1, 0xC1998C, 0x77ADC3, 0xDA4886, 0xA05DF7, 0xF480C6,
    0x2FF0AC, 0x9AECDD, 0xBC5C3F, 0x6DDED0, 0x1FC790, 0xB6DB2A, 0x3A25A3, 0x9AAF00, 0x9353AD,
    0x0457B6, 0xB42D29, 0x7E804B, 0xA707DA, 0x0EAA76, 0xA1597B, 0x2A1216, 0x2DB7DC, 0xFDE5FA,
    0xFEDB89, 0xFDBE89, 0x6C76E4, 0xFCA906, 0x70803E, 0x156E85, 0xFF87FD, 0x073E28, 0x336761,
    0x86182A, 0xEABD4D, 0xAFE7B3, 0x6E6D8F, 0x396795, 0x5BBF31, 0x48D784, 0x16DF30, 0x432DC7,
    0x356125, 0xCE70C9, 0xB8CB30, 0xFD6CBF, 0xA200A4, 0xE46C05, 0xA0DD5A, 0x476F21, 0xD21262,
    0x845CB9, 0x496170, 0xE0566B, 0x015299, 0x375550, 0xB7D51E, 0xC4F133, 0x5F6E13, 0xE4305D,
    0xA92E85, 0xC3B21D, 0x3632A1, 0xA4B708, 0xD4B1EA, 0x21F716, 0xE4698F, 0x77FF27, 0x80030C,
    0x2D408D, 0xA0CD4F, 0x99A520, 0xD3A2B3, 0x0A5D2F, 0x42F9B4, 0xCBDA11, 0xD0BE7D, 0xC1DB9B,
    0xBD17AB, 0x81A2CA, 0x5C6A08, 0x17552E, 0x550027, 0xF0147F, 0x8607E1, 0x640B14, 0x8D4196,
    0xDEBE87, 0x2AFDDA, 0xB6256B, 0x34897B, 0xFEF305, 0x9EBFB9, 0x4F6A68, 0xA82A4A, 0x5AC44F,
    0xBCF82D, 0x985AD7, 0x95C7F4, 0x8D4D0D, 0xA63A20, 0x5F57A4, 0xB13F14, 0x953880, 0x0120CC,
    0x86DD71, 0xB6DEC9, 0xF560BF, 0x11654D, 0x6B0701, 0xACB08C, 0xD0C0B2, 0x485551, 0x0EFB1E,
    0xC37295, 0x3B06A3, 0x3540C0, 0x7BDC06, 0xCC45E0, 0xFA294E, 0xC8CAD6, 0x41F3E8, 0xDE647C,
    0xD8649B, 0x31BED9, 0xC397A4, 0xD45877, 0xC5E369, 0x13DAF0, 0x3C3ABA, 0x461846, 0x5F7555,
    0xF5BDD2, 0xC6926E, 0x5D2EAC, 0xED440E, 0x423E1C, 0x87C461, 0xE9FD29, 0xF3D6E7, 0xCA7C22,
    0x35916F, 0xC5E008, 0x8DD7FF, 0xE26A6E, 0xC6FDB0, 0xC10893, 0x745D7C, 0xB2AD6B, 0x9D6ECD,
    0x7B723E, 0x6A11C6, 0xA9CFF7, 0xDF7329, 0xBAC9B5, 0x5100B7, 0x0DB2E2, 0x24BA74, 0x607DE5,
    0x8AD874, 0x2C150D, 0x0C1881, 0x94667E, 0x162901, 0x767A9F, 0xBEFDFD, 0xEF4556, 0x367ED9,
    0x13D9EC, 0xB9BA8B, 0xFC97C4, 0x27A831, 0xC36EF1, 0x36C594, 0x56A8D8, 0xB5A8B4, 0x0ECCCF,
    0x2D8912, 0x34576F, 0x89562C, 0xE3CE99, 0xB920D6, 0xAA5E6B, 0x9C2A3E, 0xCC5F11, 0x4A0BFD,
    0xFBF4E1, 0x6D3B8E, 0x2C86E2, 0x84D4E9, 0xA9B4FC, 0xD1EEEF, 0xC9352E, 0x61392F, 0x442138,
    0xC8D91B, 0x0AFC81, 0x6A4AFB, 0xD81C2F, 0x84B453, 0x8C994E, 0xCC2254, 0xDC552A, 0xD6C6C0,
    0x96190B, 0xB8701A, 0x649569, 0x605A26, 0xEE523F, 0x0F117F, 0x11B5F4, 0xF5CBFC, 0x2DBC34,
    0xEEBC34, 0xCC5DE8, 0x605EDD, 0x9B8E67, 0xEF3392, 0xB817C9, 0x9B5861, 0xBC57E1, 0xC68351,
    0x103ED8, 0x4871DD, 0xDD1C2D, 0xA118AF, 0x462C21, 0xD7F359, 0x987AD9, 0xC0549E, 0xFA864F,
    0xFC0656, 0xAE79E5, 0x362289, 0x22AD38, 0xDC9367, 0xAAE855, 0x382682, 0x9BE7CA, 0xA40D51,
    0xB13399, 0x0ED7A9, 0x480569, 0xF0B265, 0xA7887F, 0x974C88, 0x36D1F9, 0xB39221, 0x4A827B,
    0x21CF98, 0xDC9F40, 0x5547DC, 0x3A74E1, 0x42EB67, 0xDF9DFE, 0x5FD45E, 0xA4677B, 0x7AACBA,
    0xA2F655, 0x23882B, 0x55BA41, 0x086E59, 0x862A21, 0x834739, 0xE6E389, 0xD49EE5, 0x40FB49,
    0xE956FF, 0xCA0F1C, 0x8A59C5, 0x2BFA94, 0xC5C1D3, 0xCFC50F, 0xAE5ADB, 0x86C547, 0x624385,
    0x3B8621, 0x94792C, 0x876110, 0x7B4C2A, 0x1A2C80, 0x12BF43, 0x902688, 0x893C78, 0xE4C4A8,
    0x7BDBE5, 0xC23AC4, 0xEAF426, 0x8A67F7, 0xBF920D, 0x2BA365, 0xB1933D, 0x0B7CBD, 0xDC51A4,
    0x63DD27, 0xDDE169, 0x19949A, 0x9529A8, 0x28CE68, 0xB4ED09, 0x209F44, 0xCA984E, 0x638270,
    0x237C7E, 0x32B90F, 0x8EF5A7, 0xE75614, 0x08F121, 0x2A9DB5, 0x4D7E6F, 0x5119A5, 0xABF9B5,
    0xD6DF82, 0x61DD96, 0x023616, 0x9F3AC4, 0xA1A283, 0x6DED72, 0x7A8D39, 0xA9B882, 0x5C326B,
    0x5B2746, 0xED3400, 0x7700D2, 0x55F4FC, 0x4D5901, 0x8071E0,
];
/// pi/2 cut in 24-bit chunks.
const PIO2: [f64; 8] = [
    1.57079625129699707031e+00, /* 0x3FF921FB, 0x40000000 */
    7.54978941586159635335e-08, /* 0x3E74442D, 0x00000000 */
    5.39030252995776476554e-15, /* 0x3CF84698, 0x80000000 */
    3.28200341580791294123e-22, /* 0x3B78CC51, 0x60000000 */
    1.27065575308067607349e-29, /* 0x39F01B83, 0x80000000 */
    1.22933308981111328932e-36, /* 0x387A2520, 0x40000000 */
    2.73370053816464559624e-44, /* 0x36E38222, 0x80000000 */
    2.16741683877804819444e-51, /* 0x3569F31D, 0x00000000 */
];

fn set(table: &mut [f64], i: usize, value: f64) {
    if let Some(slot) = table.get_mut(i) {
        *slot = value;
    }
}

fn int_at(table: &[i32], i: usize) -> i32 {
    table.get(i).copied().unwrap_or(0)
}

fn set_int(table: &mut [i32], i: usize, value: i32) {
    if let Some(slot) = table.get_mut(i) {
        *slot = value;
    }
}

/// The product of the 24-bit pieces `x` and the digits `f` of 2/pi that
/// belongs to position `i`: the sum over j of x[j] * f[jx + i - j].
fn product(x: &[f64], f: &[f64], jx: usize, i: usize) -> f64 {
    let mut fw = 0f64;
    for j in 0..=jx {
        fw += at(x, j) * at(f, jx.wrapping_add(i).wrapping_sub(j));
    }
    fw
}

/// The last three bits of N, and in `y` the remainder of x - N*pi/2 in
/// [-pi/2, pi/2], for `x` given as `nx` pieces of 24 bits with the exponent of
/// the first one `e0` (at most 16360), in the precision `prec`: 0 for 24 bits
/// (`y` has 1 entry), 1 and 2 for 53 and 64 (2 entries), 3 for 113 (3
/// entries). The method computes the integer part modulo 8 and the fraction of
/// x*(2/pi) without the product's high part, which is known to be a multiple of
/// 8; so the work does not grow with the exponent.
///
/// A `prec` above 3, or an empty `x`, is not an input of the C; it returns 0
/// and leaves `y` alone.
pub(super) fn rem_pio2_large(x: &[f64], y: &mut [f64], e0: i32, prec: usize) -> i32 {
    let mut f = [0f64; 20];
    let mut fq = [0f64; 20];
    let mut q = [0f64; 20];
    let mut iq = [0i32; 20];

    let Some(&jk) = INIT_JK.get(prec) else {
        return 0;
    };
    let Some(jx) = x.len().checked_sub(1) else {
        return 0;
    };
    let jp = jk;

    let mut jv = e0.wrapping_sub(3) / 24;
    if jv < 0 {
        jv = 0;
    }
    let mut q0 = e0.wrapping_sub(24i32.wrapping_mul(jv.wrapping_add(1)));
    let jv_int = jv;
    let jv = index(jv);

    let mut j = jv_int.wrapping_sub(i32::try_from(jx).unwrap_or(0));
    let m = jx.wrapping_add(jk);
    for i in 0..=m {
        let digit = if j < 0 {
            0.
        } else {
            f64::from(int_at(&IPIO2, index(j)))
        };
        set(&mut f, i, digit);
        j = j.wrapping_add(1);
    }

    for i in 0..=jk {
        set(&mut q, i, product(x, &f, jx, i));
    }

    let mut jz = jk;
    let mut z;
    let mut n;
    let mut ih;
    loop {
        let mut i = 0i32;
        z = at(&q, jz);
        for j in (1..=jz).rev() {
            let fw = f64::from(binary64::f64_to_i32_saturating(X1P_24 * z));
            set_int(
                &mut iq,
                index(i),
                binary64::f64_to_i32_saturating(z - X1P24 * fw),
            );
            z = at(&q, j.wrapping_sub(1)) + fw;
            i = i.wrapping_add(1);
        }

        let last = jz.wrapping_sub(1);
        z = scalbn(z, q0);
        z -= 8.0 * (z * 0.125).floor();
        n = binary64::f64_to_i32_saturating(z);
        z -= f64::from(n);
        ih = 0;
        if q0 > 0 {
            let carried = shr(int_at(&iq, last), 24i32.wrapping_sub(q0));
            n = n.wrapping_add(carried);
            let reduced = int_at(&iq, last).wrapping_sub(shl(carried, 24i32.wrapping_sub(q0)));
            set_int(&mut iq, last, reduced);
            ih = shr(int_at(&iq, last), 23i32.wrapping_sub(q0));
        } else if q0 == 0 {
            ih = shr(int_at(&iq, last), 23);
        } else if z >= 0.5 {
            ih = 2;
        }

        if ih > 0 {
            n = n.wrapping_add(1);
            let mut carry = 0i32;
            for i in 0..jz {
                let j = int_at(&iq, i);
                if carry == 0 {
                    if j != 0 {
                        carry = 1;
                        set_int(&mut iq, i, 0x1000000i32.wrapping_sub(j));
                    }
                } else {
                    set_int(&mut iq, i, 0xffffffi32.wrapping_sub(j));
                }
            }
            if q0 > 0 {
                let kept = int_at(&iq, last);
                match q0 {
                    1 => set_int(&mut iq, last, kept & 0x7fffff),
                    2 => set_int(&mut iq, last, kept & 0x3fffff),
                    _ => {}
                }
            }
            if ih == 2 {
                z = 1. - z;
                if carry != 0 {
                    z -= scalbn(1., q0);
                }
            }
        }

        if z == 0. {
            let mut j = 0i32;
            for i in (jk..=last).rev() {
                j |= int_at(&iq, i);
            }
            if j == 0 {
                let mut k = 1usize;
                while k <= jk && int_at(&iq, jk.wrapping_sub(k)) == 0 {
                    k = k.wrapping_add(1);
                }
                for i in jz.wrapping_add(1)..=jz.wrapping_add(k) {
                    set(
                        &mut f,
                        jx.wrapping_add(i),
                        f64::from(int_at(&IPIO2, jv.wrapping_add(i))),
                    );
                    set(&mut q, i, product(x, &f, jx, i));
                }
                jz = jz.wrapping_add(k);
                continue;
            }
        }
        break;
    }

    if z == 0. {
        jz = jz.wrapping_sub(1);
        q0 = q0.wrapping_sub(24);
        while int_at(&iq, jz) == 0 {
            if jz == 0 {
                return 0;
            }
            jz = jz.wrapping_sub(1);
            q0 = q0.wrapping_sub(24);
        }
    } else {
        z = scalbn(z, q0.wrapping_neg());
        if z >= X1P24 {
            let fw = f64::from(binary64::f64_to_i32_saturating(X1P_24 * z));
            set_int(&mut iq, jz, binary64::f64_to_i32_saturating(z - X1P24 * fw));
            jz = jz.wrapping_add(1);
            q0 = q0.wrapping_add(24);
            set_int(&mut iq, jz, binary64::f64_to_i32_saturating(fw));
        } else {
            set_int(&mut iq, jz, binary64::f64_to_i32_saturating(z));
        }
    }

    let mut fw = scalbn(1., q0);
    for i in (0..=jz).rev() {
        set(&mut q, i, fw * f64::from(int_at(&iq, i)));
        fw *= X1P_24;
    }

    for i in (0..=jz).rev() {
        fw = 0f64;
        let mut k = 0usize;
        while k <= jp && k <= jz.wrapping_sub(i) {
            fw += at(&PIO2, k) * at(&q, i.wrapping_add(k));
            k = k.wrapping_add(1);
        }
        set(&mut fq, jz.wrapping_sub(i), fw);
    }

    match prec {
        0 => {
            fw = 0f64;
            for i in (0..=jz).rev() {
                fw += at(&fq, i);
            }
            set(y, 0, if ih == 0 { fw } else { -fw });
        }
        1 | 2 => {
            fw = 0f64;
            for i in (0..=jz).rev() {
                fw += at(&fq, i);
            }
            set(y, 0, if ih == 0 { fw } else { -fw });
            fw = at(&fq, 0) - fw;
            for i in 1..=jz {
                fw += at(&fq, i);
            }
            set(y, 1, if ih == 0 { fw } else { -fw });
        }
        3 => {
            for i in (1..=jz).rev() {
                let below = at(&fq, i.wrapping_sub(1));
                let here = at(&fq, i);
                let sum = below + here;
                set(&mut fq, i, here + (below - sum));
                set(&mut fq, i.wrapping_sub(1), sum);
            }
            for i in (2..=jz).rev() {
                let below = at(&fq, i.wrapping_sub(1));
                let here = at(&fq, i);
                let sum = below + here;
                set(&mut fq, i, here + (below - sum));
                set(&mut fq, i.wrapping_sub(1), sum);
            }
            fw = 0f64;
            for i in (2..=jz).rev() {
                fw += at(&fq, i);
            }
            if ih == 0 {
                set(y, 0, at(&fq, 0));
                set(y, 1, at(&fq, 1));
                set(y, 2, fw);
            } else {
                set(y, 0, -at(&fq, 0));
                set(y, 1, -at(&fq, 1));
                set(y, 2, -fw);
            }
        }
        _ => {}
    }
    n & 7
}
