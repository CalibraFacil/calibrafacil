# The engine's wire protocol, version 1.4

What a request and a response look like, which errors and diagnostics exist, how fingerprints are made, and which limits hold. [`SPEC.md`](./SPEC.md) says what the engine computes; this file says how it is asked and how it answers (SPEC sections 5, 8, 9 and 10, and the data of sections 3, 4, 6 and 7). Where the two differ, SPEC wins and this file is wrong. The code is `crates/engine/src/v1/protocol/`; tests there read the tables of this file and fail when the code and the file disagree.

## 1. Conventions

- **One request, one response, both JSON text** (RFC 8259, UTF-8). A request is read in one pass into typed data; there is no generic tree and no recursion on the depth of the input.
- **A number is a decimal.** Wherever a number is expected, a request carries a JSON number or a JSON string of decimal text, and nothing else. The text is the number grammar of RFC 8259, section 6, for both: an optional `-`, digits with no leading zero, an optional fraction, an optional exponent. `+5`, `.5`, `5.`, `01`, `NaN`, `Infinity`, `1,5` and ` 1` are not numbers. A number is **never converted to a float**: it is read as the digits written (`0.1` is one tenth) and kept as `±digits × 10^exponent` with the digits stripped of leading and trailing zeros, together with whether it came as a number or as text. **Every number accepted is an exact value of the engine** (SPEC 10: numerator and denominator below 2^16384): its leading digit is at most 10^4931 and its last non-zero digit at least 10^−4932, so `9.99e4931` and `1e-4932` are accepted and `1e4932`, `1e-4933` and `1.5e-4932` are not (`ERR_INVALID_NUMBER`, reason `exponent`). The bound on the small side is the last digit, not the leading one: 501 digits written `7.77…7e-4432` end at 10^−4932 and are accepted, `7.77…7e-4433` are not. Reading a number therefore never fails later for its size; a value computed from numbers (the half-width of two limits, a formula's result) can.
- **One text rule for every number** (SPEC 2.3): `c × 10^e` with `c` an integer not divisible by ten, by the General Decimal Arithmetic to-scientific-string, except that an integer of at most 34 digits is written in full (`20`, `100`, not `2E+1`); zero is `0`. Results use it after RN34, the canonical form of an input in a fingerprint without the rounding.
- **No response holds a JSON number.** Every value, every count, every parameter is a string, and a metadata value is a string, a boolean or `null` (section 4.1: a number there is refused when the request is read), so a client never has to read back a JSON number it might not hold exactly. **Every number of a response, every count, every seed and every numeric parameter of an error or a diagnostic is canonical text by SPEC 2.3** (the rule above; a computed value after its rounding), so equal numbers are equal strings.
- **Infinite degrees of freedom** are the text `Infinity`, in a request (`"degreesOfFreedom": "Infinity"`, besides a positive number) and in a response. Leaving `degreesOfFreedom` out means the source's default: `n − 1` for Type A (n the observations of its series), infinite for every other source. The reader resolves it, so that an absent member and the default written out (`Infinity`, or `n − 1` for Type A) are one input. `null` in a response is a quantity that does not exist (the share of a zero variance).
- **A path** names a field of the request: `input.quantities.r.uncertainty.halfWidth`, `input.relationships[2].between[1]`, `input.steps[3].formula`, `options.formulaLimits.maxAstNodes`. A name that is not `[A-Za-z_][A-Za-z0-9_]*` is written `input.metadata["a.b"]`. The path of an error about the request as a whole (its size) is the empty string.
- **Defaults are resolved when the request is read.** A request that spells a default out is the same request, with the same fingerprint, as one that leaves it out. One default is not resolved by the reader: the cap on trials of an adaptive Monte Carlo run that states none is the model's own (4.4), which only the compiled model determines; it stays absent in the request and in the input fingerprint, which holds the model that determines it, and the response states it (`trialCap`).
- **Transport.** The module (`crates/module`) reads requests from standard input, **one request per line** (lines end with `\n`; a last line without it is a request too), and writes **one response line per request, in the order of the requests**: line n of the output answers line n of the input. A request holds no raw line feed: JSON never needs one (a line feed inside a string is the escape `\n`, and whitespace between tokens can be a space). An **empty line** is a request like any other and is answered `ERR_JSON_SYNTAX` (`reason` `unexpected_end`, `offset` `0`, path empty); nothing is skipped, so n lines get n answers. A line longer than `requestBytes` (section 10, the line without its `\n`) is not read beyond that limit and not parsed: it is answered `ERR_REQUEST_TOO_LARGE` (path empty, `maximum` the limit), and the next line is answered normally. An empty input has no lines and gets no output.
- **No nulls, no aliases.** `null` is a value only in metadata. A field has one name, and a synonym of it (`value` for `estimate`, `coefficient` or `correlation` for `value`, `symbols` for `between`) is an unknown field.

## 2. Reading a request

### 2.1 Strictness

The reader refuses, with the code in brackets: text that is not JSON (`ERR_JSON_SYNTAX`: a trailing comma, single quotes, a leading `+`, a bare control character in a string, an unknown escape, a number outside the grammar, a BOM); a repeated key in one object (`ERR_DUPLICATE_KEY`); a lone surrogate escape such as `"\ud800"` (`ERR_LONE_SURROGATE`); bytes that are not UTF-8 inside a string (`ERR_INVALID_UTF8`); data after the value (`ERR_TRAILING_DATA`); nesting beyond the limit (`ERR_NESTING_TOO_DEEP`); a member the schema does not name (`ERR_UNKNOWN_FIELD`). A byte outside a string that is not JSON is a syntax error, so UTF-8 is checked where text can be: inside strings, in document order.

### 2.2 The first error in document order

Validation reports **one** error, the first in document order. Precisely:

1. The size of the request is known before the first byte is read and comes before everything.
2. An error found *at a token* is at that token: a syntax error, a wrong type, an unknown or repeated member, an invalid number, a value out of range, an unknown `kind`.
3. An error that is an *absence or a relation between members* is found where the object that holds everything it depends on **ends**, and ranks there, after every error inside that object:
   - a required member that is missing (`ERR_MISSING_FIELD`, path = the member that is missing);
   - neither of two alternatives given (`ERR_MISSING_ONE_OF`, path = the object);
   - a symbol of a relationship that names no quantity (`ERR_UNKNOWN_SYMBOL`): found at the end of `input`, because `quantities` may come after `relationships`;
   - the `estimate` of a quantity whose source is not Type A.
   Several absences in one object are reported in the order of the schema (the order of the tables below); a missing member comes before a missing alternative (`coverageProbability` or `coverageFactor`), which comes before a cross-reference.
4. Two members of which only one may be given (`ERR_EXCLUSIVE_FIELDS`) are an error at the **second** of them, in document order; except the two coverage probabilities of a model and of its Monte Carlo run (4.4), members of two different top-level members, which are always at `options.monteCarlo.coverageProbability`, found where the request ends.
5. A relationship entry is checked when it ends, in this order: absent members, the pair is two different symbols, a correlation is within [-1, 1], the pair is new.
6. The members of an object that has a tag (`op` of the request, `kind` of an uncertainty source, of a relationship, of a Monte Carlo run) are read in one pass whatever the position of the tag: the tag is found first, by reading past the members before it (checked for syntax and limits), and the object is then read again from its start, member by member, in document order. **If the tag is missing or unknown, the members of that object are not examined**; the error is the tag's. A tag that is not a string is `ERR_WRONG_TYPE` at the tag.
7. **A worksheet's names are one namespace** (`formula.evaluateSteps`, 4.3.1): the names of `values` and the `name` of every step. A name that repeats one met before it in document order is `ERR_DUPLICATE_ITEM` **at the token of the second name**, found when that name is read: at `input.steps[i].name` when `values` comes first or when it repeats an earlier step, at `input.values.x` when `steps` comes first and a value repeats a step. It ranks there, before anything later in the request, and after a name that is not a symbol (`ERR_INVALID_IDENTIFIER` at the same token comes first) and, for a value, after the repeated key and the collection limit of `values` itself. An empty `steps` is `ERR_TOO_FEW_ITEMS` at `input.steps`, where the array ends; a step without `name` or `formula` is `ERR_MISSING_FIELD` where the step ends, `name` before `formula`.

A consequence worth knowing: a syntax error after a semantic error is never reported, because the reader stops at the first. A semantic error after a syntax error cannot exist.

### 2.3 Cost

The reader looks at every byte of a request at most three times (the request; the stretch before a tag, read again; the stretch of one uncertainty source before its `kind`, read again). It allocates only what the typed data holds: strings are borrowed from the request until they are stored. A key lookup in an object is a binary search or a bit test, never a scan of the other keys; the duplicate check of a worksheet's names is a lookup in two ordered sets of at most 16 384 and 4 096 names. Measured values are in section 12.

## 3. The envelope

```json
{ "op": "model.evaluate", "options": { }, "input": { } }
{ "ok": true,  "result": { } }
{ "ok": false, "error": { "code": "ERR_…", "path": "input.quantities.x.estimate", "params": { }, "message": "…" } }
```

`op`, `options` and `input` may come in any order. `options` is allowed only where the table says so and is always optional; `input` is required wherever the operation has one.

| `op` | `options` | `input` |
| --- | --- | --- |
| `info` | no | no |
| `formula.check` | `formulaLimits`, `tree` | formula, optional allowed names (4.2) |
| `formula.evaluate` | `formulaLimits` | formula, values (4.3) |
| `formula.evaluateSteps` | `formulaLimits` | values, named steps (4.3.1) |
| `model.evaluate` | `formulaLimits`, `secondOrder`, `monteCarlo` | the model (4.4) |
| `model.evaluateJoint` | `formulaLimits`, `secondOrder`, `monteCarlo` (a fixed run) | several measurands over one table of quantities (4.4.1) |
| `model.estimate` | `formulaLimits`, `secondOrder`, `monteCarlo` (required) | the model, as `model.evaluate` (4.4.2) |
| `curve.fit` | no | a least-squares fit of a model linear in its parameters (4.8) |
| `uncertainty.typeA` | no | observations (4.6) |
| `uncertainty.typeB` | no | one uncertainty source (4.5) |
| `statistics.coverageFactor` | no | 4.7 |
| `statistics.studentTQuantile` | no | 4.7 |
| `statistics.studentTCdf` | no | 4.7 |
| `statistics.normalQuantile` | no | 4.7 |
| `statistics.welchSatterthwaite` | no | 4.7 |
| `statistics.dominantCoverageFactor` | no | 4.7 |

The `message` of an error is English rendered from `code` and `params` by one function; it is not part of anything that is hashed. The `result` of a success holds, besides the members of section 5, `diagnostics`, `inputFingerprint`, `resultFingerprint` and `build` (`{ "engineVersion": … }`, section 8); `info`'s holds none of them. A host that knows the SHA-256 of the module it loaded records it as `build.moduleSha256` beside `build.engineVersion` (the module cannot hold its own digest, section 8.2).

## 4. Schemas of the requests

Types: **decimal** is a number as in section 1; **integer** is a decimal that is a whole number; **symbol** is a string `[A-Za-z_][A-Za-z0-9_]*` of at most 256 bytes; **text(n)** is a string of at most *n* bytes. "Required" means the member must be present; the rule for each is checked where it is read.

### 4.1 A quantity (`input.quantities.<symbol>` of `model.evaluate`)

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `estimate` | decimal | unless the source is Type A `observations` whose readings are the ones averaged | for such a series the estimate is the exact mean unless one is given; a Type A source by its standard deviation or variance, or with `averagedReadings` other than its count, states a separate series, and needs the estimate |
| `uncertainty` | tagged object (4.5) | yes | one source, one way |
| `degreesOfFreedom` | decimal or `"Infinity"` | no (yes for Type A by its standard deviation or variance) | greater than 0; absent: `n − 1` for Type A `observations`, else infinite. An unknown field on an `influences` source (its degrees of freedom are its influences'), found where the quantity ends |
| `sensitivity` | decimal | no | an explicit sensitivity coefficient. An unknown field on an `influences` source, found where the quantity ends, and in `model.evaluateJoint`, at its token |
| `unit` | text(256) | no | carried to the result |
| `source` | text(256) | no | where the value comes from; carried |
| `certificateId` | text(256) | no | carried |
| `calibrationDate` | text(256) | no | carried, not interpreted |
| `notes` | text(4096) | no | carried |
| `metadata` | object of at most 32 entries | no | flat: each value is a string (≤ 4096 bytes), a boolean or `null`; a number is `ERR_WRONG_TYPE` (`expected` `metadata value`, `found` `number`): write it as a string; carried |

The last six rows are **metadata**: they are carried to the result untouched, and they enter no fingerprint, because nothing in them can change a number.

### 4.2 `formula.check`

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `input.formula` | text(20000) | yes | the grammar of SPEC section 3 |
| `input.variables` | array of symbol, at most 256 | no | the names the formula may use; none listed twice |
| `options.formulaLimits` | object (section 9) | no | lowers limits; cannot raise any |
| `options.tree` | boolean | no | default `true`; `false` leaves the `tree` member out of the result. In no fingerprint |

### 4.3 `formula.evaluate`

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `input.formula` | text(20000) | yes | |
| `input.values` | object symbol → decimal, at most 256 | yes | `{}` for a formula with no variable |
| `options.formulaLimits` | object | no | |

### 4.3.1 `formula.evaluateSteps`

A worksheet in one call: named formulas evaluated in order over one set of values.

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `input.values` | object symbol → decimal, at most 16 384 | yes | may be `{}` |
| `input.steps` | array of 1 to 4 096 steps | yes | in the order they run |
| `options.formulaLimits` | object (section 9) | no | applies to each formula on its own |

A **step** is `{ "name": symbol, "formula": text(20000) }`, both required. A step's name is neither a value's name nor the name of an earlier step (`ERR_DUPLICATE_ITEM`, section 2.2, rule 7); this, the shapes and the limits are the only rules that refuse the whole request. The request size and the work budget bound a worksheet: 4 096 steps of short formulas fit the request, formulas at their cap of 20 000 bytes fill it at about 800 steps, and a worksheet that spends the budget stops reading its formulas (below).

What the calculation does (the request layer documents it; the calculation layer implements it):

- **The steps run in order.** A step's formula may name the values and the steps before it that succeeded; it sees each by its exact value (a step's value is the exact or RN34 value its evaluation produced, not its text).
- **The values are a context, not the arguments of one formula**: unlike `formula.evaluate`, a value that no step uses is not an error, and a step need not use any value.
- **A step fails on its own**, with any calculation code of section 6, and the later steps still run. A formula that does not parse, or breaks a formula limit, fails its step (`ERR_FORMULA_SYNTAX`, `ERR_FORMULA_LIMIT`, `ERR_UNKNOWN_FUNCTION`, `ERR_WRONG_ARITY`), as does a value the step cannot compute (`ERR_DOMAIN`, `ERR_DIVISION_BY_ZERO`, `ERR_RESULT_RANGE`, `ERR_ROUNDING_UNDECIDED`). A name that is neither a value nor an earlier step (a later step's name included) is `ERR_UNKNOWN_IDENTIFIER`, with every such name of the formula (`identifiers`, in UTF-16 order) and the first of them (`identifier`).
- **A step that names an earlier step that failed** fails with `ERR_DEPENDENCY_FAILED`, `step` = the failed name (among several, the first in UTF-16 order of the names), without being evaluated. Its formula is read first: a formula that is not read fails with its own code, whatever names it holds. A name that is not there comes before a failed one: a step that holds both is `ERR_UNKNOWN_IDENTIFIER` (a missing name is a mistake of the worksheet whatever the values; a failed dependency is a consequence). A step that does not name a failed step is unaffected by it.
- **The work budget is one for the request** (SPEC 10), and reading a formula is charged to it (its literals: SPEC 10): the step during which it is spent, and every step after it, fail with `ERR_WORK_EXCEEDED`. A step after it is not read at all, so it enters the input fingerprint with its text (8.1), and the rest of the worksheet costs nothing.
- The error of a step has the path `input.steps[i].formula`.
- `ERR_INTERNAL` is never the outcome of one step: it fails the whole request.

### 4.4 `model.evaluate`

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `input.formula` | text(20000) | yes | |
| `input.quantities` | object symbol → quantity (4.1), 1 to 256 | yes | |
| `input.relationships` | array of at most 32 640 entries | no | each entry below |
| `input.coverageProbability` | decimal | exactly one of the two | strictly between 0 and 1; the probability of the coverage interval |
| `input.degreesOfFreedomRule` | `truncated` or `fractional` | with `coverageProbability` | the degrees of freedom k is taken at (SPEC 4.3): `truncated`, the reported ν_eff truncated to the next lower integer (EA-4/02 M:2022 E2 c), NIT-DICLA-021 E.2 c), GUM G.6.4), refused below 1 (`ERR_DEGREES_OF_FREEDOM_BELOW_ONE`); `fractional`, the reported ν_eff itself. There is no default; another text is `ERR_UNKNOWN_VARIANT` (`value`, `allowed`). Missing beside `coverageProbability` is `ERR_MISSING_FIELD`, found where `input` ends; beside `coverageFactor` it is `ERR_EXCLUSIVE_FIELDS` at the second of the two, `fields` = `["coverageFactor", "degreesOfFreedomRule"]` |
| `input.coverageFactor` | decimal | exactly one of the two | greater than 0; the model fixes k, used as given. Neither, or both, is an error: there is no default |
| `options.formulaLimits` | object | no | |
| `options.secondOrder` | boolean | no | default `true`: the assessment of SPEC section 6 |
| `options.monteCarlo` | tagged object | no | absent: no Monte Carlo run |

A **relationship** entry:

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `kind` | `correlation` or `covariance` | yes | |
| `between` | array of two symbols | yes | two different quantities; the pair is new (`(a, b)` is `(b, a)`); both must be quantities |
| `value` | decimal | yes | a correlation is within [-1, 1]; a covariance is any decimal |

`options.monteCarlo` is tagged by `kind` (the rules of the run below the table):

| `kind` | Field | Type | Required | Rule |
| --- | --- | --- | --- | --- |
| `fixed` | `trials` | integer | yes | 1 000 to 10 000 000 |
| `fixed` | `seed` | integer | no | 0 to 2^64 − 1; absent: derived from the input fingerprint (SPEC section 7) |
| `adaptive` | `significantDigits` | integer | yes | 1 to 4 |
| `adaptive` | `maxTrials` | integer | no | 1 000 to 10 000 000; absent: the model's own cap, min(10 000 000, the trials `monteCarloWork` allows this model) |
| `adaptive` | `seed` | integer | no | as above |
| either | `coverageProbability` | decimal | when the model states `coverageFactor` | strictly between 0 and 1, at most 18 decimal places; the probability of the run's intervals and of its validation; refused when the model states `coverageProbability` |
| either | `maxWork` | integer | no | 1 to `monteCarloWork` (500 000 000): the run's work limit, in units of one arithmetic instruction; absent: `monteCarloWork`, and `monteCarloWork` written out is that default, one input (contract 1.4) |

The rules of a run that relate its options to the model need no calculation, so they are the reader's. Each is found where the request object ends and ranks there (2.2, rule 3), in this order:

1. **The probability of the run** (SPEC 7): a model that fixes its coverage factor states none, so the run needs its own: without it, `ERR_MISSING_FIELD` at `options.monteCarlo.coverageProbability`. A model that states `coverageProbability` may not be given a second: `ERR_EXCLUSIVE_FIELDS` at `options.monteCarlo.coverageProbability` whatever the order of `input` and `options` (a relation between two top-level members, found where the request ends: 2.2, rule 4), `fields` = `["input.coverageProbability", "options.monteCarlo.coverageProbability"]`.
2. **A probability the run can hold**: the run keeps it as a ratio of 64-bit integers, so it takes a probability of **at most 18 decimal places**. More is `ERR_INVALID_PROBABILITY` with `reason: "precision"` at the probability's field: at `options.monteCarlo.coverageProbability` where that token is read (a fault of the token alone), at `input.coverageProbability` here, and only when a run is asked for.
3. **Trials**: a fixed run needs at least the trials for which the coverage interval exists, M > 1/(2(1 − p)) (JCGM 101 7.7.2: q + 1 ≤ M with q = ⌊pM + ½⌋), and at least 1 000; an adaptive run's cap (given or the default) leaves room for its first ten batches of max(⌈100/(1 − p)⌉, 10 000) trials (7.9.4). Fewer is `ERR_OUT_OF_RANGE` at `options.monteCarlo.trials` (`maxTrials`), `minimum` the trials needed, `maximum` 10 000 000 (`minimum` above `maximum` says that no run at this probability is possible).

**The work of a run** is the calculation's (SPEC 7, 10), counted against **its limit**: the request's `maxWork`, else `monteCarloWork` (section 10). A trial costs its static work, the weighted instructions of the compiled model and the deviates of its inputs (`mc::cost`: units of one arithmetic instruction, about a nanosecond natively), and at most its **bound**, the static work and the most its data-dependent paths can add: the long reduction of the argument of each `sin`, `cos` or `tan` (from 2²⁰·π/2 on, 150 units) and the Student t inverse at its most iterations. **A run starts a trial only when the work so far and that trial's bound stay within the limit**, so a run's work never exceeds its limit, whatever the draws (contract 1.4; up to 1.3 the trial that passed the limit was evaluated). The price of a run of T trials is (T − 1) times the static work and one bound. A fixed run whose trials, or an adaptive run whose stated cap, the limit cannot price is refused before the first draw: `ERR_WORK_EXCEEDED` at `options.monteCarlo`, `maximumTrials` the most trials this model may have. What a trial costs beyond its static work is counted as it is spent, as a function of the draws, never of a clock: a fixed run that cannot start its next trial stops there, `ERR_WORK_EXCEEDED` at `options.monteCarlo`, `trials` the trials it had evaluated. An adaptive run ends there, not stabilized, with the trials it has (`DIAG_MONTE_CARLO_NOT_STABILIZED`, `reason` `work`); one that stops before its first batch is complete is refused as the fixed one. An adaptive run that states no cap has the model's own: as many trials as the limit prices, at most 10 000 000; the result states it as `trialCap`. Every run states the work it did (`work`) and its limit (`workLimit`), the guarantee: `work` is never above `workLimit`. A stated cap the limit cannot afford is refused as above, never lowered; a model so dear that its own cap cannot hold the first ten batches is `ERR_WORK_EXCEEDED` too. A run whose sample does not fit in the module's memory is `ERR_WORK_EXCEEDED` at `options.monteCarlo` with no parameters.

**The model sampled** is the formula, plus c·(X − x) for each quantity the formula does not use (its explicit sensitivity c, SPEC 7); an explicit coefficient on a quantity the formula does use is not applied.

**The validation** of JCGM 101 clause 8 compares y ± U (U with the model's k, fixed or not) and, when the second-order assessment gave u₂, y₂ ± k·u₂, with the probabilistically symmetric coverage interval at the run's probability, δ of 7.9.2 being formed from the standard uncertainty of the result compared (u_c, or u₂; the run's u(y) where that is zero) at the adaptive run's `significantDigits`, or at two digits in a fixed run, and gives for each endpoint its side and its state and a verdict of three values that takes the run's own standard error of each endpoint into account, all decided in exact arithmetic (section 5, SPEC 7). **The adaptive run** aims at δ/5 (JCGM 101 8.2), with δ of its stopping test the finer of the δ of the exact GUM u_c and that of the run's own u(y) (with u_c zero, u(y)'s), within its cap on trials; it reports the tolerance it reached.

**The seed** given, or derived: the first 64 bits of the input fingerprint (8.1), that is its first sixteen hexadecimal digits read as a big-endian unsigned integer. The fingerprint holds every number of the model and the options of the run without a seed, so a request gives the same run wherever it is sent, and the response's `seed` reproduces it. Every input is drawn from its own stream, the first 64 bits of the SHA-256 of its quantity's symbol (Philox's counter is the trial, the stream and the block of two draws, the key the seed), the quantities joined by a non-zero covariance being one multivariate Gaussian input on the stream of the first of them in budget order; a quantity the formula does not use draws for its linear term. So a quantity draws the same numbers in every run that has it under the same seed (SPEC 4.4, 7). Two inputs whose streams coincide are `ERR_DUPLICATE_ITEM` at `input.quantities.<second>` (`item` the second symbol), found before the first draw. A trial where the model is undefined is left out and counted (`DIAG_MONTE_CARLO_UNDEFINED_DRAWS`).

**A run that is not reported** (SPEC 7). Binary64 is checked against the exact result before the first draw, and the run is not made, with `DIAG_MONTE_CARLO_UNAVAILABLE` and no `monteCarlo` member (the GUM result, and the second-order assessment, stand), when: binary64 cannot build the model, a literal or a parameter of an input being beyond its range (`overflow`); the value at the estimates or a first-order term disagrees with the exact one (check 1 of section 7, on the quantities the formula differentiates, and on the linear term c·u of each quantity it does not use: `precision`; a value or a term that is not a finite binary64 number: `overflow`); the estimate or u_c is above 2¹⁰¹³ (`overflow`); u_c is not zero and below 2⁻⁹⁶⁹, or the sample cannot resolve it: half a unit in the last place of the estimate, or of an input's estimate times its sensitivity (2⁻⁵³ of each), is more than a hundredth of the smallest δ of the run, ½·u_c·10^−ndig (`precision`). The order: the model is built (`overflow`), the run is priced (`ERR_WORK_EXCEEDED`), binary64 is checked, the trials run. A model undefined in every trial, or in so many that fewer remain than the coverage interval needs, is `DIAG_MONTE_CARLO_UNAVAILABLE` with `undefined` (and no error: the GUM result is returned).

### 4.4.1 `model.evaluateJoint`

Several measurands over one table of quantities, each result as `model.evaluate` gives it, and the covariance and correlation of the results (SPEC 4.4).

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `input.quantities` | object symbol → quantity (4.1), 1 to 256 | yes | as for `model.evaluate`, with no `sensitivity` member |
| `input.relationships` | array of at most 32 640 entries | no | as for `model.evaluate` |
| `input.measurands` | array of 1 to 64 `{ "name": symbol, "formula": text(20000), coverage? }` | yes | evaluated in order; a measurand's formula may name the quantities and the measurands before it. A name repeated is `ERR_DUPLICATE_ITEM` at the second (where it is read); a name that is a quantity's is `ERR_DUPLICATE_ITEM` at the measurand's `name`, found where `input` ends. Its own coverage (contract 1.4): `coverageProbability` with `degreesOfFreedomRule`, or `coverageFactor`, by the rules of a model's (the second of two exclusive members at it, the rule required with a probability where the measurand ends, the rule alone `ERR_MISSING_FIELD` at its `coverageProbability`) |
| `input.coverageProbability`, `input.degreesOfFreedomRule`, `input.coverageFactor` | as for `model.evaluate` | as for `model.evaluate` | the coverage of every measurand that states none |
| `options.formulaLimits` | object | no | applies to each measurand's formula on its own |
| `options.secondOrder` | boolean | no | default `true`: the assessment of SPEC 6, for each measurand |
| `options.monteCarlo` | tagged object | no | the joint run (SPEC 4.4): `kind` `fixed` only, its members as for `model.evaluate` (`trials`, `seed`, `coverageProbability`, `maxWork`) |

The rules of a joint run, found where the request ends, in this order: `kind` `adaptive` is `ERR_UNKNOWN_VARIANT` at `options.monteCarlo.kind` (`allowed` `["fixed"]`); its own `coverageProbability` is required when some measurand fixes its factor (`ERR_MISSING_FIELD` there) and refused when none does (`ERR_EXCLUSIVE_FIELDS` there, `fields` `["input.coverageProbability", "options.monteCarlo.coverageProbability"]`); each probability the run uses holds at most 18 decimal places (`ERR_INVALID_PROBABILITY`, `reason` `precision`, at the measurand's `coverageProbability`, the request's, or the run's); `trials` holds the interval of every such probability and is at most 2^25/m for m measurands (`ERR_OUT_OF_RANGE` at `options.monteCarlo.trials`, `minimum` the trials needed, `maximum` the lesser of 2^25/m and 10 000 000). The run is priced as 4.4's, every measurand's trial and m(m + 1) + m units a trial for the covariances (`ERR_WORK_EXCEEDED` at `options.monteCarlo` with `maximumTrials`); its seed, when not given, is the first 64 bits of the joint request's input fingerprint.

What the calculation does, in this order: each measurand's formula is read, and a name that is neither a quantity nor an earlier measurand is `ERR_UNKNOWN_IDENTIFIER` at `input.measurands[k].formula`; a quantity that no measurand uses (directly, or through an `influences` quantity one uses) is `ERR_UNUSED_QUANTITY`; the sources and relationships of every quantity are resolved (each refusal at its path, as for `model.evaluate`); each measurand's formula is composed, the earlier measurands and the `influences` quantities written into it (SPEC 4.4), at most `composedNodes` nodes, else `ERR_FORMULA_LIMIT` (`limit` `maxAstNodes`, `maximum` 65536) at its formula; then each measurand is evaluated as `model.evaluate` evaluates its composed formula over its own quantities (those the composed formula uses) and the relationships between them, and its errors are at `input.measurands[k].formula` where `model.evaluate`'s would be at `input.formula`.

### 4.4.2 `model.estimate`

The price of a Monte Carlo run before it is made: the same request as `model.evaluate` (the same `input` and `options`, read by the same rules), with `options.monteCarlo` required (`ERR_MISSING_FIELD` at `options.monteCarlo`, found where the request ends). The model is read and its GUM result computed (the second-order assessment is not made, whatever `secondOrder` says), the run is built and priced as `model.evaluate` would, and nothing is drawn. Its errors are `model.evaluate`'s up to the price, a run the limit cannot price included (`ERR_WORK_EXCEEDED` with `maximumTrials`). The work of the GUM result itself is not in the price: it is the request's work budget's (section 10), and a few milliseconds for every model the formula limits accept.

### 4.5 An uncertainty source (`uncertainty` of a quantity; the whole `input` of `uncertainty.typeB`)

A tagged object: the member `kind` names the variant, and the members that variant has are the only members it may have. One source per quantity; the table is SPEC section 4.1.

| `kind` | Fields | Variance |
| --- | --- | --- |
| `standard` | `standardUncertainty` (decimal ≥ 0) or `variance` (decimal ≥ 0) | u², or the variance |
| `typeA` | `observations`: array of 2 to 10 000 decimals; or `standardDeviation` (decimal ≥ 0) or `variance` (decimal ≥ 0) of one reading, from an earlier or a pooled series; and `averagedReadings` (integer, 1 to 10⁹): the readings averaged now | s²/m, m the readings averaged (n by default for `observations`, required otherwise); n − 1 degrees of freedom for `observations` unless given, given (required) otherwise |
| `normal` | `expandedUncertainty` (decimal ≥ 0), `coverageFactor` (decimal > 0) | (U/k)² |
| `rectangular` | a bound (below) | a²/3 |
| `triangular` | a bound | a²/6 |
| `uShaped` | a bound | a²/2 |
| `custom` | a bound, `divisor` (decimal > 0) | (a/d)² |
| `trapezoidal` | a bound, `beta` (decimal from 0 to 1: the ratio of the top's half-width to the base's) | a²(1 + β²)/6 |
| `curvilinearTrapezoid` | a bound, `limitHalfWidth` (decimal from 0 to the half-width: each limit is known to within ± this) | a²/3 + d²/9 |
| `influences` | `sensitivities`: object symbol → decimal, 1 to 256 entries, each naming a quantity of the same request with a source of its own | Σ_i Σ_j c_i c_j u(x_i, x_j), computed (SPEC 4.1) |

A **bound** is exactly one of `halfWidth` (decimal ≥ 0) or `limits` (`{ "lower": decimal, "upper": decimal }`, both required, upper not below lower), from which the half-width is `(upper − lower)/2`, exactly. **The two are one input** (SPEC 9): the input fingerprint holds the half-width whichever was given, and the calculation reads a bound only through its half-width (`Bound::half_width`), so that one fingerprint cannot stand for two computations. The subtraction and the halving are exact decimal arithmetic on the digits read, however far apart the two exponents are (`lower` = `-1e-4900`, `upper` = `1e4900` gives a half-width of 9 801 digits); `-1` and `1` give `1`, `0.1` and `0.3` give `0.1`. `uncertainty.typeB` refuses `typeA` and `influences` (`ERR_UNKNOWN_VARIANT`, with the allowed kinds). The 100 000 observations of all the series of one request are the cap.

**One of several members.** `standardUncertainty` and `variance` of a `standard` source, and `observations`, `standardDeviation` and `variance` of a `typeA` one, are alternatives: the second given is `ERR_EXCLUSIVE_FIELDS` at it (`fields` the two), none is `ERR_MISSING_ONE_OF` where the source ends. `averagedReadings` stated as the count of `observations` is that default, resolved: the same input as leaving it out. A standard deviation and its square are one input when they are one number (8.1). `beta` outside [0, 1] is `ERR_OUT_OF_RANGE` at its token (`minimum` `0`, `maximum` `1`); `limitHalfWidth` above the half-width is `ERR_OUT_OF_RANGE` at it, found where the source ends (`minimum` `0`, `maximum` the half-width).

**`influences`** states a result of an earlier evaluation by its estimate (the quantity's `estimate`, required) and its sensitivities to elementary quantities of this request: it is `estimate + Σ c_i·(X_i − x_i)` (SPEC 4.1). Found where `input` ends, after the symbols of the relationships: each key names a quantity (`ERR_UNKNOWN_SYMBOL`) with a source of its own (`ERR_DERIVED_QUANTITY`), at `…uncertainty.sensitivities.<key>`, quantities in budget order and keys in UTF-16 order. A relationship may not name an `influences` quantity either (`ERR_DERIVED_QUANTITY` at its symbol): its relationships are computed from its influences.

### 4.6 `uncertainty.typeA`

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `input.observations` | array of 2 to 10 000 decimals | yes | |
| `input.averagedReadings` | integer, 1 to 10⁹ | no | the readings averaged now: `varianceOfMean` is s²/m (default n, and n is the default resolved) |

### 4.7 Statistics

| `op` | `input` field | Type | Required | Rule |
| --- | --- | --- | --- | --- |
| `statistics.coverageFactor` | `coverageProbability` | decimal | yes | strictly between 0 and 1 |
| | `degreesOfFreedom` | decimal or `"Infinity"` | no | greater than 0; absent or `Infinity`: the normal quantile |
| | `degreesOfFreedomRule` | `truncated` or `fractional` | yes | as for `model.evaluate` (4.4), applied to `degreesOfFreedom`: `truncated` takes k at its integer part and refuses one below 1; infinite stays infinite |
| `statistics.studentTQuantile` | `cumulativeProbability` | decimal | yes | strictly between 0 and 1 |
| | `degreesOfFreedom` | decimal or `"Infinity"` | yes | greater than 0 |
| `statistics.studentTCdf` | `t` | decimal | yes | any |
| | `degreesOfFreedom` | decimal or `"Infinity"` | yes | greater than 0 |
| `statistics.normalQuantile` | `cumulativeProbability` | decimal | yes | strictly between 0 and 1 |
| `statistics.welchSatterthwaite` | `terms` | object symbol → term, 1 to 256 | yes | each term below |
| | `correlations` | array of at most 32 640 `{ between, value }` | no | `between` two different terms of `terms`; `value` within [-1, 1]; each pair once |

| `statistics.dominantCoverageFactor` | `distribution` | `rectangular`, `triangular` or `uShaped` | yes | the dominant contribution's distribution; another text is `ERR_UNKNOWN_VARIANT` (`value`, `allowed`) |
| | `coverageProbability` | decimal | yes | strictly between 0 and 1 |
| | `ratio` | decimal | yes | at least 0: `u_R/u_1`, the standard uncertainty of the rest of the budget over the dominant contribution's (SPEC 5) |

A **term** is `{ "scaledUncertainty": decimal, "degreesOfFreedom": decimal or "Infinity" }`: the signed contribution `c_i · u_i` (required; the sign matters when terms are correlated) and its degrees of freedom (greater than 0; absent: infinite). The combined variance is derived from the terms and the correlations, so it is not an input.

The correlations pass **the same positive-semidefinite check as a model's** (SPEC 4.1), a calculation: over the terms whose scaled uncertainty is not zero, the matrix of the correlations as given is accepted when no eigenvalue is below −10⁻³⁰; a refusal is `ERR_COVARIANCE_NOT_PSD` naming the term of the smallest index m, in the UTF-16 order of the symbols, for which the matrix of the terms up to m already fails. A combined variance below zero is refused the same way, naming the first term whose contribution is negative.

### 4.8 `curve.fit`

A least-squares fit of a calibration curve: a model linear in its parameters, fitted to points (x, y) by ordinary or weighted least squares in exact arithmetic (SPEC 4.5).

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `input.model` | tagged object (below) | yes | the model |
| `input.points` | array of 2 to 1 000 points (below) | yes | at least as many as the parameters with stated uncertainties, one more when they are estimated from the residuals (`ERR_TOO_FEW_ITEMS` at `input.points`, `minimum`, found where `input` ends) |
| `input.evaluateAt` | array of at most 64 decimals | no | a polynomial model's x at which the fitted value and its uncertainty are given; an unknown field for a linear model, found where `input` ends |
| `input.evaluateAtRegressors` | array of at most 64 arrays of decimals | no | a linear model's regressors at which the fitted value is given, each of the model's length; an unknown field for a polynomial model |
| `input.coverageProbability`, `input.degreesOfFreedomRule`, `input.coverageFactor` | as for `model.evaluate` | no | the coverage of the predictions' expanded uncertainties: a probability with its rule, or a factor; neither gives no expanded uncertainty. The rule without a probability is `ERR_MISSING_FIELD` at `input.coverageProbability` |
| `input.parameterNames` | array of distinct symbols | no | one per parameter, in the order of the model's terms (`ERR_TOO_FEW_ITEMS` or `ERR_COLLECTION_TOO_LARGE`, found where `input` ends); absent: `b0`, `b1`, … by the power of each term (`b1`, … for a polynomial without an intercept), `b0` for a linear model's intercept and `b1`, … for its regressors. A name that is an observation's (below) is `ERR_DUPLICATE_ITEM` at it |
| `input.observationPrefix` | symbol of at most 250 bytes | no | the observations' names in the fit's `quantities` are this and their 1-based index; absent: `y` |
| `input.quantities` | object symbol → quantity (4.1), at most 256, with no `sensitivity` member | no | the quantities the observations share (SPEC 4.5): each must be named by some point's `influences` (`ERR_UNUSED_QUANTITY` at it, a calculation error); a symbol that is an observation's name or a parameter's is `ERR_DUPLICATE_ITEM` at it, found where `input` ends |
| `input.relationships` | array of at most 32 640 entries | no | between the shared quantities, as for `model.evaluate` |

`model` is tagged by `kind`:

| `kind` | Field | Type | Required | Rule |
| --- | --- | --- | --- | --- |
| `polynomial` | `degree` | integer | yes | 0 to 10; at least 1 without an intercept (`ERR_OUT_OF_RANGE`) |
| `polynomial` | `intercept` | boolean | no | default `true`: the term of power 0 |
| `polynomial` | `center` | decimal | no | default 0: the terms are the powers of x − center (GUM H.3's t − t₀) |
| `linear` | `regressors` | integer | yes | 1 to 10: y = b0 + Σ_j b_j x_j |
| `linear` | `intercept` | boolean | no | default `true`: the term b0 |

A **point** is `{ "x" or "regressors", "y", "weight" or "standardUncertainty", "influences" }`: `x` (decimal) for a polynomial model and `regressors` (an array of the model's `regressors` decimals) for a linear one, the other being an unknown field and the one missing `ERR_MISSING_FIELD`, found where `input` ends; `y` (decimal, required, where the point ends); and how the uncertainty of y enters, one model for every point (SPEC 4.5): `standardUncertainty` (decimal above 0), stated; or `weight` (decimal above 0), a relative weight, the uncertainty estimated from the residuals; or neither, unit weights, the uncertainty estimated from the residuals. The two members on one point are `ERR_EXCLUSIVE_FIELDS` at the second; the first point decides for all: a later point without its member is `ERR_MISSING_FIELD` at it, one with a member the first lacks is `ERR_UNKNOWN_FIELD` at it, found where `input` ends. Weights that are all exactly 1 are the unweighted fit, one input. `influences` (object symbol → decimal, 1 to 256 entries) states the observation's sensitivities to shared quantities, its `standardUncertainty` then being that of its own part: a point with `influences` in a fit whose uncertainties are not stated is `ERR_MISSING_FIELD` at that point's `standardUncertainty`; each key names a quantity of `input.quantities` (`ERR_UNKNOWN_SYMBOL` at `input.points[i].influences.<key>`) with a source of its own (`ERR_DERIVED_QUANTITY` there), found where `input` ends after the relationships' symbols. There is no member for an uncertainty of x: errors in variables are not fitted (SPEC 4.5).

What the calculation does: the normal equations of the points in exact arithmetic, refused when they are singular (`ERR_SINGULAR_DESIGN` at `input.points`: the points do not determine the parameters); then every figure of section 5, each RN34 of its exact value. With shared quantities: the quantities are checked used, their sources and relationships resolved as a model's (each refusal at its path), and the fit is generalised least squares with the covariance of the observations they give (SPEC 4.5).

## 5. Results

Every value is a string produced by the number layer (RN34 text, SPEC section 2.3) unless said otherwise; a count is decimal text written by the protocol. An absent value is a missing member; infinite degrees of freedom are the text `Infinity`; a value that does not exist is `null`.

| `op` | Members of `result` |
| --- | --- |
| `info` | `contractVersion`, `engineVersion`, `operations` (all sixteen), `limits` (section 10, every value decimal text), `formulaLimits` (`default`, `ceiling`) |
| `formula.check` | `variables` (in UTF-16 order), `nodeCount`, `depth`, `normalForm` (string, 8.1), `tree` (below; absent when `options.tree` is `false`) |
| `formula.evaluate` | `value` |
| `formula.evaluateSteps` | `steps`: one entry per step, in the order of the request (below) |
| `model.evaluate` | `value`, `combinedVariance` (u_c², exact, written by the text rule), `combinedStandardUncertainty`, `effectiveDegreesOfFreedom` (`Infinity` when infinite), `coverageFactor`, `coverageProbability` (absent when the model fixes k), `coverageDegreesOfFreedom` (the degrees of freedom k was taken at, after the rule: an integer under `truncated`, the reported ν_eff under `fractional`, `Infinity` when infinite; absent when the model fixes k), `expandedUncertainty`, `budget`, `secondOrder` (absent when not made), `monteCarlo` (absent when not asked, and absent with `DIAG_MONTE_CARLO_UNAVAILABLE` when it is not reported) |
| `model.evaluateJoint` | `measurands`: one entry per measurand, in order, `name` then the members of `model.evaluate`'s result (`monteCarlo` its part of the joint run, as its run alone gives it), then its own `diagnostics`, `inputFingerprint` and `resultFingerprint` (`model.evaluate`'s of its formula written out over its own quantities, relationships and coverage, without Monte Carlo, SPEC 4.4; in no fingerprint of the joint request, being functions of it); `covariance`: the matrix of the results' covariances, an array of rows in the order of the measurands (u_c² on the diagonal), each exact and written by the text rule; `correlation`: the matrix of their correlation coefficients, `null` in the row and column of a measurand whose variance is zero (SPEC 4.4); `monteCarlo` when the joint run is asked: `trials`, `validTrials` (those where every measurand run is defined), `seed`, `work`, `workLimit`, `covariance` (the sample covariances, 6 significant digits, `null` in the row and column of a measurand whose run is not reported) and `covarianceStandardError` (likewise) |
| `curve.fit` | `parameters` (one `{ name, value, standardUncertainty }` per parameter, in the order of the model's terms), `covariance` (their covariance matrix, rows in that order), `correlation` (their correlation coefficients, `null` beside a variance of zero), `degreesOfFreedom` (of the parameters' uncertainties: n − p when estimated from the residuals, `Infinity` when stated), `residualDegreesOfFreedom` (n − p), `residualSumOfSquares` (Σ w_i r_i²: with stated uncertainties the observed chi-squared, for the method's test of consistency), `residualStandardDeviation` (√(Σ w_i r_i²/(n − p)); absent with stated uncertainties), `rSquared` (1 − RSS/TSS, weighted, TSS about the weighted mean with an intercept and about zero without one; absent when TSS is zero), `predictions` (one `{ x or regressors, value, standardUncertainty }` per point asked, with `coverageFactor`, `coverageDegreesOfFreedom` and `expandedUncertainty` when the request states a coverage; `coverageDegreesOfFreedom` absent for a fixed factor), `fitted` (one `{ value, standardUncertainty, residual }` per point of the fit, in their order, the residual being y − ŷ, with `coverageFactor`, `coverageDegreesOfFreedom` and `expandedUncertainty` as for a prediction), `quantities` (the fit as quantities of a later request, SPEC 4.5: each observation `{ estimate, uncertainty: { kind: standard, standardUncertainty or variance }, degreesOfFreedom }` and each parameter `{ estimate, uncertainty: { kind: influences, sensitivities } }`, its sensitivities to the observations and, with shared quantities, to them, to be merged into a later request's `quantities` with the shared quantities as the request stated them; absent with `DIAG_FIT_QUANTITIES_OMITTED` when the observations, the parameters and the shared quantities pass 256). With shared quantities `degreesOfFreedom` is `Infinity` (the own parts'), `residualSumOfSquares` is the observed chi-squared rᵀV⁻¹r, `rSquared` is 1 − rᵀV⁻¹r over the total sum of squares about the generalised mean (1ᵀV⁻¹y/1ᵀV⁻¹1, with an intercept) or about zero, and each prediction's and fitted value's coverage is at its own ν_eff (SPEC 4.5). Every value is RN34 of its exact value |
| `uncertainty.typeA` | `count`, `mean`, `sampleVariance`, `sampleStandardDeviation`, `varianceOfMean` (s²/m), `standardUncertainty`, `degreesOfFreedom` |
| `uncertainty.typeB` | `halfWidth` (absent for a standard or normal source), `variance`, `standardUncertainty` |
| `statistics.coverageFactor` | `coverageFactor`, `coverageDegreesOfFreedom` (the degrees of freedom after the rule, `Infinity` when infinite) |
| `statistics.studentTQuantile`, `statistics.normalQuantile` | `quantile` |
| `statistics.studentTCdf` | `cdf` |
| `statistics.welchSatterthwaite` | `combinedVariance`, `effectiveDegreesOfFreedom` (`Infinity` when infinite) |
| `model.estimate` | `trialWork` (the static work of one trial), `trialWorkBound` (the most one trial can do), `trials` (a fixed run's trials, an adaptive run's cap, stated or the model's own), `workLimit` (`maxWork`, or `monteCarloWork`), `maximumWork` (the most the run can spend: every trial at its bound, trials·`trialWorkBound`, at most `workLimit`; the run is admitted at (trials − 1)·`trialWork` + `trialWorkBound`, what it spends when its trials keep to their static paths, section 7 of SPEC), each a count; or, when binary64 cannot build the run and it would not be reported, `unavailable` alone (one of `precision`, `overflow`, as `DIAG_MONTE_CARLO_UNAVAILABLE`'s `reason`) |
| `statistics.dominantCoverageFactor` | `convolutionCoverageFactor` (the k for which y ± k·u_c covers the probability under the convolution of the dominant distribution with a normal rest, SPEC 5), `distributionCoverageFactor` (the distribution's own factor, √3·p, √6·(1 − √(1 − p)) or √2·sin(πp/2)), `distributionFactorCoverage` (the coverage probability that factor, as written, gives under the convolution); each RN34 |

The **tree** of `formula.check` is nested JSON, one object per node, from the root; parentheses and unary plus are not nodes:

```
{ "kind": "literal",  "value": "<canonical decimal text>" }
{ "kind": "variable", "name": "x" }
{ "kind": "negate",   "operand": { … } }
{ "kind": "binary",   "operator": "+" | "-" | "*" | "/" | "^", "left": { … }, "right": { … } }
{ "kind": "call",     "function": "sqrt", "arguments": [ { … } ] }
```

A literal's `value` is the canonical text of its exact value (section 1; a literal has no sign); `nodeCount` is the number of these objects and `depth` the depth of the tree, a leaf being 1. The calculation layer hands the tree over as a flat arena (section 11) and the response writes the nesting with a stack of its own, so the depth (at most 512, section 9) is never a depth of calls; a tree of 10 000 nodes is written in one linear pass.

A **step** of `formula.evaluateSteps` is `{ "name", "value" }` when it succeeded and `{ "name", "error": { "code", "path", "params", "message" } }` when it failed (section 4.3.1); the error has the shape of a refused request's.

A **budget** entry (one per quantity, in the UTF-16 order of the symbols): `symbol`, `kind`, `estimate`, `variance`, `standardUncertainty`, `degreesOfFreedom` (`Infinity` when infinite), `sensitivity`, `contribution`, `share` (`null` when the combined variance is zero), then the metadata of the quantity as the request gave it (`unit`, `source`, `certificateId`, `calibrationDate`, `notes`, each when given, and `metadata` when it has an entry, its names in UTF-16 order).

`secondOrder` (SPEC section 6): `estimateShift`, `variance`, `standardUncertainty` (`null` when the variance is negative), `relativeIncrease` (`null` when u_c is zero or the variance is negative); absent when `options.secondOrder` is false, and absent with `DIAG_SECOND_ORDER_UNAVAILABLE` when it cannot be made. Quantities joined by relationships are taken as jointly normal and whitened by the Cholesky factor of their covariance matrix (SPEC 6), with `DIAG_SECOND_ORDER_CORRELATED_INPUTS`. `variance` is the GUM result's u_c² (exact, read as the nearest binary64 number) plus the second-order terms, which alone are evaluated in binary64, so that a model whose first-order part cancels in binary64 keeps the certificate's u_c², and `relativeIncrease` is `null` exactly when that u_c² is zero. The inputs are the estimates and standard uncertainties read as the nearest binary64 numbers. **No figure is written finer than it is known** (SPEC 6). Each of the four figures is computed together with a bound on its error, by a running error analysis through the run at the estimates, the Taylor passes and the sums: the error bounded is the distance to the exact figure at the exact estimates, standard uncertainties, covariances, literals and kurtoses, with the exact u_c² of the GUM result, so the rounding of each of those to binary64 (half a unit in its last place) is part of it; and the error of every call of an elementary function (and of the Student t quantile of `student_t_inverse_2t`) is proved for that call by the exact layer: the function correctly rounded to 34 digits at the exact binary64 argument, the distance from the binary64 result to it, plus 10⁻³³ of it, rounded up (a call the exact layer cannot evaluate has no bound, and the figures it reaches are not reported). So each bound is an enclosure of the exact figure. The certifications are charged to the request's work budget (`ERR_WORK_EXCEEDED` at `options.secondOrder` when they spend it); each distinct call is certified once. A figure is written to at most 6 significant digits, half to even on its exact binary value, and **no finer than the power of ten at or above its bound**; a figure no larger than its bound is `0`; a figure whose bound is zero (computed exactly) is written to 6 significant digits. So an estimate that binary64 cannot hold to the digits that matter (a periodic function of an argument near 10^12 or above) has a bound as wide as that, and its figures are written coarsely or not at all (section 7). `DIAG_SECOND_ORDER_SIGNIFICANT` is decided on the ratio before this rounding (its parameter is the written figure). `monteCarlo` (SPEC section 7): `trials`, `work` (the work the run did, a count) and `workLimit` (the limit it ran under, which `work` never exceeds), `stabilized` (adaptive only), `trialCap` (adaptive only: the cap on trials that held, stated or the model's own, 4.4), `tolerance` (adaptive only: the tolerance the stopping test aimed at, δ/5 with δ of 7.9.2 the finer of those of the GUM u_c and of the run's u(y) at the run's `significantDigits`; absent where δ does not exist), `achievedTolerance` (adaptive only: twice the largest standard deviation of the batch averages the test looked at, at the last batch: the tolerance the run reached; `stabilized` is whether it is at most δ), `seed` (the one used), `mean` and `standardDeviation` (absent where they do not exist: a t input with 2 degrees of freedom or fewer), `median`, `symmetricInterval` and `shortestInterval` (`low`, `high`), `skewness` (absent where it does not exist: a t input with 3 degrees of freedom or fewer) and `excessKurtosis` (absent at 4 or fewer), `againstGum` and `againstSecondOrder` (`dLow`, `dHigh`, `delta`, `deltaBasis`, `standardErrorLow`, `standardErrorHigh`, `sideLow`, `sideHigh`, `stateLow`, `stateHigh`, `verdict`): the validation of JCGM 101 clause 8 of the GUM interval y ± U, and of the second-order one y₂ ± k·u₂, against the probabilistically symmetric coverage interval (4.4). `delta` is δ of 7.9.2 at the run's `significantDigits` (2 for a fixed number of trials) formed from the standard uncertainty of the result compared, known before the first draw (`deltaBasis` `gum`: the reported u_c; `secondOrder`: u₂, as the binary64 number it is), or, where that is zero, from the run's u(y) (`monteCarlo`); decided exactly (u rounded to the digits half up, SPEC 7). `standardErrorLow` and `standardErrorHigh` are the standard errors of the run's two endpoints (SPEC 7: from the order statistics around each, √(M·a(1 − a)) ranks on either side). The rest is decided exactly, on the exact endpoints of the interval compared (y and U as the result states them; y₂ and k·u₂ formed exactly from the binary64 figures) and the binary64 endpoints of the run, before any figure is rounded: `dLow` and `dHigh` are the absolute differences of equations (19) and (20), written to 6 significant digits, ties to even, from their exact values; `sideLow` and `sideHigh` say where each endpoint of the interval compared lies against the run's: `inside` (that end is inside the run's interval: the compared interval is shorter there and would understate the uncertainty on that side), `outside` (longer there: conservative), `equal`; `stateLow` and `stateHigh` are each endpoint's own state: `within` (d plus twice its standard error at most δ), `beyond` (d minus twice its standard error above δ), `undecided` (otherwise: the draws cannot tell); and `verdict` is `validated` (both `within`), `notValidated` (either `beyond`) or `inconclusive` (otherwise). Each comparison is absent where δ does not exist (the result compared has a standard uncertainty of zero and the run's u(y) is zero or does not exist), and `againstSecondOrder` also where the second-order assessment was not made or u₂ does not exist. The run's mean and standard deviation can be absent (a t input with 2 degrees of freedom or fewer) while both comparisons stand: their δ is the result's, and the endpoints are quantiles, which exist.

## 6. Error codes

One enum, `ErrorCode`, 50 codes. **Request** codes are raised by the request layer, always at a path of the request. **Calculation** codes are raised by the formula, number, model, statistics and Monte Carlo layers through the same `ProtocolError` (a code, the path of the field the error is about, parameters), so that every refusal of the engine has one shape; in a worksheet they are also the outcome of one step (4.3.1). Each parameter is written `name` (kind), the kind being **decimal** (canonical decimal text, section 1), **text**, **list of text**, **boolean** or **one of** a closed list of texts, with when it is absent; a parameter whose absence is not stated is always present. A name has one meaning in every code: `maximum` and `minimum` are the greatest and least values allowed (a count of bytes, of entries or of arguments; a bound on an integer), `limit` is the name of a formula limit (section 9).

| Code | Layer | When | Parameters |
| --- | --- | --- | --- |
| `ERR_REQUEST_TOO_LARGE` | request | the request is longer than `requestBytes`; the path is empty | `maximum` (decimal: `requestBytes`) |
| `ERR_JSON_SYNTAX` | request | the text is not JSON | `offset` (decimal: a byte offset), `reason` (one of the reasons below) |
| `ERR_INVALID_UTF8` | request | a string holds bytes that are not UTF-8 | `offset` (decimal) |
| `ERR_LONE_SURROGATE` | request | a `\uD800`–`\uDFFF` escape without its partner | `offset` (decimal) |
| `ERR_TRAILING_DATA` | request | data follows the JSON value | `offset` (decimal) |
| `ERR_NESTING_TOO_DEEP` | request | arrays and objects nest deeper than `nestingDepth` | `maximum` (decimal: `nestingDepth`) |
| `ERR_DUPLICATE_KEY` | request | a name occurs twice in one object | `key` (text) |
| `ERR_STRING_TOO_LONG` | request | a string is longer than its limit | `maximum` (decimal: the string's limit in bytes) |
| `ERR_KEY_TOO_LONG` | request | a member name is longer than `keyBytes` | `maximum` (decimal: `keyBytes`) |
| `ERR_WRONG_TYPE` | request | a value of another JSON type than the schema's | `expected` (one of `object`, `array`, `string`, `boolean`, `decimal`, `metadata value`), `found` (one of `object`, `array`, `string`, `number`, `boolean`, `null`) |
| `ERR_UNKNOWN_FIELD` | request | a member the schema does not name at this place | `field` (text) |
| `ERR_MISSING_FIELD` | request | a required member is absent; the path is the member | `field` (text) |
| `ERR_MISSING_ONE_OF` | request | none of the alternatives is given: `halfWidth` or `limits` of a bound; `standardUncertainty` or `variance` of a `standard` source; `observations`, `standardDeviation` or `variance` of a `typeA` source; `coverageProbability` or `coverageFactor` of a model | `fields` (list of text) |
| `ERR_EXCLUSIVE_FIELDS` | request | two members of which one may be given | `fields` (list of text) |
| `ERR_UNKNOWN_OPERATION` | request | `op` names no operation | `value` (text), `allowed` (list of text) |
| `ERR_UNKNOWN_VARIANT` | request | a `kind` that is not one of the variants | `value` (text), `allowed` (list of text) |
| `ERR_INVALID_NUMBER` | request | a string that is not decimal text, a number token or text longer than `numberTokenBytes`, or a number that is not an exact value of the engine: its leading digit above 10^4931 or its last non-zero digit below 10^−4932 (section 1) | `reason` (one of `syntax`, `too_long`, `exponent`), `maximum` (decimal: `numberTokenBytes` for `too_long`, `4931` for an `exponent` of the leading digit; absent otherwise), `minimum` (decimal: `-4932` for an `exponent` of the last digit; absent otherwise) |
| `ERR_NOT_AN_INTEGER` | request | a whole number was expected | none |
| `ERR_OUT_OF_RANGE` | request | an integer outside its range (a limit above its ceiling, trials, seed, significant digits, averaged readings), or a number outside its range (`beta` of a trapezoid, `limitHalfWidth` of a curvilinear trapezoid, 4.5) | `minimum` (decimal), `maximum` (decimal) |
| `ERR_COLLECTION_TOO_LARGE` | request | an array or object has more entries than its limit, or the request more observations than `totalObservations`; the path is the first excess entry | `maximum` (decimal), `scope` (one of `array`, `object`, `request`) |
| `ERR_TOO_FEW_ITEMS` | request | fewer items than needed (two observations, one quantity, one term, one step, one measurand, one sensitivity, two symbols) | `minimum` (decimal) |
| `ERR_INVALID_IDENTIFIER` | request | a symbol that is not `[A-Za-z_][A-Za-z0-9_]*` of at most `identifierBytes` | `reason` (one of `empty`, `too_long`, `first_character`, `character`), `maximum` (decimal: `identifierBytes`; absent unless `too_long`) |
| `ERR_DUPLICATE_ITEM` | request | a name listed twice in `variables`; in a worksheet, a step name that is a value's name or an earlier step's, at the second of the two names (2.2, rule 7); a measurand's name that an earlier measurand has, or a quantity (4.4.1) | `item` (text) |
| `ERR_INVALID_PROBABILITY` | request | a probability not strictly between 0 and 1; or one of more than 18 decimal places that a Monte Carlo run would hold (4.4) | `reason` (one of `precision`; absent for a probability not strictly between 0 and 1) |
| `ERR_NOT_POSITIVE` | request | a value that must be greater than zero (degrees of freedom, coverage factor, divisor) | none |
| `ERR_NEGATIVE_VALUE` | request | a value that must not be negative (an uncertainty, a half-width) | none |
| `ERR_INVALID_LIMITS` | request | `limits.upper` below `limits.lower` | none |
| `ERR_INVALID_CORRELATION` | request | a correlation outside [-1, 1] | none |
| `ERR_UNKNOWN_SYMBOL` | request | a relationship, or the `sensitivities` of an `influences` source, names a symbol that is not a quantity (or a term) | `symbol` (text) |
| `ERR_SELF_RELATIONSHIP` | request | both symbols of a pair are one | `symbol` (text) |
| `ERR_DUPLICATE_RELATIONSHIP` | request | a pair given twice | `first` (text), `second` (text), in UTF-16 order |
| `ERR_DERIVED_QUANTITY` | request | a relationship, or the `sensitivities` of an `influences` source, names a quantity whose source is `influences`: only a quantity with a source of its own may stand there (4.5) | `symbol` (text) |
| `ERR_FORMULA_SYNTAX` | calculation | the formula does not parse; the path is `input.formula` (`input.steps[i].formula` for a step) | `position` (decimal: 0-based, in UTF-16 code units), `found` (text: what is there; empty at the end of the formula) |
| `ERR_FORMULA_LIMIT` | calculation | a formula limit of section 9 is exceeded; or a formula composed with the measurands and `influences` quantities it names would have more than `composedNodes` nodes (`limit` `maxAstNodes`, `maximum` 65536; 4.4.1) | `limit` (one of the names of section 9), `maximum` (decimal) |
| `ERR_UNKNOWN_IDENTIFIER` | calculation | the formula uses a name that is not a quantity (not in `variables`; not a value or an earlier step of a worksheet), in every operation | `identifier` (text: the first such name in UTF-16 order), `identifiers` (list of text: every such name of the formula, in UTF-16 order) |
| `ERR_UNKNOWN_FUNCTION` | calculation | a call of a function that is not in SPEC section 3 | `function` (text) |
| `ERR_WRONG_ARITY` | calculation | a call with the wrong number of arguments | `function` (text), `minimum` (decimal), `maximum` (decimal; absent when there is none, as for `min` and `max`), `found` (decimal) |
| `ERR_UNUSED_QUANTITY` | calculation | a quantity (or a value of `formula.evaluate`) the formula does not use, directly or through an `influences` quantity it uses, and that has no explicit sensitivity (SPEC 4.1); in `model.evaluateJoint`, one no measurand uses; the path is the quantity. Never raised by a worksheet | `symbol` (text) |
| `ERR_DOMAIN` | calculation | a function outside its domain (SPEC section 3), including `student_t_inverse_2t` | `function` (text), `argument` (decimal) |
| `ERR_DIVISION_BY_ZERO` | calculation | `x / 0`, `0 ^ −n` | none |
| `ERR_WORK_EXCEEDED` | calculation | the work budget of SPEC section 10 is spent; in a worksheet, the step that spends it and every later step. Also the second-order assessment's work limit (path `options.secondOrder`; one limit per request, which the measurands of a `model.evaluateJoint` share in turn) and a Monte Carlo run its work limit (`maxWork` or `monteCarloWork`) cannot price (path `options.monteCarlo`, 4.4): refused before the first draw, or a fixed run (an adaptive one with too few trials for its interval) that could not start its next trial within the limit | `maximumTrials` (decimal: the most trials this model may have; only for a Monte Carlo run refused before its first draw, absent otherwise), `trials` (decimal: the trials evaluated before the run stopped; only for a Monte Carlo run that stopped while it ran, absent otherwise) |
| `ERR_ROUNDING_UNDECIDED` | calculation | the Ziv precision cap is reached | `function` (text) |
| `ERR_RESULT_RANGE` | calculation | an exact value would need a numerator or denominator of 2^16384 or more | none |
| `ERR_NON_DIFFERENTIABLE_MODEL` | calculation | a quantity appears inside the arguments of a non-smooth function (SPEC 4.2) and has no explicit sensitivity; the path is the quantity | `function` (text), `quantity` (text) |
| `ERR_DERIVATIVE_UNDEFINED` | calculation | a rule of the SPEC 4.2 table has no value at the estimate where the function has one: `sqrt` at 0, `asin` or `acos` at ±1, a power at a zero base, a power of a base that is not positive in the quantities of its exponent; an error of the value itself comes first; the path is the quantity | `function` (text), `quantity` (text) |
| `ERR_INVALID_COVARIANCE` | calculation | a covariance whose square exceeds the product of the two variances, or that is not zero when either variance is (SPEC 4.1); the path is the relationship | `first` (text), `second` (text) |
| `ERR_COVARIANCE_NOT_PSD` | calculation | the matrix of correlations, over the quantities whose variance is not zero, has an eigenvalue below −10⁻³⁰; or the combined variance is below zero (SPEC 4.1; for `statistics.welchSatterthwaite`, 4.7). The path is the list of relationships, `input.relationships` (`input.correlations` for `statistics.welchSatterthwaite`): the fault is of the relationships together, not of one entry | `symbol` (text): for the matrix, the quantity of the smallest index m, in budget order, for which the matrix of the quantities up to m already fails; for the variance, the first quantity whose contribution is negative |
| `ERR_DEGREES_OF_FREEDOM_BELOW_ONE` | calculation | the truncated rule (4.4, 4.7) meets degrees of freedom below 1: no t table has a lower integer, and taking 1 would understate k (SPEC 4.3). The path is `input.degreesOfFreedomRule` | `degreesOfFreedom` (decimal: the reported ν_eff, or the degrees of freedom given) |
| `ERR_DEPENDENCY_FAILED` | calculation | a step of a worksheet names an earlier step that failed (4.3.1); the path is the step's formula | `step` (text: the failed name) |
| `ERR_SINGULAR_DESIGN` | calculation | the normal equations of a fit are singular, decided exactly: the points do not determine the parameters (fewer distinct x than the polynomial's parameters, a regressor that is a combination of others); the path is `input.points` | `parameters` (decimal: the number of parameters) |
| `ERR_INTERNAL` | calculation | a check the engine's own code should make impossible failed; never a panic | `site` (text) |

**A syntax error** names the first fault in the text, by these reasons and offsets (bytes from 0). A number token is the longest prefix the RFC 8259 grammar reads, and a literal is `true`, `false` or `null` whole: a value's type is known when its token has been read, so `tru` is a syntax error and not a boolean, while `[1 2]` where a number is expected is a wrong type at `[`, which comes before the fault at `2`.

| `reason` | `offset` |
| --- | --- |
| `unexpected_end` | the length of the text: it ends inside a value |
| `unexpected_character` | a byte that starts no value where a value must come |
| `expected_key` | the byte where a member name must come (after `{` or a `,` in an object; `{"a":1,}` at the `}`) |
| `expected_colon` | the byte after a member name that is not `:` |
| `expected_comma_or_brace` | the byte after a member's value that is neither `,` nor `}` (`{"x":01}` at the `1`: the number is `0`) |
| `expected_comma_or_bracket` | the byte after an element that is neither `,` nor `]` |
| `unterminated_string` | the length of the text: a string that never closes |
| `control_character` | a byte below 0x20 inside a string |
| `invalid_escape` | the byte after a backslash that does not make an escape (`"\q"` at the `q`), or the first of the four bytes after `\u` that is not a hexadecimal digit |
| `invalid_literal` | the first byte of a token that starts like `true`, `false` or `null` and is not one |
| `invalid_number` | the first byte of a number token the grammar refuses (`-`, `1.`, `1e`, `.5` is `unexpected_character`) |

**The path of a request error** is where the reader found it (2.2). The example column is what the reader answers to the requests of `calc/tests/errors.rs`, which checks it against this table:

| Code | Path | Example |
| --- | --- | --- |
| `ERR_REQUEST_TOO_LARGE` | empty | `` |
| `ERR_JSON_SYNTAX` | a fault inside a value or where a value must start (a string, a number, a literal, a byte that starts no value: `unterminated_string`, `control_character`, `invalid_escape`, `invalid_number`, `invalid_literal`, `unexpected_character`) is at the member or element that value is for (`{"x":-}` at `x`); a fault between the tokens of an object or array (`expected_key`, `expected_colon`, `expected_comma_or_brace`, `expected_comma_or_bracket`) are at that object or array (`{"x":01}` at the object: the value `0` is whole); `unexpected_end` follows where the text ends: where a value must start (`{"op":` at `op`) or inside a string, at the member, else at the object or array | `input` |
| `ERR_INVALID_UTF8` | the member whose string holds the bytes | `input.formula` |
| `ERR_LONE_SURROGATE` | the member whose string holds the escape | `input.formula` |
| `ERR_TRAILING_DATA` | empty | `` |
| `ERR_NESTING_TOO_DEEP` | the member whose value nests too deep | `input` |
| `ERR_DUPLICATE_KEY` | the repeated member, at its second occurrence | `op` |
| `ERR_STRING_TOO_LONG` | the member | `input.quantities.a.unit` |
| `ERR_KEY_TOO_LONG` | the object that holds the name | `input` |
| `ERR_WRONG_TYPE` | the member | `input.formula` |
| `ERR_UNKNOWN_FIELD` | the member | `input.extra` |
| `ERR_MISSING_FIELD` | the member that is missing | `input.formula` |
| `ERR_MISSING_ONE_OF` | the object that should hold one of them | `input` |
| `ERR_EXCLUSIVE_FIELDS` | the second of the two in the request; the two coverage probabilities (4.4) at `options.monteCarlo.coverageProbability` | `input.limits` |
| `ERR_UNKNOWN_OPERATION` | `op` | `op` |
| `ERR_UNKNOWN_VARIANT` | the tag | `input.kind` |
| `ERR_INVALID_NUMBER` | the member | `input.values.x` |
| `ERR_NOT_AN_INTEGER` | the member | `options.monteCarlo.trials` |
| `ERR_OUT_OF_RANGE` | the member (for the trials of a run, 4.4: `trials` or `maxTrials`) | `options.monteCarlo.trials` |
| `ERR_COLLECTION_TOO_LARGE` | the first entry beyond the limit | `input.variables[256]` |
| `ERR_TOO_FEW_ITEMS` | the array or object | `input.observations` |
| `ERR_INVALID_IDENTIFIER` | the name (a key, or an item of a list) | `input.values["1a"]` |
| `ERR_DUPLICATE_ITEM` | the second of the two | `input.variables[2]` |
| `ERR_INVALID_PROBABILITY` | the member | `input.cumulativeProbability` |
| `ERR_NOT_POSITIVE` | the member | `input.divisor` |
| `ERR_NEGATIVE_VALUE` | the member | `input.standardUncertainty` |
| `ERR_INVALID_LIMITS` | the `limits` object | `input.limits` |
| `ERR_INVALID_CORRELATION` | the relationship's `value` | `input.relationships[0].value` |
| `ERR_UNKNOWN_SYMBOL` | the symbol in `between` | `input.relationships[0].between[1]` |
| `ERR_SELF_RELATIONSHIP` | the relationship's `between` | `input.relationships[0].between` |
| `ERR_DUPLICATE_RELATIONSHIP` | the second relationship of the pair | `input.relationships[1]` |
| `ERR_DERIVED_QUANTITY` | the symbol in `between`, or the key of `sensitivities` | `input.relationships[0].between[1]` |

**The path of a calculation error** is the field the failed calculation is about:

| Error | Path |
| --- | --- |
| reading the formula, and any error of evaluating its value (`ERR_DOMAIN`, `ERR_DIVISION_BY_ZERO`, `ERR_RESULT_RANGE`, `ERR_ROUNDING_UNDECIDED`, `ERR_WORK_EXCEEDED` there) | `input.formula` (`input.steps[i].formula` for a step, `input.measurands[k].formula` for a measurand) |
| `ERR_UNKNOWN_IDENTIFIER` | the formula |
| `ERR_UNUSED_QUANTITY`, `ERR_DERIVATIVE_UNDEFINED`, `ERR_NON_DIFFERENTIABLE_MODEL` | the quantity, `input.quantities.<symbol>` (a value of `formula.evaluate`: `input.values.<symbol>`) |
| a source's variance | the quantity; the half-width of two limits that is not an exact value (SPEC 4.1): `…uncertainty.limits` (`input.limits` for `uncertainty.typeB`) |
| a Type A series: computing its mean and its variance (a series is one input, so the path of a calculation is never an element of it; a fault of one of its tokens is the reader's, at that element, 2.2) | its `observations` field: `input.quantities.<symbol>.uncertainty.observations` (`input.observations` for `uncertainty.typeA`) |
| `ERR_INVALID_COVARIANCE` | the relationship, `input.relationships[i]` |
| `ERR_COVARIANCE_NOT_PSD` | `input.relationships` (`input.correlations` for `statistics.welchSatterthwaite`) |
| the combination (u_c², the contributions, the shares, ν_eff) and the text of the result | `input` |
| the coverage factor and U | `input.coverageProbability` (`input.coverageFactor` when the model fixes k); a coverage factor outside the range of SPEC 2.2 (a ν_eff too small for any interval, SPEC 4.3) at `input`; the truncated rule below 1 degree of freedom at `input.degreesOfFreedomRule` |
| a statistics operation | the input it computes from: `input.coverageProbability`, `input.cumulativeProbability`, `input.t`; `input.observations` for `uncertainty.typeA`; `input` for `uncertainty.typeB` |
| the second-order assessment's work limit | `options.secondOrder` (`ERR_WORK_EXCEEDED`) |
| Monte Carlo | `options.monteCarlo`, or the option or input named in 4.4 |
| a fit: its points, the normal equations, the parameters and their uncertainties | `input.points`; a prediction's value and uncertainty at `input.evaluateAt[i]` (`input.evaluateAtRegressors[i]`); its coverage factor at `input.coverageProbability` (`input.coverageFactor`), the truncated rule below 1 degree of freedom at `input.degreesOfFreedomRule` |

`ERR_WORK_EXCEEDED`, `ERR_RESULT_RANGE` and `ERR_ROUNDING_UNDECIDED` take the path of the row the calculation was in when it happened. `ERR_INTERNAL` has the empty path.

## 7. Diagnostics

A diagnostic is `{ "code", "severity", "params" }`. The severity belongs to the code (`info`: a fact of how the result was obtained; `warning`: a condition under which the result needs a second look). The engine's own English rendering is a convenience; a caller renders its own from the code and the parameters. Parameters are written as in section 6, `name` (kind); a quantity is named by its symbol.

| Code | Severity | SPEC | When | Parameters |
| --- | --- | --- | --- | --- |
| `DIAG_ZERO_COMBINED_UNCERTAINTY` | warning | 4.3 | u_c = 0 | none |
| `DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE` | warning | 4.3 | ν_eff below 1 | `effectiveDegreesOfFreedom` (decimal) |
| `DIAG_EXPLICIT_SENSITIVITY` | info | 4.2 | an explicit sensitivity replaced the computed one (or is the whole component of a quantity the formula does not use) | `quantity` (text) |
| `DIAG_NON_SMOOTH_MODEL` | warning | 4.2 | a quantity appears inside the arguments of a non-smooth function, so it runs on its explicit sensitivity; not reported for a non-smooth function of constants alone | `functions` (list of text: every non-smooth function the formula uses, in the order of SPEC 3's list) |
| `DIAG_COVARIANCE_TERMS_INCLUDED` | info | 4.1 | relationships are declared and entered u_c | `count` (decimal: the number of relationships declared) |
| `DIAG_DEGREES_OF_FREEDOM_CORRELATED` | info | 4.3 | a relationship is declared and u_c is not zero: ν_eff is the generalization to correlated inputs | none |
| `DIAG_COVERAGE_FACTOR_FIXED` | info | 4.3 | k is the model's, no probability is stated | `coverageFactor` (decimal) |
| `DIAG_TYPE_A_ESTIMATE_GIVEN` | info | 4.1 | a Type A quantity has an estimate of its own, not the mean | `quantity` (text) |
| `DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION` | warning | 5 | one rectangular, triangular or U-shaped source dominates u_c: the quantity whose u_1² = g_i²/(c_i²u_i²) is the largest (g_i its contribution; with no relationship declared, c_i²u_i² itself), whose source has one of those shapes, has the rest u_R² = u_c² − u_1² at most (3/10)² of u_1² (u_R ≤ 0.3·u_1, EA-4/02 M:2022 S9.14 read for correlated terms, EURAMET cg-18 B4), so the output is distributed about as that source is and the Student t coverage factor overstates U (SPEC 5). The engine does not change k | `quantity` (text), `distribution` (one of `rectangular`, `triangular`, `uShaped`), `share` (decimal: its contribution over u_c²), `ratio` (decimal: u_R/u_1), `coverageFactor` (decimal: the coverage factor of that distribution at the model's probability, √3·p, √6·(1 − √(1 − p)) or √2·sin(πp/2), each RN34; absent when the model fixes k), `convolutionCoverageFactor` (decimal: the k for which y ± k·u_c covers the model's probability under the convolution of that distribution with a normal rest, at the written `ratio`; absent when the model fixes k, and when its own work limit of 2^28 units is spent or a digit is undecided), `distributionFactorCoverage` (decimal: the coverage probability `coverageFactor` gives under that convolution; absent with `convolutionCoverageFactor`). Both are what `statistics.dominantCoverageFactor` answers at the written `ratio` |
| `DIAG_SECOND_ORDER_SIGNIFICANT` | warning | 6 | the second-order terms raise u_c by more than 5 % (a decrease is not flagged) | `relativeIncrease` (decimal: the written figure) |
| `DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE` | warning | 6 | the model stops being defined within one standard uncertainty of an estimate (f evaluated at x_i ± u_i and x_i ± u_i/2, one input at a time) | `quantity` (text) |
| `DIAG_SECOND_ORDER_CORRELATED_INPUTS` | info | 6 | relationships are declared: the assessment takes the quantities they join as jointly normal (SPEC 6: GUM (H.10) for the estimate, the independent-input formula on the whitened inputs for the variance), whatever their own distributions | `count` (decimal: the number of relationships declared), `quantities` (list of text: the correlated quantities the assessment differentiates whose own distribution is not normal, in budget order; empty when there is none) |
| `DIAG_SECOND_ORDER_KURTOSIS_ASSUMED` | info | 6 | for some inputs the fourth moment is not known (a custom divisor) or does not exist (a standard, normal or Type A source with 4 degrees of freedom or fewer): the normal kurtosis, 3, is used for them. Only the inputs the assessment differentiates are named: one with an explicit sensitivity, or with a variance of zero, does not need a kurtosis | `quantities` (list of text, in budget order) |
| `DIAG_SECOND_ORDER_UNAVAILABLE` | info | 6 | the assessment could not be made, or binary64 does not hold the model | `reason` (one of `undefined`: the formula is undefined at the estimates in binary64; `overflow`: a literal, a value or a derivative is not a finite binary64 number; `precision`: one of the two checks below, or a u_c that is not zero whose binary64 image or square is zero or subnormal) |
| `DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT` | info | 6 | quantities with an explicit sensitivity, or in the arguments of a non-smooth function, are left out of the assessment | `quantities` (list of text, in budget order) |
| `DIAG_SECOND_ORDER_VARIANCE_NEGATIVE` | warning | 6 | the second-order variance is negative: its standard uncertainty and the ratio are `null` | `variance` (decimal: the written figure) |
| `DIAG_SECOND_ORDER_RATIO_UNDEFINED` | info | 6 | u_c is exactly zero: `relativeIncrease` is `null` (a u_c that is not zero but that binary64 cannot square is `DIAG_SECOND_ORDER_UNAVAILABLE`, `precision`) | none |
| `DIAG_MONTE_CARLO_NOT_VALIDATED` | warning | 7 | the run's verdict on the GUM interval (or the second-order one) is `notValidated`: an endpoint differs from the run's by more than δ plus twice the run's standard error of it (clause 8 of JCGM 101, SPEC 7) | `against` (one of `gum`, `secondOrder`), `dLow` (decimal), `dHigh` (decimal), `delta` (decimal), `deltaBasis` (one of `gum`, `secondOrder`, `monteCarlo`), `standardErrorLow` (decimal), `standardErrorHigh` (decimal), `sideLow` (one of `inside`, `outside`, `equal`), `sideHigh` (one of `inside`, `outside`, `equal`), `stateLow` (one of `within`, `undecided`, `beyond`), `stateHigh` (one of `within`, `undecided`, `beyond`): the members of the same names of the comparison (section 5) |
| `DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE` | warning | 7 | the verdict is `inconclusive`: no endpoint is beyond δ by more than twice its standard error, but one is within twice its standard error of δ, so the run cannot tell (SPEC 7); more trials, or a finer adaptive run, decide it | `against` (one of `gum`, `secondOrder`), `dLow` (decimal), `dHigh` (decimal), `delta` (decimal), `deltaBasis` (one of `gum`, `secondOrder`, `monteCarlo`), `standardErrorLow` (decimal), `standardErrorHigh` (decimal), `sideLow` (one of `inside`, `outside`, `equal`), `sideHigh` (one of `inside`, `outside`, `equal`), `stateLow` (one of `within`, `undecided`, `beyond`), `stateHigh` (one of `within`, `undecided`, `beyond`): the members of the same names of the comparison (section 5) |
| `DIAG_MONTE_CARLO_NOT_STABILIZED` | warning | 7 | the adaptive procedure reached its cap on trials, or spent `monteCarloWork` (4.4), before it stabilized | `trials` (decimal), `reason` (one of `trialCap`, `work`) |
| `DIAG_MONTE_CARLO_MOMENTS_UNDEFINED` | info | 7 | a t input with 4 degrees of freedom or fewer: the moments it lacks are absent (mean and standard deviation at 2 or fewer, skewness at 3 or fewer, excess kurtosis at 4 or fewer) | `quantity` (text), `degreesOfFreedom` (decimal) |
| `DIAG_MONTE_CARLO_UNDEFINED_DRAWS` | warning | 7 | the model was undefined in some trials | `count` (decimal), `trials` (decimal) |
| `DIAG_MONTE_CARLO_NORMAL_MARGINALS` | warning | 7 | quantities joined by a relationship are drawn from one multivariate Gaussian (SPEC 7), and some of them state another distribution of their own (rectangular, triangular, U-shaped, trapezoidal, curvilinear trapezoid, or a Student t: a standard, normal or Type A source with finite degrees of freedom): the run took their marginals as normal, with the stated covariances. A quantity of variance zero is not named | `quantities` (list of text, in budget order) |
| `DIAG_FIT_SHARED_DEGREES_OF_FREEDOM` | warning | 4.5 | a fit's uncertainties are estimated from the residuals and it states its observations as quantities: each observation's uncertainty comes from the one residual standard deviation, with n − p degrees of freedom, so a later Welch–Satterthwaite sum that takes them as independent estimates overstates ν_eff (up to n·(n − p)); the fit's own predictions have n − p | `degreesOfFreedom` (decimal: n − p), `observations` (decimal: n) |
| `DIAG_FIT_QUANTITIES_OMITTED` | info | 4.5 | the fit's observations, parameters and shared quantities together pass the 256 quantities of a request, and its `quantities` are not given | `points` (decimal: n), `maximum` (decimal: the most points whose fit would state them, 256 − p − m with m shared quantities) |
| `DIAG_MONTE_CARLO_UNAVAILABLE` | warning | 7 | no run is reported and `monteCarlo` is absent: binary64 does not hold the model, or the model is undefined in every trial; the GUM result stands | `reason` (one of `precision`: the check of binary64 below fails; `overflow`: a literal, a parameter of an input, the value or a first-order term is beyond the range of binary64, or the estimate or u_c is above 2^1013; `undefined`: the model is undefined in every trial, or in so many that fewer remain than the coverage interval needs) |

**The checks of the binary64 assessment** (SPEC 6). The assessment is reported only when both pass; otherwise `DIAG_SECOND_ORDER_UNAVAILABLE` with `reason: "precision"` and no `secondOrder`. The first is also the check of a Monte Carlo run (SPEC 7, 4.4), made by its own binary64 pass (the value at the estimates and one pass of first-order jets per differentiated quantity) whether or not the assessment is made.

1. **Against the exact result.** With y the exact value, g_i = c_i·u_i the exact first-order terms of the quantities the assessment differentiates (c_i the computed sensitivity, u_i the standard uncertainty), y₆₄ and g₆₄ the binary64 ones the assessment computed (the value at the estimates, and the Taylor coefficients f_i·u_i), G = max_i |g_i| and S = max(|y|, G): |y₆₄ − y| ≤ 10⁻⁹·S and max_i |g₆₄,i − g_i| ≤ 10⁻⁹·G, compared exactly; where S or G is zero the binary64 number must be exactly zero.
2. **The bounds** (section 5). The bound on u₂/u_c − 1 is at most 10⁻⁶ (times the ratio, when the ratio is above 1); the bound on y₂ − y is at most 10⁻³ of the larger of u_c and √|u₂²| (no limit when both are zero: there is no uncertainty to judge the shift against, and it is written through its bound); every bound is finite; and a negative u₂² exceeds its bound (its sign is decided).

What each catches that the other cannot: the first compares with the truth, so it sees a binary64 program that differs from the exact model in what it computes (a step function whose jump the binary64 argument crosses, `floor(sqrt(2)^2)`; a sum that loses a term, `x2 + x1 − x1` with x1 near 10^14), which the bounds, being bounds of the binary64 program, do not; but it sees only y and the first-order terms. The second bounds every figure, the second and third derivatives included, where cancellation inside the Taylor passes leaves noise the first cannot see (`x2·(3·x2 − x1/x2)` with x1 near 10^31: the two ±2x1/x2² terms of the second derivative cancel to 6). A first-order part of exactly zero leaves u₂² to the second-order terms alone: the first check then needs the binary64 first-order terms to be exactly zero too (`x·((π/x)/k)` fails it, `x²` at 0 passes).

## 8. Canonical JSON and fingerprints

**Canonical JSON** is RFC 8785 for the values the engine fingerprints: no whitespace; members sorted by the UTF-16 code units of their names (so `"\ud83d\ude00"` sorts before `"\ufb33"`, which code point order would reverse); strings escaped as the RFC says (`\"`, `\\`, `\b`, `\t`, `\n`, `\f`, `\r`, other controls below 0x20 as lower-case `\u00xx`, everything else as itself in UTF-8). **There are no JSON numbers in a canonical document**: every number is a string of decimal text. The writer refuses a number and a repeated name. It is tested against the examples of RFC 8785 that apply (sections 3.2.2 and 3.2.3: the string escapes, the literals, the sort order).

**The canonical text of an exact decimal** is the text rule of SPEC 2.3 without the rounding (section 1): `c × 10^e` with `c` not divisible by ten, written by the General Decimal Arithmetic *to-scientific-string* (plain notation when the exponent is not positive and the leading digit is at or after 10^−6: `0.5`, `0.000001`, `123.456`; scientific otherwise: `1E-7`, `1.5E-7`, `1E+40`, always with an explicit exponent sign), except that an integer of at most 34 digits is written in full: `20`, `100`, `1230`, `12345678901234567890`. Zero is `0`, with no sign. Equal values have equal text, so `"0.50"`, `0.5` and `"5e-1"` are one input, and so are `"100"`, `1e2` and `100.0`. Decided against fixed-point text, which would be 4 900 characters for `1e4900`, and against a coefficient/exponent pair, which reads worse.

### 8.1 `inputFingerprint`

SHA-256, as 64 lower-case hex digits, of the canonical JSON of this document (members sorted as always; a member that is absent is not written):

| Member | Written for | Value |
| --- | --- | --- |
| `contract` | every operation | `"1.1"`, `"1.2"`, `"1.3"` or `"1.4"`: the oldest contract whose computation of the document is the current one (below) |
| `op` | every operation | the operation name |
| `formula` | `formula.check`, `formula.evaluate`, `model.evaluate`, `model.estimate` | the formula's normal form, a string produced by the formula layer (below). A worksheet and a joint evaluation have no `formula` member: their normal forms are in their steps and measurands |
| `options` | `model.evaluate`, `model.evaluateJoint`, `model.estimate` | `secondOrder` (boolean, resolved), `monteCarlo` when asked: `kind`, and `trials`, `significantDigits`, `seed`, `coverageProbability`, `maxTrials` and `maxWork` when given (an absent `maxTrials` is the model's own cap and stays absent: the model that determines it is in this document; section 1), as decimal text |
| `input` | every operation | the exact inputs, below |

**The normal form** is the text of the formula's tree, written by the formula layer: two formulas have the same normal form exactly when they have the same tree. Whitespace, redundant parentheses, unary plus and the spelling of a literal are not in it; everything else is (`a+b` and `b+a`, `x*1` and `x`, `--x` and `x` are different). It is written as follows:

1. No whitespace.
2. A literal is its exact value, written as the canonical text of an exact decimal (above; SPEC 2.3 without rounding): `0.50`, `.5` and `5e-1` are `0.5`; `1e2` and `100.0` are `100`; `0.0000001` is `1E-7`; `1e40` is `1E+40`. A literal has no sign.
3. A variable is its name. A call is the function's name, `(`, its arguments separated by `,`, and `)`: `pi()`, `min(a,b,c)`.
4. Every other node is its operands around its operator (`+ - * / ^`, or a leading `-` for negation), each operand in parentheses exactly when its level is below the minimum for its place. Levels: binary `+` and `-` 1; `*` and `/` 2; negation 3; `^` 4; a literal, a variable or a call 5. Minimum, left and right: `+`, `-`: 1 and 2; `*`, `/`: 2 and 3; `^`: 5 and 3; negation's operand: 3.

So `(a+b)+c` is `a+b+c`, `a+(b+c)` is `a+(b+c)`, `-(2^2)` is `-2^2`, `(-2)^2` is `(-2)^2`, `2^(3^2)` is `2^3^2`, `a*(-b)` is `a*-b`, `a-(-b)` is `a--b`. Reading a normal form back gives the same tree. **A normal form as an input**: a caller that stores normal forms and evaluates them later should pass the formula limits at their ceilings (section 9), because a normal form can spell a literal longer than it was written (`1e-6` is `0.000001`, `1e33` is thirty-four digits) or with an exponent that was not written (`0.0000000000001` is `1E-13`, an exponent of 13 above the default of 12). At the ceilings a normal form is refused in one case only, its length: the text above 20 000 code units (`maxExpressionLength`; 4 000 literals `1e33` are 20 000 written and 140 000 normal), or one literal's text above 512 bytes (`maxNumberLiteralLength`; 506 significant digits written `…e-511`, 511 bytes, are `0.000001…`, 513). The tree, its nodes, depth, names, digits and exponents are the formula's own, and the ceilings hold them.

`input` by operation (a number is its canonical decimal text; an optional member is written only when given or when it has a default that is resolved; degrees of freedom are a number or `Infinity`). **The formula limits are in no fingerprint**: they decide whether a request is accepted, not what it computes (SPEC 3). In a worksheet they can decide whether a step's formula is read, and so whether the step enters with its normal form or with its text; the limits themselves are still not written.

| Operation | `input` |
| --- | --- |
| `formula.check` | `variables`: the sorted names, when given |
| `formula.evaluate` | `values`: symbol → number |
| `formula.evaluateSteps` | `values`: symbol → number; `steps`: the array of `{ name, formula }` in the order given, `formula` the step's normal form; a step whose formula is not read (it does not parse, breaks a formula limit, or comes when the work budget is spent: during the reading of its literals or at an earlier step) is `{ name, text }` instead, `text` the formula as the request wrote it (its escapes decoded, nothing else changed) |
| `model.evaluate` | `quantities`: symbol → `{ estimate?, uncertainty, degreesOfFreedom?, sensitivity? }` (`degreesOfFreedom` is always written, as a number or `Infinity`: the default is resolved, `n − 1` for a Type A source that states none and `Infinity` for every other); `relationships`: array of `{ kind, between: [low, high], value }`, `between` in UTF-16 order and the array sorted by it (a relationship is a set of pairs); `coverageProbability` with `degreesOfFreedomRule` (the rule's name), or `coverageFactor`, as stated |
| `model.estimate` | as for `model.evaluate` |
| `model.evaluateJoint` | `quantities` and `relationships` as for `model.evaluate`; `measurands`: the array of `{ name, formula }` in the order given, `formula` its normal form, with its own coverage when it states one (as for `model.evaluate`); the coverage as for `model.evaluate` |
| `uncertainty.typeA` | `observations`: the array of numbers **in the order given** (a series is a sequence; reordering it is a different input); `averagedReadings` when it is not their count |
| `uncertainty.typeB` | `uncertainty` |
| `statistics.coverageFactor` | `coverageProbability`, `degreesOfFreedom` (resolved: absent is `Infinity`), `degreesOfFreedomRule` |
| `statistics.studentTQuantile` | `cumulativeProbability`, `degreesOfFreedom` |
| `statistics.studentTCdf` | `t`, `degreesOfFreedom` |
| `statistics.normalQuantile` | `cumulativeProbability` |
| `statistics.welchSatterthwaite` | `terms`: symbol → `{ scaledUncertainty, degreesOfFreedom }` (absent resolved to `Infinity`); `correlations`: array of `{ between: [low, high], value }` sorted by pair |
| `statistics.dominantCoverageFactor` | `distribution`, `coverageProbability`, `ratio` |
| `curve.fit` | `model`: `{ kind, degree, intercept, center }` or `{ kind, regressors, intercept }`, the defaults resolved; `points`: the array in the order given of `{ x or regressors, y, weight?, standardUncertainty?, influences? }` (weights that are all 1 are not written; `influences` when the point has them); `evaluateAt` or `evaluateAtRegressors` when not empty; the coverage when given, as for `model.evaluate`; `parameterNames` and `observationPrefix`, resolved; `quantities` and `relationships` as for `model.evaluate` when the fit has shared quantities |

**The contract member.** A request an earlier contract could make keeps its fingerprint unless a later contract changed what it computes. The member is `"1.4"` for a document that holds the operation `curve.fit` (every fit gives its fitted values), `model.evaluateJoint` (every joint result gives each measurand's fingerprints), `model.estimate` or `statistics.dominantCoverageFactor`; or a `model.evaluate` with `monteCarlo` (its streams and its work changed) or with `coverageProbability` and a `rectangular`, `triangular` or `uShaped` source (the dominant-contribution diagnostic states the convolution's factor). Otherwise it is `"1.3"` for a `model.evaluate` with the second-order assessment on (`secondOrder` `true`, the default), with `monteCarlo`, or with relationships declared; or a `model.evaluateJoint` with the second-order assessment on or relationships declared: contract 1.3 proves the second-order bounds and assesses correlated inputs, changes every Monte Carlo comparison, and reports the dominant-contribution diagnostic under relationships. Otherwise it is `"1.2"` for a document that holds something 1.1 did not define, which is any of: the operation `model.evaluateJoint`; a source `trapezoidal`, `curvilinearTrapezoid` or `influences`; a `typeA` source by its standard deviation or variance; `averagedReadings` (written only when it is not the count of the observations); a `standard` source written by its `variance` (below); and `"1.1"` for the rest.

An uncertainty source is `{ kind, … }` with the members of its variant as in 4.5, except that **a standard deviation is written as itself when its square root is rational and as its variance otherwise**: `standardUncertainty` of a `standard` source given as `variance` `0.01` is written `standardUncertainty` `0.1`, and `variance` `0.02` is written `variance` (a decimal has a rational root only when it is the square of a decimal, so the root written is exact); the same for `standardDeviation` and `variance` of a `typeA` source. So one number given either way is one input, and a variance whose root no decimal holds is kept exact. **A bound is always written `halfWidth`**: the half-width given, or the exact `(upper − lower)/2` of the limits given (`limits: { lower: -1, upper: 1 }` and `halfWidth: 1` are one input); an array `observations` in the order given. **Not in the fingerprint**: `unit`, `source`, `certificateId`, `calibrationDate`, `notes`, `metadata`, the order of members and of quantities, whitespace, the spelling of a number or of a string (an escape), whether a bound came as limits, the engine's version, the module's digest.

A worked example. The request `{"op":"statistics.normalQuantile","input":{"cumulativeProbability":"0.975"}}` has the canonical input document

```
{"contract":"1.1","input":{"cumulativeProbability":"0.975"},"op":"statistics.normalQuantile"}
```

and the input fingerprint `cce0e3622afa71085bf4129c497b5b08881fa5a8b24646c51c2d609636e8ae47`.

A worked example of a worksheet. The request

```json
{"op":"formula.evaluateSteps","input":{"values":{"m":"2.50","g":9.81},"steps":[
  {"name":"w","formula":"m * g"},{"name":"half","formula":"w / 2"},
  {"name":"bad","formula":"w +"},{"name":"after","formula":"bad * 2"}]}}
```

whose formulas have the normal forms `m*g`, `w/2` and `bad*2`, and whose third formula does not parse, has the canonical input document

```
{"contract":"1.1","input":{"steps":[{"formula":"m*g","name":"w"},{"formula":"w/2","name":"half"},{"name":"bad","text":"w +"},{"formula":"bad*2","name":"after"}],"values":{"g":"9.81","m":"2.5"}},"op":"formula.evaluateSteps"}
```

and the input fingerprint `0631c760587aa24e3b874478f4f9a89219da7f9dbd51376e8a0553be098c50fa`. Its result (`w` = 24.525, `half` = 12.2625, `bad` refused with `ERR_FORMULA_SYNTAX` at position 3 where the formula ends, `after` refused with `ERR_DEPENDENCY_FAILED` because it names `bad`; no diagnostic) has the canonical result document

```
{"diagnostics":[],"inputFingerprint":"0631c760587aa24e3b874478f4f9a89219da7f9dbd51376e8a0553be098c50fa","result":{"steps":[{"name":"w","value":"24.525"},{"name":"half","value":"12.2625"},{"error":{"code":"ERR_FORMULA_SYNTAX","params":{"found":"","position":"3"}},"name":"bad"},{"error":{"code":"ERR_DEPENDENCY_FAILED","params":{"step":"bad"}},"name":"after"}]}}
```

and the result fingerprint `6e3104ed14eddbf43ea3b58a288b204d2ba5b83abe68e355335fe070543dc43c`. All three digests were computed independently with Python's `hashlib` and an RFC 8785 writer of a few lines; the tests assert them.

### 8.2 `resultFingerprint`

SHA-256 of the canonical JSON of `{ "inputFingerprint": …, "result": …, "diagnostics": … }`:

- `result` is the result of section 5 **without its echoes**: the symbols and the numbers (strings; infinite degrees of freedom are `Infinity`, a share that does not exist is `null`), and the counts as decimal text. Not in it: the `kind`, the metadata of the budget entries, the normal form and the tree of `formula.check` (the tree is determined by the normal form, which is in the input fingerprint), the build. In it: `combinedVariance` of a model; for a worksheet, each step as `{ name, value }` or `{ name, error: { code, params } }`, in order (an error's path follows from the step's index and its message from the code and the parameters, so neither is written).
- `diagnostics` is the array of `{ "code", "params" }` (no severity, which the code determines, and no message), sorted by their canonical text so that the order in which the engine found them does not matter.

The engine's version is not in either fingerprint: a build that computes the same numbers produces the same fingerprints. The response records the build beside them (`build.engineVersion`); the digest of the module is recorded by the host that loaded it, as `build.moduleSha256` (64 lower-case hex digits), because a module cannot hold its own digest.

## 9. Formula limits

`options.formulaLimits` may name any of the limits below. A limit can be **lowered** to the minimum and **not raised** above its ceiling (`ERR_OUT_OF_RANGE`, at the limit). They are in no fingerprint (SPEC section 3). In a worksheet they apply to each step's formula on its own.

| Limit | Default | Ceiling | Minimum |
| --- | --- | --- | --- |
| `maxExpressionLength` | 2000 | 20000 | 1 |
| `maxAstDepth` | 256 | 512 | 1 |
| `maxAstNodes` | 512 | 10000 | 1 |
| `maxIdentifierLength` | 96 | 256 | 1 |
| `maxNumberLiteralLength` | 128 | 512 | 1 |
| `maxSignificantDigits` | 128 | 512 | 1 |
| `maxExponentMagnitude` | 12 | 4931 | 0 |

What each limit measures (SPEC 3):

- `maxExpressionLength`: the formula text in **UTF-16 code units**, the unit of an error's `position` (and of a JavaScript caller's `formula.length`). The request field itself is bounded in bytes (`formulaBytes`, section 10), which is never fewer than its code units.
- `maxAstDepth`: the depth of the tree, **a leaf being 1** and a node one more than its deepest child. Parentheses and unary plus are not nodes.
- `maxAstNodes`: the nodes of the tree: literals, variables, negations, binary operations and calls.
- `maxIdentifierLength`: the bytes of one identifier (a variable or a function name).
- `maxNumberLiteralLength`: the bytes of one literal as written (`0.50e+1` is 7).
- `maxSignificantDigits`: the digits of a literal's coefficient, integer and fraction part together, after its leading zeros (`0.00120` has 3, `1000` has 4).
- `maxExponentMagnitude`: the magnitude of the exponent as written (`1e13` is 13; `10000000000000` has none).

A formula is refused at its **first problem in reading order**; where one node breaks both the node count and the depth, **the node count is reported**. In order: a character that starts no token, or a token where none can come (`found` is the token's text, or the empty string at the end of the formula); a token's own limits when it is read (an identifier's length; a literal's length, then its digits, then its exponent, then a value of 2^16384 or more, `ERR_RESULT_RANGE`); an unknown function when its name is followed by `(`; an arity when its `)` is read; and the node count, then the depth, when a node is completed, children before parents.

## 10. Boundary limits

Enforced when the request is read, by constants of `limits.rs`; no request or option changes them. `info` reports them.

| Limit | Value | Meaning |
| --- | --- | --- |
| `requestBytes` | 16777216 | the request text |
| `nestingDepth` | 32 | arrays and objects (the deepest legitimate request is 7) |
| `keyBytes` | 256 | a member name, decoded |
| `textBytes` | 4096 | notes, a metadata string |
| `shortTextBytes` | 256 | unit, source, certificate identifier, calibration date |
| `formulaBytes` | 20000 | a formula (of a worksheet: each step's) |
| `identifierBytes` | 256 | a symbol |
| `tagBytes` | 64 | a tag: `op`, and the `kind` of an uncertainty source, a relationship or a Monte Carlo run; a longer one is `ERR_STRING_TOO_LONG` before it is compared |
| `numberTokenBytes` | 512 | one number, as a JSON number or as text; the decimal exponent of its leading digit is at most 4931 and that of its last non-zero digit at least −4932, so that its exact value has a numerator and a denominator below 2^16384 (10^4932 < 2^16384). It is the only length limit of a request's numbers: the digit and exponent limits of section 9 are a formula's |
| `quantities` | 256 | quantities of a model |
| `variables` | 256 | values of `formula.evaluate`, names of `formula.check` |
| `terms` | 256 | terms of `statistics.welchSatterthwaite` |
| `observations` | 10000 | one series |
| `totalObservations` | 100000 | all the series of one request |
| `relationships` | 32640 | every pair of 256 quantities |
| `metadataEntries` | 32 | free metadata entries of one quantity |
| `steps` | 4096 | steps of a worksheet |
| `stepValues` | 16384 | values of a worksheet |
| `measurands` | 64 | measurands of `model.evaluateJoint` |
| `averagedReadings` | 1000000000 | the readings a Type A source may say are averaged |
| `composedNodes` | 65536 | nodes of a formula once the measurands and `influences` quantities it names are written into it (4.4.1); below the 100 000 nodes the binary64 layers read |
| `monteCarloMinTrials` | 1000 | |
| `monteCarloMaxTrials` | 10000000 | |
| `monteCarloMaxSignificantDigits` | 4 | |
| `monteCarloWork` | 500000000 | the most work a Monte Carlo run may cost, in units of one arithmetic instruction (4.4) |
| `fitPoints` | 1000 | points of a fit (4.8) |
| `fitDegree` | 10 | the highest degree of a polynomial fit |
| `fitRegressors` | 10 | regressors of a linear fit |
| `fitEvaluations` | 64 | points a fit's predictions are asked at |
| `fitPrefixBytes` | 250 | the prefix of a fit's observation names |

The exact-value limit (numerator and denominator below 2^16384), the work budget, the Ziv precision cap and the module's memory ceiling of SPEC section 10 belong to the layers that enforce them; they report `ERR_RESULT_RANGE`, `ERR_WORK_EXCEEDED` and `ERR_ROUNDING_UNDECIDED`.

## 11. The interface of the calculation layer

```rust
use v1::protocol::{decode_request, handle, respond, Calculator, Build, Evaluated, ProtocolError, Request};

pub trait Calculator {
    fn evaluate(&self, request: &Request) -> Result<Evaluated, ProtocolError>;
}
pub fn handle(request: &[u8], calculator: &impl Calculator, build: &Build<'_>) -> String;

pub struct Evaluated { pub normal_form: Option<String>, pub diagnostics: Vec<Diagnostic>, pub body: ResultBody }

// formula.check
pub struct FormulaCheckResult { pub variables: Vec<String>, pub node_count: u64, pub depth: u64, pub tree: SyntaxTree }
pub struct SyntaxTree { pub nodes: Vec<SyntaxNode>, pub root: usize }
pub enum SyntaxNode {
    Literal { value: String },
    Variable { name: String },
    Negate { operand: usize },
    Binary { operator: SyntaxOperator, left: usize, right: usize },
    Call { function: String, arguments: Vec<usize> },
}
pub enum SyntaxOperator { Add, Subtract, Multiply, Divide, Power }

// formula.evaluateSteps
pub struct FormulaEvaluateStepsRequest { pub limits: FormulaLimits, pub values: BTreeMap<String, Decimal>, pub steps: Vec<Step> }
pub struct Step { pub name: String, pub formula: String }
pub struct FormulaEvaluateStepsResult { pub steps: Vec<StepOutcome> }
pub struct StepOutcome { pub name: String, pub normal_form: Option<String>, pub outcome: Result<String, ProtocolError> }

// a bound, whichever way it was given
impl Bound { pub fn half_width(&self) -> Decimal; }
```

`handle` is the whole call: it reads the request, answers `info` itself, hands every other request to the calculator, checks that the result belongs to the request, computes both fingerprints, and writes the response. The calculator returns an `Evaluated { normal_form, diagnostics, body }`, with `normal_form` set for the three operations that read one formula, or a `ProtocolError::new(code, path, params)`; `field_path` and `index_path` write a path the way requests do. Nothing in it panics; a result that does not fit the request is `ERR_INTERNAL`. What "fits" means, beyond the body being the operation's:

- **`formula.check`**: the tree is an arena whose children each have a smaller index than their node, every node but the root is the child of exactly one node and the root of none, names are symbols, a literal is decimal text, and `nodeCount`, `depth` and `variables` are the arena's (a shared node would be written twice, and sharing repeated down a chain would write a text exponential in the arena; it is refused before anything is written).
- **`formula.evaluateSteps`**: one `StepOutcome` per step, in order, under the step's name; a step that succeeded has a normal form; a step whose formula was not read has `normal_form: None` and enters the input fingerprint with its text; a step's error is a calculation code at a path inside `input.steps[i]`; after the first `ERR_WORK_EXCEEDED` every step is `ERR_WORK_EXCEEDED`; an `ERR_DEPENDENCY_FAILED` names an earlier step that failed. A step whose outcome is `ERR_INTERNAL` makes that error the response.

## 12. Measured growth

The deterministic laws run with the suite (`tests/growth.rs`): the bytes the reader looks at, against the size of the request, for every shape, and the bounded prefix after which a hostile request is refused. Time and peak memory are measured by the ignored test `probe` (`PROBE_SHAPE`, `PROBE_N`, `PROBE_REPEAT`; time is the process's CPU time from `/proc/self/stat`, peak memory the growth of `VmHWM` while one request is read and its typed data is held; the request text itself is not counted). One core of the development machine, release build without LTO:

| Shape | Request | Looked at / bytes | MB/s | Peak memory / request |
| --- | --- | --- | --- | --- |
| 256 quantities, 4 metadata entries each, `op` last | 58 KB | 2.08 | 39 | 13 (0.76 MB) |
| one series of 10 000 observations of 17 digits | 209 KB | 1.00 | 106 | 2.9 |
| 10 quantities, 5 series of 10 000 observations | 1.05 MB | 2.00 | 88 | 1.9 |
| 100 000 observations written `1` | 200 KB | 1.00 | 18 | 17.7 (3.5 MB) |
| 32 640 relationships (every pair of 256 quantities) | 2.09 MB | 2.00 | 33 | 3.1 |
| 256 quantities with 32 metadata entries each | 192 KB | 1.02 | 31 | 9.7 (1.8 MB) |
| a formula of 20 000 bytes | 20 KB | 1.00 | 909 | |
| a worksheet of 1 024 values and 256 steps, `op` last ¹ | 44 KB | 2.00 | 48 | 11 (0.49 MB) |
| a worksheet of 1 024 values and 256 steps of 20 000 bytes each, `op` last ¹ | 5.16 MB | 2.00 | 573 | 1.05 |
| whitespace to the 16 MiB limit | 16 MiB | 1.00 | 1056 | 0 |

The worksheet rows were measured at the caps of the time (1 024 values, 256 steps); the caps are now 16 384 and 4 096 (section 10), and the deterministic laws of `tests/growth.rs` hold at them (linear in the request up to 16 384 values and 4 096 steps, refusal at the first excess item); the time and memory probe has not been run again at the new caps.

¹ Measured later than the other rows, on the same machine, in a run where the first row measured 63 MB/s and 16 (0.93 MB): compare the worksheet rows with that, not with the figures above.

- **Time is linear in the size of the request** for every shape: 32, 64, 128, 256 quantities take 0.16, 0.31, 0.58, 1.17 ms; 1 000 to 10 000 observations take 0.22 to 2.0 ms; 2 016 to 32 640 relationships take 4.4 to 63 ms (16 times the entries, 14 times the time). The reader looks at every byte twice at most (`op` last, or a source with its `kind` last), three times at the very most. There is no `n·log n` anywhere visible: the one logarithm is the binary search of a map of at most 1 024 entries.
- **Peak memory** is the typed data: a number is 32 bytes (up to 22 digits inline, no allocation; more digits cost one allocation), a relationship about 190 bytes, a quantity about 1.2 KB with its metadata. For the largest realistic requests this is **1.9 to 3.1 times the size of the request**; it is 10 to 18 times for requests made of tiny tokens (a one-digit observation is 2 bytes of text and 32 of data), where the absolute figure is what matters, and the counts of section 10 bound it: everything at its cap at once is about 12 MB of structure, plus the strings, which are never more than the request's own bytes. Small requests show hundreds of KB because the allocator takes memory in steps.
- **Many keys, deep nesting, repeated keys** cost nothing, because they are refused early: a request with 100 000 variables is refused at the 257th (the reader has looked at about 5 000 of its 1 MB), a repeated key at its second occurrence (200 000 repeats: under 200 bytes looked at), nesting at the 33rd level (2 000 000 opening brackets: none looked at beyond the first), a worksheet's 4 097th step and 16 385th value at once. The old quadratic lookup (10 000 variables against 100 000 inputs: 18.5 s) cannot be asked for: both sides are capped, and the caller of this module receives them in a `BTreeMap`.
- A quadratic lookup is not possible by construction: an object with a known schema marks the members it has seen in a bit set; an object with data as keys (quantities, values, metadata, terms) is a `BTreeMap` of at most 16 384 entries; the duplicate check of relationships is a `BTreeSet` of numbers, and of a worksheet's names a `BTreeSet` of at most 4 096 names beside the values' map.
- **The tree of `formula.check`** is checked and written in one pass over the arena with a stack of its own: 512 levels and 10 000 nodes are tested.

**The fuzzer** (`tests/fuzz.rs`, SplitMix64 from a seed) sends every request through `handle` with a mock calculation layer. Five requests in six are a valid request of one of the 12 operations mutated one to five times (a flipped bit, a deleted or duplicated range, an inserted byte, token or hostile number, a truncation, a byte that is not UTF-8, a replaced key, a swapped range); one in six is generated: nesting up to a million levels, objects with 100 000 members, one key repeated, numbers and strings at and around their limits, bytes that are not UTF-8, token soup, series at the cap, 250 or more quantities with metadata, relationships that name unknown symbols, and worksheets at and around their caps (16 384 values, 4 096 steps, a repeated step name, a step named like a value with either member first, a formula of 20 000 bytes in every step up to the request limit). It asserts: no panic; the reader looked at no more than three times the request plus 256 bytes; the response is well-formed JSON; it is a success exactly when the request decodes; an error has a known code, a path that reads back, parameters and a message; a success has both fingerprints, and the input fingerprint is the same when computed twice. Beside it, every prefix of every valid request is answered. The short run (6 000 requests) is part of the suite. `fuzz_long` is 1 200 000 requests: **1 200 000 requests, 11.9 GB, 85 212 accepted (every operation; 11 185 worksheets), 30 different error codes (`ERR_DUPLICATE_ITEM` 5 320 times), no failure** (re-run for the 1.0.0 dossier on 2026-12-18: 478 s on one core of a loaded machine; an earlier run, before the protocol changes of the security round, accepted 84 841 in 283 s).

## 13. What this file decides for SPEC.md

1. **The SHA-256 of the module** (SPEC 9) cannot be inside the module. The response records the engine version; the host records the digest.
2. **The second-order bounds** (SPEC 6) differ from SPEC's paragraph in two details, for SPEC to follow or overrule. (a) The bound on u₂/u_c − 1 is compared with 10⁻⁶ times the ratio when the ratio is above 1: a model whose second-order terms multiply u_c a thousand times over is judged by the ratio's own digits. (b) The bound on y₂ − y is compared with 10⁻³ of the larger of u_c and √|u₂²| (the size of the second-order terms also when u₂² is negative), and not at all when both are zero. (Up to contract 1.2 two more details were here: the elementary functions taken as accurate to four units in the last place and `student_t_inverse_2t` to 2⁻³⁰ of max(|t|, 1). From 1.3 neither is assumed: each call's error is proved by the exact layer.)
3. **The binary64 check of a Monte Carlo run** (SPEC 7: "the estimate and u_c must lie where binary64 keeps its full precision") is made precise in 4.4: u_c not zero is at least 2⁻⁹⁶⁹ (a unit in its last place is still a normal number), the estimate and u_c at most 2¹⁰¹³ (every value within 512 u_c of the estimate is finite), and the rounding of the sample (half a unit in the last place of the estimate, and of each input's estimate times its sensitivity) at most a hundredth of the smallest δ of the run. The last is a condition on the ratio of u_c to the estimate (at two digits, u_c at least 2.2·10⁻¹² of |y|): a model whose spread binary64 cannot resolve at the estimate is not run, where JCGM 101 would run it and report the rounding as spread.
4. **The charge of reading a number** (SPEC 10: "the charge is a function of the operands alone"): the power of ten a number needs is built once per calculation and copied after (`int::pow10_cached`), so the second number of an exponent is charged less than the first. The charge is a function of the request, as the constants π, ln 2 and ln 10, computed once per calculation, already are; SPEC's sentence should read "of the request alone".
