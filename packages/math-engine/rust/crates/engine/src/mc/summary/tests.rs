//! Tests of the summary statistics and the coverage intervals of 7.7.2.

use super::*;

fn close(a: f64, b: f64) -> bool {
    (a - b).abs() <= 1e-12 * binary64::max(1.0, a.abs())
}

#[test]
fn a_compensated_sum_keeps_what_a_naive_sum_loses() {
    let mut sum = Compensated::default();
    for value in [1e16, 1.0, -1e16, 1.0] {
        sum.add(value);
    }
    assert_eq!(sum.total(), 2.0);
    let naive: f64 = [1e16, 1.0, -1e16, 1.0].iter().sum();
    assert_ne!(naive, 2.0);
    let mut many = Compensated::default();
    for _ in 0..10_000_000 {
        many.add(0.1);
    }
    assert!((many.total() - 1_000_000.0).abs() < 1e-6);
}

#[test]
fn moments_of_small_samples() {
    let five = moments(&[1.0, 2.0, 3.0, 4.0, 5.0]).unwrap();
    assert_eq!(five.mean, 3.0);
    assert!(close(five.standard_deviation().unwrap(), 2.5_f64.sqrt()));
    assert_eq!(five.skewness(), Some(0.0));
    assert!(close(five.excess_kurtosis().unwrap(), -1.3));
    let skewed = moments(&[1.0, 2.0, 3.0, 10.0]).unwrap();
    assert!(close(skewed.mean, 4.0));
    assert!(close(
        skewed.standard_deviation().unwrap(),
        4.082_482_904_638_63
    ));
    assert!(close(skewed.skewness().unwrap(), 1.018_233_764_908_628_4));
    assert!(close(skewed.excess_kurtosis().unwrap(), -0.7696));
    let six = moments(&[0.5, 1.5, 1.5, 2.5, 9.0, 0.25]).unwrap();
    assert!(close(six.mean, 2.541_666_666_666_666_5));
    assert!(close(six.skewness().unwrap(), 1.552_035_546_757_883_7));
    assert!(close(
        six.excess_kurtosis().unwrap(),
        0.773_960_842_568_824_2
    ));
}

#[test]
fn degenerate_samples_have_no_shape_statistics() {
    assert!(moments(&[]).is_none());
    let one = moments(&[4.0]).unwrap();
    assert_eq!(one.standard_deviation(), None);
    let constant = moments(&[2.5; 100]).unwrap();
    assert_eq!(constant.standard_deviation(), Some(0.0));
    assert_eq!(constant.skewness(), None);
    assert_eq!(constant.excess_kurtosis(), None);
}

#[test]
fn the_standard_deviation_does_not_suffer_from_a_large_common_offset() {
    let offset = 1.0e9;
    let spread: Vec<f64> = (0..1000).map(|k| f64::from(k) / 1024.0).collect();
    let shifted: Vec<f64> = spread.iter().map(|x| x + offset).collect();
    let a = moments(&spread).unwrap().standard_deviation().unwrap();
    let b = moments(&shifted).unwrap().standard_deviation().unwrap();
    assert!(((a - b) / a).abs() < 1e-12, "{a} vs {b}");
    let n = 1000.0;
    let mean_of_squares = shifted.iter().map(|x| x * x).sum::<f64>() / n;
    let mean = shifted.iter().sum::<f64>() / n;
    let naive = (mean_of_squares - mean * mean) * n / (n - 1.0);
    assert!(
        ((naive.abs().sqrt() - a) / a).abs() > 1e-3,
        "the one-pass form should have lost the digits (note 1 of 7.6)"
    );
}

#[test]
fn chan_merging_equals_one_pass_over_the_union() {
    let first = [0.5, 1.5, 7.0, -2.0];
    let second = [3.25, 8.0, -1.0, 0.0, 6.5, 2.0];
    let mut running = Running::empty();
    running.merge(&moments(&first).unwrap());
    running.merge(&moments(&second).unwrap());
    let all: Vec<f64> = first.iter().chain(second.iter()).copied().collect();
    let direct = moments(&all).unwrap().standard_deviation().unwrap();
    assert!(close(running.standard_deviation().unwrap(), direct));
}

fn ladder(count: u32) -> Vec<f64> {
    (1..=count).map(f64::from).collect()
}

#[test]
fn symmetric_intervals_follow_the_index_rule_of_7_7_2() {
    let sorted = ladder(10);
    for (q, rank, low, high) in [
        (8, 1, 1.0, 9.0),
        (6, 2, 2.0, 8.0),
        (7, 2, 2.0, 9.0),
        (9, 1, 1.0, 10.0),
        (5, 3, 3.0, 8.0),
        (4, 3, 3.0, 7.0),
        (2, 4, 4.0, 6.0),
        (1, 5, 5.0, 6.0),
        (0, 5, 5.0, 5.0),
    ] {
        let interval = symmetric_interval(&sorted, q).unwrap();
        assert_eq!(
            (interval.first_rank, interval.low, interval.high),
            (rank, low, high),
            "q = {q}"
        );
    }
    assert!(symmetric_interval(&sorted, 10).is_none());
    assert!(symmetric_interval(&sorted, 11).is_none());
}

#[test]
fn the_shortest_interval_is_the_least_y_r_plus_q_minus_y_r() {
    let gaps = [0.0, 1.0, 2.0, 10.0, 11.0, 12.0, 13.0, 30.0];
    let interval = shortest_interval(&gaps, 3).unwrap();
    assert_eq!(
        (interval.first_rank, interval.low, interval.high),
        (4, 10.0, 13.0)
    );
    let ties = ladder(10);
    let first = shortest_interval(&ties, 4).unwrap();
    assert_eq!((first.first_rank, first.low, first.high), (1, 1.0, 5.0));
    assert!(shortest_interval(&ties, 10).is_none());
    let skewed = [0.0, 0.1, 0.2, 0.3, 5.0, 9.0, 20.0, 40.0, 80.0, 160.0];
    let shortest = shortest_interval(&skewed, 7).unwrap();
    let symmetric = symmetric_interval(&skewed, 7).unwrap();
    assert_eq!((shortest.low, shortest.high), (0.0, 40.0));
    assert!(shortest.high - shortest.low <= symmetric.high - symmetric.low);
}

#[test]
fn the_median_of_an_odd_and_an_even_sample() {
    assert_eq!(median(&[3.0]), Some(3.0));
    assert_eq!(median(&[1.0, 2.0, 9.0]), Some(2.0));
    assert_eq!(median(&[1.0, 2.0, 4.0, 9.0]), Some(3.0));
    assert_eq!(median(&[]), None);
    assert!(median(&[-f64::MAX, f64::MAX]).unwrap().abs() < 1e300);
}

#[test]
fn the_standard_deviation_of_the_average_of_batch_values() {
    assert!(close(
        standard_error_of_mean(&[1.0, 2.0, 3.0]).unwrap(),
        (2.0_f64 / 6.0).sqrt()
    ));
    assert_eq!(standard_error_of_mean(&[1.0]), None);
    assert_eq!(standard_error_of_mean(&[4.0, 4.0, 4.0]), Some(0.0));
}

#[test]
fn a_summary_of_a_sample_is_a_function_of_the_multiset() {
    let probability = Probability::from_decimal_f64(0.9).unwrap();
    let mut values: Vec<f64> = (0..1000)
        .map(|k| f64::from((k * 7919) % 1000) / 37.0)
        .collect();
    values.sort_unstable_by(f64::total_cmp);
    let forward = summarize(&values, probability).unwrap();
    let mut reversed = values.clone();
    reversed.reverse();
    reversed.sort_unstable_by(f64::total_cmp);
    let again = summarize(&reversed, probability).unwrap();
    assert_eq!(forward.moments.mean.to_bits(), again.moments.mean.to_bits());
    assert_eq!(forward.symmetric, again.symmetric);
    assert_eq!(forward.coverage_count, 900);
}

/// The statistics do not depend on the scale of the data while the data are
/// representable (SPEC 7, finding C2 of the review of 2026-12-18): a sample
/// scaled by a power of two has its mean, standard deviation and standard
/// error scaled by exactly that power, and the same skewness and kurtosis,
/// down where the squares of the deviations underflow (2^-1000: the old sums
/// gave a standard deviation of 0) and up where the sums overflow (2^1020:
/// the old sums gave none).
#[test]
fn the_statistics_are_exact_under_a_change_of_scale() {
    let base: Vec<f64> = (0..1000_u32)
        .map(|k| 1.0 + f64::from(k * 7919 % 1000) / 1024.0)
        .collect();
    let reference = moments(&base).unwrap();
    let reference_error = standard_error_of_mean(&base).unwrap();
    for exponent in [-1000_i32, -500, 0, 500, 1020] {
        let factor = binary64::pow2(exponent);
        let scaled: Vec<f64> = base.iter().map(|value| value * factor).collect();
        let measured = moments(&scaled).unwrap();
        assert_eq!(measured.mean, reference.mean * factor, "2^{exponent}");
        assert_eq!(
            measured.standard_deviation(),
            reference.standard_deviation().map(|sd| sd * factor),
            "2^{exponent}"
        );
        assert_eq!(measured.skewness(), reference.skewness(), "2^{exponent}");
        assert_eq!(
            measured.excess_kurtosis(),
            reference.excess_kurtosis(),
            "2^{exponent}"
        );
        assert_eq!(
            standard_error_of_mean(&scaled),
            Some(reference_error * factor),
            "2^{exponent}"
        );
        let mut running = Running::empty();
        let (first, second) = scaled.split_at(400);
        running.merge(&moments(first).unwrap());
        running.merge(&moments(second).unwrap());
        let mut reference_running = Running::empty();
        let (first, second) = base.split_at(400);
        reference_running.merge(&moments(first).unwrap());
        reference_running.merge(&moments(second).unwrap());
        assert_eq!(
            running.standard_deviation(),
            reference_running.standard_deviation().map(|sd| sd * factor),
            "2^{exponent}"
        );
    }
}
