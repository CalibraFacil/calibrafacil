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
  "certificate.section.2.title": "MEASUREMENT UNCERTAINTY",
  "certificate.section.3.item.0":
    "The results relate only to the calibrated instrument, at the time of calibration.",
  "certificate.section.3.item.1":
    "This certificate has no validity for legal metrology purposes.",
  "scenario.envelope_agua_fria_5C.label":
    "Envelope: water at 5 °C (confirms no DOMAIN/EXPONENT error)",
  "governance.summary":
    "Gravimetric calibration of volumetric glassware (volumetric flask / pipette) at the reference temperature t0 = 20 °C. The measurement equation was read from the cited guide and checks out; the uncertainty is propagated by the GUM engine (no hand-derived sensitivity coefficients). DRAFT pending metrological review.",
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
  "governance.conformance.5.ref":
    "EA-4/02 and NIT-DICLA-021 (degrees of freedom of k)",
  "governance.conformance.5.note":
    "Declared rule for the degrees of freedom of the coverage factor: truncated. The t-distribution factor k is taken at the effective degrees of freedom truncated to the next lower integer, as EA-4/02 and NIT-DICLA-021 prescribe for reading their table of coverage factors and as the GUM allows; the certificate prints that integer. This method is written for laboratories accredited under EA or Cgcre rules; outside them, the GUM also allows the fractional rule, which the laboratory can declare in the method.",
  "governance.conformance.6.ref":
    "EA-4/02 and EURAMET cg-18 (dominant contribution)",
  "governance.conformance.6.note":
    "Declared choice when one rectangular, triangular or U-shaped contribution dominates (the others add up to at most 0.3 of it): that distribution's factor. The output is then distributed essentially as that contribution and the method of effective degrees of freedom does not apply; k is the distribution's factor for the declared probability (1.65 for a rectangular one at 95 %), and the certificate says which distribution it comes from. The engine identifies the dominant contribution; the review screen shows it. The method takes the distribution's factor only where the interval it gives covers the stated probability to within 0.5 percentage points (for a rectangular contribution at 95.45 %, where the others add up to at most 0.114 of it); elsewhere it keeps Student's factor, and the certificate says that the interval covers more than the stated probability.",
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
  "field.determinacoes.column.t_a.label": "Air temperature (t_A0)",
  "field.determinacoes.column.amplitude_t_w.label":
    "Largest temperature difference within the water (t_max − t_min)",
  "field.determinacoes.column.pureza_agua.label":
    "Bound of the density difference from water purity (ppm)",
  "field.determinacoes.column.u_evaporacao.label":
    "Standard uncertainty of evaporation (u(δV_evap))",
  "model.volume_v0.quantity.dt_w.label":
    "Inhomogeneity of the water temperature",
  "model.volume_v0.quantity.dt_s.label":
    "Temperature difference between the water and the instrument",
  "model.volume_v0.quantity.drho_w_form.label":
    "Water density formula (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Water purity",
  "model.volume_v0.quantity.dv_evap.label": "Evaporation",
  "scenario.balao_1000mL_cg19.label":
    "1000 mL flask (EURAMET cg-19 v4.1, Example 1)",
  "certificate.section.1.item.3.definition":
    "Expanded uncertainty U = k·u_c, with k derived from the effective degrees of freedom by Welch–Satterthwaite (Student's t, 95.45 %).",
  "certificate.section.2.paragraph.0":
    "The combined standard uncertainty is propagated in accordance with EA-4/02 from the uncertainties of the input quantities of EURAMET cg-19 equation (5): the weighings, the water temperature, the inhomogeneity of that temperature and its difference from the instrument's (cg-19 §6.3.2), the water density with the uncertainty of the Tanaka formula and that of the water purity (§6.3.3), the air density with that of the CIPM formula (§6.3.4), the density of the reference weights, the expansion coefficient, and the terms for meniscus reading (§6.3.7.1), evaporation (§6.3.8) and repeatability (§6.3.9).",
  "certificate.section.2.paragraph.1":
    "The coverage factor k is not fixed at 2: the effective degrees of freedom are estimated with the Welch–Satterthwaite formula (cg-19 §6.7 Eq. 28 / EA-4/02 Appendix E) and the Student's t factor k for 95.45 % is derived from them; the repeatability term, with finite degrees of freedom (ν = n − 1), makes ν_eff finite (cf. cg-19 §7.1.5).",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W(t_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep (ISO 4787 / cg-19 Eq. 5 and Eq. 16)",
  "governance.conformance.4.note":
    "Coverage factor k NOT fixed at 2: ν_eff estimated by Welch–Satterthwaite and the Student's t factor k for 95.45 % derived by the engine, as in the EA-4/02 table of coverage factors and in the cg-19 example. The ΔV_rep term, with finite ν, makes ν_eff finite → k > 2 (in the cg-19 example: ν_eff = 19 → k = 2.14).",
  "governance.conformance.7.ref": "cg-19 (terms of equation 5)",
  "governance.conformance.7.note":
    "cg-19 equation 5 carries terms the model includes: δt_W, the inhomogeneity of the water temperature, rectangular with half-width (t_max − t_min)/2; δt_s, the difference between the water and instrument temperatures, rectangular with half-width |t_A0 − t_W|/8 (the guide's conservative approach); δρ_W,form, the uncertainty of the Tanaka formula, 4.5 × 10⁻⁷ g/mL, which the guide says must be added; δρ_W, the water purity, rectangular with the ppm bound the laboratory declares (from a few ppm for pure water of controlled composition to 20 ppm); ΔV_evap, evaporation. The uncertainty of the CIPM air density formula (2.4 × 10⁻⁴ relative) is already inside u(ρ_A), as in the guide's equation 12.",
  "governance.conformance.8.ref": "cg-19 (Example 1)",
  "governance.conformance.8.note":
    "The 1000 mL flask example is reproduced in the printed digits of u (0.017 mL), ν_eff (19) and U (0.036 mL). Two differences have their cause in the guide itself: the volume comes out 999.622 mL, not 999.628 mL, because the Tanaka water density at 19.11 °C is 0.998386 g/mL and the printed volume implies 0.998381 g/mL without saying why; and k comes out 2.14, not 2.15, because the engine takes k at ν = 19, the integer just below ν_eff, while the guide reads the ν = 18 row of the table. The temperature uncertainty enters once, through the Tanaka formula and the expansion term; the guide adds u(ρ_W,t) = 1.24 × 10⁻⁶ g/mL where its equation 10 gives 8.86 × 10⁻⁷ g/mL with its own u(t_W) = 0.0045 °C.",
  "governance.verificar.8.ref": "cg-19 (temperature, purity and evaporation)",
  "governance.verificar.8.item":
    "Enter for each determination the air temperature (for the difference between the water and the instrument), the largest temperature difference measured within the water, the water purity bound in ppm and the standard uncertainty of evaporation (zero when weighing follows the meniscus setting or the instrument is stoppered).",
  "governance.omitted.1.ref": "cg-19 (correlation between the weighings)",
  "governance.omitted.1.component":
    "the correlation r(I_L, I_E) between the weighings of the full and the empty vessel, which the guide calls weak and possibly negligible without giving it a value",
  "governance.omitted.1.appliesWhen":
    "when the laboratory has estimated it: declare it as a correlation between I_L and I_E in the model",
  "governance.omitted.2.ref": "cg-19 (mass)",
  "governance.omitted.2.component":
    "δm, influences on the mass that u(I_L) and u(I_E) do not cover, for which the guide gives no value",
  "governance.omitted.2.appliesWhen": "when the laboratory identifies them",
  "governance.workedExample.source":
    "Recomputed independently: packages/method-templates/reference/independent-reference.py (exact fractions and mpmath, no product code) from the example's formulas and inputs; the test checks every stated number against it; k from Student's t-distribution at 95.45 % with the Welch–Satterthwaite ν_eff truncated to the next lower integer",
};
