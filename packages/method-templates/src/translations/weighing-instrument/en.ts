import type { TemplateTranslation } from "../../types";

export const en: TemplateTranslation = {
  name: "Calibration of a non-automatic weighing instrument (NAWI) by error of indication",
  description:
    "Calibration of non-automatic weighing instruments (electronic balances) by error of indication E = indication − m_ref (conventional mass of the reference weights), following EURAMET cg-18. Uncertainty combining repeatability (Type A), rounding error at zero and at load, eccentricity, uncertainty of the reference weights, air buoyancy and drift, summed in quadrature; coverage factor k from Welch–Satterthwaite and Student's t at 95.45% (Appendix B3). Convection deferred ({{verify}}). Draft pending metrological review.",
  "field.pontos_pesagem.label": "Weighing calibration points",
  "field.pontos_pesagem.column.carga_nominal.label":
    "Nominal load of the point",
  "field.pontos_pesagem.column.m_ref.label":
    "Conventional mass of the reference weights (m_ref)",
  "field.pontos_pesagem.column.indicacao.label":
    "Indication in the error of indication test (I)",
  "field.pontos_pesagem.column.incerteza_padrao.label":
    "Expanded uncertainty of the reference weights (U)",
  "field.pontos_pesagem.column.k_referencia.label":
    "Coverage factor k from the standard's certificate",
  "field.pontos_pesagem.column.resolucao.label":
    "Resolution / scale interval (d)",
  "field.pontos_pesagem.column.u_empuxo.label":
    "Air buoyancy uncertainty (u(δm_B))",
  "field.pontos_pesagem.column.deriva.label":
    "Drift limit of the reference weights (D)",
  "model.erro_indicacao.label": "Error of indication (E)",
  "curveFit.aproximacao_erro.label":
    "Error of indication approximated by a straight line through zero (E_appr)",
  "model.erro_indicacao.quantity.I.label": "Indication in the error test",
  "model.erro_indicacao.quantity.m_ref.label":
    "Conventional mass of the standards",
  "model.erro_indicacao.quantity.dI_dig0.label": "Rounding at zero",
  "model.erro_indicacao.quantity.dI_digL.label": "Rounding under load",
  "model.erro_indicacao.quantity.dI_rep.label":
    "Repeatability of one indication",
  "model.erro_indicacao.quantity.dI_ecc.label": "Eccentricity",
  "model.erro_indicacao.quantity.dm_B.label": "Air buoyancy",
  "model.erro_indicacao.quantity.dm_D.label": "Drift of the standards",
  "certificate.section.0.title": "METHOD",
  "certificate.section.0.paragraph.0":
    "The calibration is performed by comparing the conventional mass of the reference weights with the indication of the instrument. The error of indication is E = indication − m_ref (EURAMET cg-18 §7.1-1).",
  "certificate.section.1.title": "NOTATION",
  "certificate.section.1.item.0.term": "m_ref",
  "certificate.section.1.item.0.definition":
    "Conventional mass of the reference weights.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Error of indication (indication − m_ref).",
  "certificate.section.1.item.2.term": "d",
  "certificate.section.1.item.2.definition": "Resolution / scale interval.",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Expanded uncertainty (U = k·u_c).",
  "certificate.section.2.title": "MEASUREMENT UNCERTAINTY",
  "certificate.section.2.paragraph.0":
    "The combined standard uncertainty was determined in accordance with EA-4/02 / cg-18 §7.1.3, combining in quadrature the repeatability (Type A), the rounding error at zero and at load, the eccentricity, the uncertainty of the reference weights, air buoyancy and drift.",
  "certificate.section.2.paragraph.1":
    "The expanded uncertainty is U = k·u_c, with the coverage factor k determined from the effective degrees of freedom (Welch–Satterthwaite) and Student's t-distribution for a coverage probability of approximately 95.45% (cg-18 Appendix B3). k tends to 2 when the Type B contributions dominate and increases (e.g. ~2.87 at no load) when repeatability dominates. Where a rectangular contribution dominates (the others add up to at most 0.3 of it), k is the factor of the rectangular distribution, 1.65 for 95 % (EA-4/02 §S9.14). The method takes the distribution's factor only where the interval it gives covers the stated probability to within 0.5 percentage points (for a rectangular contribution at 95.45 %, where the others add up to at most 0.114 of it); elsewhere it keeps Student's factor, and the certificate says that the interval covers more than the stated probability.",
  "certificate.section.2.paragraph.2":
    "{{verify}} The convection contribution (§7.1.2.4) is not included (relevant for class F1 or better).",
  "certificate.section.3.item.0":
    "The results relate only to the calibrated instrument, at the time of calibration.",
  "certificate.section.3.item.1":
    "This certificate has no validity for legal metrology purposes.",
  "scenario.ponto_100g_h1.label":
    "100 g point (cg-18 Appendix H1, class E2, option 1)",
  "scenario.aproximacao_h1.label":
    "Four loads and the approximation of the error by a straight line through zero (cg-18 Appendix H1, buoyancy from the temperature variation, H1.4/A)",
  "governance.summary":
    "Generic mass template based on a guide (EURAMET cg-18): calibration of a balance/NAWI by error of indication, with the uncertainty budget validated against the guide's H1 example. Draft pending metrological review.",
  "governance.measurand": "E = indication − m_ref (cg-18)",
  "governance.source.0.title": "EURAMET cg-18",
  "governance.source.0.edition": "v4.0",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.source.2.section": "Table 2",
  "governance.source.2.title": "UKAS LAB 14",
  "governance.source.2.edition": "ed.8 (Dec 2025)",
  "governance.conformance.0.ref": "cg-18 (error of indication)",
  "governance.conformance.0.note":
    "E = I − m_ref, where I is the indication from the ERROR OF INDICATION TEST (net reading, load minus no load) and m_ref is the conventional mass of the reference weights. The repeatability standard deviation s comes from a SEPARATE test with ≥5 loadings — kept distinct here.",
  "governance.conformance.1.ref": "cg-18 (uncertainty of the indication)",
  "governance.conformance.1.note":
    "u²(I) = d₀²/12 + d_L²/12 + u²(δI_rep) + u²(δI_ecc): rounding error of the zero AND load readings (each rectangular, d/(2√3)), repeatability (Type A, s) and eccentricity. At a point with no weight (a reference mass of zero) the indication is the zero itself: only the rounding at zero and the repeatability contribute, as in the guide's example, and the rounding under load does not enter.",
  "governance.conformance.2.ref": "cg-18 (uncertainty of the reference mass)",
  "governance.conformance.2.note":
    "u²(m_ref) = u²(δm_c) + u²(δm_B) + u²(δm_D) [+ u²(δm_conv)]: certified value U/k, air buoyancy and drift.",
  "governance.conformance.3.ref": "cg-18 (combined standard uncertainty)",
  "governance.conformance.3.note":
    "Combined in quadrature (RSS), uncorrelated inputs.",
  "governance.conformance.4.ref":
    "EA-4/02 and NIT-DICLA-021 (degrees of freedom of k)",
  "governance.conformance.4.note":
    "Declared rule for the degrees of freedom of the coverage factor: truncated. The t-distribution factor k is taken at the effective degrees of freedom truncated to the next lower integer, as EA-4/02 and NIT-DICLA-021 prescribe for reading their table of coverage factors and as the GUM allows; the certificate prints that integer. This method is written for laboratories accredited under EA or Cgcre rules; outside them, the GUM also allows the fractional rule, which the laboratory can declare in the method.",
  "governance.conformance.5.ref":
    "EA-4/02 and EURAMET cg-18 (dominant contribution)",
  "governance.conformance.5.note":
    "Declared choice when one rectangular, triangular or U-shaped contribution dominates (the others add up to at most 0.3 of it): that distribution's factor. The output is then distributed essentially as that contribution and the method of effective degrees of freedom does not apply; k is the distribution's factor for the declared probability (1.65 for a rectangular one at 95 %), and the certificate says which distribution it comes from. The engine identifies the dominant contribution; the review screen shows it. The method takes the distribution's factor only where the interval it gives covers the stated probability to within 0.5 percentage points (for a rectangular contribution at 95.45 %, where the others add up to at most 0.114 of it); elsewhere it keeps Student's factor, and the certificate says that the interval covers more than the stated probability.",
  "governance.verificar.0.item":
    "Air buoyancy u(δm_B) enters as a standard uncertainty (u_empuxo); calculate it with the air buoyancy equations of cg-18, from the air density, or from the mpe of the weight class. For E2/E1 weights air buoyancy usually DOMINATES the budget — do not use 0. The drift limit D of the weights (deriva: D = k_D·U with k_D from 1 to 3, or the maximum permissible error of the class when there is no history, per cg-18) enters as rectangular, u(δm_D) = D/√3; it is filled in automatically from the selected reference standard when the standard states a drift limit (editable); check it against the certificate. This template takes buoyancy as a standard uncertainty with a normal distribution; the mass-balance method takes it as rectangular with a given half-width. With buoyancy dominant, k here follows Student (about 2.00) and there may be the rectangular factor 1.65, which gives a U about 17 % smaller for the same budget (in the guide's 150 g example: 0.00221 g against 0.00267 g).",
  "governance.verificar.1.item":
    "Convection depends on the situation — relevant for class F1 or better and dependent on acclimatization; add u(δm_conv)=Δm_conv/√3 where it applies.",
  "governance.verificar.2.item":
    "The repeatability divisor is s (single indication in the error of indication test); use s/√N only if the reported indication is the mean of N readings. Here indicacao is a single reading, so s is used.",
  "governance.verificar.3.item":
    "The conventional mass m_ref, the expanded uncertainty U and the coverage factor k of the standard weight are filled in automatically from the selected reference standard (editable); check them against the standard's certificate before issuing (cg-18: u(δm_c) = U/k; k=2 on most certificates). For a load made up of several weights, sum the δm_c of each weight ARITHMETICALLY (correlated), not in quadrature (cg-18; UKAS LAB 14) — the arithmetic sum ≥ the quadrature sum, so it is the CONSERVATIVE treatment.",
  "governance.verificar.4.item":
    "CONFIRMED (audit against cg-18 Appendix B3 + EA-4/02 Table E.1): the coverage factor k is CALCULATED (ν_eff by Welch–Satterthwaite + two-tailed Student's t at 95.45%) and reproduces the guide's H1 table (ν_eff≈15538, k=2.00 at the 100 g point). The coverage formulas were kept unchanged. ν_rep = n−1 = 4 holds for exactly 5 repeatability readings; Type B terms with ν=∞.",
  "governance.omitted.0.appliesWhen":
    "class F1 or better; dependent on acclimatization",
  "governance.omitted.0.ref": "cg-18 (convection)",
  "governance.omitted.0.component": "Convection u(δm_conv) = Δm_conv/√3",
  "governance.omitted.1.appliesWhen":
    "multi-interval / multiple range instrument (d varies with the load)",
  "governance.omitted.1.ref": "cg-18 (scale interval)",
  "governance.omitted.1.component":
    "Single scale interval: the template uses one d (resolucao column) both at zero (d₀) and at load (d_L), that is, it assumes d₀ = d_L. On a multi-interval instrument d_I varies with the load (cg-18 note on multi-interval instruments) — enter the d of the interval of each point.",
  "governance.workedExample.source":
    "EURAMET cg-18 v4.0, Appendix H1/A, option 1, load of 99.9999 g; the digits the guide prints (error, contributions, u(E), ν(eff), k and U(E)) and the other stated numbers are checked against the independent reference packages/method-templates/reference/independent-reference.py",
  "field.repetibilidade.label": "Repeatability test",
  "field.repetibilidade.column.carga.label": "Test load",
  "field.repetibilidade.column.leitura_1.label": "Reading 1",
  "field.repetibilidade.column.leitura_2.label": "Reading 2",
  "field.repetibilidade.column.leitura_3.label": "Reading 3",
  "field.repetibilidade.column.leitura_4.label": "Reading 4",
  "field.repetibilidade.column.leitura_5.label": "Reading 5",
  "field.excentricidade.label": "Eccentricity test",
  "field.excentricidade.column.posicao.label": "Load position",
  "field.excentricidade.column.indicacao.label":
    "Indication at the position (I_Li)",
  "field.indicacao_centro.label":
    "Indication with the load at the centre (I_L1)",
  "field.carga_excentricidade.label": "Eccentricity test load (L_ecc)",
  "formula.media_repetibilidade.label": "Mean of the repeatability test",
  "formula.variancia.label": "Variance of one indication (s²)",
  "formula.desvio_padrao.label": "Standard deviation of one indication (s)",
  "formula.maior_variancia.label":
    "Largest variance of the repeatability test (s²)",
  "formula.diferenca_excentricidade.label":
    "Difference from the indication at the centre (ΔI_ecc)",
  "formula.diferenca_excentricidade_abs.label":
    "Absolute difference from the indication at the centre",
  "formula.maior_diferenca_excentricidade.label":
    "Largest eccentricity difference (|ΔI_ecc|max)",
  "certificate.section.2.paragraph.3":
    "The repeatability standard deviation stated relates to a single indication, and the largest of them enters the uncertainty of each point (EURAMET cg-18 §7.1.1.3, §8.3). Eccentricity is stated as the difference ΔI_ecc between the indication at each position and the indication with the load at the centre, and as the largest of them, which enters the uncertainty in proportion to the load (cg-18 §6.3, §7.1.1.4; DOQ-CGCRE-097 10.4.1).",
  "governance.omitted.2.ref": "cg-18 (uncertainty in use)",
  "governance.omitted.2.component":
    'Uncertainty of a weighing result in use: it is not a calibration result. cg-18 allows it as information attached to the certificate "without becoming a part of it", and it depends on conditions of use the calibration does not measure (temperature variation at the site, buoyancy of the objects weighed, the interval between adjustments, the mode of operation).',
  "governance.omitted.2.appliesWhen":
    "when the customer asks for the uncertainty in use; compute it with the conditions of use they declare",
};
