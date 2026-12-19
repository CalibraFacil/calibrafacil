import type { TemplateTranslation } from "../../types";

export const en: TemplateTranslation = {
  name: "Thermohygrometer calibration (RH) by error of indication",
  description:
    "Calibration of thermohygrometers in relative humidity by comparison against a dew-point reference. The reference RH is calculated as RH = 100·e_w(t_d)/e_w(t) with the Magnus formula (WMO CIMO Annex 4.B, over water, valid from −45 to 60 °C); the error of indication is E = indicated RH − reference RH. The combined standard uncertainty is propagated by the GUM engine through the exp() terms (EA-4/02) and includes an approximation term for the Magnus formula itself (rectangular deviation limit). The coverage factor is k = 2: since all inputs are Type B, ν_eff = ∞ (EA-4/02 Appendix E) and Table E.1 gives k = 2.00. Draft pending metrological review.",
  "field.pontos_umidade.label": "Humidity calibration points",
  "field.pontos_umidade.column.temperatura.label": "Air temperature (t)",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Reference dew point (t_d)",
  "field.pontos_umidade.column.leitura_ur.label": "Indicated relative humidity",
  "formula.es_t.label":
    "Saturation vapor pressure at the air temperature (e_w(t))",
  "formula.es_td.label": "Vapor pressure at the dew point (e_w(t_d))",
  "formula.ur_referencia.label": "Reference RH",
  "model.erro_ur.label": "RH error of indication (E)",
  "certificate.section.0.title": "METHOD",
  "certificate.section.0.paragraph.0":
    "The reference RH is calculated from the dew point and the air temperature with the Magnus formula (WMO CIMO Annex 4.B): RH = 100·e_w(t_d)/e_w(t), with e_w(T) = 6.112·exp(17.62·T/(243.12+T)) hPa. The error of indication is E = indicated RH − reference RH. The formula over water is valid from −45 to 60 °C (WMO Annex 4.B); below 0 °C the set over ice applies, which is outside the scope of this method.",
  "certificate.section.1.title": "NOTATION",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Saturation vapor pressure over water (Magnus, WMO Annex 4.B, valid from −45 to 60 °C).",
  "certificate.section.1.item.1.term": "t_d",
  "certificate.section.1.item.1.definition": "Reference dew point.",
  "certificate.section.1.item.2.term": "E",
  "certificate.section.1.item.2.definition":
    "RH error of indication (indicated − reference).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Expanded uncertainty (U = k·u_c, k = 2).",
  "certificate.section.1.item.4.term": "k",
  "certificate.section.1.item.4.definition":
    "Coverage factor equal to 2 (all inputs are Type B, ν_eff = ∞; EA-4/02 §5.1, Appendix E, Table E.1).",
  "certificate.section.2.title": "MEASUREMENT UNCERTAINTY",
  "certificate.section.2.paragraph.0":
    "The combined standard uncertainty is propagated in accordance with EA-4/02 from the input uncertainties (indicated RH, temperature, dew point) through the exp() terms of the Magnus formula, combined with the approximation uncertainty of the formula itself (deviation limit modeled as a rectangular distribution).",
  "certificate.section.2.paragraph.1":
    "The expanded uncertainty is U = k·u_c with k = 2. Since all input quantities are Type B, the effective degrees of freedom are infinite (EA-4/02 Appendix E) and Table E.1 gives k = 2.00, a condition consistent with §5.1 (normal distribution and reliable uncertainty).",
  "certificate.section.3.item.0":
    "The results relate only to the calibrated instrument, at the time of calibration.",
  "certificate.section.3.item.1":
    "This certificate has no validity for legal metrology purposes.",
  "scenario.ponto_23C_orvalho12C.label":
    "Point: air 23 °C, dew point 12 °C, indicated 50.5 %RH (within the domain, −45…60 °C)",
  "scenario.envelope_90C.label":
    "Envelope (OUTSIDE THE DOMAIN −45…60 °C): air 90 °C, dew point 85 °C — numerical engine test only",
  "governance.summary":
    "Thermohygrometer calibration (relative humidity) by error of indication against a dew-point reference, using the Magnus formula for saturation vapor pressure (valid from −45 to 60 °C over water). The standard uncertainty is propagated through the exp() terms by the GUM engine (no hand-derived sensitivity coefficients) and includes an approximation term for the formula itself. The factor k = 2 is DECIDED: all inputs are Type B, so ν_eff = ∞ and Table E.1 of EA-4/02 gives k = 2.00. DRAFT pending metrological review.",
  "governance.measurand":
    "E = indicated RH − reference RH; RH_ref = 100·e_w(t_d)/e_w(t) by Magnus (WMO CIMO Annex 4.B, over water, −45 to 60 °C)",
  "governance.source.0.section":
    "Annex 4.B — saturation vapor pressure over water e_w(t) = 6.112·exp(17.62·t/(243.12 + t)) hPa, valid from −45 to 60 °C; RH = 100·e'_w(p,t_d)/e'_w(p,t)",
  "governance.source.0.title": "WMO No. 8 (CIMO Guide)",
  "governance.source.0.edition": "2018 ed. (Vol. I)",
  "governance.source.1.section":
    "official page of the guide (access to the volumes/chapters)",
  "governance.source.1.title": "WMO No. 8 (CIMO Guide) — program page",
  "governance.source.1.edition": "WMO/CIMO",
  "governance.source.2.section":
    "maximum relative error of 0.597 % of the 6.112/17.62/243.12 set over water (−40 to 50 °C) — source of the approximation term, NOT the WMO",
  "governance.source.2.title":
    "Alduchov & Eskridge (1996), J. Appl. Meteor. 35:601",
  "governance.source.2.edition": "Table III (SA90 set)",
  "governance.source.3.section":
    "k=2 for a normal and reliable distribution + Appendix E (Type B ⇒ ν=∞) + Table E.1 (ν=∞ ⇒ k=2.00)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "WMO No. 8 Annex 4.B",
  "governance.conformance.0.note":
    "Model: RH_ref = 100·e_w(t_d)/e_w(t) (actual vapor pressure at the reference dew point t_d over saturation at the air temperature t); E = RH_ind − RH_ref. The 6.112 hPa multiplier and the enhancement factor f(p) cancel out in the ratio.",
  "governance.conformance.1.ref": "WMO No. 8 Annex 4.B",
  "governance.conformance.1.note":
    "Domain of validity: the formula over water holds from −45 to 60 °C (pure phase). Below 0 °C there is a separate set over ice (6.112·exp(22.46·t/(272.62 + t)), from −65 to 0 °C), not modeled here.",
  "governance.conformance.2.ref": "Alduchov & Eskridge (1996) Table III",
  "governance.conformance.2.note":
    "The 6.112/17.62/243.12 set is Sonntag-1990 (SA90); its maximum relative error is 0.597 % over −40 to 50 °C (worst case near −35 °C). It is a deviation LIMIT, modeled as a rectangular half-width a = 0.597 % ⇒ u = a/√3 (ν = ∞) on the reference RH. This number does NOT appear in the WMO annex.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Appendix E + Table E.1",
  "governance.conformance.3.note":
    "Coverage factor DECIDED: since no input is Type A with few observations, EA-4/02 considers the estimate sufficiently reliable; as all of them are Type B, ν_eff = ∞ (Appendix E) and Table E.1 gives k = 2.00, consistent with the k = 2 that EA-4/02 allows for a normal and reliable distribution. Hence k is fixed at 2 in the model.",
  "governance.conformance.4.ref": "EA-4/02 M:2022",
  "governance.conformance.4.note":
    "The standard uncertainty is propagated from the inputs (indicated RH, temperature, dew point) through the exp() terms of the Magnus formula, combined with the approximation term; the expanded uncertainty is U = k·u_c (symbolic sensitivities, no hand-derived coefficients).",
  "governance.verificar.0.ref": "Alduchov & Eskridge (1996) Table III",
  "governance.verificar.0.item":
    "VALUE to confirm: the half-width of the Magnus approximation term (c_aprox). Default 0.597 % (maximum limit from −40 to 50 °C, SA90 set), rectangular ⇒ u = a/√3, ν = ∞. At typical points of use the deviation is smaller than this worst case — the metrologist may justify a smaller value. Attributed to Alduchov & Eskridge, NOT to the WMO.",
  "governance.verificar.1.ref": "WMO No. 8 Annex 4.B",
  "governance.verificar.1.item":
    "The Magnus coefficients (6.112 hPa, 17.62, 243.12 °C) match the over-water set of Annex 4.B EXACTLY — they must not be changed.",
  "governance.verificar.2.ref": "WMO No. 8 Annex 4.B",
  "governance.verificar.2.item":
    "Domain of validity: this method covers only the phase over water, from −45 to 60 °C. Below 0 °C the set over ice is used (out of scope). Keep the calibration points within −45 to 60 °C.",
  "governance.verificar.3.item":
    "The input standard uncertainties are provisional representative values (set them from the certificates of the chilled-mirror dew-point hygrometer / thermometer / resolution of the equipment).",
  "governance.verificar.4.ref": "EA-4/02 M:2022 Appendix E",
  "governance.verificar.4.item":
    "k = 2 is decided (all inputs Type B ⇒ ν_eff = ∞ ⇒ Table E.1 gives 2.00), not assumed. If a Type A term with few observations is ever added (e.g. a column of repeated readings), remove the fixed coverageFactor so that the engine derives k from Student's t (ν_eff).",
  "governance.verificar.5.item":
    "Assumption t_d ≈ t_water; no temperature gradient term between the sensor and the reference.",
  "governance.verificar.6.item":
    "Resolution and short-term instability of the equipment's reading.",
  "governance.verificar.7.item":
    "Standard uncertainty of the reference thermometer.",
  "governance.verificar.8.item":
    "Standard uncertainty of the reference chilled-mirror dew-point hygrometer.",
  "governance.verificar.9.item":
    "The procedureCode field uses a dash (—) as a placeholder; set the laboratory's procedure code in the certificate content.",
  "governance.omitted.0.appliesWhen": "temperature below 0 °C",
  "governance.omitted.0.ref": "WMO No. 8 Annex 4.B",
  "governance.omitted.0.component":
    "Magnus coefficients over ice (a different set of coefficients)",
  "governance.omitted.1.appliesWhen":
    "significant thermal gradient between the sensor and the reference",
  "governance.omitted.1.ref": "WMO No. 8 Annex 4.B",
  "governance.omitted.1.component":
    "Temperature gradient term (assumption t_d ≈ t_water)",
  "governance.workedExample.source":
    "Recomputed independently: packages/method-templates/reference/independent-reference.py (exact fractions and mpmath, no product code) from the example's formulas and inputs; the test checks every stated number against it",
};
