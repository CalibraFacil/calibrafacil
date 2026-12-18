//! The work budget of one calculation (SPEC.md, section 10).
//!
//! # The model
//!
//! Every operation on big integers that this module performs, whether on an
//! exact value (comparisons and reductions included) or inside a ball of the
//! rounded functions, is charged before it runs, by a function of the sizes
//! of its operands alone: never of their digits, of the result, or of how
//! long the operation happened to take. The charge is in *units*, one unit
//! being about one product of two 64-bit limbs (a limb is 64 bits whatever
//! the big-integer implementation uses inside). With `L(x) = bits(x) / 64 + 1`:
//!
//! | operation             | units                                            |
//! | --------------------- | ------------------------------------------------ |
//! | add, sub, compare, copy, shift by s bits | `L(a) + L(b) + s / 64`        |
//! | multiply              | `L(a) · L(b) + L(a) + L(b)`                      |
//! | divide                | `DIV_WEIGHT · (L(a) − L(b) + 1) · L(b) + L(a) + L(b)` |
//! | gcd                   | `GCD_WEIGHT · max(L(a), L(b))²`                  |
//! | integer square root   | `SQRT_WEIGHT · L(a)²`                            |
//! | power `a^n`           | `R² + R · L(a) · (bits(n) + 1)`, `R = L(n · bits(a))` |
//! | decimal text ↔ integer of D digits | `RADIX_WEIGHT · (D / 19 + 1)²`      |
//!
//! Each is an upper bound of the operation's cost with the algorithms of
//! `numeric/bigint` (schoolbook or Karatsuba products, Knuth's division,
//! Lehmer's gcd, Newton's square root, divide-and-conquer radix conversion),
//! so the units spent bound the time taken. A composite operation (adding two
//! fractions, rounding to 34 digits, one step of a series) is charged the sum
//! of its parts' bounds, computed from its operands' sizes before it starts.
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
//! every charged primitive and exact operation, timed at operand sizes of 64
//! to 131 072 bits (x86-64, release build, the engine's own big integers,
//! 2026-12-17, with other jobs running). The fit keeps the time per unit at
//! or below about one nanosecond everywhere:
//!
//! | operation       | ns per unit, 64 → 131 072 bits |
//! | --------------- | ------------------------------ |
//! | add, compare, shift | 0.01 – 0.6                 |
//! | multiply        | 0.3 – 1.2 (Karatsuba makes large products cheaper than charged) |
//! | divide          | 0.3 – 1.6 (the worst at 2 to 5 limbs) |
//! | gcd             | 0.9 – 1.5                      |
//! | square root     | 0.4 – 1.3                      |
//! | radix conversion| 0.2 – 1.2                      |
//! | exact `+ × ÷ compare` | 0.7 – 1.3                |
//! | a whole rounded function | 0.43 – 0.75 natively, 1.2 – 1.6 in WebAssembly (Node 26) |
//!
//! [`DEFAULT_WORK_LIMIT`] is `2^30 ≈ 1.07·10^9` units: at most about 1.6 s of
//! native time in the worst mix of operations, 0.5 to 0.8 s for the usual
//! one. The heaviest legitimate work measured passes with room: a rounded
//! function takes 5 000 to 30 000 units (0.0005 % to 0.003 % of the limit);
//! the most expensive of the 1.2 million oracle cases, `atan` of a
//! 34-digit argument near `10^−3981` decided at 44 000 bits, takes 1.4·10^8
//! units (13 %, 59 ms); a multiply-add of two 34-digit decimals into an exact
//! sum takes about 4 000 units (3 µs), so the 65 536 terms of `u_c²` for 256
//! correlated quantities take 2.6·10^8 (25 %, 0.2 s).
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
/// A row of Knuth's division, per divisor limb plus one (a division by one
/// limb still costs a 2-by-1 division per row).
pub const DIV_WEIGHT: u64 = 3;
/// The set-up of a division (normalising both operands), beyond `OP_BASE`.
pub const DIV_BASE: u64 = 100;
/// A limb² of Lehmer's gcd.
pub const GCD_WEIGHT: u64 = 8;
/// A limb of Lehmer's gcd: each step's matrix and its application.
pub const GCD_LINEAR: u64 = 150;
/// A limb² of Newton's integer square root.
pub const SQRT_WEIGHT: u64 = 6;
/// A limb of the square root: each Newton step is a division.
pub const SQRT_LINEAR: u64 = 250;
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

/// A product.
#[must_use]
pub fn cost_mul(a_bits: usize, b_bits: usize) -> u64 {
    let (a, b) = (limbs(a_bits), limbs(b_bits));
    MUL_WEIGHT
        .saturating_mul(a.saturating_mul(b))
        .saturating_add(cost_linear(a_bits, b_bits))
}

/// A division of an `a_bits` dividend by a `b_bits` divisor.
#[must_use]
pub fn cost_div(a_bits: usize, b_bits: usize) -> u64 {
    let (a, b) = (limbs(a_bits), limbs(b_bits));
    let rows = a.saturating_sub(b).saturating_add(1);
    DIV_WEIGHT
        .saturating_mul(rows)
        .saturating_mul(b.saturating_add(1))
        .saturating_add(DIV_BASE)
        .saturating_add(cost_linear(a_bits, b_bits))
}

/// A gcd.
#[must_use]
pub fn cost_gcd(a_bits: usize, b_bits: usize) -> u64 {
    let n = limbs(a_bits.max(b_bits));
    GCD_WEIGHT
        .saturating_mul(n)
        .saturating_mul(n)
        .saturating_add(GCD_LINEAR.saturating_mul(n))
        .saturating_add(cost_linear(a_bits, b_bits))
}

/// An integer square root.
#[must_use]
pub fn cost_sqrt(bits: usize) -> u64 {
    let n = limbs(bits);
    SQRT_WEIGHT
        .saturating_mul(n)
        .saturating_mul(n)
        .saturating_add(SQRT_LINEAR.saturating_mul(n))
        .saturating_add(cost_linear(bits, 0))
}

/// `a^n` by repeated squaring: the result has at most `n·bits(a)` bits
/// (`R` limbs); the squarings cost at most `R²/3` together and each of the
/// `bits(n)` multiplications by `a` at most `R·L(a)`, and each step is an
/// operation of its own.
#[must_use]
pub fn cost_pow(base_bits: usize, exponent: usize) -> u64 {
    let result = limbs(base_bits.saturating_mul(exponent));
    let steps = u64::from(usize::BITS.saturating_sub(exponent.leading_zeros())).saturating_add(1);
    let products = result.saturating_mul(result).saturating_add(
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
