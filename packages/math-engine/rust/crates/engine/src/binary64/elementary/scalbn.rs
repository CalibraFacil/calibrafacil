//! `scalbn` for doubles: a port of the `libm` crate 0.2.16 (`scalbn.rs`, the
//! generic algorithm of its `generic/scalbn.rs`), the multiplication by a power
//! of two that the argument reduction and `pow` need. Multiplying by
//! 2^n is exact unless the result is subnormal; the prescaling below keeps the
//! rounding to a single, last multiplication.
//!
//! The `libm` crate is MIT-licensed (rust-lang/libm); its `scalbn` is derived
//! from musl libc (MIT, Copyright 2005-2020 Rich Felker, et al.).

use crate::binary64;

/// 2^1023.
const TWO_1023: f64 = f64::from_bits(0x7fe0_0000_0000_0000);
/// 2^-1022 * 2^53 = 2^-969: scaling by it cannot make a double subnormal.
const TWO_M969: f64 = f64::from_bits(0x0360_0000_0000_0000);

/// `x * 2^n`, rounded once.
pub(super) fn scalbn(mut x: f64, mut n: i32) -> f64 {
    const EXP_MAX: i32 = 1023;
    const EXP_MIN: i32 = -1022;
    const ADD: i32 = 969;
    if n > EXP_MAX {
        x *= TWO_1023;
        n = n.saturating_sub(EXP_MAX);
        if n > EXP_MAX {
            x *= TWO_1023;
            n = n.saturating_sub(EXP_MAX);
            if n > EXP_MAX {
                n = EXP_MAX;
            }
        }
    } else if n < EXP_MIN {
        x *= TWO_M969;
        n = n.saturating_add(ADD);
        if n < EXP_MIN {
            x *= TWO_M969;
            n = n.saturating_add(ADD);
            if n < EXP_MIN {
                n = EXP_MIN;
            }
        }
    }
    x * binary64::pow2(n)
}
