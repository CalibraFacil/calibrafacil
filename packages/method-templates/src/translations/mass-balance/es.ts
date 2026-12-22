import type { TemplateTranslation } from "../../types";

export const es: TemplateTranslation = {
  name: "Calibración trazable de balanzas",
  description:
    "Método de ejemplo derivado de la planilla de calibración trazable de balanzas de un laboratorio piloto, que abarca la indicación antes y después del ajuste, la repetibilidad, la excentricidad, la composición de pesas y un presupuesto de incertidumbre según EURAMET cg-18 v4.0 y el DOQ-CGCRE-097: resolución en cero y en carga, repetibilidad, incertidumbre de las pesas (suma aritmética de U/k de cada pesa, al estar correlacionadas), deriva (suma aritmética), empuje del aire y una excentricidad proporcional a la carga. Las condiciones ambientales se registran en el flujo de ejecución y quedan fijadas en la calibración. El factor de cobertura se toma en los grados de libertad efectivos truncados al entero inferior, como prescriben la EA-4/02 y la NIT-DICLA-021 (el método está escrito para laboratorios acreditados según las reglas de EA o de la Cgcre); cuando domina una contribución rectangular y el factor de esa distribución cubre la probabilidad declarada con una diferencia de a lo sumo 0,5 puntos porcentuales, es ese factor. La repetibilidad de cada punto procede del ensayo de repetibilidad. El empuje entra como rectangular de semiamplitud dada (la forma de las ecuaciones de empuje de la cg-18), y no como incertidumbre estándar normal como en la plantilla de instrumento de pesaje: cuando domina y las demás contribuciones suman como máximo 0,114 de él, k es 1,65 en lugar de cerca de 2,00, y U queda cerca de 17 % menor (en el ejemplo de 150 g de la cg-18: 0,00221 g frente a 0,00267 g).",
  "field.pontos_indicacao.label": "Resultados de indicación",
  "field.pontos_indicacao.phaseBlockLabel": "Indicación",
  "field.pontos_indicacao.column.carga_nominal.label": "Carga nominal",
  "field.pontos_indicacao.column.valor_padrao.label": "Valor convencional",
  "field.pontos_indicacao.column.composicao.label": "Composición de pesas",
  "field.pontos_indicacao.column.divisao.label": "División utilizada",
  "field.pontos_indicacao.column.incerteza_padrao_pesos.label":
    "Suma de las incertidumbres estándar de las pesas (U/k de cada pesa)",
  "field.pontos_indicacao.column.efeito_empuxo.label": "Efecto del empuje",
  "field.pontos_indicacao.column.deriva_pesos.label":
    "Límite de deriva de las pesas (D)",
  "field.pontos_indicacao.column.antes_leitura_1.label": "Lectura 1",
  "field.pontos_indicacao.column.antes_leitura_2.label": "Lectura 2",
  "field.pontos_indicacao.column.antes_leitura_3.label": "Lectura 3",
  "field.pontos_indicacao.column.apos_leitura_1.label": "Lectura 1",
  "field.pontos_indicacao.column.apos_leitura_2.label": "Lectura 2",
  "field.pontos_indicacao.column.apos_leitura_3.label": "Lectura 3",
  "field.repetibilidade.label": "Repetibilidad",
  "field.repetibilidade.phaseBlockLabel": "Repetibilidad",
  "field.repetibilidade.column.condicao.label": "Condición",
  "field.repetibilidade.column.leitura_1.label": "Lectura 1",
  "field.repetibilidade.column.leitura_2.label": "Lectura 2",
  "field.repetibilidade.column.leitura_3.label": "Lectura 3",
  "field.repetibilidade.column.leitura_4.label": "Lectura 4",
  "field.repetibilidade.column.leitura_5.label": "Lectura 5",
  "field.repetibilidade.column.apos_leitura_1.label": "Lectura 1",
  "field.repetibilidade.column.apos_leitura_2.label": "Lectura 2",
  "field.repetibilidade.column.apos_leitura_3.label": "Lectura 3",
  "field.repetibilidade.column.apos_leitura_4.label": "Lectura 4",
  "field.repetibilidade.column.apos_leitura_5.label": "Lectura 5",
  "field.excentricidade.label":
    "Excentricidad (primera fila: la carga en el centro)",
  "field.excentricidade.phaseBlockLabel": "Excentricidad",
  "field.excentricidade.column.posicao.label": "Posición",
  "field.excentricidade.column.antes.label": "Antes del ajuste",
  "field.excentricidade.column.apos.label": "Después del ajuste",
  "field.divisao_zero.label": "División en cero (d₀)",
  "field.carga_excentricidade.label": "Carga del ensayo de excentricidad",
  "field.observacao.label": "Observación",
  "formula.media_indicacao_antes.label": "Media por punto antes del ajuste",
  "formula.media_indicacao_apos.label": "Media por punto después del ajuste",
  "formula.repetibilidade_desvio.label": "Repetibilidad por condición",
  "formula.maior_repetibilidade.label": "Mayor repetibilidad",
  "formula.repetibilidade_desvio_apos.label":
    "Repetibilidad después del ajuste por condición",
  "formula.desvio_excentricidade_antes.label":
    "Diferencia respecto de la indicación en el centro antes del ajuste (ΔI_ecc)",
  "formula.desvio_excentricidade_antes_abs.label":
    "Desviación absoluta por excentricidad antes del ajuste",
  "formula.desvio_excentricidade_apos_abs.label":
    "Desviación absoluta por excentricidad después del ajuste",
  "formula.maior_desvio_excentricidade_antes.label":
    "Mayor desviación por excentricidad antes del ajuste",
  "formula.desvio_excentricidade_apos.label":
    "Diferencia respecto de la indicación en el centro después del ajuste (ΔI_ecc)",
  "formula.maior_desvio_excentricidade_apos.label":
    "Mayor desviación por excentricidad después del ajuste",
  "formula.repetibilidade_media.label":
    "Media del ensayo de repetibilidad por condición",
  "formula.repetibilidade_variancia.label":
    "Varianza de una lectura por condición (s²)",
  "formula.maior_variancia_repetibilidade.label":
    "Mayor varianza de una lectura (s²)",
  "formula.repetibilidade_media_apos.label":
    "Media del ensayo de repetibilidad después del ajuste por condición",
  "formula.repetibilidade_variancia_apos.label":
    "Varianza de una lectura después del ajuste por condición (s²)",
  "formula.maior_variancia_repetibilidade_apos.label":
    "Mayor varianza de una lectura después del ajuste (s²)",
  "formula.maior_repetibilidade_apos.label":
    "Mayor repetibilidad después del ajuste",
  "formula.limite_excentricidade_antes.label":
    "Semiamplitud de la excentricidad antes del ajuste",
  "formula.limite_excentricidade_apos.label":
    "Semiamplitud de la excentricidad después del ajuste",
  "model.erro_indicacao_antes.label": "Error de indicación antes del ajuste",
  "model.erro_indicacao_apos.label": "Error de indicación después del ajuste",
  "model.erro_indicacao_antes.quantity.I.label":
    "Media de las tres lecturas del punto",
  "model.erro_indicacao_antes.quantity.m_c.label":
    "Valor convencional de las pesas",
  "model.erro_indicacao_antes.quantity.dI_dig0.label": "Redondeo en cero",
  "model.erro_indicacao_antes.quantity.dI_digL.label": "Redondeo con carga",
  "model.erro_indicacao_antes.quantity.dI_rep.label":
    "Repetibilidad de la media de tres lecturas",
  "model.erro_indicacao_antes.quantity.dI_ecc.label": "Excentricidad",
  "model.erro_indicacao_antes.quantity.dm_B.label": "Empuje del aire",
  "model.erro_indicacao_antes.quantity.dm_D.label": "Deriva de las pesas",
  "model.erro_indicacao_apos.quantity.I.label":
    "Media de las tres lecturas del punto",
  "model.erro_indicacao_apos.quantity.m_c.label":
    "Valor convencional de las pesas",
  "model.erro_indicacao_apos.quantity.dI_dig0.label": "Redondeo en cero",
  "model.erro_indicacao_apos.quantity.dI_digL.label": "Redondeo con carga",
  "model.erro_indicacao_apos.quantity.dI_rep.label":
    "Repetibilidad de la media de tres lecturas",
  "model.erro_indicacao_apos.quantity.dI_ecc.label": "Excentricidad",
  "model.erro_indicacao_apos.quantity.dm_B.label": "Empuje del aire",
  "model.erro_indicacao_apos.quantity.dm_D.label": "Deriva de las pesas",
};
