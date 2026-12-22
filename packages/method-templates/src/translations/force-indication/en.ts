import type { TemplateTranslation } from "../../types";

export const en: TemplateTranslation = {
  name: "Calibration of a force-measuring instrument in industrial use by direct comparison",
  description:
    "Calibration of a force-measuring instrument in industrial use (dynamometer, load cell with indicator, force indicator of a testing machine) by direct comparison with increasing forces against a reference force (force machine or calibrated transfer instrument), in three series, as EURAMET cg-4 v3.0 treats the calibration of testing machines to ISO 7500-1 (Annex B). Error of indication E = mean of the three series − reference force. Uncertainty by cg-4 equation (30): repeatability (standard deviation of the mean of the series), resolution at zero and at the applied force, and the contributions of the standard (calibration, temperature, drift and approximation to the interpolation equation, equation (32)). It is not the classification of a transfer instrument to ISO 376, which this method does not perform. Coverage factor k from Welch–Satterthwaite and Student's t at 95.45 %. Draft pending metrological review.",
  "field.pontos_forca.label": "Force calibration points",
  "field.pontos_forca.column.valor_referencia.label": "Reference force",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Expanded uncertainty of the reference force (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Coverage factor k from the standard's certificate",
  "field.pontos_forca.column.resolucao_zero.label":
    "Resolution of the indicator at zero",
  "field.pontos_forca.column.resolucao.label":
    "Resolution of the indicator at the applied force",
  "field.pontos_forca.column.u_aproximacao.label":
    "Standard uncertainty of the approximation to the standard's interpolation equation",
  "field.pontos_forca.column.leitura_1.label": "Indication in series 1",
  "field.pontos_forca.column.leitura_2.label": "Indication in series 2",
  "field.pontos_forca.column.leitura_3.label": "Indication in series 3",
  "field.deriva_padrao.label":
    "Largest relative change in the standard's sensitivity between two consecutive calibrations",
  "field.coef_temperatura_padrao.label":
    "Temperature coefficient of the standard's sensitivity",
  "field.diferenca_temperatura.label":
    "Difference between the temperature of this calibration and that of the standard's calibration",
  "model.erro_forca.label": "Error of indication (E)",
  "model.erro_forca.quantity.F_i.label":
    "Mean of the indications in the three series",
  "model.erro_forca.quantity.F_ref.label": "Reference force",
  "model.erro_forca.quantity.dF_res_zero.label":
    "Resolution of the indicator at zero",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Resolution of the indicator at the applied force",
  "model.erro_forca.quantity.dF_temperatura.label":
    "Temperature of the standard",
  "model.erro_forca.quantity.dF_deriva.label":
    "Drift of the standard's sensitivity",
  "model.erro_forca.quantity.dF_aproximacao.label":
    "Approximation to the standard's interpolation equation",
  "certificate.section.0.title": "METHOD",
  "certificate.section.0.paragraph.0":
    "The calibration is performed by direct comparison between the reference force and the indication of the instrument, with increasing forces, in three series. The error of indication is E = mean of the indications in the three series − reference force, as EURAMET cg-4 v3.0 treats the calibration of force instruments in industrial use (section 7.2 and Annex B). This calibration does not classify the instrument to ISO 376.",
  "certificate.section.1.title": "NOTATION",
  "certificate.section.1.item.0.term": "F_ref",
  "certificate.section.1.item.0.definition": "Reference force.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Error of indication (mean of the indications − F_ref).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Expanded uncertainty (U = k·u_c), with k stated with the result.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Coverage factor from Student's t at ≈95.45% (Welch–Satterthwaite); it varies with the effective degrees of freedom.",
  "certificate.section.2.title": "MEASUREMENT UNCERTAINTY",
  "certificate.section.2.paragraph.0":
    "The combined standard uncertainty was determined in accordance with EURAMET cg-4 v3.0, equations (30) to (32), and EA-4/02, combining in quadrature the repeatability (standard deviation of the mean of the three series), the resolution of the indicator at zero and at the applied force, the uncertainty of the reference force (U/k from the standard's certificate), the effect of temperature and the drift of the standard's sensitivity, and the approximation to its interpolation equation.",
  "certificate.section.2.paragraph.1":
    "The expanded uncertainty is U = k·u_c, with the coverage factor k determined from the effective degrees of freedom (Welch–Satterthwaite) and Student's t-distribution for a coverage probability of approximately 95.45 % (EA-4/02 Appendix E). Since the repeatability comes from three series (fewer than ten observations), a fixed k = 2 does not apply (EA-4/02 §5.3): k tends to 2 when the Type B terms dominate and increases when repeatability dominates. Where a rectangular contribution dominates (the others add up to at most 0.3 of it), k is the factor of the rectangular distribution, 1.65 for 95 % (EA-4/02 §S9.14). The method takes the distribution's factor only where the interval it gives covers the stated probability to within 0.5 percentage points (for a rectangular contribution at 95.45 %, where the others add up to at most 0.114 of it); elsewhere it keeps Student's factor, and the certificate says that the interval covers more than the stated probability.",
  "certificate.section.2.paragraph.2":
    "The results hold for increasing forces and for the loading mode (tension or compression) of the calibration. The contributions of the later use of the instrument (reversibility for decreasing forces, force introduction conditions, parasitic components, time-loading profile, replacement indicator, dynamic force, electromagnetic effects; EURAMET cg-4 section 7.1) are not part of this calibration uncertainty.",
  "certificate.section.3.item.0":
    "The results relate only to the calibrated instrument, at the time of calibration.",
  "certificate.section.3.item.1":
    "This certificate has no validity for legal metrology purposes.",
  "scenario.ponto_2kN_cg4_anexo_b.label":
    "2 kN point of EURAMET cg-4 Annex B: the guide's three series errors (0.43 %, 0.41 % and 0.49 %), a mean error of 0.443 % (the guide prints 0.44 %) and a repeatability of 0.024 %",
  "scenario.ponto_1kN_repeti_domina.label":
    "1 kN point with a standard U of 0.01 N and a standard with no drift or temperature effect: repeatability dominates",
  "governance.summary":
    "Calibration of a force-measuring instrument in industrial use by direct comparison, with increasing forces and three series, as EURAMET cg-4 v3.0 treats calibration to ISO 7500-1 (equations 30 to 32, Annex B). The budget reproduces the one of the guide's Annex B. It does not cover the classification of transfer instruments to ISO 376. DRAFT pending metrological review.",
  "governance.measurand":
    "E = mean of the indications in the three series − reference force (EURAMET cg-4 v3.0)",
  "governance.source.0.section": "equations (30) to (32); Annex B",
  "governance.source.0.title": "EURAMET cg-4",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Appendix E (eq. E.1 + Table E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref":
    "cg-4 v3.0, sections 6 and 7 (which calibration)",
  "governance.conformance.0.note":
    "cg-4 treats two cases of instrument calibration. The calibration of a transfer instrument to ISO 376 has six series with rotations of 120°, decreasing series, a creep test, the zero error and the fitted interpolation equation, and its uncertainty adds eight components (equation 15), with k = 2 resting on at least 32 deflections. The calibration of an instrument in industrial use against a reference force (ISO 7500-1, Annex B) has three increasing series and the uncertainty of equation (30). This method is the second case.",
  "governance.conformance.1.ref": "cg-4 v3.0 eq. (30) and (31)",
  "governance.conformance.1.note":
    "W = k·√(w_rep² + w_res² + w_std²). w_rep is the standard deviation of the mean error in the three series (Type A, ν = 2). w_res adds the resolution at zero and at the applied force, each divided by √12 (rectangular with half-width r/2).",
  "governance.conformance.2.ref": "cg-4 v3.0 eq. (32)",
  "governance.conformance.2.note":
    "w_std = √(w_cal² + w_temp² + w_drift² + w_approx²): the uncertainty of the reference force (U/k from the standard's certificate), the effect of temperature (the standard's temperature coefficient times the difference from the temperature of its calibration, rectangular), the drift (the largest change in the standard's sensitivity between two consecutive calibrations, rectangular) and the approximation to the standard's interpolation equation (zero when the indicator uses the calibration equation of the certificate).",
  "governance.conformance.3.ref": "cg-4 v3.0, Annex B",
  "governance.conformance.3.note":
    "The method's example is the 2 kN point of the guide's Annex B, with the indications that give the three series errors the guide prints (0.43 %, 0.41 % and 0.49 % of 2000 N: 2008.6 N, 2008.2 N and 2009.8 N): the mean error is 0.443 % (the guide prints 0.44 %) and the repeatability 0.024 %, and the budget reproduces w_res 0.204 %, w_cal 0.160 %, w_temp 0.003 %, w_drift 0.058 %, w_c 0.267 %, and W 0.534 % (11 N) with k = 2. The reference forces of each series of Annex B come from the calibration coefficients of the transfer instrument, which the guide does not print; each series therefore takes the nominal force as its reference. The nine points of the annex are checked in a test.",
  "governance.conformance.4.ref": "cg-4 v3.0 eq. (30) and EA-4/02",
  "governance.conformance.4.note":
    "Annex B doubles w_c (k = 2). Equation (30) leaves k open, and EA-4/02 allows k = 2 only when no Type A term comes from fewer than ten observations; with three series ν = 2, so this method takes k from the t-distribution at the effective degrees of freedom (Welch–Satterthwaite). In the Annex B example the repeatability is small and k = 2.00; when it dominates, k reaches 4.5.",
  "governance.conformance.5.ref": "cg-4 v3.0 (pooled repeatability)",
  "governance.conformance.5.note":
    "The repeatability comes from the three series of each point, as in Annex B; the guide does not take it from the instrument's history, and the method declares no pooled repeatability.",
  "governance.conformance.6.ref":
    "EA-4/02 and NIT-DICLA-021 (degrees of freedom of k)",
  "governance.conformance.6.note":
    "Declared rule for the degrees of freedom of the coverage factor: truncated. The t-distribution factor k is taken at the effective degrees of freedom truncated to the next lower integer, as EA-4/02 and NIT-DICLA-021 prescribe for reading their table of coverage factors and as the GUM allows; the certificate prints that integer. This method is written for laboratories accredited under EA or Cgcre rules; outside them, the GUM also allows the fractional rule, which the laboratory can declare in the method.",
  "governance.conformance.7.ref":
    "EA-4/02 and EURAMET cg-18 (dominant contribution)",
  "governance.conformance.7.note":
    "Declared choice when one rectangular, triangular or U-shaped contribution dominates (the others add up to at most 0.3 of it): that distribution's factor. The output is then distributed essentially as that contribution and the method of effective degrees of freedom does not apply; k is the distribution's factor for the declared probability (1.65 for a rectangular one at 95 %), and the certificate says which distribution it comes from. The engine identifies the dominant contribution; the review screen shows it. The method takes the distribution's factor only where the interval it gives covers the stated probability to within 0.5 percentage points (for a rectangular contribution at 95.45 %, where the others add up to at most 0.114 of it); elsewhere it keeps Student's factor, and the certificate says that the interval covers more than the stated probability.",
  "governance.verificar.0.ref": "cg-4 v3.0 eq. (32) (w_cal)",
  "governance.verificar.0.item":
    "The reference force, the expanded uncertainty U and the coverage factor k of the standard are filled in from the selected standard (editable). For a transfer instrument, U is the uncertainty of the force computed by its interpolation equation at the force of the point (the one on its certificate); check it against the certificate before issuing.",
  "governance.verificar.1.ref": "cg-4 v3.0 (w_drift)",
  "governance.verificar.1.item":
    "VALUE to enter: the largest relative change in the standard's sensitivity between two consecutive calibrations, in %, taken as a rectangular half-width. Without a history, cg-4 suggests estimating it from the performance of similar standards; use 0 only for a deadweight machine.",
  "governance.verificar.2.ref": "cg-4 v3.0 eq. (29) (w_temp)",
  "governance.verificar.2.item":
    "VALUE to enter: the temperature coefficient of the standard's sensitivity (%/K, from the manufacturer's specification; eq. 29 gives it per 10 K) and the difference between the temperature of this calibration and that of the standard's calibration.",
  "governance.verificar.3.ref": "cg-4 v3.0 (resolution)",
  "governance.verificar.3.item":
    "The resolution at zero and at the applied force is that of the indicator; if the reading fluctuates by more than the resolution, use half the range of the fluctuation.",
  "governance.verificar.4.ref": "cg-4 v3.0 (approximation to the equation)",
  "governance.verificar.4.item":
    "u_aproximacao is zero when the standard's indicator uses the calibration equation of its certificate; when it interpolates linearly between points, enter the standard uncertainty of that approximation.",
  "governance.omitted.0.appliesWhen":
    "calibration of a transfer instrument for classification to ISO 376",
  "governance.omitted.0.ref": "cg-4 v3.0 (ISO 376)",
  "governance.omitted.0.component":
    "Classification of a transfer instrument to ISO 376: reproducibility in series rotated by 120° (w₂), repeatability in one orientation (w₃), creep (w₅), zero drift (w₆) and interpolation (w₈), with the fitted interpolation equation and the w_c curve fitted over the range. The method evaluates each point on its own and fits neither an interpolation equation nor an uncertainty curve: the engine gives one scalar result per point.",
  "governance.omitted.1.appliesWhen":
    "when the customer asks for decreasing forces; the method calibrates increasing forces only",
  "governance.omitted.1.ref": "cg-4 v3.0 eq. (27)",
  "governance.omitted.1.component":
    "Reversibility — w_rev = v/(100 %·√3), from a decreasing series",
  "governance.omitted.2.appliesWhen":
    "standard read with a resolution that is not negligible against its uncertainty; add it in u_aproximacao or in the standard's uncertainty",
  "governance.omitted.2.ref": "cg-4 v3.0 (resolution of the standard)",
  "governance.omitted.2.component":
    "Resolution of the transfer instrument's indicator, which Annex B does not count (negligible when read to 10⁻⁵ mV/V)",
  "governance.omitted.3.appliesWhen":
    "uncertainty in use, which the customer computes with the conditions of use; it is not a result of this calibration",
  "governance.omitted.3.ref": "cg-4 v3.0 (later use)",
  "governance.omitted.3.component":
    "Force introduction conditions, parasitic components, time-loading profile, replacement indicator, dynamic force and electromagnetic effects in the later use of the instrument",
  "governance.workedExample.source":
    "EURAMET cg-4 v3.0, Annex B, nominal force of 2 kN, with the three series errors the guide prints; the contributions, w_c and W as printed (with the guide's factor 2) and the other stated numbers are checked against the independent reference packages/method-templates/reference/independent-reference.py",
};
