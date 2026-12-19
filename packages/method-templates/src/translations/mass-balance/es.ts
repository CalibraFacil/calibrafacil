import type { TemplateTranslation } from "../../types";

export const es: TemplateTranslation = {
  name: "Calibración trazable de balanzas",
  description:
    "Método de ejemplo derivado de la hoja de cálculo de calibración trazable de balanzas de un laboratorio piloto, que contempla la indicación antes y después del ajuste, la repetibilidad, la excentricidad, la composición de pesas y el presupuesto de incertidumbre con resolución por intervalo, repetibilidad, error de las pesas, incertidumbre de las pesas, empuje, deriva y excentricidad. Las condiciones ambientales se registran en el flujo de ejecución y quedan congeladas en el trabajo.",
  "field.pontos_indicacao.label": "Resultados de indicación",
  "field.pontos_indicacao.phaseBlockLabel": "Indicación",
  "field.pontos_indicacao.column.carga_nominal.label": "Carga nominal",
  "field.pontos_indicacao.column.valor_padrao.label": "Valor convencional",
  "field.pontos_indicacao.column.composicao.label": "Composición de pesas",
  "field.pontos_indicacao.column.divisao.label": "División utilizada",
  "field.pontos_indicacao.column.erro_maximo_pesos.label":
    "Error máximo de las pesas",
  "field.pontos_indicacao.column.incerteza_pesos_quadrados.label":
    "Suma de los cuadrados de las incertidumbres de las pesas",
  "field.pontos_indicacao.column.efeito_empuxo.label": "Efecto del empuje",
  "field.pontos_indicacao.column.deriva_pesos.label": "Deriva de las pesas",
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
  "field.excentricidade.label": "Excentricidad",
  "field.excentricidade.phaseBlockLabel": "Excentricidad",
  "field.excentricidade.column.posicao.label": "Posición",
  "field.excentricidade.column.antes.label": "Antes del ajuste",
  "field.excentricidade.column.apos.label": "Después del ajuste",
  "field.observacao.label": "Observación",
  "formula.media_indicacao_antes.label": "Media por punto antes del ajuste",
  "formula.erro_indicacao_antes.label": "Error de indicación antes del ajuste",
  "formula.u_resolucao.label": "Incertidumbre por resolución",
  "formula.var_repetibilidade_indicacao_antes.label":
    "Varianza por repetibilidad de la indicación antes del ajuste",
  "formula.u_repetibilidade_indicacao_antes.label":
    "Incertidumbre por repetibilidad antes del ajuste",
  "formula.u_erro_pesos.label": "Incertidumbre por error máximo de las pesas",
  "formula.u_incerteza_pesos.label": "Incertidumbre de las pesas patrón",
  "formula.u_empuxo.label": "Incertidumbre por efecto del empuje",
  "formula.u_deriva.label": "Incertidumbre por deriva de las pesas",
  "formula.u_excentricidade_antes.label":
    "Incertidumbre por excentricidad antes del ajuste",
  "formula.var_combinada_antes.label": "Varianza combinada antes del ajuste",
  "formula.u_combinada_antes.label": "Incertidumbre combinada antes del ajuste",
  "formula.veff_antes.label": "Grados de libertad efectivos antes del ajuste",
  "formula.fator_k_antes.label": "Factor de cobertura antes del ajuste",
  "formula.incerteza_expandida_antes.label":
    "Incertidumbre expandida antes del ajuste",
  "formula.media_indicacao_apos.label": "Media por punto después del ajuste",
  "formula.erro_indicacao_apos.label": "Error de indicación después del ajuste",
  "formula.var_repetibilidade_indicacao_apos.label":
    "Varianza por repetibilidad de la indicación después del ajuste",
  "formula.u_repetibilidade_indicacao_apos.label":
    "Incertidumbre por repetibilidad después del ajuste",
  "formula.u_excentricidade_apos.label":
    "Incertidumbre por excentricidad después del ajuste",
  "formula.var_combinada_apos.label": "Varianza combinada después del ajuste",
  "formula.u_combinada_apos.label":
    "Incertidumbre combinada después del ajuste",
  "formula.veff_apos.label": "Grados de libertad efectivos después del ajuste",
  "formula.fator_k_apos.label": "Factor de cobertura después del ajuste",
  "formula.incerteza_expandida_apos.label":
    "Incertidumbre expandida después del ajuste",
  "formula.repetibilidade_desvio.label": "Repetibilidad por condición",
  "formula.maior_repetibilidade.label": "Mayor repetibilidad",
  "formula.repetibilidade_desvio_apos.label":
    "Repetibilidad después del ajuste por condición",
  "formula.desvio_excentricidade_antes.label":
    "Desviación por excentricidad antes del ajuste",
  "formula.desvio_excentricidade_antes_abs.label":
    "Desviación absoluta por excentricidad antes del ajuste",
  "formula.desvio_excentricidade_apos_abs.label":
    "Desviación absoluta por excentricidad después del ajuste",
  "formula.maior_desvio_excentricidade_antes.label":
    "Mayor desviación por excentricidad antes del ajuste",
  "formula.desvio_excentricidade_apos.label":
    "Desviación por excentricidad después del ajuste",
  "formula.maior_desvio_excentricidade_apos.label":
    "Mayor desviación por excentricidad después del ajuste",
};
