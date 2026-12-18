//! The work budget of one calculation (SPEC.md, section 10).
//!
//! # The model
//!
//! Every operation on big integers that this module performs, whether on an
//! exact value (comparisons and reductions included) or inside a ball of the
//! rounded functions, is charged before it runs, by a function of the sizes
//! of its operands alone: never of their digits, of the result, or of how
//! long the operation happened to take. The charge is in *units*, calibrated
//! so that a unit is at most about a nanosecond of native time. With
//! `L(x) = bits(x)/64 + 1` limbs, `lin = OP_BASE + LINEAR_WEIGHT·(L(a) + L(b))`
//! and `P(a, b)` the limb products of `numeric/bigint`'s multiplication
//! (schoolbook below `KARATSUBA_LIMBS` for the shorter operand, else the
//! longer cut into pieces of the shorter's length, each a Karatsuba product
//! `K(n) = 3·K(n/2) + KARATSUBA_LINEAR·n`):
//!
//! | operation | units |
//! | --- | --- |
//! | add, sub, compare, copy, shift | `lin` (a shift by `s` bits counts `s/64` limbs) |
//! | multiply | `lin + MUL_WEIGHT · P(L(a), L(b))` |
//! | divide, `q = L(a) − L(b) + 1` | `lin + DIV_BASE + DIV_WEIGHT · q · (L(b) + 1)` by algorithm D; `RECURSIVE_DIVISION_WEIGHT · P(q, L(b))` when both are long; `lin + DIV_BASE` when `a < b` |
//! | gcd, `s` the shorter, `l` the longer | divide `l` by `s`, then `GCD_WEIGHT · L(s)² + GCD_LINEAR · L(s)` |
//! | integer square root | `(bits(bits(a)) + 4)` divisions of `a` by half its size |
//! | power `a^n` | `MUL_WEIGHT · (P(R, R) + R · L(a) · s) + 2 · OP_BASE · s`, `R = L(n · bits(a))`, `s = bits(n) + 1` |
//! | decimal text ↔ integer, `c = D/19 + 1` chunks | `OP_BASE + RADIX_WEIGHT · c² + RADIX_LINEAR · c` |
//!
//! Each follows the algorithm `numeric/bigint` runs, so the charge tracks
//! the time across shapes as well as sizes: a product, quotient or gcd of a
//! huge and a tiny number is charged linearly in the huge one, as it costs.
//! A composite operation (adding two fractions, rounding to 34 digits, one
//! step of a series) is charged the sum of its parts, computed from its
//! operands' sizes before it starts; the reduction of a fraction by its gcd
//! is bounded by the gcd's size, at most the smaller part's
//! ([`cost_div_at_most`]).
//!
//! One calculation gets one [`Work`], passed by `&mut` to every operation. It
//! is a value, not a thread-local or a global: two calculations never share
//! one, and nothing about one calculation leaks into the next. Once the limit
//! is passed, the operation that passed it and every later one fails with
//! [`RealError::WorkExceeded`].
//!
//! # Calibration
//!
//! The weights were fitted to `echo calib | v1-real-driver` (`oracle/driver.rs`):
//! every charged primitive and exact operation over a grid of operand-size
//! pairs, each of 64, 256, 1 024, 4 096, 16 384 and 65 536 bits (exact values
//! to 16 384), so tiny × huge, balanced and huge ÷ tiny alike (x86-64,
//! release build, the engine's own big integers, 2026-12-18). Nanoseconds
//! per unit, minimum, median and maximum over the grid:
//!
//! | operation | min | median | max |
//! | --- | --- | --- | --- |
//! | add | 0.18 | 0.34 | 0.52 |
//! | compare | 0.004 | 0.02 | 0.18 |
//! | multiply | 0.26 | 0.83 | 1.14 |
//! | divide | 0.05 | 0.36 | 1.02 |
//! | gcd | 0.18 | 0.65 | 1.09 |
//! | exact `+` | 0.56 | 0.76 | 0.99 |
//! | exact `×` | 0.20 | 0.62 | 1.01 |
//! | exact `÷` | 0.19 | 0.61 | 1.01 |
//! | exact compare | 0.24 | 0.64 | 1.05 |
//! | reduction of a fraction | 0.33 | 0.74 | 1.02 |
//! | square root | 0.32 | 0.57 | 0.76 |
//! | radix conversion | 0.11 | 0.19 – 0.46 | 0.82 |
//!
//! The low minima are bounds that the operation beats when it can stop
//! early (a comparison of numbers of different lengths, a quotient of zero).
//! A whole rounded function runs at 0.6 to 0.8 ns per unit natively.
//!
//! [`DEFAULT_WORK_LIMIT`] is `2^30 ≈ 1.07·10^9` units: about a second of
//! native time at most. The heaviest legitimate work measured passes with
//! room: a rounded function takes 6 000 to 30 000 units; the most expensive
//! of the 1.2 million oracle cases, `atan` of a 34-digit argument near
//! `10^−3981` decided at 44 000 bits, takes 9·10^7 (8 %, 30 to 60 ms); `sin`
//! of `10^4800` takes 8.6·10^5; a multiply-add of two 34-digit decimals into
//! an exact sum takes about 4 300, so the 65 536 terms of `u_c²` for 256
//! correlated quantities take 2.8·10^8 (26 %, 0.2 s); and the worst formula
//! of the formula layer's default limits (a product or quotient chain over
//! 256 symbols, every one differentiated) takes 15 % (0.11 s).
//!
//! # Sizes
//!
//! Independently of the budget, no integer this module builds may exceed
//! [`MAX_INTERNAL_BITS`]: a shift or a power that would is refused before it
//! allocates, so that the memory of a calculation is bounded by a constant
//! and not by the budget.

use super::consts::Constants;
use super::error::RealError;

/// The units one calculation may spend unless its options say otherwise.
pub const DEFAULT_WORK_LIMIT: u64 = 1 << 30;

/// The largest integer, in bits, that any step of this module builds: twice
/// the largest working precision the rounded functions can reach (their cap
/// is below 2^16 bits) and the largest product of two exact values' parts.
pub const MAX_INTERNAL_BITS: usize = 1 << 18;

/// Every big-integer operation, however small, costs this much: its
/// allocation and dispatch take longer than the arithmetic below 4 limbs.
pub const OP_BASE: u64 = 40;
/// A limb of a linear pass (add, subtract, compare, copy, shift).
pub const LINEAR_WEIGHT: u64 = 1;
/// A limb product of a multiplication.
pub const MUL_WEIGHT: u64 = 1;
/// The shorter operand's length from which `numeric/bigint` multiplies by
/// Karatsuba's method (its `KARATSUBA_THRESHOLD`).
pub const KARATSUBA_LIMBS: u64 = 40;
/// The linear passes (additions, subtractions) of one Karatsuba level, per
/// limb.
pub const KARATSUBA_LINEAR: u64 = 6;
/// A row of algorithm D, per divisor limb plus one (a division by one limb
/// still costs a 2-by-1 division per row).
pub const DIV_WEIGHT: u64 = 3;
/// The divisor and quotient length from which `numeric/bigint` divides by
/// Burnikel and Ziegler's recursion (its `RECURSIVE_DIVISION_THRESHOLD`).
pub const RECURSIVE_DIVISION_LIMBS: u64 = 40;
/// The recursive division of a `q`-limb quotient by an `m`-limb divisor, in
/// products of that shape.
pub const RECURSIVE_DIVISION_WEIGHT: u64 = 4;
/// The set-up of a division (normalising both operands), beyond `OP_BASE`.
pub const DIV_BASE: u64 = 100;
/// A limb² of Lehmer's gcd, on the shorter operand.
pub const GCD_WEIGHT: u64 = 8;
/// A limb of Lehmer's gcd: each step's matrix and its application.
pub const GCD_LINEAR: u64 = 150;
/// A (19-digit chunk)² of a radix conversion.
pub const RADIX_WEIGHT: u64 = 4;
/// A 19-digit chunk of a radix conversion.
pub const RADIX_LINEAR: u64 = 100;

/// The work budget of one calculation, and the constants (π, ln 2, ln 10)
/// it has computed so far.
#[derive(Clone, Debug)]
pub struct Work {
    limit: u64,
    spent: u64,
    pub(super) constants: Constants,
}

impl Default for Work {
    fn default() -> Work {
        Work::new(DEFAULT_WORK_LIMIT)
    }
}

impl Work {
    /// A fresh budget of `limit` units.
    #[must_use]
    pub fn new(limit: u64) -> Work {
        Work {
            limit,
            spent: 0,
            constants: Constants::default(),
        }
    }

    /// The units spent so far (above the limit once it has been passed).
    #[must_use]
    pub fn spent(&self) -> u64 {
        self.spent
    }

    /// The limit this budget was created with.
    #[must_use]
    pub fn limit(&self) -> u64 {
        self.limit
    }

    /// Spends `units`; fails once the total passes the limit.
    pub fn charge(&mut self, units: u64) -> Result<(), RealError> {
        self.spent = self.spent.saturating_add(units);
        if self.spent > self.limit {
            return Err(RealError::WorkExceeded { limit: self.limit });
        }
        Ok(())
    }
}

/// `L(x)`: limbs of a `bits`-bit integer, plus one so that zero costs one.
#[must_use]
pub fn limbs(bits: usize) -> u64 {
    u64::try_from(bits / 64)
        .unwrap_or(u64::MAX)
        .saturating_add(1)
}

/// Linear work over operands of these sizes, in bits.
#[must_use]
pub fn cost_linear(a_bits: usize, b_bits: usize) -> u64 {
    LINEAR_WEIGHT
        .saturating_mul(limbs(a_bits).saturating_add(limbs(b_bits)))
        .saturating_add(OP_BASE)
}

/// Limb products of a balanced `n`-by-`n` product by Karatsuba's method:
/// `K(n) = n²` below [`KARATSUBA_LIMBS`], else `3·K(⌈n/2⌉) + KARATSUBA_LINEAR·n`.
/// The recursion is unrolled: one pass per halving, at most 64.
fn balanced_products(n: u64) -> u64 {
    let mut size = n;
    let mut copies: u64 = 1;
    let mut linear: u64 = 0;
    for _ in 0..64 {
        if size < KARATSUBA_LIMBS {
            break;
        }
        linear =
            linear.saturating_add(copies.saturating_mul(KARATSUBA_LINEAR).saturating_mul(size));
        copies = copies.saturating_mul(3);
        size = size.div_ceil(2);
    }
    linear.saturating_add(copies.saturating_mul(size).saturating_mul(size))
}

/// Limb products of an `a`-by-`b`-limb product as `numeric/bigint` does it:
/// schoolbook when the shorter has fewer than [`KARATSUBA_LIMBS`] limbs,
/// else the longer cut into pieces as long as the shorter, each a balanced
/// Karatsuba product.
#[must_use]
pub fn product_units(a: u64, b: u64) -> u64 {
    let (short, long) = if a <= b { (a, b) } else { (b, a) };
    if short < KARATSUBA_LIMBS {
        return short.saturating_mul(long);
    }
    long.div_ceil(short.max(1))
        .saturating_mul(balanced_products(short))
}

/// A product.
#[must_use]
pub fn cost_mul(a_bits: usize, b_bits: usize) -> u64 {
    MUL_WEIGHT
        .saturating_mul(product_units(limbs(a_bits), limbs(b_bits)))
        .saturating_add(cost_linear(a_bits, b_bits))
}

/// A division of an `a_bits` dividend by a `b_bits` divisor: `q = L(a) −
/// L(b) + 1` quotient limbs; algorithm D costs `q` rows of `L(b) + 1`, the
/// recursive division (divisor and quotient both long) a few products of
/// the quotient's shape.
#[must_use]
pub fn cost_div(a_bits: usize, b_bits: usize) -> u64 {
    if a_bits < b_bits {
        // The quotient is zero: a comparison and a copy of the dividend.
        return cost_linear(a_bits, 0).saturating_add(DIV_BASE);
    }
    let (a, b) = (limbs(a_bits), limbs(b_bits));
    let rows = a.saturating_sub(b).saturating_add(1);
    let body = if b >= RECURSIVE_DIVISION_LIMBS && rows > RECURSIVE_DIVISION_LIMBS {
        RECURSIVE_DIVISION_WEIGHT.saturating_mul(product_units(rows, b))
    } else {
        DIV_WEIGHT
            .saturating_mul(rows)
            .saturating_mul(b.saturating_add(1))
    };
    body.saturating_add(DIV_BASE)
        .saturating_add(cost_linear(a_bits, b_bits))
}

/// A division of an `a_bits` dividend by a divisor of at most `b_bits`
/// bits whose exact size is not known yet (the quotient of a reduction by
/// a gcd): the largest of [`cost_div`] at the divisor sizes where it can
/// peak, every one at most `b_bits` (the full size, half the dividend, and
/// just below the recursive division's threshold).
#[must_use]
pub fn cost_div_at_most(a_bits: usize, b_bits: usize) -> u64 {
    let ceiling = b_bits.min(a_bits);
    let below_recursion = usize::try_from(RECURSIVE_DIVISION_LIMBS.saturating_sub(1))
        .unwrap_or(usize::MAX)
        .saturating_mul(64);
    [ceiling, a_bits / 2, below_recursion]
        .into_iter()
        .map(|k| cost_div(a_bits, k.min(ceiling)))
        .max()
        .unwrap_or(0)
}

/// A gcd. Lehmer's algorithm first divides the longer operand by the
/// shorter (its top limbs cannot decide a quotient that large), then works
/// on two numbers of the shorter's length, quadratically: the charge is
/// that division plus a quadratic in the shorter operand alone, so a gcd of
/// a huge and a tiny number is linear in the huge one.
#[must_use]
pub fn cost_gcd(a_bits: usize, b_bits: usize) -> u64 {
    let (short_bits, long_bits) = if a_bits <= b_bits {
        (a_bits, b_bits)
    } else {
        (b_bits, a_bits)
    };
    let n = limbs(short_bits);
    GCD_WEIGHT
        .saturating_mul(n)
        .saturating_mul(n)
        .saturating_add(GCD_LINEAR.saturating_mul(n))
        .saturating_add(cost_div(long_bits, short_bits))
}

/// An integer square root by Newton's method from `2^⌈bits/2⌉`: at most
/// `bits(bits) + 4` steps, each a division of the number by one of half
/// its size; up to two limbs, one machine instruction.
#[must_use]
pub fn cost_sqrt(bits: usize) -> u64 {
    if bits <= 128 {
        // Two limbs or fewer: the machine's own integer square root.
        return cost_linear(bits, 0);
    }
    let steps = u64::from(usize::BITS.saturating_sub(bits.leading_zeros())).saturating_add(4);
    steps.saturating_mul(cost_div(bits, bits / 2))
}

/// `a^n` by repeated squaring: the result has at most `n·bits(a)` bits
/// (`R` limbs); the squarings cost at most `R²/3` together and each of the
/// `bits(n)` multiplications by `a` at most `R·L(a)`, and each step is an
/// operation of its own.
#[must_use]
pub fn cost_pow(base_bits: usize, exponent: usize) -> u64 {
    let result = limbs(base_bits.saturating_mul(exponent));
    let steps = u64::from(usize::BITS.saturating_sub(exponent.leading_zeros())).saturating_add(1);
    let products = product_units(result, result).saturating_add(
        result
            .saturating_mul(limbs(base_bits))
            .saturating_mul(steps),
    );
    MUL_WEIGHT
        .saturating_mul(products)
        .saturating_add(OP_BASE.saturating_mul(steps.saturating_mul(2)))
}

/// Decimal text of `digits` digits to an integer, or back.
#[must_use]
pub fn cost_radix(digits: usize) -> u64 {
    let n = u64::try_from(digits / 19)
        .unwrap_or(u64::MAX)
        .saturating_add(1);
    RADIX_WEIGHT
        .saturating_mul(n)
        .saturating_mul(n)
        .saturating_add(RADIX_LINEAR.saturating_mul(n))
        .saturating_add(OP_BASE)
}

/// Refuses an integer of more than [`MAX_INTERNAL_BITS`] before it is built.
pub fn check_bits(bits: usize) -> Result<(), RealError> {
    if bits > MAX_INTERNAL_BITS {
        return Err(RealError::ValueSize {
            max_bits: MAX_INTERNAL_BITS,
        });
    }
    Ok(())
}
