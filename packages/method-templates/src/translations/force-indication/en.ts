import type { TemplateTranslation } from "../../types";

export const en: TemplateTranslation = {
  name: "Force calibration by error of indication",
  description:
    "Calibration of force-measuring instruments (dynamometers/load cells) by direct comparison against a reference force. Error of indication E = mean reading − reference value; expanded uncertainty combining repeatability (Type A), resolution (counted twice → triangular r/√6), the contribution of the standard (W_cal/2 with the k from its certificate), sensitivity drift and temperature, summed in quadrature (EURAMET cg-04 eq. 26). Coverage factor k from Welch–Satterthwaite and Student's t at 95.45% (EA-4/02 Appendix E). Draft pending metrological review.",
  "field.pontos_forca.label": "Force calibration points",
  "field.pontos_forca.column.valor_referencia.label":
    "Reference force (conventional value)",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Expanded uncertainty of the standard (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Coverage factor k from the standard's certificate",
  "field.pontos_forca.column.resolucao.label": "Instrument resolution",
  "field.pontos_forca.column.u_deriva.label":
    "Sensitivity drift uncertainty (u_drift)",
  "field.pontos_forca.column.u_temperatura.label":
    "Temperature effect uncertainty (u_TCS)",
  "field.pontos_forca.column.leitura_1.label": "Reading 1",
  "field.pontos_forca.column.leitura_2.label": "Reading 2",
  "field.pontos_forca.column.leitura_3.label": "Reading 3",
  "model.erro_forca.label": "Error of indication (E)",
  "model.erro_forca.quantity.F_i.label": "Mean indication of the instrument",
  "model.erro_forca.quantity.F_ref.label": "Reference force",
  "model.erro_forca.quantity.dF_res_zero.label":
    "Resolution of the zero reading",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Resolution of the reading under load",
  "model.erro_forca.quantity.dF_deriva.label": "Sensitivity drift",
  "model.erro_forca.quantity.dF_temperatura.label": "Effect of temperature",
  "certificate.section.0.title": "METHOD",
  "certificate.section.0.paragraph.0":
    "The calibration is performed by direct comparison between the applied reference force and the indication of the instrument. The error of indication is E = mean indication − reference value (EURAMET cg-04 §6 / ISO 376).",
  "certificate.section.1.title": "NOTATION",
  "certificate.section.1.item.0.term": "CV",
  "certificate.section.1.item.0.definition":
    "Conventional value of the reference force.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Error of indication (indication − CV).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Expanded uncertainty (U = k·u_c), with k stated with the result.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Coverage factor from Student's t at ≈95.45% (Welch–Satterthwaite); it varies with the effective degrees of freedom.",
  "certificate.section.2.title": "MEASUREMENT UNCERTAINTY",
  "certificate.section.2.paragraph.0":
    "The combined standard uncertainty was determined in accordance with EURAMET cg-04 §7.1 (eq. 26) and EA-4/02, combining in quadrature the contributions of repeatability (Type A), resolution (counted at zero and at load), the reference standard, sensitivity drift and the temperature effect.",
  "certificate.section.2.paragraph.1":
    "The expanded uncertainty is U = k·u_c, with the coverage factor k determined from the effective degrees of freedom (Welch–Satterthwaite) and Student's t-distribution for a coverage probability of approximately 95.45% (EA-4/02 Appendix E). Since the test uses 3 readings (fewer than 10 observations), a fixed k = 2 does not apply (EA-4/02 §5.3): k tends to 2 when the Type B terms dominate and increases when repeatability dominates. Where a rectangular contribution dominates (the others add up to at most 0.3 of it), k is the factor of the rectangular distribution, 1.65 for 95 % (EA-4/02 §S9.14).",
  "certificate.section.2.paragraph.2":
    "Situational contributions from EURAMET cg-04 §7.1 (reversibility/hysteresis, end-loading conditions, parasitic components/reproducibility, time-loading profile, approximations to the interpolation equation, replacement indicator, dynamic force and electromagnetic effects) are included by the laboratory where applicable — see the method's “Omitted components” list, which states where and when each one applies.",
  "certificate.section.3.item.0":
    "The results relate only to the calibrated instrument, at the time of calibration.",
  "certificate.section.3.item.1":
    "This certificate has no validity for legal metrology purposes.",
  "scenario.ponto_1kN.label":
    "1 kN point, U_standard 0.5 N (k=2), resolution 0.1 N",
  "scenario.ponto_1kN_repeti_domina.label":
    "1 kN point with U_standard 0.01 N — repeatability dominates",
  "governance.summary":
    "Force calibration by error of indication (dynamometer / load cell) by direct comparison against a reference force. DRAFT pending metrological review: it models repeatability, resolution (at zero and at load), the reference standard, drift and temperature; the other cg-04 contributions are situational (see Omitted components).",
  "governance.measurand": "E = mean reading − reference force",
  "governance.source.0.section": "eq. (26) + Annex A eq. (19) + Annex B",
  "governance.source.0.title": "EURAMET cg-04",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Appendix E (eq. E.1 + Table E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "cg-04 v3.0 eq. (26)",
  "governance.conformance.0.note":
    "The contributions are summed in quadrature (RSS) and the expanded uncertainty is W = k·w_c. This template sums repeatability, resolution, the reference standard, sensitivity drift and temperature in this form; k is calculated, not fixed at 2.",
  "governance.conformance.1.ref": 'cg-04 v3.0 ("Calibration uncertainty")',
  "governance.conformance.1.note":
    "The contribution of the reference standard is W_cal/2 — half the expanded uncertainty from Section 6, that is, the expanded uncertainty on the certificate divided by the coverage factor k of THAT certificate. Hence u_referencia = incerteza_referencia / k_referencia (k is entered, not assumed).",
  "governance.conformance.2.ref":
    "cg-04 v3.0 Annex A eq. (19) + Annex B (w_res)",
  "governance.conformance.2.note":
    "The resolution of the indicator is counted TWICE (reading at zero AND at load), each part rectangular r/(2√3), in quadrature — equivalent to a triangular distribution r/√6. Hence u_resolucao = resolucao/√6 (not resolucao/√12).",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Appendix E",
  "governance.conformance.3.note":
    "A fixed k = 2 requires that no Type A term comes from fewer than ten observations. Since the test uses 3 readings (ν = n−1 = 2), k is obtained from the Welch–Satterthwaite ν_eff (eq. E.1) and Student's t at 95.45% (Table E.1); Type B terms have ν=∞.",
  "governance.conformance.4.ref": "cg-04 v3.0 / ISO 376",
  "governance.conformance.4.note":
    "The error of indication model E = mean indication − reference value follows the calibration of force-proving instruments (ISO 376) described in Section 6.",
  "governance.conformance.5.ref":
    "EA-4/02 and NIT-DICLA-021 (degrees of freedom of k)",
  "governance.conformance.5.note":
    "Declared rule for the degrees of freedom of the coverage factor: truncated. The t-distribution factor k is taken at the effective degrees of freedom truncated to the next lower integer, as EA-4/02 and NIT-DICLA-021 prescribe for reading their table of coverage factors and as the GUM allows; the certificate prints that integer. This method is written for laboratories accredited under EA or Cgcre rules; outside them, the GUM also allows the fractional rule, which the laboratory can declare in the method.",
  "governance.conformance.6.ref":
    "EA-4/02 and EURAMET cg-18 (dominant contribution)",
  "governance.conformance.6.note":
    "Declared choice when one rectangular, triangular or U-shaped contribution dominates (the others add up to at most 0.3 of it): that distribution's factor. The output is then distributed essentially as that contribution and the method of effective degrees of freedom does not apply; k is the distribution's factor for the declared probability (1.65 for a rectangular one at 95 %), and the certificate says which distribution it comes from. The engine identifies the dominant contribution; the review screen shows it.",
  "governance.verificar.0.ref": "cg-04 v3.0 (w_drift)",
  "governance.verificar.0.item":
    "VALUE to enter: standard uncertainty of the sensitivity drift (u_deriva). Rectangular, ± the largest change between two adjacent calibrations divided by √3. Use 0 only if there is no drift history; otherwise enter the value for your instrument.",
  "governance.verificar.1.ref": "cg-04 v3.0 eq. (29) (w_TCS)",
  "governance.verificar.1.item":
    "VALUE to enter: standard uncertainty of the temperature effect on sensitivity (u_temperatura), eq. 29, rectangular. Use 0 when the instrument is used at the calibration temperature; otherwise, enter the value from the TCS coefficient of your sensor.",
  "governance.verificar.2.ref":
    'cg-04 v3.0 ("Calibration uncertainty" = W_cal/2)',
  "governance.verificar.2.item":
    "The conventional value, the expanded uncertainty U and the coverage factor k of the reference standard are filled in automatically from the selected reference standard (editable); check them against the standard's certificate before issuing.",
  "governance.verificar.3.ref": "cg-04 v3.0 / ISO 376",
  "governance.verificar.3.item":
    "Repeatability (Type A) uses the standard uncertainty of the MEAN = s/√n (n=3). If the result applies to a single reading rather than the mean, s is used directly — a decision point for the review.",
  "governance.verificar.4.ref": "cg-04 v3.0 (situational contributions)",
  "governance.verificar.4.item":
    "The situational contributions of cg-04 (reversibility, end-loading conditions, parasitic components/reproducibility, time-loading profile, approximations to the interpolation equation, replacement indicator, dynamic force, electromagnetic effects) are NOT in the model; add them when the use matches the case stated in Omitted components.",
  "governance.omitted.0.appliesWhen":
    "use for measuring decreasing forces, with no correction based on the calibration data",
  "governance.omitted.0.ref": "cg-04 v3.0 eq. (27)",
  "governance.omitted.0.component":
    "Reversibility / hysteresis — w_rev = v/(100%·√3) (rectangular), v = relative reversibility error (ISO 376)",
  "governance.omitted.1.appliesWhen":
    "use in compression outside the conditions of the ISO 376 loading test, or use in tension",
  "governance.omitted.1.ref": "cg-04 v3.0 (end-loading conditions)",
  "governance.omitted.1.component":
    "End-loading conditions — ISO 376 bearing pad test",
  "governance.omitted.2.appliesWhen":
    "use subject to larger parasitic forces than during calibration; add the component by rotating the instrument about its axis between runs",
  "governance.omitted.2.ref":
    "cg-04 v3.0 (parasitic components / reproducibility)",
  "governance.omitted.2.component":
    "Parasitic components / reproducibility (rotation/repositioning) — the reproducibility only holds for the mean of 3 runs in the calibration machine",
  "governance.omitted.3.appliesWhen":
    "instrument sensitive to loading time; add it when creep/drift do not cover the effect",
  "governance.omitted.3.ref": "cg-04 v3.0 (time-loading profile)",
  "governance.omitted.3.component":
    "Time-loading profile — difference between the 30 s wait of ISO 376 and the subsequent use (e.g. ISO 7500-1)",
  "governance.omitted.4.appliesWhen":
    "use of linear interpolation between points in the indicator instead of the calibration equation from the certificate",
  "governance.omitted.4.ref": "cg-04 v3.0 (approximations to the equation)",
  "governance.omitted.4.component":
    "Linear approximations to the interpolation equation / calibration equation",
  "governance.omitted.5.appliesWhen":
    "transducer used with an indicator other than the one used in the calibration",
  "governance.omitted.5.ref": "cg-04 v3.0 (replacement indicator)",
  "governance.omitted.5.component":
    "Replacement indicator effect — deviation between the indicator used in the calibration and the one in use",
  "governance.omitted.6.appliesWhen":
    "use under dynamic conditions (frequency response)",
  "governance.omitted.6.ref": "cg-04 v3.0 (dynamic force)",
  "governance.omitted.6.component":
    "Dynamic nature of the measured force — requires an analysis of dynamic measurement (not detailed in cg-04)",
  "governance.omitted.7.appliesWhen":
    "use in an environment subject to significant electromagnetic interference",
  "governance.omitted.7.ref": "cg-04 v3.0 (electromagnetic effects)",
  "governance.omitted.7.component":
    "Electromagnetic effects (EMC) — can significantly affect the measurement",
  "governance.workedExample.source":
    "Recomputed independently: packages/method-templates/reference/independent-reference.py (exact fractions and mpmath, no product code) from the example's formulas and inputs; the test checks every stated number against it",
};
