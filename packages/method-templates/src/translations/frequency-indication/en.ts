import type { TemplateTranslation } from "../../types";

export const en: TemplateTranslation = {
  name: "Tachometer calibration by error of indication",
  description:
    "Calibration of tachometers by direct comparison of the indicated rotational speed against a reference (rpm). Error of indication E = mean reading − reference value; expanded uncertainty combining repeatability (Type A), instrument resolution, the contribution of the standard (certificate U ÷ that certificate's own k), drift/aging of the standard and reading resolution of the standard, summed in quadrature (EA-4/02). Coverage factor k from Welch–Satterthwaite and Student's t at 95.45% (EA-4/02 Appendix E). There is no dedicated discipline guide for frequency/rotational speed — only the generic EA-4/02. Draft pending metrological review.",
  "field.pontos_rotacao.label": "Rotational speed calibration points",
  "field.pontos_rotacao.column.valor_referencia.label":
    "Reference rotational speed (conventional value)",
  "field.pontos_rotacao.column.incerteza_referencia.label":
    "Expanded uncertainty of the standard (U)",
  "field.pontos_rotacao.column.k_referencia.label":
    "Coverage factor k from the standard's certificate",
  "field.pontos_rotacao.column.resolucao.label": "Instrument resolution",
  "field.pontos_rotacao.column.deriva_padrao.label":
    "Drift/ageing limit of the reference standard (± maximum change)",
  "field.pontos_rotacao.column.u_resolucao_referencia.label":
    "Reading resolution uncertainty of the standard",
  "field.pontos_rotacao.column.leitura_1.label": "Reading 1",
  "field.pontos_rotacao.column.leitura_2.label": "Reading 2",
  "field.pontos_rotacao.column.leitura_3.label": "Reading 3",
  "model.erro_rotacao.label": "Error of indication (E)",
  "model.erro_rotacao.quantity.n_i.label": "Mean indication of the tachometer",
  "model.erro_rotacao.quantity.n_ref.label": "Reference speed",
  "model.erro_rotacao.quantity.dn_res.label": "Resolution of the tachometer",
  "model.erro_rotacao.quantity.dn_deriva.label":
    "Drift and ageing of the reference standard",
  "model.erro_rotacao.quantity.dn_res_ref.label":
    "Reading resolution of the reference standard",
  "certificate.section.0.title": "METHOD",
  "certificate.section.0.paragraph.0":
    "The calibration is performed by direct comparison between the reference rotational speed and the indication of the tachometer. The error of indication is E = mean indication − reference value.",
  "certificate.section.1.title": "NOTATION",
  "certificate.section.1.item.0.term": "CV",
  "certificate.section.1.item.0.definition":
    "Conventional value of the reference rotational speed.",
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
    "The combined standard uncertainty was determined in accordance with EA-4/02 (§4.1), combining in quadrature the contributions of repeatability (Type A), instrument resolution, the reference standard, drift/aging of the standard and reading resolution of the standard.",
  "certificate.section.2.paragraph.1":
    "The expanded uncertainty is U = k·u_c, with the coverage factor k determined from the effective degrees of freedom (Welch–Satterthwaite) and Student's t-distribution for a coverage probability of approximately 95.45% (EA-4/02 Appendix E). Since the test uses 3 readings (fewer than 10 observations), a fixed k = 2 does not apply (EA-4/02 §5.3): k tends to 2 when the Type B terms dominate and increases when repeatability dominates. Where a rectangular contribution dominates (the others add up to at most 0.3 of it), k is the factor of the rectangular distribution, 1.65 for 95 % (EA-4/02 §S9.14). The method takes the distribution's factor only where the interval it gives covers the stated probability to within 0.5 percentage points (for a rectangular contribution at 95.45 %, where the others add up to at most 0.114 of it); elsewhere it keeps Student's factor, and the certificate says that the interval covers more than the stated probability.",
  "certificate.section.2.paragraph.2":
    "Traceability: the reference rotational speed is traceable to the SI (second / hertz) through the calibration chain of the reference standard stated on its certificate; this method adds no time/frequency standard of its own. There is no dedicated discipline guide for rotational speed/frequency — the generic EA-4/02 applies, which may need field-specific supplementing (§1.1).",
  "certificate.section.2.paragraph.3":
    "Discipline contributions that are not modeled (reproducibility between mounting/angle, time base/gate time, stroboscope quantization for optical vs. contact pickup) are included by the laboratory where applicable — see the method's “Omitted components” list, which states where and when each one applies.",
  "certificate.section.3.item.0":
    "The results relate only to the calibrated instrument, at the time of calibration.",
  "certificate.section.3.item.1":
    "This certificate has no validity for legal metrology purposes.",
  "scenario.ponto_1500rpm.label":
    "1500 rpm point, U_standard 1.0 rpm (k=2), resolution 1 rpm",
  "scenario.ponto_1500rpm_repeti_domina.label":
    "1500 rpm point with U_standard 0.02 rpm — repeatability dominates",
  "governance.summary":
    "Tachometer calibration by error of indication (rpm) by direct comparison against a reference rotational speed. DRAFT pending metrological review: it models repeatability, resolution, the reference standard, drift/aging of the standard and reading resolution of the standard; discipline contributions (reproducibility, time base, stroboscope quantization) are situational (see Omitted components). There is no dedicated discipline guide — only the generic EA-4/02.",
  "governance.measurand": "E = mean reading − reference value (rpm)",
  "governance.source.0.section": "Appendix E (eq. E.1 + Table E.1)",
  "governance.source.0.title": "EA-4/02",
  "governance.source.0.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 (sum in quadrature)",
  "governance.conformance.0.note":
    "The contributions are summed in quadrature (RSS) and the expanded uncertainty is U = k·u_c. This template sums repeatability, resolution, the reference standard, drift/aging of the standard and reading resolution of the standard in this form; k is calculated, not fixed at 2.",
  "governance.conformance.1.ref":
    "EA-4/02 M:2022 (uncertainty of the standard)",
  "governance.conformance.1.note":
    "The contribution of the reference standard takes the standard uncertainty AS GIVEN by the certificate: the expanded uncertainty on the certificate divided by the coverage factor k of THAT certificate. Hence u_referencia = incerteza_referencia / k_referencia (k is entered, not assumed).",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (resolution)",
  "governance.conformance.2.note":
    "The resolution of the instrument is treated as a rectangular distribution of half-width resolution/2, divided by √3. Hence u_resolucao = (resolucao/2)/√3.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Appendix E",
  "governance.conformance.3.note":
    "A fixed k = 2 requires that no Type A term comes from fewer than ten observations. Since the test uses 3 readings (ν = n−1 = 2), k is obtained from the Welch–Satterthwaite ν_eff (eq. E.1) and Student's t at 95.45% (Table E.1); Type B terms have ν=∞.",
  "governance.conformance.4.ref": "EA-4/02 M:2022 (traceability)",
  "governance.conformance.4.note":
    "The reference rotational speed is traceable to the SI (second / hertz) through the calibration chain of the standard, stated on the standard's certificate; this method adds no time/frequency standard of its own. There is no dedicated discipline guide for rotational speed/frequency: the generic EA-4/02 applies, which may need field-specific supplementing.",
  "governance.conformance.5.ref":
    "EA-4/02 and NIT-DICLA-021 (degrees of freedom of k)",
  "governance.conformance.5.note":
    "Declared rule for the degrees of freedom of the coverage factor: truncated. The t-distribution factor k is taken at the effective degrees of freedom truncated to the next lower integer, as EA-4/02 and NIT-DICLA-021 prescribe for reading their table of coverage factors and as the GUM allows; the certificate prints that integer. This method is written for laboratories accredited under EA or Cgcre rules; outside them, the GUM also allows the fractional rule, which the laboratory can declare in the method.",
  "governance.conformance.6.ref":
    "EA-4/02 and EURAMET cg-18 (dominant contribution)",
  "governance.conformance.6.note":
    "Declared choice when one rectangular, triangular or U-shaped contribution dominates (the others add up to at most 0.3 of it): that distribution's factor. The output is then distributed essentially as that contribution and the method of effective degrees of freedom does not apply; k is the distribution's factor for the declared probability (1.65 for a rectangular one at 95 %), and the certificate says which distribution it comes from. The engine identifies the dominant contribution; the review screen shows it. The method takes the distribution's factor only where the interval it gives covers the stated probability to within 0.5 percentage points (for a rectangular contribution at 95.45 %, where the others add up to at most 0.114 of it); elsewhere it keeps Student's factor, and the certificate says that the interval covers more than the stated probability.",
  "governance.verificar.0.ref": "EA-4/02 M:2022 (reference standard)",
  "governance.verificar.0.item":
    "The conventional value, the expanded uncertainty U and the coverage factor k of the reference standard are filled in automatically from the selected reference standard (editable); check them against the standard's certificate before issuing.",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (drift of the standard)",
  "governance.verificar.1.item":
    "The drift/ageing limit of the reference standard (deriva_padrao), the largest change ± expected between calibrations, enters as rectangular, u = limit/√3; it is filled in automatically from the selected reference standard when the standard states a drift limit (editable); 0 when there is no history — check it against the certificate.",
  "governance.verificar.2.ref":
    "EA-4/02 M:2022 (reading resolution of the standard)",
  "governance.verificar.2.item":
    "VALUE to enter: standard uncertainty of the READING resolution of the standard (u_resolucao_referencia), when the reference is READ (stroboscope/counter) rather than a certified conventional value. Use 0 when the reference is a certified set point; otherwise enter the last decimal place of your standard.",
  "governance.verificar.3.ref": "EA-4/02 M:2022 (repeatability)",
  "governance.verificar.3.item":
    "Repeatability (Type A) uses the standard uncertainty of the MEAN = s/√n (n=3). If the result applies to a single reading rather than the mean, s is used directly — a decision point for the review.",
  "governance.verificar.4.ref": "EA-4/02 M:2022 (no discipline guide)",
  "governance.verificar.4.item":
    "There is no specific EURAMET cg for rotational speed/frequency — only the generic EA-4/02. The calibration procedure, the pickup method (optical vs. contact) and the traceability to the SI (second/hertz) must be confirmed by the metrologist; enter the laboratory's actual procedure code.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (discipline contributions)",
  "governance.verificar.5.item":
    "The discipline contributions (reproducibility between mounting/angle, time base/gate time, stroboscope quantization) are NOT in the model; add them when the use matches the case stated in Omitted components.",
  "governance.omitted.0.appliesWhen":
    "use with a mounting/reading angle different from those of the calibration; add the component by repeating runs in different positions",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (mounting reproducibility)",
  "governance.omitted.0.component":
    "Reproducibility between mounting/pickup angle — variation when repositioning the sensor on the shaft between runs",
  "governance.omitted.1.appliesWhen":
    "pulse-counting reading with a short time window, where the quantization of the time base is significant relative to the resolution",
  "governance.omitted.1.ref": "EA-4/02 M:2022 (time base)",
  "governance.omitted.1.component":
    "Time base / gate time — counting window of the frequency counter of the standard or of the instrument",
  "governance.omitted.2.appliesWhen":
    "optical pickup by stroboscope (instead of a contact pickup); add the sweep step as rectangular",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (stroboscope)",
  "governance.omitted.2.component":
    "Stroboscope quantization — frequency sweep step in optical pickup by stroboscope",
  "governance.workedExample.source":
    "Recomputed independently: packages/method-templates/reference/independent-reference.py (exact fractions and mpmath, no product code) from the example's formulas and inputs; the test checks every stated number against it",
};
