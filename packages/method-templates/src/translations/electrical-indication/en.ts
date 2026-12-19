import type { TemplateTranslation } from "../../types";

export const en: TemplateTranslation = {
  name: "Multimeter calibration (DC voltage) by error of indication",
  description:
    "Calibration of digital multimeters in direct voltage (DC) by direct comparison of the indication against a reference source/calibrator. Error of indication E = mean reading − applied value (EA-4/02, eq. S9.1); uncertainty summed in quadrature from repeatability/short-term instability (Type A), resolution (rectangular, ½·resolution/√3, EA-4/02) and the standard (expanded U from the certificate divided by that certificate's own k, EA-4/02). For a low-resolution DMM the budget is dominated by the resolution (essentially rectangular): the effective degrees of freedom method of Appendix E does NOT apply (EA-4/02) and the coverage factor k=2 recommended by cg-15 is adopted. DC only; AC deferred. Draft pending metrological review.",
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
  "formula.media.label": "Mean indication",
  "formula.erro.label": "Error of indication (E)",
  "formula.desvio_padrao.label": "Experimental standard deviation",
  "formula.u_repetibilidade.label": "Repeatability uncertainty (Type A)",
  "formula.u_resolucao.label": "Resolution uncertainty",
  "formula.u_referencia.label": "Uncertainty of the reference standard",
  "formula.u_combinada.label": "Combined standard uncertainty",
  "formula.u_expandida.label": "Expanded uncertainty (U)",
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
    "Expanded uncertainty (U = k·u_c), with k = 2.",
  "certificate.section.2.title": "MEASUREMENT UNCERTAINTY",
  "certificate.section.2.paragraph.0":
    "The combined standard uncertainty was determined in accordance with EA-4/02, summing in quadrature the contributions of repeatability/short-term instability, resolution (rectangular component of half-width ½·resolution, EA-4/02 §S9.7) and the reference standard (EA-4/02 §S9.6); the three reported contributions follow cg-15 §5.1.5.1.",
  "certificate.section.2.paragraph.1":
    "For a low-resolution multimeter, the budget is dominated by the resolution and the resulting distribution is essentially rectangular. In this case, the effective degrees of freedom method of Appendix E of EA-4/02 does not apply (EA-4/02 §S9.11). The reported expanded uncertainty is stated as the standard uncertainty multiplied by a coverage factor k = 2, corresponding to a coverage probability of at least 95% — the factor recommended overall by cg-15 §5.1.5.4, which places k between 1.65 (when the rectangular component dominates) and 2 (when the normal component dominates) and states that no closed-form formula for k exists.",
  "certificate.section.2.paragraph.2":
    "Note: for the specific 100 V example of EA-4/02 §S9.12, dominated by the resolution, the guide reports k = 1.65 (rectangular distribution). This method adopts k = 2 following the general recommendation of cg-15 §5.1.5.4 — a point for the metrologist to confirm for each range of use.",
  "certificate.section.2.paragraph.3":
    "Applies to DC voltage only; AC deferred. Situational contributions (drift, offset/non-linearity/gain, ambient temperature and mains voltage of the calibrator — EA-4/02 §S9.8; thermal EMF — cg-15 §3.4.6.1) are included by the laboratory where applicable (see the method's “Omitted components” list).",
  "certificate.section.3.item.0":
    "The results relate only to the calibrated instrument, at the time of calibration (cg-15 §5.1.6.1).",
  "certificate.section.3.item.1":
    "This certificate has no validity for legal metrology purposes.",
  "scenario.ponto_10V.label":
    "10 V DC point, U_standard 5 mV (k=2), resolution 1 mV",
  "governance.summary":
    "Calibration of a digital multimeter in DC voltage by error of indication. DRAFT pending metrological review: quadrature sum (RSS) of repeatability/instability (Type A), resolution (rectangular ½·resolution/√3, EA-4/02) and the standard (certificate U ÷ that certificate's own k, EA-4/02). Because the budget is dominated by the resolution (essentially rectangular), Appendix E of EA-4/02 does not apply and the coverage factor k=2 recommended by cg-15 is adopted.",
  "governance.measurand":
    "E = mean reading − applied value (EA-4/02, eq. S9.1)",
  "governance.source.0.section":
    "NOTE on the coverage factor k for a low-resolution DMM",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v2.0 (03/2011)",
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
    "For a low-resolution DMM the budget is dominated by the resolution: the resulting distribution is essentially rectangular, so the effective degrees of freedom method of Appendix E does NOT apply (EA-4/02). cg-15 places the 95% factor between 1.65 (rectangular component dominates) and 2 (normal component dominates), states that there is no closed-form formula for k and RECOMMENDS k=2 overall. Hence U = 2·u_c — a cited decision, not the Appendix E route used for force/frequency/weighing.",
  "governance.conformance.5.ref": "cg-15 (uncertainty statement)",
  "governance.conformance.5.note":
    "Standard statement of the expanded uncertainty: U is the standard uncertainty multiplied by k = 2 (≈95%).",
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
    "Cited DECISION (not an open item): for a low-resolution DMM the budget is dominated by the resolution (essentially rectangular) — Appendix E of EA-4/02 does not apply and cg-15 recommends k=2 overall. For the 100 V example EA-4/02 reports k=1.65 (purely rectangular); confirm for each range of use that the resolution component really dominates before fixing k=2.",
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
