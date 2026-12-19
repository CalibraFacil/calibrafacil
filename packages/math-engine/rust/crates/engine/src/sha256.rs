//! SHA-256 as FIPS 180-4 defines it, over a byte slice, in safe Rust with no
//! dependency. The fingerprints of a request and its result (PROTOCOL.md
//! section 8) are this function's output, so it is pinned by the standard's
//! known answers and, in the tests, by a differential run against
//! RustCrypto's `sha2` (a dev-dependency, never part of the engine).
//!
//! Section numbers below are those of FIPS 180-4.

/// The round constants (section 4.2.2): the first 32 bits of the fractional
/// parts of the cube roots of the first 64 primes.
const K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

/// The initial hash value (section 5.3.3): the first 32 bits of the fractional
/// parts of the square roots of the first 8 primes.
const INITIAL: [u32; 8] = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];

/// One message block, 64 bytes.
type Block = [u8; 64];

/// Section 4.1.2, `σ0`.
const fn small_sigma0(x: u32) -> u32 {
    x.rotate_right(7) ^ x.rotate_right(18) ^ (x >> 3)
}

/// Section 4.1.2, `σ1`.
const fn small_sigma1(x: u32) -> u32 {
    x.rotate_right(17) ^ x.rotate_right(19) ^ (x >> 10)
}

/// Section 4.1.2, `Σ0`.
const fn big_sigma0(x: u32) -> u32 {
    x.rotate_right(2) ^ x.rotate_right(13) ^ x.rotate_right(22)
}

/// Section 4.1.2, `Σ1`.
const fn big_sigma1(x: u32) -> u32 {
    x.rotate_right(6) ^ x.rotate_right(11) ^ x.rotate_right(25)
}

/// Section 4.1.2, `Ch`.
const fn choose(x: u32, y: u32, z: u32) -> u32 {
    (x & y) ^ (!x & z)
}

/// Section 4.1.2, `Maj`.
const fn majority(x: u32, y: u32, z: u32) -> u32 {
    (x & y) ^ (x & z) ^ (y & z)
}

/// The message schedule `W` of one block (section 6.2.2, step 1).
fn schedule(block: &Block) -> [u32; 64] {
    let mut w = [0u32; 64];
    let (words, _) = block.as_chunks::<4>();
    for (slot, bytes) in w.iter_mut().zip(words) {
        *slot = u32::from_be_bytes(*bytes);
    }
    for t in 16..64usize {
        let back = |distance: usize| w.get(t.wrapping_sub(distance)).copied().unwrap_or(0);
        let next = small_sigma1(back(2))
            .wrapping_add(back(7))
            .wrapping_add(small_sigma0(back(15)))
            .wrapping_add(back(16));
        if let Some(slot) = w.get_mut(t) {
            *slot = next;
        }
    }
    w
}

/// The compression function of one block (section 6.2.2, steps 2 to 4).
fn compress(state: &mut [u32; 8], block: &Block) {
    let w = schedule(block);
    let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = *state;
    for (k, word) in K.iter().zip(w.iter()) {
        let t1 = h
            .wrapping_add(big_sigma1(e))
            .wrapping_add(choose(e, f, g))
            .wrapping_add(*k)
            .wrapping_add(*word);
        let t2 = big_sigma0(a).wrapping_add(majority(a, b, c));
        h = g;
        g = f;
        f = e;
        e = d.wrapping_add(t1);
        d = c;
        c = b;
        b = a;
        a = t1.wrapping_add(t2);
    }
    for (slot, added) in state.iter_mut().zip([a, b, c, d, e, f, g, h]) {
        *slot = slot.wrapping_add(added);
    }
}

/// The last one or two blocks of a message: its trailing bytes (fewer than
/// 64), the `1` bit, zeros up to 56 modulo 64, and the message's length in
/// bits as a 64-bit big-endian integer (section 5.1.1). The length is taken
/// modulo 2^64, as the standard has it.
fn padded_tail(tail: &[u8], message_len: usize) -> Vec<u8> {
    let bit_len = u64::try_from(message_len)
        .unwrap_or(u64::MAX)
        .wrapping_mul(8);
    let mut padded = Vec::with_capacity(128);
    padded.extend_from_slice(tail);
    padded.push(0x80);
    let zeros = 55usize.wrapping_sub(tail.len()) & 63;
    padded.resize(padded.len().wrapping_add(zeros), 0);
    padded.extend_from_slice(&bit_len.to_be_bytes());
    padded
}

/// SHA-256 of `message`.
#[must_use]
pub fn sha256(message: &[u8]) -> [u8; 32] {
    let mut state = INITIAL;
    let (blocks, tail) = message.as_chunks::<64>();
    for block in blocks {
        compress(&mut state, block);
    }
    let padded = padded_tail(tail, message.len());
    let (final_blocks, _) = padded.as_chunks::<64>();
    for block in final_blocks {
        compress(&mut state, block);
    }
    let mut digest = [0u8; 32];
    let (out, _) = digest.as_chunks_mut::<4>();
    for (slot, word) in out.iter_mut().zip(state) {
        *slot = word.to_be_bytes();
    }
    digest
}

/// SHA-256 of the UTF-8 bytes of `text`, as 64 lower-case hex digits.
#[must_use]
pub fn sha256_hex(text: &str) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(64);
    for byte in sha256(text.as_bytes()) {
        for nibble in [byte >> 4, byte & 0x0f] {
            out.push(char::from(
                HEX.get(usize::from(nibble)).copied().unwrap_or(b'0'),
            ));
        }
    }
    out
}

#[cfg(test)]
mod tests;
