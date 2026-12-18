//! The big integers of the engine: the JavaScript `BigInt` that
//! `src/numeric/decimal.ts` computes with.
//!
//! Written here, in safe Rust on the standard library alone: the engine's
//! exact arithmetic depends on no third-party code. Everything outside this
//! module uses [`BigInt`] and its methods.
//!
//! # Layout
//!
//! - `limb`: the digit (`u64`, base 2^64) and the one function every limb
//!   product goes through.
//! - `natural`: magnitudes as normalised little-endian limb vectors:
//!   comparison, addition, subtraction, multiplication (schoolbook, then
//!   Karatsuba from 40 limbs), shifts, division (Knuth's algorithm D, with
//!   Möller and Granlund's reciprocal for each quotient digit), powers by
//!   squaring, the floor of the square root (Newton from above).
//! - `recursive_division`: Burnikel and Ziegler's division, for a divisor
//!   and a quotient of 40 limbs or more.
//! - `gcd`: Lehmer's gcd on the top limb with Jebelean's condition (the hot
//!   path: every exact value is reduced as it is built), and Stein's binary
//!   gcd once both fit in two limbs.
//! - `radix`: decimal text both ways, 19 digits per chunk, splitting around
//!   `10^(19·2^k)` above 200 chunks (reading) or 30 limbs (writing).
//! - `magnitude`: up to two limbs held in place, more on the heap: most
//!   values are small, and those cost no allocation.
//! - `integer`: [`BigInt`], a sign and a magnitude, with direct paths for
//!   operands of at most two limbs.
//!
//! # Limb width
//!
//! WebAssembly has 64-bit multiplication but no 64×64→128 product, so 32-bit
//! limbs (whose products are native there) were measured against 64-bit
//! ones. Natively 64-bit limbs are 2.5 to 4 times faster (gcd 16384 bits:
//! 0.36 against 1.01 ms; mul 16384: 40 against 97 µs; divrem 16384: 79
//! against 273 µs). In WebAssembly, once each 64-bit product is built from
//! four native 32-bit ones instead of the compiler's `__multi3` call,
//! 64-bit limbs are also ahead (gcd 16384: 1.21 against 1.67 ms; mul 4096:
//! 11.7 against 15.2 µs; divrem 16384: 207 against 422 µs).
//!
//! # Speed
//!
//! ns per operation on random operands of the given size (divrem: a 2n-bit
//! dividend by an n-bit divisor; print and parse: decimal text), the
//! release profile (overflow checks on), x86-64 and wasm32-wasip1 under
//! Node 26.13.1, against dashu-int 0.6.3 and num-bigint 0.4.8 built the same
//! way (both use 32-bit words on wasm32). Measured on a loaded machine, the
//! three interleaved: compare within a row.
//!
//! | op     | bits  | ours    | dashu   | num     | ours wasm | dashu wasm | num wasm |
//! | ------ | ----- | ------- | ------- | ------- | --------- | ---------- | -------- |
//! | gcd    | 64    | 91      | 68      | 1 189   | 104       | 85         | 2 050    |
//! | gcd    | 256   | 1 079   | 977     | 4 620   | 2 651     | 3 492      | 9 221    |
//! | gcd    | 1024  | 5 159   | 5 327   | 33 344  | 14 281    | 36 523     | 61 317   |
//! | gcd    | 4096  | 56 830  | 36 277  | 143 857 | 115 397   | 496 620    | 593 529  |
//! | gcd    | 16384 | 0.55 ms | 0.64 ms | 4.95 ms | 1.29 ms   | 4.81 ms    | 7.47 ms  |
//! | gcd    | 32768 | 1.33 ms | 1.08 ms | 6.75 ms | 4.74 ms   | 15.1 ms    | 29.4 ms  |
//! | mul    | 64    | 10      | 14      | 23      | 15        | 65         | 125      |
//! | mul    | 1024  | 464     | 471     | 348     | 1 130     | 1 422      | 1 230    |
//! | mul    | 4096  | 3 723   | 3 340   | 5 853   | 13 245    | 14 180     | 14 605   |
//! | mul    | 16384 | 45 615  | 33 948  | 38 397  | 123 845   | 127 556    | 145 058  |
//! | mul    | 32768 | 119 332 | 183 873 | 110 440 | 383 305   | 330 661    | 405 891  |
//! | divrem | 1024  | 681     | 992     | 1 034   | 1 680     | 2 827      | 2 249    |
//! | divrem | 16384 | 74 543  | 94 497  | 114 960 | 243 914   | 257 680    | 273 932  |
//! | divrem | 32768 | 229 419 | 200 239 | 373 654 | 724 734   | 717 377    | 833 020  |
//! | print  | 1024  | 2 003   | 3 873   | 4 726   | 6 141     | 8 292      | 12 329   |
//! | print  | 32768 | 418 225 | 670 811 | 446 133 | 804 303   | 867 923    | 936 431  |
//! | parse  | 1024  | 1 288   | 2 297   | 1 529   | 2 095     | 2 071      | 2 624    |
//! | parse  | 32768 | 212 145 | 146 616 | 149 856 | 531 729   | 572 261    | 509 542  |
//!
//! End to end, the conformance corpus through the CLI and its heavy exact
//! cases (`generated/budget`) take the same time as with dashu, within the
//! noise of the measurement.
//!
//! # Panics
//!
//! None, on any input. No limb is indexed and no integer operator can
//! overflow: positions go through slice patterns, `get` and iterators,
//! carries through `carrying_*`/`borrowing_*`/`overflowing_*`, counts
//! through `saturating_*`, and a `wrapping_*` only where the invariant
//! written beside it keeps the exact value in range. Division by zero and
//! the square root of a negative value are refused with `None`. No
//! recursion is unbounded: Karatsuba's, the recursive division's and the
//! decimal conversions' halve the length at each level. The sizes passed to
//! [`BigInt::shl`] and [`BigInt::pow`] are bounded by their callers: the
//! result is allocated.
//!
//! # Tests
//!
//! `differential` checks every method against dashu-int and num-bigint
//! (dev-dependencies) on shapes built to break big-integer code, and
//! `properties` checks the algebra without an oracle. The full runs:
//!
//! ```text
//! cargo test --release -p calibra-math-engine --lib numeric::bigint -- --ignored
//! ```

mod gcd;
mod integer;
mod limb;
mod magnitude;
mod natural;
mod radix;
mod recursive_division;

#[cfg(test)]
mod differential;
#[cfg(test)]
mod properties;

pub use integer::BigInt;
