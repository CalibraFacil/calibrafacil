//! The coverage probability as an exact rational.
//!
//! JCGM 101:2008 7.7.2 takes q = pM when pM is an integer and the integer part
//! of pM + 1/2 otherwise, and 7.9.4 b) takes J = the smallest integer not
//! below 100/(1 - p). Both are decisions about integers; evaluated on a binary64
//! p they flip on the rounding error of the product (0.95 * 10 is not exactly
//! 9.5), so p is held as the decimal the request wrote, num/den, and both
//! rules run in integer arithmetic.

use crate::binary64;

use super::error::McError;

const MAX_DECIMAL_PLACES: u32 = 15;

/// 0 < numerator / denominator < 1, exactly.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Probability {
    numerator: u64,
    denominator: u64,
}

fn pow10_u64(places: u32) -> Option<u64> {
    10u64.checked_pow(places)
}

impl Probability {
    /// `numerator / denominator`, which must lie strictly between 0 and 1.
    pub fn new(numerator: u64, denominator: u64) -> Result<Probability, McError> {
        if numerator == 0 || numerator >= denominator {
            return Err(McError::InvalidOptions {
                reason: "the coverage probability must lie strictly between 0 and 1",
            });
        }
        Ok(Probability {
            numerator,
            denominator,
        })
    }

    /// The decimal with the fewest places that reads back as `p`: 0.95 is
    /// 95/100, 0.9545 is 9545/10000. A request carries its probability as
    /// text (`"0.9545"` is 9545/10000); a caller that only has the double
    /// recovers the text it came from here, up to 15 decimal places.
    pub fn from_decimal_f64(p: f64) -> Result<Probability, McError> {
        let invalid = McError::InvalidOptions {
            reason: "the coverage probability is not a decimal fraction strictly between 0 and 1",
        };
        if !(p > 0.0 && p < 1.0) {
            return Err(invalid);
        }
        for places in 0..=MAX_DECIMAL_PLACES {
            let Some(scale) = pow10_u64(places) else {
                break;
            };
            let scale_f64 = binary64::u64_to_f64(scale);
            let Some(numerator) =
                binary64::f64_to_u64_exact(binary64::round_half_up(p * scale_f64))
            else {
                continue;
            };
            if numerator == 0 || numerator >= scale {
                continue;
            }
            if binary64::u64_to_f64(numerator) / scale_f64 == p {
                return Probability::new(numerator, scale);
            }
        }
        Err(invalid)
    }

    #[must_use]
    pub const fn numerator(self) -> u64 {
        self.numerator
    }

    #[must_use]
    pub const fn denominator(self) -> u64 {
        self.denominator
    }

    /// The probability as a double: the correctly rounded quotient (exact
    /// operands whenever the numerator is below 2^53).
    #[must_use]
    pub fn as_f64(self) -> f64 {
        binary64::u64_to_f64(self.numerator) / binary64::u64_to_f64(self.denominator)
    }

    /// q of 7.7.2 for `trials` = M values: pM if an integer, else the integer
    /// part of pM + 1/2; that is floor(pM + 1/2) in every case, computed
    /// exactly as floor((2 num M + den) / (2 den)).
    #[must_use]
    pub fn coverage_count(self, trials: u64) -> Option<u64> {
        let numerator = u128::from(self.numerator);
        let denominator = u128::from(self.denominator);
        let scaled = numerator
            .checked_mul(u128::from(trials))?
            .checked_mul(2)?
            .checked_add(denominator)?;
        let quotient = scaled.checked_div(denominator.checked_mul(2)?)?;
        u64::try_from(quotient).ok()
    }

    /// J of 7.9.4 b): the smallest integer not below 100 / (1 - p).
    #[must_use]
    pub fn hundred_over_complement(self) -> Option<u64> {
        let complement = u128::from(self.denominator.checked_sub(self.numerator)?);
        let scaled = u128::from(self.denominator).checked_mul(100)?;
        let quotient = scaled.checked_add(complement.checked_sub(1)?)?;
        let ceiling = quotient.checked_div(complement)?;
        u64::try_from(ceiling).ok()
    }
}

#[cfg(test)]
mod tests;
