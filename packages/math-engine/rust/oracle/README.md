# The oracle

An independent implementation of the engine's contract, version 1.2 (`../SPEC.md`, sections 2, 3, 4, 5 and 6) in Python: `fractions.Fraction` for exact values, `decimal` for rounding and text, `mpmath` for the irrational functions and `sympy` for the second-order derivatives. It shares nothing with the Rust sources: it was written from the specification and the standards alone. Where the specification does not determine a digit, the oracle decides, says so below, and the decision is a finding to settle in SPEC.md.

Run everything with `uv run --with mpmath --with sympy python …` (the system `python3` has neither package).

## Layout

| File | Role |
| --- | --- |
| `jsonread.py` | the strict JSON reader: paths of repeated members, byte offsets and reasons of syntax errors |
| `rn34.py` | RN34, text, exact cases, the rounded functions, the Student t and normal quantiles and CDF |
| `formula.py` | tokenizer, parser, evaluator, symbolic derivative rules, sympy conversion |
| `model.py` | sources, covariances, the GUM result, the second-order pair |
| `wire.py` | the PROTOCOL.md request reader (strict subset), the operations, the response writer |
| `oracle.py` | the command line: a request per line in, a response per line out |
| `make_functions.py`, `make_statistics.py`, `make_generated.py`, `make_formula_check.py`, `make_steps.py`, `build_published.py`, `make_sources.py` | write `cases/` and `expected/` |
| `selfcheck.py` | the self-checks; writes `expected/selfcheck.json` |
| `arb_reference.py` | the second, rigorous reference of the statistics sweeps: Arb (FLINT's ball arithmetic, through python-flint) checks every value `stats_sweep.py` decided with mpmath, decides what mpmath left undecided, and reports a disagreement between the two references as a failure; ν above 10⁶, where Arb's series take minutes, is left to mpmath |
| `make_conformance.py` | conformance data other projects published, as cases: Boost.Math's inverse error function data (400 normal quantiles to about 10⁻⁴³¹³, each decided by Arb around Boost's own value, which rounds to it in all 400) and the arguments of Intel's decimal library tests (99 `formula.evaluate` requests, answered by the oracle); their licences are in `conformance/` |
| `conformance/dectest.sh`, `conformance/dectest.py` | the General Decimal Arithmetic test cases (decTest 2.62), fetched and checked against their digest rather than committed (their notice names a copyright and no licence), run against the native driver: 2 780 cases at precision 34 directly and 3 869 retargeted operands of exp, ln, log10 and sqrt; the weekly workflow runs it |
| `regenerate.sh` | all of the above, about 4 minutes on 6 worker processes (`ORACLE_JOBS`, 6 by default: the generators and sweeps share the machine) |
| `cases/functions/*.jsonl`, `expected/functions/*.jsonl` | function tables as `formula.evaluate` requests (27 517 rows; `coverageFactor` as `statistics.coverageFactor`) |
| `cases/statistics/*.jsonl`, `expected/statistics/*.jsonl` | `studentTQuantile`, `studentTCdf`, `normalQuantile`, `welchSatterthwaite`, `typeA`, `typeB` (2 200 rows) |
| `cases/generated.jsonl`, `expected/generated.jsonl` | 3 000 generated `model.evaluate` requests, 191 edge cases (104 model, 87 raw) |
| `cases/published.jsonl`, `expected/published.jsonl` | 54 published worked examples as `model.evaluate` requests |
| `cases/published-tables.jsonl`, `expected/published-tables.jsonl` | GUM Table G.2 and EA-4/02 Table E.1 (195 cells) as `statistics.coverageFactor` |
| `cases/conformance/*.jsonl`, `expected/conformance/*.jsonl` | `boost-erf-inv` (400 `statistics.normalQuantile`) and `intel-bid128` (99 `formula.evaluate`), from `make_conformance.py`; `expected/conformance/boost-erf-inv-check.json` records Boost's agreement |
| `cases/formula-check.jsonl`, `expected/formula-check.jsonl` | 2 889 `formula.check` requests (2 847 accepted); the result body has `variables`, `nodeCount`, `depth`, `normalForm` and the nested `tree` (left out when `options.tree` is `false`) |
| `cases/steps.jsonl`, `expected/steps.jsonl` | 631 `formula.evaluateSteps` worksheets (600 generated of 1 to 40 steps, 25 edge cases, and 6 large ones: 300, 1 000 and 4 096 steps with dependency chains, 4 096 steps over 16 384 values, and one of 4 097 steps and one of 16 385 values that are refused) |
| `expected/published-checks.json` | the published number beside the oracle's, per check, with every explanation |
| `cases/sources.jsonl`, `expected/sources.jsonl` | 600 `model.evaluate` requests over the sources contract 1.2 added (a standard uncertainty by its variance; Type A by a stated standard deviation or variance, or a series averaged over other readings; trapezoidal; curvilinear trapezoid) beside the older ones, about a third with a quantity stated by its influences and a fifth with relationships, the second-order assessment on (its exact figures in `expected/sources-second-order-stability.jsonl`, which the engine's bounds test reads) |
| `cases/sources-ops.jsonl`, `expected/sources-ops.jsonl` | 155: `uncertainty.typeB` of the new kinds, `uncertainty.typeA` averaged over other readings, and 31 refusals of the new members and of the joint operation, one fault each |
| `cases/joint.jsonl`, `expected/joint.jsonl` | 302 `model.evaluateJoint` requests: 300 generated (2 to 5 measurands, some naming earlier ones, some over a stated result, about a third with relationships), GUM-6 10.5 and GUM H.2 (the exact sample covariances); the second-order assessment off (each measurand's is `model.evaluate`'s of its formula written out, which the engine's tests hold equal) |

Every line of `cases/` is a complete version-1 request (PROTOCOL.md) that can be sent to the engine unchanged. The matching line of `expected/` is `{"id", ["class", "hardness"], "ok", "result" | "error"}`: `result` is the response body in the protocol's field names with numbers as text, without fingerprints and diagnostics; `error` is `{code, path, params}`. About one number in six is written as a bare JSON number rather than text.

## Contract 1.2

The new sources are read as PROTOCOL 4.5 states them and given their variances by their own formulas (`model.read_quantity`): `s²/m`, `u²` or the variance, `a²(1 + β²)/6` and `a²/3 + d²/9`, with the kurtoses the second-order assessment needs computed independently of the engine's derivation: the trapezoid by adding the fourth cumulants of its two rectangular parts, the curvilinear trapezoid by integrating the moments of its random half-width (`kurtosis_of`). A quantity stated by its influences is written into the formula as `y + Σ c_i·(X_i − x_i)` (`model.linear_ast`, the terms summed from the left, where the engine sums them as a balanced tree: exact arithmetic makes the two equal). `model.evaluateJoint` (`wire.op_joint`) writes each measurand's earlier measurands into its tree, decides the relationships over the whole table, evaluates each measurand as `model.evaluate` over its own quantities, and forms the covariance of the results as `Σ_i Σ_j c_ki V_ij c_lj` from the exact sensitivities, checking its diagonal against each u_c², and each correlation as the sign of the covariance times the correctly rounded root of `u(y_k, y_l)²/(u²(y_k) u²(y_l))`.

**A difference found and left out of the cases.** The oracle applies the size limit of exact values (numerator and denominator below 2^16384) where its code calls `check_size`, which the Welch–Satterthwaite combination does not: for a model whose u_c² is above about 10^2466 the engine refuses (`ERR_RESULT_RANGE` at `input`, because ν_eff = (u_c²)²/… squares u_c² exactly) and the oracle answers. No case of 1.1 reached it; a joint case built with `exp` of a measurand of 5·10⁴ did. The generator now keeps the measurands below it; the engine's behaviour is the specification's (SPEC 10: every operation on exact values is held to the limit).

## Command line

`uv run --with mpmath --with sympy python oracle.py < cases/x.jsonl` answers each request line with `{"ok": true, "result": …}` or `{"ok": false, "error": {code, path, params}}`. The reader is a strict subset of PROTOCOL.md (no `allowNonSmoothWithExplicitSensitivities`: it is an unknown field): the number grammar of RFC 8259, unknown and repeated members, wrong types, ranges, symbols, relationships; it does not claim the exact "first error in document order" ranking for requests with several faults, and it implements `formula.check`, `formula.evaluate`, `formula.evaluateSteps`, `model.evaluate`, `uncertainty.typeA`, `uncertainty.typeB` and the five `statistics.*` operations (not `info` or Monte Carlo); `options.formulaLimits` is implemented (lowering accepted, raising or going below the minimum is `ERR_OUT_OF_RANGE`), and `options.tree` of `formula.check` (a boolean; `false` leaves `tree` out).

A quantity's members are read in document order. Its text members are checked (`unit`, `source`, `certificateId`, `calibrationDate` at most 256 bytes, `notes` at most 4 096) and its `metadata` is a flat object of at most 32 entries whose values are strings of at most 4 096 bytes, booleans or `null`: a number is `ERR_WRONG_TYPE` (`expected` `metadata value`, `found` `number`), so that no response holds a JSON number. They are carried to the budget entry as the request gave them, `metadata` when it has an entry. `ERR_UNKNOWN_IDENTIFIER` lists every name of the formula that is not known (`identifiers`, UTF-16 order) beside the first (`identifier`), in `formula.check`, `formula.evaluate`, worksheets and models. A calculation error of a Type A series (its mean or variance beyond the size limit) is at its `observations` field (`input.quantities.<q>.uncertainty.observations`, `input.observations` for `uncertainty.typeA`); a fault of one token of the series (a wrong type, a number that is not one) stays at that element, where the reader finds it. In a model, a relationship's symbol that names no quantity is found where `input` ends: after every check of the entries and after a missing `coverageProbability`/`coverageFactor` (`ERR_MISSING_ONE_OF` at `input`), PROTOCOL 2.2 rule 3.

A model result carries `value`, `combinedVariance` (exact u_c², SPEC 2.3 text rule), `combinedStandardUncertainty`, `effectiveDegreesOfFreedom` (`Infinity` when infinite), `coverageFactor`, `coverageProbability` (absent when k is fixed), `coverageDegreesOfFreedom` (the degrees of freedom k was taken at under the request's `degreesOfFreedomRule`: the reported ν_eff truncated to the next lower integer, refused below 1 as `ERR_DEGREES_OF_FREEDOM_BELOW_ONE`, or the reported ν_eff itself; absent when k is fixed), `expandedUncertainty`, `budget` (symbol order; `symbol`, `kind`, `estimate`, `variance`, `standardUncertainty`, `degreesOfFreedom` (`Infinity` when infinite), `sensitivity`, `contribution`, `share` (`null` for a zero u_c²)) and, for a model with no declared relationship and no non-smooth function, `secondOrder` `{estimateShift, variance, standardUncertainty, relativeIncrease}` to 6 significant digits, ties to even, from the exact values at the binary64-rounded inputs (no finer quantum; the exact figures are in the side file), the last two `null` when u₂² < 0 (and `relativeIncrease` when u_c = 0), absent when a relationship is declared. Infinite degrees of freedom are the text `Infinity` in requests as well (any quantity, any term of `welchSatterthwaite`, and `statistics.coverageFactor`, `studentTQuantile`, `studentTCdf`, where it means the normal distribution). Texts follow SPEC 2.3 (integers of up to 34 digits in full). When one rectangular, triangular or U-shaped contribution dominates (no declared relationship, u_c² > 0, the rest of u_c² at most 9/100 of it: EA-4/02 M:2022 S9.14), the expected result also carries `dominantNonNormalContribution`, the parameters the engine's `DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION` must have (`quantity`, `distribution`, `share`, `ratio` and, with a coverage probability, `coverageFactor`, which the oracle derives from each distribution function, `rn34.bounded_coverage_factor`); `e2e_compare.py` holds the engine's diagnostic to it and leaves every other diagnostic out.

The generators state the rule wherever a coverage probability is: the generated models alternate `truncated` (even index) and `fractional` (odd), the function table of `coverageFactor` is `fractional` (the quantile at the real ν), the published examples and tables `truncated` (the rule EA-4/02 E2 c), GUM H.1.6 and JCGM 101 Table 11 follow; GUM H.2, whose ν_eff is below 1 and which states no coverage factor, `fractional`), and every raw line written for contract 1.0 gets `fractional`, what 1.0 did.

**Refused edge cases carry exactly one fault**, so the expected code is unambiguous; the oracle does not rank several faults of one request by document order. A model row of `expected/generated.jsonl` carries `"borderline": true` when the smallest eigenvalue of its matrix of correlations lies within 1e-33 of −1e-30 (none does; generated cases with an eigenvalue in (−1e-28, −1e-32) are not generated at all).

## Rounding

`rn34.py` evaluates each function with mpmath, twice (at p and p + 96 bits), and accepts a result only when the interval `value ± 4096 · max(|a − b|, 2^-p |value|)` rounds to one 34-digit decimal; otherwise p doubles (cap 65 536 bits, then `ERR_ROUNDING_UNDECIDED`). The argument is converted at a precision raised by its size. Near 1, `log` uses `log1p` of the exact difference; `asin` and `acos` near ±1 use the half-angle identity on the exact `1 − |x|`. The coverage factor solves `P(|T| > k) = 1 − p` by Newton iteration on `ln` of the tail (`betainc`, or for ν ≥ 2000 a hand-written series for k² < ν/2) and then certifies the 34th digit by a bracket test: the tail at the two half-ulp neighbours of the candidate must lie on the right sides of `1 − p` by more than 64 times the numerical noise measured between two precisions. The normal quantile is the same with `erfc`.

Exact cases are detected before any approximation (square roots of perfect rational squares, `x^(p/q)` for perfect q-th powers by integer roots, `log10(10^n)`, the zero/one values listed in SPEC 2.2).

## Size limits

An exact value has numerator and denominator below 2^16384, checked after every operation including integer powers (decided from the bit lengths before the power is computed). A rounded result has its leading digit between 10^-4800 and 10^4800, else `ERR_RESULT_RANGE` (`exp(13218)` is refused, `exp(11000)` is not); sin, cos and tan have no argument limit (`sin(1e4000)` is computed). Exact cases that are rational (`sqrt(1/9)`) are subject to the size limit only. The range of `x ^ y` is decided from the result's decimal exponent (computed with `log1p` at a precision raised by the operands; only a result certainly beyond ±4802 digits is refused without computing it); `exp` uses the rigorous bound |x|·0.4343 > 4900. A coverage factor or CDF value outside the range is `ERR_RESULT_RANGE` too. A half-width from limits, or a variance, that cannot be held as an exact value is `ERR_RESULT_RANGE`. An exact rational result of `x ^ (p/q)` (a perfect q-th power) is subject to the size limit only: `1e100 ^ 48.1` is `1E+4810`.

## Derivatives: which quantity is rounded

`formula.py` differentiates symbolically with explicit rules per function (it does not use sympy for first order), builds a derivative tree that refers to the same rounded sub-values, and evaluates it with the same exact arithmetic. Once the rounded values are fixed everything else is exact rational arithmetic, so the only choice is which rounded values enter. The oracle's choice (R = RN34, u′ exact):

| f | f′ | rounded quantities |
| --- | --- | --- |
| `+ − * /`, integer power `x^n` | product, quotient, `n x^(n-1) x′` | none |
| `sqrt(u)` | `u′ / (2 · sqrt(u))` | `sqrt(u)` (the node's own value) |
| `exp(u)` | `exp(u) · u′` | `exp(u)` |
| `log(u)` | `u′ / u` | none |
| `log10(u)` | `u′ / (u · ln 10)` | `ln 10` |
| `sin(u)` | `cos(u) · u′` | `cos(u)` |
| `cos(u)` | `−sin(u) · u′` | `sin(u)` |
| `tan(u)` | `(1 + tan(u)²) · u′` | `tan(u)` (the node's own value) |
| `asin(u)` | `u′ / sqrt(1 − u²)` | `sqrt(1 − u²)` |
| `acos(u)` | `−u′ / sqrt(1 − u²)` | `sqrt(1 − u²)` |
| `atan(u)` | `u′ / (1 + u²)` | none |
| `x^y`, y not an integer | `v (y′ ln x + y x′ / x)`, v the rounded power | `v`, and `ln x` when `y′ ≠ 0` |
| `x^y`, y an integer, `y′ ≠ 0` | `y x^(y-1) x′ + x^y ln x · y′` | `ln x` |
| `pi()` | 0 | `pi` |

Where the specification does not determine the digits: `tan` (`1 + tan²` or `1 / cos²`, which round differently), `log10` (`ln 10` rounded then divided, or `1/ln 10` rounded, or the whole `1/(u ln 10)` rounded), `x^y` (the node's rounded power `v` or a second rounded power `x^(y−1)`), `asin/acos` (the rounded root of `1 − u²`, or the root of the rounded `1 − u²`: the same, since `1 − u²` is exact), and `sin/cos` (a second rounded function at the same argument). Each is a different 34th digit of a sensitivity.

At 130 digits instead of 34 (`rn34.configure(130)`) the derivative trees agree with sympy's symbolic derivatives to 3.3e-97 on 800 generated models, so the rules are mathematically right; at 34 digits the two differ on ill-conditioned chains (for instance `sin(acos(·))` near 1, where the sensitivity is 1e-101), because the rounded intermediate values are what the specification asks for.

The table is the normative one of SPEC 4.2, groupings included: product u′v + uv′; quotient (u′ − q·v′)/v with q the quotient; `n·u^(n−1)·u′`; for `u ^ v` with v an integer and v′ ≠ 0, `n·u^(n−1)·u′ + u^n·RN34(ln u)·v′` (u > 0 needed); for non-integer v, `RN34(u^v)·(v·u′/u + RN34(ln u)·v′)`. Every operation of the derivative is checked against the 2^16384 size limit, so a grouping that overflows refuses the model like the engine does. A term whose factor u′ is exactly zero at run time is not evaluated (`acos(0*x+1)`, `log(0*y+2)`, `(0*x)^0.5` are fine). `u ^ v` with v an integer at the estimate, v′ ≠ 0 and u ≤ 0 is `ERR_DERIVATIVE_UNDEFINED` (function `pow`) for the quantities of v only; the others keep their term. A rule that divides by zero (`sqrt` at 0, `asin`/`acos` at ±1, a power at a zero base other than the "0 for a constant v above 1" case) is `ERR_DERIVATIVE_UNDEFINED` with the function and the quantity, quantities taken in budget (UTF-16) order; a value error always comes first.

Explicit sensitivities (SPEC 4.2): one on any quantity replaces the computed coefficient; a quantity whose symbol appears anywhere inside the arguments of `abs`, `floor`, `ceil`, `round`, `min`, `max`, `if_zero` (all three arguments, taken or not) or `student_t_inverse_2t` and has none is `ERR_NON_DIFFERENTIABLE_MODEL`; a quantity the formula does not use and has none is `ERR_UNUSED_QUANTITY`.

## The GUM result

u_c² = Σ c_i c_j V_ij exact; u_c = RN34(√u_c²); ν_eff = (u_c²)² / D with D = Σ_i (c_i (Vc)_i)² / ν_i + Σ_{i<j} V_ij² c_i² c_j² / (2 ν_i ν_j) (SPEC 4.3's relation with v_i = c_i² u_i² and w_ij = c_i c_j u(x_i, x_j); the program computes it in two groupings, the grouped form and the expanded form of the SPEC, and asserts that they agree in every case). A model states exactly one of `coverageProbability` and `coverageFactor` (neither or both is a refusal; a fixed factor is used as given). The coverage factor uses RN34(ν_eff) as the degrees of freedom; U = RN34(k · u_c). The budget's `contribution` is c_i (Vc)_i and `share` is `contribution / u_c²`.

## Second order

The assessment emulates SPEC 6's binary64 evaluation honestly but does not run binary64: estimates and standard uncertainties are rounded to binary64 first (`float`, correctly rounded), the second-order terms are computed exactly (sympy and mpmath) at those rounded inputs, and u₂² is the exact u_c² of 4.3 plus those terms. It is made for a model with no declared relationship. Quantities with an explicit sensitivity, quantities inside the arguments of a non-smooth function and quantities of zero variance are constants of the assessment (non-smooth calls are evaluated exactly at the rounded estimates) and enter u_c² with their first-order variance only. The diagonal term uses each input's kurtosis κ: `¼(κ−1) f_ii² + (κ/3) f_i f_iii` times u⁴; κ is 3 for a standard or normal source, 9/5 rectangular, 12/5 triangular, 3/2 U-shaped, 3 + 6/(ν − 4) for a standard, normal or Type A source with finite ν above 4 (a bounded source keeps its own κ whatever ν it states), 3 for a custom divisor and for a standard, normal or Type A source with ν ≤ 4.

The working precision is raised (60, 120, 240, 480, 960 digits) until two successive precisions agree to 30 significant digits in the estimate shift and in the sum of second-order terms, so the figures are exact to 30 digits even under catastrophic cancellation; a figure that is zero to within the working precision of its own terms is written `0`. `relativeIncrease` is computed as (u₂² − u_c²)/(u_c (u₂ + u_c)), which does not cancel.

The **result body** carries `estimateShift`, `variance` (u₂²), `standardUncertainty` (`null` when u₂² < 0) and `relativeIncrease` (u₂/u_c − 1; `null` when u_c = 0 or u₂² < 0) by the plain rule: 6 significant digits, ties to even, from the exact values, no quantum. The engine's own text is finer-grained by its rounding-error bound, so its figures are to be compared with the exact ones, not with this text.

**Side files** (one line per assessment; every model with a `secondOrder` has a line): `expected/second-order-stability.jsonl` for the generated and edge cases and `expected/published-second-order-stability.jsonl` for the published ones, `{id, binary64Stable, precisionRefusal, exact30}`:

- `exact30`: `estimateShift`, `variance`, `standardUncertainty`, `relativeIncrease`, `varianceIncrement` (u₂² − u_c²) and `combinedVariance` (the exact u_c² used, SPEC 2.3 text), the first five to 30 significant digits.
- `binary64Stable` (informational): the four 6-digit figures are unchanged when every input moves by one unit in the last place of its binary64 value: all up, all down, estimates up and uncertainties down and the reverse, and for each quantity separately in the same four ways.
- `precisionRefusal` (informational): an emulation of PROTOCOL 7's check. y₆₄ and the first-order terms g₆₄ = f_i·u_i are computed by forward-mode differentiation in Python floats, with the operation order of the formula tree and the derivative rules of SPEC 4.2; G = max|g_i|, S = max(|y|, G); true when |y₆₄ − y| > 1e-9·S or max|g₆₄ − g| > 1e-9·G, with exact zero required where S or G is zero. `math.sin` and the engine's own functions differ in the last bit, far below the threshold.

**Refusal rules of the engine** (SPEC 6 as built): beside the exact check of y and the first-order terms it refuses when a rounding-error bound is not finite, when the ratio's bound is above 1e-6 (relative where the ratio is above 1), when the shift's bound is above a thousandth of max(u_c, √|u₂²|), or when the sign of u₂² is undecided. The oracle emulates only the first, `precisionRefusal`; the others depend on the engine's own error bounds, and `binary64Stable` is the informational proxy. Where the exact figures say the shift or the ratio is far below its binary64 resolution, a refusal or a coarser text from the engine is correct.

The side-file identities `variance = combinedVariance + varianceIncrement` (30 digits), `standardUncertainty² = variance` and `(1 + relativeIncrease)²·combinedVariance = variance` (29 digits) are asserted by the self-check on every assessment.

Of the 2 071 generated assessments, 27 are not binary64-stable, 14 are refused by the emulation, 33 are one or the other (with the 45 edge cases that have one, 2 116 assessments: 27, 15 and 34). Of the 43 published ones, 1 is unstable and none is refused.

`precisionRefusal` still emulates only check 1 of PROTOCOL 7. The engine's `DIAG_SECOND_ORDER_UNAVAILABLE` now also says `precision` for a u_c that is not zero whose binary64 image or square is zero or subnormal, and `overflow` for a literal, a value or a derivative that is not a finite binary64 number (PROTOCOL 7); the flag does not emulate either, nor the bounds of check 2, so an engine refusal where the flag is false is expected and is counted in the refusal class of `e2e_compare.py`. On this corpus the engine refuses 34 assessments (30 `precision`, 4 `overflow`), the same 34 as before the security round.

## Self-checks (`expected/selfcheck.json`)

- `sqrt`, `exp`, `ln`, `log10`: 100 002 arguments each (text compared after the integer rule of SPEC 2.3) (1 to 34 digits, magnitudes 1e-60 to 1e60 and arguments within 1e-40 of 1) against Python `decimal`: **0 disagreements** on every function. No disagreement between mpmath and `decimal` was found.
- Coverage factor: GUM Table G.2, 168 cells, 167 reproduced to the printed digits (the 99.73 % column at ν = 1 needs p = erf(3/√2), see below); the closed forms at ν = 1 (`tan(πp/2)`) and ν = 2 (`p √(2/(1−p²))`) on 300 random p each agree to 33 digits; EA-4/02 Table E.1, 27 cells, all reproduced; the Student t CDF agrees with its closed forms at ν = 1 and 2 (400 values) and with the quantile (round trip to 1e-30, 100 values); the series and `betainc` routes agree to 1e-85 for 2000 ≤ ν ≤ 400 000.
- The two forms of ν_eff (SPEC 4.3: the four-sum form and Σ g_i²/ν_i + ½ Σ w_ij²/(ν_i ν_j)) are computed for every generated model and are equal on all 3 001 (exact fractions).
- Five small rational models, `u_c²` and `ν_eff` exact fractions equal to a hand-written textbook formula (G.2b; for the correlated case Castrup's expanded form with ρ):

| Model | Inputs | u_c² | ν_eff |
| --- | --- | --- | --- |
| `a + b` | u = 0.3 (ν ∞), u = 0.4 (ν 10) | 1/4 | 3125/128 = 24.4140625 |
| `x1 * x2` | (2, u 0.1, ν 5), (3, u 0.2, ν 7) | 1/4 | 21875/1847 |
| `x1 / x2^2` | (6, rectangular 0.3, ν 4), (2, triangular 0.1, ν 12) | 9/1600 | 108/7 |
| `x1 - x2`, r = 0.5 | u = 0.1 (ν 4), u = 0.1 (ν 6) | 1/100 | 64/7 |
| `2 x1 + 3 x2 + x3` | Type A of 1.1, 0.9, 1.2, 1.0; U 0.5 / k 2 (ν 8); custom 0.6 / 2 (ν 20) | 803/1200 | 77377080/6920359 |

## Published examples (`expected/published-checks.json`)

54 cases, 486 checks (291 of them model results and 195 table cells): 456 reproduce the printed digits, 30 differ and each carries its explanation. Sources and pages are in the file; in short:

- GUM H.1 (first order with the sub-models of d and θ, and the second-order terms), H.2 (all three outputs, three ways: published rounded r, exact sample covariances, no correlation, and approach 2 from the unrounded and the printed per-set values), H.3 (least squares computed exactly from Table H.6: y₁, y₂, the predicted correction at 30 °C with the correlation and with t₀ = t̄), H.4 (both approaches, from the raw counts of Table H.7 with the decay corrections computed by the oracle), H.5 (both variance estimates), H.6. H.5 is not a model in the scalar sense; only the two variances it ends with are reproduced.
- JCGM 101:2008 clause 9: Tables 2, 3, 4 (additive), 6 (mass calibration, GUF1 and GUF2), 8 and 9 (comparison loss, uncorrelated and r = 0.9), 11 (gauge block); with GUM-5:2026 Table 16.1 for the corrected G2 estimate (y₂ = 50, 150, 2550 · 10⁻⁶, with the interval centred on y₂), beside JCGM 101's G2 interval centred on y.
- EA-4/02 M:2022: S2 to S7, S9 to S13 (the document has no S8), inputs and published values taken from `packages/math-engine/src/gum/ea-4-02-examples.spec.ts` and spot-checked against the document's text, and Table E.1.

The 30 differences, by cause:

1. The standard rounds an intermediate value (GUM H.1 `U`, JCGM 101 Table 11 intervals, H.2 with two-decimal r, H.2 per-set rows printed to two decimals, H.4 `A_x` from the rounded ratio 3,167, JCGM 101 Table 6 GUF2 interval from the printed u = 0,0750, GUM-5 Table 16.1 intervals from the printed u, EA-4/02 S2 `u_c` and `U`).
2. The standard truncates ν_eff before the table lookup (EA-4/02 S12 `k` 2,28 against 2,273; GUM H.1 and JCGM 101 Table 11, k 2,92 against 2,90): the specification keeps the real ν_eff.
3. Printed inconsistencies in the document (EA-4/02 S6 `u_c` 0,016 23 against 0,01618, S7 `u(LS)`, `u_c` and `U` including the misprinted contribution of Lib, S13 `d_X`, `u_c` and `U`; GUM Table G.2 prints 1,70 for t₉₀(35) = 1,6896; GUM Table H.3 prints approach 2's s(X) = 0,295 where Equation (16) with the exact covariances gives 0,2956).
4. GUM H.3: the GUM says ν = n − 2 = 9 because y₁ and y₂ come from one s². The generalized Welch–Satterthwaite relation of SPEC 4.3 gives 3,20 for the correlated form (k = 3,07 instead of 2,26) and 10,24 for the uncorrelated form (the classical G.2b with two components of 9 degrees of freedom).

Table G.2: the columns marked a) (68,27, 95,45, 99,73 %) are the coverages of k = 1, 2, 3 for a normal variable, so the oracle uses p = erf(k/√2); with p = 0,9973 exactly the cell ν = 1 would be 235,78 against the printed 235,80 (a 2e-7 difference in p moves k by 0,02 there).

## Generated cases

3 000 `model.evaluate` requests from a seeded generator (`SEED = 20261217`, case i uses `Random("SEED-i")`), all accepted, plus 191 edge cases (80 results, 111 refusals; 104 model requests and 87 raw lines: those of contract 1.0 and, for 1.1, the rule (each refusal: missing, unknown, beside a fixed factor in either order, alone; below one degree of freedom) and the dominant contribution (each shape, at and just beyond the threshold, with a fixed k, and not reported with a relationship, a custom divisor or a dominant normal source); among them one request per JSON syntax reason, and the rules of the security round: metadata values that are numbers or objects, too many entries, too long, text members too long or not text, metadata carried to the budget, a Type A series beyond the size limit in a model and in `uncertainty.typeA` and a fault of one of its elements, a missing coverage member before a relationship's unknown symbol, several unknown names, a Type A source with its default degrees of freedom written out and left out):

- 1 to 8 quantities (284, 616, 575, 492, 263, 246, 275, 249 models for N = 1 … 8);
- source kinds over 11 917 quantities: Type A 2 468, standard 2 336, U-shaped 1 581, rectangular 1 575 (some from limits), triangular 1 520, normal 1 255, custom 1 182;
- degrees of freedom stated on 2 138 quantities (1 401 integer, 737 non-integer from 0.6 to 120.75); the others are n − 1 or infinite, which makes ν_eff infinite on many models; `"Infinity"` is stated on about 15 % of the quantities, Type A ones included;
- 730 models with correlation coefficients, 536 with covariances (some with both), 893 with an explicit coverage factor, the rest with a coverage probability; every model states exactly one;
- estimates of 1 to 31 digits; about one number in six as a bare JSON number;
- 815 formulas with irrational functions (`sqrt exp log log10 sin cos tan asin acos atan pi() x^0.5 x^(1/3) …`), the others rational; 63 with non-smooth functions and explicit sensitivities, and some smooth models with an explicit sensitivity or an unused quantity that has one; formulas are printed with minimal or full parentheses and the parse is checked against the generating tree;
- `secondOrder` present on 2 071 models.

The edge cases (some as raw request lines): coverage given twice or not at all, zero combined uncertainty, zero-variance inputs, ν_eff below 1 and at 1e21, ν = 1 and 2, r = ±1, a singular positive semidefinite matrix and a non-positive-semidefinite one, every domain error, `0^0`, `0^-2`, exact roots, exponent from a quantity, `sqrt(2)^2 − 2`, `if_zero` laziness, round half, `pi` as a quantity name, unknown/duplicate fields, 30-digit estimates, parser corner cases (`2^3^2`, `-2^2`, `1.e1`, `.5E+1`).

## Function tables

Per function (`sqrt exp log log10 sin cos tan asin acos atan pow`): about 2 000 random arguments (1 to 34 digits, wide magnitudes), 200 hard cases whose digits after the 34th sit within 10⁻⁶ … 10⁻⁴⁶ of an exact midpoint ("hard-midpoint": the argument is the inverse function at a 35-digit midpoint, rounded to 36 to 80 digits), 200 that sit next to a representable value ("hard-near-representable"), and exact, near-exact (within 10⁻²⁰ … 10⁻⁶⁰ of an exact case) and extreme arguments (`sin(1e300)`, `exp(±50000.1)`, `sqrt(1e1000)`, …). The `hardness` field in the case line is the number of digits beyond the 34th that agree with a rounding boundary (median 7 to 12, maximum 46 to 50, 28 for `pow`; `sqrt` also has exact ties, hardness 227, where round-half-even decides). `coverageFactor`: 437 rows (300 random, 120 hard, 17 exact or extreme, closed forms at ν = 1 and 2; ν from 0.0009 to 1e30 and 26 normal-quantile rows; p from 1e-12 to 1 − 1e-28; k up to 1.9e534).

## What remains open

SPEC.md and PROTOCOL.md agree on every shape the oracle writes, and the oracle follows them. Decisions the spec leaves to the implementation, taken here:

- Formula limits: a formula is read lazily, token by token; the first problem in reading order is the error. Node count and depth are checked when a node is built (post-order), node count first. The expression length is checked before anything else. `found` of an unexpected end is the empty string; an unexpected character is itself, an unexpected token its text.
- The refused edge cases carry one fault, except the cases named `limit-reading-order*` in `formula-check.jsonl`, which exist to pin the reading order.
- `ERR_DEPENDENCY_FAILED` names the first failed name in UTF-16 order; an unknown name (neither a value nor an earlier step) comes first, the first in UTF-16 order, here and in `formula.evaluate`, `formula.check` and `model.evaluate`. Error parameters and paths follow PROTOCOL 6 (`minimum`/`maximum`/`found` of an arity error; `fields` and `allowed` as lists; a combination error at `input`, a coverage error at the probability or factor it comes from, a statistics error at the input it computes from, a limits half-width at `…uncertainty.limits`).
- `ERR_JSON_SYNTAX`, PROTOCOL 6: reasons and byte offsets as in its table; the path is the member or element whose value holds the fault for a fault inside a value or where a value must start (`unterminated_string`, `control_character`, `invalid_escape`, `invalid_number`, `invalid_literal`, `unexpected_character`, and `unexpected_end` where a value must start or inside a string), the object or array for a fault between tokens (`expected_key`, `expected_colon`, `expected_comma_or_brace`, `expected_comma_or_bracket`, `unexpected_end` elsewhere). A number token is the longest prefix of the grammar: `01` reads `0` and faults at the `1`; `-`, `1.` and `1e` are `invalid_number` at the token's first byte. A request that has a wrong-typed value before a syntax or nesting fault reports the wrong type (the partial tree read so far is validated, and only faults at a token count; absences found at the end of an object do not); data after a complete value is `ERR_TRAILING_DATA` unless a token error comes first.
- `student_t_inverse_2t`: the argument named in a domain error is alpha when alpha is outside (0, 1), else ν.
- `ERR_COVARIANCE_NOT_PSD` names, for a leading block that fails, the quantity of the smallest such index in UTF-16 symbol order over the quantities (terms) of non-zero variance; the path is `input.relationships` (`input.correlations` for `welchSatterthwaite`).
- `ERR_DERIVATIVE_UNDEFINED` has the path of the quantity.
- A formula literal of more than `maxSignificantDigits` digits counts digits without leading zeros and with trailing ones.
- `halfWidth` and `limits` are one input; a u_c² that the rounding of the covariances makes negative is refused like an indefinite matrix.
- `formula.evaluateSteps`: the steps run in order over one context of exact values, up to 4 096 steps over 16 384 values (`ERR_COLLECTION_TOO_LARGE` at the first excess step, `input.steps[4096]`, or value, `input.values.<name>`). The work budget is left out (the oracle has none), so no step is ever `ERR_WORK_EXCEEDED`; the large worksheets are cheap formulas, far from the engine's budget. A formula is read first (its own error wins), then an unknown name gives `ERR_UNKNOWN_IDENTIFIER` with every unknown name (PROTOCOL 4.3.1: a missing name comes before a failed one), then a name of a failed step gives `ERR_DEPENDENCY_FAILED` (the first failed name in UTF-16 order). The error path is `input.steps[i].formula`; the result carries `code`, `path` and `params` (no message).
- Not implemented: `info`, Monte Carlo, diagnostics, fingerprints, the work budget, the ranking of several faults (beyond the members of a quantity read in document order and the end-of-`input` order of a missing coverage member before a relationship's unknown symbol).
