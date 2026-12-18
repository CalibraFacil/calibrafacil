# The engine's contract, version 1

What the engine computes, to which digit, and what it promises. This is the specification the 1.0.0 engine is built and tested against. [`README.md`](./README.md) describes the code as it stands today, which still reproduces the TypeScript engine 0.7.0; this file is where it is going. Nobody runs the application yet, so nothing here is constrained by what 0.7.0 did.

Normative references: JCGM 100:2008 (GUM) with Amendment 1:2026 (nonlinearity); JCGM 101:2008 (Monte Carlo); EA-4/02 M:2022; IEEE 754-2019 (decimal128 precision, round-half-even, and the decimal-to-text conversion of the General Decimal Arithmetic specification); FIPS 180-4 (SHA-256); RFC 8785 (JSON Canonicalization Scheme).

## 1. Principles

1. **The same bytes everywhere.** The engine is one WebAssembly module. Its results depend on the request and on nothing else: not on the JavaScript runtime, its version, the machine, the clock, or the order in which requests arrive.
2. **Exact, then correctly rounded.** Everything rational is exact. Everything irrational is computed once and rounded correctly to 34 significant decimal digits. No binary floating point is part of any result (section 2). Two assessments, labelled as such, are the only things evaluated in binary64 (sections 6 and 7).
3. **Data in, data out.** A request is JSON text and so is the response. The engine holds no state between requests.
4. **No unsafe code and no third-party code** in the engine. Its trusted base is its own safe Rust and the standard library.
5. **Bounded.** Every request terminates within stated limits of time and memory, by counting work on the request itself, never by a clock.
6. **Refuse rather than guess.** An input the engine cannot interpret one way is an error with a stable code and the path of the offending field. Nothing is ignored, defaulted from a malformed value, or silently reinterpreted.

## 2. Numbers

### 2.1 Exact values

A value is a rational number, held exactly. A number enters as decimal text (`"0.1"`, `"-12.50"`, `"1.5e-7"`) or as a JSON number, which is read as the decimal digits written in the request (a JavaScript host writes its numbers in the shortest form that reads back as the same double, so `0.1` enters as one tenth). `+ − × ÷`, integer powers, `abs`, `floor`, `ceil`, `round`, `min`, `max`, `if_zero` and every comparison are exact.

### 2.2 Rounded values

**RN34(x)** is x rounded to 34 significant decimal digits, ties to even. The following are computed as RN34 of their mathematical value at their exact argument, and continue as the exact decimal they were rounded to:

- `sqrt(x)`; `exp`, `log` (natural), `log10`; `sin`, `cos`, `tan`, `asin`, `acos`, `atan` (radians); `x ^ y` with y not an integer; `pi()`;
- the square root that turns a variance into a standard uncertainty;
- the effective degrees of freedom, when a result reports them (computed exactly, then rounded);
- the coverage factor: the two-sided Student's t quantile, or the normal quantile for infinite degrees of freedom;
- the expanded uncertainty U = RN34(k · u_c).

**Exact cases are exact**: `sqrt` of a perfect rational square, `exp(0)`, `log(1)`, `log10(10^n)`, `sin(0)`, `tan(0)`, `asin(0)`, `atan(0)`, `cos(0)`, `acos(1)`, and `x ^ (p/q)` when x is a perfect q-th power. They are detected before any approximation.

**What correct rounding promises.** Each function is correctly rounded at its own argument. A formula that composes two irrational functions is the correct rounding of the second at the rounded result of the first, not of the composition; `sqrt(2)^2` is `1.999999999999999999999999999999999` and not 2. The error of a chain follows from the condition numbers of its steps and is far below anything a measurement can resolve; it is nonetheless not zero, and a zero test or a `floor` applied to such a chain sees it.

Correct rounding is decided, not assumed: each function is evaluated with a rigorous error bound and recomputed at higher precision until the bound excludes every rounding boundary (Ziv's strategy), up to a stated precision cap. Reaching the cap is an error (`ERR_ROUNDING_UNDECIDED`), never a guess.

### 2.3 Text

Every number in a response is decimal text: RN34 of the exact value, written by the `to-scientific-string` conversion of the General Decimal Arithmetic specification with trailing zeros removed (`0.3`, `-12.5`, `1E+40`, `1.5E-7`). It is what Python's `str(Decimal(…).normalize())` writes, so a result can be checked with a standard library. A value with more than 34 significant digits is exact inside a calculation and rounded only when written.

## 3. Formulas

The grammar of 0.7.0 is kept: numeric literals, ASCII identifiers, parentheses, unary `+ −`, binary `+ − * / ^` with the conventional precedence (`-2^2` is −4, `2^3^2` is 512), and calls to a fixed list of functions: `sqrt`, `abs`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `log`, `log10`, `exp`, `min`, `max`, `floor`, `ceil`, `round`, `if_zero(test, then, else)`, `student_t_inverse_2t(alpha, nu)`, and the new `pi()`. A formula is data: there is no assignment, property access, user function or evaluation of text.

- `round(x)` is `floor(x + 1/2)`. `if_zero` evaluates only the branch taken, on an exact test.
- `x ^ n` with n an integer is exact (`0 ^ 0` is 1; `0 ^ -n` is a division by zero). Otherwise `x ^ y` is RN34(exp(y · ln x)) for x > 0, 0 for x = 0 and y > 0, and a domain error for x < 0.
- A function outside its domain is `ERR_DOMAIN` with the function and the argument, whatever the function.
- Limits: expression length, tree depth, node count, identifier length, literal length and digits, exponent magnitude. One set of defaults; the limits are part of the request's options and of the fingerprint.

## 4. The measurement model

`Y = f(X_1, …, X_N)`: a formula, and for each input quantity an estimate and what is known about its uncertainty.

### 4.1 Inputs carry variances

A standard uncertainty is never stored: its square is. Each source gives an exact variance.

| Source | Variance | Degrees of freedom |
| --- | --- | --- |
| standard uncertainty u | u² | given, else ∞ |
| repeated observations x_1 … x_n (Type A) | s²/n, with s² the exact sample variance; the estimate is the exact mean unless one is given | n − 1, unless given |
| normal: expanded uncertainty U with coverage factor k | (U/k)² | given, else ∞ |
| rectangular, half-width a (or limits) | a²/3 | given, else ∞ |
| triangular | a²/6 | given, else ∞ |
| U-shaped (arcsine) | a²/2 | given, else ∞ |
| custom, half-width a and divisor d | (a/d)² | given, else ∞ |

A covariance is given directly (exact), or as a correlation coefficient r: u(x_i, x_j) = r · RN34(√(u_i² u_j²)). The correlation matrix is checked to be positive semidefinite before use.

One quantity has one source. Two names for one field, or two sources on one quantity, are refused.

### 4.2 Sensitivities by automatic differentiation

The value and every sensitivity coefficient c_i = ∂f/∂x_i come from one forward pass over the formula on the engine's own numbers: exact where the formula is rational, RN34 at each irrational function (the derivative of `exp(u)` is the rounded `exp(u)` times u′, and so on). There is no symbolic derivative tree, so the cost is the size of the formula times the number of quantities, and **there is no numerical differentiation**: nothing is approximated by a difference.

`abs`, `floor`, `ceil`, `round`, `min`, `max`, `if_zero`, and `student_t_inverse_2t` with an argument that depends on an input quantity have no derivative the engine will invent. A model using them needs an explicit sensitivity coefficient for every quantity they depend on, and says so (`allowNonSmoothWithExplicitSensitivities`).

### 4.3 The GUM result

- y = f(x), exact or RN34 per section 2.
- u_c² = Σ_i Σ_j c_i c_j u(x_i, x_j), exact from its terms. u_c = RN34(√u_c²).
- ν_eff by Welch–Satterthwaite (GUM G.2b), or its generalization to correlated inputs (Castrup 2010, Eq. 46) when relationships are declared; computed exactly, reported as RN34, not truncated.
- k = the two-sided Student's t quantile at the coverage probability p and at the reported ν_eff, RN34; or the value the model fixes. p is exact (`"0.9545"` is 9545/10000), so 1 − p is exact.
- U = RN34(k · u_c).
- The budget: for each quantity its estimate, variance, standard uncertainty, sensitivity, contribution c_i Σ_j c_j u(x_i, x_j) and its share of u_c².

A result with u_c = 0, or with ν_eff below 1, is returned with a diagnostic, not refused.

## 5. Diagnostics

A diagnostic is data: a stable `code`, a `severity`, and parameters. Any sentence shown to a person is rendered from those by the caller; the engine's English rendering is a convenience and is not part of any fingerprint.

## 6. Second-order terms (GUM Amendment 1:2026)

When the nonlinearity of f is significant, Amendment 1 requires Monte Carlo or the higher-order terms of the Taylor series. For independent, normally distributed inputs they form a consistent pair:

- y₂ = y + ½ Σ_i (∂²f/∂x_i²) u²(x_i)
- u₂² = u_c² + Σ_i Σ_j [ ½ (∂²f/∂x_i∂x_j)² + (∂f/∂x_i)(∂³f/∂x_i∂x_j²) ] u²(x_i) u²(x_j)

The engine evaluates both for every model whose inputs are independent, by Taylor-mode automatic differentiation in **binary64**, and reports them as an assessment: `secondOrder: { estimateShift, standardUncertainty, relativeIncrease }`, each to 6 significant digits. It reports a diagnostic when leaving them out understates u_c by more than 5 % (the most EA-4/02, 6.3, lets rounding take from an uncertainty), when an estimate lies within one standard uncertainty of where the model stops being defined, and when the inputs are correlated or not normal, in which case the formula does not apply and the assessment says so. The certificate values of section 4.3 are not changed by it; what a laboratory does with a significant second-order term is its decision, and Monte Carlo (section 7) is how to check.

## 7. Monte Carlo (JCGM 101:2008)

On request (`monteCarlo` in the model), the engine propagates distributions:

- **Distributions** (JCGM 101, Table 1): Gaussian for an estimate with a standard uncertainty and infinite degrees of freedom; the scaled and shifted t for Type A observations (ν = n − 1) and for any input with finite degrees of freedom; rectangular, triangular and arcsine from their limits; a multivariate Gaussian for correlated inputs.
- **Random numbers**: Philox4x32-10, counter-based. Draw d of input j in trial i is a pure function of (seed, i, j, d); the seed defaults to a value derived from the request's input fingerprint. Uniforms are ((x >> 12) + ½) · 2⁻⁵², strictly inside (0, 1); normal deviates by inversion (Wichura's AS 241). A run is reproducible on every runtime and does not depend on batching or evaluation order.
- **Arithmetic**: binary64, with the engine's own deterministic elementary functions.
- **Procedure**: a fixed number of trials, or the adaptive procedure of 7.9 for a stated number of significant digits of u(y), within a cap on trials.
- **Report**: mean, standard deviation, median; the probabilistically symmetric and the shortest coverage intervals at p; the number of trials, and for the adaptive procedure whether it stabilized; skewness and excess kurtosis; and the validation of clause 8: d_low, d_high and δ against the GUM result of section 4.3 (and against the second-order result of section 6), with the verdict. Numbers to 6 significant digits. Where a t-distributed input has 2 degrees of freedom or fewer the mean and standard deviation do not exist: they are reported as absent, and the median and intervals stand.

## 8. Requests

One request, one response, JSON text (RFC 8259, UTF-8, no lone surrogates).

```json
{ "op": "model.evaluate", "options": { }, "input": { "formula": "…", "quantities": { }, "coverageProbability": "0.95" } }
{ "ok": true, "result": { } }
{ "ok": false, "error": { "code": "ERR_…", "path": "input.quantities.x.estimate", "params": { }, "message": "…" } }
```

Operations: `info`; `formula.check` (parse, limits, variables, normal form, fingerprint); `formula.evaluate`; `model.evaluate`; `uncertainty.typeA`; `uncertainty.typeB`; `statistics.coverageFactor`, `statistics.studentTQuantile`, `statistics.studentTCdf`, `statistics.normalQuantile`, `statistics.welchSatterthwaite`. Every operation has a schema; a field the schema does not name is refused; a number is a JSON number or decimal text, never anything else. Validation reports the first error in document order of the request.

## 9. Fingerprints

Two SHA-256 digests over RFC 8785 canonical JSON, in which every number is decimal text:

- `inputFingerprint`: the contract version of this document, the operation, the formula's normal form, every input as the exact value the engine read (not as it was written: `"0.50"` and `0.5` are one input), and the options that affect a number.
- `resultFingerprint`: the input fingerprint and every number of the result, with the diagnostics' codes and parameters.

Neither contains a sentence, the engine's build version, or anything that can change without a number changing. A new engine build that computes the same numbers produces the same fingerprints. The build that ran is recorded beside them: the engine version and the SHA-256 of the module.

## 10. Limits

- The request: size, nesting depth, formula limits (section 3), at most 256 quantities, a cap on observations.
- An exact value: numerator and denominator below 2^16384.
- Work: each arithmetic operation on exact values (including comparisons and reductions) is charged by the size of its operands; a calculation that exceeds the budget fails with `ERR_WORK_EXCEEDED`. The charge is a function of the operands alone.
- Rounding: the Ziv precision cap and a cap on series terms.
- Monte Carlo: a cap on trials.
- The module: a fixed ceiling on linear memory; a fresh instance for every call.

## 11. What is gone from 0.7.0

`number` mode. Numerical differentiation and its options and diagnostics. Binary64 in u_c, ν_eff, k and U. The canonical text of doubles. Compiled-formula objects with identity. Engine options that changed how results are written (`decimalPrecision`). Sentences and the engine version inside fingerprints. Every behaviour listed in `DIVERGENCES.md`.

## 12. How it is validated

- **Each rounded function** against mpmath at adaptive precision and, where it has one, Python's `decimal`: at least 10⁵ arguments per function plus the hard cases (near exact cases, near rounding boundaries, huge and tiny arguments), zero mismatches in the 34th digit.
- **The coverage factor** by a bracket test at higher precision, the closed forms at ν = 1 and ν = 2, and GUM Table G.2.
- **The whole model** against an independent implementation in another language (Python: exact fractions, mpmath, symbolic derivatives), on generated models and on the published worked examples: GUM Annex H, EA-4/02 S2 to S13, JCGM 101 clause 9 (Tables 2 to 11).
- **The engine 0.7.0** as a regression net: on its 17 936 recorded cases, every number the two engines both compute agrees to 12 significant digits or the difference is explained.
- **Monte Carlo** against the published tables within the tolerance the standard itself gives (δ/5), and against the analytic results of JCGM 101 Annexes E and F.
- **Identity across runtimes**: Node, Bun, Deno, a browser and the native build return the same bytes for the whole corpus; the module's digest is reproducible from source and pinned in the validation dossier.
- **Robustness**: no panic, trap, hang or unbounded memory on any request, by fuzzing through the module under its memory ceiling.
