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
//!   form), with the mean itself corrected by the sum of the residuals;
//! * the median, with the mean of the two central values for an even count;
//! * skewness g1 = m3 / m2^(3/2) and excess kurtosis g2 = m4 / m2^2 - 3, from
//!   the central moments m_k = (1/M) sum (y - mean)^k;
//! * the probabilistically symmetric and the shortest coverage intervals of
//!   7.7.2, with the standard's index rules. The shortest interval takes the
//!   first of equally short ones.

use super::probability::Probability;
use crate::js;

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

/// The count, the mean, the sum of squared deviations and the third and fourth
/// central sums of a sample.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Moments {
    pub(crate) count: f64,
    pub(crate) mean: f64,
    pub(crate) sum_squares: f64,
    pub(crate) sum_cubes: f64,
    pub(crate) sum_fourth_powers: f64,
}

impl Moments {
    /// The standard uncertainty of formula (17); `None` for fewer than two
    /// values or an overflow.
    pub(crate) fn standard_deviation(&self) -> Option<f64> {
        if self.count < 2.0 {
            return None;
        }
        let deviation = (self.sum_squares / (self.count - 1.0)).sqrt();
        deviation.is_finite().then_some(deviation)
    }

    /// g1 = m3 / m2^(3/2); `None` where m2 is zero or a moment overflows.
    pub(crate) fn skewness(&self) -> Option<f64> {
        let second = self.sum_squares / self.count;
        let third = self.sum_cubes / self.count;
        if second.is_nan() || second <= 0.0 {
            return None;
        }
        let value = third / (second * second.sqrt());
        value.is_finite().then_some(value)
    }

    /// g2 = m4 / m2^2 - 3; `None` where m2 is zero or a moment overflows.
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

/// The moments of a non-empty slice, in two passes.
pub(crate) fn moments(values: &[f64]) -> Option<Moments> {
    if values.is_empty() {
        return None;
    }
    let count = js::usize_to_f64(values.len());
    let mut sum = Compensated::default();
    for &value in values {
        sum.add(value);
    }
    let rough_mean = sum.total() / count;
    let mut residuals = Compensated::default();
    for &value in values {
        residuals.add(value - rough_mean);
    }
    let mean = rough_mean + residuals.total() / count;
    let mut squares = Compensated::default();
    let mut cubes = Compensated::default();
    let mut fourth_powers = Compensated::default();
    for &value in values {
        let deviation = value - mean;
        let square = deviation * deviation;
        squares.add(square);
        cubes.add(square * deviation);
        fourth_powers.add(square * square);
    }
    Some(Moments {
        count,
        mean,
        sum_squares: squares.total(),
        sum_cubes: cubes.total(),
        sum_fourth_powers: fourth_powers.total(),
    })
}

/// The mean and the sum of squared deviations of two samples, combined (Chan,
/// Golub and LeVeque): used to follow u(y) over the batches of the adaptive
/// procedure without revisiting the values.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Running {
    count: f64,
    mean: f64,
    sum_squares: f64,
}

impl Running {
    pub(crate) fn empty() -> Running {
        Running {
            count: 0.0,
            mean: 0.0,
            sum_squares: 0.0,
        }
    }

    pub(crate) fn merge(&mut self, other: &Moments) {
        let total = self.count + other.count;
        if total == 0.0 {
            return;
        }
        let difference = other.mean - self.mean;
        self.mean += difference * (other.count / total);
        self.sum_squares +=
            other.sum_squares + difference * difference * self.count * other.count / total;
        self.count = total;
    }

    pub(crate) fn standard_deviation(&self) -> Option<f64> {
        if self.count < 2.0 {
            return None;
        }
        let deviation = (self.sum_squares / (self.count - 1.0)).sqrt();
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
pub(crate) fn standard_error_of_mean(estimates: &[f64]) -> Option<f64> {
    let count = js::usize_to_f64(estimates.len());
    if count < 2.0 {
        return None;
    }
    let mut sum = Compensated::default();
    for &estimate in estimates {
        sum.add(estimate);
    }
    let mean = sum.total() / count;
    let mut squares = Compensated::default();
    for &estimate in estimates {
        let deviation = estimate - mean;
        squares.add(deviation * deviation);
    }
    Some((squares.total() / (count * (count - 1.0))).sqrt())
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
