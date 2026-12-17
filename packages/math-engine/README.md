# @calibra-facil/math-engine

Secure, dependency-light, ESM-first TypeScript calculation engine for calibration formulas and GUM-aligned uncertainty propagation.

**Status:** stable. Every released `ENGINE_VERSION` has a versioned validation dossier in [`validation/math-engine/`](../../validation/math-engine/).

> **No warranty.** This package is provided "as is", without warranty of any kind, under the MIT License. The validation dossiers are technical references, not approvals: each laboratory that uses the engine is solely responsible for validating it for its own use (ISO/IEC 17025:2017 §7.2.2 and §7.11) and for the results it issues.

This package is the calculation core only — not a UI, report renderer, certificate generator, accreditation claim, legal-compliance claim, or substitute for laboratory method validation. It implements the GUM (JCGM 100:2008) methodology and is audit-friendly; regulated use relies on the validation evidence maintained per engine version (a fresh validation pass is expected on each `ENGINE_VERSION` bump).

## Test

```bash
pnpm --dir packages/math-engine test:run
pnpm --filter @calibra-facil/math-engine check-types
pnpm --filter @calibra-facil/math-engine run engine:pin:check
```

The package is consumed from source inside the monorepo (`main` is `./src/index.ts`): there is no build step and it is not published to npm. Its only runtime dependency is `@noble/hashes`.

## Basic formula evaluation

```ts
import { createCalculationEngine } from "@calibra-facil/math-engine";

const engine = createCalculationEngine({
  numericMode: "decimal",
  angleMode: "radian",
  maxExpressionLength: 2000,
  maxAstDepth: 256,
  maxAstNodes: 512,
  maxExponentMagnitude: 12,
  maxNumericInputLength: 512,
  maxSignificantDigits: 128,
});

const formula = engine.compileFormula(
  "((pontos_indicacao_antes_leitura_1 + pontos_indicacao_antes_leitura_2 + pontos_indicacao_antes_leitura_3) / 3)",
);

const result = formula.evaluate({
  pontos_indicacao_antes_leitura_1: 10.01,
  pontos_indicacao_antes_leitura_2: 10.03,
  pontos_indicacao_antes_leitura_3: 10.02,
});

console.log(result.value); // "10.02" in decimal mode
console.log(result.calculationFingerprint);
```

A `CompiledFormula` carries compatibility metadata, including the engine version, numeric mode, decimal precision, numeric/formula limits, canonical AST fingerprint, and options fingerprint. Passing a compiled formula to an engine with incompatible options fails with `INCOMPATIBLE_COMPILED_FORMULA`. Compile formulas with the same engine/options that will evaluate them, or pass formula text and let the target engine compile it. Compiled formula instances and their ASTs are frozen at runtime; evaluation also checks that the AST fingerprint still matches the stored audit metadata before executing. Engine boundaries only accept exact compiled-formula instances returned by this package; subclasses are rejected. `CompiledFormula` is exported from the root package as a TypeScript type, not as a runtime constructor. Formula and measurement-model result objects are frozen after calculation; measurement metadata and diagnostic details returned by measurement models are recursively frozen. Persist `canonicalResultJson` and fingerprints as the audit evidence.

## GUM-style measurement model

```ts
const uncertaintyResult = engine.evaluateMeasurementModel({
  formula: "((x1 + x2 + x3) / 3) + correction",
  quantities: {
    x1: { estimate: 10.01, standardUncertainty: 0.01, degreesOfFreedom: 9 },
    x2: { estimate: 10.03, standardUncertainty: 0.01, degreesOfFreedom: 9 },
    x3: { estimate: 10.02, standardUncertainty: 0.01, degreesOfFreedom: 9 },
    correction: {
      estimate: -0.005,
      standardUncertainty: 0.002,
      degreesOfFreedom: "Infinity",
      distribution: "normal",
      certificateId: "CERT-REF-2026-001",
    },
  },
  coverageProbability: 0.95,
});

console.log(uncertaintyResult.value);
console.log(uncertaintyResult.combinedStandardUncertainty);
console.log(uncertaintyResult.expandedUncertainty);
console.log(uncertaintyResult.uncertaintyBudget);
```

## Supported formula syntax

Allowed syntax is intentionally small: numeric literals, ASCII identifiers matching `[A-Za-z_][A-Za-z0-9_]*`, parentheses, unary `+` and `-`, binary `+`, `-`, `*`, `/`, `^`, and the functions `sqrt`, `abs`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `log`, `log10`, `exp`, `min`, `max`, `floor`, `ceil`, `round`, `if_zero(test, then, else)` (evaluates only the branch taken: `then` when `test` is exactly zero) and `student_t_inverse_2t(alpha, nu)` (two-tailed Student's t quantile, `t` with `P(|T| > t) = alpha`; `nu` is truncated to an integer, as spreadsheets' `TINV` does).

Trigonometric functions use radians only. There is no implicit degree mode.

Operator precedence follows conventional mathematical notation for exponentiation and unary minus: `-2^2` is interpreted as `-(2^2)` and returns `-4`; `(-2)^2` returns `4`; `2^-2` returns `0.25`.

Rejected syntax includes assignment, property access, object access, index access, matrices, imports, user-defined functions, callbacks, loops, recursion, random values, dates, locale-sensitive parsing, and anything outside the whitelist grammar.

## Security and runtime validation model

User formulas are data, not code. The engine uses a custom tokenizer, recursive-descent parser, AST validator, and evaluator. It does not use `eval`, `new Function`, `vm`, dynamic imports, or runtime code generation. Identifier names such as `__proto__`, `prototype`, `constructor`, `import`, `require`, `process`, and `globalThis` are rejected.

All external numeric values are validated before decimal expansion, including formula literals, formula inputs, quantity estimates, uncertainties, degrees of freedom, coverage factors, correlations, and covariances. The engine rejects `NaN`, `Infinity`, `-Infinity` except the explicit DOF sentinel, blank strings, malformed exponent strings, oversized strings, excessive significant digits, and exponents outside configured limits.

Public APIs validate malformed JavaScript inputs before property access and throw `CalculationEngineError` with stable codes rather than raw `TypeError`. Formula compile/evaluation options and the measurement-model root object use explicit allow-lists, so typos such as `coverageProbablity`, `correlation`, `rejectUnusedInput`, or unsupported fields fail instead of being ignored. Metadata is flat and limited to string, finite number, boolean, or null. Dangerous keys such as `__proto__`, `prototype`, `constructor`, `toString`, and `valueOf` are rejected. A value that is rejected is never converted to text through its own `toString`: an error names an object by its kind.

## Numeric and determinism model

`numericMode: "decimal"` uses an internal deterministic decimal/rational representation for decimal literals and core arithmetic. Addition, subtraction, multiplication, division, and integer powers are represented exactly where practical. In measurement models, nominal decimal estimates are preserved for evaluation and audit output.

**What is exact and what is float64.** In `decimal` mode the following are exact (arbitrary-precision rationals over `BigInt`): evaluating the formula with `+ − × ÷` and integer powers, symbolic sensitivity coefficients, the Type A mean and sum of squared deviations, and the canonical text of every value (exact expansion up to 120 fractional places, then exact half-up rounding of the rational to `decimalPrecision`). An exact value becomes a double only where it has to, and then it is the nearest one (ties to even), square roots included. Everything computed after a square root or a quantile is **IEEE-754 binary64**, not exact: the Type A standard deviation and the standard uncertainty of the mean, Type B divisors (√3, √6, √2), the combined variance `uc²` (GUM Eq. 10/13, summed in double from the exact sensitivities and the double standard uncertainties), `uc = √uc²`, the Welch–Satterthwaite `ν_eff`, the Student's t coverage factor `k` and `U = k·uc`. The last digit of those results therefore reflects double precision (relative error of the order of 1e-16 per operation); the validation dossier lists this as a declared limitation. Transcendental functions and numerical differentiation also use JavaScript `Math` / IEEE-754 double precision. Numerical sensitivity fallback emits a diagnostic; its stencil spans the estimate ± the quantity's standard uncertainty (JCGM 100:2008, 5.1.3, note 2). If nominal values needed for differentiation are outside the safe double-precision range, the engine rejects the model and requires explicit sensitivity coefficients.

**Determinism scope.** Exact decimal arithmetic (`+ − × ÷` and integer powers), `sqrt`, `exp`, `log`, `log10` and the quantiles of the normal and Student's t distributions are bit-for-bit reproducible across runtimes: a model built from them has the same value, `u_c`, `ν_eff`, `k`, `U` and fingerprints under Node, Bun and a browser. `exp`, `log`, `log1p` and `log10` are the engine's own (`src/numeric/elementary.ts`, after FreeBSD's msun), written with the four IEEE-754 operations; they return, bit for bit, what V8's `Math` returns, at most 0.84 ulp from the true value (1.8 for `log10`). `sin`, `cos`, `tan`, `asin`, `acos`, `atan` and a power with a non-integer exponent still go through `Math.*`, which ECMA-262 leaves implementation-approximated, so their last ULP — and therefore the canonical output string and fingerprint of a formula that uses them — may differ between JavaScript engines (measured between V8 and JavaScriptCore: about one evaluation in ten). For those, results are deterministic _per runtime_. The exponent limit (`maxExponentMagnitude`) applies to user-supplied literals and inputs only — engine-computed values (transcendental results, GUM outputs) are not constrained by it. It is a limit on exponent notation (`1e-13` is refused under the default of 12, `0.0000000000001` is not; size is bounded by `maxNumericInputLength` and `maxSignificantDigits`), and on the exponent of a power when it is a literal (`x^13`, `x^-13`); an exponent that is an expression is checked when it is evaluated. A JavaScript number given as input is read in plain positional notation, so it is accepted or refused like the same value written out.

**Formula limits.** `maxAstNodes` (default 512) bounds the size of the tree and `maxAstDepth` (default 256, at most 500) its depth. A chain of operators of one precedence is as deep as it is long (`a + b + c` is three levels), so with the defaults a plain sum can have 256 terms. The parser applies `maxAstDepth` to nesting (parentheses, unary signs, powers, call arguments) before the tree exists; the validator applies it to the tree.

**Work limits.** An exact value is capped at 2^16384. A calculation is capped too: each public call (`evaluate`, `evaluateMeasurementModel`, `typeAFromRepeatedObservations`) runs on a budget of 2^19 units of exact-arithmetic work, charged as each exact value is built (one unit, plus `bits²/2^16` once its numerator or denominator passes 256 bits), and fails with `ERR_ARITHMETIC_WORK_EXCEEDED` when it is spent. The count depends on the operands alone, so the same calculation is accepted or refused on every machine. A unit is 0.5 to 3.5 µs; ordinary models spend a few hundred (the five golden models 35 to 76, a sum of 250 quantities 2 757). Without it a product of 100 quantities of 24 digits, inside every other limit, held one core for 20 s. A measurement model declares at most `⌈maxAstNodes / 2⌉` quantities (256 by default), the most a formula can reference.

`numericMode: "number"` uses native IEEE-754 binary64 numbers and returns numbers. `numericMode: "decimal"` returns canonical decimal strings. Rounding for display is separate from internal calculation; the core does not round user inputs in the calculation. `decimalPrecision` is the number of significant digits of the canonical text where the text has to be rounded: every value in number mode; in decimal mode, a non-terminating rational or one with more than 120 fractional places (a terminating value within that prints in full, and `toExactString` always does).

## GUM propagation model

The engine evaluates `Y = f(X1, X2, ..., Xn)`, computes sensitivity coefficients symbolically where practical (evaluated with exact rational arithmetic in decimal mode), combines uncertainty using `uc² = ΣΣ ci cj u(xi,xj)`, supports covariance/correlation terms, computes Welch-Satterthwaite effective degrees of freedom, and computes expanded uncertainty `U = k * uc`.

When correlations or covariances are declared, `ν_eff` uses the Welch-Satterthwaite generalization for correlated components (Castrup, _A Welch-Satterthwaite Relation for Correlated Errors_, 2010/rev. 2020, Eq. 46; cf. Willink, Metrologia 44 (2007) 340) — `generalizedWelchSatterthwaiteDegreesOfFreedom`, which reduces to GUM Eq. G.2b when every correlation is zero. Set `correlatedDegreesOfFreedom: "diagonal"` on the model to keep the diagonal-only G.2b form (the pre-0.4.0 behaviour); the engine then emits `WELCH_SATTERTHWAITE_CORRELATION_LIMITATION`. The relation carries the shared-index cross-products (`2 Σ_i (1/ν_i) Σ_{j<k, j,k≠i} ρ_ij ρ_ik b_i² b_j b_k`), which only appear when a quantity takes part in more than one relationship; the correlation matrix is validated as positive semidefinite before it is used, including when the helper is called directly. The option is ignored, and not fingerprinted, when no relationship is declared — an empty `correlations`/`covariances` collection declares none.

For GUM propagation, non-smooth functions such as `abs`, `floor`, `ceil`, `round`, `min`, `max`, and `if_zero` are rejected by default. They are allowed only when every formula variable has an explicit `sensitivityCoefficient` and the caller sets `allowNonSmoothWithExplicitSensitivities: true`.

First-order propagation says little where a sensitivity vanishes or changes over the reach of an input's uncertainty: `y = x²` at `x = 0` has `c = 0` and `u_c = 0`. The engine estimates the second-order term of JCGM 100:2008, 5.1.2, note (`Σ_i Σ_j ½ (∂²f/∂x_i∂x_j)² u_i² u_j²`) by evaluating the model at each estimate ± u and at the four corners of each pair, and emits `LINEARIZATION_SECOND_ORDER_SIGNIFICANT` when leaving it out understates `u_c` by more than 5 %, and `LINEARIZATION_INTERVAL_OUTSIDE_DOMAIN` when the model cannot be evaluated at an estimate ± u. These are warnings: no result changes, and no warning does not prove a model linear (the check runs in double precision, assumes independent inputs, probes pairs for up to 24 quantities, and leaves out quantities with a caller-given sensitivity and models with non-smooth functions).

Repeated observations cannot be combined with `standardUncertainty` or Type B source fields on the same quantity. `estimate` and `value` are two names for one field: a quantity gives one of them. Model repeatability and other uncertainty sources as separate quantities so each contributes to the budget with its own degrees of freedom.

Type B distributions are validated at runtime. Supported values are `normal`, `rectangular`, `uniform`, `triangular`, `u-shaped`, `arcsine`, and `custom`. Ambiguous configurations are rejected: for example, `normal + halfWidth` and `custom + halfWidth` without an explicit divisor fail with structured errors.

Units are metadata labels only. The package does not implement dimensional algebra or unit compatibility checks.

## Auditability

Formula results and measurement-model results include normalized formula text, normalized AST, formula fingerprint, calculation fingerprint, diagnostics, and canonical result JSON (a formula evaluation has no diagnostics of its own: its list is empty; the measurement model reports how each sensitivity was obtained and what was assumed). Fingerprints use SHA-256 (via `@noble/hashes`, a synchronous pure-JavaScript implementation that runs identically in Node, Bun, the browser, and the container worker) over canonical JSON, prefixed `sha256:` / `ast-sha256:`. Canonical JSON serializes numbers in their shortest round-tripping form, so distinct double values never collapse to the same fingerprint. Formula literals and input estimates are recorded with every digit; a result with more than 120 fractional places is rounded to `decimalPrecision`. The digest gives preimage and collision resistance suitable as audit integrity evidence; it is still traceability metadata, not a signed attestation of authorship.

## Validation gates

Each `ENGINE_VERSION` is validated by a dossier under [`validation/math-engine/v<version>/`](../../validation/math-engine/) whose `manifest.json` is checked by the test suite (`src/audit/`):

- `engine-dossier-gate.spec.ts`: `ENGINE_VERSION` equals the dossier's `\docVersion` and the manifest's version, and the reference formula reproduces the pinned fingerprint under `METHOD_ENGINE_OPTIONS`.
- `engine-source-pin.spec.ts`: `ENGINE_VERSION` equals this package's `version`; the SHA-256 of every non-test source file under `src/` equals the `sourcePin` recorded in the manifest (CRLF normalised, per-file digests listed so a failure names the changed files); and five golden measurement models reproduce, to the last digit, the value, `uc`, `ν_eff`, `k`, `U`, sensitivities and calculation fingerprint recorded in `propagationGoldens`. The hash pins the code to the version; the version string is not derived from it, because certificates and dossiers cite it. Any byte change to the engine source, a comment or a reformat included, fails the pin: a deliberate release bumps `ENGINE_VERSION` and `version` together, adds `validation/math-engine/v<new>/` with its own manifest, and runs `pnpm --filter @calibra-facil/math-engine run engine:pin` (`engine:pin:check` is read-only). The script refuses to rewrite evidence already pinned for a version.
- `numeric/elementary.spec.ts`: the double `exp`, `log`, `log1p` and `log10` return for 80 arguments, pinned bit for bit (the same under Node and Bun) and compared with mpmath at 60 digits (`scripts/elementary-reference.py`).
- `gum/ea-4-02-examples.spec.ts`: the worked examples of EA-4/02 M:2022 (S2 to S7, S9 to S13 and Table E.1) as an external oracle, compared at half a unit of the last published digit; where the document's own arithmetic differs from the exact result the deviation is declared with its reason.

## Documentation

- [`validation/math-engine/`](../../validation/math-engine/): the validation dossier of each version (`dossier.tex`, `manifest.json`).
- [`docs/audits/`](../../docs/audits/): the audit records and the release note of each version.
- [`apps/docs/content/docs/incerteza/motor-matematico.en.mdx`](../../apps/docs/content/docs/incerteza/motor-matematico.en.mdx): what the engine computes, for technical managers and assessors.
- [`apps/docs/content/docs/desenvolvimento/motor-matematico.en.mdx`](../../apps/docs/content/docs/desenvolvimento/motor-matematico.en.mdx): versions, dossiers and the release procedure.
- [`apps/docs/content/docs/metodos/formulas.en.mdx`](../../apps/docs/content/docs/metodos/formulas.en.mdx): the formula syntax as a method author uses it.
