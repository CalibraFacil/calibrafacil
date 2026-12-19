//! Decimal text, both ways, for magnitudes.
//!
//! Small values go a chunk of [`DECIMAL_CHUNK_DIGITS`] digits at a time:
//! a multiply-add by 10^19 per chunk when reading, a division by 10^19 per
//! chunk when writing, both quadratic in the length. Above a measured
//! threshold the text is split in two around a power `10^(19·2^j)` and each
//! half converted recursively: reading is then one product per split
//! (Karatsuba's), writing one division. The recursion halves the length at
//! each level, so its depth is the logarithm of the length.

use std::cmp::Ordering;

use super::limb::{DECIMAL_CHUNK, DECIMAL_CHUNK_DIGITS, Limb};
use super::natural::{
    add, compare, div_rem, div_rem_limb, mul, mul_add_limb_in_place, square, trimmed,
};

/// Below this many chunks of digits a text is read chunk by chunk.
pub(super) const PARSE_SPLIT_CHUNKS: usize = 200;

/// Below this many limbs a magnitude is written chunk by chunk.
pub(super) const PRINT_SPLIT_LIMBS: usize = 30;

/// `10^(19·2^j)` for `j = 0, 1, …`, as far as a conversion needs them.
struct Powers(Vec<Vec<Limb>>);

impl Powers {
    fn new() -> Powers {
        Powers(vec![vec![DECIMAL_CHUNK]])
    }

    /// `10^(19·2^level)`, computed by squaring when first needed.
    fn get(&mut self, level: usize) -> &[Limb] {
        while self.0.len() <= level {
            let next = self
                .0
                .last()
                .map_or_else(|| vec![DECIMAL_CHUNK], |last| square(last));
            self.0.push(next);
        }
        self.0.get(level).map_or(&[], Vec::as_slice)
    }
}

/// The digits written by `10^(19·2^level)`'s split: `19·2^level`.
fn digits_of_level(level: usize) -> usize {
    DECIMAL_CHUNK_DIGITS.saturating_mul(
        1usize
            .checked_shl(u32::try_from(level).unwrap_or(u32::MAX))
            .unwrap_or(usize::MAX),
    )
}

// --- Reading -------------------------------------------------------------------------

/// The magnitude written by `digits`, ASCII decimal digits (any number of
/// leading zeros; the empty text is zero).
pub(super) fn parse(digits: &[u8]) -> Vec<Limb> {
    let mut powers = Powers::new();
    parse_with(digits, &mut powers)
}

fn parse_with(digits: &[u8], powers: &mut Powers) -> Vec<Limb> {
    let chunks = digits.len().div_ceil(DECIMAL_CHUNK_DIGITS);
    if chunks <= PARSE_SPLIT_CHUNKS {
        return parse_by_chunks(digits);
    }
    // The smallest level whose split leaves the high part no longer than
    // the low part: 19·2^level digits, at least half of the text and fewer
    // than all of it (the text has more than 19 digits).
    let mut level = 0usize;
    while digits_of_level(level.saturating_add(1)) < digits.len() {
        if digits_of_level(level).saturating_mul(2) >= digits.len() {
            break;
        }
        level = level.saturating_add(1);
    }
    let low_digits = digits_of_level(level);
    let Some((high, low)) = digits.split_at_checked(digits.len().saturating_sub(low_digits)) else {
        return parse_by_chunks(digits);
    };
    let high_value = parse_with(high, powers);
    let low_value = parse_with(low, powers);
    let scaled = mul(&high_value, powers.get(level));
    add(&scaled, &low_value)
}

/// The quadratic reading: one multiply-add per chunk, in place.
fn parse_by_chunks(digits: &[u8]) -> Vec<Limb> {
    let head = digits.len() % DECIMAL_CHUNK_DIGITS;
    let (first, rest) = digits.split_at(head);
    let mut value: Vec<Limb> = Vec::with_capacity(
        digits
            .len()
            .div_ceil(DECIMAL_CHUNK_DIGITS)
            .saturating_add(1),
    );
    value.push(chunk_value(first));
    for chunk in rest.chunks(DECIMAL_CHUNK_DIGITS) {
        let carry = mul_add_limb_in_place(&mut value, DECIMAL_CHUNK, chunk_value(chunk));
        if carry != 0 {
            value.push(carry);
        }
    }
    trimmed(value)
}

/// The value of at most 19 ASCII digits.
fn chunk_value(digits: &[u8]) -> Limb {
    digits.iter().fold(0, |value: Limb, &digit| {
        value
            .wrapping_mul(10)
            .wrapping_add(Limb::from(digit.wrapping_sub(b'0')))
    })
}

// --- Writing -------------------------------------------------------------------------

/// The decimal digits of a magnitude, without leading zeros ("0" for zero).
pub(super) fn print(a: &[Limb]) -> String {
    match a {
        [] => return "0".to_owned(),
        [only] => return only.to_string(),
        _ => {}
    }
    let mut out: Vec<u8> = Vec::new();
    let mut powers = Powers::new();
    print_with(a, None, &mut powers, &mut out);
    String::from_utf8(out).unwrap_or_default()
}

/// Appends the digits of `a` to `out`: exactly `width` of them (leading
/// zeros added) when given, else as many as it has.
fn print_with(a: &[Limb], width: Option<usize>, powers: &mut Powers, out: &mut Vec<u8>) {
    if a.len() < PRINT_SPLIT_LIMBS {
        print_by_chunks(a, width, out);
        return;
    }
    // The largest level whose power has at most about half the limbs of a.
    let mut level = 0usize;
    while powers.get(level.saturating_add(1)).len().saturating_mul(2) <= a.len().saturating_add(1) {
        level = level.saturating_add(1);
    }
    let power = powers.get(level).to_vec();
    if compare(a, &power) == Ordering::Less {
        print_by_chunks(a, width, out);
        return;
    }
    let Some((high, low)) = div_rem(a, &power) else {
        return;
    };
    let low_width = digits_of_level(level);
    print_with(
        &high,
        width.map(|total| total.saturating_sub(low_width)),
        powers,
        out,
    );
    print_with(&low, Some(low_width), powers, out);
}

/// The quadratic writing: one division by 10^19 per chunk.
fn print_by_chunks(a: &[Limb], width: Option<usize>, out: &mut Vec<u8>) {
    let mut chunks: Vec<Limb> = Vec::new();
    let mut rest = a.to_vec();
    while !rest.is_empty() {
        let Some((quotient, remainder)) = div_rem_limb(&rest, DECIMAL_CHUNK) else {
            break;
        };
        chunks.push(remainder);
        rest = quotient;
    }
    let mut digits: Vec<u8> = Vec::with_capacity(chunks.len().saturating_mul(DECIMAL_CHUNK_DIGITS));
    let mut chunks = chunks.iter().rev();
    if let Some(&top) = chunks.next() {
        let mut buffer = [0u8; DECIMAL_CHUNK_DIGITS];
        let length = chunk_digits(top, &mut buffer);
        digits.extend_from_slice(
            buffer
                .get(DECIMAL_CHUNK_DIGITS.saturating_sub(length)..)
                .unwrap_or_default(),
        );
    }
    for &chunk in chunks {
        let mut buffer = [0u8; DECIMAL_CHUNK_DIGITS];
        chunk_digits(chunk, &mut buffer);
        digits.extend_from_slice(&buffer);
    }
    if let Some(total) = width {
        out.resize(
            out.len().saturating_add(total.saturating_sub(digits.len())),
            b'0',
        );
    } else if digits.is_empty() {
        digits.push(b'0');
    }
    out.extend_from_slice(&digits);
}

/// Writes the 19 digits of `chunk` (below 10^19) into `buffer`, leading
/// zeros included, and returns how many are significant.
fn chunk_digits(mut chunk: Limb, buffer: &mut [u8; DECIMAL_CHUNK_DIGITS]) -> usize {
    let mut significant = 0usize;
    for (position, slot) in buffer.iter_mut().rev().enumerate() {
        let digit = u8::try_from(chunk % 10).unwrap_or(0);
        *slot = b'0'.wrapping_add(digit);
        chunk /= 10;
        if digit != 0 {
            significant = position.saturating_add(1);
        }
    }
    significant
}
