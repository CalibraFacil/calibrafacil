//! Philox4x32-10, the counter-based generator of Salmon, Moraes, Dror and Shaw
//! ("Parallel Random Numbers: As Easy as 1, 2, 3", SC'11), exactly as
//! published and as the Random123 library implements it.
//!
//! A counter-based generator has no state to advance: the output is a pure
//! function of a 128-bit counter and a 64-bit key. That is what makes a Monte
//! Carlo run reproducible whatever the order or the batching of its trials.
//! This module fixes how the engine spends the counter:
//!
//! * the key is the request's seed, low word first;
//! * the counter is `(trial, stream low, stream high, block)`, so that
//!   **draw `d` of the input of stream `s` in trial `i` is a pure function
//!   of `(seed, i, s, d)`**. A trial is below `2^32` (a run has at most
//!   `2^25`). The stream of an input is the first 64 bits of the SHA-256 of
//!   its quantity's symbol ([`stream_key`]; of the first symbol of a
//!   multivariate input), not its position, so that a quantity sees the
//!   same draws in every model that has it: a measurand alone and in a joint
//!   run (contract 1.4; before it the counter was `(trial low, trial high,
//!   position, block)`);
//! * one block of four 32-bit words holds two draws: draw `d` is the 64 bits
//!   `word[2k+1] << 32 | word[2k]` of block `d / 2`, with `k = d % 2`;
//! * a draw becomes a uniform number by `((x >> 12) + 1/2) * 2^-52`, which
//!   lies strictly inside (0, 1) (from 2^-53 to 1 - 2^-53), is exact in
//!   binary64, and is symmetric (1 - u is another number of the same grid).

/// The multipliers and key increments of the published algorithm.
const MULTIPLIER_0: u32 = 0xD251_1F53;
const MULTIPLIER_1: u32 = 0xCD9E_8D57;
const KEY_INCREMENT_0: u32 = 0x9E37_79B9;
const KEY_INCREMENT_1: u32 = 0xBB67_AE85;

/// The number of rounds of Philox4x32-10.
pub const ROUNDS: u32 = 10;

/// 2^-52, exactly (the machine epsilon of binary64).
const TWO_POW_MINUS_52: f64 = f64::EPSILON;

/// The high and low 32 bits of a 64-bit product.
fn split(product: u64) -> (u32, u32) {
    let [l0, l1, l2, l3, h0, h1, h2, h3] = product.to_le_bytes();
    (
        u32::from_le_bytes([h0, h1, h2, h3]),
        u32::from_le_bytes([l0, l1, l2, l3]),
    )
}

fn mul_hi_lo(multiplier: u32, word: u32) -> (u32, u32) {
    split(u64::from(multiplier).wrapping_mul(u64::from(word)))
}

fn round(counter: [u32; 4], key: [u32; 2]) -> [u32; 4] {
    let [c0, c1, c2, c3] = counter;
    let (hi0, lo0) = mul_hi_lo(MULTIPLIER_0, c0);
    let (hi1, lo1) = mul_hi_lo(MULTIPLIER_1, c2);
    [hi1 ^ c1 ^ key[0], lo1, hi0 ^ c3 ^ key[1], lo0]
}

/// Philox4x32 with `rounds` rounds (10 is the generator; the published
/// known-answer vectors also cover 7).
#[must_use]
pub fn philox4x32(rounds: u32, counter: [u32; 4], key: [u32; 2]) -> [u32; 4] {
    let mut state = counter;
    let mut round_key = key;
    for index in 0..rounds {
        if index > 0 {
            round_key = [
                round_key[0].wrapping_add(KEY_INCREMENT_0),
                round_key[1].wrapping_add(KEY_INCREMENT_1),
            ];
        }
        state = round(state, round_key);
    }
    state
}

/// The key of a seed.
#[must_use]
pub fn key_of_seed(seed: u64) -> [u32; 2] {
    let [s0, s1, s2, s3, s4, s5, s6, s7] = seed.to_le_bytes();
    [
        u32::from_le_bytes([s0, s1, s2, s3]),
        u32::from_le_bytes([s4, s5, s6, s7]),
    ]
}

/// The uniform number of 64 random bits: ((x >> 12) + 1/2) * 2^-52.
#[must_use]
pub fn uniform_of_bits(bits: u64) -> f64 {
    (crate::binary64::u64_to_f64(bits >> 12) + 0.5) * TWO_POW_MINUS_52
}

fn join(low: u32, high: u32) -> u64 {
    (u64::from(high) << 32) | u64::from(low)
}

/// The stream of a quantity: the first 64 bits of the SHA-256 of its
/// symbol, read big-endian.
#[must_use]
pub fn stream_key(symbol: &str) -> u64 {
    let digest = crate::sha256::sha256(symbol.as_bytes());
    let [d0, d1, d2, d3, d4, d5, d6, d7, ..] = digest;
    u64::from_be_bytes([d0, d1, d2, d3, d4, d5, d6, d7])
}

/// The 64 bits of draw `draw` of stream `stream` in trial `trial` (below
/// `2^32`: its high word is not in the counter).
#[must_use]
pub fn draw_bits(key: [u32; 2], trial: u64, stream: u64, draw: u32) -> u64 {
    let [t0, t1, t2, t3, ..] = trial.to_le_bytes();
    let [s0, s1, s2, s3, s4, s5, s6, s7] = stream.to_le_bytes();
    let block = draw >> 1;
    let counter = [
        u32::from_le_bytes([t0, t1, t2, t3]),
        u32::from_le_bytes([s0, s1, s2, s3]),
        u32::from_le_bytes([s4, s5, s6, s7]),
        block,
    ];
    let words = philox4x32(ROUNDS, counter, key);
    block_draw(words, draw & 1)
}

fn block_draw(words: [u32; 4], half: u32) -> u64 {
    let [w0, w1, w2, w3] = words;
    if half == 0 {
        join(w0, w1)
    } else {
        join(w2, w3)
    }
}

/// Draw `draw` of stream `stream` in trial `trial`, as a uniform in (0, 1).
#[must_use]
pub fn uniform_at(seed: u64, trial: u64, stream: u64, draw: u32) -> f64 {
    uniform_of_bits(draw_bits(key_of_seed(seed), trial, stream, draw))
}

/// The draws of one input in one trial, in order. It computes each block once
/// and hands out its two halves; the values are those of [`uniform_at`], so
/// asking for them in any other way gives the same numbers.
#[derive(Clone, Copy, Debug)]
pub struct Stream {
    key: [u32; 2],
    trial: u32,
    stream: [u32; 2],
    next_draw: u32,
    second_half: u64,
}

impl Stream {
    #[must_use]
    pub fn new(seed: u64, trial: u64, stream: u64) -> Stream {
        let [t0, t1, t2, t3, ..] = trial.to_le_bytes();
        let [s0, s1, s2, s3, s4, s5, s6, s7] = stream.to_le_bytes();
        Stream {
            key: key_of_seed(seed),
            trial: u32::from_le_bytes([t0, t1, t2, t3]),
            stream: [
                u32::from_le_bytes([s0, s1, s2, s3]),
                u32::from_le_bytes([s4, s5, s6, s7]),
            ],
            next_draw: 0,
            second_half: 0,
        }
    }

    /// The next uniform number of this input and trial.
    pub fn uniform(&mut self) -> f64 {
        let draw = self.next_draw;
        self.next_draw = draw.wrapping_add(1);
        if draw & 1 == 0 {
            let counter = [self.trial, self.stream[0], self.stream[1], draw >> 1];
            let words = philox4x32(ROUNDS, counter, self.key);
            self.second_half = block_draw(words, 1);
            uniform_of_bits(block_draw(words, 0))
        } else {
            uniform_of_bits(self.second_half)
        }
    }
}

#[cfg(test)]
mod tests;
