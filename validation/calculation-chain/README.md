# Numerical change record of the calculation chain

What each shipped method template computes for its own preview scenario, before and after each change, recomputed on the engine of each side: the branch base (commit `6cf92edc0`, engine 0.6.0, the TypeScript engine) and this branch (engine 1.1.0). The figures are the first result of the first scenario, shown here to six significant digits; `packages/method-templates/src/change-record.json` keeps every digit the engine returned. `packages/method-templates/src/change-record.test.ts` recomputes every template and fails when its figures differ from its last entry, so a change to a template's numbers needs an entry here, with the clause that required it.

How the "before" column was recomputed: a detached worktree of the base commit, its own `method-templates`, `method-definition` and engine 0.6.0, each template's `buildDraft()` compiled with its own preview scenarios.

On engine 1.2.0 (the module pinned in commit “build(math-engine): version 1.2.0, the module rebuilt and pinned”) every figure of this record is the same to the last digit: that engine adds uncertainty sources and a joint evaluation the templates do not use. The JSON has that entry for each template, and its test recomputes it.

On engine 1.3.0 (the module pinned in commit “chore(math-engine)!: engine 1.3.0, contract 1.3, the module rebuilt and pinned”) every figure of this record is again the same to the last digit: that engine changes the Monte Carlo validation, assesses correlated inputs to second order and adds curve fitting, none of which moves a template's GUM figures. The JSON has that entry for each template too.

The figures are a template's worked example, not a validation of the laboratory's method: the templates are drafts written and reviewed by AI agents, with no review by a metrologist (see the docs page on validating the calculation).

## force-indication

Template version 3 → 5; scenario `ponto_1kN`.

| Figure | Engine 0.6.0 | Engine 1.1.0 |
| :----- | -----------: | -----------: |
| value  |          0.2 |          0.2 |
| u_c    |     0.259808 |     0.259808 |
| nu_eff |      820.125 |      820.125 |
| k      |      2.00306 |      2.00306 |
| U      |     0.520409 |     0.520409 |

The budget is a measurement model the engine propagates (EA-4/02 M:2022 Appendix E, Welch–Satterthwaite over every contribution), and k is taken at the truncated ν_eff (EA-4/02 M:2022 E2(c); NIT-DICLA-021 E.2(c)). Commits: “feat(method-templates)!: the tachometer and force budgets are measurement models the engine propagates”, “feat!: a measurement model declares the rule for the degrees of freedom of k and what it takes when a non-normal contribution dominates”.

Template version 5 → 6, engine 1.2.0; scenario `ponto_1kN` → `ponto_2kN_cg4_anexo_b`.

| Figure | Version 5 (`ponto_1kN`) | Version 6 (`ponto_2kN_cg4_anexo_b`) |
| :----- | ----------------------: | ----------------------------------: |
| value  |                     0.2 |                                 8.8 |
| u_c    |                0.259808 |                             5.33608 |
| nu_eff |                 820.125 |                             30546.0 |
| k      |                 2.00306 |                             2.00008 |
| U      |                0.520409 |                             10.6726 |

The method is the calibration of a force-measuring instrument in industrial use against a reference force, as EURAMET cg-4 v3.0 treats the calibration of testing machines to ISO 7500-1 (7.2, equations (30) to (32), Annex B), and not the ISO 376 classification of 6.1. The example is Annex B at 2 kN with the guide's mean error (0.44 %) and repeatability (0.024 %): w_res 0.204 %, w_cal 0.160 %, w_temp 0.003 %, w_drift 0.058 %, w_c 0.267 %, and W 0.534 % (11 N) at the guide's k = 2, each to the printed digits; the method takes k from Student's t at ν_eff (2.00008 here). The repeatability-dominated scenario keeps every figure.

Template version 7 → 8, engine 1.3.0; scenario `ponto_2kN_cg4_anexo_b`.

| Figure | Version 7 (readings built from the printed mean and w_rep) | Version 8 (readings from the printed series errors) |
| :----- | ---------------------------------------------------------: | --------------------------------------------------: |
| value  |                                                        8.8 |                                             8.86667 |
| u_c    |                                                    5.33608 |                                             5.33615 |
| nu_eff |                                                    30546.0 |                                             30359.8 |
| k      |                                                    2.00008 |                                             2.00008 |
| U      |                                                    10.6726 |                                             10.6727 |

The example's three readings had been built backwards from the mean error and the repeatability Annex B prints (mean + w, mean + w, mean − 2w), so they returned the printed figures by construction. They are now the readings the guide's own three series errors give at 2 kN, 0.43 %, 0.41 % and 0.49 % of 2000 N (2008.6, 2008.2 and 2009.8 N). The mean error is 0.443 % where the guide prints 0.44 % (the mean of its printed series, rounded), the repeatability 0.0240 % as printed (0.024 %), w_c 0.2668 % and W 0.534 % as printed; every other contribution is unchanged. Commit: “fix(method-templates)!: the force method's example takes the readings the three series errors of cg-4 Annex B give”.

## frequency-indication

Template version 3 → 5; scenario `ponto_1500rpm`.

| Figure |      Engine 0.6.0 | Engine 1.1.0 |
| :----- | ----------------: | -----------: |
| value  |                 2 |            2 |
| u_c    |          0.816497 |     0.816497 |
| nu_eff | 7.999999999999997 |            8 |
| k      |           2.42881 |      2.36642 |
| U      |           1.98311 |      1.93217 |

The old worksheet computed ν_eff in binary64 as 7.999999999999997 and truncated it to 7, so k came from Student t at ν = 7 (2.43); in exact arithmetic ν_eff is 8 and k at 0.9545 is 2.37, the value of EA-4/02 M:2022 Table E.1 at ν = 8 (truncation rule: EA-4/02 M:2022 E2(c); NIT-DICLA-021 E.2(c)). Commits: “feat(method-templates)!: the tachometer and force budgets are measurement models the engine propagates”, “feat!: a measurement model declares the rule for the degrees of freedom of k and what it takes when a non-normal contribution dominates”.

## electrical-indication

Template version 3 → 6; scenario `ponto_10V`.

| Figure | Engine 0.6.0 | Engine 1.1.0 |
| :----- | -----------: | -----------: |
| value  |        0.002 |        0.002 |
| u_c    |   0.00258199 |   0.00258199 |
| nu_eff |            — |          800 |
| k      |            2 |      2.00313 |
| U      |   0.00516398 |   0.00517207 |

A fixed k = 2 is admitted only where no Type A contribution comes from fewer than ten readings (EA-4/02 M:2022 5.3; NIT-DICLA-021 A.5.3); k is now Student t at ν_eff (EURAMET cg-15 v3.0 5.2.3.4 Note). Commits: “fix(method-templates)!: the multimeter template takes k from Student's t at its effective degrees of freedom”, “feat(method-templates)!: the multimeter's budget is a measurement model the engine propagates”.

## volume-glassware

Template version 2 → 5; scenario `balao_100mL_20C` → `balao_1000mL_cg19`.

| Figure | Engine 0.6.0 | Engine 1.1.0 |
| :----- | -----------: | -----------: |
| value  |      100.105 |      999.622 |
| u_c    |    0.0165149 |    0.0168762 |
| nu_eff |      17.4276 |      19.0034 |
| k      |      2.10588 |       2.1405 |
| U      |    0.0347784 |    0.0361235 |

The model carries every term of EURAMET cg-19 v4.1 equation (5) and the preview scenario is the guide's Example 1 (1000 mL), reproduced; the earlier 100 mL scenario had eight quantities. Commits: “feat(method-templates): the volume method carries every term of cg-19 equation (5) and reproduces Example 1”.

Template version 6 → 7; scenario `balao_1000mL_cg19` → `pipeta_10mL_tres_enchimentos`.

| Figure | Version 6 (`balao_1000mL_cg19`) | Version 7 (`pipeta_10mL_tres_enchimentos`) |
| :----- | ------------------------------: | -----------------------------------------: |
| value  |                         999.622 |                                    10.0000 |
| u_c    |                       0.0168762 |                                 0.00404476 |
| nu_eff |                         19.0034 |                                    2.07223 |
| k      |                          2.1405 |                                    4.52655 |
| U      |                       0.0361235 |                                  0.0183088 |

Until version 6 each fill was its own result, with the repeatability (u = 0.014 mL, ν = 9), the meniscus (0.00866 mL), the weighings (0.0009 g), the water temperature (0.0045 °C), ρ_A, ρ_B and γ of the 1000 mL flask of Example 1 as constants: a 10 mL pipette's fill printed U 0.036 mL, the size of the flask's, larger than the pipette's ISO 648 class A tolerance. The template now does what cg-19 v4.1 does: the result is the mean of the n fills, u(δV_rep) = s(V₀)/√n from the fills' own volumes with ν = n − 1 (6.3.9, equation 15), and the meniscus (6.3.7.1, 7.1.1.7), the balance, the thermometer, the air and weight densities and the expansion coefficient are inputs of the calibration. Example 1 is now a test with the guide's data as printed, its averages and its s(V₀) = 0.044 mL of ten fills declared as a pooled repeatability (the guide does not print the fills): u 0.017 mL, ν_eff 19, U 0.036 mL; u(ρ_B) is the 0.03 g/mL of 7.1.1.5 (0.06/2), where Table 2 uses 0.0346. The template's own example is a 10 mL pipette with three fills, recomputed by the independent reference.

## humidity-magnus

Template version 2 → 3; scenario `ponto_23C_orvalho12C`.

| Figure | Engine 0.6.0 | Engine 1.1.0 |
| :----- | -----------: | -----------: |
| value  |     0.545639 |     0.545639 |
| u_c    |      0.77029 |      0.77029 |
| nu_eff |            ∞ |            ∞ |
| k      |            2 |            2 |
| U      |      1.54058 |      1.54058 |

The fixed k = 2 declares the probability it gives, 0.9545 (ILAC-P14:09/2020 5.2; NIT-DICLA-021 A.6.1.1); the numbers do not move beyond the last binary64 digit of the old engine. Commits: “fix!: a fixed coverage factor states the probability it gives, and the certificate checks it”.

Template version 3 → 4, engine 1.2.0; scenario `ponto_23C_orvalho12C` → `camara_80ur_dkd_r_5_8`.

| Figure | Version 3 (`ponto_23C_orvalho12C`) | Version 4 (`camara_80ur_dkd_r_5_8`) |
| :----- | ---------------------------------: | ----------------------------------: |
| value  |                           0.545639 |                            0.616198 |
| u_c    |                            0.77029 |                            0.839458 |
| nu_eff |                                  ∞ |                         1.96230e+06 |
| k      |                                  2 |                                   2 |
| U      |                            1.54058 |                             1.67892 |

The method is the calibration of a hygrometer by comparison in a climatic chamber of DKD-R 5-8 (10/2019), Appendix A, in four linked models (gas temperature, dew point, reference RH, error of indication), with the saturation vapour pressure over water of Hardy (1998, ITS-90 coefficients) in place of the Magnus formula. The example is the guideline's chamber at 80 % and 20 °C, reproduced to the printed digits (T 19.940 °C, u 0.135 K; T_d 16.248 °C, u 0.084 K; reference RH 79.28 %, u 0.79 %; E 0.6 %, u 0.84 %, U 1.7 %). The readings enter with their number, so k is Student's t at the truncated ν_eff (2.0000037 here) instead of a fixed 2; with three readings of the instrument (the second scenario) it is 2.23.

Template version 4 → 5: no figure of the example moves. Below a 0 °C dew point the mirror may carry dew or frost; DKD-R 5-8:2019 5.3.3 says either can form between −36 °C and 0 °C, that the equation of the layer must be used and the distinction ensured. The method said it did not apply there and computed over water anyway: at 20 °C and a frost point of −3.54 °C it printed a reference humidity of 20.198 %rh, where over ice (Hardy 1998, equation 3) it is 19.513 %rh, 0.69 %rh lower and larger than the printed U of 0.44 %rh. The operator now states the layer, the numerator takes Hardy's equation over water or over ice, the humidity stays relative to saturation over water (DKD-R 5-8 equation 5), and a point below 0 °C without the statement is refused with a sentence.

## weighing-instrument

Template version 3 → 6; scenario `ponto_100g_h1`.

| Figure | Engine 0.6.0 | Engine 1.1.0 |
| :----- | -----------: | -----------: |
| value  |       0.0007 |       0.0007 |
| u_c    |  0.000900134 |  0.000900134 |
| nu_eff |      15538.3 |      15538.3 |
| k      |      2.00016 |      2.00016 |
| U      |   0.00180042 |   0.00180042 |

The budget is the EURAMET cg-18 v4.0 7.1 model the engine propagates, reproducing the loaded columns of Appendix H1; the certificate also states the standard deviation of one indication and the eccentricity test (cg-18 8.3; DOQ-CGCRE-097 10.4.1), which moves no number here. Commits: “feat(method-templates)!: the weighing instrument's budget is the EURAMET cg-18 model the engine propagates”, “feat(method-templates)!: the weighing-instrument certificate states the standard deviation of one indication and the eccentricity test”.

Template version 8 → 9, engine 1.3.0; scenario `ponto_100g_h1`: no figure of the example moves.

Until version 8 the load rounding u(δI_digL) entered at every point, so the zero-load column of H1 was not reproduced: the template printed u 0.000121 g, ν_eff 5.09 (5), k 2.65 and U 0.00032 g, where the guide prints u 0.000118 g, ν 4, k 2.87 and U 0.00034 g. The extra term raised u by 3 % but ν_eff from 4 to 5, so k fell by 8 % and U by 6 %, below the guide's. cg-18 v4.0 H1.3/A: "The uncertainty for the zero position only results from the digitalisation d0 and repeatability s", and its table prints u(δI_digL) = 0 at load 0. A point whose reference mass is 0 (no weight on the load receptor) now has no load rounding (the half-width is `if_zero(m_ref, 0, resolucao / 2)`), and `weighing-instrument-guide.test.ts` reproduces the zero column with H1's repeatability series: u 0.000118 g, ν_eff 4.53 (4), k 2.87, U 0.00034 g.

## Mutation testing of the exact chain

A mutation test changes one operator, literal or condition of the code at a time and runs the package's own tests against each change ("mutant"). A mutant the tests do not notice is either equivalent (it cannot change any result the code can be given) or a gap (a behaviour no test holds). Every mutant that survived the first run was classified; each gap was closed with a test, and the equivalent ones are listed below with the reason.

Scope: every file of `packages/shared/src/decimal` (the exact decimals, rationals, report rounding and the stated-coverage check); in `packages/jobs-core/src/certificate`, the five files that decide what a certificate states about coverage and conformity (`stated-coverage.ts`, `coverage-statement.ts`, `conformity-statement.ts`, `point-labels.ts`, `reference-quantiles.ts`); in `packages/method-definition`, the five files the coverage, degrees of freedom and conformity of a method go through (`coverage.ts`, `degrees-of-freedom.ts`, `conformity.ts`, `stated-result.ts`, `decimal.ts`). The rest of those two packages (the compiler, the layout and the document templates) was not mutated.

| Area                         | Mutants | Score before | Score after | Killed | Timed out | Survived | No coverage |
| :--------------------------- | ------: | -----------: | ----------: | -----: | --------: | -------: | ----------: |
| shared `decimal`             |    1448 |      84.94 % |     92.27 % |   1325 |        11 |       96 |          16 |
| jobs-core certificate (five) |     671 |      52.53 % |     95.07 % |    637 |         0 |       23 |          10 |
| method-definition (five)     |     698 |      59.03 % |     92.26 % |    640 |         4 |       50 |           4 |

The score is (killed + timed out) / (all − errors). Before: shared 1204 killed, 26 timed out, 139 survived, 79 without coverage; jobs-core 692 mutants, 357 killed, 6 timed out, 157 survived, 171 without coverage, 1 error; method-definition 408 killed, 4 timed out, 188 survived, 98 without coverage. jobs-core has 21 mutants fewer after: the reference quantiles no spec read were removed (commit “test(jobs-core): the reference quantiles keep only the entries a certificate spec reads”), not tested; its one error is a blanked quantile that stops the test run before it starts, which counts as neither killed nor survived.

### Gaps closed

- shared (commits “test(shared): the exact decimals and the report formatters are held at the boundaries mutation testing found unguarded”, “test(shared): a decimal without whole digits and a fixed k taken above one hundred degrees of freedom are held”, “test(shared): decimal input keeps an unsigned or two-digit exponent when it is printed back”): the exponent and text-length bounds of a decimal; a decimal written without whole digits (`.25`); rounding toward zero of a negative value; when the canonical text switches to scientific notation; the zero denominator and the sign of a rational; the truncated rule refusing a k that is not the one at the truncated ν_eff (the check passed any k before a test held it); k above 100 degrees of freedom between the normal factor and the t factor at 100, both ends included, and the nearer end named when it lies outside; a fixed k judged under the truncated rule, and printed as `>100` when the engine took more than 100 degrees of freedom; the engine having no k for a ν; grouped and as-recorded formatting; a reading's decimals against its resolution and the uncertainty's last digit; a resolution down to 10⁻¹²; infinite degrees of freedom read from the whole text; an unsigned or two-digit exponent printed back from decimal input.
- method-definition (commits “test(method-definition): coverage diagnostics, rounded degrees of freedom, stated results and conformity are held where mutation testing found them unguarded”, “test(method-definition): the model a distribution is read from, a lower limit without a figure and the coverage read through the normal factor are held”): the path and details of every coverage diagnostic, which the editor uses to place and write the message; a measurement model's fixed factor below the normal factor, on the model's own field; the normal factor bound for a declared probability, refused without a probability and not counted as reading a fixed factor; every rounded function, `floor`, `ceil`, `round` and the t quantile's degrees of freedom, integer and non-integer powers, negation, sums, any call argument and a chain of formulas in any order, for the truncation warning; a stated result fingerprinted by its numbers and not its labels; a conformity distribution read from the model the expanded uncertainty names, the first well-formed dominance diagnostic, the stated or truncated ν_eff; no conformance probability or risk without a value, a positive uncertainty, a distribution or a positive guard band; the ILAC bound claimed only when every point keeps it, the bound itself included (simple acceptance at exactly one half).
- jobs-core (commits “test(jobs-core): every refusal of the stated coverage, each coverage sentence and the conformity statement are held where mutation testing found them unguarded”, “test(jobs-core): a row's coverage is read from its own model, a set without a phase follows the phased ones, and a resolution converts as a difference”, “test(jobs-core): a row past a model's results has no recorded coverage”): every refusal of the stated coverage (an undeclared role once per role, the coverage not recorded once, an uncomputed figure, U not k·u_c, k not the declared factor, k not the probability's, a fixed k too small, a dominant non-normal contribution under a fixed k, ν_eff below one), each with its row and point; the order of result sets (method table, then before, after, no phase); a model's coverage read from its own model, from a list or a single result, under either rule; each coverage sentence (one fixed k only when every row carries it, per point normal or t, the dominant distribution only when it is one for every row with one k, the kept-Student note only with a stated probability); the conformity statement (outcomes in order with point labels and the numbered fallback, each decision rule, the customer-agreed note, the bound claimed or not, conformance probabilities only when the rule asks or the bound is not claimed); an instrument's resolution converted to the point's unit as a difference (0.1 °C is 0.18 °F).

### Equivalent mutants left

shared `decimal`:

- `exact.ts` 28, 29 (`< 0n` to `<= 0n`: negating zero is zero); 44 (an exponent that is not a safe integer is refused by the exponent bound anyway); 50, 60, 63, 72, 73, 75 (the regular expression always defines those groups, and `Number("")` is 0); 132, 137, 269, 321 (the zero and exponent-zero shortcuts return what the general path returns); 207–213 (the sign and leading-digit shortcuts of the comparison give the order the digit comparison gives); 235 (with no remainder the half-even branch returns the quotient); 247, 284, 291, 293 (equal exponents: no division happens); 272 (the carry check cannot be reached when the value already has the target exponent); 325 (`exponent >= 0` with a zero exponent prints the same digits); 337 (an adjusted exponent of zero never reaches scientific notation); 366 (an empty rounding rule falls through to half-even).
- `rational.ts` 23 (empty rule, as above); 27, 28, 47, 57, 133, 135, 153, 155 (boundaries at zero where both sides give the same value or the same normalised sign); 63 (the first element of a split always exists); 148–150 (an exact power of ten terminates and is handled before).
- `report.ts` 69–72 (the cache of the minus sign; every supported locale writes it before the digit); 122, 124 (a grouped negative value keeps its hyphen-minus in every supported locale; a split always has a whole part); 197, 220, 509, 555, 562, 572–574, 631, 637, 638 (guards made redundant by an earlier guard: a value or statement already known to be present); 283 (rounding to an exponent the value already meets); 340, 346 (a non-infinite reading is treated as finite whatever its tag; a normalised 100 never has exponent zero); 360, 361 (`∞` and `>100` contain no decimal point to localise); 645 (k equal to the lower end is already inside the range); 649 (under the truncated rule the engine returns a whole ν, so the fractional loop prints the same); 667, 668 (a zero candidate has no factor; a truncated candidate is already toward zero); 729, 734, 775 (the declared factor is read only for the factor kind).
- `locale.ts` 19, 71 (destructuring defaults of groups that always exist); 24, 29 (the exponent text always starts with `e` and holds only digits); 68 (a non-string never matches the written-decimal pattern). `display.ts` 21 (only the comparison with `,` matters), 28 (zero prints `0` through the general path).

jobs-core certificate:

- `coverage-statement.ts` 72, 101, 137, 177 and `conformity-statement.ts` 127 (the percentage of a recorded probability or bound is never empty); 75, 149, 150, 189, 195 (a single distinct value is defined; no rows means no statement); 155, 159 (the distribution is typed to the three names, so the fallback cannot be taken).
- `conformity-statement.ts` 96 (the multiplier is not printed under simple acceptance); 164, 165 (a missing record leaves an empty specification, refused by the same test).
- `point-labels.ts` 19, 25, 35, 43 and `stated-coverage.ts` 46, 52, 53, 101, 184, 194, 207, 353 (defaults for fields the snapshot types require or the set filter guarantees; a substituted non-record element is skipped the same way).

method-definition:

- `conformity.ts` 81, 92 (the engine returns one outcome per request); 96, 99, 122, 134, 135 (a missing or invalid figure gives `null` on both paths); 203 (a non-array is treated as no diagnostics either way); 301, 312, 313 (a missing u_c already leaves no distribution; a missing U already gives no risk).
- `coverage.ts` 38 (the normal factor at infinite ν is never "below one"); 53, 55 (binding the normal factor when no formula reads it changes nothing); 66, 75, 93, 96, 97 (an unreadable claim is skipped by the next guard); 154, 203 (a substituted default is not a role or the written argument); 102, 142, 162, 173, 186, 194, 211–213, 230 and `degrees-of-freedom.ts` 122 (the English diagnostic message: the app writes each sentence from the code, path and details, and shows the message only for an unknown code).
- `degrees-of-freedom.ts` 36, 45, 81 (a variable never matches the integer pattern; a literal never depends on rounding; an absent position yields no argument either way). `decimal.ts` 32, 45 (canonical text exists for every text the fault check accepts; a non-string is never decimal text).

### How to reproduce

Stryker 10.1.1 with `@stryker-mutator/vitest-runner` 10.1.1 and vitest 4.1.12, installed with npm in a directory outside the repository (nothing is added to the workspace or its lockfile). Run from the package directory, with the time zone fixed and webstorage off, one configuration per area, for example for shared:

```bash
cd packages/shared
TZ=UTC NODE_OPTIONS=--no-experimental-webstorage \
  node <stryker-dir>/node_modules/@stryker-mutator/core/bin/stryker.js run <config>.json
```

```json
{
  "testRunner": "vitest",
  "mutate": ["src/decimal/*.ts", "!src/decimal/*.test.ts"],
  "vitest": { "related": false, "configFile": "<vitest-config>.mjs" },
  "reporters": ["clear-text", "json", "progress"],
  "concurrency": 4,
  "coverageAnalysis": "perTest",
  "tsconfigFile": "stryker-no-tsconfig.json",
  "plugins": [
    "<stryker-dir>/node_modules/@stryker-mutator/vitest-runner/dist/src/index.js"
  ]
}
```

`tsconfigFile` names a file that does not exist, so Stryker does not load the `typescript` package, which the repository does not have (it type-checks with tsrs). The vitest configuration given to Stryker is the package's own with these test files left out: in shared, `src/format.test.ts`, `src/date-only.test.ts` and `src/picked-days.test.ts`, which depend on the machine's time zone and test no decimal code; in jobs-core, `src/asset-type-document-text.spec.ts` and `src/nfse-danfse.spec.ts`, which read files of sibling packages that Stryker's sandbox (a copy of the package alone) does not have. For jobs-core and method-definition, `mutate` lists the five files named above, and jobs-core's vitest configuration keeps the React plugin of its own.
