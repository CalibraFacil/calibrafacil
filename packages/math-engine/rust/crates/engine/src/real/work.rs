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
//! `L(x) = ⌈bits(x)/64⌉` limbs (one for zero), `lin = OP_BASE + ⌈LINEAR_WEIGHT·(L(a) + L(b))/2⌉`
//! and `P(a, b)` the limb products of `bigint`'s multiplication
//! (schoolbook below `KARATSUBA_LIMBS` for the shorter operand, else the
//! longer cut into pieces of the shorter's length, each a Karatsuba product
//! `K(n) = 3·K(n/2) + KARATSUBA_LINEAR·n`):
//!
//! | operation | units |
//! | --- | --- |
//! | add, sub, compare, copy, shift | `lin` (a shift by `s` bits counts `s/64` limbs) |
//! | multiply | `lin + MUL_WEIGHT · P(L(a), L(b))` |
//! | divide, `q = L(a) − L(b) + 1` | `lin + DIV_BASE + DIV_WEIGHT · q · (L(b) + DIV_ROW)` by algorithm D (`DIV_ROW_SHORT` for a one-limb divisor); `RECURSIVE_DIVISION_WEIGHT · P(q, L(b))` when both are long; `lin + DIV_BASE` when `a < b`; `OP_BASE + DIV_SMALL` when both fit 128 bits (one machine division) |
//! | gcd, `s` the shorter, `l` the longer | divide `l` by `s`, then `GCD_WEIGHT · L(s)² + GCD_LINEAR · L(s)`; when both fit 128 bits, `GCD_SMALL` if both need two limbs, else `OP_BASE + GCD_SMALL_BIT · (bits(a) + bits(b))` |
//! | integer square root | `(bits(bits(a)) + 4)` divisions of `a` by half its size |
//! | power `a^n` | `MUL_WEIGHT · (P(R, R) + R · L(a) · s) + 2 · OP_BASE · s`, `R = L(n · bits(a))`, `s = bits(n) + 1` |
//! | integer → decimal text, `c = D/19 + 1` chunks | `OP_BASE + RADIX_WEIGHT · c² + RADIX_LINEAR · c`; text → integer about half of it |
//!
//! Each follows the algorithm `bigint` runs, so the charge tracks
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
//! The weights were fitted to `echo calib | real-driver` (`oracle/driver.rs`):
//! every charged primitive and exact operation over a grid of operand-size
//! pairs, each of 64, 256, 1 024, 4 096, 16 384 and 65 536 bits (exact values
//! to 16 384), so tiny × huge, balanced and huge ÷ tiny alike, and the gcd
//! also on its hardest inputs, consecutive Fibonacci numbers and five other
//! continued fractions of constant quotients, from 128 to 16 384 bits
//! (x86-64, release build, the engine's own big integers, 2026-12-18). The
//! machine was loaded, which slows everything alike, so the table gives
//! nanoseconds per unit divided by the median of the multiplication's
//! (1.4 ns loaded, about 0.8 quiet): minimum, median and maximum over the
//! grid.
//!
//! | operation | min | median | max |
//! | --- | --- | --- | --- |
//! | add | 0.41 | 0.73 | 1.37 |
//! | multiply | 0.47 | 1.00 | 1.67 |
//! | divide | 0.12 | 0.40 | 1.17 |
//! | gcd, random | 0.11 | 0.66 | 1.13 |
//! | gcd, hardest inputs | 0.23 | 0.42 – 0.91 | 1.08 |
//! | exact `+` | 0.44 | 0.56 | 0.67 |
//! | exact `×` | 0.17 | 0.59 | 0.92 |
//! | exact `÷` | 0.17 | 0.57 | 0.93 |
//! | exact compare | 0.49 | 0.88 | 1.09 |
//! | reduction of a fraction | 0.33 | 0.53 | 0.81 |
//! | square root | 0.33 | 0.72 | 1.07 |
//! | power of ten | 0.31 | 0.43 | 0.63 |
//! | decimal text ↔ integer | 0.15 | 0.41 – 0.47 | 0.86 |
//!
//! The medians lie within a factor 2.5 of one another, and no cell is more
//! than 1.7 times the multiplication's median. The minima below the medians
//! are operations that beat their bound by stopping early (a comparison of
//! numbers of different lengths, a quotient of zero) or random inputs where
//! the charge is for the worst (a gcd on two random numbers is up to twice
//! as fast as on Fibonacci numbers of the same size, which a charge by size
//! alone cannot tell apart). A whole rounded function runs at 0.7 to 1.1
//! ns per unit natively.
//!
//! Operands of at most 128 bits take the big integers' machine-word paths
//! (one machine division; Stein's binary gcd on one or two limbs), which are
//! charged by their own constants ([`DIV_SMALL`], [`GCD_SMALL_BIT`],
//! [`GCD_SMALL`]). Charged as the general algorithms (a division's
//! normalisation, a gcd's worst case at 128 bits whatever the size), the
//! exact operations on small values cost 4 to 14 units per nanosecond, which
//! refused a Welch-Satterthwaite combination of 256 correlated terms that
//! takes 0.66 s. Measured with `calc/tests/probe.rs`, `small_operations`
//! (2026-12-18): 0.05 to 0.60 ns per unit on every size and shape; on the
//! 36 651 requests of the oracle's cases no request is charged more than
//! before and none changes its answer.
//!
//! # What the budget allows
//!
//! [`DEFAULT_WORK_LIMIT`] is `2^30 ≈ 1.07·10^9` units, about a second of
//! native time at most. Measured with these weights:
//!
//! - a rounded function at a 34-digit argument: 5 000 to 31 000 units;
//! - `sin(10^4800)`: 8.7·10^5;
//! - the hardest legal arguments, for each function the best
//!   continued-fraction convergent below `2^16383` of its inverse at a
//!   34-digit midpoint, so that the value lies about `2^−32 700` from a
//!   rounding boundary and is decided at 42 000 to 45 500 bits after 15
//!   attempts: at most 22 % of the limit (`asin`, 2.4·10^8 units, 0.24 s;
//!   `acos` 21 %, `atan` 20 %, `log10` and `ln` 19 %, `sin`, `cos` and
//!   `tan` 15 %, `exp` 14 %), 9 % at 12 000-bit arguments. The reproducer is
//!   `tests/oracle.rs`, `hardest_legal_arguments_within_a_quarter_of_the_budget`
//!   (on `tables/maxhard.tsv`, the worst case of seven functions), which
//!   requires each to finish within a quarter of the limit. So the budget
//!   does not stop a function anywhere inside the size cap of exact values:
//!   what can end an evaluation there is the precision cap (SPEC 2.2:
//!   correctly rounded or refused);
//! - the most expensive case of the 1.2 million of the sweeps, `atan` of a
//!   34-digit argument near `10^−3981`: 7.5·10^7 (7 %);
//! - a multiply-add of two 34-digit decimals into an exact sum: about 6 900
//!   units (the reductions' gcds charged for their worst inputs);
//! - `statistics.welchSatterthwaite` at its caps, 256 terms with all 32 640
//!   correlations: 7.9·10^8 units (74 %, 0.66 s): the positive-semidefinite
//!   decision 4.7·10^8 (0.53 s), the combination 3.2·10^8 (0.13 s;
//!   `calc/tests/probe.rs`, `welch_cost`). `model.evaluate` on the same
//!   relationships: 5.4·10^8 (0.64 s);
//! - the worst formula of the formula layer's default limits (a chain of
//!   products of 34-digit values over 256 symbols, every one differentiated):
//!   18 % (0.15 s).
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
/// Two limbs of a linear pass (add, subtract, compare, copy, shift): a limb
/// of addition takes about half the time of a limb product.
pub const LINEAR_WEIGHT: u64 = 1;
/// A limb product of a multiplication.
pub const MUL_WEIGHT: u64 = 1;
/// The shorter operand's length from which `bigint` multiplies by
/// Karatsuba's method (its `KARATSUBA_THRESHOLD`).
pub const KARATSUBA_LIMBS: u64 = 40;
/// The linear passes (additions, subtractions) of one Karatsuba level, per
/// limb.
pub const KARATSUBA_LINEAR: u64 = 16;
/// A row of algorithm D, per divisor limb plus [`DIV_ROW`].
pub const DIV_WEIGHT: u64 = 1;
/// The fixed part of a row of algorithm D in limb products: the 2-by-1
/// division that estimates the quotient digit and its correction. A divisor
/// of one limb takes a shorter path (one 2-by-1 division by a reciprocal per
/// row), charged [`DIV_ROW_SHORT`].
pub const DIV_ROW: u64 = 20;
/// The fixed part of a row when the divisor has one limb.
pub const DIV_ROW_SHORT: u64 = 3;
/// The divisor and quotient length from which `bigint` divides by
/// Burnikel and Ziegler's recursion (its `RECURSIVE_DIVISION_THRESHOLD`).
pub const RECURSIVE_DIVISION_LIMBS: u64 = 40;
/// The recursive division of a `q`-limb quotient by an `m`-limb divisor, in
/// products of that shape.
pub const RECURSIVE_DIVISION_WEIGHT: u64 = 4;
/// The set-up of a division (normalising both operands), beyond `OP_BASE`.
pub const DIV_BASE: u64 = 100;
/// A limb² of Lehmer's gcd, on the shorter operand, for its hardest
/// inputs (consecutive Fibonacci numbers and other continued fractions of
/// constant quotients, which a size cannot tell from random ones).
pub const GCD_WEIGHT: u64 = 12;
/// A limb of Lehmer's gcd: each step's matrix and its application.
pub const GCD_LINEAR: u64 = 380;
/// A gcd of two numbers of 65 to 128 bits each, by Stein's binary gcd on
/// `u128`: its worst case at 128 bits (420 ns, consecutive Fibonacci
/// numbers; `calc/tests/probe.rs`, `small_operations`).
pub const GCD_SMALL: u64 = 700;
/// A pass of Stein's binary gcd on one limb, per bit of the two operands
/// together (each pass removes at least one bit from their sum): the path
/// when the shorter operand fits one limb, after at most one machine
/// division of the longer by it. Measured from 7 ns at 2 + 2 bits to 112 ns
/// at 64 + 1 bits (`2^64 − 1` and 1, the slowest shape), 0.15 to 0.48 ns
/// per unit.
pub const GCD_SMALL_BIT: u64 = 3;
/// A division of two numbers of at most 128 bits: one machine division, no
/// normalisation (13 to 24 ns, 0.17 to 0.30 ns per unit).
pub const DIV_SMALL: u64 = 40;
/// A (19-digit chunk)² of a radix conversion.
pub const RADIX_WEIGHT: u64 = 4;
/// A 19-digit chunk of a radix conversion.
pub const RADIX_LINEAR: u64 = 100;

/// The work budget of one calculation, the constants (π, ln 2, ln 10) it has
/// computed so far, and the powers of ten it has built to read numbers
/// (`int::pow10_cached`).
#[derive(Clone, Debug)]
pub struct Work {
    limit: u64,
    spent: u64,
    pub(super) constants: Constants,
    pub(super) powers_of_ten: std::collections::BTreeMap<usize, crate::bigint::BigInt>,
    /// The coverage factors computed so far in this batch of requests
    /// (`calc::quantiles::coverage_factor`): each a pure function of its
    /// probability and degrees of freedom, computed in a work account of its
    /// own and charged its own cost, so that a factor found here charges
    /// exactly what computing it would.
    pub coverage_factors: Vec<CachedFactor>,
}

/// A coverage factor already computed: its arguments, its value and the work
/// it cost on its own.
#[derive(Clone, Debug)]
pub struct CachedFactor {
    pub probability: super::Exact,
    pub degrees_of_freedom: Option<super::Exact>,
    pub value: super::Evaluation,
    pub units: u64,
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
            powers_of_ten: std::collections::BTreeMap::new(),
            coverage_factors: Vec::new(),
        }
    }

    /// The units spent so far (above the limit once it has been passed).
    #[must_use]
    pub fn spent(&self) -> u64 {
        self.spent
    }

    /// The limit of this budget.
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

/// `L(x)`: limbs of a `bits`-bit integer, `⌈bits/64⌉`, and one for zero.
#[must_use]
pub fn limbs(bits: usize) -> u64 {
    u64::try_from(bits.div_ceil(64)).unwrap_or(u64::MAX).max(1)
}

/// Linear work over operands of these sizes, in bits.
#[must_use]
pub fn cost_linear(a_bits: usize, b_bits: usize) -> u64 {
    LINEAR_WEIGHT
        .saturating_mul(limbs(a_bits).saturating_add(limbs(b_bits)))
        .div_ceil(2)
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

/// Limb products of an `a`-by-`b`-limb product as `bigint` does it:
/// schoolbook when the shorter has fewer than [`KARATSUBA_LIMBS`] limbs;
/// Karatsuba's split of the longer when the shorter is more than half as
/// long (three products of half the longer's length, bounded by `K` of the
/// longer); else the longer cut into pieces as long as the shorter, each a
/// balanced Karatsuba product.
#[must_use]
pub fn product_units(a: u64, b: u64) -> u64 {
    let (short, long) = if a <= b { (a, b) } else { (b, a) };
    if short < KARATSUBA_LIMBS {
        return short.saturating_mul(long);
    }
    if short.saturating_mul(2) > long {
        return balanced_products(long);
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
    if a_bits <= 128 && b_bits <= 128 {
        return OP_BASE.saturating_add(DIV_SMALL);
    }
    if a_bits < b_bits {
        // The quotient is zero: a comparison and a copy of the dividend.
        return cost_linear(a_bits, 0).saturating_add(DIV_BASE);
    }
    let (a, b) = (limbs(a_bits), limbs(b_bits));
    let rows = a.saturating_sub(b).saturating_add(1);
    let body = if b >= RECURSIVE_DIVISION_LIMBS && rows > RECURSIVE_DIVISION_LIMBS {
        RECURSIVE_DIVISION_WEIGHT.saturating_mul(product_units(rows, b))
    } else {
        let fixed = if b == 1 { DIV_ROW_SHORT } else { DIV_ROW };
        DIV_WEIGHT
            .saturating_mul(rows)
            .saturating_mul(b.saturating_add(fixed))
    };
    body.saturating_add(DIV_BASE)
        .saturating_add(cost_linear(a_bits, b_bits))
}

/// A division of an `a_bits` dividend by a divisor of at most `b_bits`
/// bits whose exact size is not known yet (the quotient of a reduction by a
/// gcd): the largest [`cost_div`] over every divisor size the model
/// distinguishes (one per limb count, up to `min(a_bits, b_bits)`), so a
/// true maximum of the model and not an estimate of where it peaks. At most
/// `a_bits/64 + 1` evaluations; `tests/units.rs` checks it against every
/// divisor size.
#[must_use]
pub fn cost_div_at_most(a_bits: usize, b_bits: usize) -> u64 {
    let ceiling = b_bits.min(a_bits);
    let counts = ceiling / 64;
    let mut most = cost_div(a_bits, ceiling);
    for m in 0..=counts {
        let k = m.saturating_mul(64).min(ceiling);
        most = most.max(cost_div(a_bits, k));
    }
    most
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
    if long_bits <= 128 {
        // Both fit a machine double word: Stein's binary gcd on `u128` when
        // both need two limbs, else (after at most one machine division)
        // on one limb, at most one pass per bit of the two operands.
        if short_bits > 64 {
            return GCD_SMALL;
        }
        let bits = u64::try_from(short_bits.saturating_add(long_bits)).unwrap_or(u64::MAX);
        return OP_BASE
            .saturating_add(GCD_SMALL_BIT.saturating_mul(bits))
            .min(GCD_SMALL);
    }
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
/// (`R` limbs); the squarings cost at most half a product of `R` limbs
/// together and each of the `bits(n)` multiplications by `a` at most
/// `R·L(a)`, and each step is an operation of its own.
#[must_use]
pub fn cost_pow(base_bits: usize, exponent: usize) -> u64 {
    let result = limbs(base_bits.saturating_mul(exponent));
    let steps = u64::from(usize::BITS.saturating_sub(exponent.leading_zeros())).saturating_add(1);
    // The squarings: the last is of a number of half the result's length,
    // the ones before it a quarter, a sixteenth… of its cost: half of one
    // full-length product bounds them all.
    let products = product_units(result, result).div_ceil(2).saturating_add(
        result
            .saturating_mul(limbs(base_bits))
            .saturating_mul(steps),
    );
    MUL_WEIGHT
        .saturating_mul(products)
        .saturating_add(OP_BASE.saturating_mul(steps.saturating_mul(2)))
}

/// An integer from decimal text of `digits` digits: about half of
/// [`cost_radix`], the other direction.
#[must_use]
pub fn cost_radix_parse(digits: usize) -> u64 {
    cost_radix(digits).div_ceil(2).saturating_add(OP_BASE / 2)
}

/// An integer to decimal text of `digits` digits.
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
