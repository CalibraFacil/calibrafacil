//! Helpers of the tests: exact values from text, text of results, a seeded
//! generator and a table-backed coverage factor.

use crate::numeric::bigint::BigInt;
use crate::v1::gum::{Dof, Quantiles};
use crate::v1::real::{self, Exact, NumberLimits, RealError, Work};

/// `n`, `n/d` or decimal text, exactly.
pub fn exact(text: &str) -> Exact {
    let mut work = Work::default();
    if let Some((n, d)) = text.split_once('/') {
        let n = BigInt::parse_decimal(n).unwrap();
        let d = BigInt::parse_decimal(d).unwrap();
        return Exact::ratio(n, d, &mut work).unwrap();
    }
    if let Some(n) = BigInt::parse_decimal(text) {
        return Exact::integer(n).unwrap();
    }
    let wide = NumberLimits {
        max_length: 100_000,
        max_digits: 100_000,
        max_exponent: 100_000,
    };
    real::parse_decimal(text, &wide, &mut work).unwrap()
}

/// RN34 text (SPEC 2.3), with its integer rule: an integer of at most 34
/// digits in full. (`real::to_text` writes `1E+3`; the rule is applied by
/// whoever writes the response, so the tests apply it here.)
pub fn text(x: &Exact) -> String {
    let mut work = Work::default();
    let rounded = real::round_exact(x, &mut work)
        .unwrap()
        .to_exact(&mut work)
        .unwrap();
    if rounded.is_integer() {
        let digits = rounded.numerator().to_decimal_string();
        if digits.trim_start_matches('-').len() <= 34 {
            return digits;
        }
    }
    real::to_text(x, &mut work).unwrap()
}

/// `Infinity` or RN34 text.
pub fn dof_text(d: &Dof) -> String {
    match d {
        Dof::Finite(x) => text(x),
        Dof::Infinite => "Infinity".to_owned(),
    }
}

/// `-` (none), `inf` or a number.
pub fn dof_of(text: &str) -> Option<Dof> {
    match text {
        "-" => None,
        "inf" | "Infinity" => Some(Dof::Infinite),
        t => Some(Dof::Finite(exact(t))),
    }
}

/// `a + b`, checked.
pub fn plus(a: usize, b: usize) -> usize {
    a.checked_add(b).unwrap()
}

/// `a − b`, checked.
pub fn minus(a: usize, b: usize) -> usize {
    a.checked_sub(b).unwrap()
}

/// The indices `from..to`, as an iterator (matrix loops read two arrays by
/// the same index).
pub fn span(from: usize, to: usize) -> impl DoubleEndedIterator<Item = usize> {
    from..to
}

/// `0..n`.
pub fn upto(n: usize) -> impl DoubleEndedIterator<Item = usize> {
    span(0, n)
}

/// The indices after `i`, below `n`.
pub fn after(i: usize, n: usize) -> impl Iterator<Item = usize> {
    span(plus(i, 1), n)
}

/// A count `usize` as a small `i64`.
pub fn small(n: usize) -> i64 {
    i64::try_from(n).unwrap()
}

/// SplitMix64.
pub struct SplitMix(pub u64);

impl SplitMix {
    pub fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// Uniform in `0..n`.
    pub fn below(&mut self, n: u64) -> u64 {
        self.next().checked_rem(n).unwrap()
    }

    /// Uniform in `lo..=hi`.
    pub fn range(&mut self, lo: i64, hi: i64) -> i64 {
        let width = u64::try_from(hi.checked_sub(lo).unwrap().checked_add(1).unwrap()).unwrap();
        lo.checked_add(i64::try_from(self.below(width)).unwrap())
            .unwrap()
    }

    /// A decimal with 1 to `digits` significant digits and its last digit
    /// at 10^e, e in `[lo, hi]`, possibly negative.
    pub fn decimal(&mut self, digits: u64, lo: i64, hi: i64, signed: bool) -> Exact {
        let count = self.below(digits).checked_add(1).unwrap();
        let mut s = String::new();
        if signed && self.below(2) == 0 {
            s.push('-');
        }
        s.push(char::from(
            b'1'.checked_add(u8::try_from(self.below(9)).unwrap())
                .unwrap(),
        ));
        for _ in 1..count {
            s.push(char::from(
                b'0'.checked_add(u8::try_from(self.below(10)).unwrap())
                    .unwrap(),
            ));
        }
        let e = self.range(lo, hi);
        s.push_str(&format!("e{e}"));
        exact(&s)
    }

    /// A positive decimal.
    pub fn positive(&mut self, digits: u64, lo: i64, hi: i64) -> Exact {
        self.decimal(digits, lo, hi, false)
    }
}

/// A coverage factor read from a table of (p, ν text, k). `ν` is the text
/// of the reported ν_eff (`Infinity` for the normal quantile), so a lookup
/// also checks that the effective degrees of freedom were rounded as the
/// table's were.
#[derive(Default)]
pub struct TableQuantiles {
    pub rows: Vec<(Exact, String, Exact)>,
}

impl Quantiles for TableQuantiles {
    fn coverage_factor(
        &self,
        p: &Exact,
        nu: Option<&Exact>,
        work: &mut Work,
    ) -> Result<Exact, RealError> {
        work.charge(1)?;
        let key = match nu {
            Some(x) => text(x),
            None => "Infinity".to_owned(),
        };
        self.rows
            .iter()
            .find(|(q, n, _)| q == p && *n == key)
            .map(|(_, _, k)| k.clone())
            .ok_or(RealError::Internal {
                what: "no coverage factor in the table for this p and ν",
            })
    }
}

/// A coverage factor that is always the same (for tests that do not look at
/// it).
pub struct FixedQuantiles(pub Exact);

impl Quantiles for FixedQuantiles {
    fn coverage_factor(
        &self,
        _p: &Exact,
        _nu: Option<&Exact>,
        work: &mut Work,
    ) -> Result<Exact, RealError> {
        work.charge(1)?;
        Ok(self.0.clone())
    }
}
