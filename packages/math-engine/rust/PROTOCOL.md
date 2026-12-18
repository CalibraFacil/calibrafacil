# The engine's wire protocol, version 1.0

What a request and a response look like, which errors and diagnostics exist, how fingerprints are made, and which limits hold. [`SPEC.md`](./SPEC.md) says what the engine computes; this file says how it is asked and how it answers (SPEC sections 5, 8, 9 and 10, and the data of sections 3, 4, 6 and 7). The code is `crates/engine/src/v1/protocol/`; tests there read the tables of this file and fail when the code and the file disagree.

## 1. Conventions

- **One request, one response, both JSON text** (RFC 8259, UTF-8). A request is read in one pass into typed data; there is no generic tree and no recursion on the depth of the input.
- **A number is a decimal.** Wherever a number is expected, a request carries a JSON number or a JSON string of decimal text, and nothing else. The text is the number grammar of RFC 8259, section 6, for both: an optional `-`, digits with no leading zero, an optional fraction, an optional exponent. `+5`, `.5`, `5.`, `01`, `NaN`, `Infinity`, `1,5` and ` 1` are not numbers. A number is **never converted to a float**: it is read as the digits written (`0.1` is one tenth) and kept as `±digits × 10^exponent` with the digits stripped of leading and trailing zeros, together with whether it came as a number or as text.
- **One text rule for every number** (SPEC 2.3): `c × 10^e` with `c` an integer not divisible by ten, by the General Decimal Arithmetic to-scientific-string, except that an integer of at most 34 digits is written in full (`20`, `100`, not `2E+1`); zero is `0`. Results use it after RN34, the canonical form of an input in a fingerprint without the rounding.
- **No response holds a JSON number the engine computed.** Every value, every count, every parameter is a string. The only JSON number a response can contain is a metadata number echoed as its token came (section 4.1); it is in no fingerprint.
- **Infinite degrees of freedom** are the text `Infinity`, in a request (`"degreesOfFreedom": "Infinity"`, besides a positive number) and in a response. Leaving `degreesOfFreedom` out means the source's default: `n − 1` for Type A, infinite for every other source (the engine resolves it, so that `Infinity` and an absent member are one input). `null` in a response is a quantity that does not exist (the share of a zero variance).
- **A path** names a field of the request: `input.quantities.r.uncertainty.halfWidth`, `input.relationships[2].between[1]`, `options.formulaLimits.maxAstNodes`. A name that is not `[A-Za-z_][A-Za-z0-9_]*` is written `input.metadata["a.b"]`. The path of an error about the request as a whole (its size) is the empty string.
- **Defaults are resolved when the request is read.** A request that spells a default out is the same request, with the same fingerprint, as one that leaves it out.
- **No nulls, no aliases.** `null` is a value only in metadata. A field has one name; the names of 0.7.0 that were synonyms (`value` for `estimate`, `coefficient` and `correlation`, `symbols` for the pair) are unknown fields.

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
4. Two members of which only one may be given (`ERR_EXCLUSIVE_FIELDS`) are an error at the **second** of them, in document order.
5. A relationship entry is checked when it ends, in this order: absent members, the pair is two different symbols, a correlation is within [-1, 1], the pair is new.
6. The members of an object that has a tag (`op` of the request, `kind` of an uncertainty source, of a relationship, of a Monte Carlo run) are read in one pass whatever the position of the tag: the tag is found first, by reading past the members before it (checked for syntax and limits), and the object is then read again from its start, member by member, in document order. **If the tag is missing or unknown, the members of that object are not examined**; the error is the tag's. A tag that is not a string is `ERR_WRONG_TYPE` at the tag.

A consequence worth knowing: a syntax error after a semantic error is never reported, because the reader stops at the first. A semantic error after a syntax error cannot exist.

### 2.3 Cost

The reader looks at every byte of a request at most three times (the request; the stretch before a tag, read again; the stretch of one uncertainty source before its `kind`, read again). It allocates only what the typed data holds: strings are borrowed from the request until they are stored. A key lookup in an object is a binary search or a bit test, never a scan of the other keys. Measured values are in section 10.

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
| `formula.check` | `formulaLimits` | formula, optional allowed names (4.2) |
| `formula.evaluate` | `formulaLimits` | formula, values (4.3) |
| `model.evaluate` | `formulaLimits`, `secondOrder`, `monteCarlo` | the model (4.4) |
| `uncertainty.typeA` | no | observations (4.6) |
| `uncertainty.typeB` | no | one uncertainty source (4.5) |
| `statistics.coverageFactor` | no | 4.7 |
| `statistics.studentTQuantile` | no | 4.7 |
| `statistics.studentTCdf` | no | 4.7 |
| `statistics.normalQuantile` | no | 4.7 |
| `statistics.welchSatterthwaite` | no | 4.7 |

The `message` of an error is English rendered from `code` and `params` by one function; it is not part of anything that is hashed. A success carries, beside the result of the operation: `diagnostics`, `inputFingerprint`, `resultFingerprint` and `build: { "engineVersion": … }` (section 8). `info` has neither fingerprint.

## 4. Schemas of the requests

Types: **decimal** is a number as in section 1; **integer** is a decimal that is a whole number; **symbol** is a string `[A-Za-z_][A-Za-z0-9_]*` of at most 256 bytes; **text(n)** is a string of at most *n* bytes. "Required" means the member must be present; the rule for each is checked where it is read.

### 4.1 A quantity (`input.quantities.<symbol>` of `model.evaluate`)

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `estimate` | decimal | unless `uncertainty.kind` is `typeA` | for Type A the estimate is the exact mean unless one is given |
| `uncertainty` | tagged object (4.5) | yes | one source, one way |
| `degreesOfFreedom` | decimal or `"Infinity"` | no | greater than 0; absent: `n − 1` for Type A, else infinite |
| `sensitivity` | decimal | no | an explicit sensitivity coefficient |
| `unit` | text(256) | no | carried to the result |
| `source` | text(256) | no | where the value comes from; carried |
| `certificateId` | text(256) | no | carried |
| `calibrationDate` | text(256) | no | carried, not interpreted |
| `notes` | text(4096) | no | carried |
| `metadata` | object of at most 32 entries | no | flat: each value is a string (≤ 4096 bytes), a number, a boolean or `null`; carried |

The last six rows are **metadata**: they are carried to the result untouched (a metadata number as the token it came as), and they enter no fingerprint, because nothing in them can change a number.

### 4.2 `formula.check`

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `input.formula` | text(20000) | yes | the grammar of SPEC section 3 |
| `input.variables` | array of symbol, at most 256 | no | the names the formula may use; none listed twice |
| `options.formulaLimits` | object (section 9) | no | lowers limits; cannot raise any |

### 4.3 `formula.evaluate`

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `input.formula` | text(20000) | yes | |
| `input.values` | object symbol → decimal, at most 256 | yes | `{}` for a formula with no variable |
| `options.formulaLimits` | object | no | |

### 4.4 `model.evaluate`

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `input.formula` | text(20000) | yes | |
| `input.quantities` | object symbol → quantity (4.1), 1 to 256 | yes | |
| `input.relationships` | array of at most 32 640 entries | no | each entry below |
| `input.coverageProbability` | decimal | exactly one of the two | strictly between 0 and 1; the probability of the coverage interval |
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

`options.monteCarlo` is tagged by `kind`:

| `kind` | Field | Type | Required | Rule |
| --- | --- | --- | --- | --- |
| `fixed` | `trials` | integer | yes | 1 000 to 10 000 000 |
| `fixed` | `seed` | integer | no | 0 to 2^64 − 1; absent: derived from the input fingerprint (SPEC section 7) |
| `adaptive` | `significantDigits` | integer | yes | 1 to 4 |
| `adaptive` | `maxTrials` | integer | no | 1 000 to 10 000 000; default 10 000 000 |
| `adaptive` | `seed` | integer | no | as above |

### 4.5 An uncertainty source (`uncertainty` of a quantity; the whole `input` of `uncertainty.typeB`)

A tagged object: the member `kind` names the variant, and the members that variant has are the only members it may have. One source per quantity; the table is SPEC section 4.1.

| `kind` | Fields | Variance |
| --- | --- | --- |
| `standard` | `standardUncertainty` (decimal ≥ 0) | u² |
| `typeA` | `observations`: array of 2 to 10 000 decimals | s²/n, n − 1 degrees of freedom unless given |
| `normal` | `expandedUncertainty` (decimal ≥ 0), `coverageFactor` (decimal > 0) | (U/k)² |
| `rectangular` | a bound (below) | a²/3 |
| `triangular` | a bound | a²/6 |
| `uShaped` | a bound | a²/2 |
| `custom` | a bound, `divisor` (decimal > 0) | (a/d)² |

A **bound** is exactly one of `halfWidth` (decimal ≥ 0) or `limits` (`{ "lower": decimal, "upper": decimal }`, both required, upper not below lower), from which the half-width is `(upper − lower)/2`, exactly. `uncertainty.typeB` refuses `typeA` (`ERR_UNKNOWN_VARIANT`, with the allowed kinds). The 100 000 observations of all the series of one request are the cap.

### 4.6 `uncertainty.typeA`

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `input.observations` | array of 2 to 10 000 decimals | yes | |

### 4.7 Statistics

| `op` | `input` field | Type | Required | Rule |
| --- | --- | --- | --- | --- |
| `statistics.coverageFactor` | `coverageProbability` | decimal | yes | strictly between 0 and 1 |
| | `degreesOfFreedom` | decimal or `"Infinity"` | no | greater than 0; absent or `Infinity`: the normal quantile |
| `statistics.studentTQuantile` | `cumulativeProbability` | decimal | yes | strictly between 0 and 1 |
| | `degreesOfFreedom` | decimal or `"Infinity"` | yes | greater than 0 |
| `statistics.studentTCdf` | `t` | decimal | yes | any |
| | `degreesOfFreedom` | decimal or `"Infinity"` | yes | greater than 0 |
| `statistics.normalQuantile` | `cumulativeProbability` | decimal | yes | strictly between 0 and 1 |
| `statistics.welchSatterthwaite` | `terms`: symbol → `{ scaledUncertainty, degreesOfFreedom }` (absent resolved to `Infinity`); `correlations`: array of `{ between: [low, high], value }` sorted by pair |
| | `correlations` | array of at most 32 640 `{ between, value }` | no | `between` two different terms of `terms`; `value` within [-1, 1]; each pair once |

A **term** is `{ "scaledUncertainty": decimal, "degreesOfFreedom": decimal or "Infinity" }`: the signed contribution `c_i · u_i` (required; the sign matters when terms are correlated) and its degrees of freedom (greater than 0; absent: infinite). The combined variance is derived from the terms and the correlations, so it is not an input.

### 4.8 What changed from 0.7.0 and why

| 0.7.0 | 1.0 | Why |
| --- | --- | --- |
| `estimate` or `value` | `estimate` | one name; the engine used the estimate and dropped a `value` given beside it, silently |
| `standardUncertainty`, `halfWidth`, `lowerLimit`, `upperLimit`, `expandedUncertainty`, `coverageFactor`, `distribution` and `typeB: { … }` on one quantity, whose combinations were refused at run time | `uncertainty`: a tagged union | a combination that is not a source cannot be written; the error is at the field that does not belong |
| `repeatedObservations` plus an `estimate` that could be missing | `uncertainty.kind = "typeA"` | Type A is a source like the others |
| `lowerLimit` and `upperLimit` as two members, either of which could be missing | `limits: { lower, upper }` | both or neither, by shape |
| `distribution: "uniform"` and `"rectangular"`, `"u-shaped"` and `"arcsine"` | `rectangular`, `uShaped` | one name per distribution |
| `degreesOfFreedom: "Infinity"`, accepted as a number | the text `Infinity` is the one non-number a degrees-of-freedom field accepts | a Type A source can be given infinite degrees of freedom; any other text is `ERR_INVALID_NUMBER` |
| `correlations` and `covariances`, each a list of triples, a list of objects with `coefficient` or `correlation`, or a nested matrix | `relationships`: a list of `{ kind, between, value }` | one shape; a pair given twice is refused, where 0.7.0 kept the first and compared the second to a tolerance |
| `symbols` | `between` | the entry says what is between what |
| `coverageProbability` (default 0.95) and `coverageFactor` allowed together | exactly one of the two, no default | SPEC 4.3: a model states its coverage; with k fixed there is no probability to state |
| `correlatedDegreesOfFreedom: "diagonal"` | removed | the pre-0.4.0 behaviour that always warned |
| `rejectUnusedInputs` option, `QUANTITY_NOT_IN_FORMULA` warning, `allowNonSmoothWithExplicitSensitivities` | a quantity the formula does not use is `ERR_UNUSED_QUANTITY` unless it has an explicit sensitivity; non-smooth functions need explicit sensitivities, with no flag | SPEC 4.1 and 4.2 (both checks need the formula, so they are the calculation layer's) |
| `numericMode`, `angleMode`, `decimalPrecision`, `maxNumericInputLength`, `numericalDerivativeRelativeStep`, `covarianceMatrixTolerance`, `maxSignificantDigits` and `maxExponentMagnitude` for inputs | removed | SPEC section 11; the limits that remain are the formula's and the boundary's |
| limits raisable to 100 000 | fixed ceilings (section 9) | a caller must not be able to raise a limit without bound |
| compiled formula objects as input | removed | SPEC section 11 |
| `unit`, `source`, `certificateId`, `calibrationDate`, `notes`, `metadata` in the canonical input | carried to the result, in no fingerprint | SPEC section 9: nothing that can change without a number changing |

## 5. Results

Every value is a string produced by the number layer (RN34 text, SPEC section 2.3) unless said otherwise; a count is decimal text written by the protocol. An absent value is a missing member; infinite degrees of freedom are the text `Infinity`; a value that does not exist is `null`.

| `op` | Members of `result` |
| --- | --- |
| `info` | `contractVersion`, `engineVersion`, `operations`, `limits` (section 10, every value decimal text), `formulaLimits` (`default`, `ceiling`) |
| `formula.check` | `variables` (sorted), `nodeCount`, `depth` |
| `formula.evaluate` | `value` |
| `model.evaluate` | `value`, `combinedStandardUncertainty`, `effectiveDegreesOfFreedom` (`Infinity` when infinite), `coverageFactor`, `coverageProbability` (absent when the model fixes k), `expandedUncertainty`, `budget`, `secondOrder` (absent when not made), `monteCarlo` (absent when not asked) |
| `uncertainty.typeA` | `count`, `mean`, `sampleVariance`, `sampleStandardDeviation`, `varianceOfMean`, `standardUncertainty`, `degreesOfFreedom` |
| `uncertainty.typeB` | `halfWidth` (absent for a standard or normal source), `variance`, `standardUncertainty` |
| `statistics.coverageFactor` | `coverageFactor` |
| `statistics.studentTQuantile`, `statistics.normalQuantile` | `quantile` |
| `statistics.studentTCdf` | `cdf` |
| `statistics.welchSatterthwaite` | `combinedVariance`, `effectiveDegreesOfFreedom` (`Infinity` when infinite) |

A **budget** entry (one per quantity, in the UTF-16 order of the symbols): `symbol`, `kind`, `estimate`, `variance`, `standardUncertainty`, `degreesOfFreedom` (`Infinity` when infinite), `sensitivity`, `contribution`, `share` (`null` when the combined variance is zero), then the metadata of the quantity as the request gave it (`unit`, `source`, `certificateId`, `calibrationDate`, `notes`, `metadata`, each when given).

`secondOrder` (SPEC section 6): `estimateShift`, `variance`, `standardUncertainty` (`null` when the variance is negative), `relativeIncrease` (`null` when u_c is zero or the variance is negative). `monteCarlo` (SPEC section 7): `trials`, `stabilized` (adaptive only), `seed` (the one used), `mean` and `standardDeviation` (absent where they do not exist), `median`, `symmetricInterval` and `shortestInterval` (`low`, `high`), `skewness` and `excessKurtosis` (absent with the mean), `againstGum` and `againstSecondOrder` (`dLow`, `dHigh`, `delta`, `validated`).

## 6. Error codes

One enum, `ErrorCode`, 47 codes. **Request** codes are raised by the request layer, always at a path of the request. **Calculation** codes are raised by the formula, number, model, statistics and Monte Carlo layers through the same `ProtocolError` (a code, the path of the field the error is about, parameters), so that every refusal of the engine has one shape. Parameters are strings, lists of strings or booleans; whole numbers are decimal text.

| Code | Layer | When | Parameters |
| --- | --- | --- | --- |
| `ERR_REQUEST_TOO_LARGE` | request | the request is longer than `requestBytes`; the path is empty | `limit` |
| `ERR_JSON_SYNTAX` | request | the text is not JSON | `offset` (byte), `reason`: `unexpected_end`, `unexpected_character`, `expected_key`, `expected_colon`, `expected_comma_or_brace`, `expected_comma_or_bracket`, `expected_comma_or_close`, `unterminated_string`, `control_character`, `invalid_escape`, `invalid_literal`, `invalid_number` |
| `ERR_INVALID_UTF8` | request | a string holds bytes that are not UTF-8 | `offset` |
| `ERR_LONE_SURROGATE` | request | a `\uD800`–`\uDFFF` escape without its partner | `offset` |
| `ERR_TRAILING_DATA` | request | data follows the JSON value | `offset` |
| `ERR_NESTING_TOO_DEEP` | request | arrays and objects nest deeper than `nestingDepth` | `limit` |
| `ERR_DUPLICATE_KEY` | request | a name occurs twice in one object | `key` |
| `ERR_STRING_TOO_LONG` | request | a string is longer than its limit | `limit` |
| `ERR_KEY_TOO_LONG` | request | a member name is longer than `keyBytes` | `limit` |
| `ERR_WRONG_TYPE` | request | a value of another JSON type than the schema's | `expected` (`object`, `array`, `string`, `boolean`, `decimal`, `metadata value`), `found` (`object`, `array`, `string`, `number`, `boolean`, `null`) |
| `ERR_UNKNOWN_FIELD` | request | a member the schema does not name at this place | `field` |
| `ERR_MISSING_FIELD` | request | a required member is absent; the path is the member | `field` |
| `ERR_MISSING_ONE_OF` | request | none of the alternatives is given: `halfWidth` or `limits` of a bound; `coverageProbability` or `coverageFactor` of a model | `fields` |
| `ERR_EXCLUSIVE_FIELDS` | request | two members of which one may be given | `fields` |
| `ERR_UNKNOWN_OPERATION` | request | `op` names no operation | `value`, `allowed` |
| `ERR_UNKNOWN_VARIANT` | request | a `kind` that is not one of the variants | `value`, `allowed` |
| `ERR_INVALID_NUMBER` | request | a string that is not decimal text, a number token or text longer than `numberTokenBytes`, or a decimal exponent beyond ±4931 | `reason`: `syntax`, `too_long`, `exponent`; `limit` for the last two |
| `ERR_NOT_AN_INTEGER` | request | a whole number was expected | none |
| `ERR_OUT_OF_RANGE` | request | an integer outside its range (a limit above its ceiling, trials, seed, significant digits) | `min`, `max` |
| `ERR_COLLECTION_TOO_LARGE` | request | an array or object has more entries than its limit, or the request more observations than `totalObservations`; the path is the first excess entry | `limit`, `scope`: `array`, `object`, `request` |
| `ERR_TOO_FEW_ITEMS` | request | fewer items than needed (two observations, one quantity, two symbols) | `min` |
| `ERR_INVALID_IDENTIFIER` | request | a symbol that is not `[A-Za-z_][A-Za-z0-9_]*` of at most `identifierBytes` | `reason`: `empty`, `too_long`, `first_character`, `character`; `limit` for `too_long` |
| `ERR_DUPLICATE_ITEM` | request | a name listed twice in `variables` | `item` |
| `ERR_INVALID_PROBABILITY` | request | a probability not strictly between 0 and 1 | none |
| `ERR_NOT_POSITIVE` | request | a value that must be greater than zero (degrees of freedom, coverage factor, divisor) | none |
| `ERR_NEGATIVE_VALUE` | request | a value that must not be negative (an uncertainty, a half-width) | none |
| `ERR_INVALID_LIMITS` | request | `limits.upper` below `limits.lower` | none |
| `ERR_INVALID_CORRELATION` | request | a correlation outside [-1, 1] | none |
| `ERR_UNKNOWN_SYMBOL` | request | a relationship names a symbol that is not a quantity (or a term) | `symbol` |
| `ERR_SELF_RELATIONSHIP` | request | both symbols of a pair are one | `symbol` |
| `ERR_DUPLICATE_RELATIONSHIP` | request | a pair given twice | `first`, `second` (UTF-16 order) |
| `ERR_FORMULA_SYNTAX` | calculation | the formula does not parse; the path is `input.formula` | `position` (0-based, UTF-16 code units), `found` |
| `ERR_FORMULA_LIMIT` | calculation | a formula limit of section 9 is exceeded | `limit` (its name), `maximum` |
| `ERR_UNKNOWN_IDENTIFIER` | calculation | the formula uses a name that is not a quantity (or not in `variables`) | `identifier` |
| `ERR_UNKNOWN_FUNCTION` | calculation | a call of a function that is not in SPEC section 3 | `function` |
| `ERR_WRONG_ARITY` | calculation | a call with the wrong number of arguments | `function`, `expected`, `found` |
| `ERR_UNUSED_QUANTITY` | calculation | a quantity (or value) the formula does not use and that has no explicit sensitivity (SPEC 4.1); the path is the quantity | `symbol` |
| `ERR_DOMAIN` | calculation | a function outside its domain (SPEC section 3), including `student_t_inverse_2t` | `function`, `argument` (canonical text) |
| `ERR_DIVISION_BY_ZERO` | calculation | `x / 0`, `0 ^ −n` | none |
| `ERR_WORK_EXCEEDED` | calculation | the work budget of SPEC section 10 is spent | none |
| `ERR_ROUNDING_UNDECIDED` | calculation | the Ziv precision cap is reached | `function` |
| `ERR_RESULT_RANGE` | calculation | an exact value would need a numerator or denominator of 2^16384 or more | none |
| `ERR_NON_DIFFERENTIABLE_MODEL` | calculation | a quantity appears inside the arguments of a non-smooth function (SPEC 4.2) and has no explicit sensitivity | `function`, `quantity` |
| `ERR_INVALID_COVARIANCE` | calculation | a covariance whose square exceeds the product of the two variances, or that is not zero when either variance is (SPEC 4.1); the path is the relationship | `first`, `second` |
| `ERR_COVARIANCE_NOT_PSD` | calculation | the matrix of correlations has an eigenvalue below −10⁻³⁰ (SPEC 4.1) | `symbol` (where the check failed) |
| `ERR_MONTE_CARLO_UNDEFINED` | calculation | the model is undefined in every trial | `trials` |
| `ERR_INTERNAL` | calculation | a check the engine's own code should make impossible failed; never a panic | `site` |

## 7. Diagnostics

A diagnostic is `{ "code", "severity", "params" }`. The severity belongs to the code (`info`: a fact of how the result was obtained; `warning`: a condition under which the result needs a second look). The engine's own English rendering is a convenience; a caller renders its own from the code and the parameters. Parameters are strings, lists of strings and booleans; a quantity is named by its symbol.

| Code | Severity | SPEC | When | Parameters |
| --- | --- | --- | --- | --- |
| `DIAG_ZERO_COMBINED_UNCERTAINTY` | warning | 4.3 | u_c = 0 | none |
| `DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE` | warning | 4.3 | ν_eff below 1 | `effectiveDegreesOfFreedom` |
| `DIAG_EXPLICIT_SENSITIVITY` | info | 4.2 | an explicit sensitivity replaced the computed one (or is the whole component of a quantity the formula does not use) | `quantity` |
| `DIAG_NON_SMOOTH_MODEL` | warning | 4.2 | the model uses non-smooth functions: the quantities inside them run on explicit sensitivities | `functions` |
| `DIAG_COVARIANCE_TERMS_INCLUDED` | info | 4.1 | the relationships entered u_c | `count` |
| `DIAG_DEGREES_OF_FREEDOM_CORRELATED` | info | 4.3 | ν_eff by the generalization to correlated inputs | none |
| `DIAG_COVERAGE_FACTOR_FIXED` | info | 4.3 | k is the model's, no probability is stated | `coverageFactor` |
| `DIAG_TYPE_A_ESTIMATE_GIVEN` | info | 4.1 | a Type A quantity has an estimate of its own, not the mean | `quantity` |
| `DIAG_SECOND_ORDER_SIGNIFICANT` | warning | 6 | leaving the second-order terms out understates u_c by more than 5 % | `relativeIncrease` |
| `DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE` | warning | 6 | an estimate lies within one standard uncertainty of where the model stops being defined | `quantity` |
| `DIAG_SECOND_ORDER_CORRELATED_INPUTS` | info | 6 | the inputs are correlated: the formula does not apply | `count` |
| `DIAG_SECOND_ORDER_NON_NORMAL_INPUTS` | info | 6 | an input is not normal: the formula does not apply | `quantities` |
| `DIAG_SECOND_ORDER_UNAVAILABLE` | info | 6 | the assessment could not be made | `reason`: `undefined`, `overflow` |
| `DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT` | info | 6 | quantities with an explicit sensitivity, or in the arguments of a non-smooth function, are left out of the assessment | `quantities` |
| `DIAG_SECOND_ORDER_VARIANCE_NEGATIVE` | warning | 6 | the second-order variance is negative: its standard uncertainty and the ratio are `null` | `variance` |
| `DIAG_SECOND_ORDER_RATIO_UNDEFINED` | info | 6 | u_c is zero: `relativeIncrease` is `null` | none |
| `DIAG_MONTE_CARLO_NOT_VALIDATED` | warning | 7 | the GUM interval is not validated by the run (clause 8 of JCGM 101) | `against` (`gum`, `secondOrder`), `dLow`, `dHigh`, `delta` |
| `DIAG_MONTE_CARLO_NOT_STABILIZED` | warning | 7 | the adaptive procedure reached `maxTrials` first | `trials` |
| `DIAG_MONTE_CARLO_MOMENTS_UNDEFINED` | info | 7 | a t input with 2 degrees of freedom or fewer: no mean, no standard deviation | `quantity`, `degreesOfFreedom` |
| `DIAG_MONTE_CARLO_UNDEFINED_DRAWS` | warning | 7 | the model was undefined in some trials | `count`, `trials` |

## 8. Canonical JSON and fingerprints

**Canonical JSON** is RFC 8785 for the values the engine fingerprints: no whitespace; members sorted by the UTF-16 code units of their names (so `"\ud83d\ude00"` sorts before `"\ufb33"`, which code point order would reverse); strings escaped as the RFC says (`\"`, `\\`, `\b`, `\t`, `\n`, `\f`, `\r`, other controls below 0x20 as lower-case `\u00xx`, everything else as itself in UTF-8). **There are no JSON numbers in a canonical document**: every number is a string of decimal text. The writer refuses a number and a repeated name. It is tested against the examples of RFC 8785 that apply (sections 3.2.2 and 3.2.3: the string escapes, the literals, the sort order).

**The canonical text of an exact decimal** is the text rule of SPEC 2.3 without the rounding (section 1): `c × 10^e` with `c` not divisible by ten, written by the General Decimal Arithmetic *to-scientific-string* (plain notation when the exponent is not positive and the leading digit is at or after 10^−6: `0.5`, `0.000001`, `123.456`; scientific otherwise: `1E-7`, `1.5E-7`, `1E+40`, always with an explicit exponent sign), except that an integer of at most 34 digits is written in full: `20`, `100`, `1230`, `12345678901234567890`. Zero is `0`, with no sign. Equal values have equal text, so `"0.50"`, `0.5` and `"5e-1"` are one input, and so are `"100"`, `1e2` and `100.0`. Decided against fixed-point text, which would be 4 900 characters for `1e4900`, and against a coefficient/exponent pair, which reads worse.

### 8.1 `inputFingerprint`

SHA-256, as 64 lower-case hex digits, of the canonical JSON of this document (members sorted as always; a member that is absent is not written):

| Member | Written for | Value |
| --- | --- | --- |
| `contract` | every operation | `"1.0"` |
| `op` | every operation | the operation name |
| `formula` | `formula.check`, `formula.evaluate`, `model.evaluate` | the formula's normal form, a string produced by the formula layer |
| `options` | `model.evaluate` | `secondOrder` (boolean, resolved), `monteCarlo` when asked: `kind`, and `trials`, `significantDigits`, `maxTrials` (resolved) and `seed` when given, as decimal text |
| `input` | every operation | the exact inputs, below |

`input` by operation (a number is its canonical decimal text; an optional member is written only when given or when it has a default that is resolved; degrees of freedom are a number or `Infinity`). **The formula limits are in no fingerprint**: they decide whether a request is accepted, not what it computes (SPEC 3).

| Operation | `input` |
| --- | --- |
| `formula.check` | `variables`: the sorted names, when given |
| `formula.evaluate` | `values`: symbol → number |
| `model.evaluate` | `quantities`: symbol → `{ estimate?, uncertainty, degreesOfFreedom?, sensitivity? }` (`degreesOfFreedom` is written as a number or `Infinity`; absent only for a Type A source with none of its own, since every other source resolves to `Infinity`); `relationships`: array of `{ kind, between: [low, high], value }`, `between` in UTF-16 order and the array sorted by it (a relationship is a set of pairs); `coverageProbability` or `coverageFactor`, as stated |
| `uncertainty.typeA` | `observations`: the array of numbers **in the order given** (a series is a sequence; reordering it is a different input) |
| `uncertainty.typeB` | `uncertainty` |
| `statistics.coverageFactor` | `coverageProbability`, `degreesOfFreedom` (resolved: absent is `Infinity`) |
| `statistics.studentTQuantile` | `cumulativeProbability`, `degreesOfFreedom` |
| `statistics.studentTCdf` | `t`, `degreesOfFreedom` |
| `statistics.normalQuantile` | `cumulativeProbability` |
| `statistics.welchSatterthwaite` | `terms`: symbol → `{ scaledUncertainty, degreesOfFreedom }` (absent resolved to `Infinity`); `correlations`: array of `{ between: [low, high], value }` sorted by pair |

An uncertainty source is `{ kind, … }` with the members of its variant as in 4.5 (`halfWidth` or `limits: { lower, upper }`; an array `observations` in the order given). **Not in the fingerprint**: `unit`, `source`, `certificateId`, `calibrationDate`, `notes`, `metadata`, the order of members and of quantities, whitespace, the spelling of a number or of a string (an escape), the engine's version, the module's digest.

A worked example. The request `{"op":"statistics.normalQuantile","input":{"cumulativeProbability":"0.975"}}` has the canonical input document

```
{"contract":"1.0","input":{"cumulativeProbability":"0.975"},"op":"statistics.normalQuantile"}
```

and the input fingerprint `42e7d1f0873128374b02e4caab64edb1d7d900b46754b5d79f38260dd0c01a9f`.

### 8.2 `resultFingerprint`

SHA-256 of the canonical JSON of `{ "inputFingerprint": …, "result": …, "diagnostics": … }`:

- `result` is the result of section 5 **without its echoes**: the symbols and the numbers (strings; infinite degrees of freedom are `Infinity`, a share that does not exist is `null`), and the counts as decimal text. Not in it: the `kind`, the metadata of the budget entries, the normal form (it is in the input fingerprint), the build.
- `diagnostics` is the array of `{ "code", "params" }` (no severity, which the code determines, and no message), sorted by their canonical text so that the order in which the engine found them does not matter.

The engine's version is not in either fingerprint: a build that computes the same numbers produces the same fingerprints. The response records the build beside them (`build.engineVersion`); the digest of the module is recorded by the host that loaded it, because a module cannot hold its own digest.

## 9. Formula limits

`options.formulaLimits` may name any of the limits below. A limit can be **lowered** to the minimum and **not raised** above its ceiling (`ERR_OUT_OF_RANGE`, at the limit). They are in no fingerprint (SPEC section 3).

| Limit | Default | Ceiling | Minimum |
| --- | --- | --- | --- |
| `maxExpressionLength` | 2000 | 20000 | 1 |
| `maxAstDepth` | 256 | 512 | 1 |
| `maxAstNodes` | 512 | 10000 | 1 |
| `maxIdentifierLength` | 96 | 256 | 1 |
| `maxNumberLiteralLength` | 128 | 512 | 1 |
| `maxSignificantDigits` | 128 | 512 | 1 |
| `maxExponentMagnitude` | 12 | 4931 | 0 |

## 10. Boundary limits

Enforced when the request is read, by constants of `limits.rs`; no request or option changes them. `info` reports them.

| Limit | Value | Meaning |
| --- | --- | --- |
| `requestBytes` | 16777216 | the request text |
| `nestingDepth` | 32 | arrays and objects (the deepest legitimate request is 7) |
| `keyBytes` | 256 | a member name, decoded |
| `textBytes` | 4096 | notes, a metadata string |
| `shortTextBytes` | 256 | unit, source, certificate identifier, calibration date |
| `formulaBytes` | 20000 | a formula |
| `identifierBytes` | 256 | a symbol |
| `numberTokenBytes` | 512 | one number, as a JSON number or as text; the decimal exponent of its leading digit is within ±4931 (10^4931 < 2^16384) |
| `quantities` | 256 | quantities of a model |
| `variables` | 256 | values of `formula.evaluate`, names of `formula.check` |
| `terms` | 256 | terms of `statistics.welchSatterthwaite` |
| `observations` | 10000 | one series |
| `totalObservations` | 100000 | all the series of one request |
| `relationships` | 32640 | every pair of 256 quantities |
| `metadataEntries` | 32 | free metadata entries of one quantity |
| `monteCarloMinTrials` | 1000 | |
| `monteCarloMaxTrials` | 10000000 | |
| `monteCarloMaxSignificantDigits` | 4 | |

The exact-value limit (numerator and denominator below 2^16384), the work budget, the Ziv precision cap and the module's memory ceiling of SPEC section 10 belong to the layers that enforce them; they report `ERR_RESULT_RANGE`, `ERR_WORK_EXCEEDED` and `ERR_ROUNDING_UNDECIDED`.

## 11. The interface of the calculation layer

```rust
use v1::protocol::{decode_request, handle, respond, Calculator, Build, Evaluated, ProtocolError, Request};

pub trait Calculator {
    fn evaluate(&self, request: &Request) -> Result<Evaluated, ProtocolError>;
}
pub fn handle(request: &[u8], calculator: &impl Calculator, build: &Build<'_>) -> String;
```

`handle` is the whole call: it reads the request, answers `info` itself, hands every other request to the calculator, checks that the result belongs to the request, computes both fingerprints, and writes the response. The calculator returns an `Evaluated { normal_form, diagnostics, body }`, with `normal_form` set for the three operations that read a formula, or a `ProtocolError::new(code, path, params)`; `field_path` and `index_path` write a path the way requests do. Nothing in it panics; a result that does not fit the request is `ERR_INTERNAL`.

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
| whitespace to the 16 MiB limit | 16 MiB | 1.00 | 1056 | 0 |

- **Time is linear in the size of the request** for every shape: 32, 64, 128, 256 quantities take 0.16, 0.31, 0.58, 1.17 ms; 1 000 to 10 000 observations take 0.22 to 2.0 ms; 2 016 to 32 640 relationships take 4.4 to 63 ms (16 times the entries, 14 times the time). The reader looks at every byte twice at most (`op` last, or a source with its `kind` last), three times at the very most. There is no `n·log n` anywhere visible: the one logarithm is the binary search of a quantity map of at most 256 entries.
- **Peak memory** is the typed data: a number is 32 bytes (up to 22 digits inline, no allocation; more digits cost one allocation), a relationship about 190 bytes, a quantity about 1.2 KB with its metadata. For the largest realistic requests this is **1.9 to 3.1 times the size of the request**; it is 10 to 18 times for requests made of tiny tokens (a one-digit observation is 2 bytes of text and 32 of data), where the absolute figure is what matters, and the counts of section 10 bound it: everything at its cap at once is about 12 MB of structure, plus the strings, which are never more than the request's own bytes. Small requests show hundreds of KB because the allocator takes memory in steps.
- **Many keys, deep nesting, repeated keys** cost nothing, because they are refused early: a request with 100 000 variables is refused at the 257th (the reader has looked at about 5 000 of its 1 MB), a repeated key at its second occurrence (200 000 repeats: under 200 bytes looked at), nesting at the 33rd level (2 000 000 opening brackets: none looked at beyond the first). The old quadratic lookup (10 000 variables against 100 000 inputs: 18.5 s) cannot be asked for: both sides are capped at 256, and the caller of this module receives them in a `BTreeMap`.
- A quadratic lookup is not possible by construction: an object with a known schema marks the members it has seen in a bit set; an object with data as keys (quantities, values, metadata, terms) is a `BTreeMap` of at most 256 (32 for metadata) entries; the duplicate check of relationships is a `BTreeSet` of numbers.

**The fuzzer** (`tests/fuzz.rs`, SplitMix64 from a seed) sends every request through `handle` with a mock calculation layer. Five requests in six are a valid request of one of the 11 operations mutated one to five times (a flipped bit, a deleted or duplicated range, an inserted byte, token or hostile number, a truncation, a byte that is not UTF-8, a replaced key, a swapped range); one in six is generated: nesting up to a million levels, objects with 100 000 members, one key repeated, numbers and strings at and around their limits, bytes that are not UTF-8, token soup, series at the cap, 250 or more quantities with metadata, relationships that name unknown symbols. It asserts: no panic; the reader looked at no more than three times the request plus 256 bytes; the response is well-formed JSON; it is a success exactly when the request decodes; an error has a known code, a path that reads back, parameters and a message; a success has both fingerprints, and the input fingerprint is the same when computed twice. Beside it, every prefix of every valid request is answered. The short run (6 000 requests) is part of the suite. `fuzz_long` is 1 200 000 requests: **1 200 000 requests, 8.7 GB, 80 517 accepted (every operation), 28 different error codes, 417 s on one core, no failure.**

## 13. Open questions on SPEC.md

After the amendment, what is still open or chosen here:

1. **The SHA-256 of the module** (SPEC 9) cannot be inside the module. The response records the engine version; the host records the digest.
2. **The coverage probability is required** (SPEC 4.3), so the example of SPEC section 8 is the only form of a model; `statistics.coverageFactor` keeps its probability required too.
3. **Constraints that need a calculation** are not enforced here: a covariance whose square exceeds the product of the variances (`ERR_INVALID_COVARIANCE`, a calculation code added for SPEC 4.1), the positive-semidefinite check, and the two checks of 4.1 and 4.2 on explicit sensitivities (`ERR_UNUSED_QUANTITY`, `ERR_NON_DIFFERENTIABLE_MODEL`).
4. **`Infinity` is accepted by every degrees-of-freedom field**, including `statistics.studentTQuantile` and `studentTCdf`, where it is the normal distribution. SPEC 4.1 states it for sources only.
5. **Explicit sensitivity on a quantity the formula does not use** is allowed by SPEC 4.1; its estimate and uncertainty are still required, and the budget carries the quantity.
6. **`halfWidth` and `limits` are different inputs**: `halfWidth: 1` and `limits: {lower: -1, upper: 1}` compute the same numbers and hash differently, because SPEC 9 says "the exact value read". Say if they should be one.
7. **Monte Carlo and second-order switches in `options`** are in the input fingerprint (they change the result's content), and the Monte Carlo trial range (1 000 to 10 000 000) is provisional.
