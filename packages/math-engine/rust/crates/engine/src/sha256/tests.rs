//! FIPS 180-4 / NIST known answers, the padding boundaries, and a differential
//! run against RustCrypto's `sha2` (a dev-dependency: the oracle, never the
//! engine's code).

use super::*;
use sha2::{Digest, Sha256};

fn hex(digest: &[u8; 32]) -> String {
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn oracle(message: &[u8]) -> [u8; 32] {
    Sha256::digest(message).into()
}

/// splitmix64: a seeded generator with no weak low bits.
struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e3779b97f4a7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
        z ^ (z >> 31)
    }

    fn bytes(&mut self, len: usize) -> Vec<u8> {
        let mut out = Vec::with_capacity(len.saturating_add(8));
        while out.len() < len {
            out.extend_from_slice(&self.next().to_le_bytes());
        }
        out.truncate(len);
        out
    }
}

#[test]
fn nist_known_answers() {
    let rows: [(&[u8], &str); 4] = [
        (
            b"",
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        ),
        (
            b"abc",
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        ),
        (
            b"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
        ),
        (
            b"abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu",
            "cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1",
        ),
    ];
    for (message, expected) in rows {
        assert_eq!(hex(&sha256(message)), expected, "{} bytes", message.len());
    }
}

#[test]
fn nist_one_million_a() {
    let message = vec![b'a'; 1_000_000];
    assert_eq!(
        hex(&sha256(&message)),
        "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0"
    );
}

#[test]
fn constants_are_the_roots_of_the_primes() {
    let primes: Vec<u64> = (2u64..)
        .filter(|n| (2..*n).take_while(|d| d * d <= *n).all(|d| n % d != 0))
        .take(64)
        .collect();
    for (index, prime) in primes.iter().enumerate() {
        let cube_root_fraction = integer_root(u128::from(*prime) << 96, 3) & 0xffff_ffff;
        assert_eq!(u128::from(K[index]), cube_root_fraction, "K[{index}]");
    }
    for (index, prime) in primes.iter().take(8).enumerate() {
        let square_root_fraction = integer_root(u128::from(*prime) << 64, 2) & 0xffff_ffff;
        assert_eq!(
            u128::from(INITIAL[index]),
            square_root_fraction,
            "H0[{index}]"
        );
    }
}

/// The floor of the `degree`-th root of `n`, by bisection.
fn integer_root(n: u128, degree: u32) -> u128 {
    let (mut low, mut high) = (0u128, 1u128 << 64);
    while low < high {
        let middle = low.saturating_add(high.saturating_sub(low).div_ceil(2));
        match middle.checked_pow(degree) {
            Some(power) if power <= n => low = middle,
            _ => high = middle.saturating_sub(1),
        }
    }
    low
}

#[test]
fn padding_boundaries_agree_with_the_oracle() {
    let mut rng = Rng(0x5348_4132_3536);
    for len in [
        0usize, 1, 54, 55, 56, 57, 62, 63, 64, 65, 118, 119, 120, 121, 126, 127, 128, 129, 183,
        184, 185, 191, 192, 193,
    ] {
        let message = rng.bytes(len);
        assert_eq!(sha256(&message), oracle(&message), "{len} bytes");
        assert_eq!(
            sha256(&vec![0u8; len]),
            oracle(&vec![0u8; len]),
            "{len} zeros"
        );
        assert_eq!(
            sha256(&vec![0xffu8; len]),
            oracle(&vec![0xffu8; len]),
            "{len} 0xff"
        );
    }
}

#[test]
fn twenty_thousand_inputs_agree_with_the_oracle() {
    let mut rng = Rng(0x0123_4567_89ab_cdef);
    let mut inputs = 0usize;
    let mut bytes_hashed = 0usize;
    for len in 0..=300usize {
        let message = rng.bytes(len);
        assert_eq!(sha256(&message), oracle(&message), "{len} bytes");
        inputs += 1;
        bytes_hashed += len;
    }
    for round in 0..19_700usize {
        let exponent = rng.next() % 17;
        let len = usize::try_from(rng.next() % (1u64 << exponent).max(1)).unwrap();
        let message = rng.bytes(len);
        assert_eq!(
            sha256(&message),
            oracle(&message),
            "random input {round}, {len} bytes"
        );
        inputs += 1;
        bytes_hashed += len;
    }
    for round in 0..3usize {
        let len = (1usize << 20) - usize::try_from(rng.next() % 4096).unwrap();
        let message = rng.bytes(len);
        assert_eq!(
            sha256(&message),
            oracle(&message),
            "large input {round}, {len} bytes"
        );
        inputs += 1;
        bytes_hashed += len;
    }
    assert!(inputs >= 20_000, "{inputs} inputs, {bytes_hashed} bytes");
}

#[test]
fn tens_of_megabytes_do_not_panic_and_agree_with_the_oracle() {
    let mut rng = Rng(0xfeed_face_cafe_beef);
    let len = (24usize << 20) + 55;
    let message = rng.bytes(len);
    assert_eq!(sha256(&message), oracle(&message), "{len} bytes");
}

#[test]
#[ignore = "random lengths up to 1 MiB, 20 000 inputs, about 45 s: cargo test --release -p calibra-math-engine sha256 -- --ignored"]
fn twenty_thousand_inputs_up_to_one_mebibyte_agree_with_the_oracle() {
    let mut rng = Rng(0x00c0_ffee_d15e_a5e5);
    for round in 0..20_000usize {
        let len = usize::try_from(rng.next() % ((1u64 << 20) + 1)).unwrap();
        let len = if round % 4 == 0 { len % 1024 } else { len };
        let message = rng.bytes(len);
        assert_eq!(
            sha256(&message),
            oracle(&message),
            "random input {round}, {len} bytes"
        );
    }
}

#[test]
#[ignore = "40 MiB inputs: cargo test --release -p calibra-math-engine sha256 -- --ignored"]
fn forty_mebibytes_around_the_padding_boundary_agree_with_the_oracle() {
    let mut rng = Rng(0x4040_4040_4040_4040);
    for len in [40usize << 20, (40usize << 20) + 55, (40usize << 20) + 56] {
        let message = rng.bytes(len);
        assert_eq!(sha256(&message), oracle(&message), "{len} bytes");
    }
}
