import type { TemplateTranslation } from "../../types";

export const en: TemplateTranslation = {
  name: "Traceable calibration of balances",
  description:
    "Example method derived from a pilot laboratory's traceable balance calibration worksheet, covering the indication before and after adjustment, repeatability, eccentricity, the combination of weights and an uncertainty budget following EURAMET cg-18 v4.0 and DOQ-CGCRE-097: resolution at zero and at load, repeatability, uncertainty of the weights (arithmetic sum of each weight's U/k, the weights being correlated), drift (arithmetic sum), air buoyancy and an eccentricity proportional to the load. The environmental conditions are recorded by the execution flow and frozen in the calibration. The coverage factor is taken at the effective degrees of freedom truncated to the integer below, as EA-4/02 and NIT-DICLA-021 prescribe (the method is written for laboratories accredited under EA or Cgcre rules); where a rectangular contribution dominates and that distribution's factor covers the stated probability to within 0.5 percentage points, it is that factor. Each point's repeatability comes from the repeatability test. Buoyancy enters as rectangular with a given half-width (the form of cg-18's buoyancy equations), not as a normal standard uncertainty as in the weighing-instrument template: where it dominates and the other contributions add up to at most 0.114 of it, k is 1.65 instead of about 2.00, and U is about 17 % smaller (in cg-18's 150 g example: 0.00221 g against 0.00267 g).",
  "field.pontos_indicacao.label": "Indication results",
  "field.pontos_indicacao.phaseBlockLabel": "Indication",
  "field.pontos_indicacao.column.carga_nominal.label": "Nominal load",
  "field.pontos_indicacao.column.valor_padrao.label": "Conventional value",
  "field.pontos_indicacao.column.composicao.label": "Combination of weights",
  "field.pontos_indicacao.column.divisao.label": "Scale interval used",
  "field.pontos_indicacao.column.incerteza_padrao_pesos.label":
    "Sum of the standard uncertainties of the weights (U/k of each weight)",
  "field.pontos_indicacao.column.efeito_empuxo.label": "Air buoyancy effect",
  "field.pontos_indicacao.column.deriva_pesos.label":
    "Drift limit of the weights (D)",
  "field.pontos_indicacao.column.antes_leitura_1.label": "Reading 1",
  "field.pontos_indicacao.column.antes_leitura_2.label": "Reading 2",
  "field.pontos_indicacao.column.antes_leitura_3.label": "Reading 3",
  "field.pontos_indicacao.column.apos_leitura_1.label": "Reading 1",
  "field.pontos_indicacao.column.apos_leitura_2.label": "Reading 2",
  "field.pontos_indicacao.column.apos_leitura_3.label": "Reading 3",
  "field.repetibilidade.label": "Repeatability",
  "field.repetibilidade.phaseBlockLabel": "Repeatability",
  "field.repetibilidade.column.condicao.label": "Condition",
  "field.repetibilidade.column.leitura_1.label": "Reading 1",
  "field.repetibilidade.column.leitura_2.label": "Reading 2",
  "field.repetibilidade.column.leitura_3.label": "Reading 3",
  "field.repetibilidade.column.leitura_4.label": "Reading 4",
  "field.repetibilidade.column.leitura_5.label": "Reading 5",
  "field.repetibilidade.column.apos_leitura_1.label": "Reading 1",
  "field.repetibilidade.column.apos_leitura_2.label": "Reading 2",
  "field.repetibilidade.column.apos_leitura_3.label": "Reading 3",
  "field.repetibilidade.column.apos_leitura_4.label": "Reading 4",
  "field.repetibilidade.column.apos_leitura_5.label": "Reading 5",
  "field.excentricidade.label":
    "Eccentricity (first row: the load at the centre)",
  "field.excentricidade.phaseBlockLabel": "Eccentricity",
  "field.excentricidade.column.posicao.label": "Position",
  "field.excentricidade.column.antes.label": "Before adjustment",
  "field.excentricidade.column.apos.label": "After adjustment",
  "field.divisao_zero.label": "Scale interval at zero (d₀)",
  "field.carga_excentricidade.label": "Eccentricity test load",
  "field.observacao.label": "Observation",
  "formula.media_indicacao_antes.label": "Mean per point before adjustment",
  "formula.media_indicacao_apos.label": "Mean per point after adjustment",
  "formula.repetibilidade_desvio.label": "Repeatability per condition",
  "formula.maior_repetibilidade.label": "Largest repeatability",
  "formula.repetibilidade_desvio_apos.label":
    "Repeatability after adjustment per condition",
  "formula.desvio_excentricidade_antes.label":
    "Difference from the indication at the centre before adjustment (ΔI_ecc)",
  "formula.desvio_excentricidade_antes_abs.label":
    "Absolute eccentricity deviation before adjustment",
  "formula.desvio_excentricidade_apos_abs.label":
    "Absolute eccentricity deviation after adjustment",
  "formula.maior_desvio_excentricidade_antes.label":
    "Largest eccentricity deviation before adjustment",
  "formula.desvio_excentricidade_apos.label":
    "Difference from the indication at the centre after adjustment (ΔI_ecc)",
  "formula.maior_desvio_excentricidade_apos.label":
    "Largest eccentricity deviation after adjustment",
  "formula.repetibilidade_media.label":
    "Mean of the repeatability test per condition",
  "formula.repetibilidade_variancia.label":
    "Variance of one reading per condition (s²)",
  "formula.maior_variancia_repetibilidade.label":
    "Largest variance of one reading (s²)",
  "formula.repetibilidade_media_apos.label":
    "Mean of the repeatability test after adjustment per condition",
  "formula.repetibilidade_variancia_apos.label":
    "Variance of one reading after adjustment per condition (s²)",
  "formula.maior_variancia_repetibilidade_apos.label":
    "Largest variance of one reading after adjustment (s²)",
  "formula.maior_repetibilidade_apos.label":
    "Largest repeatability after adjustment",
  "formula.limite_excentricidade_antes.label":
    "Half-width of the eccentricity before adjustment",
  "formula.limite_excentricidade_apos.label":
    "Half-width of the eccentricity after adjustment",
  "model.erro_indicacao_antes.label": "Error of indication before adjustment",
  "model.erro_indicacao_apos.label": "Error of indication after adjustment",
  "model.erro_indicacao_antes.quantity.I.label":
    "Mean of the point's three readings",
  "model.erro_indicacao_antes.quantity.m_c.label":
    "Conventional value of the weights",
  "model.erro_indicacao_antes.quantity.dI_dig0.label": "Rounding at zero",
  "model.erro_indicacao_antes.quantity.dI_digL.label": "Rounding under load",
  "model.erro_indicacao_antes.quantity.dI_rep.label":
    "Repeatability of the mean of three readings",
  "model.erro_indicacao_antes.quantity.dI_ecc.label": "Eccentricity",
  "model.erro_indicacao_antes.quantity.dm_B.label": "Air buoyancy",
  "model.erro_indicacao_antes.quantity.dm_D.label": "Drift of the weights",
  "model.erro_indicacao_apos.quantity.I.label":
    "Mean of the point's three readings",
  "model.erro_indicacao_apos.quantity.m_c.label":
    "Conventional value of the weights",
  "model.erro_indicacao_apos.quantity.dI_dig0.label": "Rounding at zero",
  "model.erro_indicacao_apos.quantity.dI_digL.label": "Rounding under load",
  "model.erro_indicacao_apos.quantity.dI_rep.label":
    "Repeatability of the mean of three readings",
  "model.erro_indicacao_apos.quantity.dI_ecc.label": "Eccentricity",
  "model.erro_indicacao_apos.quantity.dm_B.label": "Air buoyancy",
  "model.erro_indicacao_apos.quantity.dm_D.label": "Drift of the weights",
};
