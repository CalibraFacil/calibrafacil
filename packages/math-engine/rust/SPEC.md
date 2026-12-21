# The engine's contract, version 1.1

What the engine computes, to which digit, and what it promises: the specification engine 1.1.0 implements and is tested against. The wire protocol that carries it is [`PROTOCOL.md`](./PROTOCOL.md); the code, its rules and its proofs are described in [`README.md`](./README.md).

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

- `sqrt(x)`; `exp`, `log` (natural), `log10`; `sin`, `cos`, `tan`, `asin`, `acos`, `atan` (radians); `x ^ y` with y not an integer, as one rounding of the power itself, not of `exp` of a rounded product; `pi()`; `student_t_inverse_2t`;
- the square root that turns a variance into a standard uncertainty;
- the effective degrees of freedom, when a result reports them (computed exactly, then rounded);
- the coverage factor: the two-sided Student's t quantile, or the normal quantile for infinite degrees of freedom;
- the expanded uncertainty U = RN34(k · u_c).

**Exact cases are exact**: `sqrt` of a perfect rational square, `exp(0)`, `log(1)`, `log10(10^n)`, `sin(0)`, `tan(0)`, `asin(0)`, `atan(0)`, `cos(0)`, `acos(1)`, and `x ^ (p/q)` when x is a perfect q-th power. They are detected before any approximation, and an exact case is the exact rational value, which need not be a decimal: `sqrt(1/9)` is one third and continues as one third, so twice it is two thirds and not twice a rounded 0.333….

**What correct rounding promises.** Each function is correctly rounded at its own argument. A formula that composes two irrational functions is the correct rounding of the second at the rounded result of the first, not of the composition: `sqrt(2)^2` is 2 − 2.2 × 10⁻³⁴, which is written `2` (section 2.3) and is not equal to 2. The error of a chain follows from the condition numbers of its steps and is far below anything a measurement can resolve; it is nonetheless not zero, and a zero test or a `floor` applied to such a chain sees it.

Correct rounding is decided, not assumed: each function is evaluated with a rigorous error bound and recomputed at higher precision until the bound excludes every rounding boundary (Ziv's strategy), up to a stated precision cap. Reaching the cap is an error (`ERR_ROUNDING_UNDECIDED`), never a guess.

A rounded result is an exact value like any other and obeys the same size limit (section 10): its leading digit lies between 10⁻⁴⁸⁰⁰ and 10⁴⁸⁰⁰, else `ERR_RESULT_RANGE`. Nothing underflows to zero. Inside that limit, at every argument of its domain, each function is **correctly rounded or refused, never wrong**: the answer is RN34 of the mathematical value (`sin(1e300)` is the sine of that number), or `ERR_ROUNDING_UNDECIDED` when the cap is reached first.

**Why the cap is not a theorem.** That the loop ends at all is proved where the value is known not to be a rounding boundary (a rational): for the elementary functions at every non-exact rational argument (Lindemann–Weierstrass, unique factorisation; `real/ziv.rs`), and for Student's t at an integer ν (Niven's theorem at ν = 1, Lindemann–Weierstrass at odd ν, the finite form at even ν; `stats/mod.rs`). How *high* the precision must go is not bounded by any result the engine could use. The effective transcendence bounds exist but are far out of reach: Nesterenko and Waldschmidt (1996, Theorem 1) bound |e^θ − α| + |θ − β| from below for algebraic α, β, and evaluated for a 34-digit rational argument and a 35-digit rational boundary their bound guarantees a decision only at about 1.2·10⁷ bits (3·10⁷ near 20, 10¹² for the largest exact value), against a cap of about 4.7·10³ bits for such an argument (144 + 4096 + twice its size). Yap and Yu, who build exact rounding on such bounds, call that worst case "hopelessly pessimistic". Worst-case searches (Lefèvre, Stehlé and Zimmermann for decimal64) give practical bounds for fixed formats only, not for the arbitrary rationals a formula produces. The libraries that promise correct rounding are in the same position: GNU MPFR states that "it is conjectured that the needed precision has a reasonable bound", and FLINT's `arb_fpwrap` tries increasing precisions up to a limit and then reports failure, as the engine does. So the cap rests on the observation that a value lies within 2^−n of a boundary with a probability of about 2^−n (and on the hard cases the sweeps build, `real/tables/maxhard.tsv` at 2^−32700), not on a proof; what is proved is that the engine never returns a wrong digit, because it accepts only a ball whose two ends round alike. **Unproved for the statistics:** whether Φ(x), the normal distribution function, can be a rational number at a rational x ≠ 0 (no source settles it either way), and whether Student's t distribution function at a non-integer ν can be one at a rational t (each such question is decidable in principle, as the equality of two 1-periods, but no general theorem is known). Were such a value a rounding boundary, the loop would reach the cap and refuse; it would not misround.

### 2.3 Text

Every number in a response is decimal text: RN34 of the exact value, c × 10^e with c an integer not divisible by ten, written by the `to-scientific-string` conversion of the General Decimal Arithmetic specification. An integer of at most 34 digits is written out in full first (e brought to 0), so twenty is `20` and not `2E+1`: `0.3`, `-12.5`, `20`, `100`, `1E+40`, `1.5E-7`. Zero is `0`. In Python: `d = (Decimal(n) / Decimal(m)).normalize()` under a 34-digit half-even context, then `d = d.quantize(1)` when its exponent is positive and it has at most 34 digits, then `str(d)`. A value with more than 34 significant digits is exact inside a calculation and rounded only when written. Two things are not numbers: infinite degrees of freedom are the text `Infinity`, and a quantity that does not exist (a share of a zero variance) is `null`.

An input enters a fingerprint by the same rule without the rounding: the exact value as c × 10^e, so `"0.50"`, `0.5` and `"5e-1"` are one input.

## 3. Formulas

The grammar: numeric literals, ASCII identifiers, parentheses, unary `+ −`, binary `+ − * / ^` with the conventional precedence (`-2^2` is −4, `2^3^2` is 512), and calls to a fixed list of functions: `sqrt`, `abs`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `log`, `log10`, `exp`, `min`, `max`, `floor`, `ceil`, `round`, `if_zero(test, then, else)`, `student_t_inverse_2t(alpha, nu)`, and the new `pi()`. A formula is data: there is no assignment, property access, user function or evaluation of text.

- A literal is digits with an optional fraction and an optional exponent (`12`, `0.5`, `.5`, `1.5e-7`); it has no sign (a sign is the unary operator). A point is followed by at least one digit: `1.` and `1.e5` are not literals. The exponent limit applies to the exponent as it is written, so `1e13` is refused at the default of 12 and `10000000000000` is not. `min` and `max` take one or more arguments.
- `round(x)` is `floor(x + 1/2)`. `if_zero` evaluates only the branch taken, on an exact test.
- `student_t_inverse_2t(alpha, nu)` is RN34 of the t with P(|T| > t) = alpha, at ν truncated towards zero to an integer, as a spreadsheet's `TINV` does: a budget written as formulas reproduces the laboratory's spreadsheet. A ν below 1 and an alpha outside (0, 1) are domain errors.
- `x ^ n` with n an integer is exact (`0 ^ 0` is 1; `0 ^ -n` is a division by zero). Otherwise `x ^ y` is RN34(x^y) for x > 0; for x = 0 it is 0 when y > 0 and a division by zero when y < 0; for x < 0 it is a domain error.
- A function outside its domain is `ERR_DOMAIN` with the function and the argument, whatever the function.
- Limits: expression length (in UTF-16 code units, the unit of an error's position), tree depth (a leaf is 1; parentheses and unary plus are not nodes), node count, identifier length, literal length and digits, exponent magnitude ([`PROTOCOL.md`](./PROTOCOL.md) has the values). A formula is refused at its first problem in reading order; where one node breaks both the node count and the depth, the node count is reported. A request may lower them, never raise them. They decide whether a request is accepted, not what it computes, so they are not part of a fingerprint.

## 4. The measurement model

`Y = f(X_1, …, X_N)`: a formula, and for each input quantity an estimate and what is known about its uncertainty.

### 4.1 Inputs carry variances

A standard uncertainty is never stored: its square is. Each source gives an exact variance.

| Source | Variance | Degrees of freedom |
| --- | --- | --- |
| standard uncertainty u | u² | given, else ∞ |
| repeated observations x_1 … x_n (Type A) | s²/n, with s² the exact sample variance; the estimate is the exact mean unless one is given | n − 1, unless given |
| normal: expanded uncertainty U with coverage factor k | (U/k)² | given, else ∞ |
| rectangular, half-width a | a²/3 | given, else ∞ |
| triangular, half-width a | a²/6 | given, else ∞ |
| U-shaped (arcsine), half-width a | a²/2 | given, else ∞ |
| custom, half-width a and divisor d | (a/d)² | given, else ∞ |

A half-width may be given as limits: a = (upper − lower)/2, with upper ≥ lower; limits whose half-width cannot be held as an exact value (section 10) are refused as `ERR_RESULT_RANGE`. A half-width and a standard uncertainty are not negative; a divisor and a coverage factor are positive; Type A needs at least two observations; degrees of freedom are positive, or the text `Infinity`, wherever a request gives them. Every quantity has an estimate, except a Type A one, whose estimate defaults to its mean.

A covariance is given directly (exact), or as a correlation coefficient r in [−1, 1]: u(x_i, x_j) = r · RN34(√(u_i² u_j²)). A covariance is refused when its square exceeds u_i² u_j², or when either variance is zero and it is not. The matrix of correlations is then checked, over the quantities whose variance is not zero: an entry is the coefficient as given, or RN34(u(x_i, x_j) / √(u_i² u_j²)) for a covariance. It is accepted when it is positive semidefinite to within 10⁻³⁰ (no eigenvalue below −10⁻³⁰), so that an exactly singular model (r = ±1) is accepted whatever the last digit of a rounded root. The algorithm is free; the decision is not. A refusal names the quantity of the smallest index m, in the order of the budget, for which the matrix of the quantities up to m already fails. A combined variance below zero, which the tolerance and the rounded roots still allow, is refused the same way, naming the first quantity whose contribution is negative.

One quantity has one source. Two names for one field, or two sources on one quantity, are refused. A quantity the formula does not use is refused, unless it carries an explicit sensitivity coefficient: then it is a component of the budget that the model equation does not show.

### 4.2 Sensitivities by automatic differentiation

The value and every sensitivity coefficient c_i = ∂f/∂x_i come from one forward pass over the formula on the engine's own numbers: exact where the formula is rational, RN34 at each irrational function (the derivative of `exp(u)` is the rounded `exp(u)` times u′, and so on). There is no symbolic derivative tree, so the cost is the size of the formula times the number of quantities, and **there is no numerical differentiation**: nothing is approximated by a difference.

The rules, with u the argument, u′ its derivative, and each named value the rounded one the evaluation already has or computes once:

| Function | Derivative |
| --- | --- |
| `u + v`, `u − v` | u′ ± v′ |
| `u · v` | u′ · v + u · v′ |
| `u / v` | (u′ − q · v′) / v, with q the quotient |
| `u ^ n` (n an integer literal or a value with n′ = 0) | n · u^(n−1) · u′ |
| `u ^ v` (v an integer at the estimate, v′ ≠ 0) | n · u^(n−1) · u′ + u^n · RN34(ln u) · v′; at u ≤ 0 the value exists and its derivative in the quantities of v does not |
| `sqrt(u)` | u′ / (2 · RN34(√u)) |
| `exp(u)` | RN34(exp u) · u′ |
| `log(u)` | u′ / u |
| `log10(u)` | u′ / (u · RN34(ln 10)) |
| `sin(u)` | RN34(cos u) · u′ |
| `cos(u)` | −RN34(sin u) · u′ |
| `tan(u)` | (1 + RN34(tan u)²) · u′ |
| `asin(u)`, `acos(u)` | ±u′ / RN34(√(1 − u²)) |
| `atan(u)` | u′ / (1 + u²) |
| `u ^ v` (v not an integer) | RN34(u^v) · (v · u′ / u + RN34(ln u) · v′); at u = 0 it is 0 when v′ = 0 and v is above 1, and undefined otherwise |
| `pi()`, a literal | 0 |

The grouping of each rule is part of the contract, because the size limit can refuse one grouping and not another. A rule that has no value where the function has one (`sqrt` at 0, `asin` and `acos` at ±1, a power at a zero base, a power of a base that is not positive in the quantities of its exponent) refuses the model as `ERR_DERIVATIVE_UNDEFINED`, with the function and the quantity: the first such quantity in the order of the budget, by its first failure in the formula. An error of the value itself comes before any error of a derivative.

A derivative that is exactly zero multiplies nothing: a term whose factor u′ is zero is not evaluated, so `log(0 · x + c)` never asks for a logarithm it does not need, and no rounded function is computed for a quantity the argument does not depend on.

`abs`, `floor`, `ceil`, `round`, `min`, `max`, `if_zero`, and `student_t_inverse_2t` have no derivative the engine will invent. A quantity whose symbol appears inside the arguments of one of them needs an explicit sensitivity coefficient; without it the model is refused as not differentiable. An explicit sensitivity coefficient, on any quantity, replaces the computed one.

### 4.3 The GUM result

- y = f(x), exact or RN34 per section 2.
- u_c² = Σ_i Σ_j c_i c_j u(x_i, x_j), exact from its terms, and reported as RN34 of that exact value (`combinedVariance`). u_c = RN34(√u_c²).
- ν_eff by Welch–Satterthwaite (GUM G.2b), or its generalization to correlated inputs (Castrup 2010, Eq. 46) when relationships are declared; computed exactly, reported as RN34, not truncated. With v_i = c_i² u_i² and w_ij = c_i c_j u(x_i, x_j), both exact:

  ν_eff = (u_c²)² / [ Σ_i v_i²/ν_i + Σ_{i<j} w_ij² (1/ν_i + 1/ν_j + 1/(2 ν_i ν_j)) + 2 Σ_{i<j} w_ij (v_i/ν_i + v_j/ν_j) + 2 Σ_i (1/ν_i) Σ_{j<k; j,k≠i} w_ij w_ik ]

  which is G.2b when every w_ij is zero, and equals Σ_i g_i²/ν_i + ½ Σ_{i<j} w_ij²/(ν_i ν_j) with g_i the contribution of quantity i (the form the engine evaluates). A term with ν = ∞ is zero. A denominator of zero gives ν_eff = ∞. The relation takes the uncertainties of correlated inputs as estimated independently of each other: two fully correlated inputs of equal uncertainty and ν degrees of freedom each give close to 2ν, not ν, because two independent estimates of one standard deviation carry twice the information of one. An uncertainty that is one estimate used twice is one quantity, and the model should say so.
- k = the two-sided Student's t quantile at the coverage probability p and at the degrees of freedom the model's **rule** gives, RN34; or the value the model fixes, used as given. A model states exactly one of the two: there is no default coverage probability. p is exact (`"0.9545"` is 9545/10000), so 1 − p is exact. A model that states p states the rule too, with no default, because the two rules give different numbers:
  - `truncated`: the reported ν_eff truncated to the next lower integer. This is what EA-4/02 M:2022 Appendix E prescribes (E2 c): "If ν_eff is not an integer, which will usually be the case, truncate ν_eff to the next lower integer"), as does NIT-DICLA-021 (E.2 c), a requirement for laboratories accredited by Cgcre), and it is the second choice GUM G.6.4 allows ("either interpolate or truncate ν_eff to the next lower integer"). k is then the value a table at integer degrees of freedom gives (EA-4/02 Table E.1, GUM Table G.2), and the certificate can print that integer beside it. The reported ν_eff is what is truncated, so that a reader who truncates the printed ν_eff finds the same integer (an exact ν_eff within 10⁻³⁴ below an integer is reported, and truncated, as that integer). Infinite degrees of freedom stay infinite. Below 1 there is no lower integer in any table (both tables start at 1, and a spreadsheet's `TINV` refuses ν < 1); taking 1 instead would understate k, which grows as ν falls below 1. So the rule refuses: `ERR_DEGREES_OF_FREEDOM_BELOW_ONE`, with the ν_eff, and the laboratory can choose the fractional rule for that model or revise its budget.
  - `fractional`: the reported ν_eff itself, its fraction kept (the quantile at the real ν is computed exactly, which is what interpolation in GUM G.6.4 approximates).

  The result reports ν_eff as before (RN34 of the exact value, not truncated) and, separately, the degrees of freedom k was taken at (`coverageDegreesOfFreedom`). `statistics.coverageFactor` takes the same rule, applied to the degrees of freedom it is given. `student_t_inverse_2t` in a formula keeps its own rule (section 3: ν truncated towards zero, as `TINV`).
- U = RN34(k · u_c).
- The budget: for each quantity its estimate, variance, standard uncertainty, sensitivity, contribution c_i Σ_j c_j u(x_i, x_j) and its share of u_c².

A result with u_c = 0 has ν_eff = ∞, the normal coverage factor (unless one is fixed), U = 0 and null shares; it and a result with ν_eff below 1 under the fractional rule are returned with a diagnostic, not refused. The one exception is a ν_eff so small that the coverage factor leaves the range of section 2.2: that is `ERR_RESULT_RANGE`, since no interval can be stated.

## 5. Diagnostics

A diagnostic is data: a stable `code`, a `severity`, and parameters. Any sentence shown to a person is rendered from those by the caller; the engine's English rendering is a convenience and is not part of any fingerprint.

**A dominant non-normal contribution.** The coverage factor of section 4.3 assumes that the output is about normal (or a scaled t), which the Central Limit Theorem gives when no contribution dominates (GUM G.6.6). When one contribution of a rectangular, triangular or U-shaped source dominates, the output is distributed about as that source is, and the t-based k (about 2 at 95 %) overstates U by up to 21 %. EA-4/02 M:2022 S9.14 states the condition and the remedy: with u_1 the dominant contribution and u_R² the sum of the squares of the others, "as long as the ratio … u_R(y)/u_1(y) … is not larger than 0,3", "the distribution of values that could reasonably be attributed to the measurand is essentially identical with the distribution resulting from the known dominant contribution", and k comes from that distribution (S9.8: k = p·√3, 1,65 for a rectangular one at 95 %; S9.11: "the method of effective degrees of freedom … is not applicable"). EURAMET cg-18 v4.0 B4 states the same condition for a Type B component "whose distribution is not normal but, e.g., rectangular or triangular", with k = 1,65, 1,90 and 1,41 for the rectangular, triangular and U-shaped ones; GUM G.6.5 names the case and asks that it be "dealt with on an individual basis". So, for a model with no declared relationship and u_c > 0, the engine finds the quantity of the largest c_i²u_i², and when its source is rectangular, triangular or U-shaped and the rest of u_c² is at most 9/100 of it (exactly: u_R ≤ 0.3·u_1), it reports `DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION` with the quantity, its share of u_c², u_R/u_1, the distribution and, when the model states p, the coverage factor that distribution has at p: √3·p, √6·(1 − √(1 − p)) and √2·sin(πp/2), each RN34 (U/u for the interval [y − U, y + U] of probability p, EA-4/02 S9.5 and S9.6: for the rectangular and triangular distributions also the shortest such interval, for the U-shaped one, whose density is lowest at its centre, the longest; it is the one cg-18's 1,41 is for). A custom divisor states no shape and is not named; with declared relationships u_R is not that sum and nothing is reported. The engine does not change k: the method decides, by that factor or by Monte Carlo (section 7), which samples the source's own distribution.

## 6. Second-order terms (GUM Amendment 1:2026)

When the nonlinearity of f is significant, Amendment 1 requires Monte Carlo or the higher-order terms of the Taylor series. For independent, normally distributed inputs they form a consistent pair (4.1.4, Note 1, and the note to GUM 5.1.2):

- y₂ = y + ½ Σ_i (∂²f/∂x_i²) u²(x_i)
- u₂² = u_c² + Σ_i Σ_j [ ½ (∂²f/∂x_i∂x_j)² + (∂f/∂x_i)(∂³f/∂x_i∂x_j²) ] u²(x_i) u²(x_j)

The same expansion holds for any independent inputs whose odd central moments are zero, with one change: where κ_i is the kurtosis of X_i (its fourth central moment over u⁴), the term with i = j is [ ¼ (κ_i − 1) (∂²f/∂x_i²)² + (κ_i/3) (∂f/∂x_i)(∂³f/∂x_i³) ] u⁴(x_i), which is the line above at κ = 3. The engine uses the kurtosis of the distribution each source states: 3 for a normal one, 9/5 rectangular, 12/5 triangular, 3/2 U-shaped, and 3 + 6/(ν − 4) for a standard, normal or Type A source with finite degrees of freedom ν above 4 (Student's t). A bounded source keeps the kurtosis of its distribution whatever ν it states. Where the fourth moment is not known (a custom divisor) or does not exist (ν of 4 or fewer) it uses 3 and says so in a diagnostic.

The engine evaluates both for every model with no declared relationship, by Taylor-mode automatic differentiation in **binary64** at the estimates and uncertainties rounded to binary64, with u_c² taken from section 4.3 (so u₂² is the exact first-order variance plus the binary64 second-order terms). Binary64 is checked against the exact result before it is believed: where the value or the first-order terms it computes differ from the exact ones by more than one part in 10⁹ of their size, binary64 cannot hold this model (a periodic function of a huge argument, a cancellation) and no assessment is reported, with a diagnostic. Otherwise it reports them as an assessment: `secondOrder: { estimateShift, variance, standardUncertainty, relativeIncrease }`, each to 6 significant digits, ties to even: y₂ − y, u₂², u₂, and u₂/u_c − 1. No figure is written finer than it is known: every figure is computed together with a bound on its own rounding error (a running error analysis through the Taylor passes, which counts the rounding of each estimate and uncertainty to binary64 and takes each elementary function as accurate to four units in its last place), and is written no finer than the power of ten at or above that bound; a figure no larger than its bound is `0`. Where a bound is too wide for a judgement no assessment is reported, with the same diagnostic as above: when a bound is not finite; when the bound on u₂/u_c − 1 exceeds 10⁻⁶ (10⁻⁶ of the ratio, where the ratio is above 1); when the bound on y₂ − y exceeds a thousandth of the larger of u_c and √|u₂²|; when the sign of u₂² is not decided. Quantities with an explicit sensitivity coefficient, and quantities inside the arguments of a function of section 4.2's last paragraph, are constants of the assessment, enter it with their first-order variance only, and the assessment names them. It reports a diagnostic when the second-order terms raise u_c by more than 5 % (a decrease is not flagged). The threshold is the engine's own choice, made where the current guidance puts the tolerance of an uncertainty's last digit: EA-4/02 M:2022, in its mathematical note S9.14, neglects a term because "the maximum relative change in the standard uncertainty … is not larger than 5%. This value is within the accepted tolerance for mathematical rounding of uncertainty values"; and an uncertainty written to two significant digits, as GUM 7.2.6 and ILAC-P14 5.3 ask, moves by up to about 4.8 % in its rounding. (The 1999 edition of EA-4/02, 6.3, made 5 % a rule for rounding itself; the 2022 edition has no such clause and refers to ILAC-P14.) So a second-order change below 5 % is within what the reported digits already leave open, and one above it is not. It also reports a diagnostic when the model stops being defined within one standard uncertainty of an estimate (f is evaluated at x_i ± u_i and x_i ± u_i/2, one input at a time), and when the inputs are correlated, in which case the formula does not apply and no assessment is made. The certificate values of section 4.3 are not changed by it; what a laboratory does with a significant second-order term is its decision, and Monte Carlo (section 7) is how to check.

## 7. Monte Carlo (JCGM 101:2008)

On request (`monteCarlo` in the request's options), the engine propagates distributions:

- **Distributions** (JCGM 101, Table 1): Gaussian for an estimate with a standard uncertainty and infinite degrees of freedom; the scaled and shifted t for Type A observations (ν = n − 1) and for a standard or normal source with finite degrees of freedom; rectangular, triangular and arcsine from their half-width about the estimate, whatever degrees of freedom they state; a Gaussian of the resulting standard uncertainty for a custom divisor; a multivariate Gaussian for correlated inputs.
- **Random numbers**: Philox4x32-10, counter-based. Draw d of input j in trial i is a pure function of (seed, i, j, d); the seed defaults to a value derived from the request's input fingerprint. Uniforms are ((x >> 12) + ½) · 2⁻⁵², strictly inside (0, 1); normal deviates by inversion (Wichura's AS 241); t deviates by Bailey's polar method, √(ν(r₁^(−2/ν) − 1)) · cos 2πr₂, which is exact for every real ν and takes exactly two draws, so that the draws an input consumes never depend on their values. A run is reproducible on every runtime and does not depend on batching or evaluation order.
- **Arithmetic**: binary64, with the engine's own deterministic elementary functions. As in section 6, binary64 is checked against the exact result before a run is believed: the value of the model at the estimates and its first-order terms, computed in binary64, must agree with the exact ones to one part in 10⁹ of their size, and the estimate and u_c must lie where binary64 keeps its full precision. A sample must also be able to resolve its own spread: the rounding of y in binary64 may be at most a hundredth of the run's numerical tolerance, so a model whose u_c is below about 10⁻¹² of |y| has no run. Where any of this fails (an underflow, a cancellation, a literal beyond its range), or where the model is undefined in every trial, no run is reported, with a diagnostic; the GUM result stands. The check sees the value and the first-order terms only: a spread that is lost inside the formula and restored (a huge constant added and subtracted again) is not detected. It is bounded by its own cap and is not charged to the run's limit.
- **Procedure**: a fixed number of trials, or the adaptive procedure of 7.9 for a stated number of significant digits of u(y), within a cap on trials. The adaptive run is made for the validation of clause 8, so it aims at **δ/5**, as JCGM 101 8.2 recommends for results that validate a GUM interval ("it is recommended that the adaptive Monte Carlo procedure … be used to provide MCM results to a numerical tolerance of δ/5"), as far as its cap allows: it stops when twice the standard deviation of each tested batch average is at most δ/5, or at its cap, and reports the tolerance it reached (twice the largest of those standard deviations) beside the one it aimed at; it has *stabilized* when it reached δ itself, the digits asked for. A δ/5 run takes about 25 times the trials of a δ one (8.2 NOTE), so many runs end at the cap between δ and δ/5, and say so.
- **The tolerance of the stopping test** is the finer of the δ of the **exact GUM u_c**, which the engine has before the first draw, and the δ of the run's own u(y), which is the letter of 7.9.2 and 7.9.4 j). The reason is a defect of the letter: δ of 7.9.2 is half a unit in the last of `ndig` digits of u(y) *rounded*, so it changes tenfold when u(y) crosses 9.95·10ⁿ, and a run whose u(y) is near that value takes the coarser δ whenever its own estimate happens to read above it (measured on 1.0, which followed the letter: with u = 9.9 and two digits, one run in 200 stopped after the minimum 10⁵ trials with an endpoint error 4.8 times the tolerance of the true u). u_c is fixed, so δ can no longer jump coarser than its δ. Where the GUM result is right, u_c and u(y) agree and nothing else changes; where u_c is far below u(y) (a first order that nearly vanishes) the run asks for more than the letter would and ends at its cap, which the verdict then reports (below); where u_c is far above u(y) (a GUM result that overstates the spread) u(y)'s δ, the one the validation is judged by, keeps the run fine enough for it; where u_c is zero, u(y) is the basis, as before, and where the moments do not exist, the half-length of the symmetric interval, as before. The δ of the validation itself (clause 8.1.3 a) is formed from the run's u(y), to the letter.
- **Bounded like everything else**: a run costs its trials times the operations of the compiled formula plus the draws of one trial. A request whose trials (for the adaptive procedure, a cap on trials it states) cost more than the stated limit is refused before the first draw, as `ERR_WORK_EXCEEDED` with the number of trials the limit allows. What a trial costs beyond that estimate (the reduction of a huge argument of a periodic function) is counted as it is spent, against the same limit: a fixed run that spends it is refused, an adaptive one ends there as not stabilized (and is refused when it has not finished its first batch). An adaptive run that states no cap has the model's own: as many trials as the limit allows, at most 10 000 000; the report states the cap that held.
- **The model that is sampled** is the formula as written. A quantity the formula does not use (it has an explicit sensitivity coefficient c, section 4.1) enters as the linear term c · (X − x) added to the formula, so that the run and the budget describe the same measurement. An explicit coefficient on a quantity the formula does use is not applied: the run samples the formula, and the difference is what the validation shows.
- **The coverage probability** is the model's. A model that fixes its coverage factor states none, so a run on it needs its own (`monteCarlo.coverageProbability`), which is refused where the model states one: the validation then answers whether the fixed k covers that probability.
- **Report**: mean, standard deviation, median; the probabilistically symmetric and the shortest coverage intervals at p; the number of trials, and for the adaptive procedure whether it stabilized; skewness and excess kurtosis; and the validation of clause 8: d_low, d_high and δ against the GUM result of section 4.3 (and against the second-order result of section 6), with the standard error of each of the run's endpoints and the verdict. The validation compares the GUM interval with the probabilistically symmetric one (its endpoints are quantiles, which a run estimates more steadily than the shortest interval's), with the numerical tolerance δ of 7.9.2 for the significant digits the adaptive procedure was asked for, or for two digits in a fixed run.
- **The verdict has three values.** The run's endpoints are estimates, so a d close to δ is decided by the draws: at d = δ a yes or no is a coin toss. Each endpoint y_(r) (the order statistic of rank r of the M sorted values, an estimate of the quantile of probability a = r/M) is given its standard error s = (y_(r+j) − y_(r−j))/2 with j = ⌈√(M·a(1 − a))⌉, the standard deviation of the binomial number of draws below that quantile, carried through the sample's own spacing (since y_(r+j) − y_(r−j) ≈ 2j/(M·f) and the standard error of y_(r) is √(a(1 − a)/M)/f = j/(M·f), f the density there); it is formed from the very sample that gives the endpoint, for a fixed run as for an adaptive one, and needs no density. The verdict is `validated` when both d + 2s ≤ δ, `notValidated` when either d − 2s > δ, and `inconclusive` otherwise, so that with s = 0 it is the test of 8.1.3 itself; the factor 2 is 7.9.4's own (NOTE 6, about 95 %). `DIAG_MONTE_CARLO_NOT_VALIDATED` and `DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE` carry the numbers. Numbers to 6 significant digits. Where a t-distributed input has 2 degrees of freedom or fewer the mean and standard deviation do not exist: they are reported as absent, and the median and intervals stand; the skewness is likewise absent at 3 or fewer and the excess kurtosis at 4 or fewer. A trial in which the model is undefined is left out and counted, with a diagnostic. The adaptive procedure starts at ten batches, not the two of 7.9 (two stop on one lucky pair), and tests the endpoints of both intervals.

## 8. Requests

One request, one response, JSON text (RFC 8259, UTF-8, no lone surrogates).

```json
{ "op": "model.evaluate", "options": { }, "input": { "formula": "…", "quantities": { }, "coverageProbability": "0.95" } }
{ "ok": true, "result": { } }
{ "ok": false, "error": { "code": "ERR_…", "path": "input.quantities.x.estimate", "params": { }, "message": "…" } }
```

Operations: `info`; `formula.check` (parse, limits, variables, the normal form and the tree, for a caller that analyses a formula without parsing it a second way); `formula.evaluate`; `formula.evaluateSteps` (named formulas evaluated in order over one set of values, each result available to the steps after it, each step succeeding or failing on its own: a worksheet in one call); `model.evaluate`; `uncertainty.typeA`; `uncertainty.typeB`; `statistics.coverageFactor`, `statistics.studentTQuantile`, `statistics.studentTCdf`, `statistics.normalQuantile`, `statistics.welchSatterthwaite`. Every operation has a schema; a field the schema does not name is refused; a number is a JSON number or decimal text, never anything else. Validation reports the first error in document order of the request.

## 9. Fingerprints

Two SHA-256 digests over RFC 8785 canonical JSON, in which every number is decimal text:

- `inputFingerprint`: the contract version of this document (`1.1`), the operation, the formula's normal form (of a worksheet: each step's, or the text as written of a step whose formula cannot be read), every input as the exact value the engine read (not as it was written: `"0.50"` and `0.5` are one input; a half-width and the limits that give it are one input, the half-width), the rule for the degrees of freedom of the coverage factor, and the options that affect a number.
- `resultFingerprint`: the input fingerprint and every number of the result, with the code and parameters of every diagnostic and of every step of a worksheet that failed.

Neither contains a sentence, the engine's build version, or anything that can change without a number changing. A new engine build that computes the same numbers produces the same fingerprints. The build that ran is recorded beside them: the engine version and the SHA-256 of the module.

## 10. Limits

- The request: size, nesting depth, formula limits (section 3), at most 256 quantities, 16 384 values and 4 096 steps of a worksheet (whose long formulas the size and the work budget bound first), a cap on observations.
- An exact value: numerator and denominator below 2^16384.
- Work: each arithmetic operation on exact values (including comparisons and reductions, and the reading of every number and formula literal) is charged by the size of its operands; a calculation that exceeds the budget fails with `ERR_WORK_EXCEEDED`. The charge is a function of the request alone (a power of ten or a constant built once for a request is charged once).
- Rounding: the Ziv precision cap and a cap on series terms.
- Monte Carlo: a cap on trials, and a limit on trials times the cost of one trial (section 7).
- The module: a fixed ceiling on linear memory; a fresh instance for every call.

## 11. What the engine does not do

The engine replaced a TypeScript engine (0.7.0) that worked differently; these are its choices that 1.0 does not make, each deliberately:

- no binary64 mode of calculation: a number is exact or correctly rounded (section 2), and only the two assessments of sections 6 and 7 run in binary64;
- no numerical differentiation, and no option or diagnostic about it: sensitivities are exact derivatives (section 4.2);
- no binary64 anywhere in u_c, ν_eff, k and U;
- no option that changes how a result is written (a number of decimal places, a precision): the text of a number is fixed by section 2.3;
- no formula object with an identity of its own: a formula is text, and the same text is the same formula;
- no sentence and no engine version inside a fingerprint (section 9).

## 12. How it is validated

- **Each rounded function** against mpmath at adaptive precision and, where it has one, Python's `decimal`: at least 10⁵ arguments per function plus the hard cases (near exact cases, near rounding boundaries, huge and tiny arguments), zero mismatches in the 34th digit.
- **The coverage factor** by a bracket test at higher precision, the closed forms at ν = 1 and ν = 2, GUM Table G.2 and EA-4/02 Table E.1 (the latter under the truncated rule).
- **The statistics against two references**: mpmath (two precisions that round alike) and Arb (FLINT's ball arithmetic, rigorous enclosures, for ν up to 10⁶); a disagreement between the two references is a failure, and what one leaves undecided the other decides.
- **Conformance data of other projects**: Boost.Math's inverse error function data (400 normal quantiles), the arguments of Intel's decimal library tests, and the General Decimal Arithmetic test cases (decTest, fetched and checked by digest).
- **The whole model** against an independent implementation in another language (Python: exact fractions, mpmath, symbolic derivatives), on generated models and on the published worked examples: GUM Annex H, EA-4/02 S2 to S13, JCGM 101 clause 9 (Tables 2 to 11).
- **Monte Carlo** against the published tables within the tolerance the standard itself gives (δ/5), and against the analytic results of JCGM 101 Annexes E and F.
- **Identity across runtimes**: Node, Bun, Deno and the native build return the same bytes for the whole corpus; the module's digest is reproducible from source, pinned in the package and recorded in the validation dossier.
- **The tests themselves**: line and region coverage held to a floor, and mutation testing of the ball arithmetic, the kernels, Ziv's loop and the positive-semidefinite decision with every survivor classified; the ball arithmetic is tested directly against exact rationals and higher precision; the module's WebAssembly features are checked at build time, and no NaN bit can decide an answer of a binary64 function.
- **Robustness**: no panic, trap, hang or unbounded memory on any request, by fuzzing the engine natively (requests, formulas, the second-order assessment) and by sending a fuzzed corpus through the module under its memory ceiling, whose answers must be the native ones byte for byte.
