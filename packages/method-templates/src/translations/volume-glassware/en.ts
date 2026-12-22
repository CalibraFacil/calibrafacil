import type { TemplateTranslation } from "../../types";

export const en: TemplateTranslation = {
  name: "Gravimetric volume calibration (glassware)",
  description:
    "Gravimetric calibration of one-mark volumetric glassware (flasks, pipettes) at 20 °C: at each fill the vessel is weighed empty and filled with water, and the water mass is converted into volume with the equation of ISO 4787 / EURAMET cg-19 Eq. (1), the water density from the Tanaka formula (Eq. 2). The result is the mean of the fills, with the repeatability s(V₀)/√n of the fills themselves; the uncertainties of the balance, the thermometer, the meniscus, the air and weight densities and the expansion coefficient are data of the calibration. The uncertainty is propagated by the GUM engine (EA-4/02 / cg-19). Draft pending metrological review.",
  "field.ponto.label": "Calibrated volume",
  "field.ponto.column.volume_nominal.label": "Nominal volume of the glassware",
  "field.determinacoes.label": "Fills (at least two)",
  "field.determinacoes.column.I_L.label": "Weighing of the filled vessel (I_L)",
  "field.determinacoes.column.I_E.label": "Weighing of the empty vessel (I_E)",
  "field.determinacoes.column.t_w.label": "Water temperature (t_w)",
  "field.t_a.label": "Air temperature (t_A0)",
  "field.amplitude_t_w.label":
    "Largest temperature difference within the water (t_max − t_min)",
  "field.pureza_agua.label":
    "Bound of the density difference from water purity (ppm)",
  "field.u_evaporacao.label":
    "Standard uncertainty of evaporation (u(δV_evap))",
  "field.rho_a.label": "Air density (ρ_A)",
  "field.rho_b.label": "Density of the reference weights (ρ_B)",
  "field.gamma.label": "Cubic thermal expansion coeff. of the material (γ)",
  "field.u_balanca.label":
    "Standard uncertainty of one weighing (calibration and resolution of the balance)",
  "field.u_termometro.label":
    "Standard uncertainty of the water temperature (calibration and resolution of the thermometer)",
  "field.u_rho_a.label": "Standard uncertainty of the air density (u(ρ_A))",
  "field.u_rho_b.label":
    "Standard uncertainty of the weights' density (u(ρ_B))",
  "field.gamma_semiamplitude.label":
    "Half-width of the expansion coefficient (rectangular)",
  "field.menisco_semiamplitude.label":
    "Half-width of this instrument's meniscus setting (rectangular)",
  "formula.volume_enchimento.label": "Volume at 20 °C of each fill",
  "formula.media_I_L.label": "Mean of the full-vessel weighings",
  "formula.media_I_E.label": "Mean of the empty-vessel weighings",
  "formula.media_t_w.label": "Mean water temperature",
  "formula.desvio_v0.label": "Standard deviation of the fills' volumes (s(V₀))",
  "formula.n_enchimentos.label": "Number of fills (n)",
  "model.volume_v0.label": "Volume at 20 °C (V₀), mean of the fills",
  "model.volume_v0.quantity.I_L.label": "Mean of the full-vessel weighings",
  "model.volume_v0.quantity.I_E.label": "Mean of the empty-vessel weighings",
  "model.volume_v0.quantity.t_w.label": "Mean water temperature",
  "model.volume_v0.quantity.dt_w.label":
    "Inhomogeneity of the water temperature",
  "model.volume_v0.quantity.dt_s.label":
    "Temperature difference between the water and the instrument",
  "model.volume_v0.quantity.drho_w_form.label":
    "Water density formula (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Water purity",
  "model.volume_v0.quantity.rho_a.label": "Air density",
  "model.volume_v0.quantity.rho_b.label": "Density of the reference weights",
  "model.volume_v0.quantity.gamma.label": "Cubic expansion coefficient",
  "model.volume_v0.quantity.dv_men.label": "Meniscus setting",
  "model.volume_v0.quantity.dv_evap.label": "Evaporation",
  "model.volume_v0.quantity.dv_rep.label":
    "Repeatability of the mean of the fills",
  "certificate.section.0.title": "METHOD",
  "certificate.section.0.paragraph.0":
    "Gravimetric method (EURAMET cg-19 §6.1 Eq. 5 / §6.4 Eq. 16 / ISO 4787): at each fill, the mass of water contained or delivered is converted into volume at 20 °C, with the water density from the Tanaka formula (Eq. 2). The volume stated is the mean of the n fills; the standard deviation s(V₀) of the fills' volumes and n are stated with it (cg-19 §6.3.9, Note 1).",
  "certificate.section.1.title": "NOTATION",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volume at the reference temperature of 20 °C, mean of the fills.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Water density (Tanaka, cg-19 Eq. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Density of the reference weights (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Expanded uncertainty U = k·u_c, with k derived from the effective degrees of freedom by Welch–Satterthwaite (Student's t, 95.45 %).",
  "certificate.section.2.title": "MEASUREMENT UNCERTAINTY",
  "certificate.section.2.paragraph.0":
    "The combined standard uncertainty is propagated following EA-4/02 from the uncertainties of the input quantities of equation (5) of EURAMET cg-19, each that of the calibration itself: the weighings (balance), the water temperature (thermometer), the inhomogeneity of that temperature and its difference from the instrument's (cg-19 §6.3.2), the water density with the uncertainty of the Tanaka formula and of the water purity (§6.3.3), the air density (§6.3.4), the density of the reference weights, the expansion coefficient, the meniscus setting of this instrument (§6.3.7.1), evaporation (§6.3.8) and the repeatability of the mean of the fills, u(δV_rep) = s(V₀)/√n (§6.3.9, Eq. 15).",
  "certificate.section.2.paragraph.1":
    "The coverage factor k is not fixed at 2: the effective degrees of freedom are estimated by the Welch–Satterthwaite formula (cg-19 §6.7 Eq. 28 / EA-4/02 Appendix E), with ν = n − 1 for the repeatability, and the Student-t k for 95.45 % is derived from them; with few fills, k is well above 2.",
  "certificate.section.3.item.0":
    "The results relate only to the calibrated instrument, at the time of calibration.",
  "certificate.section.3.item.1":
    "This certificate has no validity for legal metrology purposes.",
  "scenario.pipeta_10mL_tres_enchimentos.label":
    "10 mL volumetric pipette, class A, three fills, 0.1 mg balance",
  "scenario.envelope_agua_fria_5C.label":
    "Envelope: water at 5 °C (confirms no DOMAIN/EXPONENT error)",
  "governance.summary":
    "Gravimetric calibration of one-mark volumetric glassware (volumetric flask / pipette) at the reference temperature t0 = 20 °C. The result is the mean of the fills, as in cg-19, with the repeatability of the fills themselves; the uncertainty is propagated by the GUM engine (no hand-derived sensitivity coefficients). DRAFT pending metrological review.",
  "governance.measurand":
    "V0 = (Ī_L − Ī_E)·[1/(ρ_W(t̄_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t̄_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep, with the means of the n fills (ISO 4787 / cg-19 Eq. 5 and Eq. 16)",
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
  "governance.conformance.0.ref": "cg-19 (volume equation)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_evap + ΔV_rep, where Δm is the mean of I_L − I_E over the fills, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). The ΔV terms have zero expected value: they carry only a standard uncertainty and their own degrees of freedom.",
  "governance.conformance.1.ref": "cg-19 (water density)",
  "governance.conformance.1.note":
    "Water density ρ_W from the Tanaka formula with coefficients a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL. Embedded in the V0 expression so that the temperature uncertainty propagates through ρ_W and through the γ term; the uncertainty of the formula itself, 4.5 × 10⁻⁷ g/mL, is the guide's and does not depend on the laboratory.",
  "governance.conformance.2.ref": "cg-19 (repeatability)",
  "governance.conformance.2.note":
    "The volume stated is the mean of the table's n fills, and u(δV_rep) = s(V₀)/√n comes from the volumes of the fills themselves, with ν = n − 1; the table asks for at least two. The certificate states s(V₀) and n, so that someone who makes a single measurement takes s(V₀) and not s(V₀)/√n. A laboratory with a pooled repeatability from its history can declare it in the method and use it in place of s(V₀).",
  "governance.conformance.3.ref": "cg-19 (meniscus)",
  "governance.conformance.3.note":
    "The meniscus setting depends on the instrument: with a scale, the half-width is half the resolution of the scale; with one mark, u = u_p·E, the uncertainty in positioning the lowest point of the meniscus times the area of the section where it sits, entered as a rectangular half-width √3·u. The guide's example (1000 mL flask) uses 0.015 mL; a 10 mL pipette with a 3.5 mm stem and u_p = 0.05 mm gives about 0.0008 mL.",
  "governance.conformance.4.ref":
    "EA-4/02 and NIT-DICLA-021 (degrees of freedom of k)",
  "governance.conformance.4.note":
    "Declared rule for the degrees of freedom of the coverage factor: truncated. The t-distribution k is taken at the effective degrees of freedom truncated to the next lower integer, as EA-4/02 and NIT-DICLA-021 prescribe for reading their table of coverage factors and as the GUM allows; the certificate prints that integer. With three fills, ν_eff is near 2 and k near 4.5.",
  "governance.conformance.5.ref":
    "EA-4/02 and EURAMET cg-18 (dominant contribution)",
  "governance.conformance.5.note":
    "Declared choice when one rectangular, triangular or U-shaped contribution dominates (the others add up to at most 0.3 of it): that distribution's factor. The output is then distributed essentially as that contribution and the method of effective degrees of freedom does not apply; k is the distribution's factor for the declared probability (1.65 for a rectangular one at 95 %), and the certificate says which distribution it comes from. The engine identifies the dominant contribution; the review screen shows it. The method takes the distribution's factor only where the interval it gives covers the stated probability to within 0.5 percentage points (for a rectangular contribution at 95.45 %, where the others add up to at most 0.114 of it); elsewhere it keeps Student's factor, and the certificate says that the interval covers more than the stated probability.",
  "governance.conformance.6.ref": "cg-19 (terms of equation 5)",
  "governance.conformance.6.note":
    "cg-19 equation 5 carries terms the model includes: δt_W, the inhomogeneity of the water temperature, rectangular with half-width (t_max − t_min)/2; δt_s, the difference between the water and instrument temperatures, rectangular with half-width |t_A0 − t_W|/8 (the guide's conservative approach); δρ_W,form, the uncertainty of the Tanaka formula; δρ_W, the water purity, rectangular with the ppm bound the laboratory declares; ΔV_evap, evaporation. The uncertainty of the CIPM air density formula is already inside u(ρ_A), as in the guide's equation 12.",
  "governance.conformance.7.ref": "cg-19 (Example 1)",
  "governance.conformance.7.note":
    "The 1000 mL flask example is checked in a test with the guide's data, the means of Table 1 and the s(V₀) = 0.044 mL of n = 10 fills, declared as a pooled repeatability (the guide does not print the fills): u, ν_eff and U to the printed digits. Two differences come from the guide itself: the volume comes out 999.622 mL and not 999.628 mL, because the water density from the Tanaka formula at 19.11 °C is 0.998386 g/mL and the printed volume assumes 0.998381 g/mL; and k comes out 2.14, not 2.15, because the engine takes k at ν = 19, the next lower integer of ν_eff, while the guide reads the ν = 18 row of the table.",
  "governance.verificar.0.ref": "cg-19 (air density)",
  "governance.verificar.0.item":
    "ρ_A and its uncertainty come from the measurement of air temperature, pressure and humidity during the calibration (CIPM formula, cg-19); enter the values of your own measurement.",
  "governance.verificar.1.ref": "cg-19 (density of the weights)",
  "governance.verificar.1.item":
    "ρ_B and its uncertainty come from the certificate of the weight set or from the OIML R 111-1 class.",
  "governance.verificar.2.ref": "cg-19 (balance and thermometer)",
  "governance.verificar.2.item":
    "u_balanca combines the calibration and the resolution of the balance for one weighing; u_termometro, the calibration and the resolution of the thermometer: they come from the certificates of your equipment.",
  "governance.verificar.3.item":
    "The equipment type slug is 'pipeta' — it also applies to volumetric flasks.",
  "governance.verificar.4.ref": "cg-19 (cubic expansion)",
  "governance.verificar.4.item":
    "Cubic expansion coefficient = 3 × linear (cg-19, note); the half-width is the manufacturer's or, without information, ±5 % of it.",
  "governance.verificar.5.ref": "cg-19 (correlations)",
  "governance.verificar.5.item":
    "No correlations modeled between the input quantities (e.g. water density/temperature handled by the embedded ρ_W(t_w)).",
  "governance.verificar.6.ref": "cg-19 (temperature, purity and evaporation)",
  "governance.verificar.6.item":
    "Enter the air temperature (for the difference between the water and the instrument), the largest temperature difference measured within the water, the water purity bound in ppm and the standard uncertainty of evaporation (zero when weighing follows the meniscus setting or the instrument is stoppered).",
  "governance.omitted.0.appliesWhen":
    "piston-operated instruments or significant handling variability",
  "governance.omitted.0.ref": "cg-19 (handling)",
  "governance.omitted.0.component":
    "handling of the instrument (piston-operated pipettes)",
  "governance.omitted.1.appliesWhen":
    "when the laboratory has estimated it: declare it as a correlation between I_L and I_E in the model",
  "governance.omitted.1.ref": "cg-19 (correlation between the weighings)",
  "governance.omitted.1.component":
    "the correlation r(I_L, I_E) between the weighings of the full and the empty vessel, which the guide calls weak and possibly negligible without giving it a value",
  "governance.omitted.2.appliesWhen": "when the laboratory identifies them",
  "governance.omitted.2.ref": "cg-19 (mass)",
  "governance.omitted.2.component":
    "δm, influences on the mass that u(I_L) and u(I_E) do not cover, for which the guide gives no value",
  "governance.omitted.3.appliesWhen":
    "graduated instruments: a method with a table of fills per point",
  "governance.omitted.3.ref": "cg-19 (graduated glassware)",
  "governance.omitted.3.component":
    "several points of a graduated burette or cylinder, each with its own fills",
  "governance.workedExample.source":
    "Recomputed independently: packages/method-templates/reference/independent-reference.py (exact fractions and mpmath, no product code) from the example's formulas and inputs; the test checks every stated number against it; k from Student's t-distribution at 95.45 % with the Welch–Satterthwaite ν_eff truncated to the next lower integer",
};
