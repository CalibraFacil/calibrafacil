import type { TemplateTranslation } from "../../types";

export const en: TemplateTranslation = {
  name: "Traceable calibration of balances",
  description:
    "Example method derived from a pilot laboratory's traceable balance calibration worksheet, covering the indication before and after adjustment, repeatability, eccentricity, the combination of weights and an uncertainty budget following EURAMET cg-18 v4.0 and DOQ-CGCRE-097: resolution at zero and at load, repeatability, uncertainty of the weights (arithmetic sum of each weight's U/k, the weights being correlated), drift (arithmetic sum), air buoyancy and an eccentricity proportional to the load. The environmental conditions are recorded by the execution flow and frozen in the calibration.",
  "field.pontos_indicacao.label": "Indication results",
  "field.pontos_indicacao.phaseBlockLabel": "Indication",
  "field.pontos_indicacao.column.carga_nominal.label": "Nominal load",
  "field.pontos_indicacao.column.valor_padrao.label": "Conventional value",
  "field.pontos_indicacao.column.composicao.label": "Combination of weights",
  "field.pontos_indicacao.column.divisao.label": "Scale interval used",
  "field.pontos_indicacao.column.incerteza_padrao_pesos.label":
    "Sum of the standard uncertainties of the weights (U/k of each weight)",
  "field.pontos_indicacao.column.efeito_empuxo.label": "Air buoyancy effect",
  "field.pontos_indicacao.column.deriva_pesos.label": "Drift of the weights",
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
  "field.excentricidade.label": "Eccentricity",
  "field.excentricidade.phaseBlockLabel": "Eccentricity",
  "field.excentricidade.column.posicao.label": "Position",
  "field.excentricidade.column.antes.label": "Before adjustment",
  "field.excentricidade.column.apos.label": "After adjustment",
  "field.divisao_zero.label": "Scale interval at zero (d₀)",
  "field.carga_excentricidade.label": "Eccentricity test load",
  "field.observacao.label": "Observation",
  "formula.media_indicacao_antes.label": "Mean per point before adjustment",
  "formula.erro_indicacao_antes.label": "Error of indication before adjustment",
  "formula.u_resolucao_zero.label": "Resolution uncertainty at zero",
  "formula.u_resolucao.label": "Resolution uncertainty at load",
  "formula.var_repetibilidade_indicacao_antes.label":
    "Repeatability variance of the indication before adjustment",
  "formula.u_repetibilidade_indicacao_antes.label":
    "Repeatability uncertainty before adjustment",
  "formula.u_incerteza_pesos.label": "Uncertainty of the standard weights",
  "formula.u_empuxo.label": "Air buoyancy uncertainty",
  "formula.u_deriva.label": "Uncertainty from the drift of the weights",
  "formula.u_excentricidade_antes.label":
    "Eccentricity uncertainty before adjustment",
  "formula.var_combinada_antes.label": "Combined variance before adjustment",
  "formula.u_combinada_antes.label":
    "Combined standard uncertainty before adjustment",
  "formula.veff_antes.label": "Effective degrees of freedom before adjustment",
  "formula.fator_k_antes.label": "Coverage factor before adjustment",
  "formula.incerteza_expandida_antes.label":
    "Expanded uncertainty before adjustment",
  "formula.media_indicacao_apos.label": "Mean per point after adjustment",
  "formula.erro_indicacao_apos.label": "Error of indication after adjustment",
  "formula.var_repetibilidade_indicacao_apos.label":
    "Repeatability variance of the indication after adjustment",
  "formula.u_repetibilidade_indicacao_apos.label":
    "Repeatability uncertainty after adjustment",
  "formula.u_excentricidade_apos.label":
    "Eccentricity uncertainty after adjustment",
  "formula.var_combinada_apos.label": "Combined variance after adjustment",
  "formula.u_combinada_apos.label":
    "Combined standard uncertainty after adjustment",
  "formula.veff_apos.label": "Effective degrees of freedom after adjustment",
  "formula.fator_k_apos.label": "Coverage factor after adjustment",
  "formula.incerteza_expandida_apos.label":
    "Expanded uncertainty after adjustment",
  "formula.repetibilidade_desvio.label": "Repeatability per condition",
  "formula.maior_repetibilidade.label": "Largest repeatability",
  "formula.repetibilidade_desvio_apos.label":
    "Repeatability after adjustment per condition",
  "formula.desvio_excentricidade_antes.label":
    "Eccentricity deviation before adjustment",
  "formula.desvio_excentricidade_antes_abs.label":
    "Absolute eccentricity deviation before adjustment",
  "formula.desvio_excentricidade_apos_abs.label":
    "Absolute eccentricity deviation after adjustment",
  "formula.maior_desvio_excentricidade_antes.label":
    "Largest eccentricity deviation before adjustment",
  "formula.desvio_excentricidade_apos.label":
    "Eccentricity deviation after adjustment",
  "formula.maior_desvio_excentricidade_apos.label":
    "Largest eccentricity deviation after adjustment",
};
