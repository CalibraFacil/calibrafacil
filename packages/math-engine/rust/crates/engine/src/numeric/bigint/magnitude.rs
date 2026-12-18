//! The magnitude a [`super::BigInt`] holds: up to two limbs in place, more
//! on the heap. Most exact values of a calculation are small (a reading, a
//! count, a power of ten), and a value in place costs no allocation to build,
//! copy or drop.

use std::hash::{Hash, Hasher};

use super::limb::{Limb, Wide, high_limb, low_limb, wide};
use super::natural;

/// A normalised magnitude: `Small` for at most two limbs (the limbs past
/// `length` zero), `Large` for more. [`Magnitude::from_vec`] and
/// [`Magnitude::from_wide`] are the only constructors and choose the form,
/// so each value has one.
#[derive(Clone)]
pub(super) enum Magnitude {
    Small { length: u8, limbs: [Limb; 2] },
    Large(Vec<Limb>),
}

impl Magnitude {
    /// Zero.
    pub(super) const ZERO: Magnitude = Magnitude::Small {
        length: 0,
        limbs: [0, 0],
    };

    /// The magnitude of `limbs`, which need not be normalised.
    pub(super) fn from_vec(mut limbs: Vec<Limb>) -> Magnitude {
        natural::trim(&mut limbs);
        match *limbs.as_slice() {
            [] => Magnitude::ZERO,
            [low] => Magnitude::Small {
                length: 1,
                limbs: [low, 0],
            },
            [low, high] => Magnitude::Small {
                length: 2,
                limbs: [low, high],
            },
            _ => Magnitude::Large(limbs),
        }
    }

    /// The magnitude of a double-width integer.
    pub(super) fn from_wide(value: Wide) -> Magnitude {
        let (low, high) = (low_limb(value), high_limb(value));
        let length = if high != 0 {
            2
        } else if low != 0 {
            1
        } else {
            0
        };
        Magnitude::Small {
            length,
            limbs: [low, high],
        }
    }

    /// The limbs, least significant first, without leading zeros.
    pub(super) fn as_slice(&self) -> &[Limb] {
        match self {
            Magnitude::Small { length, limbs } => {
                limbs.get(..usize::from(*length)).unwrap_or_default()
            }
            Magnitude::Large(limbs) => limbs,
        }
    }

    /// The value as one double-width integer, when it has at most two limbs.
    pub(super) fn to_wide(&self) -> Option<Wide> {
        match self {
            Magnitude::Small {
                limbs: [low, high], ..
            } => Some(wide(*high, *low)),
            Magnitude::Large(_) => None,
        }
    }

    /// Whether the value is zero.
    pub(super) fn is_zero(&self) -> bool {
        matches!(self, Magnitude::Small { length: 0, .. })
    }
}

impl PartialEq for Magnitude {
    fn eq(&self, other: &Magnitude) -> bool {
        self.as_slice() == other.as_slice()
    }
}

impl Eq for Magnitude {}

impl Hash for Magnitude {
    fn hash<H: Hasher>(&self, state: &mut H) {
        self.as_slice().hash(state);
    }
}

impl std::fmt::Debug for Magnitude {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.debug_list().entries(self.as_slice()).finish()
    }
}

impl Default for Magnitude {
    fn default() -> Magnitude {
        Magnitude::ZERO
    }
}
