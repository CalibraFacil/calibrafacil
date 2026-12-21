//! The limb: one digit of a natural number in base 2^64, and the
//! double-width integer that holds what two limbs make together.
//!
//! The width is chosen here and nowhere else: every other module names
//! [`Limb`], [`Wide`] and the constants below, so that the arithmetic can be
//! measured, and tested, at another width by swapping this file. 64-bit limbs
//! were measured against 32-bit ones natively and in WebAssembly (the table
//! is in `bigint.rs`).

// The width the engine uses: 64 bits. A test build may select 16 or 8 bits
// with `--cfg calibra_limb="16"` or `"8"` (RUSTFLAGS), where the rare
// branches of division (a quotient digit estimated two too high, the
// add-back of Knuth's step D6) happen every few operations instead of once
// in 2^64: the differential suite then runs against the same two oracles.
// The module's build refuses RUSTFLAGS, so the shipped width cannot change.

/// One digit, base 2^64.
#[cfg(not(any(calibra_limb = "8", calibra_limb = "16")))]
pub(super) type Limb = u64;
/// One digit, base 2^16 (a test build).
#[cfg(calibra_limb = "16")]
pub(super) type Limb = u16;
/// One digit, base 2^8 (a test build).
#[cfg(calibra_limb = "8")]
pub(super) type Limb = u8;

/// Two digits: a product of two limbs, or a dividend of a limb division.
#[cfg(not(any(calibra_limb = "8", calibra_limb = "16")))]
pub(super) type Wide = u128;
#[cfg(calibra_limb = "16")]
pub(super) type Wide = u32;
#[cfg(calibra_limb = "8")]
pub(super) type Wide = u16;

/// The bits of a limb.
pub(super) const LIMB_BITS: u32 = Limb::BITS;

/// The bits of a limb, as a count of bits.
#[cfg(not(any(calibra_limb = "8", calibra_limb = "16")))]
pub(super) const LIMB_BITS_USIZE: usize = 64;
#[cfg(calibra_limb = "16")]
pub(super) const LIMB_BITS_USIZE: usize = 16;
#[cfg(calibra_limb = "8")]
pub(super) const LIMB_BITS_USIZE: usize = 8;

/// The largest power of ten a limb holds (10^19 for 64 bits): decimal text
/// is read and written this many digits at a time.
#[cfg(not(any(calibra_limb = "8", calibra_limb = "16")))]
pub(super) const DECIMAL_CHUNK: Limb = 10_000_000_000_000_000_000;
#[cfg(calibra_limb = "16")]
pub(super) const DECIMAL_CHUNK: Limb = 10_000;
#[cfg(calibra_limb = "8")]
pub(super) const DECIMAL_CHUNK: Limb = 100;

/// The digits of [`DECIMAL_CHUNK`] less one (19 for 64 bits).
#[cfg(not(any(calibra_limb = "8", calibra_limb = "16")))]
pub(super) const DECIMAL_CHUNK_DIGITS: usize = 19;
#[cfg(calibra_limb = "16")]
pub(super) const DECIMAL_CHUNK_DIGITS: usize = 4;
#[cfg(calibra_limb = "8")]
pub(super) const DECIMAL_CHUNK_DIGITS: usize = 2;

/// `high · 2^64 + low`.
pub(super) fn wide(high: Limb, low: Limb) -> Wide {
    (Wide::from(high) << LIMB_BITS) | Wide::from(low)
}

/// The low limb of `value`.
pub(super) fn low_limb(value: Wide) -> Limb {
    Limb::try_from(value & Wide::from(Limb::MAX)).unwrap_or(0)
}

/// The high limb of `value`.
pub(super) fn high_limb(value: Wide) -> Limb {
    Limb::try_from(value >> LIMB_BITS).unwrap_or(Limb::MAX)
}

/// `a·b + carry + addend` as `(low, high)`: the product of two limbs, and
/// two more limbs added, which cannot overflow two limbs ((β − 1)² + 2(β − 1)
/// = β² − 1). Every limb product of the arithmetic goes through here.
///
/// WebAssembly has no 64×64→128 multiplication: the compiler calls a
/// 128-bit multiplication routine (`__multi3`) for each product, through
/// memory. On that target the product is assembled from four 32×32→64
/// products instead, which are native instructions; both forms compute the
/// same exact integer (a test below checks one against the other on every
/// target).
#[inline]
pub(super) fn mul_add(a: Limb, b: Limb, carry: Limb, addend: Limb) -> (Limb, Limb) {
    #[cfg(target_arch = "wasm32")]
    {
        mul_add_by_halves(a, b, carry, addend)
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        a.carrying_mul_add(b, carry, addend)
    }
}

/// [`mul_add`] from four half-limb products.
#[cfg(any(test, target_arch = "wasm32"))]
#[inline]
fn mul_add_by_halves(a: Limb, b: Limb, carry: Limb, addend: Limb) -> (Limb, Limb) {
    const HALF: u32 = LIMB_BITS / 2;
    const LOW_HALF: Limb = Limb::MAX >> HALF;
    let (a_low, a_high) = (a & LOW_HALF, a >> HALF);
    let (b_low, b_high) = (b & LOW_HALF, b >> HALF);
    // Each half product is below β; `middle` is below 3·2^HALF.
    let low_low = a_low.wrapping_mul(b_low);
    let low_high = a_low.wrapping_mul(b_high);
    let high_low = a_high.wrapping_mul(b_low);
    let high_high = a_high.wrapping_mul(b_high);
    let middle = (low_low >> HALF)
        .wrapping_add(low_high & LOW_HALF)
        .wrapping_add(high_low & LOW_HALF);
    let low = (low_low & LOW_HALF) | (middle << HALF);
    let high = high_high
        .wrapping_add(low_high >> HALF)
        .wrapping_add(high_low >> HALF)
        .wrapping_add(middle >> HALF);
    let (low, first) = low.overflowing_add(carry);
    let (low, second) = low.overflowing_add(addend);
    // a·b + carry + addend < β²: the high limb takes both carries without
    // wrapping.
    (
        low,
        high.wrapping_add(Limb::from(first))
            .wrapping_add(Limb::from(second)),
    )
}

/// The limbs of little-endian bytes (not normalised), for the tests.
#[cfg(test)]
pub(super) fn limbs_from_le_bytes(bytes: &[u8]) -> Vec<Limb> {
    bytes
        .chunks(size_of::<Limb>())
        .map(|chunk| {
            let mut buffer = [0u8; size_of::<Limb>()];
            for (slot, byte) in buffer.iter_mut().zip(chunk) {
                *slot = *byte;
            }
            Limb::from_le_bytes(buffer)
        })
        .collect()
}

/// The little-endian bytes of limbs, without trailing zero bytes, for the
/// tests.
#[cfg(test)]
pub(super) fn le_bytes_of_limbs(limbs: &[Limb]) -> Vec<u8> {
    let mut bytes: Vec<u8> = limbs.iter().flat_map(|limb| limb.to_le_bytes()).collect();
    while bytes.last() == Some(&0) {
        bytes.pop();
    }
    bytes
}

#[cfg(test)]
#[test]
fn the_product_by_halves_is_the_product() {
    let special: [Limb; 8] = [
        0,
        1,
        2,
        Limb::MAX,
        Limb::MAX - 1,
        1 << (LIMB_BITS - 1),
        Limb::MAX >> (LIMB_BITS / 2),
        (Limb::MAX >> (LIMB_BITS / 2)) + 1,
    ];
    let mut state: u64 = 0x5EED;
    let mut next = move || {
        state = state
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        Limb::try_from(state >> (64 - LIMB_BITS)).unwrap_or(0)
    };
    for round in 0..400_000u32 {
        let mut pick = |k: u32| {
            if (round >> k).is_multiple_of(3) {
                special
                    .get(usize::try_from(next() % 8).unwrap_or(0))
                    .copied()
                    .unwrap_or(0)
            } else {
                next()
            }
        };
        let (a, b, c, d) = (pick(0), pick(2), pick(4), pick(6));
        assert_eq!(
            mul_add_by_halves(a, b, c, d),
            a.carrying_mul_add(b, c, d),
            "{a} {b} {c} {d}"
        );
    }
}
