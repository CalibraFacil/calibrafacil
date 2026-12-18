# The oracle

An independent implementation of the 1.0 engine's contract (`../SPEC.md`, sections 2, 3, 4 and 6) in Python: `fractions.Fraction` for exact values, `decimal` for rounding and text, `mpmath` for the irrational functions and `sympy` for the second-order derivatives. It shares nothing with the Rust sources: it was written from the specification and the standards alone. Where the specification does not determine a digit, the oracle decides, says so below, and the decision is a finding to settle in SPEC.md.

Run everything with `uv run --with mpmath --with sympy python …` (the system `python3` has neither package).

## Layout

| File | Role |
| --- | --- |
| `rn34.py` | RN34, text, exact cases, the rounded functions, the Student t and normal quantiles and CDF |
| `formula.py` | tokenizer, parser, evaluator, symbolic derivative rules, sympy conversion |
| `model.py` | sources, covariances, the GUM result, the second-order pair |
| `wire.py` | the PROTOCOL.md request reader (strict subset), the operations, the response writer |
| `oracle.py` | the command line: a request per line in, a response per line out |
| `make_functions.py`, `make_statistics.py`, `make_generated.py`, `build_published.py` | write `cases/` and `expected/` |
| `selfcheck.py` | the self-checks; writes `expected/selfcheck.json` |
| `regenerate.sh` | all of the above, about 5.5 minutes on 16 cores |
| `cases/functions/*.jsonl`, `expected/functions/*.jsonl` | function tables as `formula.evaluate` requests (27 466 rows; `coverageFactor` as `statistics.coverageFactor`) |
| `cases/statistics/*.jsonl`, `expected/statistics/*.jsonl` | `studentTQuantile`, `studentTCdf`, `normalQuantile`, `welchSatterthwaite`, `typeA`, `typeB` (2 200 rows) |
| `cases/generated.jsonl`, `expected/generated.jsonl` | 3 000 generated `model.evaluate` requests, 105 edge cases (75 model, 30 raw) |
| `cases/published.jsonl`, `expected/published.jsonl` | 54 published worked examples as `model.evaluate` requests |
| `cases/published-tables.jsonl`, `expected/published-tables.jsonl` | GUM Table G.2 and EA-4/02 Table E.1 (195 cells) as `statistics.coverageFactor` |
| `expected/published-checks.json` | the published number beside the oracle's, per check, with every explanation |

Every line of `cases/` is a complete version-1 request (PROTOCOL.md) that can be sent to the engine unchanged. The matching line of `expected/` is `{"id", ["class", "hardness"], "ok", "result" | "error"}`: `result` is the response body in the protocol's field names with numbers as text, without fingerprints and diagnostics; `error` is `{code, path, params}`. About one number in six is written as a bare JSON number rather than text.

## Command line

`uv run --with mpmath --with sympy python oracle.py < cases/x.jsonl` answers each request line with `{"ok": true, "result": …}` or `{"ok": false, "error": {code, path, params}}`. The reader is a strict subset of PROTOCOL.md (no `allowNonSmoothWithExplicitSensitivities`: it is an unknown field): the number grammar of RFC 8259, unknown and repeated members, wrong types, ranges, symbols, relationships; it does not claim the exact "first error in document order" ranking for requests with several faults, and it implements `formula.evaluate`, `model.evaluate`, `uncertainty.typeA`, `uncertainty.typeB` and the five `statistics.*` operations (not `info`, `formula.check`, Monte Carlo or `options.formulaLimits` lowering).

A model result carries `value`, `combinedVariance` (exact u_c², SPEC 2.3 text rule), `combinedStandardUncertainty`, `effectiveDegreesOfFreedom` (`Infinity` when infinite), `coverageFactor`, `coverageProbability` (absent when k is fixed), `expandedUncertainty`, `budget` (symbol order; `symbol`, `kind`, `estimate`, `variance`, `standardUncertainty`, `degreesOfFreedom` (`Infinity` when infinite), `sensitivity`, `contribution`, `share` (`null` for a zero u_c²)) and, for a model with no declared relationship and no non-smooth function, `secondOrder` `{estimateShift, variance, standardUncertainty, relativeIncrease}` to **15** significant digits (the engine reports 6; round before comparing; a `relativeIncrease` or `variance` below about 1e-20 relative to u_c² is rounding noise of the 34-digit coefficients, 313 of the 1 977 cases, and should be compared with an absolute tolerance, not digit by digit), the last two `null` when u₂² < 0 (and `relativeIncrease` when u_c = 0). Infinite degrees of freedom are the text `Infinity` in requests as well (any quantity, any term of `welchSatterthwaite`, and `statistics.coverageFactor`, `studentTQuantile`, `studentTCdf`, where it means the normal distribution). Texts follow SPEC 2.3 (integers of up to 34 digits in full).

**Refused edge cases carry exactly one fault**, so the expected code is unambiguous; the oracle does not rank several faults of one request by document order. A model row of `expected/generated.jsonl` carries `"borderline": true` when the smallest eigenvalue of its matrix of correlations lies within 1e-33 of −1e-30 (none does; generated cases with an eigenvalue in (−1e-28, −1e-32) are not generated at all).

## Rounding

`rn34.py` evaluates each function with mpmath, twice (at p and p + 96 bits), and accepts a result only when the interval `value ± 4096 · max(|a − b|, 2^-p |value|)` rounds to one 34-digit decimal; otherwise p doubles (cap 65 536 bits, then `ERR_ROUNDING_UNDECIDED`). The argument is converted at a precision raised by its size. Near 1, `log` uses `log1p` of the exact difference; `asin` and `acos` near ±1 use the half-angle identity on the exact `1 − |x|`. The coverage factor solves `P(|T| > k) = 1 − p` by Newton iteration on `ln` of the tail (`betainc`, or for ν ≥ 2000 a hand-written series for k² < ν/2) and then certifies the 34th digit by a bracket test: the tail at the two half-ulp neighbours of the candidate must lie on the right sides of `1 − p` by more than 64 times the numerical noise measured between two precisions. The normal quantile is the same with `erfc`.

Exact cases are detected before any approximation (square roots of perfect rational squares, `x^(p/q)` for perfect q-th powers by integer roots, `log10(10^n)`, the zero/one values listed in SPEC 2.2).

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

The table is the normative one of SPEC 4.2 (checked row by row). A term whose factor u′ is exactly zero at run time is not evaluated (`acos(0*x+1)`, `log(0*y+2)`, `(0*x)^0.5` are fine); `u ^ v` at u = 0 gives 0 for a constant v above 1 and `ERR_DOMAIN` otherwise.

Explicit sensitivities (SPEC 4.2): one on any quantity replaces the computed coefficient; a quantity whose symbol appears anywhere inside the arguments of `abs`, `floor`, `ceil`, `round`, `min`, `max`, `if_zero` (all three arguments, taken or not) or `student_t_inverse_2t` and has none is `ERR_NON_DIFFERENTIABLE_MODEL`; a quantity the formula does not use and has none is `ERR_UNUSED_QUANTITY`.

## The GUM result

u_c² = Σ c_i c_j V_ij exact; u_c = RN34(√u_c²); ν_eff = (u_c²)² / D with D = Σ_i (c_i (Vc)_i)² / ν_i + Σ_{i<j} V_ij² c_i² c_j² / (2 ν_i ν_j) (SPEC 4.3's relation with v_i = c_i² u_i² and w_ij = c_i c_j u(x_i, x_j); the program computes it in two groupings, the grouped form and the expanded form of the SPEC, and asserts that they agree in every case). A model states exactly one of `coverageProbability` and `coverageFactor` (neither or both is a refusal; a fixed factor is used as given). The coverage factor uses RN34(ν_eff) as the degrees of freedom; U = RN34(k · u_c). The budget's `contribution` is c_i (Vc)_i and `share` is `contribution / u_c²`.

## Second order

Derivatives come from sympy, evaluated at 80 and at 120 digits; the two must agree to 25 digits or the assessment is dropped as `unstable`. It is made for a model with no declared relationship and no non-smooth function; quantities with a zero variance or an explicit sensitivity are left out of both sums (u_c² still contains them). It reports `estimateShift` (y₂ − y), `variance` (u₂²), `standardUncertainty` (u₂, absent when u₂² < 0) and `relativeIncrease` (u₂/u_c − 1, absent when u_c = 0). The oracle computes it for every such model, normal inputs or not.

## Self-checks (`expected/selfcheck.json`)

- `sqrt`, `exp`, `ln`, `log10`: 100 002 arguments each (text compared after the integer rule of SPEC 2.3) (1 to 34 digits, magnitudes 1e-60 to 1e60 and arguments within 1e-40 of 1) against Python `decimal`: **0 disagreements** on every function. No disagreement between mpmath and `decimal` was found.
- Coverage factor: GUM Table G.2, 168 cells, 167 reproduced to the printed digits (the 99.73 % column at ν = 1 needs p = erf(3/√2), see below); the closed forms at ν = 1 (`tan(πp/2)`) and ν = 2 (`p √(2/(1−p²))`) on 300 random p each agree to 33 digits; EA-4/02 Table E.1, 27 cells, all reproduced; the Student t CDF agrees with its closed forms at ν = 1 and 2 (400 values) and with the quantile (round trip to 1e-30, 100 values); the series and `betainc` routes agree to 1e-85 for 2000 ≤ ν ≤ 400 000.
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

3 000 `model.evaluate` requests from a seeded generator (`SEED = 20261217`, case i uses `Random("SEED-i")`), all accepted, plus 105 edge cases (55 results, 50 refusals; 75 model requests and 30 raw lines):

- 1 to 8 quantities (284, 616, 575, 492, 263, 246, 275, 249 models for N = 1 … 8);
- source kinds over 11 917 quantities: Type A 2 468, standard 2 336, U-shaped 1 581, rectangular 1 575 (some from limits), triangular 1 520, normal 1 255, custom 1 182;
- degrees of freedom stated on 2 138 quantities (1 401 integer, 737 non-integer from 0.6 to 120.75); the others are n − 1 or infinite, which makes ν_eff infinite on many models; `"Infinity"` is stated on about 15 % of the quantities, Type A ones included;
- 730 models with correlation coefficients, 536 with covariances (some with both), 893 with an explicit coverage factor, the rest with a coverage probability; every model states exactly one;
- estimates of 1 to 31 digits; about one number in six as a bare JSON number;
- 815 formulas with irrational functions (`sqrt exp log log10 sin cos tan asin acos atan pi() x^0.5 x^(1/3) …`), the others rational; 63 with non-smooth functions and explicit sensitivities, and some smooth models with an explicit sensitivity or an unused quantity that has one; formulas are printed with minimal or full parentheses and the parse is checked against the generating tree;
- `secondOrder` present on 2 023 models.

The edge cases (some as raw request lines): coverage given twice or not at all, zero combined uncertainty, zero-variance inputs, ν_eff below 1 and at 1e21, ν = 1 and 2, r = ±1, a singular positive semidefinite matrix and a non-positive-semidefinite one, every domain error, `0^0`, `0^-2`, exact roots, exponent from a quantity, `sqrt(2)^2 − 2`, `if_zero` laziness, round half, `pi` as a quantity name, unknown/duplicate fields, 30-digit estimates, parser corner cases (`2^3^2`, `-2^2`, `1.e1`, `.5E+1`).

## Function tables

Per function (`sqrt exp log log10 sin cos tan asin acos atan pow`): about 2 000 random arguments (1 to 34 digits, wide magnitudes), 200 hard cases whose digits after the 34th sit within 10⁻⁶ … 10⁻⁴⁶ of an exact midpoint ("hard-midpoint": the argument is the inverse function at a 35-digit midpoint, rounded to 36 to 80 digits), 200 that sit next to a representable value ("hard-near-representable"), and exact, near-exact (within 10⁻²⁰ … 10⁻⁶⁰ of an exact case) and extreme arguments (`sin(1e300)`, `exp(±50000.1)`, `sqrt(1e1000)`, …). The `hardness` field in the case line is the number of digits beyond the 34th that agree with a rounding boundary (median 7 to 12, maximum 46 to 50, 28 for `pow`; `sqrt` also has exact ties, hardness 227, where round-half-even decides). `coverageFactor`: 437 rows (300 random, 120 hard, 17 exact or extreme, closed forms at ν = 1 and 2; ν from 0.0009 to 1e30 and 26 normal-quantile rows; p from 1e-12 to 1 − 1e-28; k up to 1.9e534).

## What remains open

SPEC.md and PROTOCOL.md now agree on every shape the oracle writes, and the oracle follows them. Decisions taken from the amended SPEC:

- Literals: a point is followed by a digit (`1.`, `1.e5` are `ERR_FORMULA_SYNTAX`, `.5` is accepted); the exponent limit applies to the exponent as written (`1e13` is `ERR_FORMULA_LIMIT` at the default 12, `10000000000000` is accepted). Node, depth, length and identifier limits are PROTOCOL 9's defaults.
- Matrix of correlations: over the quantities (or terms) with a non-zero variance; an entry is the coefficient as given, or RN34(cov/√(u_i² u_j²)) (one rounding) for a covariance; accepted when no eigenvalue is below −1e-30, decided with mpmath at 80 digits. A covariance beyond its bound, or non-zero with a zero variance, is `ERR_INVALID_COVARIANCE` at its relationship.
- `halfWidth` and `limits` are one input; the oracle never treats them as different cases.
- A u_c² that the rounding of the covariances would make negative is refused as `ERR_COVARIANCE_NOT_PSD`; no generated case reaches it.
- Not implemented: `info`, `formula.check`, Monte Carlo, lowering `formulaLimits`, the ranking of several faults, diagnostics and fingerprints.
- SPEC 6's "understates u_c by more than 5 %" is not an oracle output (no diagnostics).
