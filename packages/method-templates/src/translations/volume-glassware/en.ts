import type { TemplateTranslation } from "../../types";

export const en: TemplateTranslation = {
  name: "Gravimetric volume calibration (glassware)",
  description:
    "Gravimetric calibration of volumetric glassware (flasks, pipettes, burettes) at 20 °C: the vessel is weighed empty and filled with water; the mass of water is converted to volume with the ISO 4787 / EURAMET cg-19 equation Eq. (1), with the water density from the Tanaka formula (Eq. 2). The uncertainty is propagated by the GUM engine from the input uncertainties (EA-4/02 / cg-19). Draft pending metrological review.",
  "field.determinacoes.label": "Gravimetric determinations",
  "field.determinacoes.column.volume_nominal.label":
    "Nominal volume of the glassware",
  "field.determinacoes.column.I_L.label": "Weighing of the filled vessel (I_L)",
  "field.determinacoes.column.I_E.label": "Weighing of the empty vessel (I_E)",
  "field.determinacoes.column.t_w.label": "Water temperature (t_w)",
  "field.determinacoes.column.rho_a.label": "Air density (ρ_A)",
  "field.determinacoes.column.rho_b.label":
    "Density of the reference weights (ρ_B)",
  "field.determinacoes.column.gamma.label":
    "Cubic thermal expansion coeff. of the material (γ)",
  "model.volume_v0.label": "Volume at 20 °C (V₀)",
  "certificate.section.0.title": "METHOD",
  "certificate.section.0.paragraph.0":
    "Gravimetric method (EURAMET cg-19 §6.1 Eq. 5 / §6.4 Eq. 16 / ISO 4787): the mass of water contained/delivered is converted to volume at 20 °C, with the water density from the Tanaka formula (Eq. 2) and the density of the reference weights (ρ_B) as an input quantity. The model adds auxiliary terms with zero expected value for the meniscus reading (ΔV_men) and for repeatability (ΔV_rep).",
  "certificate.section.1.title": "NOTATION",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volume at the reference temperature of 20 °C.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Water density (Tanaka, cg-19 Eq. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Density of the reference weights (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Expanded uncertainty U = k·u_c, with k derived from the effective degrees of freedom by Welch–Satterthwaite (Student's t, 95 %).",
  "certificate.section.2.title": "MEASUREMENT UNCERTAINTY",
  "certificate.section.2.paragraph.0":
    "The combined standard uncertainty is propagated in accordance with EA-4/02 from the uncertainties of the input quantities (mass, temperature, air density, density of the reference weights, expansion coefficient), plus the auxiliary terms for meniscus reading (cg-19 §6.3.7.1) and repeatability (cg-19 §6.3.9).",
  "certificate.section.2.paragraph.1":
    "The coverage factor k is not fixed at 2: the effective degrees of freedom are estimated with the Welch–Satterthwaite formula (cg-19 §6.7 Eq. 28 / EA-4/02 Appendix E) and the Student's t factor k for 95 % is derived from them; the repeatability term, with finite degrees of freedom (ν = n − 1), makes ν_eff finite (cf. cg-19 §7.1.5).",
  "certificate.section.3.item.0":
    "The results relate only to the calibrated instrument, at the time of calibration.",
  "certificate.section.3.item.1":
    "This certificate has no validity for legal metrology purposes.",
  "scenario.balao_100mL_20C.label": "Flask ~100 mL at 20 °C",
  "scenario.envelope_agua_fria_5C.label":
    "Envelope: water at 5 °C (confirms no DOMAIN/EXPONENT error)",
  "governance.summary":
    "Gravimetric calibration of volumetric glassware (volumetric flask / pipette) at the reference temperature t0 = 20 °C. The measurement equation was read from the cited guide and checks out; the uncertainty is propagated by the GUM engine (no hand-derived sensitivity coefficients). DRAFT pending metrological review.",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t − t0)] + ΔV_men + ΔV_rep (ISO 4787 / cg-19 Eq. 5 and Eq. 16)",
  "governance.source.0.title": "EURAMET cg-19",
  "governance.source.0.edition": "v4.1 (12/2025)",
  "governance.source.1.section":
    "source of the volume equation, referenced by cg-19",
  "governance.source.1.title": "ISO 4787",
  "governance.source.1.edition": "2010",
  "governance.source.2.section":
    "Appendix E (E.1 Welch–Satterthwaite + Table E.1)",
  "governance.source.2.title": "EA-4/02",
  "governance.source.2.edition": "M:2022",
  "governance.conformance.0.ref": "cg-19 Eq. (5) and Eq. (16)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_rep, where Δm = I_L − I_E, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). The ΔV terms have zero expected value: they carry only a standard uncertainty and their own degrees of freedom.",
  "governance.conformance.1.ref": "cg-19 Eq. (2)",
  "governance.conformance.1.note":
    "Water density ρ_W from the Tanaka formula with coefficients a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL (literal transcription from p.6). Embedded in the V0 expression so that the temperature uncertainty propagates through ρ_W and through the γ term (correctly correlated).",
  "governance.conformance.2.ref": "cg-19 (density of the weights)",
  "governance.conformance.2.note":
    "ρ_B (density of the reference weights) promoted to an input quantity, taken from the certificate of the weight set or from the OIML R 111-1 class (cg-19 default = 8.0 g/mL); t0 = 20 °C.",
  "governance.conformance.3.ref": "cg-19 (repeatability and meniscus)",
  "governance.conformance.3.note":
    "ΔV_rep (repeatability, Type A, u = s(V0)/√n, ν = n − 1) and ΔV_men (meniscus reading, Type B, ν = ∞). The cg-19 example and ISO 4787 use n = 10 fillings → ν = 9.",
  "governance.conformance.4.ref": "cg-19 Eq. (28) / EA-4/02 Appendix E",
  "governance.conformance.4.note":
    "Coverage factor k NOT fixed at 2: ν_eff estimated by Welch–Satterthwaite and the Student's t factor k for 95 % derived by the engine. The ΔV_rep term, with finite ν, makes ν_eff finite → k > 1.96 (cf. the cg-19 example: ν_eff = 19 → k ≈ 2.15).",
  "governance.conformance.5.ref":
    "EA-4/02 and NIT-DICLA-021 (degrees of freedom of k)",
  "governance.conformance.5.note":
    "Declared rule for the degrees of freedom of the coverage factor: truncated. The t-distribution factor k is taken at the effective degrees of freedom truncated to the next lower integer, as EA-4/02 and NIT-DICLA-021 prescribe for reading their table of coverage factors and as the GUM allows; the certificate prints that integer. This method is written for laboratories accredited under EA or Cgcre rules; outside them, the GUM also allows the fractional rule, which the laboratory can declare in the method.",
  "governance.conformance.6.ref":
    "EA-4/02 and EURAMET cg-18 (dominant contribution)",
  "governance.conformance.6.note":
    "Declared choice when one rectangular, triangular or U-shaped contribution dominates (the others add up to at most 0.3 of it): that distribution's factor. The output is then distributed essentially as that contribution and the method of effective degrees of freedom does not apply; k is the distribution's factor for the declared probability (1.65 for a rectangular one at 95 %), and the certificate says which distribution it comes from. The engine identifies the dominant contribution; the review screen shows it.",
  "governance.verificar.0.ref": "cg-19 / CIPM (input uncertainties)",
  "governance.verificar.0.item":
    "The input STANDARD UNCERTAINTIES are REPRESENTATIVE values, taken from the worked example of cg-19 v4.1 (Table 2). The metrologist must replace them with those from the laboratory's own certificates (balance, thermometer, weight set, air density) and with the laboratory's repeatability series.",
  "governance.verificar.1.ref": "cg-19 (air density)",
  "governance.verificar.1.item":
    "ρ_A is taken as an input; cg-19 derives it from the ambient T/P/RH (CIPM). Entered directly in this version.",
  "governance.verificar.2.ref": "cg-19 (density of the weights)",
  "governance.verificar.2.item":
    "ρ_B (density of the reference weights) comes from the certificate of the weight set or from the OIML R 111-1 class; the default of 8.0 g/mL is only representative.",
  "governance.verificar.3.ref": "cg-19 / ISO 4787 (repeatability)",
  "governance.verificar.3.item":
    "ΔV_rep (repeatability): provisional magnitude; the laboratory sets u = s(V0)/√n from its own series. The degrees of freedom ν = n − 1 (n = 10 fillings → ν = 9) are what make ν_eff finite and lead the engine to derive k > 1.96.",
  "governance.verificar.4.ref": "cg-19 (meniscus)",
  "governance.verificar.4.item":
    "ΔV_men (meniscus reading): provisional magnitude, rectangular (divisor √3) or triangular (divisor √6) distribution depending on the optical setup; the laboratory enters the standard uncertainty already reduced.",
  "governance.verificar.5.item":
    "The equipment type slug is 'pipeta' — it also covers volumetric flasks / burettes.",
  "governance.verificar.6.ref": "cg-19 (cubic expansion)",
  "governance.verificar.6.item":
    "Cubic thermal expansion coefficient = 3 × linear (cg-19, note).",
  "governance.verificar.7.ref": "cg-19 (correlations)",
  "governance.verificar.7.item":
    "No correlations modeled between the input quantities (e.g. water density/temperature handled by the embedded ρ_W(t_w)).",
  "governance.omitted.0.appliesWhen":
    "piston-operated instruments or significant handling variability",
  "governance.omitted.0.ref": "cg-19 (handling)",
  "governance.omitted.0.component":
    "handling of the instrument (piston-operated pipettes)",
  "governance.omitted.1.appliesWhen":
    "prolonged exposure or a balance without protection",
  "governance.omitted.1.ref": "cg-19 (evaporation)",
  "governance.omitted.1.component": "evaporation",
  "governance.workedExample.source":
    "Recomputed independently: packages/method-templates/reference/independent-reference.py (exact fractions and mpmath, no product code) from the example's formulas and inputs; the test checks every stated number against it; k from Student's t-distribution at 95 % with the Welch–Satterthwaite ν_eff truncated to the next lower integer",
};
