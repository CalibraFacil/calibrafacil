//! Tests of Philox4x32-10 and of how the module spends its counter.

use super::*;

/// The known-answer vectors of the Random123 library, `tests/kat_vectors`
/// (https://github.com/DEShawResearch/random123), lines `philox4x32 7` and
/// `philox4x32 10`: rounds, counter (4 words), key (2 words), expected output
/// (4 words), all as the 32-bit words the file prints in hexadecimal.
type KnownAnswer = (u32, [u32; 4], [u32; 2], [u32; 4]);

const KNOWN_ANSWERS: [KnownAnswer; 6] = [
    (
        7,
        [0x0000_0000, 0x0000_0000, 0x0000_0000, 0x0000_0000],
        [0x0000_0000, 0x0000_0000],
        [0x5f6f_b709, 0x0d89_3f64, 0x4f12_1f81, 0x4f73_0a48],
    ),
    (
        7,
        [0xffff_ffff, 0xffff_ffff, 0xffff_ffff, 0xffff_ffff],
        [0xffff_ffff, 0xffff_ffff],
        [0x5207_ddc2, 0x4516_5e59, 0x4d8e_e751, 0x8c52_f662],
    ),
    (
        7,
        [0x243f_6a88, 0x85a3_08d3, 0x1319_8a2e, 0x0370_7344],
        [0xa409_3822, 0x299f_31d0],
        [0x4dfc_caba, 0x190a_87f0, 0xc473_62ba, 0xb6b5_242a],
    ),
    (
        10,
        [0x0000_0000, 0x0000_0000, 0x0000_0000, 0x0000_0000],
        [0x0000_0000, 0x0000_0000],
        [0x6627_e8d5, 0xe169_c58d, 0xbc57_ac4c, 0x9b00_dbd8],
    ),
    (
        10,
        [0xffff_ffff, 0xffff_ffff, 0xffff_ffff, 0xffff_ffff],
        [0xffff_ffff, 0xffff_ffff],
        [0x408f_276d, 0x41c8_3b0e, 0xa20b_c7c6, 0x6d54_51fd],
    ),
    (
        10,
        [0x243f_6a88, 0x85a3_08d3, 0x1319_8a2e, 0x0370_7344],
        [0xa409_3822, 0x299f_31d0],
        [0xd16c_fe09, 0x94fd_cceb, 0x5001_e420, 0x2412_6ea1],
    ),
];

#[test]
fn philox4x32_matches_the_published_known_answers() {
    for (rounds, counter, key, expected) in KNOWN_ANSWERS {
        assert_eq!(
            philox4x32(rounds, counter, key),
            expected,
            "rounds {rounds}, counter {counter:x?}, key {key:x?}"
        );
    }
}

/// Draws computed by a separate implementation of the published algorithm
/// (Python integers, `reference.py`, checked against the same known-answer
/// vectors): the seed, the trial, the stream, the draw, the 64 bits and the
/// uniform number. They pin how the module lays seed, trial, stream and draw
/// onto key and counter (contract 1.4: `(trial, stream low, stream high,
/// block)`).
const GOLDEN_DRAWS: [(u64, u64, u64, u32, u64, f64); 6] = [
    (0x0, 0x0, 0x0, 0, 0xe169_c58d_6627_e8d5, 0.8805201978886142),
    (0x0, 0x0, 0x0, 1, 0x9b00_dbd8_bc57_ac4c, 0.6054818538799213),
    (0x1, 0x2, 0x3, 4, 0xf984_c9f3_e4b1_bf5a, 0.9746824474756924),
    (
        0x1234_5678_9abc_def0,
        0x8765_4321,
        0x0123_4567_89ab_cdef,
        5,
        0x7a5a_d95c_a1cb_e51e,
        0.47794874679111354,
    ),
    (
        0xffff_ffff_ffff_ffff,
        0xffff_ffff,
        0xffff_ffff_ffff_ffff,
        3,
        0x242b_b3a1_c2da_2db4,
        0.14129183482405294,
    ),
    (
        0x2a,
        0x186a0,
        0x2d71_1642_b726_b044,
        1,
        0x084a_f404_8743_9a3d,
        0.032393694978294696,
    ),
];

/// The stream of a symbol: the first 64 bits of its SHA-256, big-endian
/// (`reference.py` with `hashlib`).
#[test]
fn a_streams_key_is_the_head_of_its_symbols_sha_256() {
    assert_eq!(stream_key("x"), 0x2d71_1642_b726_b044);
    assert_eq!(stream_key("R_S"), 0xc1e0_d634_4f94_74d8);
    assert_eq!(stream_key("a"), 0xca97_8112_ca1b_bdca);
}

#[test]
fn draws_are_pinned_to_independently_computed_values() {
    for (seed, trial, input, draw, bits, uniform) in GOLDEN_DRAWS {
        assert_eq!(draw_bits(key_of_seed(seed), trial, input, draw), bits);
        assert_eq!(uniform_of_bits(bits).to_bits(), uniform.to_bits());
        assert_eq!(
            uniform_at(seed, trial, input, draw).to_bits(),
            uniform.to_bits()
        );
    }
}

#[test]
fn the_stream_hands_out_the_draws_of_uniform_at_in_order() {
    for (seed, trial, input) in [
        (0u64, 0u64, 0u64),
        (7, 123_456_789, 3),
        (u64::MAX, 0xffff_ffff, u64::MAX),
    ] {
        let mut stream = Stream::new(seed, trial, input);
        for draw in 0..40 {
            assert_eq!(
                stream.uniform().to_bits(),
                uniform_at(seed, trial, input, draw).to_bits(),
                "seed {seed}, trial {trial}, input {input}, draw {draw}"
            );
        }
    }
}

#[test]
fn a_draw_depends_on_the_whole_of_seed_trial_input_and_draw() {
    let base = draw_bits(key_of_seed(5), 9, 2, 3);
    let variants = [
        draw_bits(key_of_seed(5 | (1 << 40)), 9, 2, 3),
        draw_bits(key_of_seed(6), 9, 2, 3),
        draw_bits(key_of_seed(5), 9 | (1 << 30), 2, 3),
        draw_bits(key_of_seed(5), 9, 2 | (1 << 40), 3),
        draw_bits(key_of_seed(5), 10, 2, 3),
        draw_bits(key_of_seed(5), 9, 3, 3),
        draw_bits(key_of_seed(5), 9, 2, 2),
        draw_bits(key_of_seed(5), 9, 2, 4),
    ];
    for variant in variants {
        assert_ne!(variant, base);
    }
    let mut all = variants.to_vec();
    all.push(base);
    all.sort_unstable();
    all.dedup();
    assert_eq!(all.len(), 9);
}

#[test]
fn the_two_draws_of_a_block_are_its_two_halves() {
    let key = key_of_seed(99);
    let words = philox4x32(ROUNDS, [4, 1, 0, 6], key);
    assert_eq!(
        draw_bits(key, 4, 1, 12),
        (u64::from(words[1]) << 32) | u64::from(words[0])
    );
    assert_eq!(
        draw_bits(key, 4, 1, 13),
        (u64::from(words[3]) << 32) | u64::from(words[2])
    );
}

#[test]
fn uniforms_lie_strictly_inside_the_unit_interval_on_an_exact_grid() {
    let smallest = uniform_of_bits(0);
    let largest = uniform_of_bits(u64::MAX);
    assert_eq!(smallest, crate::binary64::pow2(-53));
    assert_eq!(largest, 1.0 - crate::binary64::pow2(-53));
    assert!(smallest > 0.0 && largest < 1.0);
    assert_eq!(uniform_of_bits(0xFFF), smallest);
    assert_eq!(uniform_of_bits(0x1000), 1.5 * crate::binary64::pow2(-52));
    assert_eq!(
        1.0 - uniform_of_bits(0x1234_5678_9abc_def0),
        uniform_of_bits(!0x1234_5678_9abc_def0)
    );
    for bits in [
        0u64,
        1,
        0xFFF,
        0x1000,
        0x8000_0000_0000_0000,
        u64::MAX - 0xFFF,
        u64::MAX,
    ] {
        let value = uniform_of_bits(bits);
        assert!(value > 0.0 && value < 1.0);
        let scaled = value * crate::binary64::pow2(53);
        assert_eq!(scaled.fract(), 0.0);
        assert_eq!(scaled % 2.0, 1.0);
    }
}
