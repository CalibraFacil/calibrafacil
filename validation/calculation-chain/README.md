# Numerical change record of the calculation chain

What each shipped method template computes for its own preview scenario, before and after each change, recomputed on the engine of each side: the branch base (commit `6cf92edc0`, engine 0.6.0, the TypeScript engine) and this branch (engine 1.1.0). The figures are the first result of the first scenario, shown here to six significant digits; `packages/method-templates/src/change-record.json` keeps every digit the engine returned. `packages/method-templates/src/change-record.test.ts` recomputes every template and fails when its figures differ from its last entry, so a change to a template's numbers needs an entry here, with the clause that required it.

How the "before" column was recomputed: a detached worktree of the base commit, its own `method-templates`, `method-definition` and engine 0.6.0, each template's `buildDraft()` compiled with its own preview scenarios.

On engine 1.2.0 (the module pinned in commit `cea9beb54`) every figure of this record is the same to the last digit: that engine adds uncertainty sources and a joint evaluation the templates do not use. The JSON has that entry for each template, and its test recomputes it.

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

The budget is a measurement model the engine propagates (EA-4/02 M:2022 Appendix E, Welch–Satterthwaite over every contribution), and k is taken at the truncated ν_eff (EA-4/02 M:2022 E2(c); NIT-DICLA-021 E.2(c)). Commits: 68d5b8fb2, 55577665a.

Template version 5 → 6, engine 1.2.0; scenario `ponto_1kN` → `ponto_2kN_cg4_anexo_b`.

| Figure | Version 5 (`ponto_1kN`) | Version 6 (`ponto_2kN_cg4_anexo_b`) |
| :----- | ----------------------: | ----------------------------------: |
| value  |                     0.2 |                                 8.8 |
| u_c    |                0.259808 |                             5.33608 |
| nu_eff |                 820.125 |                             30546.0 |
| k      |                 2.00306 |                             2.00008 |
| U      |                0.520409 |                             10.6726 |

The method is the calibration of a force-measuring instrument in industrial use against a reference force, as EURAMET cg-4 v3.0 treats the calibration of testing machines to ISO 7500-1 (7.2, equations (30) to (32), Annex B), and not the ISO 376 classification of 6.1. The example is Annex B at 2 kN with the guide's mean error (0.44 %) and repeatability (0.024 %): w_res 0.204 %, w_cal 0.160 %, w_temp 0.003 %, w_drift 0.058 %, w_c 0.267 %, and W 0.534 % (11 N) at the guide's k = 2, each to the printed digits; the method takes k from Student's t at ν_eff (2.00008 here). The repeatability-dominated scenario keeps every figure.

## frequency-indication

Template version 3 → 5; scenario `ponto_1500rpm`.

| Figure |      Engine 0.6.0 | Engine 1.1.0 |
| :----- | ----------------: | -----------: |
| value  |                 2 |            2 |
| u_c    |          0.816497 |     0.816497 |
| nu_eff | 7.999999999999997 |            8 |
| k      |           2.42881 |      2.36642 |
| U      |           1.98311 |      1.93217 |

The old worksheet computed ν_eff in binary64 as 7.999999999999997 and truncated it to 7, so k came from Student t at ν = 7 (2.43); in exact arithmetic ν_eff is 8 and k at 0.9545 is 2.37, the value of EA-4/02 M:2022 Table E.1 at ν = 8 (truncation rule: EA-4/02 M:2022 E2(c); NIT-DICLA-021 E.2(c)). Commits: 68d5b8fb2, 55577665a.

## electrical-indication

Template version 3 → 6; scenario `ponto_10V`.

| Figure | Engine 0.6.0 | Engine 1.1.0 |
| :----- | -----------: | -----------: |
| value  |        0.002 |        0.002 |
| u_c    |   0.00258199 |   0.00258199 |
| nu_eff |            — |          800 |
| k      |            2 |      2.00313 |
| U      |   0.00516398 |   0.00517207 |

A fixed k = 2 is admitted only where no Type A contribution comes from fewer than ten readings (EA-4/02 M:2022 5.3; NIT-DICLA-021 A.5.3); k is now Student t at ν_eff (EURAMET cg-15 v3.0 5.2.3.4 Note). Commits: a9518316a, d609b44ee.

## volume-glassware

Template version 2 → 5; scenario `balao_100mL_20C` → `balao_1000mL_cg19`.

| Figure | Engine 0.6.0 | Engine 1.1.0 |
| :----- | -----------: | -----------: |
| value  |      100.105 |      999.622 |
| u_c    |    0.0165149 |    0.0168762 |
| nu_eff |      17.4276 |      19.0034 |
| k      |      2.10588 |       2.1405 |
| U      |    0.0347784 |    0.0361235 |

The model carries every term of EURAMET cg-19 v4.1 equation (5) and the preview scenario is the guide's Example 1 (1000 mL), reproduced; the earlier 100 mL scenario had eight quantities. Commits: ada396feb.

## humidity-magnus

Template version 2 → 3; scenario `ponto_23C_orvalho12C`.

| Figure | Engine 0.6.0 | Engine 1.1.0 |
| :----- | -----------: | -----------: |
| value  |     0.545639 |     0.545639 |
| u_c    |      0.77029 |      0.77029 |
| nu_eff |            ∞ |            ∞ |
| k      |            2 |            2 |
| U      |      1.54058 |      1.54058 |

The fixed k = 2 declares the probability it gives, 0.9545 (ILAC-P14:09/2020 5.2; NIT-DICLA-021 A.6.1.1); the numbers do not move beyond the last binary64 digit of the old engine. Commits: 8a2717e58.

Template version 3 → 4, engine 1.2.0; scenario `ponto_23C_orvalho12C` → `camara_80ur_dkd_r_5_8`.

| Figure | Version 3 (`ponto_23C_orvalho12C`) | Version 4 (`camara_80ur_dkd_r_5_8`) |
| :----- | ---------------------------------: | ----------------------------------: |
| value  |                           0.545639 |                            0.616198 |
| u_c    |                            0.77029 |                            0.839458 |
| nu_eff |                                  ∞ |                         1.96230e+06 |
| k      |                                  2 |                                   2 |
| U      |                            1.54058 |                             1.67892 |

The method is the calibration of a hygrometer by comparison in a climatic chamber of DKD-R 5-8 (10/2019), Appendix A, in four linked models (gas temperature, dew point, reference RH, error of indication), with the saturation vapour pressure over water of Hardy (1998, ITS-90 coefficients) in place of the Magnus formula. The example is the guideline's chamber at 80 % and 20 °C, reproduced to the printed digits (T 19.940 °C, u 0.135 K; T_d 16.248 °C, u 0.084 K; reference RH 79.28 %, u 0.79 %; E 0.6 %, u 0.84 %, U 1.7 %). The readings enter with their number, so k is Student's t at the truncated ν_eff (2.0000037 here) instead of a fixed 2; with three readings of the instrument (the second scenario) it is 2.23.

## weighing-instrument

Template version 3 → 6; scenario `ponto_100g_h1`.

| Figure | Engine 0.6.0 | Engine 1.1.0 |
| :----- | -----------: | -----------: |
| value  |       0.0007 |       0.0007 |
| u_c    |  0.000900134 |  0.000900134 |
| nu_eff |      15538.3 |      15538.3 |
| k      |      2.00016 |      2.00016 |
| U      |   0.00180042 |   0.00180042 |

The budget is the EURAMET cg-18 v4.0 7.1 model the engine propagates, reproducing Appendix H1; the certificate also states the standard deviation of one indication and the eccentricity test (cg-18 8.3; DOQ-CGCRE-097 10.4.1), which moves no number here. Commits: a26c58f74, 9dcb98e9e.
