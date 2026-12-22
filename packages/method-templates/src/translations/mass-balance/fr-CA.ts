import type { TemplateTranslation } from "../../types";

export const frCA: TemplateTranslation = {
  name: "Étalonnage traçable de balances",
  description:
    "Méthode d’exemple tirée de la feuille d’étalonnage traçable de balances d’un laboratoire pilote, couvrant l’indication avant et après ajustage, la répétabilité, l’excentration, la composition des masses et un bilan d’incertitude selon l’EURAMET cg-18 v4.0 et le DOQ-CGCRE-097 : résolution à vide et en charge, répétabilité, incertitude des masses (somme arithmétique des U/k de chaque masse, les masses étant corrélées), dérive (somme arithmétique), poussée de l’air et une excentration proportionnelle à la charge. Les conditions ambiantes sont enregistrées par le déroulement de l’exécution et figées dans l’étalonnage. Le facteur d’élargissement est pris aux degrés de liberté effectifs tronqués à l’entier inférieur, comme le prescrivent l’EA-4/02 et la NIT-DICLA-021 (la méthode est écrite pour des laboratoires accrédités selon les règles de l’EA ou de la Cgcre). Lorsqu’une contribution rectangulaire domine et que le facteur de cette loi couvre la probabilité déclarée à 0,5 point de pourcentage près, c’est ce facteur. La répétabilité de chaque point provient de l’essai de répétabilité. La poussée de l’air entre comme rectangulaire de demi-étendue donnée (la forme des équations de poussée de la cg-18), et non comme incertitude-type normale comme dans le modèle d’instrument de pesage : lorsqu’elle domine et que les autres contributions, ensemble, ne dépassent pas 0,114 fois celle-ci, k vaut 1,65 au lieu d’environ 2,00, et U est environ 17 % plus petit (dans l’exemple de 150 g de la cg-18 : 0,00221 g contre 0,00267 g).",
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
  "field.pontos_indicacao.column.deriva_pesos.label":
    "Limite de dérive des poids (D)",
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
  "field.excentricidade.label":
    "Excentration (première ligne : la charge au centre)",
  "field.excentricidade.phaseBlockLabel": "Excentration",
  "field.excentricidade.column.posicao.label": "Position",
  "field.excentricidade.column.antes.label": "Avant ajustage",
  "field.excentricidade.column.apos.label": "Après ajustage",
  "field.divisao_zero.label": "Échelon à vide (d₀)",
  "field.carga_excentricidade.label": "Charge de l’essai d’excentration",
  "field.observacao.label": "Observation",
  "formula.media_indicacao_antes.label": "Moyenne par point avant ajustage",
  "formula.media_indicacao_apos.label": "Moyenne par point après ajustage",
  "formula.repetibilidade_desvio.label": "Répétabilité par condition",
  "formula.maior_repetibilidade.label": "Plus grande répétabilité",
  "formula.repetibilidade_desvio_apos.label":
    "Répétabilité après ajustage par condition",
  "formula.desvio_excentricidade_antes.label":
    "Écart à l’indication au centre avant l’ajustage (ΔI_ecc)",
  "formula.desvio_excentricidade_antes_abs.label":
    "Écart absolu d’excentration avant ajustage",
  "formula.desvio_excentricidade_apos_abs.label":
    "Écart absolu d’excentration après ajustage",
  "formula.maior_desvio_excentricidade_antes.label":
    "Plus grand écart d’excentration avant ajustage",
  "formula.desvio_excentricidade_apos.label":
    "Écart à l’indication au centre après l’ajustage (ΔI_ecc)",
  "formula.maior_desvio_excentricidade_apos.label":
    "Plus grand écart d’excentration après ajustage",
  "formula.repetibilidade_media.label":
    "Moyenne de l’essai de répétabilité par condition",
  "formula.repetibilidade_variancia.label":
    "Variance d’une lecture par condition (s²)",
  "formula.maior_variancia_repetibilidade.label":
    "Plus grande variance d’une lecture (s²)",
  "formula.repetibilidade_media_apos.label":
    "Moyenne de l’essai de répétabilité après ajustage par condition",
  "formula.repetibilidade_variancia_apos.label":
    "Variance d’une lecture après ajustage par condition (s²)",
  "formula.maior_variancia_repetibilidade_apos.label":
    "Plus grande variance d’une lecture après ajustage (s²)",
  "formula.maior_repetibilidade_apos.label":
    "Plus grande répétabilité après ajustage",
  "formula.limite_excentricidade_antes.label":
    "Demi-étendue de l’excentration avant ajustage",
  "formula.limite_excentricidade_apos.label":
    "Demi-étendue de l’excentration après ajustage",
  "model.erro_indicacao_antes.label": "Erreur d’indication avant ajustage",
  "model.erro_indicacao_apos.label": "Erreur d’indication après ajustage",
  "model.erro_indicacao_antes.quantity.I.label":
    "Moyenne des trois lectures du point",
  "model.erro_indicacao_antes.quantity.m_c.label":
    "Valeur conventionnelle des poids",
  "model.erro_indicacao_antes.quantity.dI_dig0.label": "Arrondi au zéro",
  "model.erro_indicacao_antes.quantity.dI_digL.label": "Arrondi sous charge",
  "model.erro_indicacao_antes.quantity.dI_rep.label":
    "Répétabilité de la moyenne de trois lectures",
  "model.erro_indicacao_antes.quantity.dI_ecc.label": "Excentration",
  "model.erro_indicacao_antes.quantity.dm_B.label": "Poussée de l’air",
  "model.erro_indicacao_antes.quantity.dm_D.label": "Dérive des poids",
  "model.erro_indicacao_apos.quantity.I.label":
    "Moyenne des trois lectures du point",
  "model.erro_indicacao_apos.quantity.m_c.label":
    "Valeur conventionnelle des poids",
  "model.erro_indicacao_apos.quantity.dI_dig0.label": "Arrondi au zéro",
  "model.erro_indicacao_apos.quantity.dI_digL.label": "Arrondi sous charge",
  "model.erro_indicacao_apos.quantity.dI_rep.label":
    "Répétabilité de la moyenne de trois lectures",
  "model.erro_indicacao_apos.quantity.dI_ecc.label": "Excentration",
  "model.erro_indicacao_apos.quantity.dm_B.label": "Poussée de l’air",
  "model.erro_indicacao_apos.quantity.dm_D.label": "Dérive des poids",
};
