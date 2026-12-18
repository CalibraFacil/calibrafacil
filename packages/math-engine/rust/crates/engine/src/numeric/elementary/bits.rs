//! The word and shift operations the C sources of the trigonometric and power
//! functions are written with (`GET_HIGH_WORD`, `SET_LOW_WORD`, `int << n`),
//! as total functions: a double's halves through its bytes, and shifts that
//! drop the bits shifted out the way C's do on the values these sources use.

/// The high 32 bits of `x` (sign, exponent, top of the fraction).
pub(super) fn high(x: f64) -> u32 {
    let [a, b, c, d, _, _, _, _] = x.to_bits().to_be_bytes();
    u32::from_be_bytes([a, b, c, d])
}

/// The low 32 bits of `x`.
pub(super) fn low(x: f64) -> u32 {
    let [_, _, _, _, a, b, c, d] = x.to_bits().to_be_bytes();
    u32::from_be_bytes([a, b, c, d])
}

/// `x` with its high word replaced.
pub(super) fn with_high(x: f64, high: u32) -> f64 {
    let [h0, h1, h2, h3] = high.to_be_bytes();
    let [_, _, _, _, l0, l1, l2, l3] = x.to_bits().to_be_bytes();
    f64::from_bits(u64::from_be_bytes([h0, h1, h2, h3, l0, l1, l2, l3]))
}

/// `x` with its low word replaced.
pub(super) fn with_low(x: f64, low: u32) -> f64 {
    let [h0, h1, h2, h3, _, _, _, _] = x.to_bits().to_be_bytes();
    let [l0, l1, l2, l3] = low.to_be_bytes();
    f64::from_bits(u64::from_be_bytes([h0, h1, h2, h3, l0, l1, l2, l3]))
}

/// `a << n` on an int32 whose shift count is in `0..32`.
pub(super) fn shl(a: i32, n: i32) -> i32 {
    a.wrapping_shl(n.cast_unsigned())
}

/// `a >> n` on an int32 (arithmetic) whose shift count is in `0..32`.
pub(super) fn shr(a: i32, n: i32) -> i32 {
    a.wrapping_shr(n.cast_unsigned())
}

/// `a >> n` on a uint32 whose shift count is in `0..32`.
pub(super) fn ushr(a: u32, n: i32) -> u32 {
    a.wrapping_shr(n.cast_unsigned())
}

/// The biased exponent field of `x`, as the `(bits >> 52) & 0x7ff` of the C.
pub(super) fn exponent_field(x: f64) -> i32 {
    i32::try_from((x.to_bits() >> 52) & 0x7ff).unwrap_or(0)
}

/// A table lookup: the C indexes an array that the algorithm keeps in range;
/// out of range (never reached) the entry is zero.
pub(super) fn at(table: &[f64], index: usize) -> f64 {
    table.get(index).copied().unwrap_or(0.0)
}

/// A non-negative C `int` index as a `usize`; a negative one becomes an index
/// no table holds, so a lookup with it takes the out-of-range answer.
pub(super) fn index(i: i32) -> usize {
    usize::try_from(i).unwrap_or(usize::MAX)
}
