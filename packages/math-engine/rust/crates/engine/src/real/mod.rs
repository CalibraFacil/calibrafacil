//! The numbers of the 1.0 engine (SPEC.md, sections 1, 2, 3, 10 and 12):
//! exact values, RN34 and its text, and the correctly rounded functions.
//!
//! # Layers
//!
//! - [`work`]: the work budget of one calculation, passed by `&mut` to every
//!   operation, and its cost model.
//! - [`exact`]: [`Exact`], the reduced rational every value is.
//! - [`parse`]: number text and JSON number tokens to [`Exact`].
//! - [`rn34`]: rounding to 34 significant digits and the decimal text.
//! - [`ball`], [`consts`], [`kernel`]: rigorous enclosures on fixed point,
//!   the constants and the elementary functions on them.
//! - [`ziv`]: the loop that turns an enclosure into a decided rounding.
//! - [`functions`]: the functions of SPEC 2.2 on exact arguments.
//!
//! Nothing in this module uses a float, a global, a thread-local, `unsafe`,
//! or a dependency beyond the standard library and `numeric::bigint`.
//!
//! # Validation
//!
//! - `tests/oracle.rs`: the committed tables (`tables/*.tsv`, about 300 rows
//!   per function, the hardest cases found among them) in every `cargo
//!   test`, and the full sweeps of `oracle/real_sweep.py` (10^5 arguments per
//!   function and 10^5 rationals for RN34 and its text, references from
//!   mpmath at adaptive precision and Python's `decimal`) behind `--ignored`.
//! - `tests/properties.rs`: monotonicity, parity, `exp`/`log` and `sqrt`
//!   round trips, `sin² + cos²` and `asin + acos`, each within the bound
//!   correct rounding implies; the stored constants against their series.
//! - `tests/units.rs`: RN34 and text at their edges, the grammars and
//!   limits, exact arithmetic, and the work budget.

pub mod ball;
pub mod consts;
pub mod error;
pub mod exact;
pub mod functions;
pub mod int;
pub mod kernel;
pub mod parse;
pub mod rn34;
pub mod root;
pub mod work;
pub mod ziv;

#[cfg(test)]
mod tests;

pub use error::{Fail, Function, NumberLimit, RealError, Step};
pub use exact::{Exact, MAX_EXACT_BITS};
pub(crate) use functions::sqrt_rn34;
pub use functions::{Evaluation, acos, asin, atan, cos, exp, log, log10, pi, pow, sin, sqrt, tan};
pub use parse::{NumberLimits, parse_decimal, parse_json_number};
pub use rn34::{Decimal34, round_exact, to_text};
pub use work::{CachedFactor, DEFAULT_WORK_LIMIT, Work};
