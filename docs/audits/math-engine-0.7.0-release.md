# Math-engine 0.7.0 — release note

Successor to 0.6.0 (dossier CF-VAL-MATH-ENGINE-0.6.0 rev. 1.0). Validation dossier: `validation/math-engine/v0.7.0/` (rev. 1.0).

## Why a new version

A review of 0.6.0 on 2026-12-17: the whole source read, then probes against the public API under Node 26 (V8) and Bun 1.4 (JavaScriptCore), the two runtimes the product runs the engine in (the API under Bun; the desktop server, the browser preview and the tests under V8). Seven findings, each with a measurement below. **No value of the five golden models changes against 0.6.0**, under either runtime; every fingerprint changes, because the version is part of the digest.

## What was found and changed

Each item has a regression test that fails on 0.6.0 (`audit/math-engine-review-0.7.0.spec.ts`, 24 cases, and `numeric/elementary.spec.ts`, 86).

1. **The coverage factor depended on the runtime.** Student's t and the normal distribution called `Math.exp`, `Math.log` and `Math.log1p`, which ECMA-262 leaves implementation-approximated. Measured: V8 and JavaScriptCore differ in the last bit for 9.5 % of `exp` arguments and 6.6 % of `log` arguments, and of 138 coverage factors (ν from 1 to 1e6, six probabilities) three differed in the last digit, ν = 3 at 95 % among them (`3.182446305283708` under Node, `3.1824463052837086` under Bun). A model with four readings therefore had one `k`, one `U` and one calculation fingerprint in the cloud and another on the desktop. The 0.6.0 README said so for "transcendental-bearing formulas"; it held for every model with finite degrees of freedom. `exp`, `log`, `log1p` and `log10` are now the engine's own (`numeric/elementary.ts`), written with the four IEEE-754 operations and a `DataView` of fixed byte order, after FreeBSD's msun (fdlibm 5.3). `ln Γ` below ½ uses the recurrence `Γ(z) = Γ(z + 1)/z` instead of the reflection formula, which needed a sine. Squares are written as products. A formula's `exp`, `log` and `log10` use the same routines.
   - Against V8's `Math.*`: bit-identical on 3 000 000 arguments each (with one exception kept on purpose: `exp(1)` is the correctly rounded e, as in V8). So nothing computed under Node or in a browser moves; Bun now agrees with them.
   - Against mpmath at 200 bits, 80 000 arguments each: at most 0.82 ulp (`exp`), 0.84 (`log`), 0.75 (`log1p`), 1.8 (`log10`).
   - After the change: all 138 coverage factors identical under both runtimes, and a model with Type A, Type B, a square root and finite ν has the same calculation fingerprint under both.
2. **The canonical text of a number written with an exponent named another number.** `canonicalRoundTripNumber` and `canonicalNumber` read the coefficient back with `Number()` and printed it again. A coefficient between 1 and 10 does not sit where the value does among the doubles, so the digits were those of a neighbour: `3.1264249298176414e-8` was written `3.126424929817641e-8`. Measured: 77 109 of 382 752 random doubles in exponent notation (20 %), 3 % of values between 1e-7 and 1e-18, and 3.4 % of number-mode texts at 16 digits. It reached canonical JSON (standard uncertainties, covariances, diagnostic details, all of which enter the fingerprint) and number-mode `valueText`. No computed value was wrong, only its record, and the documented guarantee that distinct doubles have distinct texts did not hold. The digits are edited as text now; 0 mismatches in the same sweep.
3. **A calculation inside every limit could take minutes.** The size cap bounds one value. Exact arithmetic reduces each result by a gcd that costs the square of the operand size, and a formula within 2 000 characters and 512 nodes can ask for a great many. Measured under `METHOD_ENGINE_OPTIONS`, as a measurement model: a product of 50 quantities of 24 digits 1.0 s, of 100 20 s, of 150 81 s; a continued fraction 60 levels deep 27 s; `x*x*…*x` 250 times 6.5 s. The 0.6.0 note said that reaching the cap "takes operands a formula within the default limits does not produce"; the symbolic derivative of each quantity does. The API is one event loop: that is every other request waiting. Each public calculation now runs on a budget of 2^19 units of work, charged as each exact value is built: one unit, plus `bits²/2^16` once the numerator or denominator passes 256 bits. The count depends on the operands alone, so a calculation is accepted or refused identically on every machine. Measured, a unit is 0.5 to 3.5 µs. Spent, the calculation fails with `ERR_ARITHMETIC_WORK_EXCEEDED`.

   | Calculation                                   | Units      | 0.6.0   | 0.7.0   |
   | --------------------------------------------- | ---------- | ------- | ------- |
   | Golden models (five)                          | 35 to 76   | < 35 ms | same    |
   | Sum of 250 quantities, model                  | 2 757      | 0.12 s  | same    |
   | Product of 20 quantities of 24 digits, model  | 18 850     | 0.06 s  | same    |
   | Product of 100 quantities of 6 digits, model  | 462 968    | 1.2 s   | same    |
   | Type A, 20 000 observations                   | 100 006    | 0.33 s  | same    |
   | Product of 50 quantities of 24 digits, model  | 730 361    | 1.1 s   | refused |
   | Product of 100 quantities of 24 digits, model | 11 671 366 | 20 s    | refused |
   | Continued fraction 60 deep, model             | 54 343 955 | 27 s    | refused |

   A model may also declare at most `⌈maxAstNodes / 2⌉` quantities (256 with the default), the most a formula can reference: quantities outside the formula were accepted without limit, and the covariance matrix, its factorization and the generalized Welch–Satterthwaite sums grow with the square and the cube of their number.

4. **First-order propagation said nothing where it does not hold.** `y = x²` at `x = 0` with `u(x) = 0.1` returned `u_c = 0`, `U = 0` and no diagnostic, though `y` has a standard deviation of `√2·u² = 0.014`. The same for `a·b` with both estimates at zero and for the cosine error of an alignment, `L(1 − cos θ)` at `θ = 0`. The engine now estimates the second-order term of JCGM 100:2008, 5.1.2, note, `Σ_i Σ_j ½ (∂²f/∂x_i∂x_j)² u_i² u_j²`, from the model itself: `f` at each estimate ± u gives `f_ii·u_i²`, the four corners of each pair give `f_ij·u_i·u_j`. When leaving the term out understates `u_c` by more than 5 % (the most EA-4/02 M:1999, 6.3, let rounding take from an uncertainty; M:2022 has no such clause and defers to ILAC-P14) the result carries `LINEARIZATION_SECOND_ORDER_SIGNIFICANT` with both figures and the quantities involved. An estimate within one standard uncertainty of where the model stops being defined (`√x` at `x = 0.01` with `u = 0.02`, `1/x` at `x = 0.1` with `u = 0.1`) carries `LINEARIZATION_INTERVAL_OUTSIDE_DOMAIN`. These are warnings: no number changes. The check runs in double precision, probes pairs for up to 24 quantities (1 104 evaluations) and each quantity alone beyond that, and leaves out quantities whose sensitivity the caller gave and models with non-smooth functions. It does not replace a Monte Carlo evaluation, and its silence does not prove a model linear.
5. **A literal with more than 120 fractional places was normalized to 18 digits.** Two formulas that differed past the 18th digit, and evaluated differently, shared a normalized formula, a normalized AST and an AST fingerprint. Literals and estimates are recorded with every digit; results are still rounded past 120 places.
6. **A malformed numeric input could leave as a raw `TypeError`, after running the caller's code.** The error for a numeric field that was given an object used `String(value)`: that calls the object's own `toString`, and an object with no prototype has none. Found by a fuzz of 4 684 calls over every public entry point with 36 kinds of value; 87 did not throw an engine error. An object or function is now named by its kind and never converted, and `stableHash`/`fingerprintText` refuse a non-string with an engine error. The same fuzz now finds one, a `Proxy` whose traps throw, which is the caller's code by construction.
7. **`estimate` and `value` on one quantity.** They are two names for one field; given both, the estimate was used and the value dropped. Refused with `INVALID_QUANTITY`.

`ENGINE_VERSION = "0.7.0"`, package version 0.7.0, new dossier directory, reference fingerprint `sha256:dff2845c…24afa`.

## Delta against 0.6.0

The five golden models: value, `u_c`, `ν_eff`, `k`, `U` and sensitivities identical to the last digit, under Node and under Bun. Only the fingerprints change. 23 of the 37 pinned source files keep their digest; one is new.

| Between Node 26 and Bun 1.4                                    | 0.6.0                     | 0.7.0     |
| -------------------------------------------------------------- | ------------------------- | --------- |
| Coverage factor, 138 pairs (ν, p)                              | 3 differ, last digit      | identical |
| `exp`, 3 000 000 arguments in [−745, 710]                      | 9.5 % differ by 1 ulp     | identical |
| `log`, 3 000 000 arguments in (0, 10]                          | 6.6 % differ by 1 ulp     | identical |
| `log10`, 3 000 000 arguments in (0, 1000]                      | 0.6 % differ, up to 2 ulp | identical |
| `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, non-integer power | differ, last digit        | differ    |

## What a caller can notice

- Under Bun, `k` and everything after it can move in the last digit, to the value Node already gave.
- A calculation that needs more than 2^19 units of exact arithmetic fails with `ERR_ARITHMETIC_WORK_EXCEEDED`, and a model with more than 256 quantities with `INVALID_INPUT_SHAPE`.
- A model can carry two new warnings; like every diagnostic they are part of the canonical result.
- A quantity with both `estimate` and `value` is refused.
- The details of an input error name an object by its kind (`"object"`) where they had its `toString`.
- Fingerprints of calculations whose canonical input held a number written with an exponent change beyond the version.

## Left as it is

- **`sin`, `cos`, `tan`, `asin`, `acos`, `atan` and a non-integer power** still go through `Math.*` and differ between runtimes in the last digit of about one evaluation in ten. Making them the engine's own is the same work as item 1 for seven more functions (argument reduction modulo π/2 and `pow` are the long ones); V8 no longer uses fdlibm for `sin` and `cos`, so there is no bit-for-bit oracle for those two and the port would be validated against mpmath alone. Limitation 2 of the dossier is rewritten to say exactly which functions are which.
- **A `Proxy` as an input object** runs its traps. An input is expected to be data.
- **The exact Type A standard uncertainty** is `s/√n` with two roundings; one would be at most a unit in the last place better and would move a golden value.
- **`(-8)^0.5` is `NON_FINITE_RESULT` and `sqrt(-1)` is `DOMAIN_ERROR`**, and the exponent limit is a limit on notation, as in 0.6.0.
- **The work budget is not an option.** Like the size cap it is a property of the engine version, so that a calculation is accepted or refused by the version alone.

## Tests

- math-engine 604 (15 files). New: `audit/math-engine-review-0.7.0.spec.ts` (24) and `numeric/elementary.spec.ts` (86: 80 arguments pinned bit for bit and compared with mpmath at 60 digits, a digest over 50 000 arguments, limits and special values). `scripts/elementary-reference.py` generates the reference rows.
- The runtime-independence case replaces `Math.exp`, `Math.log`, `Math.log1p`, `Math.log10`, `Math.sin`, `Math.cos` and `Math.pow` with functions that throw and requires the same coverage factors.
- Dependent suites: method-definition 194, method-templates 141 (example lab method fingerprint fixture bumped: `method:fce372b2… → method:20ece65d…`), apps/api 1434 (KAT pin 0.7.0; the start-up test REQ-CFG-2 does not use the engine and fails on a machine with a local `.env`), apps/local-server 205, apps/web 3341, apps/site 84 (example pin 0.7.0).

## Operator steps (production)

As for 0.6.0: deploy API, worker and web together, recompile and re-approve every published method (`ENGINE_VERSION_MISMATCH` blocks older snapshots until then), build the dossier, release a desktop build.

## References

- JCGM 100:2008 (GUM), 5.1.2, note (higher-order terms of the Taylor series).
- EA-4/02 M:1999, 6.3 (an uncertainty is not rounded down by more than 5 %; superseded: M:2022 has no rounding clause and defers to ILAC-P14 5.3).
- FreeBSD msun / fdlibm 5.3, `e_exp.c`, `e_log.c`, `s_log1p.c`, `e_log10.c` (Sun Microsystems, 1993).
- ECMA-262, 21.3.2 (`Math` functions are implementation-approximated).
