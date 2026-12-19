//! Summarising a Monte Carlo sample (JCGM 101:2008 clauses 7.5 to 7.7).
//!
//! Everything here is a function of the *sorted* sample, which is a function
//! of the multiset of model values: the order in which trials were evaluated,
//! and how they were batched, cannot change a bit of the result. Sums are
//! compensated (Neumaier), which is deterministic and keeps the rounding error
//! of a sum of 10^7 values at a few units in the last place, not at 10^7 of
//! them.
//!
//! * mean (16) and standard deviation (17) in the two-pass form the standard
//!   prescribes (note 1 of 7.6 forbids the one-pass mean-square-minus-square
//!   form), with the mean itself corrected by the sum of the residuals, each
//!   pass on values scaled by a power of two so that no sum or square leaves
//!   the range of binary64 while the data are in it (`binade`);
//! * the median, with the mean of the two central values for an even count;
//! * skewness g1 = m3 / m2^(3/2) and excess kurtosis g2 = m4 / m2^2 - 3, from
//!   the central moments m_k = (1/M) sum (y - mean)^k;
//! * the probabilistically symmetric and the shortest coverage intervals of
//!   7.7.2, with the standard's index rules. The shortest interval takes the
//!   first of equally short ones.

use super::probability::Probability;
use crate::binary64;

/// A running sum with a compensation term (Neumaier's variant of Kahan's
/// algorithm).
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Compensated {
    sum: f64,
    correction: f64,
}

impl Compensated {
    pub(crate) fn add(&mut self, value: f64) {
        let total = self.sum + value;
        if self.sum.abs() >= value.abs() {
            self.correction += (self.sum - total) + value;
        } else {
            self.correction += (value - total) + self.sum;
        }
        self.sum = total;
    }

    pub(crate) fn total(&self) -> f64 {
        self.sum + self.correction
    }
}

/// The power of two a sum is scaled by: `2^e` with `2^e <= |x| < 2^(e+1)`
/// for a normal `x`; the smallest normal number for a subnormal `x`; 1 for
/// zero and for what is not finite.
///
/// Multiplying by the reciprocal of a power of two (itself a power of two,
/// exact for every `binade`: 2^-1023 is a subnormal number but exact) is
/// exact unless it underflows, and the
/// rounding of a sum, a product, a quotient or a square root commutes with
/// it (each is the correctly rounded result of the scaled operands, scaled),
/// so a statistic computed on the scaled values and scaled back is the same
/// double as the one computed on the values whenever neither leaves the
/// normal range: scaling changes no bit of an ordinary sample, and keeps the
/// statistics of a sample whose squares would underflow (a standard
/// deviation of 1e-300) or whose sums would overflow (values near 1e308).
fn binade(x: f64) -> f64 {
    let size = x.abs();
    if !size.is_finite() || size == 0.0 {
        return 1.0;
    }
    if size < f64::MIN_POSITIVE {
        return f64::MIN_POSITIVE;
    }
    f64::from_bits(size.to_bits() & 0x7ff0_0000_0000_0000)
}

/// The largest magnitude of a slice (0 for an empty one).
fn largest_magnitude(values: &[f64]) -> f64 {
    values.iter().fold(0.0_f64, |largest, value| {
        binary64::max(largest, value.abs())
    })
}

/// The count, the mean, and the second, third and fourth central sums of a
/// sample, the central sums of the deviations divided by `unit` (a power of
/// two, held as two factors so that their product cannot underflow): see
/// [`binade`].
#[derive(Clone, Copy, Debug)]
pub(crate) struct Moments {
    pub(crate) count: f64,
    pub(crate) mean: f64,
    /// The scale of the values (`binade` of the largest) and of their scaled
    /// deviations: a deviation is `unit.0 * unit.1` times its scaled value.
    unit: (f64, f64),
    sum_squares: f64,
    sum_cubes: f64,
    sum_fourth_powers: f64,
}

impl Moments {
    /// The standard uncertainty of formula (17); `None` for fewer than two
    /// values or an overflow.
    pub(crate) fn standard_deviation(&self) -> Option<f64> {
        if self.count < 2.0 {
            return None;
        }
        let deviation = (self.sum_squares / (self.count - 1.0)).sqrt() * self.unit.1 * self.unit.0;
        deviation.is_finite().then_some(deviation)
    }

    /// The sum of squared deviations, unscaled (for the tests: it can
    /// underflow or overflow where the scaled one does not).
    #[cfg(test)]
    pub(crate) fn sum_squares(&self) -> f64 {
        self.sum_squares * self.unit.1 * self.unit.1 * self.unit.0 * self.unit.0
    }

    /// The fourth central sum, unscaled (for the tests).
    #[cfg(test)]
    pub(crate) fn sum_fourth_powers(&self) -> f64 {
        let square = self.unit.1 * self.unit.1 * self.unit.0 * self.unit.0;
        self.sum_fourth_powers * square * square
    }

    /// g1 = m3 / m2^(3/2), which the scale does not change; `None` where m2
    /// is zero or a moment overflows.
    pub(crate) fn skewness(&self) -> Option<f64> {
        let second = self.sum_squares / self.count;
        let third = self.sum_cubes / self.count;
        if second.is_nan() || second <= 0.0 {
            return None;
        }
        let value = third / (second * second.sqrt());
        value.is_finite().then_some(value)
    }

    /// g2 = m4 / m2^2 - 3, which the scale does not change; `None` where m2
    /// is zero or a moment overflows.
    pub(crate) fn excess_kurtosis(&self) -> Option<f64> {
        let second = self.sum_squares / self.count;
        let fourth = self.sum_fourth_powers / self.count;
        if second.is_nan() || second <= 0.0 {
            return None;
        }
        let value = fourth / (second * second) - 3.0;
        value.is_finite().then_some(value)
    }
}

/// The moments of a non-empty slice, in two passes, each on values scaled by
/// a power of two ([`binade`]): the values by that of the largest of them,
/// so that their sum cannot overflow; their deviations from the mean by that
/// of the largest deviation, so that the squares and the fourth powers
/// neither overflow nor underflow.
pub(crate) fn moments(values: &[f64]) -> Option<Moments> {
    if values.is_empty() {
        return None;
    }
    let count = binary64::usize_to_f64(values.len());
    let scale = binade(largest_magnitude(values));
    let to_scale = 1.0 / scale;
    let mut sum = Compensated::default();
    for &value in values {
        sum.add(value * to_scale);
    }
    let rough_mean = sum.total() / count;
    let mut residuals = Compensated::default();
    for &value in values {
        residuals.add(value * to_scale - rough_mean);
    }
    let mean = rough_mean + residuals.total() / count;
    let mut largest_deviation = 0.0_f64;
    for &value in values {
        largest_deviation = binary64::max(largest_deviation, (value * to_scale - mean).abs());
    }
    let spread = binade(largest_deviation);
    let to_spread = 1.0 / spread;
    let mut squares = Compensated::default();
    let mut cubes = Compensated::default();
    let mut fourth_powers = Compensated::default();
    for &value in values {
        let deviation = (value * to_scale - mean) * to_spread;
        let square = deviation * deviation;
        squares.add(square);
        cubes.add(square * deviation);
        fourth_powers.add(square * square);
    }
    Some(Moments {
        count,
        mean: mean * scale,
        unit: (scale, spread),
        sum_squares: squares.total(),
        sum_cubes: cubes.total(),
        sum_fourth_powers: fourth_powers.total(),
    })
}

/// The mean and the sum of squared deviations of two samples, combined (Chan,
/// Golub and LeVeque): used to follow u(y) over the batches of the adaptive
/// procedure without revisiting the values. The sum of squares is held
/// divided by `unit`², a power of two set by the first sample merged, as in
/// [`moments`].
#[derive(Clone, Copy, Debug)]
pub(crate) struct Running {
    count: f64,
    mean: f64,
    unit: f64,
    sum_squares: f64,
}

impl Running {
    pub(crate) fn empty() -> Running {
        Running {
            count: 0.0,
            mean: 0.0,
            unit: 1.0,
            sum_squares: 0.0,
        }
    }

    pub(crate) fn merge(&mut self, other: &Moments) {
        let total = self.count + other.count;
        if total == 0.0 {
            return;
        }
        if self.count == 0.0 {
            self.unit = other.unit.0 * other.unit.1;
            if self.unit == 0.0 {
                self.unit = 1.0;
            }
        }
        // `other.sum_squares` is of deviations divided by `other`'s unit; as
        // a multiple of this one's, it is multiplied by the square of the
        // ratio of the two (a power of two).
        let ratio = (other.unit.0 / self.unit) * other.unit.1;
        let difference = other.mean - self.mean;
        let scaled = difference / self.unit;
        self.mean += difference * (other.count / total);
        self.sum_squares +=
            other.sum_squares * ratio * ratio + scaled * scaled * self.count * other.count / total;
        self.count = total;
    }

    pub(crate) fn standard_deviation(&self) -> Option<f64> {
        if self.count < 2.0 {
            return None;
        }
        let deviation = (self.sum_squares / (self.count - 1.0)).sqrt() * self.unit;
        deviation.is_finite().then_some(deviation)
    }
}

/// A coverage interval: the endpoints y(r) and y(r + q) of 7.7.2, and the rank
/// r (counting from 1) of the lower one.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Interval {
    pub low: f64,
    pub high: f64,
    pub first_rank: u64,
}

fn sorted_value(sorted: &[f64], rank_from_zero: usize) -> Option<f64> {
    sorted.get(rank_from_zero).copied()
}

/// The probabilistically symmetric interval for q of 7.7.2: r = (M - q)/2, or
/// the integer part of (M - q + 1)/2, as an integer division. `None` when
/// M - q < 1.
pub(crate) fn symmetric_interval(sorted: &[f64], coverage_count: u64) -> Option<Interval> {
    let trials = u64::try_from(sorted.len()).ok()?;
    let free = trials.checked_sub(coverage_count)?;
    if free == 0 {
        return None;
    }
    let rank = free.checked_add(1)?.checked_div(2)?;
    let low_index = usize::try_from(rank.checked_sub(1)?).ok()?;
    let high_index = low_index.checked_add(usize::try_from(coverage_count).ok()?)?;
    Some(Interval {
        low: sorted_value(sorted, low_index)?,
        high: sorted_value(sorted, high_index)?,
        first_rank: rank,
    })
}

/// The shortest interval: the r minimising y(r + q) - y(r), r = 1, ..., M - q;
/// the smallest such r when several are equally short. `None` when M - q < 1.
pub(crate) fn shortest_interval(sorted: &[f64], coverage_count: u64) -> Option<Interval> {
    let trials = u64::try_from(sorted.len()).ok()?;
    let free = trials.checked_sub(coverage_count)?;
    if free == 0 {
        return None;
    }
    let shift = usize::try_from(coverage_count).ok()?;
    let mut best: Option<(usize, f64)> = None;
    for (index, (low, high)) in sorted.iter().zip(sorted.iter().skip(shift)).enumerate() {
        let width = high - low;
        match best {
            Some((_, smallest)) if width >= smallest => {}
            _ => best = Some((index, width)),
        }
    }
    let (index, _) = best?;
    Some(Interval {
        low: sorted_value(sorted, index)?,
        high: sorted_value(sorted, index.checked_add(shift)?)?,
        first_rank: u64::try_from(index).ok()?.checked_add(1)?,
    })
}

/// The median of a sorted sample.
pub(crate) fn median(sorted: &[f64]) -> Option<f64> {
    let count = sorted.len();
    if count == 0 {
        return None;
    }
    let middle = count / 2;
    if count % 2 == 1 {
        return sorted_value(sorted, middle);
    }
    let below = sorted_value(sorted, middle.checked_sub(1)?)?;
    let above = sorted_value(sorted, middle)?;
    let value = below + (above - below) / 2.0;
    if value.is_finite() {
        Some(value)
    } else {
        Some(below / 2.0 + above / 2.0)
    }
}

/// The standard deviation of the average of `estimates` about their mean
/// (7.9.4 g): s^2 = sum (e_r - mean)^2 / (h (h - 1)). `None` for fewer than 2.
/// Scaled as [`moments`] is, so that the result is the same double where
/// nothing leaves the normal range and still a number where the squares of
/// the deviations would underflow.
pub(crate) fn standard_error_of_mean(estimates: &[f64]) -> Option<f64> {
    let count = binary64::usize_to_f64(estimates.len());
    if count < 2.0 {
        return None;
    }
    let scale = binade(largest_magnitude(estimates));
    let to_scale = 1.0 / scale;
    let mut sum = Compensated::default();
    for &estimate in estimates {
        sum.add(estimate * to_scale);
    }
    let mean = sum.total() / count;
    let mut largest_deviation = 0.0_f64;
    for &estimate in estimates {
        largest_deviation = binary64::max(largest_deviation, (estimate * to_scale - mean).abs());
    }
    let spread = binade(largest_deviation);
    let to_spread = 1.0 / spread;
    let mut squares = Compensated::default();
    for &estimate in estimates {
        let deviation = (estimate * to_scale - mean) * to_spread;
        squares.add(deviation * deviation);
    }
    Some((squares.total() / (count * (count - 1.0))).sqrt() * spread * scale)
}

/// What is derived from a sorted sample and a coverage probability.
#[derive(Clone, Copy, Debug)]
pub(crate) struct SampleSummary {
    pub(crate) moments: Moments,
    pub(crate) median: f64,
    pub(crate) symmetric: Interval,
    pub(crate) shortest: Interval,
    pub(crate) coverage_count: u64,
}

pub(crate) fn summarize(sorted: &[f64], probability: Probability) -> Option<SampleSummary> {
    let trials = u64::try_from(sorted.len()).ok()?;
    let coverage_count = probability.coverage_count(trials)?;
    Some(SampleSummary {
        moments: moments(sorted)?,
        median: median(sorted)?,
        symmetric: symmetric_interval(sorted, coverage_count)?,
        shortest: shortest_interval(sorted, coverage_count)?,
        coverage_count,
    })
}

#[cfg(test)]
mod tests;
