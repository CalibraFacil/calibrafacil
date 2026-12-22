import type { TemplateTranslation } from "../../types";

export const en: TemplateTranslation = {
  name: "Calibration of a hygrometer (RH) by comparison in a climatic chamber",
  description:
    "Calibration of hygrometers and thermohygrometers in relative humidity by comparison in a climatic chamber, against a standard thermometer and a standard dew-point hygrometer, as the guideline DKD-R 5-8 (PTB/DKD, 2019) describes it and computes it in the climatic-chamber example of its Appendix A. Four linked models: the gas temperature in the chamber, the dew point in the chamber, the reference RH calculated by the equation for the saturation vapour pressure over water on the ITS-90 scale (Hardy, 1998), and the error of indication E = indicated RH − reference RH. Each one counts the certificate, resolution, interpolation and drift of its standard, the homogeneity and stability of the chamber, and, for the item, the resolution, hysteresis, heat dissipation and self-heating. Coverage factor k from Welch–Satterthwaite and Student's t at 95.45 %. Draft pending metrological review.",
  "field.pontos_umidade.label": "Humidity calibration points",
  "field.pontos_umidade.column.ur_nominal.label": "Relative humidity point",
  "field.pontos_umidade.column.temperatura.label":
    "Mean temperature of the standard thermometer",
  "field.pontos_umidade.column.s_temperatura.label":
    "Standard deviation of the readings of the standard thermometer",
  "field.pontos_umidade.column.n_temperatura.label":
    "Number of readings of the standard thermometer",
  "field.pontos_umidade.column.correcao_termometro.label":
    "Correction from the certificate of the standard thermometer",
  "field.pontos_umidade.column.incerteza_termometro.label":
    "Expanded uncertainty from the certificate of the standard thermometer (U)",
  "field.pontos_umidade.column.k_termometro.label":
    "Coverage factor k from the certificate of the standard thermometer",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Mean dew (or frost) point of the reference dew-point hygrometer",
  "field.pontos_umidade.column.s_orvalho.label":
    "Standard deviation of the readings of the dew-point hygrometer",
  "field.pontos_umidade.column.n_orvalho.label":
    "Number of readings of the dew-point hygrometer",
  "field.pontos_umidade.column.correcao_espelho.label":
    "Correction from the certificate of the dew-point hygrometer",
  "field.pontos_umidade.column.incerteza_espelho.label":
    "Expanded uncertainty from the certificate of the dew-point hygrometer (U)",
  "field.pontos_umidade.column.k_espelho.label":
    "Coverage factor k from the certificate of the dew-point hygrometer",
  "field.pontos_umidade.column.inomogeneidade_t.label":
    "Spatial inhomogeneity of the temperature in the chamber (half-width)",
  "field.pontos_umidade.column.instabilidade_t.label":
    "Temporal instability of the temperature in the chamber (half-width)",
  "field.pontos_umidade.column.radiacao.label":
    "Influence of radiation on the temperature (half-width)",
  "field.pontos_umidade.column.inomogeneidade_td.label":
    "Spatial inhomogeneity of the dew point in the chamber (half-width)",
  "field.pontos_umidade.column.instabilidade_td.label":
    "Temporal instability of the dew point in the chamber (half-width)",
  "field.pontos_umidade.column.leitura_ur.label":
    "Mean indicated relative humidity",
  "field.pontos_umidade.column.s_ur.label":
    "Standard deviation of the readings of the instrument",
  "field.pontos_umidade.column.n_ur.label":
    "Number of readings of the instrument",
  "field.pontos_umidade.column.histerese_ur.label":
    "Difference between the descending and ascending indications (0 without a hysteresis sequence)",
  "field.resolucao_termometro.label": "Resolution of the standard thermometer",
  "field.interpolacao_termometro.label":
    "Interpolation between the calibration points of the standard thermometer (half-width)",
  "field.deriva_termometro.label":
    "Drift of the standard thermometer since its calibration (half-width)",
  "field.conexao_termometro.label":
    "Connection technique of the standard thermometer (half-width)",
  "field.termoeletrica_termometro.label":
    "Parasitic thermoelectric voltages of the standard thermometer (half-width)",
  "field.dissipacao_termometro.label":
    "Heat dissipation of the standard thermometer (half-width)",
  "field.autoaquecimento_termometro.label":
    "Self-heating of the standard thermometer (half-width)",
  "field.histerese_termometro.label":
    "Hysteresis of the standard thermometer (half-width)",
  "field.resolucao_espelho.label": "Resolution of the dew-point hygrometer",
  "field.interpolacao_espelho.label":
    "Interpolation between the calibration points of the dew-point hygrometer (half-width)",
  "field.deriva_espelho.label":
    "Drift of the dew-point hygrometer since its calibration (half-width)",
  "field.repetibilidade_espelho.label":
    "Repeatability of the dew-point hygrometer (half-width)",
  "field.coef_ambiente_espelho.label":
    "Dependence of the measured dew point on the ambient temperature of the measuring head",
  "field.faixa_ambiente_espelho.label":
    "Ambient temperature range covered by the calibration of the measuring head (half-width)",
  "field.perda_pressao.label":
    "Pressure loss in the sampling line of the dew-point hygrometer",
  "field.incerteza_perda_pressao.label":
    "Uncertainty of the pressure loss (half-width)",
  "field.sensibilidade_pressao.label":
    "Sensitivity of the dew point to the pressure at the mirror",
  "field.resolucao_ur.label":
    "Resolution of the humidity indication of the instrument",
  "field.dissipacao_item.label":
    "Heat dissipation of the instrument's sensor (half-width)",
  "field.autoaquecimento_item.label":
    "Self-heating of the instrument's sensor (half-width)",
  "field.aproximacao_formula.label":
    "Error of the vapour pressure equation and rounding of the calculated RH (half-width)",
  "formula.ur_referencia.label": "Reference RH",
  "model.temperatura_gas.label": "Gas temperature in the chamber (T_S)",
  "model.temperatura_gas.quantity.T_i.label":
    "Mean of the readings of the standard thermometer",
  "model.temperatura_gas.quantity.dT_cal.label":
    "Calibration of the standard thermometer",
  "model.temperatura_gas.quantity.dT_res.label":
    "Resolution of the standard thermometer",
  "model.temperatura_gas.quantity.dT_int.label":
    "Interpolation between the calibration points",
  "model.temperatura_gas.quantity.dT_dri.label":
    "Drift of the standard thermometer",
  "model.temperatura_gas.quantity.dT_con.label": "Connection technique",
  "model.temperatura_gas.quantity.dT_thv.label":
    "Parasitic thermoelectric voltages",
  "model.temperatura_gas.quantity.dT_htd.label":
    "Heat dissipation of the standard thermometer",
  "model.temperatura_gas.quantity.dT_sht.label":
    "Self-heating of the standard thermometer",
  "model.temperatura_gas.quantity.dT_hys.label":
    "Hysteresis of the standard thermometer",
  "model.temperatura_gas.quantity.dT_inho.label":
    "Spatial inhomogeneity of the temperature in the chamber",
  "model.temperatura_gas.quantity.dT_rad.label": "Influence of radiation",
  "model.temperatura_gas.quantity.dT_insta.label":
    "Temporal instability of the temperature in the chamber",
  "model.ponto_orvalho_camara.label": "Dew point in the chamber (T_d,S)",
  "model.ponto_orvalho_camara.quantity.Td_i.label":
    "Mean of the readings of the dew-point hygrometer",
  "model.ponto_orvalho_camara.quantity.dTd_cal.label":
    "Calibration of the dew-point hygrometer",
  "model.ponto_orvalho_camara.quantity.dTd_res.label":
    "Resolution of the dew-point hygrometer",
  "model.ponto_orvalho_camara.quantity.dTd_int.label":
    "Interpolation between the calibration points",
  "model.ponto_orvalho_camara.quantity.dTd_dri.label":
    "Drift of the dew-point hygrometer",
  "model.ponto_orvalho_camara.quantity.dTd_rep.label":
    "Repeatability of the dew-point hygrometer",
  "model.ponto_orvalho_camara.quantity.c_amb.label":
    "Dependence on the ambient temperature of the measuring head",
  "model.ponto_orvalho_camara.quantity.dT_amb.label":
    "Ambient temperature of the measuring head",
  "model.ponto_orvalho_camara.quantity.c_p.label":
    "Sensitivity of the dew point to pressure",
  "model.ponto_orvalho_camara.quantity.dp_linha.label":
    "Pressure loss in the sampling line",
  "model.ponto_orvalho_camara.quantity.dTd_inho.label":
    "Spatial inhomogeneity of the dew point in the chamber",
  "model.ponto_orvalho_camara.quantity.dTd_inst.label":
    "Temporal instability of the dew point in the chamber",
  "model.ur_camara.label": "Reference RH in the chamber (U_w,S)",
  "model.ur_camara.quantity.T_S.label": "Gas temperature in the chamber",
  "model.ur_camara.quantity.Td_S.label": "Dew point in the chamber",
  "model.ur_camara.quantity.dU_formula.label":
    "Vapour pressure equation and rounding",
  "model.erro_ur.label": "RH error of indication (E)",
  "model.erro_ur.quantity.U_i.label":
    "Mean of the indications of the instrument",
  "model.erro_ur.quantity.dU_res.label":
    "Resolution of the indication of the instrument",
  "model.erro_ur.quantity.dU_hys.label": "Hysteresis of the instrument",
  "model.erro_ur.quantity.dT_htd_x.label":
    "Heat dissipation of the instrument's sensor",
  "model.erro_ur.quantity.dT_sht_x.label":
    "Self-heating of the instrument's sensor",
  "model.erro_ur.quantity.T_S.label": "Gas temperature in the chamber",
  "model.erro_ur.quantity.Td_S.label": "Dew point in the chamber",
  "model.erro_ur.quantity.dU_formula.label":
    "Vapour pressure equation and rounding",
  "certificate.section.0.title": "METHOD",
  "certificate.section.0.paragraph.0":
    "The instrument is calibrated by comparison in a climatic chamber, together with a standard thermometer and a standard dew-point hygrometer, according to the guideline DKD-R 5-8. The reference RH is calculated from the gas temperature and the dew point in the chamber, corrected by the certificates of the standards and, for the dew point, by the pressure loss in the sampling line, with the equation for the saturation vapour pressure over water on the ITS-90 scale (Hardy, 1998): RH = 100 · e_w(T_d) / e_w(T). The error of indication is E = indicated RH − reference RH. Below a 0 °C dew point the mirror may carry dew or frost; the operator states which, and the vapour pressure of the numerator is Hardy's over water or over ice, e_i(T_f), according to that layer (DKD-R 5-8, 5.3.3); the relative humidity refers to saturation over water.",
  "certificate.section.1.title": "NOTATION",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Saturation vapour pressure over water (Hardy, 1998, ITS-90 scale).",
  "certificate.section.1.item.1.term": "T",
  "certificate.section.1.item.1.definition": "Gas temperature in the chamber.",
  "certificate.section.1.item.2.term": "T_d",
  "certificate.section.1.item.2.definition": "Dew point in the chamber.",
  "certificate.section.1.item.3.term": "E",
  "certificate.section.1.item.3.definition":
    "RH error of indication (indicated − reference).",
  "certificate.section.1.item.4.term": "U",
  "certificate.section.1.item.4.definition":
    "Expanded uncertainty (U = k·u_c), with k stated with the result.",
  "certificate.section.2.title": "MEASUREMENT UNCERTAINTY",
  "certificate.section.2.paragraph.0":
    "The combined standard uncertainty was determined in accordance with the guideline DKD-R 5-8 and EA-4/02, propagating through the RH equation the uncertainties of the gas temperature and the dew point in the chamber (mean of the readings of the standards, certificates, resolution, interpolation, drift and the other influences of the standards, spatial homogeneity and temporal stability of the chamber, radiation, ambient dependence and pressure loss of the dew-point hygrometer) and adding the uncertainty of the vapour pressure equation and the contributions of the instrument (mean of the readings, resolution, hysteresis, heat dissipation and self-heating).",
  "certificate.section.2.paragraph.1":
    "The expanded uncertainty is U = k·u_c, with the coverage factor k determined from the effective degrees of freedom (Welch–Satterthwaite) and Student's t-distribution for a coverage probability of approximately 95.45 % (EA-4/02 Appendix E). With many readings k is 2.00, the factor DKD-R 5-8 uses; with few readings k increases, as the guideline asks for ten readings or fewer.",
  "certificate.section.2.paragraph.2":
    "The hysteresis of the instrument is included only when the calibration sequence examines it (ascending and descending points); the sequence used is the one stated on the certificate.",
  "certificate.section.3.item.0":
    "The results relate only to the calibrated instrument, at the time of calibration.",
  "certificate.section.3.item.1":
    "This certificate has no validity for legal metrology purposes.",
  "scenario.camara_80ur_dkd_r_5_8.label":
    "DKD-R 5-8, Appendix A, climatic chamber: 80 %rh at 20 °C, 60 readings of each instrument",
  "scenario.camara_80ur_tres_leituras.label":
    "The same point with three readings of the instrument and a standard deviation of 1.2 %rh: k comes from the t-distribution",
  "governance.summary":
    "Calibration of a hygrometer in relative humidity by comparison in a climatic chamber against a standard thermometer and a standard dew-point hygrometer, as the guideline DKD-R 5-8 describes it; the budget reproduces the climatic-chamber example of its Appendix A. The Cgcre guidance for temperature and humidity (DOQ-CGCRE-009) asks for a climatic chamber or a humidity generator and gives no humidity example. DRAFT pending metrological review.",
  "governance.measurand":
    "E = indicated RH − reference RH; reference RH = 100·e_w(T_d,S)/e_w(T_S), with T_S and T_d,S the gas temperature and the dew point in the chamber (DKD-R 5-8)",
  "governance.source.0.section":
    "Appendix A, calibration in a climatic chamber (Tables 4 to 7); calibration device; electronic calibration items; calibration sequences",
  "governance.source.0.title": "DKD-R 5-8",
  "governance.source.0.edition":
    "10/2019, revision 0 (PTB, DOI 10.7795/550.20190214EN)",
  "governance.source.1.section":
    "hygrometers calibrated in a climatic chamber or a humidity generator; condensation hygrometer as reference; assessment of the distribution and stability of the chamber",
  "governance.source.1.title": "DOQ-CGCRE-009",
  "governance.source.1.edition": "revision 07 (Apr 2020)",
  "governance.source.2.section":
    "saturation vapour pressure over water, ITS-90 coefficients g0 to g7",
  "governance.source.2.title":
    "Hardy, ITS-90 formulations for vapor pressure, frostpoint temperature, dewpoint temperature, and enhancement factors in the range −100 to +100 °C",
  "governance.source.2.edition":
    "Third International Symposium on Humidity & Moisture, 1998",
  "governance.source.3.section": "Appendix E (eq. E.1 + Table E.1)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "DKD-R 5-8, Appendix A (model)",
  "governance.conformance.0.note":
    "The guideline computes in four steps, each with its own budget: the gas temperature in the chamber (Table 4), the dew point in the chamber (Table 5), the reference RH calculated from the two (Table 6) and the error of indication of the instrument (Table 7). The method has one measurement model per step, and the last two read the earlier ones: the engine evaluates them together, with their covariances, so the uncertainty of the error is the propagation of every base contribution.",
  "governance.conformance.1.ref": "DKD-R 5-8 (climatic chamber)",
  "governance.conformance.1.note":
    "The spatial homogeneity and the temporal stability of the chamber enter separately for the temperature and for the dew point, each rectangular with the largest difference from the reference point in the calibration volume and the largest variation over 30 min after the steady state; radiation enters through the difference between thermometers of different emissivities. They are values from the characterisation of the chamber, per point.",
  "governance.conformance.2.ref": "DKD-R 5-8 (standards)",
  "governance.conformance.2.note":
    "Standard thermometer: mean of the readings (Type A), certificate (correction and U/k), resolution, interpolation between calibration points, drift, connection technique, thermoelectric voltages, heat dissipation, self-heating and hysteresis. Dew-point hygrometer: mean, certificate, resolution, interpolation, drift, repeatability, dependence on the ambient temperature of the measuring head and pressure loss in the sampling line, corrected and with its uncertainty.",
  "governance.conformance.3.ref": "DKD-R 5-8 and Hardy (1998) (RH equation)",
  "governance.conformance.3.note":
    "The reference RH is 100·e_w(T_d)/e_w(T), with Wexler's equation for the saturation vapour pressure over water with the ITS-90 coefficients of Hardy (1998). With it the guideline's example gives 79.28 %rh, as Table 6 prints; the Magnus formula the method used gave 79.31 %rh. The enhancement factor cancels in the ratio when the pressure is the same (the guideline neglects it for the same reason). The uncertainty of the equation and the rounding of the calculated RH enter as one rectangular term, 0.1 %rh in the guideline's example. The sensitivities are the derivatives of the equation at the point: 4.91 and 5.06 %rh/K at 19.94 °C, where the guideline prints 4.92 %rh/K for the temperature, taken at 20 °C; the contributions (0.66 and 0.42 %rh) are the guideline's.",
  "governance.conformance.4.ref": "DKD-R 5-8 (correlated temperatures)",
  "governance.conformance.4.note":
    "In the method the gas temperature and the dew point come from two independent instruments, as in the guideline. When the same thermometer, or the same calibration, enters both measurements, the common term is a quantity the two models share (the model editor lets it be declared shared), and the covariance of the two temperatures enters the reference RH.",
  "governance.conformance.5.ref": "DKD-R 5-8 (instrument)",
  "governance.conformance.5.note":
    "From the instrument come the mean of the readings (Type A, with the number of readings), the resolution, the hysteresis (half-width equal to half the difference between the descending and ascending indications, when the sequence examines it; zero for sequences that do not), and the heat dissipation and self-heating of the sensor, both propagated through the sensitivity of the RH to temperature.",
  "governance.conformance.6.ref": "DKD-R 5-8 and EA-4/02 (coverage factor)",
  "governance.conformance.6.note":
    "The guideline takes k = 2 with 60 readings of each instrument and says that, with ten readings or fewer, a factor from the t-distribution may be needed. With the readings as data, a fixed k = 2 no longer holds for few readings (EA-4/02); the method declares the probability of 95.45 % and the truncated rule, and k comes from the t-distribution at the effective degrees of freedom: 2.00 in the guideline's example, larger with three readings.",
  "governance.conformance.7.ref":
    "EA-4/02 and NIT-DICLA-021 (degrees of freedom of k)",
  "governance.conformance.7.note":
    "Declared rule for the degrees of freedom of the coverage factor: truncated. The t-distribution factor k is taken at the effective degrees of freedom truncated to the next lower integer, as EA-4/02 and NIT-DICLA-021 prescribe for reading their table of coverage factors and as the GUM allows; the certificate prints that integer. This method is written for laboratories accredited under EA or Cgcre rules; outside them, the GUM also allows the fractional rule, which the laboratory can declare in the method.",
  "governance.verificar.0.ref": "DKD-R 5-8 (climatic chamber)",
  "governance.verificar.0.item":
    "VALUES to enter per point: the spatial inhomogeneity and the temporal instability of the temperature and of the dew point and the influence of radiation, from the characterisation of the chamber in the calibration volume. Do not use the values of the example.",
  "governance.verificar.1.ref": "DKD-R 5-8 (standards)",
  "governance.verificar.1.item":
    "The corrections and expanded uncertainties of the standards come from their certificates at the point; the resolution, interpolation, drift and other influence terms of the standards come from the laboratory's history and investigation.",
  "governance.verificar.2.ref": "DKD-R 5-8 (instrument)",
  "governance.verificar.2.item":
    "Self-heating and heat dissipation of the sensor: determine them as the guideline describes (readings right after switching on and after 30 min, or at different flow rates; gradual withdrawal of the sensor). With the sensor and 1 m of cable inside the chamber, the dissipation may be zero.",
  "governance.verificar.3.ref": "DKD-R 5-8 (sequences)",
  "governance.verificar.3.item":
    "Hysteresis: enter the difference between the descending and ascending indications when the sequence examines it; with the mean of the two directions as the indication, half of that difference enters as a rectangular half-width. For sequences without a return, enter 0 and state the sequence on the certificate.",
  "governance.verificar.4.ref": "Hardy (1998)",
  "governance.verificar.4.item":
    "With the mirror between −36 °C and 0 °C it may carry dew (supercooled water) or frost (ice): state the layer (1 or 2), and the reference humidity uses Hardy's equation over water or over ice accordingly, always relative to saturation over water. Ensure the phase on the mirror (for instance by cooling it below −36 °C and not letting it rise above 0 °C afterwards) or add the possible error to the budget.",
  "governance.verificar.5.item":
    "The procedureCode field uses a dash (—) as a placeholder; set the laboratory's procedure code in the certificate content.",
  "governance.omitted.0.appliesWhen":
    "dew point between −36 °C and 0 °C with no procedure that ensures the phase",
  "governance.omitted.0.ref": "DKD-R 5-8 (dew or frost)",
  "governance.omitted.0.component":
    "Possible error of the equation when the phase on the mirror cannot be ensured",
  "governance.omitted.1.appliesWhen":
    "calibration outside a climatic chamber with a thermometer and a dew-point hygrometer",
  "governance.omitted.1.ref": "DKD-R 5-8 (humidity generator)",
  "governance.omitted.1.component":
    "Reference by a two-pressure or mixed-flow generator, or by RH working standards, with the terms of each (Appendix A, second and third examples)",
  "governance.omitted.2.appliesWhen":
    "different pressures at the mirror and in the chamber beyond the corrected pressure loss",
  "governance.omitted.2.ref": "DKD-R 5-8 (absolute pressure)",
  "governance.omitted.2.component":
    "Absolute pressure in the enhancement factors, which the guideline neglects for their very small sensitivities",
  "governance.omitted.3.appliesWhen":
    "instrument read through its analogue output",
  "governance.omitted.3.ref": "DKD-R 5-8 (analogue signals)",
  "governance.omitted.3.component":
    "Multimeter and scaling of an instrument with an analogue output (4 mA to 20 mA, 0 V to 10 V)",
  "governance.workedExample.source":
    "DKD-R 5-8 (10/2019), Appendix A, calibration in a climatic chamber at 80 %rh and 20 °C, Tables 4 to 7; the digits the guideline prints (temperature, dew point, reference RH, their uncertainties, the error, u and U) are checked against the independent reference packages/method-templates/reference/independent-reference.py",
  "field.camada_espelho.label":
    "Layer on the mirror at points below 0 °C (0 = not stated; 1 = dew, water; 2 = frost, ice)",
  "formula.geada_ponto.label":
    "Frost on the mirror at this point (1 = frost, 0 = dew)",
  "formula.orvalho_corrigido.label":
    "Dew point corrected for the mirror and the pressure drop",
  "formula.temperatura_corrigida.label":
    "Gas temperature corrected by the certificate",
  "model.ur_camara.quantity.G.label": "Frost on the mirror (1) or dew (0)",
  "model.erro_ur.quantity.G.label": "Frost on the mirror (1) or dew (0)",
  "validation.camada_informada.message":
    "There is a dew point below 0 °C: state whether the mirror carried dew, water (1), or frost, ice (2). Each phase has its own vapour pressure equation, and the wrong one moves the reference humidity by a few per cent.",
  "validation.camada_valida.message":
    "The layer on the mirror is 1 (dew, water) or 2 (frost, ice).",
};
