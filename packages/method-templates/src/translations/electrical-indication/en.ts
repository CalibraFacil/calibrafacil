import type { TemplateTranslation } from "../../types";

export const en: TemplateTranslation = {
  name: "Multimeter calibration (DC voltage) by error of indication",
  description:
    "Calibration of digital multimeters in direct voltage (DC) by direct comparison of the indication against a reference source/calibrator. Error of indication E = mean reading − applied value (EA-4/02, eq. S9.1); uncertainty summed in quadrature from repeatability/short-term instability (Type A), resolution (rectangular, ½·resolution/√3, EA-4/02) and the standard (expanded U from the certificate divided by that certificate's own k, EA-4/02). The coverage factor k comes from Student's t-distribution with the effective degrees of freedom (Welch–Satterthwaite) for approximately 95.45 %, as cg-15 v3.0 recommends: with 3 readings the repeatability is a Type A evaluation based on fewer than ten observations, and a fixed k = 2 can give a coverage probability below 95 % (EA-4/02). DC only; AC deferred. Draft pending metrological review.",
  "field.pontos_tensao.label": "DC voltage calibration points",
  "field.pontos_tensao.column.valor_referencia.label":
    "Applied reference voltage (conventional value)",
  "field.pontos_tensao.column.incerteza_referencia.label":
    "Expanded uncertainty of the standard (U)",
  "field.pontos_tensao.column.k_referencia.label":
    "Coverage factor k from the standard's certificate",
  "field.pontos_tensao.column.resolucao.label": "Instrument resolution",
  "field.pontos_tensao.column.leitura_1.label": "Reading 1",
  "field.pontos_tensao.column.leitura_2.label": "Reading 2",
  "field.pontos_tensao.column.leitura_3.label": "Reading 3",
  "model.erro_tensao.label": "Error of indication (E)",
  "model.erro_tensao.quantity.V_i.label": "Mean indication of the multimeter",
  "model.erro_tensao.quantity.V_S.label": "Voltage applied by the standard",
  "model.erro_tensao.quantity.dV_res.label": "Resolution of the multimeter",
  "certificate.section.0.title": "METHOD",
  "certificate.section.0.paragraph.0":
    "The calibration is performed by direct comparison between the applied reference DC voltage (source/calibrator) and the indication of the multimeter. The error of indication is E = mean reading − applied value (EA-4/02 §S9.3, eq. S9.1).",
  "certificate.section.1.title": "NOTATION",
  "certificate.section.1.item.0.term": "CV",
  "certificate.section.1.item.0.definition":
    "Conventional value of the applied reference voltage.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Error of indication (indication − CV).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Expanded uncertainty (U = k·u_c), with k stated with the result.",
  "certificate.section.2.title": "MEASUREMENT UNCERTAINTY",
  "certificate.section.2.paragraph.0":
    "The combined standard uncertainty was determined in accordance with EA-4/02, summing in quadrature the contributions of repeatability/short-term instability, resolution (rectangular component of half-width ½·resolution, EA-4/02 §S9.7) and the reference standard (EA-4/02 §S9.6); the three reported contributions follow cg-15 v3.0 §5.2.3.1.",
  "certificate.section.2.paragraph.1":
    "The coverage factor k is that of Student's t-distribution with the effective degrees of freedom ν(eff) of the combined standard uncertainty (Welch–Satterthwaite formula, EA-4/02 Appendix E), for a coverage probability of approximately 95 %, as cg-15 v3.0 §5.2.3.4 (Note) recommends. With 3 readings, the repeatability is a Type A evaluation based on fewer than ten observations, and the reliability criterion of EA-4/02 §5.3 for k = 2 is not met: where the repeatability weighs in the budget, k = 2 would give a coverage probability below 95 % (EA-4/02 §5.4).",
  "certificate.section.2.paragraph.2":
    "Where the resolution dominates (the other contributions add up to at most 0.3 of it), the resulting distribution is essentially rectangular and the method of effective degrees of freedom does not apply (EA-4/02 §S9.11 and §S9.14): k is then that of the rectangular distribution, 1.65 for 95 % (EA-4/02 §S9.12), and the uncertainty statement says it comes from that distribution. The method takes the distribution's factor only where the interval it gives covers the stated probability to within 0.5 percentage points (for a rectangular contribution at 95.45 %, where the others add up to at most 0.114 of it); elsewhere it keeps Student's factor, and the certificate says that the interval covers more than the stated probability.",
  "certificate.section.2.paragraph.3":
    "Applies to DC voltage only; AC deferred. Situational contributions (drift, offset/non-linearity/gain, ambient temperature and mains voltage of the calibrator — EA-4/02 §S9.8; thermal EMF — cg-15 v3.0 §3.4.2.1) are included by the laboratory where applicable (see the method's “Omitted components” list).",
  "certificate.section.3.item.0":
    "The results relate only to the calibrated instrument, at the time of calibration (cg-15 v3.0 §5.2.4.1).",
  "certificate.section.3.item.1":
    "This certificate has no validity for legal metrology purposes.",
  "scenario.ponto_10V.label":
    "10 V DC point, U_standard 5 mV (k=2), resolution 1 mV",
  "scenario.ponto_10V_repeti_domina.label":
    "10 V DC point with the repeatability dominating: U_standard 0.2 mV (k=2), resolution 0.01 mV",
  "governance.summary":
    "Calibration of a digital multimeter in DC voltage by error of indication. DRAFT pending metrological review: quadrature sum (RSS) of repeatability/instability (Type A), resolution (rectangular ½·resolution/√3, EA-4/02) and the standard (certificate U ÷ that certificate's own k, EA-4/02). The factor k comes from the t-distribution with the effective degrees of freedom (Welch–Satterthwaite), as cg-15 v3.0 recommends: with 3 readings, a fixed k = 2 can understate U where the repeatability weighs.",
  "governance.measurand":
    "E = mean reading − applied value (EA-4/02, eq. S9.1)",
  "governance.source.0.section":
    "NOTE on DMM resolution and the coverage factor",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v3.0 (02/2015)",
  "governance.source.1.section": "Supplement 2",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 eq. (S9.1)",
  "governance.conformance.0.note":
    "The error of indication model E = reading − applied value follows eq. (S9.1): E_X = Vi_X − V_S (+ corrections). cg-15 only gives the column headings of the certificate, not the model.",
  "governance.conformance.1.ref": "cg-15 (uncertainty components)",
  "governance.conformance.1.note":
    "The reported uncertainty takes into account the resolution and the short-term instability of the instrument, summed in quadrature with the component of the standard (calibration). These are the three components modeled here.",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (resolution)",
  "governance.conformance.2.note":
    "The resolution correction has limits of ½ of the least significant digit (½·resolution) ⇒ RECTANGULAR component u = (resolution/2)/√3. (The cg-15 NOTE deals with the coverage factor, not with the resolution divisor.)",
  "governance.conformance.3.ref": "EA-4/02 M:2022 (calibrator uncertainty)",
  "governance.conformance.3.note":
    "The calibrator's certificate states its OWN coverage factor (k=2 in the EA-4/02 example). Hence u_referencia = incerteza_referencia / k_referencia — k is entered, not fixed at 2.",
  "governance.conformance.4.ref": "cg-15 + EA-4/02 (coverage factor k)",
  "governance.conformance.4.note":
    "cg-15 v3.0 places the 95 % factor between 1.65 (rectangular component dominates) and 2 (normal component dominates), states that there is no closed-form formula for k and RECOMMENDS choosing k from the t-distribution with the effective degrees of freedom ν_eff. EA-4/02 admits a fixed k = 2 only where no contribution comes from a Type A evaluation based on fewer than ten observations; here there are 3 readings. Hence k = t(ν_eff) by Welch–Satterthwaite, the same route as force/frequency/weighing.",
  "governance.conformance.5.ref": "cg-15 (uncertainty statement)",
  "governance.conformance.5.note":
    "Standard statement of the expanded uncertainty: U is the standard uncertainty multiplied by the coverage factor k such that the coverage probability corresponds to approximately 95 %.",
  "governance.conformance.6.ref":
    "EA-4/02 and NIT-DICLA-021 (degrees of freedom of k)",
  "governance.conformance.6.note":
    "Declared rule for the degrees of freedom of the coverage factor: truncated. The t-distribution factor k is taken at the effective degrees of freedom truncated to the next lower integer, as EA-4/02 and NIT-DICLA-021 prescribe for reading their table of coverage factors and as the GUM allows; the certificate prints that integer. This method is written for laboratories accredited under EA or Cgcre rules; outside them, the GUM also allows the fractional rule, which the laboratory can declare in the method.",
  "governance.conformance.7.ref":
    "EA-4/02 and EURAMET cg-18 (dominant contribution)",
  "governance.conformance.7.note":
    "Declared choice when one rectangular, triangular or U-shaped contribution dominates (the others add up to at most 0.3 of it): that distribution's factor. The output is then distributed essentially as that contribution and the method of effective degrees of freedom does not apply; k is the distribution's factor for the declared probability (1.65 for a rectangular one at 95 %), and the certificate says which distribution it comes from. The engine identifies the dominant contribution; the review screen shows it. The method takes the distribution's factor only where the interval it gives covers the stated probability to within 0.5 percentage points (for a rectangular contribution at 95.45 %, where the others add up to at most 0.114 of it); elsewhere it keeps Student's factor, and the certificate says that the interval covers more than the stated probability.",
  "governance.verificar.0.ref": "cg-15 Tables 1–2",
  "governance.verificar.0.item":
    "SCOPE: DC voltage only (cg-15 also covers DC current, resistance and AC voltage/current — Tables 1–2). AC DEFERRED to v1. DC current and resistance use the same error of indication + RSS model with their own units (separate templates, to be added after review).",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (calibrator uncertainty)",
  "governance.verificar.1.item":
    "The EXPANDED uncertainty U from the calibrator's certificate (incerteza_referencia) is filled in automatically from the selected reference standard (editable) and reduced below to a standard uncertainty by that certificate's own k; check it against the certificate.",
  "governance.verificar.2.ref": "cg-15 (short-term instability)",
  "governance.verificar.2.item":
    "3 repeated readings; arithmetic mean. cg-15 treats the short-term instability of the reading as a component of the budget.",
  "governance.verificar.3.item": "n=3 fixed to match the 3 reading columns.",
  "governance.verificar.4.item":
    "Standard uncertainty of the MEAN = s/√n (n=3). If the reported result refers to a single reading, EA-4/02 would use s directly.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (reference standard)",
  "governance.verificar.5.item":
    "The conventional value, the expanded uncertainty U and the coverage factor k of the calibrator/reference standard are filled in automatically from the selected reference standard (editable); check them against the calibrator's certificate before issuing.",
  "governance.verificar.6.ref":
    "EA-4/02 M:2022 + cg-15 (situational contributions)",
  "governance.verificar.6.item":
    "Add situational components when the setup requires them: the EA-4/02 calibrator corrections (drift since the last calibration, offset/non-linearity/gain, ambient temperature, mains voltage, input loading) and thermal EMF (zero not nulled, cg-15). Not modeled — see Omitted components.",
  "governance.verificar.7.ref": "cg-15 + EA-4/02 (coverage factor k)",
  "governance.verificar.7.item":
    "Cited DECISION (not an open item): k comes from the t-distribution with ν_eff, as cg-15 v3.0 recommends, except where the resolution dominates (the other contributions add up to at most 0.3 of it): the output is then essentially rectangular, the method of effective degrees of freedom does not apply and k is that of the rectangular distribution, 1.65 at 95 %, as EA-4/02 does in the 100 V example. The engine identifies that case and the review screen shows it. The method takes the distribution's factor only where the interval it gives covers the stated probability to within 0.5 percentage points (for a rectangular contribution at 95.45 %, where the others add up to at most 0.114 of it); elsewhere it keeps Student's factor, and the certificate says that the interval covers more than the stated probability.",
  "governance.omitted.0.appliesWhen":
    "calibrator outside its calibration interval or with a significant drift history",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (calibrator drift)",
  "governance.omitted.0.component":
    "Drift of the calibrator since its last calibration — rectangular component of the correction δV_S (not modeled; the magnitude is a laboratory input).",
  "governance.omitted.1.appliesWhen":
    "use outside the conditions of the calibrator's accuracy specification, or a point far from the adjustment points",
  "governance.omitted.1.ref": "EA-4/02 M:2022 (offset, non-linearity and gain)",
  "governance.omitted.1.component":
    "Combined effect of offset, non-linearity and differences in gain of the calibrator — rectangular component of the correction δV_S.",
  "governance.omitted.2.appliesWhen":
    "ambient temperature outside the range of the calibrator's specification (e.g. 18 °C to 23 °C)",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (ambient temperature)",
  "governance.omitted.2.component":
    "Deviation of the ambient temperature outside the calibrator's specified range — rectangular component of the correction δV_S.",
  "governance.omitted.3.appliesWhen":
    "mains voltage outside the range of the calibrator's specification (e.g. 210 V to 250 V)",
  "governance.omitted.3.ref": "EA-4/02 M:2022 (mains voltage)",
  "governance.omitted.3.component":
    "Deviation of the mains voltage powering the calibrator outside the specified range — rectangular component of the correction δV_S.",
  "governance.omitted.4.appliesWhen":
    "load resistance at the calibrator's terminals below the specified minimum (e.g. < 100 kΩ)",
  "governance.omitted.4.ref": "EA-4/02 M:2022 (input loading)",
  "governance.omitted.4.component":
    "Loading effect resulting from the finite input resistance of the DMM — component of the correction δV_S.",
  "governance.omitted.5.appliesWhen": "zero not nulled as described in cg-15",
  "governance.omitted.5.ref": "cg-15 (thermal EMF)",
  "governance.omitted.5.component":
    "Thermal electromotive force (EMF) — zero not nulled.",
  "governance.omitted.6.appliesWhen":
    "calibration in alternating current/voltage (AC)",
  "governance.omitted.6.ref": "cg-15 Tables 1–2",
  "governance.omitted.6.component":
    "AC voltage/current, reactance and phase — DC-only method; AC deferred to v1.",
  "governance.workedExample.source":
    "Recomputed independently: packages/method-templates/reference/independent-reference.py (exact fractions and mpmath, no product code) from the example's formulas and inputs; the test checks every stated number against it",
};
