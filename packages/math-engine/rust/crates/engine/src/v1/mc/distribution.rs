//! The distributions an input quantity can have, and how each one is drawn
//! from the uniform numbers of `philox`.
//!
//! Every deviate is a fixed function of a fixed number of uniforms, so that
//! the draw count of an input never depends on the values drawn (no rejection
//! loop): input `j` of trial `i` always consumes draws `0 .. draws() - 1` of
//! its own stream, whatever they are.
//!
//! | distribution (JCGM 101)        | clause | draws | deviate                                          |
//! | ------------------------------ | ------ | ----- | ------------------------------------------------ |
//! | Gaussian N(x, u^2)             | 6.4.7  | 1     | x + u Phi^-1(r), AS 241                          |
//! | rectangular R(a, b)            | 6.4.2  | 1     | a + (b - a) r                                    |
//! | triangular T(a, b)             | 6.4.5  | 2     | a + (b - a)/2 (r1 + r2)                          |
//! | arc sine U(a, b)               | 6.4.6  | 1     | (a + b)/2 + (b - a)/2 sin 2 pi r                 |
//! | trapezoidal Trap(a, b, beta)   | 6.4.4  | 2     | a + (b - a)/2 [(1 + beta) r1 + (1 - beta) r2]    |
//! | curvilinear trapezoid CTrap    | 6.4.3  | 2     | as = (a - d) + 2 d r1, bs = (a + b) - as, as + (bs - as) r2 |
//! | scaled and shifted t           | 6.4.9  | 2     | x + s sqrt(nu (r1^(-2/nu) - 1)) cos 2 pi r2      |
//! | multivariate Gaussian          | 6.4.8  | n     | x + R^T z, R the Cholesky factor, z of AS 241    |
//!
//! ## The t deviate
//!
//! JCGM 101 C.6 gives an acceptance-rejection scheme (Table C.5). Three
//! methods were weighed for the scaled and shifted t:
//!
//! * **Annex C's rejection scheme** (Table C.5) is exact, but it consumes a
//!   random number of draws (a pair per attempt, about 1.3 attempts on
//!   average, unbounded in principle), so how many draws an input uses
//!   depends on the values it drew; and each attempt evaluates a power.
//! * **A normal over the root of a chi-square**, z / sqrt(chi2_nu / nu),
//!   needs a gamma deviate for every non-integer nu, which is again a
//!   rejection method.
//! * **Inversion** of the t distribution function is bounded (one draw) but
//!   has no closed form for general nu: it needs an incomplete-beta evaluation
//!   and a root find per draw, in the order of 10 to 100 microseconds, a
//!   hundred times the cost of everything else in a trial.
//!
//! The method used is the polar method of Bailey (R. W. Bailey, "Polar
//! generation of random variates with the t-distribution", Mathematics of
//! Computation 62 (1994), 779-781): for independent uniform r1, r2 in (0, 1)
//! the variate `sqrt(nu (r1^(-2/nu) - 1)) cos(2 pi r2)` has exactly the t
//! distribution with nu degrees of freedom, for every real nu > 0. (The
//! radius R of the pair satisfies P(R^2 > s) = (1 + s/nu)^(-nu/2), the radial
//! law of the bivariate t distribution, whose margins are t_nu; it is the
//! Box-Muller transform with the radius of the t.) It is exact, uses exactly
//! two draws, one `exp`, one `log`, one `cos` and a square root, and is
//! smooth in both draws. `r1^(-2/nu) - 1` is formed as `expm1(-2 ln(r1) / nu)`
//! (Kahan's expression from `exp` and `log`), which keeps its relative
//! accuracy for large nu, where the difference of two nearby numbers would
//! not. For an infinite nu the deviate is the normal one.

use std::f64::consts::TAU;

use crate::numeric::elementary;

use super::error::McError;
use super::normal::standard_normal_quantile;
use super::philox::Stream;

/// What is known about one input quantity.
#[derive(Clone, Debug, PartialEq)]
pub enum Distribution {
    /// N(mean, standard_deviation^2); 6.4.7.
    Gaussian { mean: f64, standard_deviation: f64 },
    /// R(lower, upper); 6.4.2.
    Rectangular { lower: f64, upper: f64 },
    /// T(lower, upper); 6.4.5.
    Triangular { lower: f64, upper: f64 },
    /// U(lower, upper), the arc sine distribution; 6.4.6.
    Arcsine { lower: f64, upper: f64 },
    /// Trap(lower, upper, beta) with 0 <= beta <= 1; 6.4.4.
    Trapezoidal { lower: f64, upper: f64, beta: f64 },
    /// CTrap(lower, upper, d), a rectangular distribution with inexactly
    /// prescribed limits (a +- d, b +- d); 6.4.3. Needs `lower + d <= upper - d`.
    CurvilinearTrapezoid { lower: f64, upper: f64, d: f64 },
    /// t_nu(location, scale^2): location + scale * t with nu degrees of
    /// freedom (an infinite nu is the Gaussian distribution); 6.4.9.
    StudentT {
        location: f64,
        scale: f64,
        degrees_of_freedom: f64,
    },
}

/// One independent input quantity, or a group of jointly Gaussian ones. The
/// position of a specification in the input list is the stream index `j` of
/// `philox`: a group is one input.
#[derive(Clone, Debug, PartialEq)]
pub enum InputSpec {
    Independent {
        symbol: String,
        distribution: Distribution,
    },
    /// N(means, covariance): the symbols in order, the expectations, and the
    /// covariance matrix row by row (n x n). It must be symmetric and
    /// positive semidefinite; a singular one is allowed.
    JointGaussian {
        symbols: Vec<String>,
        means: Vec<f64>,
        covariance: Vec<f64>,
    },
}

impl InputSpec {
    /// The symbols the specification defines, in order.
    #[must_use]
    pub fn symbols(&self) -> Vec<&str> {
        match self {
            InputSpec::Independent { symbol, .. } => vec![symbol.as_str()],
            InputSpec::JointGaussian { symbols, .. } => {
                symbols.iter().map(String::as_str).collect()
            }
        }
    }
}

fn invalid(symbol: &str, reason: &'static str) -> McError {
    McError::InvalidDistribution {
        symbol: symbol.to_owned(),
        reason,
    }
}

/// A validated, ready-to-draw distribution.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Sampler {
    Gaussian {
        mean: f64,
        standard_deviation: f64,
    },
    Rectangular {
        lower: f64,
        width: f64,
    },
    Triangular {
        lower: f64,
        half_width: f64,
    },
    Arcsine {
        center: f64,
        half_width: f64,
    },
    Trapezoidal {
        lower: f64,
        half_width: f64,
        beta: f64,
    },
    CurvilinearTrapezoid {
        lower: f64,
        sum: f64,
        d: f64,
    },
    StudentT {
        location: f64,
        scale: f64,
        degrees_of_freedom: f64,
    },
}

/// exp(x) - 1 for x >= 0 from `exp` and `log` alone (W. Kahan): exact for
/// tiny x, and as accurate as `exp` and `log` elsewhere.
fn expm1_of_nonnegative(x: f64) -> f64 {
    let u = elementary::exp(x);
    if u == 1.0 {
        return x;
    }
    if !u.is_finite() {
        return u;
    }
    (u - 1.0) * x / elementary::log(u)
}

/// A t deviate from two uniforms: Bailey's polar method (module docs).
fn student_t_deviate(degrees_of_freedom: f64, radius_uniform: f64, angle_uniform: f64) -> f64 {
    let exponent = -2.0 * elementary::log(radius_uniform) / degrees_of_freedom;
    let radius_squared = degrees_of_freedom * expm1_of_nonnegative(exponent);
    radius_squared.sqrt() * elementary::cos(TAU * angle_uniform)
}

impl Sampler {
    /// The work of one deviate, in the units of [`super::cost`].
    pub(crate) fn cost(&self) -> u64 {
        use super::cost::Draw;
        super::cost::draw(match self {
            Sampler::Gaussian { .. } => Draw::Normal,
            Sampler::Rectangular { .. } => Draw::Uniform,
            Sampler::Triangular { .. }
            | Sampler::Trapezoidal { .. }
            | Sampler::CurvilinearTrapezoid { .. } => Draw::TwoUniforms,
            Sampler::Arcsine { .. } => Draw::Arcsine,
            Sampler::StudentT { .. } => Draw::StudentT,
        })
    }

    pub(crate) fn new(symbol: &str, distribution: &Distribution) -> Result<Sampler, McError> {
        match *distribution {
            Distribution::Gaussian {
                mean,
                standard_deviation,
            } => {
                if !mean.is_finite() {
                    return Err(invalid(symbol, "the mean is not finite"));
                }
                if !(standard_deviation.is_finite() && standard_deviation >= 0.0) {
                    return Err(invalid(
                        symbol,
                        "the standard deviation is not a finite non-negative number",
                    ));
                }
                Ok(Sampler::Gaussian {
                    mean,
                    standard_deviation,
                })
            }
            Distribution::Rectangular { lower, upper } => {
                check_limits(symbol, lower, upper)?;
                Ok(Sampler::Rectangular {
                    lower,
                    width: upper - lower,
                })
            }
            Distribution::Triangular { lower, upper } => {
                check_limits(symbol, lower, upper)?;
                Ok(Sampler::Triangular {
                    lower,
                    half_width: (upper - lower) / 2.0,
                })
            }
            Distribution::Arcsine { lower, upper } => {
                check_limits(symbol, lower, upper)?;
                Ok(Sampler::Arcsine {
                    center: (lower + upper) / 2.0,
                    half_width: (upper - lower) / 2.0,
                })
            }
            Distribution::Trapezoidal { lower, upper, beta } => {
                check_limits(symbol, lower, upper)?;
                if !(0.0..=1.0).contains(&beta) {
                    return Err(invalid(symbol, "beta must lie in [0, 1]"));
                }
                Ok(Sampler::Trapezoidal {
                    lower,
                    half_width: (upper - lower) / 2.0,
                    beta,
                })
            }
            Distribution::CurvilinearTrapezoid { lower, upper, d } => {
                check_limits(symbol, lower, upper)?;
                if !(d.is_finite() && d >= 0.0) {
                    return Err(invalid(symbol, "d must be a finite non-negative number"));
                }
                if lower + d > upper - d {
                    return Err(invalid(symbol, "the limits must satisfy a + d <= b - d"));
                }
                Ok(Sampler::CurvilinearTrapezoid {
                    lower,
                    sum: lower + upper,
                    d,
                })
            }
            Distribution::StudentT {
                location,
                scale,
                degrees_of_freedom,
            } => {
                if !location.is_finite() {
                    return Err(invalid(symbol, "the location is not finite"));
                }
                if !(scale.is_finite() && scale >= 0.0) {
                    return Err(invalid(
                        symbol,
                        "the scale is not a finite non-negative number",
                    ));
                }
                if degrees_of_freedom.is_nan() || degrees_of_freedom <= 0.0 {
                    return Err(invalid(
                        symbol,
                        "the degrees of freedom must be positive (or infinite)",
                    ));
                }
                if degrees_of_freedom.is_infinite() {
                    return Ok(Sampler::Gaussian {
                        mean: location,
                        standard_deviation: scale,
                    });
                }
                Ok(Sampler::StudentT {
                    location,
                    scale,
                    degrees_of_freedom,
                })
            }
        }
    }

    /// One deviate; consumes [`Sampler::draws`] uniforms of the stream.
    pub(crate) fn sample(&self, stream: &mut Stream) -> f64 {
        match *self {
            Sampler::Gaussian {
                mean,
                standard_deviation,
            } => mean + standard_deviation * standard_normal_quantile(stream.uniform()),
            Sampler::Rectangular { lower, width } => lower + width * stream.uniform(),
            Sampler::Triangular { lower, half_width } => {
                let r1 = stream.uniform();
                let r2 = stream.uniform();
                lower + half_width * (r1 + r2)
            }
            Sampler::Arcsine { center, half_width } => {
                center + half_width * elementary::sin(TAU * stream.uniform())
            }
            Sampler::Trapezoidal {
                lower,
                half_width,
                beta,
            } => {
                let r1 = stream.uniform();
                let r2 = stream.uniform();
                lower + half_width * ((1.0 + beta) * r1 + (1.0 - beta) * r2)
            }
            Sampler::CurvilinearTrapezoid { lower, sum, d } => {
                let r1 = stream.uniform();
                let r2 = stream.uniform();
                let a_sampled = (lower - d) + 2.0 * d * r1;
                let b_sampled = sum - a_sampled;
                a_sampled + (b_sampled - a_sampled) * r2
            }
            Sampler::StudentT {
                location,
                scale,
                degrees_of_freedom,
            } => {
                let r1 = stream.uniform();
                let r2 = stream.uniform();
                location + scale * student_t_deviate(degrees_of_freedom, r1, r2)
            }
        }
    }
}

fn check_limits(symbol: &str, lower: f64, upper: f64) -> Result<(), McError> {
    if !(lower.is_finite() && upper.is_finite()) {
        return Err(invalid(symbol, "a limit is not finite"));
    }
    if lower > upper {
        return Err(invalid(symbol, "the lower limit exceeds the upper limit"));
    }
    Ok(())
}

/// N(means, V) drawn as `means + L z` with `L L^T = V`.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct JointSampler {
    means: Vec<f64>,
    factor_rows: Vec<Vec<f64>>,
}

fn entry(matrix: &[f64], dimension: usize, row: usize, column: usize) -> f64 {
    matrix
        .get(row.saturating_mul(dimension).saturating_add(column))
        .copied()
        .unwrap_or(f64::NAN)
}

/// The lower-triangular factor L (row by row, row i with i + 1 entries) with
/// L L^T = V, for a symmetric positive semidefinite V, singular or not.
///
/// This is the Cholesky algorithm of JCGM 101 C.5 with one change, the
/// treatment of a zero pivot. In exact arithmetic a pivot (the diagonal entry
/// of the Schur complement) of a positive semidefinite matrix is zero only
/// when the rest of its column is zero: the column of L is then zero (the
/// variable is a combination of the earlier ones) and the factorization goes
/// on. In binary64 "zero" means within `16 n eps` of the largest variance, and
/// "the rest of the column is zero" means within the bound
/// `sqrt(tolerance * largest variance)` that positive semidefiniteness itself
/// puts on it. A pivot below that negative tolerance, or a column that breaks
/// the bound, means V is not positive semidefinite and is refused; JCGM 101
/// C.5.2 note 2 suggests repairing such a matrix, which this module does not
/// do silently: the request must say what covariance it means. The factor
/// reproduces V to that tolerance, which is rounding error for a matrix that
/// is semidefinite to begin with.
pub(crate) fn cholesky_semidefinite(
    covariance: &[f64],
    dimension: usize,
) -> Result<Vec<Vec<f64>>, McError> {
    let not_psd = McError::InvalidCovariance {
        reason: "the matrix is not positive semidefinite",
    };
    if covariance.len() != dimension.saturating_mul(dimension) {
        return Err(McError::InvalidCovariance {
            reason: "the matrix is not square, or does not match the number of symbols",
        });
    }
    if covariance.iter().any(|value| !value.is_finite()) {
        return Err(McError::InvalidCovariance {
            reason: "an entry is not finite",
        });
    }
    let mut scale = 0.0_f64;
    for index in 0..dimension {
        let variance = entry(covariance, dimension, index, index);
        if variance < 0.0 {
            return Err(not_psd);
        }
        if variance > scale {
            scale = variance;
        }
    }
    let size = crate::js::usize_to_f64(dimension);
    let tolerance = 16.0 * size * f64::EPSILON * scale;
    let column_bound = (tolerance * scale).sqrt();
    for row in 0..dimension {
        for column in 0..row {
            let below = entry(covariance, dimension, row, column);
            let above = entry(covariance, dimension, column, row);
            if (below - above).abs() > tolerance {
                return Err(McError::InvalidCovariance {
                    reason: "the matrix is not symmetric",
                });
            }
        }
    }
    let mut rows: Vec<Vec<f64>> = Vec::with_capacity(dimension);
    for row_index in 0..dimension {
        let mut row: Vec<f64> = Vec::with_capacity(row_index.saturating_add(1));
        for column in 0..row_index {
            let earlier = rows.get(column).ok_or(McError::Internal {
                what: "a Cholesky row is missing",
            })?;
            let mut inner = 0.0;
            for (left, right) in row.iter().zip(earlier.iter()) {
                inner += left * right;
            }
            let reduced = entry(covariance, dimension, row_index, column) - inner;
            let pivot = earlier.get(column).copied().unwrap_or(f64::NAN);
            if pivot == 0.0 {
                if reduced.abs() > column_bound {
                    return Err(not_psd);
                }
                row.push(0.0);
            } else {
                row.push(reduced / pivot);
            }
        }
        let mut squares = 0.0;
        for value in &row {
            squares += value * value;
        }
        let remaining = entry(covariance, dimension, row_index, row_index) - squares;
        if remaining > tolerance {
            row.push(remaining.sqrt());
        } else if remaining >= -tolerance {
            row.push(0.0);
        } else {
            return Err(not_psd);
        }
        rows.push(row);
    }
    Ok(rows)
}

impl JointSampler {
    pub(crate) fn new(
        symbols: &[String],
        means: &[f64],
        covariance: &[f64],
    ) -> Result<JointSampler, McError> {
        let dimension = symbols.len();
        if means.len() != dimension {
            return Err(McError::InvalidCovariance {
                reason: "the number of expectations differs from the number of symbols",
            });
        }
        if let Some(position) = means.iter().position(|mean| !mean.is_finite()) {
            let symbol = symbols.get(position).map_or("", String::as_str);
            return Err(invalid(symbol, "the mean is not finite"));
        }
        let factor_rows = cholesky_semidefinite(covariance, dimension)?;
        Ok(JointSampler {
            means: means.to_vec(),
            factor_rows,
        })
    }

    pub(crate) fn dimension(&self) -> usize {
        self.means.len()
    }

    /// The work of one draw of the n deviates, in the units of
    /// [`super::cost`]: n normal deviates and the n(n + 1)/2 products of the
    /// triangular factor.
    pub(crate) fn cost(&self) -> u64 {
        let n = u64::try_from(self.dimension()).unwrap_or(u64::MAX);
        let products = n.saturating_mul(n.saturating_add(1)) / 2;
        super::cost::draw(super::cost::Draw::Normal)
            .saturating_mul(n)
            .saturating_add(products.saturating_mul(super::cost::FACTOR_PRODUCT))
    }

    /// Draws n normal deviates z (one uniform each) into `z`, then writes
    /// `mean + L z` into `out`.
    pub(crate) fn sample(&self, stream: &mut Stream, z: &mut Vec<f64>, out: &mut Vec<f64>) {
        z.clear();
        for _ in 0..self.dimension() {
            z.push(standard_normal_quantile(stream.uniform()));
        }
        out.clear();
        for (mean, row) in self.means.iter().zip(self.factor_rows.iter()) {
            let mut combination = 0.0;
            for (factor, deviate) in row.iter().zip(z.iter()) {
                combination += factor * deviate;
            }
            out.push(mean + combination);
        }
    }
}

#[cfg(test)]
mod tests;
