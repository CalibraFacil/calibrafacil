import type { TemplateTranslation } from "../../types";

export const frFR: TemplateTranslation = {
  name: "Étalonnage traçable de balances",
  description:
    "Méthode d’exemple tirée de la feuille d’étalonnage traçable de balances d’un laboratoire pilote, couvrant l’indication avant et après ajustage, la répétabilité, l’excentration, la composition des masses et un bilan d’incertitude selon l’EURAMET cg-18 v4.0 et le DOQ-CGCRE-097 : résolution à vide et en charge, répétabilité, incertitude des masses (somme arithmétique des U/k de chaque masse, les masses étant corrélées), dérive (somme arithmétique), poussée de l’air et une excentration proportionnelle à la charge. Les conditions ambiantes sont enregistrées par le déroulement de l’exécution et figées dans l’étalonnage.",
  "field.pontos_indicacao.label": "Résultats d’indication",
  "field.pontos_indicacao.phaseBlockLabel": "Indication",
  "field.pontos_indicacao.column.carga_nominal.label": "Charge nominale",
  "field.pontos_indicacao.column.valor_padrao.label": "Valeur conventionnelle",
  "field.pontos_indicacao.column.composicao.label": "Composition des poids",
  "field.pontos_indicacao.column.divisao.label": "Échelon utilisé",
  "field.pontos_indicacao.column.incerteza_padrao_pesos.label":
    "Somme des incertitudes-types des masses (U/k de chaque masse)",
  "field.pontos_indicacao.column.efeito_empuxo.label":
    "Effet de la poussée de l’air",
  "field.pontos_indicacao.column.deriva_pesos.label": "Dérive des poids",
  "field.pontos_indicacao.column.antes_leitura_1.label": "Lecture 1",
  "field.pontos_indicacao.column.antes_leitura_2.label": "Lecture 2",
  "field.pontos_indicacao.column.antes_leitura_3.label": "Lecture 3",
  "field.pontos_indicacao.column.apos_leitura_1.label": "Lecture 1",
  "field.pontos_indicacao.column.apos_leitura_2.label": "Lecture 2",
  "field.pontos_indicacao.column.apos_leitura_3.label": "Lecture 3",
  "field.repetibilidade.label": "Répétabilité",
  "field.repetibilidade.phaseBlockLabel": "Répétabilité",
  "field.repetibilidade.column.condicao.label": "Condition",
  "field.repetibilidade.column.leitura_1.label": "Lecture 1",
  "field.repetibilidade.column.leitura_2.label": "Lecture 2",
  "field.repetibilidade.column.leitura_3.label": "Lecture 3",
  "field.repetibilidade.column.leitura_4.label": "Lecture 4",
  "field.repetibilidade.column.leitura_5.label": "Lecture 5",
  "field.repetibilidade.column.apos_leitura_1.label": "Lecture 1",
  "field.repetibilidade.column.apos_leitura_2.label": "Lecture 2",
  "field.repetibilidade.column.apos_leitura_3.label": "Lecture 3",
  "field.repetibilidade.column.apos_leitura_4.label": "Lecture 4",
  "field.repetibilidade.column.apos_leitura_5.label": "Lecture 5",
  "field.excentricidade.label": "Excentration",
  "field.excentricidade.phaseBlockLabel": "Excentration",
  "field.excentricidade.column.posicao.label": "Position",
  "field.excentricidade.column.antes.label": "Avant ajustage",
  "field.excentricidade.column.apos.label": "Après ajustage",
  "field.divisao_zero.label": "Échelon à vide (d₀)",
  "field.carga_excentricidade.label": "Charge de l’essai d’excentration",
  "field.observacao.label": "Observation",
  "formula.media_indicacao_antes.label": "Moyenne par point avant ajustage",
  "formula.erro_indicacao_antes.label": "Erreur d’indication avant ajustage",
  "formula.u_resolucao_zero.label": "Incertitude de résolution à vide",
  "formula.u_resolucao.label": "Incertitude de résolution en charge",
  "formula.var_repetibilidade_indicacao_antes.label":
    "Variance de répétabilité de l’indication avant ajustage",
  "formula.u_repetibilidade_indicacao_antes.label":
    "Incertitude de répétabilité avant ajustage",
  "formula.u_incerteza_pesos.label": "Incertitude des poids-étalons",
  "formula.u_empuxo.label": "Incertitude due à la poussée de l’air",
  "formula.u_deriva.label": "Incertitude due à la dérive des poids",
  "formula.u_excentricidade_antes.label":
    "Incertitude d’excentration avant ajustage",
  "formula.var_combinada_antes.label": "Variance composée avant ajustage",
  "formula.u_combinada_antes.label": "Incertitude-type composée avant ajustage",
  "formula.veff_antes.label":
    "Nombre effectif de degrés de liberté avant ajustage",
  "formula.fator_k_antes.label": "Facteur d’élargissement avant ajustage",
  "formula.incerteza_expandida_antes.label":
    "Incertitude élargie avant ajustage",
  "formula.media_indicacao_apos.label": "Moyenne par point après ajustage",
  "formula.erro_indicacao_apos.label": "Erreur d’indication après ajustage",
  "formula.var_repetibilidade_indicacao_apos.label":
    "Variance de répétabilité de l’indication après ajustage",
  "formula.u_repetibilidade_indicacao_apos.label":
    "Incertitude de répétabilité après ajustage",
  "formula.u_excentricidade_apos.label":
    "Incertitude d’excentration après ajustage",
  "formula.var_combinada_apos.label": "Variance composée après ajustage",
  "formula.u_combinada_apos.label": "Incertitude-type composée après ajustage",
  "formula.veff_apos.label":
    "Nombre effectif de degrés de liberté après ajustage",
  "formula.fator_k_apos.label": "Facteur d’élargissement après ajustage",
  "formula.incerteza_expandida_apos.label":
    "Incertitude élargie après ajustage",
  "formula.repetibilidade_desvio.label": "Répétabilité par condition",
  "formula.maior_repetibilidade.label": "Plus grande répétabilité",
  "formula.repetibilidade_desvio_apos.label":
    "Répétabilité après ajustage par condition",
  "formula.desvio_excentricidade_antes.label":
    "Écart d’excentration avant ajustage",
  "formula.desvio_excentricidade_antes_abs.label":
    "Écart absolu d’excentration avant ajustage",
  "formula.desvio_excentricidade_apos_abs.label":
    "Écart absolu d’excentration après ajustage",
  "formula.maior_desvio_excentricidade_antes.label":
    "Plus grand écart d’excentration avant ajustage",
  "formula.desvio_excentricidade_apos.label":
    "Écart d’excentration après ajustage",
  "formula.maior_desvio_excentricidade_apos.label":
    "Plus grand écart d’excentration après ajustage",
};
